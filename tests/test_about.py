"""Keep the public examples in sync with the requests used by the scheduled job."""
from html import unescape
import json
from pathlib import Path
import re
import unittest

from api import discovery, growth, illustrations


ROOT = Path(__file__).resolve().parents[1]
ABOUT = (ROOT / 'ui/src/app/pages/about/about.page.html').read_text(encoding='utf-8')


class AboutTest(unittest.TestCase):
    def test_request_and_prompt_excerpts(self):
        # The topic modules load cloud clients at import time. Check their
        # literal excerpts from disk so this test never requires credentials.
        topics = (ROOT / 'api/topics/topics.py').read_text(encoding='utf-8')
        relevance = (ROOT / 'api/scores/relevance.py').read_text(encoding='utf-8')
        brief = (ROOT / 'api/illustrations/brief.txt').read_text(encoding='utf-8')
        examples = [unescape(e) for e in re.findall(r'<pre><code>(.*?)</code></pre>', ABOUT, re.S)]
        request, review, topic, person, place, trend, drawing = examples
        self.assertTrue(request.startswith('GET https://newsapi.org/'))
        self.assertIn(request[4:], topics)
        for kind, excerpt in [('people', person), ('places', place)]:
            self.assertIn(review, discovery._review_instructions(kind))
            self.assertEqual(excerpt, growth.contract(kind)[0].splitlines()[0])
        self.assertIn(topic, topics)
        self.assertIn(trend, relevance)
        self.assertIn(drawing, brief)
        self.assertIn(illustrations.MODEL.replace('gpt-', 'GPT-').replace('-terra', ' Terra'), ABOUT)

    def test_daily_schedule_and_admissions(self):
        timer = json.loads((ROOT / 'api/timer/function.json').read_text(encoding='utf-8'))
        self.assertEqual(timer['bindings'][0]['schedule'], '0 0 2 * * *')
        self.assertIn('02:00 UTC', ABOUT)
        self.assertEqual(growth.PUBLISH_LIMIT, {'people': 2, 'places': 1})
        self.assertGreaterEqual(discovery.LIMIT, max(growth.PUBLISH_LIMIT.values()))
        self.assertIn('up to two people and one city', ' '.join(ABOUT.split()))

    def test_data_credits_remain_available(self):
        credits = (ROOT / 'ui/src/assets/data-credits.html').read_text(encoding='utf-8')
        for credit in ['geonames.org', 'creativecommons.org/licenses/by/4.0/',
                       'pantheon.world', 'creativecommons.org/licenses/by-sa/4.0/']:
            self.assertIn(credit, credits)
