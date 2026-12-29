import unittest
import importlib.util
import json
import os
import sys
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, call, patch

spec = importlib.util.spec_from_file_location('topic_dedupe', Path(__file__).resolve().parents[1] / 'api/topics/dedupe.py')
dedupe = importlib.util.module_from_spec(spec)
spec.loader.exec_module(dedupe)
review_topics = dedupe.review_topics

class Checks(unittest.TestCase):
    def test_lexical_alias_related_and_vague(self):
        known=['ai','weather','baseball']
        pools=(['ai','artificial-intelligence','weather-disasters','ancient-migration-pathways'],['weather-disasters','coffee'])
        def embed(xs):
            return [[1, len(x) / 20, x.count('a')/10] for x in xs]
        def judge(batch):
            out=[]
            for b in batch:
                topic=b['topic']
                self.assertNotEqual(topic,'ai')
                match=None
                if topic=='artificial-intelligence':
                    self.assertIn('ai',b['neighbors'])
                    status,match='duplicate','ai'
                elif topic=='ancient-migration-pathways':
                    status='unsuitable'
                else:
                    status='distinct'
                out.append({'index': b['index'], 'verdict':status,'match':match})
            return out
        self.assertEqual(review_topics(pools,known,embed,judge),[['weather-disasters'],['coffee']])

    def test_cross_source_semantic_collision(self):
        def judge(batch):
            self.assertIn('new-york-city',batch[1]['neighbors'])
            return [{'index':0,'verdict':'distinct','match':None},{'index':1,'verdict':'duplicate','match':'new-york-city'}]
        self.assertEqual(review_topics((['new-york-city'],['nyc']), ['baseball'],lambda x:[[1,2] for _ in x],judge),[['new-york-city'],[]])

    def test_missing_false_match_and_invalid_vectors_fail_closed(self):
        pools=(['coffee'],[])
        embed=lambda x:[[1,2] for _ in x]
        for bad in (lambda _:[],lambda _:[{'index':0,'verdict':'duplicate','match':'made-up'}],lambda _:[{'index':4,'verdict':'distinct','match':None}]):
            with self.assertRaises(ValueError):review_topics(pools,['ai'],embed,bad)
        with self.assertRaises(ValueError):review_topics(pools,['ai'],lambda x:[[1]],lambda x:[])
        with self.assertRaises(RuntimeError):review_topics(pools,['ai'],embed,lambda x:(_ for _ in ()).throw(RuntimeError('provider unavailable')))

    def test_hold_does_not_consume_publication_limit(self):
        pools=(['one','two','three','four'],[])
        def judge(batch):
            return [{'index':j['index'],'verdict':'uncertain' if j['index']==0 else 'distinct','match':None} for j in batch]
        self.assertEqual(review_topics(pools,['ai'],lambda x:[[1,2] for _ in x],judge,limit=2),[['two','three'],[]])

