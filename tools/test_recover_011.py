import io
import os
import tempfile
import unittest
from unittest.mock import patch
import recover_011 as r


class Recovery(unittest.TestCase):
    def test_isolated_historical_import(self):
        original = os.getcwd()
        try:
            with tempfile.TemporaryDirectory() as tmp:
                os.chdir(tmp)
                r.Path("tools").mkdir()
                r.Path("tools/icons_registry.py").write_text(
                    "import os\ndef installed(data, release):\n    assert data==b'public' and 'GH_TOKEN' not in os.environ\n"
                )
                r.Path("tools/release_spec.py").write_text("def load(version): assert version == '0.1.1'\n")
                with patch.dict(os.environ, {"GH_TOKEN": "fixture"}):
                    r.historical_install(b"public")
                os.chdir(original)
        finally:
            os.chdir(original)

    def test_protected_operator_readback(self):
        private = b"synthetic-private-archive"
        with (
            patch.object(r, "SETUP_HASH", r.digest(private)),
            patch.object(r.sys, "stdin") as stdin,
            patch.object(r.sys, "stdout", new_callable=io.StringIO) as output,
            patch.object(
                r.subprocess, "check_output", return_value=b'{"login":"Takazudo","id":128233}'
            ) as account,
            patch.object(r.c, "source", return_value=dict(commit="new", tree="tree")),
            patch.object(r, "check_context"),
            patch.object(r.c, "api", return_value=dict(updated_at="time")) as api,
            patch.object(r, "protections") as policies,
            patch.object(r, "draft"),
        ):
            stdin.buffer.read.return_value = b"substituted"
            with self.assertRaises(ValueError):
                r.evidence(5, 6)
            account.assert_not_called()
            stdin.buffer.read.return_value = private + b"\n"
            r.evidence(5, 6)
            account.assert_called_once_with(["gh", "api", "user"], timeout=30)
            api.assert_not_called()
            policies.assert_called_once_with(6, r.TAG_REVISION, True)
            self.assertNotIn(private.decode(), output.getvalue())
            self.assertEqual(r.parse(output.getvalue())["originalSetup"], r.digest(private))

    def test_authority(self):
        r.fresh(1, 2, 3)
        for times in [(1, 2, 3601), (5, 3, 6), (2, 5, 4)]:
            with self.assertRaises(ValueError):
                r.fresh(*times)
        with patch.dict(
            r.ENV, dict(GITHUB_SHA="sha", GITHUB_EVENT_NAME="workflow_dispatch", GITHUB_RUN_ATTEMPT="2")
        ):
            with self.assertRaises(ValueError):
                r.authority()

    def test_wrong_source_or_run(self):
        repo = dict(id=r.c.RID, full_name=r.c.REPO)
        row = dict(
            repository=repo,
            head_repository=repo,
            id=1,
            workflow_id=3,
            path=r.FLOW,
            event="workflow_dispatch",
            head_sha="sha",
            head_branch="main",
            run_attempt=1,
            status="in_progress",
            conclusion=None,
            head_commit=dict(id="sha", tree_id="tree"),
        )
        args = [1, "sha", "tree", 3, r.FLOW, "workflow_dispatch", None]
        with patch.object(r.c, "api", return_value=row):
            r.check_run(*args)
        for field in row:
            with (
                patch.object(r.c, "api", return_value=dict(row, **{field: "other"})),
                self.assertRaises((ValueError, TypeError)),
            ):
                r.check_run(*args)

    def test_artifact(self):
        meta = dict(
            id=r.ART,
            name="icon-evidence-" + r.ORIGINAL,
            digest=r.ARCHIVE,
            expired=False,
            size_in_bytes=342050,
            workflow_run=dict(
                id=r.CI,
                repository_id=r.c.RID,
                head_repository_id=r.c.RID,
                head_sha=r.ORIGINAL,
                head_branch="main",
            ),
            expires_at="2027-03-17T11:37:28Z",
        )
        for bad in [
            dict(expired=True),
            dict(digest="other"),
            dict(id=1),
            dict(expires_at="2025-01-01T00:00:00Z"),
        ]:
            with patch.object(r.c, "api", return_value=dict(meta, **bad)), self.assertRaises(ValueError):
                r.artifact()
        with (
            patch.object(r.time, "time", return_value=1797508800),
            patch.object(r.c, "api", side_effect=[meta, b"bad"]),
            patch.object(r.c, "archive", return_value=b"wrong"),
            self.assertRaisesRegex(ValueError, "receipt"),
        ):
            r.artifact()

    def test_retention(self):
        def rule(ident, updated, refs):
            return dict(
                id=ident,
                updated_at=updated,
                source_type="Repository",
                source=r.c.REPO,
                target="tag",
                enforcement="active",
                conditions=dict(ref_name=dict(include=refs, exclude=[])),
                rules=[dict(type="deletion"), dict(type="update")],
                bypass_actors=[],
            )

        slot = rule(r.TAG_RULE, r.TAG_REVISION, r.protocol.PATTERNS)
        with patch.object(r.c, "api", return_value=slot):
            r.protections(r.TAG_RULE, r.TAG_REVISION)
        for bad in [
            dict(bypass_actors=[1]),
            dict(rules=[]),
            dict(enforcement="disabled"),
            dict(updated_at="stale"),
            dict(target="branch"),
        ]:
            with (
                patch.object(r.c, "api", return_value=dict(slot, **bad)),
                self.assertRaises(ValueError),
            ):
                r.protections(r.TAG_RULE, r.TAG_REVISION)

    def test_missing_attestations(self):
        with (
            patch.object(r, "history"),
            patch.object(r, "public", return_value=b"bytes"),
            patch.object(r.registry, "fetch", return_value=b"{}"),
            patch.object(r.registry, "metadata", return_value="digest"),
            self.assertRaises(KeyError),
        ):
            r.verify_public()

    def test_registry(self):
        with (
            patch.object(r.registry, "registry", return_value=(b"wrong", "other")),
            self.assertRaises(ValueError),
        ):
            r.public()
        with (
            patch.object(r.registry, "registry", side_effect=TimeoutError),
            self.assertRaises(TimeoutError),
        ):
            r.public()

    def test_tag_drift(self):
        with (
            patch.object(
                r.c,
                "api",
                return_value=dict(ref="refs/tags/" + r.RELEASE.tag, object=dict(type="tag", sha="other")),
            ),
            self.assertRaises(ValueError),
        ):
            r.tags()

    def test_draft(self):
        row = dict(
            id=r.DRAFT,
            node_id="RE_kwDOWV5uus4dJX9B",
            target_commitish=r.ORIGINAL,
            tag_name=r.RELEASE.tag,
            name=r.c.NAME + " " + r.VERSION,
            body=r.RELEASE.notes.read_text(),
            assets=[],
            prerelease=False,
            draft=True,
            published_at=None,
        )
        with (
            patch.object(r.c, "revision", return_value=r.REVISION),
            patch.object(r.c, "api", side_effect=[row, []]),
        ):
            r.draft()
        for key in row:
            with (
                patch.object(r.c, "revision", return_value=r.REVISION),
                patch.object(r.c, "api", return_value=dict(row, **{key: "other"})),
                self.assertRaises(ValueError),
            ):
                r.draft()
        with (
            patch.object(r.c, "revision", return_value="edited"),
            patch.object(r.c, "api", return_value=row),
            self.assertRaises(ValueError),
        ):
            r.draft()

    def test_create_only(self):
        env = dict(GITHUB_RUN_ID="3", GITHUB_SHA="source")
        tag = dict(
            tag=r.SLOT,
            sha="id",
            message=r.canonical(dict(run=3, proof="proof", draft=r.DRAFT)),
            object=dict(type="commit", sha="source"),
        )
        ref = dict(ref="refs/tags/" + r.SLOT, object=dict(type="tag", sha="id"))
        with patch.dict(r.ENV, env):
            with patch.object(r.c, "api", side_effect=[[], tag, ref, ref, tag]):
                r.reserve("proof")
            # Existing, racing loser, timeout after create and inconsistent readback.
            for responses in [
                [[ref]],
                [[], tag, FileExistsError],
                [[], tag, TimeoutError],
                [[], tag, ref, dict(ref, ref="wrong")],
            ]:
                with (
                    patch.object(r.c, "api", side_effect=responses) as api,
                    self.assertRaises((ValueError, OSError)),
                ):
                    r.reserve("proof")
                self.assertLessEqual(sum(x.args[0] == "git/refs" for x in api.call_args_list), 1)

    def test_single_patch(self):
        live = dict(id=r.DRAFT, draft=False)
        with (
            patch.dict(r.ENV, dict(PROOF="ok")),
            patch.object(r, "authority", return_value="ok"),
            patch.object(r, "history"),
            patch.object(r, "tags"),
            patch.object(r, "public"),
            patch.object(r, "reserve") as reserve,
        ):
            with patch.dict(r.ENV, dict(PROOF="stale")), self.assertRaises(ValueError):
                r.finalize()
            reserve.assert_not_called()
            with patch.object(r, "history", side_effect=ValueError), self.assertRaises(ValueError):
                r.finalize()
            reserve.assert_not_called()
            with (
                patch.object(r, "draft", side_effect=[{}, {"changed": True}]),
                patch.object(r.c, "api") as api,
                self.assertRaises(ValueError),
            ):
                r.finalize()
            api.assert_not_called()
            for response in [TimeoutError, live]:
                with (
                    patch.object(r, "draft", side_effect=[{}, {}, live]),
                    patch.object(r.c, "api", side_effect=[response]) as api,
                ):
                    if response is TimeoutError:
                        with self.assertRaises(TimeoutError):
                            r.finalize()
                    else:
                        r.finalize()
                    api.assert_called_once_with("releases/488996673", dict(draft=False), finalize=True)


if __name__ == "__main__":
    unittest.main()
