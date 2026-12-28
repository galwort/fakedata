import importlib.util
import os
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch

from api import refresh


class PackagedRefreshTests(TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        # Use a separate script and package tree, as in the Azure ZIP.
        script = self.root / "refresh.py"
        script.write_bytes(Path(refresh.__file__).read_bytes())
        (self.root / "activity.py").write_bytes(Path(refresh.__file__).with_name("activity.py").read_bytes())
        no_storage = patch.dict(os.environ, {"AzureWebJobsStorage": ""})
        no_storage.start()
        self.addCleanup(no_storage.stop)
        spec = importlib.util.spec_from_file_location("packaged", script)
        self.job = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(self.job)
        self.job.PACKAGES.mkdir(parents=True)
        (self.job.PACKAGES / "client.py").write_text("source = 'packaged'")
        for module, filename in (("topics", "topics"), ("scores", "relevance")):
            folder = self.root / module
            folder.mkdir()
            (folder / "__init__.py").touch()
            (folder / f"{filename}.py").write_text(
                "from client import source\n"
                "from pathlib import Path\n"
                "def grow_archives(): pass\n"
                "def archive_ready(): return True\n"
                "def main():\n"
                "    with (Path(__file__).parents[1] / 'calls').open('a') as f:\n"
                f"        f.write('{module}:' + source + '\\n')\n"
            )
        self.calls = self.root / "calls"

    def test_daily_job_ignores_host_pythonpath(self):
        host = self.root / "host"
        host.mkdir()
        (host / "client.py").write_text("raise AttributeError('host library')")
        with patch.dict(os.environ, {"PYTHONPATH": str(host)}), self.assertLogs(level="INFO") as logs:
            self.job.run("daily", past_due=True)
        self.assertEqual(self.calls.read_text().splitlines(), ["topics:packaged", "scores:packaged"])
        self.assertIn(" empty ", "".join(logs.output))

    def test_readiness_and_manual_stages(self):
        self.assertTrue(self.job.run("ready"))
        self.assertFalse(self.calls.exists())
        self.job.run("generate")
        self.assertEqual(self.calls.read_text(), "topics:packaged\n")
        self.job.run("score")
        self.assertEqual(self.calls.read_text().splitlines(), ["topics:packaged", "scores:packaged"])

    def test_failure_preserves_type_and_attempts_scoring_without_leaking_message(self):
        (self.root / "topics" / "topics.py").write_text(
            "import os\ndef grow_archives(): pass\ndef main():\n    raise ValueError(os.environ['TEST_DETAIL'])\n"
        )
        with patch.dict(os.environ, {"TEST_DETAIL": "private detail"}), \
                self.assertLogs(level="INFO") as logs, \
                self.assertRaisesRegex(self.job.RefreshFailed, "^ValueError$"):
            self.job.run("daily")
        self.assertNotIn("private detail", "".join(logs.output))
        self.assertIn(" failed ", "".join(logs.output))
        self.assertEqual(self.calls.read_text(), "scores:packaged\n")
