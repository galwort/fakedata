import importlib.util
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

        self.grow = Mock()
        self.generate = Mock()
        self.score = Mock()
        providers = patch.dict(sys.modules, {
            'topics.topics': SimpleNamespace(main=self.generate, grow_archives=self.grow),
            'scores.relevance': SimpleNamespace(main=self.score),
        })
        providers.start()
        self.addCleanup(providers.stop)

    def test_generation_precedes_scoring_even_when_past_due(self):
        self.score.side_effect = lambda: self.generate.assert_called_once_with()
        with self.assertLogs(level='WARNING'):
            self.timer.main(SimpleNamespace(past_due=True))
        self.score.assert_called_once_with()
        self.grow.assert_called_once_with()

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
