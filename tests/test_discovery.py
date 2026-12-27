"""Offline checks for daily People and Places discovery."""
from io import BytesIO
import json
import unittest
from unittest.mock import Mock, call, patch
from urllib.parse import parse_qs, urlsplit

from api import discovery


def result(title, qid, **fields):
    data = {'item': 'http://www.wikidata.org/entity/' + qid, 'title': title, **fields}
    return {key: {'value': value} for key, value in data.items()}


def reply(*rows):
    return BytesIO(json.dumps({'results': {'bindings': rows}}).encode())


ORWELL = result('George Orwell', 'Q3335', name='George Orwell', birth='1903')
MALAGA = result('Málaga', 'Q8851', code='ES', point='Point(-4.4167 36.7167)')
PERSON = dict(title='George Orwell', birthYear=1903, decision='ready',
              hint='English novelist and essayist', facts=['Wrote Animal Farm', 'Wrote Nineteen Eighty-Four'],
              features=['Thin pencil moustache', 'Dark side-parted hair'])
CITY = dict(title='Málaga', countryCode='ES', decision='ready',
            hint='Mediterranean port in Andalusia',
            facts=['Birthplace of Pablo Picasso', 'Hosts the Feria de Agosto'],
            features=['Alcazaba fortress on the hillside', 'Single completed cathedral tower'])


