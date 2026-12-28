"""Offline fixtures only. Never contact GitHub or npm."""

import unittest
from unittest.mock import patch, call

import recover_040 as r


class Recovery(unittest.TestCase):
    def setUp(self):
        self.api = self.enterContext(patch.object(r.c, "api"))
        self.enterContext(patch.dict(r.ENV, GITHUB_SHA="a" * 40, GITHUB_RUN_ID="123",
                                     DRAFT=str(r.DRAFT), PROOF="proof"))

    def test_collision(self):
        self.api.return_value = [{"ref": "refs/tags/" + r.SLOT}]
        with self.assertRaisesRegex(ValueError, "attempt exists"):
            r.reserve("proof")
        self.api.assert_called_once_with("git/matching-refs/tags/" + r.SLOT)

    def test_lost_race(self):
        self.api.side_effect = [[], {"sha": "b" * 40}, RuntimeError("ref exists")]
        with self.assertRaisesRegex(RuntimeError, "ref exists"):
            r.reserve("proof")
        self.assertEqual([c.args[0] for c in self.api.call_args_list],
                         ["git/matching-refs/tags/" + r.SLOT, "git/tags", "git/refs"])

    def test_draft_identity(self):
        row = dict(id=r.DRAFT, node_id="RE_kwDOWV5uus4dzuYS", target_commitish=r.ORIGINAL,
                   tag_name=r.RELEASE.tag, name=r.RELEASE.title, body=r.RELEASE.notes.read_text(),
                   assets=[], prerelease=False, draft=True, published_at=None)
        self.enterContext(patch.object(r.c, "draft_digest", return_value=r.DRAFT_PROOF))
        revision = self.enterContext(patch.object(r.c, "revision", return_value=r.REVISION))
        self.api.side_effect = [row, []]
        self.assertEqual(r.draft("binding"), row)
        for change in [dict(id=1), dict(target_commitish="a" * 40), dict(assets=[{}]),
                       dict(body="changed"), dict(draft=False), dict(node_id="other")]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.api.side_effect = [dict(row, **change)]
                r.draft("binding")
        revision.return_value = "edited"
        self.api.side_effect = [row]
        with self.assertRaisesRegex(ValueError, "edited draft"):
            r.draft("binding")

    def test_wrong_source_and_replay(self):
        repo = dict(id=r.c.RID, full_name=r.c.REPO)
        row = dict(id=r.OID, workflow_id=457782564, path=r.c.FLOW, event="workflow_run",
                   head_sha=r.ORIGINAL, head_branch="main", run_attempt=1, status="completed",
                   conclusion="failure", repository=repo, head_repository=repo,
                   head_commit=dict(id=r.ORIGINAL, tree_id=r.TREE))
        args = (r.OID, r.ORIGINAL, r.TREE, 457782564, r.c.FLOW, "workflow_run", "failure")
        self.api.return_value = row
        self.assertEqual(r.check_run(*args), row)
        for change in [dict(head_sha="a" * 40), dict(run_attempt=2), dict(path="other")]:
            self.api.return_value = dict(row, **change)
            with self.assertRaises(ValueError):
                r.check_run(*args)

    def test_competing_or_replayed_publisher(self):
        run = dict(id=r.OID, run_attempt=1, status="completed", conclusion="failure")
        self.api.return_value = dict(total_count=1, workflow_runs=[run])
        r.publisher()
        for runs in [[run, run], [dict(run, run_attempt=2)], [dict(run, id=1)], []]:
            self.api.return_value = dict(total_count=len(runs), workflow_runs=runs)
            with self.subTest(runs=runs), self.assertRaises(ValueError):
                r.publisher()

    def test_missing_admission_or_wrong_draft(self):
        with patch.object(r, "authority", return_value="proof"):
            for change in [dict(PROOF="wrong"), dict(DRAFT="1")]:
                with patch.dict(r.ENV, **change), self.assertRaises(ValueError):
                    r.finalize()
        self.api.assert_not_called()

    def test_registry_drift(self):
        with patch.object(r.registry, "registry", return_value=(b"", "wrong")):
            with self.assertRaisesRegex(ValueError, "registry drift"):
                r.public("binding")

    def test_finalize_order(self):
        for name, value in dict(authority="proof", history="binding", public=None,
                                tags=None, publisher=None, reserve=None).items():
            self.enterContext(patch.object(r, name, return_value=value))
        draft = self.enterContext(patch.object(r, "draft"))
        draft.side_effect = [{"draft": True}, {"draft": False}]
        with self.assertRaisesRegex(ValueError, "draft drift"):
            r.finalize()
        self.api.assert_not_called()
        published = dict(id=r.DRAFT, draft=False)
        draft.side_effect = [{}, {}, published]
        self.api.return_value = published
        r.finalize()
        self.assertEqual(self.api.call_args_list, [call(r.PATH, dict(draft=False), finalize=True)])
        self.api.side_effect = TimeoutError
        draft.side_effect = [{}, {}]
        with self.assertRaises(TimeoutError):
            r.finalize()
        self.assertEqual(self.api.call_count, 2)


if __name__ == "__main__":
    unittest.main()
