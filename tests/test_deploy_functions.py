import io
import json
from unittest import TestCase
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
            package.writestr("revision.txt", "revision\n")
            package.writestr("host.json", "{}")
            package.writestr(".python_packages/lib/site-packages/openai/__init__.py", "")
        release.inspect_package(data.getvalue(), "revision")
        with self.assertRaises(RuntimeError):
            release.inspect_package(data.getvalue(), "other")
