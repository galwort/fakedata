import importlib.util
import json
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

from api import refresh


class TimerChecks(unittest.TestCase):
    def setUp(self):
        # Discovery must not need secrets, network access or provider clients.
        path = Path(__file__).resolve().parents[1] / 'api/timer/__init__.py'
        spec = importlib.util.spec_from_file_location('_test_timer', path)
        self.timer = importlib.util.module_from_spec(spec)
        functions = SimpleNamespace(TimerRequest=object)
        modules = {
            'azure': SimpleNamespace(functions=functions),
            'azure.functions': functions,
            'refresh': refresh,
        }
        with patch.dict(sys.modules, modules):
            spec.loader.exec_module(self.timer)

        packages = patch.object(refresh, "PACKAGES", Mock(is_dir=lambda: False))
        packages.start()
        self.addCleanup(packages.stop)
        storage = patch("api.activity._destination", return_value=Mock())
        self.blob = storage.start().return_value
        self.addCleanup(storage.stop)

        self.grow = Mock()
        self.generate = Mock()
        self.score = Mock()
        providers = patch.dict(sys.modules, {
            'topics.topics': SimpleNamespace(main=self.generate, grow_archives=self.grow),
            'scores.relevance': SimpleNamespace(main=self.score),
        })
        providers.start()
        self.addCleanup(providers.stop)

    def report(self):
        return json.loads(self.blob.upload_blob.call_args.args[0])

    def test_generation_precedes_scoring_even_when_past_due(self):
        self.score.side_effect = lambda: self.generate.assert_called_once_with()
        with self.assertLogs(level='WARNING'):
            self.timer.main(SimpleNamespace(past_due=True))
        self.score.assert_called_once_with()
        self.grow.assert_called_once_with()
        self.assertTrue(self.report()['past_due'])
        self.assertEqual(self.report()['state'], 'empty')

    def test_generation_error_still_drains_queue_and_fails_timer(self):
        self.generate.side_effect = RuntimeError('review failed')
        with self.assertRaisesRegex(RuntimeError, 'review failed'):
            self.timer.main(SimpleNamespace(past_due=False))
        self.score.assert_called_once_with()
        self.grow.assert_called_once_with()

    def test_scoring_error_fails_timer(self):
        self.score.side_effect = RuntimeError('scoring failed')
        with self.assertRaisesRegex(RuntimeError, 'scoring failed'):
            self.timer.main(SimpleNamespace(past_due=False))
        self.generate.assert_called_once_with()
        self.assertEqual(self.report()['state'], 'failed')
        failures = [event for event in self.report()['events'] if event['action'] == 'failed']
        self.assertEqual([event['reason'] for event in failures], ['scoring'])

    def test_concurrent_failures_are_recorded_even_when_another_error_escapes(self):
        self.generate.side_effect = RuntimeError('generation error')
        self.grow.side_effect = ValueError('discovery error')
        self.score.side_effect = TimeoutError('scoring error')
        with self.assertRaises(TimeoutError):
            self.timer.main(SimpleNamespace(past_due=False))
        failures = {e['reason']: e['error_type'] for e in self.report()['events'] if e['action'] == 'failed'}
        self.assertEqual(failures, dict(generation='RuntimeError', discovery='ValueError', scoring='TimeoutError'))
