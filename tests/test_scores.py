"""Offline checks for atomic scoring of new Things."""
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
    }
    path = Path(__file__).resolve().parents[1] / 'api/scores/relevance.py'
    spec = importlib.util.spec_from_file_location('_test_scores', path)
    scores = importlib.util.module_from_spec(spec)
    with patch.dict(sys.modules, modules):
        spec.loader.exec_module(scores)
    return scores


def topic(key='coffee', **data):
    return SimpleNamespace(id=key, reference=Mock(), update_time=object(),
                           to_dict=lambda: {'runs': 0, 'displayName': 'Coffee', **data})


def decades(values):
    return [values[i:i + 10] for i in range(0, 40, 10)] + [values[40]]


class ScoreChecks(unittest.TestCase):
    def install(self, patcher):
        self.addCleanup(patcher.stop)
        return patcher.start()

    def setUp(self):
        self.firebase = Mock()
        self.scores = load_scores(self.firebase)
        self.db = self.scores.db
        self.topics, self.relevance = Mock(), Mock()
        self.db.collection.side_effect = {'topics': self.topics, 'relevance': self.relevance}.__getitem__
        self.relevance.document.side_effect = lambda key: key
        self.existing = self.relevance.where.return_value.limit.return_value.get
        self.existing.return_value = []
        self.item = topic()
        self.query = self.topics.where.return_value.stream
        self.query.return_value = [self.item]
        self.batch = self.db.batch.return_value
        self.record = self.install(patch.object(self.scores.activity, 'record'))
        self.key = self.install(patch.object(self.scores.anthropic_scoring, 'key', return_value='test-fable'))
        self.astra = self.install(patch.object(self.scores.growth, 'provide', return_value={'scores': [20] * 41}))
        self.fable = self.install(patch.object(self.scores.anthropic_scoring, 'provide',
                                               return_value={'coffee': decades([60] * 41)}))

    def test_reuses_generator_app(self):
        self.firebase.get_app.assert_called_once_with()
        self.firebase.initialize_app.assert_not_called()
        self.firebase.credentials.Certificate.assert_not_called()
        self.firebase.firestore.client.assert_called_once_with()

    def test_initializes_app_when_scores_load_first(self):
        firebase = Mock()
        firebase.get_app.side_effect = ValueError('No default app')
        load_scores(firebase)
        firebase.initialize_app.assert_called_once_with(firebase.credentials.Certificate.return_value)
        firebase.firestore.client.assert_called_once_with()

    def test_readiness_never_scores_or_writes(self):
        self.assertTrue(self.scores.archive_ready())
        self.key.side_effect = PermissionError('private details')
        self.assertFalse(self.scores.archive_ready())
        self.key.side_effect = None
        self.scores.secret_client.get_secret.return_value.value = ''
        self.assertFalse(self.scores.archive_ready())
        self.db.collection.assert_not_called()
        self.astra.assert_not_called()
        self.fable.assert_not_called()
        self.db.batch.assert_not_called()

    def test_no_backfill_or_orphan_overwrite(self):
        self.query.return_value = [topic('old', runs=3), topic('partial', runs=1), topic('extra', runs=6),
                                   topic('orphan')]
        self.existing.return_value = [Mock()]
        self.scores.main()
        self.topics.where.assert_called_once_with('runs', '==', 0)
        self.relevance.where.assert_called_once_with('topic', '==', 'orphan')
        self.record.assert_called_once_with('things', 'warning', 'orphan', 'existing_relevance')
        self.key.assert_not_called()
        self.astra.assert_not_called()
        self.fable.assert_not_called()
        self.db.batch.assert_not_called()

    def test_six_independent_scores_in_one_create_only_batch(self):
        self.astra.side_effect = [{'scores': [n] * 41} for n in (0, 10, 20)]
        self.fable.side_effect = [{'coffee': decades([n] * 41)} for n in (50, 60, 100)]
        self.scores.main()
        self.assertEqual(self.astra.call_count, 3)
        self.assertEqual(self.fable.call_count, 3)
        for request in self.astra.call_args_list:
            body = request.args[1]
            self.assertEqual(body['model'], 'gpt-6.2-astra')
            self.assertEqual(body['input'], 'Coffee')
            self.assertFalse(body['store'])
            self.assertTrue(body['instructions'].startswith(self.scores.PROMPT))
            output = body['text']['format']
            self.assertEqual(output['type'], 'json_schema')
            self.assertTrue(output['strict'])
            self.assertEqual(output['schema']['required'], ['scores'])
            self.assertFalse(output['schema']['additionalProperties'])
            self.assertEqual(output['schema']['properties']['scores'], {
                'type': 'array', 'minItems': 41, 'maxItems': 41,
                'items': {'type': 'integer', 'minimum': 0, 'maximum': 100},
            })
        for request in self.fable.call_args_list:
            key, model, prompt, identity, unique = request.args
            self.assertEqual((key, model), ('test-fable', 'claude-fable-5-2'))
            self.assertTrue(prompt.startswith(self.scores.PROMPT))
            self.assertEqual(json.loads(identity), {'coffee': 'Coffee'})
            with self.assertRaises(ValueError):
                unique([('coffee', 1), ('coffee', 2)])

        self.db.batch.assert_called_once_with()
        self.assertEqual(self.batch.create.call_count, 6)
        self.batch.update.assert_called_once()
        self.batch.commit.assert_called_once_with()
        self.assertEqual([op[0] for op in self.batch.method_calls], ['create'] * 6 + ['update', 'commit'])
        ref, updates = self.batch.update.call_args.args
        self.assertIs(ref, self.item.reference)
        self.db.write_option.assert_called_once_with(last_update_time=self.item.update_time)
        self.assertIs(self.batch.update.call_args.kwargs['option'], self.db.write_option.return_value)
        self.assertEqual(updates['runs'], 6)
        self.assertEqual(updates['homeSeries'], [.4] * 41)
        expected = ['gpt-6.2-astra'] * 3 + ['claude-fable-5-2'] * 3
        for index, operation in enumerate(self.batch.create.call_args_list, 1):
            key, row = operation.args
            self.assertEqual(key, 'coffee_' + str(index))
            self.assertEqual(row['run'], index)
            self.assertEqual(row['model'], expected[index - 1])
            self.assertEqual(row['topic'], 'coffee')
            self.assertEqual(row['insert_time'], updates['modified_time'])
            self.assertEqual({k for k in row if k.isdigit()}, {str(y) for y in range(1980, 2021)})
        self.assertEqual(sorted(c.args[1]['1980'] for c in self.batch.create.call_args_list),
                         [0, .1, .2, .5, .6, 1])
        self.item.reference.update.assert_not_called()
        self.batch.set.assert_not_called()
        self.record.assert_called_once_with('things', 'scored', 'coffee', 'both_models')

    def test_invalid_provider_shapes_rejected(self):
        for response in (None, [], {}, {'scores': [20] * 40}, {'scores': [10] * 42},
                         {'scores': [50] * 41, 'run': 7}, {'scores': '0' * 41}):
            with self.subTest(astra=response), self.assertRaises(ValueError):
                self.astra.return_value = response
                self.scores.score_once('coffee', 'Coffee', self.scores.growth.SCORER, 'test')
        valid = decades(list(range(41)))
        for response in (None, [], {}, {'tea': valid}, {'coffee': valid, 'tea': valid},
                         {'coffee': valid[:-1]}, {'coffee': valid + [42]},
                         {'coffee': [[1] * 9, [2] * 11, *valid[2:]]}, {'coffee': [*valid[:4], [40, 41]]}):
            with self.subTest(fable=response), self.assertRaises(ValueError):
                self.fable.return_value = response
                self.scores.score_once('coffee', 'Coffee', self.scores.growth.FABLE, 'test')
        self.db.batch.assert_not_called()

    def test_2020_can_be_a_singleton_group(self):
        self.fable.return_value = {'coffee': [*decades(list(range(41)))[:4], [40]]}
        result = self.scores.score_once('coffee', 'Coffee', self.scores.growth.FABLE, 'test')
        self.assertEqual(result, list(range(41)))

    def test_each_percentage_must_be_an_integer_between_zero_and_one_hundred(self):
        for value in (None, '50', False, True, -1, 101, 50.0, float('nan'), float('inf')):
            values = [50] * 40 + [value]
            self.astra.return_value = {'scores': values}
            self.fable.return_value = {'coffee': decades(values)}
            for model in self.scores.growth.SCORERS:
                with self.subTest(model=model, value=value), self.assertRaises(ValueError):
                    self.scores.score_once('coffee', 'Coffee', model, 'test')
        self.db.batch.assert_not_called()

    def test_broken_last_run_or_missing_provider_blocks_all_publication(self):
        self.fable.side_effect = [self.fable.return_value, self.fable.return_value, {'coffee': []}]
        with self.assertRaises(ValueError):
            self.scores.main()
        self.db.batch.assert_not_called()
        self.assertEqual(self.record.call_args.args, ('things', 'error', 'coffee', 'score_generation_failed'))
        self.key.return_value = ''
        with self.assertRaises(ValueError):
            self.scores.main()
        self.assertEqual(self.astra.call_count, 3)
        self.assertEqual(self.fable.call_count, 3)
        self.db.batch.assert_not_called()

    def test_failed_commit_never_claims_success_or_retries_an_overwrite(self):
        error = PermissionError('private firestore details')
        self.batch.commit.side_effect = error
        with self.assertRaises(PermissionError):
            self.scores.main()
        self.batch.commit.assert_called_once_with()
        self.batch.set.assert_not_called()
        self.item.reference.update.assert_not_called()
        self.record.assert_called_once_with('things', 'error', 'coffee', 'score_update_failed', error=error)

    def test_comparison_uses_ordered_mean_of_six_and_is_part_of_the_batch(self):
        self.query.return_value = [topic(comparisonCandidates=['tea'])]
        self.astra.return_value = {'scores': [40] * 41}
        self.fable.return_value = {'coffee': decades([i * 2 for i in range(41)])}
        self.install(patch.object(self.scores.comparisons, 'thing_series', return_value={}))
        neighbor = Mock(id='tea')
        neighbor.to_dict.return_value = {'homeSeries': [.4] * 41}
        self.db.get_all.return_value = [neighbor]
        self.scores.main()
        saved = self.batch.update.call_args.args[1]
        self.assertEqual(saved['homeSeries'], [(20 + i) / 100 for i in range(41)])
        self.assertEqual(saved['comparisonId'], 'tea')
        self.assertIs(saved['comparisonCandidates'], self.firebase.firestore.DELETE_FIELD)
        self.db.get_all.assert_called_once()

    def test_failed_neighbor_read_cannot_block_scoring(self):
        self.query.return_value = [topic(comparisonCandidates=['tea'])]
        self.install(patch.object(self.scores.comparisons, 'thing_series', return_value={}))
        self.db.get_all.side_effect = TimeoutError('private details')
        with self.assertLogs(level='WARNING') as logs:
            self.scores.main()
        self.assertNotIn('private details', str(logs.output))
        saved = self.batch.update.call_args.args[1]
        self.assertEqual(saved['homeSeries'], [.4] * 41)
        self.assertNotIn('comparisonId', saved)
        self.batch.commit.assert_called_once_with()

    def test_failed_topic_does_not_block_other_new_things(self):
        self.query.return_value = [topic('unavailable'), topic()]
        with self.assertRaises(ValueError):
            self.scores.main()
        self.assertEqual(self.batch.create.call_count, 6)
        self.assertTrue(all(op.args[1]['topic'] == 'coffee' for op in self.batch.create.call_args_list))
        self.batch.commit.assert_called_once_with()
        self.assertEqual([op.args[1] for op in self.record.call_args_list], ['error', 'scored'])
