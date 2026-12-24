"""Offline checks for admission, scoring and publication of daily additions."""
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch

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
    keys = growth.contract(kind)[2]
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
        self.discover.return_value = [item, dict(item, id='unused')]
        self.send.side_effect = [card(kind), card(kind, 10), card(kind, 10)]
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
        keys = growth.contract(kind)[2]
        runs = [card(kind, start)['scores'] for start in (1, 10, 10)]
        self.assertEqual(doc['scores'], {growth.SCORER: [r[k] for r in runs for k in keys]})
        self.assertEqual(self.send.call_count, 3)
        for call in self.send.call_args_list:
            request = call.args[0]
            self.assertEqual(request['model'], growth.SCORER)
            self.assertFalse(request['store'])
            self.assertTrue(request['text']['format']['strict'])
            identity = {k: item[k] for k in ('id', 'name', 'country', 'admin') if k in item}
            self.assertEqual(json.loads(request['input']), identity)
        self.render.assert_called_once()
        self.assertEqual(self.render.call_args.args[0]['features'], item['features'])

    def test_create_one_complete_person(self):
        self.check_publish('people', PERSON)

    def test_create_one_complete_place(self):
        self.check_publish('places', CITY)

    def test_decline_before_drawing_or_publication(self):
        self.send.return_value = DECLINE
        self.assertFalse(self.grow())
        self.send.assert_called_once()
        self.render.assert_not_called()
        self.ref.create.assert_not_called()

    def test_decline_on_later_pass_discards_the_whole_entry(self):
        self.send.side_effect = [card('people'), card('people'), DECLINE]
        self.assertFalse(self.grow())
        self.ref.create.assert_not_called()

    def test_decline_allows_a_second_candidate(self):
        self.discover.return_value = [dict(PERSON, id='Q1'), PERSON]
        self.send.side_effect = [DECLINE] + [card('people')] * 3
        self.assertTrue(self.grow())
        self.ref.create.assert_called_once()
        self.assertEqual(self.ref.create.call_args.args[0]['id'], PERSON['id'])

    def test_rejects_flat_missing_or_insufficient_cards(self):
        valid = card('people')
        flat = dict.fromkeys(valid['scores'], 50)
        for result in (dict(valid, scores=flat), {}, dict(valid, scores=None),
                       dict(valid, scores=[1, 2]), dict(valid, sufficient=False),
                       dict(valid, sufficient=1)):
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

    def test_failure_in_one_section_does_not_skip_the_other(self):
        def run(kind, *args):
            if kind == 'people':
                raise TimeoutError()
            return True

        with patch.object(growth, 'grow', side_effect=run) as grow, self.assertRaises(TimeoutError):
            growth.daily('', self.db, self.send)
        self.assertCountEqual([c.args[0] for c in grow.call_args_list], ['people', 'places'])


class ArchiveCompatibilityTest(unittest.TestCase):
    def asset(self, path):
        assets = Path(__file__).resolve().parents[1] / 'ui/src/assets'
        return json.loads((assets / path).read_text(encoding='utf-8'))

    def test_people_seed_and_score_order_match_static_archive(self):
        people = self.asset('people/registry.json')['people']
        scores = self.asset('people/scores.json')
        seed = growth.SEED['people']
        self.assertCountEqual([(p['id'], p['name']) for p in seed],
                              [(p['id'], p['name'].strip()) for p in people])
        self.assertEqual(len({p['qid'] for p in seed}), len(seed))
        self.assertCountEqual([p['id'] for p in seed], [r[0] for r in scores['rows']])
        self.assertEqual(growth.contract('people')[2], scores['traits'])

    def test_place_seed_and_score_order_match_static_archive(self):
        scores = self.asset('places/scores.json')
        fields = ('id', 'name', 'country')
        self.assertCountEqual(growth.SEED['places'],
                              [{k: p[k] for k in fields} for p in scores['places']])
        self.assertEqual(growth.RUBRICS['places'], scores['questions'])
        self.assertEqual(growth.contract('places')[2], [q['key'] for q in scores['questions']])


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
