"""Offline checks for admission, scoring and publication of daily additions."""
from base64 import b64decode
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, call, patch

from api import growth


PERSON = dict(id='Q3335', qid='Q3335', name='George Orwell',
              source='https://www.wikidata.org/wiki/Q3335', hint='English novelist',
              facts=['Wrote Animal Farm', 'Wrote Nineteen Eighty-Four'],
              features=['Thin pencil moustache', 'Dark side-parted hair'])
CITY = dict(id='2514256', qid='Q8851', name='Málaga', country='Spain', admin='Andalusia',
            continent='Europe', source='https://www.geonames.org/2514256',
            hint='Mediterranean port', facts=['Birthplace of Picasso', 'Hosts the Feria de Agosto'],
            features=['Alcazaba fortress', 'Single completed cathedral tower'])
SVG = '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="20"/></svg>'
DECLINE = {'sufficient': False, 'scores': None}


def card(kind, start=1):
    # Wire order must not affect the order of scores in the archive.
    keys = list(growth.profile_labels(kind).values())
    values = list(range(start, start + len(keys) - 1)) + [100]
    return {'sufficient': True, 'scores': dict(reversed(list(zip(keys, values))))}


class AlreadyExists(Exception):
    pass


class GrowthTest(unittest.TestCase):
    def setUp(self):
        exceptions = SimpleNamespace(AlreadyExists=AlreadyExists)
        self.install(patch.dict(sys.modules, {'google.api_core.exceptions': exceptions}))
        self.install(patch.object(growth, 'SEED', {
            'people': [dict(id='73', qid='Q89', name='Existing Person')], 'places': [],
        }))
        self.discover = self.install(patch.object(growth.discovery, 'discover', return_value=[PERSON]))
        self.render = self.install(patch.object(growth.illustrations, 'render', return_value=SVG))
        self.send = Mock(return_value=card('people'))
        self.db = Mock()
        self.collection = self.db.collection.return_value
        self.collection.select.return_value.stream.return_value = []
        self.ref = self.collection.document.return_value
        self.ref.get.return_value.exists = False

    def install(self, patcher):
        self.addCleanup(patcher.stop)
        return patcher.start()

    def grow(self, kind='people'):
        return growth.grow(kind, 'Unverified story', self.db, self.send)

    def tearDown(self):
        self.collection.add.assert_not_called()
        self.ref.set.assert_not_called()
        self.ref.update.assert_not_called()
        self.ref.delete.assert_not_called()

    def check_publish(self, kind, item):
        self.discover.return_value = [item]
        starts = {'gpt-6.2-astra': (1, 2, 3), 'claude-fable-5-2': (11, 12, 13)}
        replies = {model: iter(offsets) for model, offsets in starts.items()}
        self.send.side_effect = lambda request: card(kind, next(replies[request['model']]))
        self.assertTrue(self.grow(kind))
        self.db.collection.assert_called_once_with(kind)
        self.collection.document.assert_called_once_with(item['id'])
        self.ref.create.assert_called_once()
        doc = self.ref.create.call_args.args[0]
        for key in ('hint', 'features', 'facts'):
            self.assertNotIn(key, doc)
        for key in item.keys() - {'hint', 'features', 'facts'}:
            self.assertEqual(doc[key], item[key])
        self.assertIsNotNone(doc['insert_time'].utcoffset())
        self.assertEqual(doc['icon_svg'], SVG)
        self.assertEqual(doc['icon_model'], growth.illustrations.MODEL)
        keys = list(growth.profile_labels(kind).values())
        self.assertEqual(doc['scoring_prompt'], 'labels-v1')
        self.assertEqual(set(doc['scores']), set(starts))
        self.assertCountEqual([c.args[0]['model'] for c in self.send.call_args_list], list(starts) * 3)
        for model, offsets in starts.items():
            values = doc['scores'][model]
            runs = [values[i:i + len(keys)] for i in range(0, len(values), len(keys))]
            expected = [[card(kind, start)['scores'][k] for k in keys] for start in offsets]
            self.assertEqual(runs[0], expected[0])
            self.assertCountEqual(runs, expected)
        for call in self.send.call_args_list:
            request = call.args[0]
            self.assertFalse(request['store'])
            self.assertEqual(request['instructions'], growth.contract(kind)[0])
            self.assertEqual(request['text']['format']['schema'], growth.contract(kind)[1])
            self.assertTrue(request['text']['format']['strict'])
            identity = {k: item[k] for k in ('id', 'name', 'country', 'admin') if k in item}
            self.assertEqual(json.loads(request['input']), identity)
        self.render.assert_called_once()
        self.assertEqual(self.render.call_args.args[0]['features'], item['features'])

    def test_description_is_published_but_never_used_as_evidence(self):
        self.check_publish('people', dict(PERSON, description='English writer (1903–1950)'))
        self.assertNotIn('description', self.render.call_args.args[0])

    def test_create_one_complete_person(self):
        self.check_publish('people', PERSON)
        doc = self.ref.create.call_args.args[0]
        self.assertEqual(doc['version'], 2)
        self.assertEqual(doc['scoreKeys'], growth.contract('people')[2])
        for model in growth.SCORERS:
            self.assertEqual(len(doc['scores'][model]), 3 * 38)

    @patch.object(growth.activity, 'record')
    def test_two_people_can_publish_with_six_runs_and_one_drawing_each(self, record):
        second = dict(PERSON, id='Q7259', qid='Q7259', name='Ada Lovelace')
        third = dict(PERSON, id='Q1', qid='Q1', name='Third candidate')
        self.discover.return_value = [PERSON, second, third]
        self.assertTrue(self.grow())
        self.assertEqual(self.collection.document.call_args_list, [call('Q3335'), call('Q7259')])
        self.assertEqual(self.render.call_count, 2)
        self.assertEqual(self.send.call_count, 12)
        self.assertEqual(self.ref.create.call_count, 2)
        for event, person in zip(self.ref.create.call_args_list, [PERSON, second]):
            doc = event.args[0]
            self.assertEqual(doc['id'], person['id'])
            self.assertEqual({m: len(s) for m, s in doc['scores'].items()},
                             {m: 3 * 38 for m in growth.SCORERS})
            record.assert_any_call('people', 'published', person['name'])
        record.assert_called_with('people', 'skipped', third['name'], 'daily_limit')

    def test_second_decline_does_not_undo_first_publication(self):
        self.discover.return_value = [PERSON, dict(PERSON, id='Q7259', name='Ada Lovelace')]
        self.send.side_effect = lambda req: (
            DECLINE if json.loads(req['input'])['id'] == 'Q7259' else card('people'))
        self.assertTrue(self.grow())
        self.ref.create.assert_called_once()
        self.render.assert_called_once()
        self.assertEqual(self.ref.create.call_args.args[0]['id'], PERSON['id'])

    def test_create_one_complete_place(self):
        self.check_publish('places', CITY)
        doc = self.ref.create.call_args.args[0]
        self.assertEqual(doc['version'], 1)
        self.assertNotIn('scoreKeys', doc)

    def test_profile_comparison_is_part_of_the_single_create(self):
        for kind, subject in [('places', CITY), ('people', PERSON)]:
            with self.subTest(kind=kind), patch.object(
                growth.comparisons, 'profile_partner', return_value='100'
            ) as partner:
                self.discover.return_value = [subject]
                self.send.side_effect = lambda req: card(kind, 1 if req['model'] == growth.SCORER else 10)
                self.assertTrue(self.grow(kind))
                doc = self.ref.create.call_args.args[0]
                all_runs = doc['scores'][growth.SCORER] + doc['scores'][growth.FABLE]
                partner.assert_called_once_with(kind, subject, growth.contract(kind)[2], all_runs)
                self.assertEqual(doc['comparisonId'], '100')

    @patch.object(growth.activity, 'record')
    def test_logs_accepted_title_and_unused_alternate_without_publishing_internal_details(self, record):
        self.discover.return_value = [dict(CITY, title='Málaga, Spain'), dict(CITY, name='Other city')]
        self.send.return_value = card('places')
        self.assertTrue(self.grow('places'))
        self.assertEqual(record.call_args_list, [
            call('places', 'published', 'Málaga, Spain'),
            call('places', 'skipped', 'Other city', 'daily_limit'),
        ])
        self.assertNotIn('title', self.ref.create.call_args.args[0])
        self.assertEqual(self.send.call_count, 6)

    @patch.object(growth.activity, 'record')
    def test_logs_model_decline_separately_from_bad_scorecard_or_icon_failure(self, record):
        self.send.return_value = DECLINE
        self.assertFalse(self.grow())
        record.assert_called_once_with('people', 'rejected', 'George Orwell', 'insufficient_knowledge')
        self.send.return_value = {}
        self.assertFalse(self.grow())
        record.assert_called_with('people', 'error', 'George Orwell', 'invalid_scorecard')
        self.send.return_value = card('people')
        self.render.side_effect = TimeoutError()
        with self.assertRaises(TimeoutError):
            self.grow()
        record.assert_called_with('people', 'error', 'George Orwell', 'icon_failed', error=self.render.side_effect)
        self.ref.create.assert_not_called()

    def test_decline_before_drawing_or_publication(self):
        for provider in growth.SCORERS:
            with self.subTest(provider=provider):
                self.send.reset_mock()
                self.send.side_effect = lambda req: DECLINE if req['model'] == provider else card('people')
                self.assertFalse(self.grow())
                self.assertCountEqual([c.args[0]['model'] for c in self.send.call_args_list], growth.SCORERS)
        self.render.assert_not_called()
        self.ref.create.assert_not_called()

    def test_decline_on_later_pass_discards_the_whole_entry(self):
        for provider in growth.SCORERS:
            with self.subTest(provider=provider):
                responses = iter([card('people'), card('people'), DECLINE])
                self.send.side_effect = lambda req: next(responses) if req['model'] == provider else card('people')
                self.assertFalse(self.grow())
        self.ref.create.assert_not_called()

    def test_fable_partial_or_unavailable_never_publishes_astra_only(self):
        for failure, expected in [(dict(sufficient=True, scores={'charisma': 50}), ValueError),
                                  (TimeoutError(), TimeoutError)]:
            with self.subTest(failure=failure):
                replies = Mock(side_effect=[card('people'), card('people'), failure])
                self.send.side_effect = lambda req: replies() if req['model'] == growth.FABLE else card('people')
                with self.assertRaises(expected):
                    self.grow()
                self.assertEqual(replies.call_count, 3)
        self.ref.create.assert_not_called()

    def test_decline_allows_a_second_candidate(self):
        self.discover.return_value = [dict(PERSON, id='Q1'), PERSON]
        self.send.side_effect = lambda request: (
            DECLINE if json.loads(request['input'])['id'] == 'Q1' else card('people'))
        self.assertTrue(self.grow())
        self.ref.create.assert_called_once()
        self.assertEqual(self.ref.create.call_args.args[0]['id'], PERSON['id'])

    def test_rejects_flat_missing_or_insufficient_cards(self):
        valid = card('people')
        flat = dict.fromkeys(valid['scores'], 50)
        for result in (dict(valid, scores=flat), {}, dict(valid, scores=None),
                       dict(valid, scores=[1, 2]), dict(valid, sufficient=False),
                       dict(valid, sufficient=1), dict(valid, unexpected=12)):
            with self.subTest(result=result):
                self.send.return_value = result
                self.assertFalse(self.grow())
        self.ref.create.assert_not_called()
        self.render.assert_not_called()

    def test_rejects_wrong_keys_types_and_ranges(self):
        valid = card('people')['scores']
        key = next(iter(valid))
        missing = valid.copy()
        del missing[key]
        invalid = [missing, dict(valid, extra=10)]
        invalid.extend({**valid, key: v} for v in (0, 101, True, None, '15', 1.5))
        for values in invalid:
            with self.subTest(values=values), self.assertRaises(ValueError):
                self.send.return_value = dict(sufficient=True, scores=values)
                self.grow()
        self.ref.create.assert_not_called()
        self.render.assert_not_called()

    def test_legacy_scorecards_cannot_be_published_for_new_people(self):
        labels = {key: label for key, label, *_ in growth.RUBRICS['people']}
        for old in [asset('people/scores.json')['traits'], sorted(labels)]:
            with self.subTest(width=len(old)), self.assertRaises(ValueError):
                values = {labels[key]: i + 1 for i, key in enumerate(old)}
                self.send.return_value = dict(sufficient=True, scores=values)
                self.grow()
        self.render.assert_not_called()
        self.ref.create.assert_not_called()

    def test_missing_or_oversized_drawing_prevents_publication(self):
        for vector in (None, '', 'é' * 32001):
            with self.subTest(size=len(vector or '')), self.assertRaises(ValueError):
                self.render.return_value = vector
                self.grow()
        self.ref.create.assert_not_called()

    def test_static_and_live_duplicates_are_not_scored(self):
        live = Mock(id=PERSON['id'])
        live.to_dict.return_value = {'name': PERSON['name'], 'qid': PERSON['qid']}
        self.collection.select.return_value.stream.return_value = [live]
        self.discover.return_value = [dict(id='73'), PERSON]
        self.assertFalse(self.grow())
        self.assertEqual(self.discover.call_args.args[2], [
            growth.SEED['people'][0], dict(live.to_dict(), id=live.id)])
        self.collection.document.assert_not_called()
        self.send.assert_not_called()

    def test_duplicate_between_stream_and_lookup_is_not_scored(self):
        self.ref.get.return_value.exists = True
        self.assertFalse(self.grow())
        self.send.assert_not_called()
        self.ref.create.assert_not_called()

    def test_create_race_never_overwrites_or_adds_another_entry(self):
        self.discover.return_value = [PERSON, dict(PERSON, id='Q2')]
        self.ref.create.side_effect = AlreadyExists()
        self.assertFalse(self.grow())
        self.ref.create.assert_called_once()

    @patch.object(growth.activity, 'record')
    def test_publish_failure_skips_alternate_and_never_reports_publication(self, record):
        self.discover.return_value = [PERSON, dict(PERSON, name='Other author', id='Q2')]
        self.ref.create.side_effect = TimeoutError()
        with self.assertRaises(TimeoutError):
            self.grow()
        self.assertEqual(record.call_args_list, [
            call('people', 'error', 'George Orwell', 'publish_failed', error=self.ref.create.side_effect),
            call('people', 'skipped', 'Other author', 'section_failed'),
        ])
        self.ref.create.assert_called_once()

    @patch.object(growth.activity, 'record')
    def test_failure_in_one_section_does_not_skip_the_other(self, record):
        error = TimeoutError()

        def run(kind, *args):
            if kind == 'people':
                raise error
            return True

        with patch.object(growth, 'grow', side_effect=run) as grow, self.assertRaises(TimeoutError):
            growth.daily('', self.db, self.send)
        self.assertCountEqual([c.args[0] for c in grow.call_args_list], ['people', 'places'])
        self.assertCountEqual(record.call_args_list, [
            call('people', 'started'), call('places', 'started'),
            call('people', 'failed', reason='growth', error=error), call('places', 'completed'),
        ])


