"""Offline checks for the optional daily homepage comparison step."""
import json
import unittest
from unittest.mock import Mock, patch

from api import comparisons
from tools import comparison_seed, thing_comparison_seed


class ProfileChecks(unittest.TestCase):
    def test_seed_matches_public_score_averages_and_default_axes(self):
        self.assertEqual(comparison_seed.build(), comparisons.profiles())

    def test_both_profiles_need_a_lead_and_a_shared_context(self):
        axes = list('abcdef')
        groups = {
            'writer': {
                'self': [16, 99, 50, 50, 50, 50],
                'near': [40, 70, 50, 51, 52, 53],
                'one-sided': [20, 20, 20, 20, 20, 20],
                'far': [10, 95, 65, 65, 65, 65],
                'contrast': [20, 92, 50, 50, 50, 51],
            },
            'physicist': {'unrelated': [10, 90, 50, 50, 50, 50]},
        }
        # The published means in axis order are 50, 70, 50, 50, 50, 50.
        runs = [50, 87, 50, 50, 50, 50, 50] * 2 + [50, 36, 50, 50, 50, 50, 50]
        candidate = {'id': 'self', 'description': 'American novelist (1899–1961)'}
        seed = {'people': {'axes': axes, 'groups': groups}}
        with patch.object(comparisons, 'profiles', return_value=seed):
            args = ('people', candidate, list('cbdxefa'), runs)
            self.assertEqual(comparisons.profile_partner(*args), 'contrast')
            del groups['writer']['contrast']
            self.assertIsNone(comparisons.profile_partner(*args))
            candidate['description'] = 'American scientist'
            self.assertIsNone(comparisons.profile_partner(*args))

    def test_place_requires_same_country(self):
        seed = {'places': {'axes': list('abcdef'), 'groups': {
            'Spain': {'2': [20, 80, 50, 54, 52, 50]},
        }}}
        with patch.object(comparisons, 'profiles', return_value=seed):
            def match(country):
                return comparisons.profile_partner(
                    'places', {'id': '1', 'country': country}, list('abcdef'), [50] * 18)
            self.assertEqual(match('Spain'), '2')
            self.assertIsNone(match('Portugal'))

    def test_comparison_uses_the_mean_of_both_models(self):
        seed = {'places': {'axes': list('abcdef'), 'groups': {
            'Spain': {'2': [20, 80, 50, 54, 52, 50]},
        }}}
        with patch.object(comparisons, 'profiles', return_value=seed):
            def match(runs):
                return comparisons.profile_partner(
                    'places', {'id': '1', 'country': 'Spain'}, list('abcdef'), runs)
            # Neither provider alone has enough close axes. The six-run mean is 50.
            astra = [30] * 18
            fable = [70] * 18
            self.assertIsNone(match(astra))
            self.assertIsNone(match(fable))
            self.assertEqual(match(astra + fable), '2')


class TrendChecks(unittest.TestCase):
    def test_sustained_crossover_and_opening_or_closing_gaps(self):
        baseline = [0.5] * 41
        for other in ([i / 40 for i in range(41)], [0.5] * 21 + [0.9] * 20,
                      [0.1] * 17 + [0.45] * 24):
            self.assertGreater(comparisons.trend_strength(baseline, other), 0)
        for other in (baseline, [0.49, 0.51] * 20 + [0.49], [0.90] * 41,
                      [1] + [0.5] * 39 + [0]):
            self.assertEqual(comparisons.trend_strength(baseline, other), 0)

    def test_seed_matches_the_public_archive(self):
        data = json.loads(thing_comparison_seed.SOURCE.read_text(encoding='utf-8'))
        self.assertEqual(thing_comparison_seed.build(data), comparisons.thing_series())

    def test_seed_weights_three_models_equally_for_every_year(self):
        archive = {
            'firstYear': 1980, 'models': ['gpt-6.2-astra', 'claude-fable-5-2'],
            'scores': {'coffee': [[10] * 41 + [20] * 41 + [30] * 41,
                                  [40] * 41 + [60] * 41 + [80] * 41]},
            'legacyMean': {'coffee': [i + .5 for i in range(41)]},
        }
        expected = [round((i + .5 + 20 + 60) / 300, 12) for i in range(41)]
        self.assertEqual(thing_comparison_seed.build(archive), {'coffee': expected})
        archive['scores']['coffee'][0].pop()
        with self.assertRaises(ValueError):
            thing_comparison_seed.build(archive)

    @patch.object(comparisons, 'thing_series', return_value={'tea': [i / 40 for i in range(41)]})
    def test_seeded_neighbors_use_no_firestore_reads(self, _):
        db = Mock()
        self.assertEqual(comparisons.thing_partner(db, 'coffee', [.5] * 41, ['tea']), 'tea')
        db.collection.assert_not_called()
        db.get_all.assert_not_called()

    @patch.object(comparisons, 'thing_series', return_value={'tea': [i / 80 for i in range(41)]})
    def test_new_neighbor_uses_its_published_mean_and_competes_with_seed(self, _):
        db = Mock()
        milk = Mock(id='milk')
        milk.to_dict.return_value = {'homeSeries': [i / 40 for i in range(41)]}
        db.get_all.return_value = [milk]
        peers = ['tea', 'milk', 'milk']
        self.assertEqual(comparisons.thing_partner(db, 'coffee', [.5] * 41, peers), 'milk')
        db.collection.assert_called_once_with('topics')
        db.collection.return_value.document.assert_called_once_with('milk')
        self.assertEqual(db.get_all.call_args.kwargs,
                         {'field_paths': ['homeSeries'], 'retry': None, 'timeout': 3})
        db.get_all.side_effect = TimeoutError('private details')
        with self.assertLogs(level='WARNING') as logs:
            self.assertEqual(comparisons.thing_partner(db, 'coffee', [.5] * 41, peers), 'tea')
        self.assertNotIn('private details', str(logs.output))

    @patch.object(comparisons, 'thing_series', return_value={})
    def test_missing_or_incomplete_runs_are_not_zero_filled(self, _):
        db = Mock()
        incomplete = Mock(id='tea')
        incomplete.to_dict.return_value = {'homeSeries': [0, 1]}
        missing = Mock(id='milk')
        missing.to_dict.return_value = None
        invalid = Mock(id='soda')
        invalid.to_dict.return_value = {'homeSeries': [True] * 41}
        db.get_all.return_value = [incomplete, missing, invalid]
        peers = ['coffee', 'ai-in-news-media', 'bangladeshi-politics', 'missing/id', 'milk', 'tea', 'soda']
        self.assertIsNone(comparisons.thing_partner(db, 'coffee', [0.5] * 41, peers))
        self.assertEqual(len(db.get_all.call_args.args[0]), 3)