class DiscoveryTest(unittest.TestCase):
    def setUp(self):
        public = patch.object(discovery, 'urlopen')
        self.http = public.start()
        self.addCleanup(public.stop)

    def run_candidates(self, kind, suggestions, reviews, known=(), headlines=''):
        self.ask = Mock(side_effect=[{'titles': suggestions}, {'reviews': reviews}])
        return list(discovery.discover(kind, headlines, known, self.ask))

    def query(self):
        args, kwargs = self.http.call_args
        self.assertGreater(kwargs['timeout'], 0)
        self.assertIn('FakeDataArchive', args[0].get_header('User-agent'))
        return parse_qs(urlsplit(args[0].full_url).query)['query'][0]

    def test_wikidata_description_stays_out_of_the_blind_review(self):
        self.http.return_value = reply(result('George Orwell', 'Q3335', birth='1903',
                                              description='English writer (1903–1950)'))
        items = self.run_candidates('people', ['George Orwell'], [PERSON])
        self.assertIn('schema:description', self.query())
        self.assertEqual(items[0]['description'], 'English writer (1903–1950)')
        self.assertEqual(self.ask.call_args.args[1], {'titles': ['George Orwell']})

    def test_person_checked_blind_without_headlines_or_supplied_facts(self):
        self.http.return_value = reply(ORWELL)
        news = 'Unverified headline about an award'
        known = [{'id': '73', 'qid': 'Q89', 'name': 'Other Author'}]
        items = self.run_candidates('people', ['George Orwell'], [PERSON], known, news)
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['id'], 'Q3335')
        self.assertEqual(items[0]['source'], 'https://www.wikidata.org/wiki/Q3335')
        self.assertEqual(items[0]['features'], PERSON['features'])
        self.assertEqual(self.ask.call_args_list[0].args[1], {'headlines': news, 'existing': ['Other Author']})
        self.assertEqual(self.ask.call_args.args[1], {'titles': ['George Orwell']})
        for term in ['wdt:P31 wd:Q5', 'wdt:P106', 'wdt:P18', 'FILTER NOT EXISTS', 'wikibase:sitelinks']:
            self.assertIn(term, self.query())

    @patch.object(discovery.activity, 'record')
    def test_logs_title_only_before_screening_with_reasons_for_rejection(self, record):
        self.http.return_value = reply(ORWELL)
        reviews = [dict(PERSON, features=[])]
        titles = ['Known', 'George Orwell', 'George Orwell', 'Unknown', 'unsafe\ntext']
        self.assertEqual(self.run_candidates('people', titles, reviews, [{'name': 'Known', 'id': '1'}],
                                             'Private news text'), [])
        self.assertEqual(record.call_args_list, [
            call('people', 'proposed', 'Known'),
            call('people', 'rejected', 'Known', 'already_cataloged'),
            call('people', 'proposed', 'George Orwell'),
            call('people', 'proposed', 'George Orwell'),
            call('people', 'rejected', 'George Orwell', 'duplicate_proposal'),
            call('people', 'proposed', 'Unknown'),
            call('people', 'proposed', ''),
            call('people', 'rejected', reason='invalid_title'),
            call('people', 'rejected', 'Unknown', 'unverified_identity'),
            call('people', 'rejected', 'George Orwell', 'insufficient_features'),
        ])

    @patch.object(discovery.activity, 'record')
    def test_logging_distinguishes_empty_invalid_and_unavailable(self, record):
        self.assertEqual(self.run_candidates('places', [], []), [])
        record.assert_not_called()
        self.http.return_value = reply(MALAGA)
        self.assertEqual(self.run_candidates('places', ['Málaga'], []), [])
        record.assert_any_call('places', 'error', reason='invalid_review')
        record.assert_any_call('places', 'skipped', 'Málaga', 'invalid_review')
        record.reset_mock()
        self.http.side_effect = TimeoutError()
        self.assertEqual(self.run_candidates('places', ['Málaga'], []), [])
        record.assert_any_call('places', 'error', reason='wikidata_unavailable', error=self.http.side_effect)
        record.assert_called_with('places', 'skipped', 'Málaga', 'wikidata_unavailable')

    @patch.object(discovery.activity, 'record')
    def test_oversized_shortlist_is_logged_and_still_rejected_in_full(self, record):
        titles = ['City ' + str(i) for i in range(discovery.SHORTLIST + 1)]
        self.assertEqual(self.run_candidates('places', titles, []), [])
        self.http.assert_not_called()
        record.assert_any_call('places', 'error', reason='oversized_proposals')
        for title in titles:
            record.assert_any_call('places', 'proposed', title)
            record.assert_any_call('places', 'skipped', title, 'proposal_limit')

    def test_geo_lookup_checks_location_and_uses_the_settlement_id(self):
        self.http.return_value = reply(MALAGA)
        self.assertEqual(self.run_candidates('places', ['Málaga'], [CITY]), [
            dict(id='2514256', qid='Q8851', name='Málaga', source='https://www.geonames.org/2514256',
                 country='Spain', continent='Europe', admin='Andalusia',
                 hint=CITY['hint'], facts=CITY['facts'], features=CITY['features'])
        ])
        self.assertIn('wd:Q515', self.query())
        self.assertEqual(self.ask.call_args.args[1], {'titles': ['Málaga']})

    def test_wrong_country_distant_coordinates_missing_or_ambiguous_identity(self):
        for attributes in [dict(code='DE', point='Point(-4.4167 36.7167)'),
                           dict(code='ES', point='Point(0 0)'), dict(code='ES')]:
            self.http.return_value = reply(result('Málaga', 'Q8851', **attributes))
            self.assertEqual(self.run_candidates('places', ['Málaga'], [CITY]), [])
            self.assertEqual(self.ask.call_count, 1)
        self.http.return_value = reply(ORWELL, result('George Orwell', 'Q3335', birth='1902'))
        self.assertEqual(self.run_candidates('people', ['George Orwell'], [PERSON]), [])

    def test_no_quota_and_no_requests_for_catalog_hits(self):
        self.assertEqual(self.run_candidates('people', [], []), [])
        self.assertEqual(self.run_candidates('places', ['Malaga', 'MÁLAGA'], [CITY],
                                             [{'id': '2514256', 'name': 'Málaga'}]), [])
        self.http.assert_not_called()
        self.assertEqual(self.ask.call_count, 1)

    def test_aliases_and_existing_nobel_qids_keep_their_old_ids(self):
        for kind, result_row, title, existing in [
            ('people', ORWELL, 'George Orwell', {'id': '10', 'name': 'Eric Blair', 'qid': 'Q3335'}),
            ('people', ORWELL, 'George Orwell', {'id': 'Q3335', 'name': 'Eric Blair'}),
            ('places', MALAGA, 'Málaga', {'id': '2514256', 'name': 'Malaka'}),
        ]:
            self.http.return_value = reply(result_row)
            self.assertEqual(self.run_candidates(kind, [title], [], [existing]), [])
            self.assertEqual(self.ask.call_count, 1)

    def test_unverified_or_insufficient_knowledge_never_yields(self):
        for change in [dict(decision='skip'), dict(birthYear=1912), dict(facts=[]),
                       dict(features=['A narrow moustache']), dict(hint=''),
                       dict(features=['Thin moustache', 'thin moustache.']),
                       dict(features=['Thin moustache', 'Second cue unknown']),
                       dict(title='Someone else')]:
            with self.subTest(change=change):
                self.http.return_value = reply(ORWELL)
                self.assertEqual(self.run_candidates('people', ['George Orwell'], [{**PERSON, **change}]), [])
        self.http.return_value = reply(MALAGA)
        self.assertEqual(self.run_candidates('places', ['Málaga'], [dict(CITY, countryCode='IT')]), [])

    @patch.object(discovery.activity, 'record')
    def test_order_and_limit_apply_after_checks(self, record):
        self.http.return_value = reply(
            ORWELL, result('Dolly Parton', 'Q180453', birth='1946'),
            result('Beyoncé', 'Q36153', birth='1981'), result('Ada Lovelace', 'Q7259', birth='1815'))
        reviews = [
            dict(PERSON, decision='skip'),
            dict(decision='ready', title='Dolly Parton', birthYear=1946, hint='American country singer',
                 facts=['Wrote Jolene', 'Founded the Imagination Library'],
                 features=['Big blonde curls', 'Rhinestone stage costume']),
            dict(decision='ready', title='Beyoncé', birthYear=1981, hint='American singer',
                 facts=['Released the album Lemonade', 'Performed with Destiny’s Child'],
                 features=['Long honey-blonde waves', 'Silver Renaissance tour bodysuit']),
            dict(decision='ready', title='Ada Lovelace', birthYear=1815, hint='English mathematician',
                 facts=['Translated Menabrea’s paper', 'Published an algorithm for Bernoulli numbers'],
                 features=['Victorian ringlets', 'Flowered headpiece']),
        ]
        chosen = self.run_candidates('people', ['George Orwell', 'Ada Lovelace', 'Beyoncé', 'Dolly Parton'], reviews)
        self.assertEqual([item['name'] for item in chosen], ['Ada Lovelace', 'Beyoncé'])
        record.assert_any_call('people', 'rejected', 'George Orwell', 'insufficient_knowledge')
        record.assert_any_call('people', 'skipped', 'Dolly Parton', 'candidate_limit')

    def test_discovery_fails_closed_on_incomplete_or_failed_lookups(self):
        for response in [BytesIO(b'<html>unavailable</html>'), reply(),
                         reply(result('George Orwell', 'not-a-qid', birth='1903'))]:
            self.http.return_value = response
            self.assertEqual(self.run_candidates('people', ['George Orwell'], [PERSON]), [])
            self.assertEqual(self.ask.call_count, 1)
        self.http.side_effect = TimeoutError()
        self.assertEqual(self.run_candidates('people', ['George Orwell'], [PERSON]), [])
        self.http.side_effect = None
        self.http.return_value = reply(ORWELL)
        self.assertEqual(self.run_candidates('people', ['George Orwell'], []), [])
