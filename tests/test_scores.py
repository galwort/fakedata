import importlib.util
import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch


def load_scores(firebase):
    vault = Mock()
    vault.get_secret.return_value.value = '{}'
    modules = {
        'azure.identity': SimpleNamespace(DefaultAzureCredential=Mock()),
        'azure.keyvault.secrets': SimpleNamespace(SecretClient=Mock(return_value=vault)),
        'firebase_admin': firebase,
        'openai': SimpleNamespace(OpenAI=Mock()),
    }
    path = Path(__file__).resolve().parents[1] / 'api/scores/relevance.py'
    spec = importlib.util.spec_from_file_location('_test_scores', path)
    scores = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, modules):
        spec.loader.exec_module(scores)
    return scores


class ScoreChecks(unittest.TestCase):
    def setUp(self):
        self.firebase = Mock()
        self.scores = load_scores(self.firebase)
        self.values = {str(year): 0.5 for year in range(1980, 2021)}

    def test_reuses_generator_app(self):
        self.firebase.get_app.assert_called_once_with()
        self.firebase.initialize_app.assert_not_called()
        self.firebase.credentials.Certificate.assert_not_called()
        self.firebase.firestore.client.assert_called_once_with()

    def test_initializes_app_when_scores_load_first(self):
        firebase = Mock()
        firebase.get_app.side_effect = ValueError('No default app')
        load_scores(firebase)
        firebase.initialize_app.assert_called_once_with(
            firebase.credentials.Certificate.return_value
        )
        firebase.firestore.client.assert_called_once_with()

    def test_missing_mistyped_or_extra_years_stop_before_any_write(self):
        incomplete = self.values.copy()
        del incomplete['2011']
        for invalid in (
            None, [], incomplete, {**incomplete, '20111': 0.5},
            {**self.values, '2021': 0.4}, {**self.values, 'run': 4},
        ):
            with self.subTest(scores=invalid), self.assertRaises(ValueError):
                self.scores.update_firestore('coffee', invalid, 'gpt-4o')
        self.scores.db.collection.assert_not_called()

    def test_provider_requires_each_year_as_a_number(self):
        create = self.scores.client.chat.completions.create
        message = SimpleNamespace(content=json.dumps({'relevance': self.values}))
        create.return_value.choices = [SimpleNamespace(message=message)]
        self.assertEqual(self.scores.gen_relevance_scores('coffee', 'gpt-4o'), self.values)
        output = create.call_args.kwargs['response_format']
        self.assertEqual(output['type'], 'json_schema')
        self.assertTrue(output['json_schema']['strict'])
        schema = output['json_schema']['schema']
        self.assertEqual(schema['required'], ['relevance'])
        self.assertFalse(schema['additionalProperties'])
        annual = schema['properties']['relevance']
        self.assertEqual(annual['required'], list(self.values))
        self.assertEqual(annual['properties'], {key: {'type': 'number'} for key in self.values})
        self.assertFalse(annual['additionalProperties'])

    def test_invalid_values_stop_before_any_write(self):
        for value in (None, '0.5', False, True, -0.01, 1.01, float('nan'), float('inf')):
            with self.subTest(value=value), self.assertRaises(ValueError):
                invalid = {**self.values, '2011': value}
                self.scores.update_firestore('coffee', invalid, 'gpt-4o')
        self.scores.db.collection.assert_not_called()

    def test_valid_scores_preserve_document_ids_and_increment_run_count(self):
        topics, relevance = Mock(), Mock()
        collections = {'topics': topics, 'relevance': relevance}
        self.scores.db.collection.side_effect = collections.__getitem__
        topic = topics.document.return_value
        topic.get.return_value.exists = True
        topic.get.return_value.to_dict.return_value = {'runs': 2}
        values = {**self.values, '1980': 0, '2020': 1}
        with patch.object(self.scores.activity, 'record') as record:
            self.scores.update_firestore('sportsrivalries', values, 'gpt-4o')
        record.assert_called_once_with('things', 'scored', 'sportsrivalries', 'run_3')

        topics.document.assert_called_once_with('sportsrivalries')
        topic.set.assert_not_called()
        relevance.document.assert_called_once_with('sportsrivalries_3')
        write = relevance.document.return_value.set
        write.assert_called_once()
        timestamp = write.call_args.args[0]['insert_time']
        self.assertEqual(write.call_args.args[0], {
            'topic': 'sportsrivalries', 'run': 3, 'model': 'gpt-4o',
            'insert_time': timestamp, **values,
        })
        topic.update.assert_called_once_with({'runs': 3, 'modified_time': timestamp})

    def test_failed_score_counter_is_reported_without_claiming_success(self):
        topics, relevance = Mock(), Mock()
        self.scores.db.collection.side_effect = {'topics': topics, 'relevance': relevance}.__getitem__
        topics.where.return_value.stream.return_value = [SimpleNamespace(id='coffee')]
        topic = topics.document.return_value
        topic.get.return_value.to_dict.return_value = {'runs': 1}
        failure = PermissionError('private firestore details')
        topic.update.side_effect = failure
        with patch.object(self.scores, 'gen_relevance_scores', return_value=self.values), \
                patch.object(self.scores.activity, 'record') as record, \
                patch('builtins.print'), self.assertRaises(PermissionError):
            self.scores.process_topics('gpt-4o')
        relevance.document.return_value.set.assert_called_once()
        record.assert_called_once_with('things', 'error', 'coffee', 'score_update_failed', error=failure)

    def test_first_score_saves_ordered_home_series_and_a_matching_partner(self):
        db = self.scores.db
        topic = db.collection.return_value.document.return_value
        topic.get.return_value.to_dict.return_value = {'runs': 0, 'comparisonCandidates': ['tea']}
        neighbor = Mock(id='tea_1')
        neighbor.to_dict.return_value = dict(self.values, topic='tea')
        db.get_all.return_value = [neighbor]
        # Provider key order must not affect the line or the chosen partner.
        values = {str(year): (year - 1980) / 40 for year in range(2020, 1979, -1)}
        self.scores.update_firestore('coffee', values, 'gpt-4o')
        saved = topic.update.call_args.args[0]
        self.assertEqual(saved['runs'], 1)
        self.assertEqual(saved['homeSeries'], [i / 40 for i in range(41)])
        self.assertEqual(saved['comparisonId'], 'tea')
        self.assertIs(saved['comparisonCandidates'], self.firebase.firestore.DELETE_FIELD)
        db.get_all.assert_called_once()

    def test_failed_neighbor_read_cannot_block_scoring(self):
        db = self.scores.db
        topic = db.collection.return_value.document.return_value
        topic.get.return_value.to_dict.return_value = {'runs': 0, 'comparisonCandidates': ['tea']}
        db.get_all.side_effect = TimeoutError('private details')
        with self.assertLogs(level='WARNING') as logs:
            self.scores.update_firestore('coffee', self.values, 'gpt-4o')
        self.assertNotIn('private details', str(logs.output))
        saved = topic.update.call_args.args[0]
        self.assertEqual(saved['homeSeries'], [0.5] * 41)
        self.assertNotIn('comparisonId', saved)
