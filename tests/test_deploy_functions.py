from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase
from unittest.mock import patch
from zipfile import ZipFile

from tools import deploy_functions as release


class ReleaseChecks(TestCase):
    def setUp(self):
        workspace = TemporaryDirectory()
        self.addCleanup(workspace.cleanup)
        self.path = Path(workspace.name) / "function.zip"
        with ZipFile(self.path, "w") as package:
            for name in ["host.json", "topics/function.json", "scores/function.json",
                         "timer/function.json", ".python_packages/lib/site-packages/openai/__init__.py"]:
                package.writestr(name, "")
            package.writestr("revision.txt", "revision\n")

    def test_profile_is_for_the_target_app(self):
        xml = '<publishData><publishProfile publishUrl="{}:443" userName="x" userPWD="y"/></publishData>'
        with self.assertRaises(RuntimeError):
            release.authorization(xml.format("example.com"))
        self.assertTrue(release.authorization(xml.format(release.SCM)).startswith("Basic "))
        with self.assertRaises(ValueError):
            release.request(release.SITE, "/", "test")

    def test_wrong_revision_stops_before_upload(self):
        with patch.object(release, "request") as send, self.assertRaises(RuntimeError):
            release.deploy(self.path, "other", "test")
        send.assert_not_called()

    @patch.object(release.time, "sleep")
    @patch.object(release, "request")
    def test_publish_once_and_check_live_revision(self, send, sleep):
        send.side_effect = [
            (202, "/api/deployments/latest?deployer=github-revision", b""),
            (202, None, b""),
            (200, None, b'{"status":4,"deployer":"github-revision"}'),
            (200, None, b'previous'),
            (200, None, b'revision'),
        ]
        release.deploy(self.path, "revision", "test")
        release.check_release("revision")
        first, poll, _, old, ready = send.call_args_list
        self.assertIn("overwriteWebsiteRunFromPackage=true", first.args[1])
        self.assertIn("syncTriggers=true", first.args[1])
        self.assertEqual(poll.args[0], release.SCM)
        self.assertEqual(old.args, (release.SITE, "/api/scores"))
        self.assertEqual(ready.args, old.args)