class EmbeddingChecks(unittest.TestCase):
    def test_comparisons_reuse_only_known_semantic_neighbors(self):
        vectors = {'tea': [3, 1], 'cocoa': [1, 1], 'ai in news media': [1, 0],
                   'bangladeshi politics': [1, 0], 'coffer': [0, 1], 'coffee': [1, 0], 'latte': [1, 0]}
        embed = Mock(side_effect=lambda labels: [vectors[label] for label in labels])
        peers = {}
        accepted = review_topics(
            (['coffee'], ['latte']), ['tea', 'cocoa', 'coffer', 'ai-in-news-media', 'bangladeshi-politics'], embed,
            lambda batch: [dict(index=job['index'], verdict='distinct', match=None) for job in batch],
            comparison_peers=peers)
        self.assertEqual(accepted, [['coffee'], ['latte']])
        self.assertEqual(peers, {'coffee': ['tea', 'cocoa'], 'latte': ['tea', 'cocoa']})
        embed.assert_called_once()

    def test_provider_order_does_not_change_input_association(self):
        items = [SimpleNamespace(index=1, embedding=[0, 1]),
                 SimpleNamespace(index=0, embedding=[1, 0])]
        self.assertEqual(dedupe.indexed_embeddings(items, 2), [[1, 0], [0, 1]])

    def test_provider_indices_must_cover_every_input_exactly_once(self):
        for indices in ([0], [0, 0], [-1, 0], [0, 2], [False, 1], [0, 1.0]):
            items = [SimpleNamespace(index=i, embedding=[1, 0]) for i in indices]
            with self.subTest(indices=indices), self.assertRaises(ValueError):
                dedupe.indexed_embeddings(items, 2)

    def test_invalid_vectors_stop_review_before_judging(self):
        for vector in ([], [1], [0, 0], [float('nan'), 1], [1, float('inf')]):
            with self.subTest(vector=vector), self.assertRaises(ValueError):
                review_topics((['coffee'], []), ['tea'],
                              lambda _: [[1, 0], vector], self.fail)

    def test_boolean_components_are_invalid_even_in_nonzero_vectors(self):
        for flag in (False, True):
            with self.subTest(flag=flag), self.assertRaises(ValueError):
                review_topics((['coffee'], []), ['tea'],
                              lambda _: [[1, 0], [flag, 1]], self.fail)

    def test_vector_direction_survives_extreme_finite_scales(self):
        for scale in (1e300, 1e-300):
            with self.subTest(scale=scale):
                unit = dedupe.valid_vectors(['coffee'], [[3 * scale, 4 * scale]])
                self.assertAlmostEqual(unit['coffee'][0], 0.6)
                self.assertAlmostEqual(unit['coffee'][1], 0.8)
        # The components can be finite even when the norm is too large to represent.
        with self.assertRaises(ValueError):
            dedupe.valid_vectors(['coffee'], [[1.7e308, 1.7e308]])


