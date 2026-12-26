import io
import json
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch
from zipfile import ZipFile

from tools import deploy_functions as release


class ReleaseChecks(TestCase):
    def test_profile_is_for_the_target_app(self):
        xml = '<publishData><publishProfile publishUrl="{}:443" userName="x" userPWD="y"/></publishData>'
        with self.assertRaises(RuntimeError):
            release.authorization(xml.format("example.com"))
        self.assertTrue(release.authorization(xml.format(release.SCM)).startswith("Basic "))

    def test_exact_private_zip_and_storage_account_required(self):
        settings = {"website_run_from_package": "https://test.blob.core.windows.net/build/app.zip",
                    "azurewebjobsstorage": "AccountName=test;Other=unused"}
        self.assertEqual(release.package_target(settings)[1:3], ("build", "app.zip"))
        for url in ("http://test.blob.core.windows.net/build/app.zip",
                    "https://other.blob.core.windows.net/build/app.zip",
                    "https://test.blob.core.windows.net/build/app.zip?sig=example",
                    "https://test.blob.core.windows.net/build/../app.zip"):
            with self.assertRaises(RuntimeError):
                release.package_target(dict(settings, website_run_from_package=url))

    def test_package_layout_and_revision(self):
        data = io.BytesIO()
        with ZipFile(data, "w") as package:
            for name in release.FUNCTIONS:
                package.writestr(f"{name}/function.json",
                                 json.dumps({"bindings": [{"schedule": "0 0 2 * * *"}]}))
                package.writestr(f"{name}/__init__.py", "")
            package.writestr("refresh.py", "")
            package.writestr("activity.py", "")
            package.writestr("revision.txt", "revision\n")
            package.writestr("host.json", "{}")
            package.writestr(".python_packages/lib/site-packages/openai/__init__.py", "")
            package.writestr(".python_packages/lib/site-packages/azure/storage/blob/__init__.py", "")
        release.inspect_package(data.getvalue(), "revision")
        with self.assertRaises(RuntimeError):
            release.inspect_package(data.getvalue(), "other")

    def test_timer_check_reads_only_the_production_timer_status(self):
        hosts = Mock()
        timer = "timers/fa-fakedata/Microsoft.Azure.WebJobs.Script.WebHost.Functions.timer/status"
        names = [timer, "timers/fa-fakedata/other/status", "timers/another/timer/status"]
        hosts.list_blobs.return_value = [SimpleNamespace(name=name) for name in names]
        hosts.download_blob.return_value.readall.return_value = json.dumps({
            "Last": "2026-12-23T02:00:00+00:00", "Next": "private", "Other": "other"
        })
        hosts.get_blob_client.return_value.exists.return_value = False
        with patch("builtins.print") as output:
            release.inspect_timer(hosts)
        hosts.list_blobs.assert_called_once_with(name_starts_with="timers/fa-fakedata/")
        hosts.download_blob.assert_called_once_with(timer, offset=0, length=4096)
        output.assert_called_once_with("Timer Last: 2026-12-23T02:00:00+00:00")
