import io
import json
from concurrent.futures import ThreadPoolExecutor
from contextlib import redirect_stdout
from types import SimpleNamespace
from unittest import TestCase
from unittest.mock import Mock, patch

from api import activity
from tools.deploy_functions import inspect_activity


class DailyActivityTests(TestCase):
    def setUp(self):
        storage = patch.object(activity, "_destination")
        self.target = storage.start()
        self.addCleanup(storage.stop)
        self.blob = self.target.return_value

    def report(self):
        return json.loads(self.blob.upload_blob.call_args.args[0])

    def test_checkpoint_and_final_report_are_separate_for_each_invocation(self):
        activity.record("things", "proposed", "manual")
        self.target.assert_not_called()
        with activity.capture(past_due=True):
            self.assertEqual(self.report()["state"], "running")
            activity.record("people", "proposed", "Ada Lovelace")
            activity.record("people", "rejected", "Ada Lovelace", "already_cataloged")
        first = self.report()
        self.assertEqual(first["state"], "empty")
        self.assertTrue(first["past_due"])
        self.assertEqual(first["sections"]["people"], {"proposed": 1, "rejected": 1})
        self.assertEqual(first["events"][-1]["subject"], "Ada Lovelace")
        self.assertEqual(first["events"][-1]["reason"], "already_cataloged")
        with activity.capture():
            activity.record("things", "published", "coffee")
        second = self.report()
        self.assertEqual(second["state"], "completed")
        self.assertFalse(second["past_due"])
        self.assertNotEqual(first["id"], second["id"])
        self.assertEqual(self.target.call_count, 2)
        self.assertEqual(second["sections"]["people"], {})
        self.assertIsNone(activity._current)

    def test_parallel_events_cannot_lose_updates_or_overwrite_the_final_state(self):
        def submit(number):
            section = activity.SECTIONS[number % 3]
            activity.record(section, "proposed", str(number))
            activity.record(section, "published", str(number))

        with activity.capture(), ThreadPoolExecutor(max_workers=6) as pool:
            list(pool.map(submit, range(90)))
        snapshots = [json.loads(call.args[0]) for call in self.blob.upload_blob.call_args_list]
        sizes = [len(snapshot["events"]) for snapshot in snapshots]
        self.assertEqual(sizes, sorted(sizes))
        self.assertEqual(sizes[-1], 180)
        self.assertEqual(snapshots[-1]["state"], "completed")
        for section in ("things", "people", "places"):
            self.assertEqual(snapshots[-1]["sections"][section], {"published": 30, "proposed": 30})

    def test_caught_errors_and_warnings_are_never_silent_empty_runs(self):
        error = RuntimeError("never store raw messages")
        error.response = SimpleNamespace(status_code=429)
        with activity.capture():
            activity.record("places", "error", "Málaga", "icon_failed", error=error)
        self.assertEqual(self.report()["state"], "failed")
        event = self.report()["events"][0]
        self.assertEqual((event["http_status"], event["error_type"]), (429, "RuntimeError"))
        self.assertNotIn("never store", json.dumps(self.report()))
        with activity.capture():
            activity.record("things", "warning", reason="news_unavailable")
        self.assertEqual(self.report()["state"], "partial")
        with activity.capture():
            activity.record("places", "error", reason="wikidata_unavailable")
            activity.record("people", "published", "Ada Lovelace")
        self.assertEqual(self.report()["state"], "partial")

    def test_storage_failure_does_not_change_publication_or_mask_the_original_error(self):
        self.blob.upload_blob.side_effect = ValueError("private storage error")
        published = Mock()
        with self.assertLogs(level="WARNING") as captured:
            with activity.capture():
                published()
                activity.record("people", "published", "Ada Lovelace")
            with self.assertRaisesRegex(RuntimeError, "original"):
                with activity.capture():
                    raise RuntimeError("original")
        published.assert_called_once()
        self.assertNotIn("private storage error", str(captured.output))
        self.assertIsNone(activity._current)

    def test_public_diagnostics_report_counts_and_known_reasons_only(self):
        error = RuntimeError("sensitive message")
        error.status_code = 503
        with activity.capture():
            activity.record("places", "proposed", "Private title")
            activity.record("places", "error", "Private title", "icon_failed", error=error)
            activity.record("things", "warning", reason="untrusted_label")
        report = self.report()
        old = dict(report, started_at="2001-01-01T02:00:00.000Z", state="running")
        container = Mock()
        container.list_blobs.return_value = [SimpleNamespace(name="old"), SimpleNamespace(name="recent")]
        container.download_blob.side_effect = lambda key, **kwargs: Mock(
            readall=lambda: json.dumps(old if key == "old" else report).encode())
        output = io.StringIO()
        with redirect_stdout(output):
            inspect_activity(container)
        text = output.getvalue()
        self.assertIn("interrupted or final report missing", text)
        self.assertIn("places proposed=1", text)
        self.assertIn("icon_failed (HTTP 503)", text)
        self.assertIn("failed, past due = False", text)
        for private in ("Private title", "sensitive message", "untrusted_label", report["id"]):
            self.assertNotIn(private, text)