class AdmissionChecks(unittest.TestCase):
    @staticmethod
    def embed(texts):
        return [[1, 0] for _ in texts]

    def test_catalog_hits_never_reach_providers(self):
        self.assertEqual(review_topics((['ai', ''], ['ai']), ['ai'],
                                       self.fail, self.fail), [[], []])

    def test_model_rejection_and_limit_are_distinct(self):
        def judge(batch):
            return [dict(index=0, verdict='duplicate', match='tea'),
                    dict(index=1, verdict='distinct', match=None),
                    dict(index=2, verdict='distinct', match=None)]

        with patch.object(dedupe.activity, 'record') as record:
            result = review_topics(([], ['teas', 'coffee', 'water']), ['tea'],
                                   self.embed, judge, limit=1)
        self.assertEqual(result, [[], ['coffee']])
        self.assertEqual(record.call_args_list, [
            call('things', 'rejected', 'teas', 'duplicate', source='news'),
            call('things', 'skipped', 'water', 'source_limit', source='news'),
        ])

    def test_legacy_word_boundaries_do_not_create_a_second_history(self):
        self.assertEqual(dedupe.candidate_slug('sportsrivalries'), 'sports-rivalries')
        self.assertEqual(dedupe.surface('sportsrivalries'), 'sports rivalries')
        self.assertEqual(dedupe.candidate_slug('sportsmanship'), 'sportsmanship')
        self.assertEqual(review_topics((['sports-rivalries'], ['well-being']),
                                       ['sportsrivalries', 'wellbeing'],
                                       self.fail, self.fail), [[], []])

    def test_alias_reaches_judge_even_when_other_neighbors_rank_higher(self):
        # More than five closer vectors and two closer spellings in both directions.
        cases = [
            ('ai', 'artificial-intelligence',
             ['air', 'aid', 'aim', 'rail', 'rain', 'airlines']),
            ('artificial-intelligence', 'ai',
             ['artificial-intelligence-' + suffix for suffix in
              ('policy', 'research', 'safety', 'education', 'ethics', 'history')]),
        ]
        for candidate, alias, distractors in cases:
            def embed(texts):
                return [[0, 1] if text == alias.replace('-', ' ') else [1, 0]
                        for text in texts]

            def judge(batch):
                self.assertIn(alias, batch[0]['neighbors'])
                return [{'index': 0, 'verdict': 'duplicate', 'match': alias}]

            with self.subTest(candidate=candidate):
                self.assertEqual(review_topics(([candidate], []), distractors + [alias],
                                               embed, judge), [[], []])

    def test_shared_initials_and_related_topics_can_still_be_distinct(self):
        def judge(batch):
            self.assertIn('ai', batch[0]['neighbors'])
            self.assertIn('health', batch[1]['neighbors'])
            return [{'index': row['index'], 'verdict': 'distinct', 'match': None}
                    for row in batch]

        pools = (['animal-intelligence'], ['healthcare'])
        self.assertEqual(review_topics(pools, ['ai', 'health'], self.embed, judge),
                         [['animal-intelligence'], ['healthcare']])

    def test_verdict_schema_and_match_must_be_consistent(self):
        valid = {'index': 0, 'verdict': 'distinct', 'match': None}
        for invalid in (
            {'index': 0, 'verdict': 'distinct'},
            dict(valid, extra='unexpected'),
            dict(valid, index=False),
            dict(valid, index=0.0),
            dict(valid, verdict='unknown'),
            dict(valid, verdict='duplicate'),
            dict(valid, match='health'),
            dict(valid, verdict='uncertain', match='health'),
        ):
            with self.subTest(verdict=invalid), self.assertRaises(ValueError):
                review_topics((['healthcare'], []), ['health'], self.embed,
                              lambda _: [invalid])

    def test_duplicate_indices_cannot_stand_in_for_missing_decisions(self):
        verdict = {'index': 0, 'verdict': 'distinct', 'match': None}
        with self.assertRaises(ValueError):
            review_topics((['health', 'coffee'], []), [], self.embed,
                          lambda _: [verdict, verdict])

    def test_out_of_order_decisions_preserve_source_priority_across_batches(self):
        first = ['subject-' + str(i) for i in range(dedupe.JUDGE_BATCH)]
        second = ['coffee', 'tea', 'milk']
        calls = []

        def judge(batch):
            calls.append([row['index'] for row in batch])
            return [{'index': row['index'], 'match': None,
                     'verdict': 'uncertain' if row['topic'] == 'coffee' else 'distinct'}
                    for row in reversed(batch)]

        result = review_topics((first, second), [], self.embed, judge, limit=1)
        self.assertEqual(calls, [list(range(len(first))),
                                 list(range(len(first), len(first) + len(second)))])
        self.assertEqual(result, [[first[0]], ['tea']])

    def test_invalid_last_batch_blocks_the_whole_result(self):
        def judge(batch):
            if batch[0]['index'] != 0:
                return []
            return [{'index': row['index'], 'verdict': 'distinct', 'match': None}
                    for row in batch]

        first = ['subject-' + str(i) for i in range(dedupe.JUDGE_BATCH)]
        with self.assertRaises(ValueError), patch.object(dedupe.activity, 'record') as record:
            review_topics((first, ['coffee']), [], self.embed, judge)
        self.assertEqual(record.call_args_list, [
            call('things', 'skipped', topic, 'review_failed', source='catalog') for topic in first
        ] + [call('things', 'skipped', 'coffee', 'review_failed', source='news')])


