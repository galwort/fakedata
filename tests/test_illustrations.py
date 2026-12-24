"""Offline checks for the renderer used by both the timer and the icon packer."""
from importlib.util import find_spec
import json
import unittest
from xml.etree import ElementTree as ET

from api import illustrations


class TerraTests(unittest.TestCase):
    def test_shared_request_contract(self):
        for kind in ('people', 'places', 'things'):
            item = dict(id='42', kind=kind, name='Subject A')
            request = illustrations.request(item)
            self.assertEqual(request['model'], 'gpt-6.1-terra')
            self.assertFalse(request['store'])
            self.assertTrue(request['text']['format']['strict'])
            reference, subject = request['input'][0]['content']
            self.assertTrue(reference['image_url'].startswith('data:image/png;base64,'))
            self.assertEqual(json.loads(subject['text']), dict(item, accent=illustrations.accent('42')))
            self.assertEqual('For a thing,' in request['instructions'], kind == 'things')

    @unittest.skipUnless(find_spec('fontTools'), 'Requires the production vector parser')
    def test_safe_markup_and_geometry(self):
        item = dict(kind='things', name='A & B <title>', id='test')
        def draw(d, paint='accent'):
            return illustrations.render(item, lambda _: {'layers': [{'paint': paint, 'd': d}]})
        path = 'M 6 6 L 30 6 L 30 30 L 6 30 Z'
        result = ET.fromstring(draw(path))
        self.assertEqual(result.find('{*}title').text, item['name'])
        self.assertEqual(len(result.find('{*}g')), 1)
        for bad in ('M1 1Z', 'M1 1L31 700Z', path + '"/><script>', '', 'M0 -30 L30 1 L3 4Z'):
            with self.assertRaises(ValueError):
                draw(bad)
        for paint in ('paper', 'url(foo)', 'invalid'):
            with self.assertRaises(ValueError):
                draw(path, paint)
