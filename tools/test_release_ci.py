import copy
import io
import unittest
import zipfile
from unittest.mock import patch

import release_ci as c


class LiveBoundary(unittest.TestCase):
    def test_link(self):
        repo = dict(id=c.RID, full_name=c.REPO)
        push = dict(
            repository=repo,
            head_repository=repo,
            head_sha="sha",
            head_commit=dict(id="sha", tree_id="tree"),
            head_branch="main",
            run_attempt=1,
            id=1,
            workflow_id=456734661,
            path=c.CI,
            event="push",
            status="completed",
            conclusion="success",
        )
        op = dict(
            push,
            id=2,
            workflow_id=3,
            path=c.FLOW,
            event="workflow_run",
            status="in_progress",
            conclusion=None,
        )
        event = dict(action="completed", repository=repo, workflow_run=push)
        args = [event, push, op, "sha", "tree", 1, 2, 3]
        c.event_check(*args)
        for i in range(3):
            for key in push:
                bad = list(args)
                bad[i] = copy.deepcopy(args[i])
                row = bad[i] if i else bad[i]["workflow_run"]
                row[key] = None if row[key] is not None else "success"
                with self.subTest(i=i, key=key), self.assertRaises((ValueError, KeyError, TypeError)):
                    c.event_check(*bad)

    def test_before_write(self):
        with patch.dict(c.ENV, {"SETUP": ""}), patch.object(c, "api", return_value=[]) as gh:
            with self.assertRaises(ValueError):
                c.claim("fixture")
            self.assertTrue(all(len(call.args) == 1 for call in gh.call_args_list))
        with patch.object(c, "api", return_value=[1]) as gh:
            with self.assertRaises(ValueError):
                c.claim("fixture")
            self.assertEqual(gh.call_count, 1)

    def test_no_retry(self):
        with (
            patch.dict(c.ENV, {"GITHUB_SHA": "a" * 40}),
            patch.object(c, "ready"),
            patch.object(c, "api", side_effect=[[], [], [], {"sha": "a" * 40}, TimeoutError]) as gh,
        ):
            with self.assertRaises(TimeoutError):
                c.claim("fixture")
            self.assertEqual(gh.call_count, 5)

    def test_registry(self):
        pkg = dict(name=c.NAME, maintainers=[dict(name="takazudo")], versions={}, time={})
        pkg["dist-tags"] = {}
        c.registration(pkg)
        for field in ["versions", "time"]:
            with self.assertRaises(ValueError):
                c.registration(dict(pkg, **{field: {c.VERSION: {}}}))

    def test_rule(self):
        rule = dict(
            id=1,
            target="tag",
            enforcement="active",
            source=c.REPO,
            updated_at="test",
            source_type="Repository",
            conditions=dict(
                ref_name=dict(exclude=[], include=["refs/tags/" + c.TAG, "refs/tags/" + c.MARK])
            ),
            rules=[dict(type="deletion"), dict(type="update")],
        )
        setup = dict(rule=1, rulesUpdated="test")
        c.retention(rule, setup)
        for bad in [
            dict(bypass_actors=[1]),
            dict(enforcement="evaluate"),
            dict(rules=[]),
            dict(updated_at="other"),
        ]:
            with self.assertRaises(ValueError):
                c.retention(dict(rule, **bad), setup)

    def test_archive(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            for n in ["browser", "imports", "pack", "stable"]:
                z.writestr(n + ".json", b"{}")
        raw = buf.getvalue()
        meta = dict(size_in_bytes=len(raw), digest="sha256:" + c.digest(raw), expired=False)
        self.assertEqual(c.archive(raw, meta), b"{}")
        with self.assertRaises(ValueError):
            c.archive(raw + b"x", meta)
        with self.assertRaises(ValueError):
            c.archive(raw, dict(meta, expired=True))


if __name__ == "__main__":
    unittest.main()
