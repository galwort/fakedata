import json
import unittest

from firestore_cleanup import PREFIX, execute, load_manifest, get_state


class Response:
    def __init__(self, data=None, status=200):
        self.data, self.status_code = data, status

    def json(self):
        return self.data

    def raise_for_status(self):
        if self.status_code != 200:
            raise ValueError("non-success status")


class Session:
    def __init__(self):
        self.state = {"topics/remove": "time-a", "relevance/remove_1": "time-b", "topics/keep": "time-c"}
        self.posts = []
        self.mode = "normal"

    def post(self, url, json, timeout):
        self.posts.append((url, json))
        if url.endswith(":batchGet"):
            if self.mode == "unverifiable" and len(self.posts) > 2:
                raise TimeoutError()
            return Response([
                {"found": {"name": p, "updateTime": self.state[p[len(PREFIX):]]}}
                if p[len(PREFIX):] in self.state else {"missing": p}
                for p in json["documents"]
            ])
        if self.mode in ("not-committed", "unverifiable"):
            return Response(status=429)
        for write in json["writes"]:
            path = write["delete"][len(PREFIX):]
            if self.state[path] != write["currentDocument"]["updateTime"]:
                raise AssertionError("version precondition mismatch")
            del self.state[path]
        if self.mode == "ambiguous":
            raise TimeoutError()
        return Response()


class CleanupTests(unittest.TestCase):
    def setUp(self):
        self.manifest = {"delete": ["topics/remove", "relevance/remove_1"], "keep": ["topics/keep"]}
        self.session = Session()

    def test_plan_is_read_only(self):
        result = execute(self.session, self.manifest)
        self.assertEqual(result["would_delete"], self.manifest["delete"])
        self.assertEqual(len(self.session.posts), 1)
        self.assertNotIn("time-a", repr(result))

    def test_apply_uses_atomic_preconditions_and_keeps_survivor(self):
        digest = execute(self.session, self.manifest)["plan_sha256"]
        self.assertEqual(execute(self.session, self.manifest, digest)["verified_absent"], 2)
        writes = self.session.posts[2][1]["writes"]
        self.assertEqual([w["currentDocument"]["updateTime"] for w in writes], ["time-a", "time-b"])
        self.assertEqual(self.session.state, {"topics/keep": "time-c"})

    def test_new_versions_need_new_plan(self):
        digest = execute(self.session, self.manifest)["plan_sha256"]
        self.session.state["topics/remove"] = "changed"
        with self.assertRaisesRegex(ValueError, "plan changed"):
            execute(self.session, self.manifest, digest)
        self.assertEqual(len(self.session.posts), 2)

    def test_digest_cannot_reuse_plan_with_delete_and_keep_swapped(self):
        digest = execute(self.session, self.manifest)["plan_sha256"]
        swapped = {"delete": self.manifest["keep"], "keep": self.manifest["delete"]}
        with self.assertRaisesRegex(ValueError, "plan changed"):
            execute(self.session, swapped, digest)
        self.assertEqual(len(self.session.posts), 2)

    def test_timeout_reads_back_without_retry(self):
        digest = execute(self.session, self.manifest)["plan_sha256"]
        self.session.mode = "ambiguous"
        self.assertEqual(execute(self.session, self.manifest, digest)["verified_absent"], 2)
        self.assertEqual(sum(u.endswith(":commit") for u, _ in self.session.posts), 1)

    def test_quota_reports_remaining(self):
        digest = execute(self.session, self.manifest)["plan_sha256"]
        self.session.mode = "not-committed"
        with self.assertRaisesRegex(RuntimeError, "429"):
            execute(self.session, self.manifest, digest)
        self.assertEqual(sum(u.endswith(":commit") for u, _ in self.session.posts), 1)

    def test_protected_record_missing_blocks_plan(self):
        del self.session.state["topics/keep"]
        with self.assertRaisesRegex(ValueError, "protected"):
            get_state(self.session, self.manifest)

    def test_rejects_duplicate_wildcard_and_overlap(self):
        for bad in (["topics/keep"], ["topics/*"], ["topics/remove", "topics/remove"], ["topics/a/sub/a"]):
            with self.assertRaises(ValueError):
                load_manifest(json.dumps({"delete": bad, "keep": ["topics/keep"]}))

    def test_raw_manifest_rejects_repeated_role_key(self):
        raw = '{"delete":["topics/remove"],"keep":["topics/first"],"keep":["topics/keep"]}'
        with self.assertRaisesRegex(ValueError, "Duplicate JSON object key"):
            load_manifest(raw)

    def test_failed_readback_never_retries_the_commit(self):
        digest = execute(self.session, self.manifest)["plan_sha256"]
        self.session.posts.clear()
        self.session.mode = "unverifiable"
        with self.assertRaisesRegex(RuntimeError, "Commit outcome unknown"):
            execute(self.session, self.manifest, digest)
        self.assertEqual(sum(u.endswith(":commit") for u, _ in self.session.posts), 1)

    def test_absent_targets_not_resubmitted(self):
        del self.session.state["topics/remove"]
        digest = execute(self.session, self.manifest)["plan_sha256"]
        self.assertEqual(execute(self.session, self.manifest, digest)["already_absent"], 1)
        self.assertEqual(len(self.session.posts[2][1]["writes"]), 1)


if __name__ == "__main__":
    unittest.main()
