"""Cross-check the static releases against the same keys used in production."""
import json
from pathlib import Path
from unittest import TestCase

from api import growth
from tools.home_snapshot import snapshot


def asset(name):
    path = Path(__file__).resolve().parents[1] / 'ui' / 'src' / 'assets' / (name + '.json')
    return json.loads(path.read_text(encoding='utf8'))


class PublishedScoreTest(TestCase):
    def test_home_snapshot_omits_withdrawn_things_and_links_to_them(self):
        topic = {'runs': 6, 'modified_time': '2026-12-29T00:00:00Z', 'comparisonId': 'bangladeshi-politics'}
        topics = [(key, topic) for key in ('bangladesh', 'ai-in-news-media', 'bangladeshi-politics')]
        run = {'topic': 'bangladesh', **{str(year): .5 for year in range(1980, 2021)}}
        rows = list(snapshot(topics, [('1', run)], {'bangladesh'}))
        self.assertEqual([row['id'] for row in rows], ['bangladesh'])
        self.assertNotIn('comparisonId', rows[0])

    def test_profile_supplement_keys_match_destination(self):
        supplement = asset('profile-frontier')
        original = asset('people/scores')['traits']
        self.assertEqual(len(supplement['people']), 6)
        self.assertEqual(len(supplement['places']), 4)
        for section, profiles in supplement.items():
            # Historical supplements use the full key order of the release they extend.
            full = (sorted(original + asset('people/everyday')['traits']) if section == 'people'
                    else growth.contract(section)[2])
            for key, profile in profiles.items():
                with self.subTest(section=section, key=key):
                    keys = original if section == 'people' and key in ('Q23', 'Q91') else full
                    self.assertEqual(profile['keys'], keys)
                    self.assertEqual(len(profile['values']), 3 * len(keys))
                    self.assertTrue(all(type(v) is int and 1 <= v <= 100 for v in profile['values']))

    def test_all_rescored_things_have_three_complete_runs_from_each_model(self):
        archive = asset('thing-frontier')
        self.assertEqual(archive['models'], list(growth.SCORERS))
        self.assertEqual(archive['firstYear'], 1980)
        self.assertEqual(len(archive['scores']), 373)
        self.assertEqual(archive['scores'].keys(), archive['legacyMean'].keys())
        self.assertNotIn('ai-in-news-media', archive['scores'])
        for key, scores in archive['scores'].items():
            with self.subTest(thing=key):
                self.assertEqual(len(scores), 2)
                for packed in scores:
                    self.assertEqual(len(packed), 3 * 41)
                    self.assertTrue(all(type(v) is int and 0 <= v <= 100 for v in packed))
                legacy = archive['legacyMean'][key]
                self.assertEqual(len(legacy), 41)
                self.assertTrue(all(0 <= value <= 100 for value in legacy))