UI = Path(__file__).resolve().parents[1] / 'ui/src'


def asset(path):
    return json.loads((UI / 'assets' / path).read_text(encoding='utf-8'))


class ArchiveCompatibilityTest(unittest.TestCase):
    def test_people_seed_matches_static_archive(self):
        people = asset('people/registry.json')['people']
        scores = asset('people/scores.json')
        supplement = asset('people-supplement.json')
        seed = growth.SEED['people']
        self.assertCountEqual([(p['id'], p['name']) for p in seed],
                              [(p['id'], p['name'].strip()) for p in people + supplement])
        self.assertEqual(len({p['qid'] for p in seed}), len(seed))
        self.assertEqual(len({p['id'] for p in seed}), len(seed))
        self.assertCountEqual([p['id'] for p in people], [r[0] for r in scores['rows']])

    def test_supplemental_people_have_complete_icons_and_scorecards(self):
        qids = {p['id']: p['qid'] for p in growth.SEED['people']}
        for doc in asset('people-supplement.json'):
            with self.subTest(name=doc['name']):
                self.assertEqual(qids[doc['id']], doc['qid'])
                self.assertEqual(doc['id'], doc['qid'])
                self.assertEqual(doc['version'], 2)
                self.assertEqual(doc['icon_model'], growth.illustrations.MODEL)
                self.assertTrue(doc['icon_svg'].startswith('<svg'))
                self.assertEqual(doc['scoreKeys'], growth.PEOPLE_KEYS)
                self.assertCountEqual(doc['scores'], growth.SCORERS)
                for values in doc['scores'].values():
                    self.assertEqual(len(values), 3 * len(doc['scoreKeys']))
                    self.assertTrue(all(type(x) is int and 1 <= x <= 100 for x in values))

    def test_everyday_scores_cover_both_models_for_every_original_and_daily_id_in_the_release(self):
        original = asset('people/scores.json')
        extra = asset('people/everyday.json')
        self.assertEqual(extra['version'], 1)
        self.assertEqual(extra['providers'], original['providers'])
        self.assertEqual(len(extra['providers']), 2)
        expected = {row[0] for row in original['rows']} | {'Q23', 'Q91'}
        self.assertCountEqual([row[0] for row in extra['rows']], expected)
        for _, astra, claude in extra['rows']:
            for values in (astra, claude):
                scores = b64decode(values, validate=True)
                self.assertEqual(len(scores), 3 * len(extra['traits']))
                self.assertTrue(all(1 <= n <= 100 for n in scores))

    def test_daily_people_contract_uses_only_published_skills_in_key_order(self):
        # The UI keeps the original 55 tuples first, then the 17 everyday skills.
        source = (UI / 'app/pages/people/people-data.ts').read_text(encoding='utf-8')
        tuples, _ = json.JSONDecoder().raw_decode(source.partition('export const RUBRICS =')[2].lstrip())
        self.assertEqual(growth.RUBRICS['people'], sorted(tuples))
        original = sorted(row[0] for row in tuples[:55])
        everyday = sorted(row[0] for row in tuples[55:])
        self.assertEqual(original, asset('people/scores.json')['traits'])
        self.assertEqual(len(everyday), 17)
        self.assertIn('intelligence', everyday)
        supplement = asset('people/everyday.json')
        self.assertEqual(supplement['rubric'], 'everyday-17-v1')
        self.assertEqual(everyday, supplement['traits'])

        instruction, schema, keys = growth.contract('people')
        self.assertEqual(len(keys), 38)
        self.assertEqual(keys, sorted(set(keys)))
        self.assertEqual(keys, growth.PEOPLE_KEYS)
        self.assertTrue(set(growth.comparisons.profiles()['people']['axes']).issubset(keys))
        scorecard = schema['properties']['scores']['anyOf'][0]
        public_labels = [row[1] for row in sorted(tuples) if row[0] in keys]
        self.assertEqual(list(scorecard['properties']), public_labels)
        self.assertEqual(scorecard['required'], public_labels)
        self.assertEqual(instruction.splitlines()[2:], public_labels)
        self.assertNotIn('typical', instruction)
        for key, label, behavior, _ in tuples:
            self.assertNotIn(behavior, instruction)
            if key in keys:
                self.assertEqual(scorecard['properties'][label], {'type': 'integer', 'minimum': 1, 'maximum': 100})
            else:
                self.assertNotIn(label, instruction.splitlines())
                self.assertNotIn(label, scorecard['properties'])
        labels = {key: label for key, label, _, _ in tuples}
        self.assertEqual([labels[k] for k in ('empathy', 'empathy_response', 'curiosity', 'curiosity_interest')],
                         ['Perspective-taking', 'Empathy', 'Inquiry', 'Curiosity'])

    def test_place_seed_and_score_order_match_static_archive(self):
        scores = asset('places/scores.json')
        fields = ('id', 'name', 'country')
        self.assertCountEqual(growth.SEED['places'],
                              [{k: p[k] for k in fields} for p in scores['places']])
        self.assertEqual(growth.RUBRICS['places'], scores['questions'])
        instruction, schema, keys = growth.contract('places')
        self.assertEqual(keys, [q['key'] for q in scores['questions']])
        labels = [q['name'] for q in scores['questions']]
        self.assertEqual(instruction.splitlines()[2:], labels)
        self.assertEqual(schema['properties']['scores']['anyOf'][0]['required'], labels)
        for item in scores['questions']:
            self.assertNotIn(item['question'], instruction)

    def test_scoring_uses_public_labels_and_preserves_distinct_storage_keys(self):
        expected = {'empathy_response': 82, 'curiosity': 71, 'curiosity_interest': 13}
        def respond(request):
            scores = card('people')
            scores['scores'].update({'Empathy': 82, 'Inquiry': 71, 'Curiosity': 13})
            self.assertNotIn('Perspective-taking', json.dumps(request))
            self.assertNotIn('empathy_response', json.dumps(request))
            self.assertNotIn('curiosity_interest', json.dumps(request))
            return scores
        for model in growth.SCORERS:
            values = growth.score('people', {'name': 'Example'}, respond, model)
            ordered = dict(zip(growth.contract('people')[2], values))
            self.assertEqual({key: ordered[key] for key in expected}, expected)


class ProviderTest(unittest.TestCase):
    def test_only_complete_single_structured_outputs_from_requested_model(self):
        client = Mock()
        content = {'type': 'output_text', 'text': '{"sufficient":false,"scores":null}'}
        output = [{'type': 'message', 'content': [content]}]
        response = {'status': 'completed', 'output': output, 'model': growth.SCORER}
        request = {'model': growth.SCORER}
        with patch.dict(sys.modules, {'httpx': client}):
            client.post.return_value.json.return_value = response
            self.assertEqual(growth.provide('unused', request), DECLINE)
            for change in ({'status': 'incomplete'}, {'model': 'other'}, {'output': []},
                           {'output': output * 2}):
                with self.subTest(change=change), self.assertRaises(ValueError):
                    client.post.return_value.json.return_value = {**response, **change}
                    growth.provide('unused', request)
            client.post.return_value.json.return_value = response
            content['text'] = '{"scores":{"a":1,"a":2}}'
            with self.assertRaises(ValueError):
                growth.provide('unused', request)
            content['type'] = 'refusal'
            with self.assertRaises(growth.Declined):
                growth.provide('unused', request)