class PublicationChecks(unittest.TestCase):
    """Exercise the actual generator with all external clients stubbed before import."""

    @classmethod
    def setUpClass(cls):
        class AlreadyExists(Exception):
            pass

        vault = Mock()
        vault.get_secret.return_value.value = '{}'
        modules = {
            'azure.core.exceptions': SimpleNamespace(AzureError=PermissionError),
            'azure.identity': SimpleNamespace(DefaultAzureCredential=Mock()),
            'azure.keyvault.secrets': SimpleNamespace(SecretClient=Mock(return_value=vault)),
            'firebase_admin': Mock(),
            'google.api_core.exceptions': SimpleNamespace(AlreadyExists=AlreadyExists),
            'openai': SimpleNamespace(OpenAI=Mock(), OpenAIError=ConnectionError),
            'requests': SimpleNamespace(get=Mock(side_effect=AssertionError('unexpected HTTP')),
                                        RequestException=TimeoutError),
            '_test_topics.dedupe': dedupe,
        }
        path = Path(dedupe.__file__).with_name('topics.py')
        spec = importlib.util.spec_from_file_location('_test_topics.topics', path)
        cls.generator = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, modules):
            spec.loader.exec_module(cls.generator)

    def setUp(self):
        self.app = self.generator
        self.name = self.app.TopicName
        self.app.news_for_run.cache_clear()
        self.app.db = Mock()
        self.collection = self.app.db.collection.return_value
        self.ref = self.collection.document.return_value
        self.ref.get.return_value.exists = False
        icons = patch.object(self.app, 'draw_topic', return_value='<svg/>')
        self.icon = icons.start()
        self.addCleanup(icons.stop)

    def test_generation_and_review_share_scope_and_review_decides_admission(self):
        self.collection.stream.return_value = []
        replies = [
            {'new_topics': [{'topic': 'In vitro fertilization', 'inlineName': 'in vitro fertilization'}]},
            {'new_topics': [{'topic': 'Newsroom AI', 'inlineName': 'newsroom AI'},
                            {'topic': 'Journalism', 'inlineName': 'journalism'}]},
            {'decisions': [
                dict(index=0, verdict='distinct', match=None),
                dict(index=1, verdict='unsuitable', match=None),
                dict(index=2, verdict='distinct', match=None),
            ]},
        ]
        responses = [SimpleNamespace(choices=[SimpleNamespace(
            message=SimpleNamespace(content=json.dumps(body)))]) for body in replies]
        with patch.object(self.app, 'news_for_run', return_value='headlines'), \
             patch.object(self.app, 'embed_texts', side_effect=AdmissionChecks.embed), \
             patch.object(self.app.client.chat.completions, 'create', side_effect=responses) as chat:
            self.app.main()
        prompts = [c.kwargs['messages'] for c in chat.call_args_list]
        self.assertEqual(len(prompts), 3)
        for request in chat.call_args_list[:2]:
            self.assertEqual(request.kwargs['response_format'], self.app.TOPIC_PROPOSALS)
        self.assertCountEqual([c.args[0]['inlineName'] for c in self.ref.create.call_args_list],
                              ['in vitro fertilization', 'journalism'])
        for messages in prompts:
            self.assertIn(self.app.TOPIC_SCOPE, messages[0]['content'])
        batch = json.loads(prompts[-1][1]['content'])
        self.assertEqual([row['topic'] for row in batch],
                         ['in-vitro-fertilization', 'newsroom-ai', 'journalism'])
        self.assertCountEqual(self.icon.call_args_list,
                              [call('in-vitro-fertilization', 'In vitro fertilization'),
                               call('journalism', 'Journalism')])

    @unittest.skipUnless(os.getenv('RUN_TOPIC_MODEL_TESTS') == '1', 'opt-in paid model evaluation')
    def test_live_scope_verdicts(self):
        # Test the review directly so neither catalog matches nor publication
        # limits can produce a passing result. Only the judge sees a real client.
        from openai import OpenAI
        cases = [
            ('spirituality', ['religion', 'wellness', 'ethics'], 'distinct'),
            ('ai-in-news-media', ['media-ethics', 'media', 'social-media'], 'unsuitable'),
            ('psychotherapy', ['psychoanalysis', 'psychology', 'mental-health'], 'distinct'),
            ('opera', ['art', 'poetry', 'entertainment'], 'distinct'),
            ('us-politics', ['politics', 'political-campaigns'], 'unsuitable'),
            ('british-monarchy', ['britain', 'government'], 'distinct'),
            ('newsroom-ai', ['journalism', 'ai'], 'unsuitable'),
            ('in-vitro-fertilization', ['fertility', 'reproductive-health'], 'distinct'),
            ('british-politics', ['politics', 'britain'], 'unsuitable'),
            ('french-revolution', ['revolution', 'france'], 'distinct'),
            ('french-history', ['history', 'france'], 'unsuitable'),
            ('american-football', ['football', 'sports'], 'distinct'),
            ('american-sports', ['sports', 'america'], 'unsuitable'),
            ('bollywood', ['movies', 'india'], 'distinct'),
            ('indian-entertainment', ['india', 'movies'], 'unsuitable'),
            ('politics', ['political-campaigns', 'geopolitics'], 'distinct'),
            ('bangladeshi-politics', ['bangladesh', 'politics', 'us-politics'], 'unsuitable'),
            ('canadian-politics', ['canada', 'government'], 'unsuitable'),
            ('airline-chatbots', ['aviation', 'chatbots'], 'unsuitable'),
            ('podcasts-for-teenagers', ['media'], 'unsuitable'),
            ('fitness-in-the-workplace', ['technology'], 'unsuitable'),
            ('brazilian-jiu-jitsu', ['brazil', 'sports'], 'distinct'),
            ('jazz', ['music', 'opera'], 'distinct'),
            ('norwegian-politics', ['oil', 'economics'], 'unsuitable'),
        ]
        batch = [dict(index=i, topic=name, neighbors=neighbors)
                 for i, (name, neighbors, _) in enumerate(cases)]
        decisions = []
        with OpenAI(timeout=45, max_retries=1) as client, patch.object(self.app, 'client', client):
            for start in range(0, len(batch), dedupe.JUDGE_BATCH):
                decisions.extend(self.app.judge_topic_neighbors(
                    self.app.TOPIC_MODEL, batch[start:start + dedupe.JUDGE_BATCH]))
        self.assertCountEqual(decisions, [dict(index=i, verdict=verdict, match=None)
                                          for i, (_, _, verdict) in enumerate(cases)])

    def test_withdrawals_remain_duplicates_without_guiding_suggestions(self):
        existing = ['politics', 'bangladesh', 'ai-in-news-media', 'bangladeshi-politics']
        self.collection.stream.return_value = [SimpleNamespace(id=key) for key in existing]
        proposals = {key: self.name(key, key) for key in existing}
        with patch.object(self.app, 'gen_topics_from_topics', return_value=proposals) as generate, \
             patch.object(self.app, 'gen_topics_from_news', return_value={}), \
             patch.object(self.app, 'embed_texts') as embed, self.assertLogs(level='WARNING'):
            self.app.main()
        generate.assert_called_once_with(self.app.TOPIC_MODEL, ['politics', 'bangladesh'])
        embed.assert_not_called()
        self.icon.assert_not_called()
        self.ref.create.assert_not_called()

    def test_rejected_exact_names_do_not_need_a_live_catalog_match(self):
        self.assertEqual(len(dedupe.RETIRED_SLUGS), 31)
        labels = [{'topic': slug.replace('-', ' ').title()} for slug in dedupe.RETIRED_SLUGS]
        labels.extend([{'topic': 'Ancient Migration Pathways!'}, {'name': 'AI'},
                       {'label': 'Public health'}, {'topic': 'public-health'}])
        self.assertEqual(self.app.normalize_generated_topics(labels, 40),
                         {'ai': self.name('AI', 'AI'), 'public-health': self.name('Public health', 'Public health')})
        self.assertFalse(self.app.update_firestore(self.name('Artificial Intelligence', 'artificial intelligence')))
        self.app.db.collection.assert_not_called()

    def test_malformed_proposals_cannot_turn_into_labels(self):
        malformed = [{}, None, {'topic': None}, {'topic': 27}, {'name': True},
                     {'topic': ['Coffee']}, {'label': {'text': 'coffee'}}]
        self.assertEqual(self.app.normalize_generated_topics(malformed, 3), {})

    def test_banner_may_only_lower_the_first_letter(self):
        items = [
            {'topic': 'Opera', 'inlineName': 'opera'},
            {'topic': 'History of Rome', 'inlineName': 'history of Rome'},
            {'topic': 'US politics', 'inlineName': 'us politics'},
            {'topic': 'AI', 'inlineName': 'aI'},
            {'topic': 'British cinema', 'inlineName': 'British cinema'},
            {'topic': 'iPhone sales', 'inlineName': 'Iphone sales'},
            {'topic': 'Coffee', 'inlineName': 'tea'},
            {'topic': 'Opera houses', 'inlineName': []},
        ]
        names = self.app.normalize_generated_topics(items, 12)
        self.assertEqual([name.inline for name in names.values()],
                         ['opera', 'history of Rome', 'US politics', 'AI', 'British cinema',
                          'iPhone sales', 'Coffee', 'Opera houses'])

    def test_original_spelling_survives_slug_review_and_cross_source_duplicates(self):
        self.collection.stream.return_value = []
        catalog = self.app.normalize_generated_topics(
            [{'topic': '  Children’s    welfare  ', 'inlineName': 'children’s welfare'}, {'topic': "Children's welfare"}], 3)
        news = self.app.normalize_generated_topics(
            [{'topic': 'Children s welfare'}, {'topic': "US women's tennis"}], 3)
        self.assertEqual(catalog, {'children-s-welfare': self.name('Children’s welfare', 'children’s welfare')})
        verdicts = [dict(index=i, verdict='distinct', match=None) for i in range(2)]
        with patch.object(self.app, 'gen_topics_from_topics', return_value=catalog), \
             patch.object(self.app, 'gen_topics_from_news', return_value=news), \
             patch.object(self.app, 'embed_texts', side_effect=AdmissionChecks.embed), \
             patch.object(self.app, 'judge_topic_neighbors', return_value=verdicts):
            self.app.main()

        self.assertCountEqual(self.collection.document.call_args_list,
                              [call('children-s-welfare'), call('us-women-s-tennis')])
        self.assertCountEqual(self.icon.call_args_list,
                              [call('children-s-welfare', 'Children’s welfare'),
                               call('us-women-s-tennis', "US women's tennis")])
        self.assertCountEqual([c.args[0]['displayName'] for c in self.ref.create.call_args_list],
                              ['Children’s welfare', "US women's tennis"])

    def test_existing_document_never_receives_an_icon_or_run_reset(self):
        self.ref.get.return_value.exists = True
        self.assertFalse(self.app.update_firestore(self.name('AI', 'AI')))
        self.icon.assert_not_called()
        self.ref.create.assert_not_called()
        self.ref.update.assert_not_called()
        self.ref.set.assert_not_called()

    def test_concurrent_creation_never_overwrites_history(self):
        self.ref.create.side_effect = self.app.AlreadyExists('inserted during icon lookup')
        with patch.object(self.app.activity, 'record') as record:
            self.assertFalse(self.app.update_firestore(self.name('Coffee', 'coffee')))
        record.assert_called_once_with('things', 'skipped', 'coffee', 'already_exists')
        self.ref.create.assert_called_once()
        self.ref.update.assert_not_called()
        self.ref.set.assert_not_called()

    def test_missing_icon_prevents_creation(self):
        for error in (TimeoutError(), ConnectionError(), ValueError(), KeyError('icons')):
            with self.subTest(error=type(error)), self.assertLogs(level='WARNING'), \
                 patch.object(self.app.activity, 'record') as record:
                self.icon.side_effect = error
                self.assertFalse(self.app.update_firestore(self.name('Coffee', 'coffee')))
                self.ref.create.assert_not_called()
                record.assert_called_once_with('things', 'error', 'coffee', 'icon_failed', error=error)

    def test_icons_do_not_bypass_failed_review(self):
        self.collection.stream.return_value = [SimpleNamespace(id='tea')]
        with patch.object(self.app, 'gen_topics_from_topics', return_value={'coffee': self.name('Coffee', 'coffee')}), \
             patch.object(self.app, 'gen_topics_from_news', return_value={}), \
             patch.object(self.app, 'embed_texts', side_effect=ConnectionError()), \
             self.assertRaises(ConnectionError):
            self.app.main()
        self.icon.assert_not_called()
        self.collection.document.assert_not_called()

    def test_other_publication_errors_are_not_treated_as_duplicates(self):
        self.ref.create.side_effect = PermissionError('write unavailable')
        with self.assertRaises(PermissionError), patch.object(self.app.activity, 'record') as record:
            self.app.update_firestore(self.name('Coffee', 'coffee'))
        self.ref.create.assert_called_once()
        record.assert_called_once_with('things', 'error', 'coffee', 'publish_failed',
                                       error=self.ref.create.side_effect)

    def test_both_sources_share_one_catalog_and_only_distinct_items_reach_create(self):
        self.collection.stream.return_value = [SimpleNamespace(id='ai')]
        responses = iter([
            ['AI', 'Artificial Intelligence', 'Coffee', 'Cooking'],
            ['Coffee', 'Quantum Mind Theories', 'Baking', 'Bread'],
        ])

        def generate(**kwargs):
            body = {'new_topics': [{'topic': t} for t in next(responses)]}
            return SimpleNamespace(choices=[SimpleNamespace(
                message=SimpleNamespace(content=json.dumps(body)))])

        def judge(model, batch):
            self.assertEqual([x['topic'] for x in batch], ['coffee', 'cooking', 'baking', 'bread'])
            return [dict(index=i, verdict=verdict, match=None) for i, verdict in
                    enumerate(['distinct', 'unsuitable', 'uncertain', 'distinct'])]

        with patch('builtins.print'), \
             patch.object(self.app.activity, 'record') as record, \
             patch.object(self.app.client.chat.completions, 'create', side_effect=generate), \
             patch.object(self.app, 'get_news_topics', return_value='headlines'), \
             patch.object(self.app, 'embed_texts', side_effect=AdmissionChecks.embed), \
             patch.object(self.app, 'judge_topic_neighbors', side_effect=judge):
            self.app.main()
        proposed = [(c.args[2], c.kwargs['source']) for c in record.call_args_list
                    if c.args[1] == 'proposed']
        self.assertEqual(proposed, [
            ('ai', 'catalog'), ('artificial-intelligence', 'catalog'),
            ('coffee', 'catalog'), ('cooking', 'catalog'),
            ('coffee', 'news'), ('quantum-mind-theories', 'news'),
            ('baking', 'news'), ('bread', 'news'),
        ])
        self.assertCountEqual([c for c in record.call_args_list if c.args[1] != 'proposed'], [
            call('things', 'rejected', 'ai', 'already_cataloged', source='catalog'),
            call('things', 'rejected', 'artificial-intelligence', 'retired', source='catalog'),
            call('things', 'rejected', 'cooking', 'unsuitable', source='catalog'),
            call('things', 'rejected', 'coffee', 'duplicate_proposal', source='news'),
            call('things', 'rejected', 'quantum-mind-theories', 'retired', source='news'),
            call('things', 'rejected', 'baking', 'uncertain', source='news'),
            call('things', 'published', 'coffee'), call('things', 'published', 'bread'),
        ])
        self.collection.stream.assert_called_once()
        self.assertCountEqual([c.args[0] for c in self.collection.document.call_args_list],
                         ['coffee', 'bread'])
        self.assertEqual(self.ref.create.call_count, 2)
        for write in self.ref.create.call_args_list:
            self.assertEqual(write.args[0]['runs'], 0)
            self.assertEqual(write.args[0]['comparisonCandidates'], ['ai'])
            self.assertEqual(write.args[0]['icon_svg'], '<svg/>')
            self.assertEqual(write.args[0]['icon_model'], 'gpt-6.1-terra')
        self.ref.set.assert_not_called()

    def test_news_generation_failure_accounts_for_catalog_proposals(self):
        self.collection.stream.return_value = []
        with patch.object(self.app, 'gen_topics_from_topics', return_value={'coffee': self.name('Coffee', 'coffee')}), \
             patch.object(self.app, 'gen_topics_from_news', side_effect=TimeoutError()), \
             patch.object(self.app.activity, 'record') as record, self.assertRaises(TimeoutError):
            self.app.main()
        record.assert_called_once_with('things', 'skipped', 'coffee', 'news_generation_failed', source='catalog')
        self.collection.document.assert_not_called()

    def test_malformed_verdict_prevents_every_write(self):
        self.collection.stream.return_value = [SimpleNamespace(id='ai')]
        with patch.object(self.app, 'gen_topics_from_topics', return_value={'coffee': self.name('Coffee', 'coffee')}), \
             patch.object(self.app, 'gen_topics_from_news', return_value={'bread': self.name('Bread', 'bread')}), \
             patch.object(self.app, 'embed_texts', side_effect=AdmissionChecks.embed), \
             patch.object(self.app, 'judge_topic_neighbors', return_value=[
                 dict(index=0, verdict='distinct', match=None)
             ]), self.assertRaises(ValueError):
            self.app.main()
        self.collection.document.assert_not_called()

    def test_failed_news_source_still_reviews_catalog_candidates(self):
        self.collection.stream.return_value = [SimpleNamespace(id='sportsrivalries')]
        for error in (PermissionError(), TimeoutError(), ValueError()):
            with self.subTest(error=type(error)), \
                 patch.object(self.app, 'gen_topics_from_topics',
                              return_value={'sports-rivalries': self.name('Sports rivalries', 'sports rivalries'),
                                           'coffee': self.name('Coffee', 'coffee')}), \
                 patch.object(self.app, 'get_news_topics', side_effect=error), \
                 patch.object(self.app.activity, 'record') as record, \
                 patch.object(self.app, 'embed_texts', side_effect=AdmissionChecks.embed), \
                 patch.object(self.app, 'judge_topic_neighbors', return_value=[
                     dict(index=0, verdict='distinct', match=None)
                 ]) as judge, patch('builtins.print'), self.assertLogs(level='WARNING'):
                self.app.main()
                record.assert_any_call('things', 'warning', reason='news_unavailable', source='news', error=error)
                self.assertEqual(judge.call_args.args[1][0]['topic'], 'coffee')
                self.collection.document.assert_called_once_with('coffee')
                self.ref.create.assert_called_once()
                self.collection.reset_mock()

    def test_headlines_are_checked_and_malformed_titles_ignored(self):
        with patch.object(self.app, 'get') as get:
            response = get.return_value
            response.json.return_value = {
                'articles': [None, {}, {'title': None}, {'title': '[Removed]'},
                             {'title': 'A story - Publisher'}],
            }
            self.assertEqual(self.app.get_news_topics(), 'A story')
            response.raise_for_status.assert_called_once()
            self.assertNotIn('apiKey', get.call_args.args[0])
            self.assertGreater(get.call_args.kwargs['timeout'], 0)
            response.json.return_value = {'status': 'error'}
            with self.assertRaises(ValueError):
                self.app.get_news_topics()

    def test_no_new_things_is_visible_without_relaxing_review(self):
        self.collection.stream.return_value = [SimpleNamespace(id='coffee')]
        with patch.object(self.app, 'gen_topics_from_topics', return_value={'coffee': self.name('Coffee', 'coffee')}), \
             patch.object(self.app, 'get_news_topics', return_value=''), \
             self.assertLogs(level='WARNING') as logs:
            self.app.main()
        self.assertIn('no new things', ' '.join(logs.output))
        self.collection.document.assert_not_called()


if __name__=='__main__':
    unittest.main()
