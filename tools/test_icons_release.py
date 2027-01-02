"""Offline checks of the version-aware release protocol. No network, tags or publication."""

import base64
from contextlib import contextmanager
import copy
import hashlib
import io
import json
import os
import subprocess
from pathlib import Path
import tempfile
import unittest
import zipfile
from urllib.error import HTTPError
from unittest.mock import DEFAULT, patch

import icons_registry as registry
import icons_release as r
import rehearse_release
import release_spec as spec

HERE = Path.cwd()
NOTES = "# @takazudo/zudo-icons 0.2.0\n\n## English\n\nFixture.\n\n## 日本語\n\nフィクスチャ。\n"


@contextmanager
def no_writes():
    with patch.multiple(r, claim=DEFAULT, submit=DEFAULT,
                        finish=DEFAULT) as operations:
        try:
            yield
        finally:
            for operation in operations.values():
                operation.assert_not_called()


def manifest(version="0.2.0", previous="0.1.0", **change):
    raw = NOTES.replace("0.2.0", version).encode()
    row = dict(
        schema=1,
        package=spec.NAME,
        version=version,
        previous=previous,
        notes="notes/" + version + ".md",
        notesSha256=hashlib.sha256(raw).hexdigest(),
        candidate="c" * 64,
        sha256="d" * 64,
        integrity="sha512-" + base64.b64encode(b"x" * 64).decode(),
        packed=1000,
        installed=4000,
        files=7230,
        exports=4813,
    )
    row.update(change)
    return row


def hypothetical(tmp, **change):
    row = manifest(**change)
    notes = Path(tmp) / Path(row["notes"]).name
    notes.write_text(NOTES.replace("0.2.0", row["version"]))
    release = spec.Release(row, spec.manifest_bytes(row))
    release.notes = notes
    return release


class Manifests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        os.chdir(self.tmp.name)
        (Path("notes")).mkdir()
        (Path("contract/releases")).mkdir(parents=True)
        for version in ("0.1.0", "0.2.0"):
            Path("notes/" + version + ".md").write_text(NOTES.replace("0.2.0", version))

    def tearDown(self):
        os.chdir(HERE)
        self.tmp.cleanup()

    def write(self, row, name=None):
        Path("contract/releases/" + (name or row["version"] + ".json")).write_bytes(spec.manifest_bytes(row))

    def test_chain_and_target(self):
        self.write(manifest("0.1.0", None, candidate="a" * 64))
        self.assertEqual(spec.active().version, "0.1.0")
        self.write(manifest())
        latest = spec.active()
        self.assertEqual((latest.version, latest.tag, latest.mark), ("0.2.0", "v0.2.0", "zudo-icons-attempt/0.2.0/publish"))
        self.assertTrue(spec.target(pin="c" * 64).prepared)
        moved = spec.target(pin="e" * 64)
        self.assertFalse(moved.prepared)
        self.assertEqual((moved.version, moved.tag, moved.sha256), (spec.REHEARSAL, None, None))
        self.assertEqual(spec.load("0.1.0").candidate, "a" * 64)

    def test_rejections(self):
        self.write(manifest("0.1.0", None))
        good = manifest()
        for bad in [
            dict(good, previous=None),
            dict(good, previous="0.0.9"),
            dict(good, version="0.2"),
            dict(good, version="v0.2.0"),
            dict(good, version="0.2.0-rc.1"),
            dict(good, notesSha256="0" * 64),
            dict(good, notes="notes/other.md"),
            dict(good, package="other"),
            dict(good, schema=2),
            dict(good, packed=True),
            dict(good, sha256="D" * 64),
            dict(good, integrity="sha512-short"),
            dict(good, extra=1),
        ]:
            path = Path("contract/releases/0.2.0.json")
            path.write_bytes(spec.manifest_bytes(bad))
            with self.subTest(bad=bad), self.assertRaises((ValueError, KeyError, TypeError)):
                spec.manifests()
        Path("contract/releases/0.2.0.json").write_text(json.dumps(good))
        with self.assertRaisesRegex(ValueError, "canonical"):
            spec.manifests()
        Path("contract/releases/0.2.0.json").unlink()
        self.write(good, "0.3.0.json")
        with self.assertRaisesRegex(ValueError, "manifest name"):
            spec.manifests()


class FirstRelease(unittest.TestCase):
    def test_published_pins(self):
        first = spec.load("0.1.0")
        self.assertEqual(first.previous, None)
        self.assertEqual(
            (first.version, first.candidate, first.sha256, first.packed),
            (
                "0.1.0",
                "87a251b2c847eb583075235ac65161bca93d8c803dfe551470f647bc9ebbce2d",
                "81c2ba3b734fe3df4af3cf8c8486ef120b09cb3405d882ae46e88deb06c3c5f6",
                593223,
            ),
        )
        self.assertEqual((first.tag, first.mark), ("v0.1.0", "zudo-icons-attempt/0.1.0/publish"))
        self.assertEqual(first.notes, Path("notes/0.1.0.md"))
        root = "https://registry.npmjs.org/"
        self.assertEqual(registry.tarball("0.1.0"), root + "@takazudo/zudo-icons/-/zudo-icons-0.1.0.tgz")
        self.assertEqual(
            registry.attest("0.1.0"), root + "-/npm/v1/attestations/@takazudo%2fzudo-icons@0.1.0"
        )

    def test_published_first_release_holds(self):
        first = spec.load("0.1.0")
        package = dict(versions={"0.1.0": dict(dist=dict(integrity=first.integrity))})
        with (
            patch.object(r, "package_document", return_value=package),
            patch.object(r, "inspect") as inspect,
            patch.object(r, "output") as out,
        ):
            r.prepare(first)
        inspect.assert_not_called()
        out.assert_not_called()


class Protocol(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.release = hypothetical(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def package(self, **change):
        pkg = dict(
            name=spec.NAME,
            maintainers=[dict(name="takazudo")],
            versions={"0.0.0-stage": {}, "0.1.0": dict(dist=dict(integrity="sha512-old"))},
            time={"created": "x", "modified": "x", "0.0.0-stage": "x", "0.1.0": "x"},
        )
        pkg["dist-tags"] = dict(latest="0.1.0")
        pkg.update(change)
        return pkg

    def test_registration(self):
        r.registration(self.package(), self.release)
        bad = [
            self.package(versions={**self.package()["versions"], "0.2.0": {}}),
            self.package(time={**self.package()["time"], "0.2.0": "unpublished"}),
            self.package(**{"dist-tags": dict(latest="0.2.0")}),
            self.package(**{"dist-tags": dict(latest="0.0.0-stage")}),
            self.package(versions={**self.package()["versions"], "0.3.0": {}}),
            self.package(maintainers=[dict(name="other")]),
        ]
        for pkg in bad:
            with self.subTest(pkg=pkg), self.assertRaises(ValueError):
                r.registration(pkg, self.release)

    def test_registry_poll_delayed_and_bounded(self):
        tick = [0]
        delays = []

        def advance(seconds):
            delays.append(seconds)
            tick[0] += seconds

        with patch.object(registry, "registry", side_effect=[
            registry.RegistryPending("tarball"), registry.RegistryPending("metadata"), (b"bytes", "proof")
        ]) as read:
            self.assertEqual(registry.wait_for_registry("binding", self.release, clock=lambda: tick[0], sleep=advance),
                             (b"bytes", "proof"))
        self.assertEqual(delays, [5, 10])
        self.assertTrue(all(call.kwargs == {"verify": True} for call in read.call_args_list))

        tick[0] = 0
        delays.clear()
        with patch.object(registry, "registry", side_effect=registry.RegistryPending("attestation")) as read:
            with self.assertRaisesRegex(TimeoutError, "do not republish or rerun"):
                registry.wait_for_registry("binding", self.release, budget=75, clock=lambda: tick[0], sleep=advance)
        self.assertEqual(delays, [5, 10, 20, 40])
        self.assertEqual(read.call_count, 4)

    def test_registry_poll_only_retries_exact_not_found(self):
        url = registry.tarball(self.release.version)
        for status, at, expected in [
            (404, url, registry.RegistryPending),
            (404, registry.DOCUMENT, HTTPError),
            (403, url, HTTPError),
            (500, url, HTTPError),
        ]:
            with self.subTest(status=status, at=at):
                with patch.object(registry, "fetch", side_effect=HTTPError(at, status, "", None, io.BytesIO())):
                    with self.assertRaises(expected):
                        registry.public_resource(url)
        for error in (ValueError("public package bytes"), ValueError("wrong provenance"),
                      ValueError("unexpected latest"), ValueError("unexpected registry version"),
                      json.JSONDecodeError("malformed attestation", "!", 0),
                      HTTPError(url, 403, "", None, io.BytesIO())):
            with self.subTest(error=error):
                if isinstance(error, HTTPError):
                    error.close()
                with patch.object(registry, "registry", side_effect=error) as read, patch.object(registry.time, "sleep") as sleep:
                    with self.assertRaises(type(error)) as failure:
                        registry.wait_for_registry("binding", self.release, sleep=sleep)
                    self.assertIs(failure.exception, error)
                    read.assert_called_once()
                    sleep.assert_not_called()

    def test_unexpected_latest_not_hidden_by_missing_tarball(self):
        package = self.package(**{"dist-tags": {"latest": "0.0.0-stage"}})
        with patch.object(registry, "fetch", return_value=json.dumps(package).encode()) as read:
            with self.assertRaisesRegex(ValueError, "unexpected latest"):
                registry.wait_for_registry("binding", self.release)
        read.assert_called_once_with(registry.DOCUMENT)

    def test_archive_not_requested_before_it_is_listed(self):
        with patch.object(registry, "fetch", return_value=json.dumps(self.package()).encode()) as read:
            with self.assertRaisesRegex(registry.RegistryPending, "metadata not visible"):
                registry.registry("binding", self.release)
        read.assert_called_once_with(registry.DOCUMENT)

    def test_release_listing_pages(self):
        full = [dict(tag_name="v0.0.%d" % i) for i in range(100)]
        with patch.object(r, "api", side_effect=[full, full, [dict(tag_name="v0.2.0")]]) as gh:
            self.assertEqual(len(r.all_releases()), 201)
        self.assertEqual(gh.call_args_list[2].args[0], "releases?per_page=100&page=3")
        with patch.object(r, "api", side_effect=[[], [], full, [dict(tag_name="v0.2.0")]]), self.assertRaisesRegex(ValueError, "existing release"):
            r.claim("binding", self.release)

    def test_exact_tag_lookup(self):
        rows = [dict(ref="refs/tags/v0.2.0-x"), dict(ref="refs/tags/v0.2.01")]
        with patch.object(r, "api", return_value=rows):
            self.assertEqual(r.exact_ref("v0.2.0"), [])
        with patch.object(r, "api", return_value=rows + [dict(ref="refs/tags/v0.2.0")]):
            self.assertEqual(len(r.exact_ref("v0.2.0")), 1)
            self.assertTrue(r.marker_exists("0.2.0") is False)

    def test_consumed_predecessor(self):
        consumed = hypothetical(self.tmp.name)
        release = hypothetical(self.tmp.name, version="0.2.1", previous="0.2.0", integrity="sha512-" + "B" * 86 + "==")
        chain = [spec.load("0.1.0"), consumed, release]
        with patch.object(spec, "manifests", return_value=chain):
            # 0.2.0 was claimed but never published: latest stays 0.1.0.
            r.registration(self.package(), release, consumed=lambda v: v == "0.2.0")
            for bad in [lambda v: False, lambda v: v == "0.1.0"]:
                with self.assertRaisesRegex(ValueError, "unclaimed predecessor 0.2.0"):
                    r.registration(self.package(), release, consumed=bad)
            # Only in registry history (published then unpublished) is not consumed.
            with self.assertRaisesRegex(ValueError, "unclaimed predecessor"):
                r.registration(self.package(time={"0.2.0": "x"}), release, consumed=lambda v: True)
            with self.assertRaisesRegex(ValueError, "latest predecessor"):
                r.registration(self.package(**{"dist-tags": dict(latest="0.0.0-stage")}), release,
                               consumed=lambda v: True)

    def test_repack_refused(self):
        first = spec.load("0.1.0")
        # --prepare 0.1.1 --consumed 0.1.0 on the 0.1.0 catalog, with 0.1.0 published.
        repack = hypothetical(self.tmp.name, version="0.1.1", candidate=first.candidate)
        with patch.object(spec, "manifests", return_value=[first, repack]):
            with self.assertRaisesRegex(ValueError, "catalog already published as 0.1.0"):
                r.registration(self.package(), repack, consumed=lambda v: True)
        # A consumed 0.2.0 shares its catalog with 0.2.1; the published ancestor 0.1.0 does not.
        consumed = hypothetical(self.tmp.name)
        retry = hypothetical(self.tmp.name, version="0.2.1", previous="0.2.0")
        self.assertEqual(consumed.candidate, retry.candidate)
        with patch.object(spec, "manifests", return_value=[first, consumed, retry]):
            r.registration(self.package(), retry, consumed=lambda v: v == "0.2.0")
            with self.assertRaisesRegex(ValueError, "catalog already published as 0.2.0"):
                r.registration(
                    self.package(versions={**self.package()["versions"], "0.2.0": {}},
                                 **{"dist-tags": dict(latest="0.2.0")}),
                    retry,
                )

    def test_published(self):
        self.assertFalse(r.published(self.package(), self.release))
        same = self.package(versions={"0.2.0": dict(dist=dict(integrity=self.release.integrity))})
        self.assertTrue(r.published(same, self.release))
        for pkg in [
            self.package(versions={"0.2.0": dict(dist=dict(integrity="sha512-other"))}),
            self.package(time={"0.2.0": "removed"}),
        ]:
            with self.assertRaises(ValueError):
                r.published(pkg, self.release)

    def test_prepare_holds(self):
        unprepared = spec.Release(dict(self.release.manifest, version=spec.REHEARSAL), b"", prepared=False)
        with patch.object(r, "package_document") as doc, patch.object(r, "output") as out:
            r.prepare(unprepared)
        doc.assert_not_called()
        out.assert_not_called()

    def test_gate_only_stops(self):
        unprepared = spec.Release(dict(self.release.manifest, version=spec.REHEARSAL), b"", prepared=False)
        published = self.package(versions={"0.2.0": dict(dist=dict(integrity=self.release.integrity))})
        conflict = self.package(versions={"0.2.0": dict(dist=dict(integrity="sha512-other"))})

        def gate(release, document):
            with (
                patch.object(spec, "target", return_value=release),
                patch.object(r, "package_document", side_effect=document),
                patch.object(r, "api") as api,
                patch.object(r, "output") as out,
            ):
                try:
                    r.main("gate")
                finally:
                    api.assert_not_called()
                    self.outputs = [call.args for call in out.call_args_list]

        for release, document in [(unprepared, AssertionError), (self.release, [published])]:
            gate(release, document)
            self.assertEqual(self.outputs, [])
        gate(self.release, [self.package()])
        self.assertEqual(self.outputs, [("candidate", "1")])
        # An unreachable registry or a conflicting version fails instead of holding.
        for document in [HTTPError(r.REGISTRY, 503, "", None, io.BytesIO()), [conflict]]:
            with self.assertRaises((HTTPError, ValueError)):
                gate(self.release, document)
            self.assertEqual(self.outputs, [])

    def test_gate_workflow_boundary(self):
        workflow = Path(r.FLOW).read_text()
        gate, tail = workflow.split("\n  gate:\n")[1].split("\n  evidence:\n")
        wait, prepare = tail.split("\n  prepare:\n")
        prepare = prepare.split("\n  claim:\n")[0]
        self.assertIn("    permissions:\n      contents: read\n    runs-on:", gate)
        for text in ("write", "GH_TOKEN", "npm "):
            self.assertNotIn(text, gate)
        self.assertIn("on:\n  push:\n    branches: [main]\n\npermissions: {}", workflow)
        for forbidden in ("workflow_run:", "workflow_dispatch", "actions: write", "secrets.", "NPM_TOKEN"):
            self.assertNotIn(forbidden, workflow)
        guard = gate[gate.index("    if: >-\n"):gate.index("    permissions:")].rstrip()
        self.assertIn("github.event.after == github.sha && github.run_attempt == '1'", guard)
        for job in [wait, prepare]:
            self.assertIn(guard, job)
        self.assertIn("needs.gate.outputs.candidate == '1'", wait)
        self.assertIn("needs: evidence", prepare)
        self.assertIn("timeout-minutes: 35", wait)
        self.assertIn("actions: read", wait)
        self.assertNotIn("write", wait)
        self.assertEqual(workflow.count("id-token: write"), 1)
        submit = workflow.split("\n  submit:\n")[1].split("\n  verify:\n")[0]
        self.assertIn("id-token: write", submit)
        self.assertNotIn("contents: write", submit)
        self.assertEqual(workflow.count("ref: ${{ github.sha }}"), 7)
        self.assertEqual(workflow.count("UPSTREAM: ${{ needs.prepare.outputs.upstream }}"), 4)
        self.assertEqual(workflow.count("ADMITTED: ${{ needs.prepare.outputs.admitted }}"), 4)
        for command in ("npm test", "rehearse_release.py --active", "icons_release.py prepare"):
            self.assertIn(command, prepare)

    def test_source_reviews_have_history_in_each_pack_job(self):
        # npm test, rebuild and the registry install check all call successor().
        jobs = Path(r.FLOW).read_text().split("\n  gate:\n")[1]
        for name, following in (("prepare", "claim"), ("submit", "verify"), ("verify", "finalize")):
            with self.subTest(job=name):
                job = jobs.split(f"\n  {name}:\n")[1].split(f"\n  {following}:\n")[0]
                checkout = job.split("      - uses: actions/checkout@")[1].split("      - ")[0]
                self.assertIn("          fetch-depth: 0\n", checkout)
                self.assertIn("          persist-credentials: false\n", checkout)

    def test_release_intent(self):
        sha = "a" * 40
        parents = [{"sha": "b" * 40}, {"sha": "c" * 40}]
        manifest = dict(filename="contract/releases/0.2.0.json", status="added")
        notes = dict(filename="notes/0.2.0.md", status="added")
        commit = dict(sha=sha, parents=parents, files=[manifest, notes])
        self.assertTrue(r.release_intent(commit, sha, self.release))
        for change in [
            dict(parents=parents[:1]),
            dict(files=[notes]),
            dict(files=[dict(manifest, status="modified"), notes]),
            dict(files=[manifest, notes, dict(filename="RELEASE.md", status="modified")]),
            dict(files=[dict(filename=".github/workflows/publish-icons.yml", status="modified"),
                        dict(filename="contract/release-tag-policy.json", status="added")]),
        ]:
            with self.subTest(change=change):
                self.assertFalse(r.release_intent(dict(commit, **change), sha, self.release))
        with self.assertRaises(ValueError):
            r.release_intent(dict(commit, sha="wrong"), sha, self.release)

    def test_release_pr_owner_and_head_binding(self):
        sha = "a" * 40
        head = "b" * 40
        commit = dict(parents=[{}, {"sha": head}])
        repo = dict(full_name=r.REPO, id=r.RID)
        base = dict(ref="main", repo=repo)
        row = dict(merged_at="2026-01-01T00:00:00Z", merge_commit_sha=sha, base=base, number=22,
                   head=dict(sha=head, repo=repo, ref="release"))
        detail = dict(row, merged=True, merged_by=dict(login="Takazudo", id=128233))
        first = [dict(row, number=i, merged_at=None, merge_commit_sha=None) for i in range(100, 200)]
        prefix = f"commits/{sha}/pulls?per_page=100&page="

        def check(pages, result=detail):
            replies = {prefix + str(i): page for i, page in enumerate(pages, 1)}
            replies["pulls/22"] = result

            def read(path):
                response = replies[path]
                if isinstance(response, Exception):
                    raise response
                return response

            with no_writes(), patch.object(r, "api", side_effect=read) as calls:
                r.verify_merge_owner(commit, sha)
                self.assertEqual([c.args[0] for c in calls.call_args_list], list(replies))

        check([[row]])
        check([first, [row]])
        full = [row] + first[1:]
        open_pr = dict(row, number=23, merged=False, merged_at=None)
        check([[dict(row, merged=True), open_pr]])
        contradictory = dict(open_pr, merged=True)
        for pages in ([[row, contradictory]], [full, [contradictory]],
                      [[row, dict(open_pr, merged=0)]],
                      [[row, dict(row, number=23, merged=False, merge_commit_sha="d"*40)]]):
            with self.subTest(page=len(pages)), self.assertRaisesRegex(ValueError, "merged"):
                check(pages)
        with self.assertRaises(OSError):
            check([full, OSError("interrupted")])
        for pages in ([[]], [first, []], [full, [dict(row, number=23)]], [full, full],
                      [full, {}], [full, [None]], [full, [dict(number=77)]], [full + [row]],
                      [[dict(row, number=True)]], [[dict(row, merged_at=False)]],
                      [[dict(row, merged_by=dict(login="other", id=1))]]):
            with self.subTest(pages=len(pages)), self.assertRaises(ValueError):
                check(pages)
        with self.assertRaisesRegex(ValueError, "incomplete PR"):
            check([full] + [[dict(item, number=item["number"] + 100*i) for item in first]
                            for i in range(1, 10)])
        for bad in [dict(merged_by=dict(login="someone-else", id=1)), dict(merged=False),
                    dict(number=23), dict(merge_commit_sha="c"*40), dict(merged_at=None),
                    dict(head=dict(row["head"], sha="wrong")), dict(head=dict(row["head"], ref="other")),
                    dict(head=dict(row["head"], repo=dict(repo, id=1))), dict(base=dict(base, ref="develop")),
                    dict(base=dict(base, repo=dict(repo, id=666)))]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                check([[row]], dict(detail, **bad))
        with self.assertRaises(ValueError):
            check([[dict(row, head=dict(row["head"], sha="wrong"))]])

    def test_unpublished_existing_manifest_does_not_release_on_maintenance_merge(self):
        sha = "a" * 40
        commit = dict(sha=sha, parents=[{}, {}], files=[dict(filename="RELEASE.md", status="modified")])
        with (
            patch.dict(r.ENV, {"GITHUB_SHA": sha}),
            patch.object(r, "package_document", return_value=self.package()),
            patch.object(r, "api", return_value=commit),
            patch.object(r, "inspect") as inspect,
            patch.object(r, "ready") as ready,
            patch.object(r, "output") as output,
        ):
            r.prepare(self.release)
        inspect.assert_not_called()
        ready.assert_not_called()
        output.assert_not_called()

    def test_rule(self):
        rule = dict(
            id=1,
            target="tag",
            enforcement="active",
            source=r.REPO,
            updated_at="t",
            source_type="Repository",
            conditions=dict(ref_name=dict(exclude=[], include=list(reversed(r.PATTERNS)))),
            rules=[dict(type="update"), dict(type="deletion")],
        )
        policy = dict(id=1, updated_at="t")
        r.retention(rule, policy)
        legacy = dict(ref_name=dict(exclude=[], include=["refs/tags/v0.1.0", "refs/tags/zudo-icons-attempt/0.1.0/publish"]))
        for bad in [
            dict(conditions=legacy),
            dict(bypass_actors=[1]),
            dict(enforcement="evaluate"),
            dict(rules=[dict(type="deletion")]),
            dict(updated_at="other"),
        ]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                r.retention(dict(rule, **bad), policy)

    def test_duplicate_refused_before_write(self):
        mark = dict(ref="refs/tags/" + self.release.mark)
        tag = dict(ref="refs/tags/v0.2.0")
        for existing in ([[mark], []], [[], [tag]], [[], [], [dict(tag_name="v0.2.0")]]):
            with patch.object(r, "api", side_effect=existing) as gh, self.assertRaises(ValueError):
                r.claim("binding", self.release)
            self.assertTrue(all(len(call.args) == 1 for call in gh.call_args_list))

    def test_claim_readback_and_submit_binding(self):
        output = Path(self.tmp.name) / "out"
        tags, rows = {}, {}

        def fake(path, create=None):
            if path.startswith("git/matching-refs/") or path == "releases?per_page=100&page=1":
                return []
            if path == "git/tags":
                oid = str(len(tags) + 1) * 40
                tags[oid] = dict(tag=create["tag"], message=create["message"], sha=oid,
                                 object=dict(type="commit", sha=create["object"]))
                return dict(sha=oid)
            if path.startswith("git/tags/"):
                return tags[path.split("/")[-1]]
            if path == "git/refs":
                rows["git/ref/" + create["ref"][5:]] = dict(ref=create["ref"], object=dict(type="tag", sha=create["sha"]))
                return rows["git/ref/" + create["ref"][5:]]
            if path == "releases":
                rows["releases/77"] = dict(create, id=77, assets=[], node_id="node", published_at=None,
                                           author=dict(login="github-actions[bot]", id=41898282),
                                           created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z")
                return dict(id=77)
            return rows[path]

        env = dict(GITHUB_SHA="a" * 40, GITHUB_OUTPUT=str(output))
        with patch.dict(r.ENV, env), patch.object(r, "api", side_effect=fake), patch.object(r, "ready"):
            r.claim("exact", self.release)
            self.assertEqual(sorted(t["tag"] for t in tags.values()), ["v0.2.0", "zudo-icons-attempt/0.2.0/publish"])
            self.assertEqual(rows["releases/77"]["name"], "@takazudo/zudo-icons 0.2.0")
            self.assertIn("draftproof=" + r.draft_digest("exact", 77, self.release), output.read_text())
            with self.assertRaises(ValueError):
                r.verify_tag(self.release.mark, "1" * 40, "other")
            with (
                patch.dict(r.ENV, dict(MARKER="1" * 40, TAG_OBJECT="2" * 40, DRAFT="77", DRAFT_PROOF="other")),
                patch.object(r.subprocess, "run") as run,
            ):
                with self.assertRaises(ValueError):
                    r.submit("exact", self.release)
                run.assert_not_called()

    def test_lost_claim_response_is_not_retried(self):
        with (
            patch.dict(r.ENV, {"GITHUB_SHA": "a" * 40}),
            patch.object(r, "ready"),
            patch.object(r, "api", side_effect=[[], [], [], dict(sha="a" * 40), TimeoutError]) as gh,
            self.assertRaises(TimeoutError),
        ):
            r.claim("binding", self.release)
        self.assertEqual(gh.call_count, 5)

    def test_single_finalization(self):
        row = dict(id=55, tag_name="v0.2.0", target_commitish="sha", name="@takazudo/zudo-icons 0.2.0",
                   body=self.release.notes.read_text(), draft=True, prerelease=False, assets=[],
                   author=dict(id=41898282, login="github-actions[bot]"), node_id="node",
                   created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z", published_at=None)
        live = dict(row, draft=False, published_at="2026-01-01T00:01:00Z")
        env = dict(GITHUB_SHA="sha", DRAFT="55", DRAFT_PROOF=r.draft_digest("exact", 55, self.release),
                   MARKER="m", TAG_OBJECT="t", VERIFIED="verified", REVISION=r.revision(row))
        with (
            patch.dict(r.ENV, env),
            patch.object(r, "ready"),
            patch.object(r, "verify_tag"),
            patch.object(registry, "registry", return_value=(b"", "verified")),
        ):
            for change in [
                dict(id=56),
                dict(body="edit"),
                dict(target_commitish="other"),
                dict(node_id="other"),
                dict(updated_at=live["published_at"]),
                dict(assets=[1]),
                dict(tag_name="v0.1.0"),
                dict(draft=False),
                dict(name="other"),
            ]:
                with patch.object(r, "api", return_value=dict(row, **change)) as gh, self.assertRaises(ValueError):
                    r.finish("exact", "finalize", self.release)
                self.assertEqual(gh.call_count, 1)
            with patch.object(r, "api", side_effect=[row, [], row, TimeoutError]) as gh, self.assertRaises(TimeoutError):
                r.finish("exact", "finalize", self.release)
            with patch.object(r, "api", side_effect=[row, [], row, live, live, live]) as gh:
                r.finish("exact", "finalize", self.release)
            self.assertEqual(sum(bool(x.kwargs.get("finalize")) for x in gh.call_args_list), 1)

    def test_registry_metadata(self):
        raw = b"0" * 1000
        sha = hashlib.sha512(raw).digest()
        release = hypothetical(self.tmp.name, sha256=r.digest(raw),
                               integrity="sha512-" + base64.b64encode(sha).decode())
        dist = dict(tarball=registry.tarball("0.2.0"), integrity=release.integrity,
                    shasum=hashlib.sha1(raw).hexdigest(),
                    attestations=dict(url=registry.attest("0.2.0"), provenance=dict(predicateType=registry.SLSA)))
        pkg = dict(name=spec.NAME, versions={"0.2.0": dict(name=spec.NAME, version="0.2.0", dist=dist)})
        pkg["dist-tags"] = dict(latest="0.2.0")
        self.assertEqual(registry.metadata(pkg, raw, release), sha.hex())
        for field in dist:
            altered = copy.deepcopy(pkg)
            altered["versions"]["0.2.0"]["dist"][field] = {}
            with self.assertRaises((ValueError, KeyError)):
                registry.metadata(altered, raw, release)
        with self.assertRaisesRegex(ValueError, "public package bytes"):
            registry.metadata(pkg, raw[:-1] + b"x", release)
        with self.assertRaises(ValueError):
            registry.metadata(dict(pkg, **{"dist-tags": dict(latest="0.1.0")}), raw, release)
        statement, extensions = registry.claims("source", "42", "archive", "0.2.0")
        self.assertEqual(statement["subject"][0]["name"], "pkg:npm/%40takazudo/zudo-icons@0.2.0")
        payload = base64.b64encode(json.dumps(statement).encode()).decode()
        bundle = dict(dsseEnvelope=dict(payloadType="application/vnd.in-toto+json", payload=payload))
        self.assertTrue(extensions[21].endswith("/42/attempts/1"))
        for args in [
            ("other", "42", "archive", "0.2.0"),
            ("source", "43", "archive", "0.2.0"),
            ("source", "42", "other", "0.2.0"),
            ("source", "42", "archive", "0.1.0"),
        ]:
            with self.assertRaises(ValueError):
                registry.provenance(bundle, *args)
        # A failed Sigstore verification must not be swallowed.
        failure = r.subprocess.CalledProcessError(1, "node")
        with patch.object(registry.subprocess, "run", side_effect=failure):
            with self.assertRaises(r.subprocess.CalledProcessError):
                registry.provenance(bundle, "source", "42", "archive", "0.2.0")


class LiveBoundary(unittest.TestCase):
    def test_link(self):
        repo = dict(id=r.RID, full_name=r.REPO)
        push = dict(
            repository=repo,
            head_repository=repo,
            head_sha="sha",
            head_commit=dict(id="sha", tree_id="tree"),
            head_branch="main",
            run_attempt=1,
            id=1,
            workflow_id=456734661,
            path=r.CI,
            event="push",
            status="completed",
            conclusion="success",
        )
        op = dict(
            push,
            id=2,
            workflow_id=r.PUBLISHER_ID,
            path=r.FLOW,
            event="push",
            status="in_progress",
            conclusion=None,
        )
        args = [push, op, "sha", "tree", 1, 2]
        r.event_check(*args)
        for i in range(2):
            for key in push:
                bad = list(args)
                bad[i] = copy.deepcopy(args[i])
                row = bad[i]
                row[key] = None if row[key] is not None else "success"
                with self.subTest(i=i, key=key), self.assertRaises((ValueError, KeyError, TypeError)):
                    r.event_check(*bad)

    def test_archive(self):
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, "w") as z:
            for n in ["browser", "imports", "pack", "stable"]:
                z.writestr(n + ".json", b"{}")
        raw = buf.getvalue()
        meta = dict(size_in_bytes=len(raw), digest="sha256:" + r.digest(raw), expired=False)
        self.assertEqual(r.archive(raw, meta), b"{}")
        with self.assertRaises(ValueError):
            r.archive(raw + b"x", meta)
        with self.assertRaises(ValueError):
            r.archive(raw, dict(meta, expired=True))


class UpstreamRun(unittest.TestCase):
    """inspect() binds publication to exactly one reviewed CI job and artifact."""

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.release = hypothetical(tmp.name, version="0.4.1", previous="0.4.0")
        sha, tree = "a" * 40, "b" * 40
        repo = dict(id=r.RID, full_name=r.REPO)
        self.run_ = dict(
            repository=repo, head_repository=repo, head_sha=sha, head_branch="main", run_attempt=1,
            head_commit=dict(id=sha, tree_id=tree), id=1, workflow_id=456734661, path=r.CI, event="push",
            status="completed", conclusion="success", created_at="2026-01-01T00:00:00Z",
            run_started_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:10:00Z",
        )
        op = dict(self.run_, id=2, workflow_id=r.PUBLISHER_ID, path=r.FLOW, event="push", status="in_progress",
                  conclusion=None, created_at="2026-01-01T00:00:01Z")

        def step(number, name, start, end):
            return dict(number=number, name=name, status="completed", conclusion="success",
                        started_at=f"2026-01-01T00:0{start}:00Z", completed_at=f"2026-01-01T00:0{end}:00Z")

        self.job = dict(
            name="icon-contract", run_id=1, run_attempt=1, head_sha=sha, status="completed", conclusion="success",
            started_at="2026-01-01T00:01:00Z", completed_at="2026-01-01T00:09:00Z",
            steps=[step(1, "Run node scripts/agent-workflows/check.mjs", 1, 1),
                   step(2, "Run node --test scripts/agent-workflows/contract.test.mjs", 1, 2),
                   step(3, "Run npm test", 2, 3),
                   step(4, "Verify offline stable-format rehearsal (no release)", 3, 6),
                   dict(step(5, "Run actions/upload-artifact@b7c566a772e6b6bfb58ed0dc250532a479d7789f", 7, 8),
                        completed_at="2026-01-01T00:08:30Z")],
        )
        self.data = json.dumps(dict(
            commit=sha, tree=tree, publisher=r.digest(Path(r.FLOW).read_bytes()),
            workflow=r.digest(Path(r.CI).read_bytes()), manifest=self.release.digest, sha256=self.release.sha256,
            packed=self.release.packed, notes=r.digest(self.release.notes.read_bytes()), package=spec.NAME,
            version=self.release.version, prepared=True,
        )).encode()
        buffer = io.BytesIO()
        with zipfile.ZipFile(buffer, "w") as z:
            for name in ("browser", "imports", "pack", "stable"):
                z.writestr(name + ".json", self.data if name == "stable" else b"{}")
        self.zip = buffer.getvalue()
        self.meta = dict(
            id=9, name="icon-evidence-" + sha, expired=False, size_in_bytes=len(self.zip),
            digest="sha256:" + r.digest(self.zip), created_at="2026-01-01T00:08:00Z",
            expires_at="2026-04-01T00:00:00Z",
            workflow_run=dict(id=1, repository_id=r.RID, head_repository_id=r.RID, head_sha=sha, head_branch="main"),
        )
        event = Path(tmp.name) / "event.json"
        self.event = dict(repository=repo, ref="refs/heads/main", before="d"*40, after=sha,
                          head_commit=dict(id=sha), created=False, deleted=False, forced=False)
        event.write_text(json.dumps(self.event))
        self.env = dict(
            GITHUB_REPOSITORY=r.REPO, GITHUB_REPOSITORY_ID=str(r.RID), GITHUB_RUN_ATTEMPT="1",
            GITHUB_REF="refs/heads/main", GITHUB_EVENT_NAME="push", GITHUB_SHA=sha, GITHUB_WORKFLOW_SHA=sha,
            GITHUB_WORKFLOW_REF=r.REPO + "/" + r.FLOW + "@refs/heads/main", GITHUB_EVENT_PATH=str(event),
            UPSTREAM="1", GITHUB_RUN_ID="2", ADMITTED=str(int(r.timestamp("2026-01-01T00:11:00Z"))),
        )
        self.source = dict(commit=sha, tree=tree)
        self.search = f"actions/workflows/456734661/runs?branch=main&event=push&head_sha={sha}"
        self.rows = {
            self.search: dict(total_count=1, workflow_runs=[self.run_]),
            "branches/main": dict(commit=dict(sha=sha)),
            "actions/runs/1": self.run_,
            "actions/runs/2": op,
            "actions/workflows/publish-icons.yml": dict(id=r.PUBLISHER_ID, path=r.FLOW, state="active"),
            "git/commits/" + sha: dict(tree=dict(sha=tree), parents=[dict(sha="d"*40), dict(sha="e"*40)]),
            "actions/artifacts/9/zip": self.zip,
        }

    def inspect(self, jobs=None, artifacts=None, now="2026-01-01T00:12:00Z"):
        jobs = [self.job] if jobs is None else jobs
        artifacts = [self.meta] if artifacts is None else artifacts
        rows = dict(self.rows)
        rows["actions/runs/1/attempts/1/jobs"] = dict(total_count=len(jobs), jobs=jobs)
        rows["actions/runs/1/artifacts"] = dict(total_count=len(artifacts), artifacts=artifacts)
        with (
            patch.dict(r.ENV, self.env),
            patch.object(r, "source", return_value=self.source),
            no_writes(),
            patch.object(r, "api", side_effect=lambda path, *, binary=False: rows[path]),
            patch.object(r.time, "time", return_value=r.timestamp(now)),
        ):
            return r.inspect(self.release)

    def test_oidc_only_mock_submission(self):
        release = self.release
        env = dict(MARKER="marker", TAG_OBJECT="tag", DRAFT="77",
                   DRAFT_PROOF=r.draft_digest("fixed", 77, release), NPM_TOKEN="unused",
                   NODE_AUTH_TOKEN="unused", GH_TOKEN="unused", GITHUB_TOKEN="unused")
        with (
            patch.dict(r.ENV, env, clear=True),
            patch.object(r, "verify_tag"),
            patch.object(r, "ready"),
            patch.object(Path, "read_bytes", return_value=b"fixture"),
            patch.object(r, "digest", wraps=r.digest) as digest,
            patch.object(r.subprocess, "check_output", return_value=b"11.9.0"),
            patch.object(r.subprocess, "run") as publish,
        ):
            digest.side_effect = lambda data: release.sha256 if data == b"fixture" else hashlib.sha256(data).hexdigest()
            with self.assertRaisesRegex(ValueError, "OIDC required"):
                r.submit("fixed", release)
            publish.assert_not_called()
            r.ENV.update(ACTIONS_ID_TOKEN_REQUEST_URL="mock", ACTIONS_ID_TOKEN_REQUEST_TOKEN="mock")
            r.submit("fixed", release)
            publish.assert_called_once()
            supplied = publish.call_args.kwargs["env"]
            for key in ("NPM_TOKEN", "NODE_AUTH_TOKEN", "GH_TOKEN", "GITHUB_TOKEN"):
                self.assertNotIn(key, supplied)
            self.assertEqual(supplied["NPM_CONFIG_USERCONFIG"], "/dev/null")
            self.assertEqual(supplied["NPM_CONFIG_FETCH_RETRIES"], "0")

    def test_push_identity_and_chronology(self):
        for key, value in (("forced", True), ("created", True), ("deleted", True),
                           ("after", "c"*40), ("before", "e"*40), ("ref", "refs/heads/develop"),
                           ("repository", dict(id=1, full_name=r.REPO)), ("head_commit", dict(id="other"))):
            Path(self.env["GITHUB_EVENT_PATH"]).write_text(json.dumps(dict(self.event, **{key:value})))
            with self.subTest(field=key), self.assertRaises(ValueError):
                self.inspect()
        Path(self.env["GITHUB_EVENT_PATH"]).write_text(json.dumps(self.event))
        for key, value in (("GITHUB_EVENT_NAME", "workflow_run"), ("GITHUB_REF", "refs/heads/develop"),
                           ("GITHUB_RUN_ATTEMPT", "2"), ("GITHUB_WORKFLOW_SHA", "0"*40),
                           ("ADMITTED", "0"), ("UPSTREAM", "2")):
            with self.subTest(field=key), patch.dict(self.env, {key:value}), self.assertRaises(ValueError):
                self.inspect()
        for changes in (dict(created_at="2025-12-01T00:00:00Z"), dict(updated_at="2026-01-01T00:12:00Z"),
                        dict(run_attempt=2), dict(conclusion="failure")):
            with patch.dict(self.run_, changes), self.assertRaises(ValueError):
                self.inspect()
        with patch.dict(self.rows, {"branches/main": dict(commit=dict(sha="other"))}), self.assertRaises(ValueError):
            self.inspect()

    def wait(self, results, main=None, now="2026-01-01T00:11:00Z", cost=0, files=None):
        sha = self.env["GITHUB_SHA"]
        commit = dict(sha=sha, parents=self.rows["git/commits/" + sha]["parents"], files=[
            dict(filename="contract/releases/0.4.1.json", status="added"),
            dict(filename="notes/0.4.1.md", status="added")] if files is None else files)
        replies = iter(results)
        clock = [0]
        self.lookups = 0

        def pause(seconds):
            clock[0] += seconds

        def read_only(path):
            if path == "commits/" + sha:
                return commit
            if path == self.search:
                self.lookups += 1
                clock[0] += cost
                reply = next(replies)
                if isinstance(reply, Exception):
                    raise reply
                return reply
            self.assertEqual(path, "branches/main")
            return dict(commit=dict(sha=main or sha))

        self.outputs = []
        with (
            patch.dict(r.ENV, self.env, clear=True),
            patch.object(r.spec, "target", return_value=self.release),
            patch.object(r, "source", return_value=self.source),
            patch.object(r, "api", side_effect=read_only),
            patch.object(r.time, "time", return_value=r.timestamp(now)),
            patch.object(r.time, "monotonic", side_effect=lambda: clock[0]),
            patch.object(r.time, "sleep", side_effect=pause) as sleep,
            patch.object(r, "output", side_effect=lambda *args: self.outputs.append(args)),
            no_writes(),
        ):
            r.main("wait")
            return sleep.call_count

    def test_wait_and_pin_first_attempt(self):
        empty = dict(total_count=0, workflow_runs=[])
        success = self.rows[self.search]
        queued = dict(total_count=1, workflow_runs=[dict(self.run_, status="queued", conclusion=None)])
        self.assertEqual(self.wait([empty, queued, success]), 2)
        self.assertEqual(self.outputs, [("upstream", "1"), ("admitted", self.env["ADMITTED"])])
        for results in ([empty]*70, [queued, empty], [dict(total_count=2, workflow_runs=[self.run_])],
                        [dict(total_count=2, workflow_runs=[self.run_, self.run_])]):
            with self.assertRaises(ValueError):
                self.wait(results)
            self.assertEqual(self.outputs, [])
        for changes in (dict(id=4), dict(run_attempt=2), dict(head_branch="develop"), dict(event="pull_request"),
                        dict(workflow_id=1), dict(head_sha="wrong"), dict(conclusion="failure"),
                        dict(conclusion="cancelled"), dict(conclusion="skipped"),
                        dict(created_at="2025-12-01T00:00:00Z")):
            with self.subTest(change=changes), self.assertRaises(ValueError):
                self.wait([queued, dict(total_count=1, workflow_runs=[dict(self.run_, **changes)])])
            self.assertEqual(self.outputs, [])
        with self.assertRaises(ValueError):
            self.wait([success], main="moved")
        self.assertEqual(self.outputs, [])

    def test_wait_survives_failed_reads_within_limits(self):
        success = self.rows[self.search]
        queued = dict(total_count=1, workflow_runs=[dict(self.run_, status="queued", conclusion=None)])
        failed = r.subprocess.CalledProcessError(1, "gh")
        timeout = r.subprocess.TimeoutExpired("gh", 60)
        self.assertEqual(self.wait([failed, queued, timeout, success]), 3)
        self.assertEqual(self.outputs, [("upstream", "1"), ("admitted", self.env["ADMITTED"])])
        # A failed read never forgets the pinned run and never extends the lookup cap.
        changed = dict(total_count=1, workflow_runs=[dict(self.run_, id=4)])
        for results, message in (([failed]*70 + [success], "CI timeout"), ([queued, failed, changed], "id"),
                                 ([queued, failed, dict(total_count=0, workflow_runs=[])], "CI disappeared")):
            with self.assertRaisesRegex(ValueError, message):
                self.wait(results)
            self.assertEqual(self.outputs, [])

    def test_wait_limits(self):
        empty = dict(total_count=0, workflow_runs=[])
        success = self.rows[self.search]
        self.assertEqual(self.wait([empty]*69 + [success]), 69)
        self.assertEqual(self.lookups, 70)
        self.wait([success], cost=35*60 - 1)
        for results, cost, lookups in (([empty]*70 + [success], 0, 70), ([empty]*70, 120, 14),
                                       ([success], 35*60, 1)):
            with self.assertRaisesRegex(ValueError, "CI timeout"):
                self.wait(results, cost=cost)
            self.assertEqual((self.lookups, self.outputs), (lookups, []))
        self.wait([success], now="2026-01-01T01:30:00Z")
        with self.assertRaisesRegex(ValueError, "stale CI"):
            self.wait([success], now="2026-01-01T01:30:01Z")
        self.assertEqual(self.outputs, [])
        self.wait([], files=[dict(filename="RELEASE.md", status="modified")])
        self.assertEqual((self.lookups, self.outputs), (0, []))

    def test_creation_gap_and_freshness_limits(self):
        op = self.rows["actions/runs/2"]
        with patch.dict(op, created_at="2026-01-01T00:02:00Z"):
            self.inspect()
        for created in ("2026-01-01T00:02:01Z", "2025-12-31T23:57:59Z"):
            with patch.dict(op, created_at=created), self.assertRaisesRegex(ValueError, "stale run"):
                self.inspect()
        self.inspect(now="2026-01-01T01:30:00Z")
        with self.assertRaisesRegex(ValueError, "stale run"):
            self.inspect(now="2026-01-01T01:30:01Z")
        with patch.dict(op, created_at="2025-12-31T23:59:59Z"), self.assertRaisesRegex(ValueError, "stale run"):
            self.inspect(now="2026-01-01T01:30:00Z")

    def test_provenance_boundary(self):
        for version in ("0.1.0", "0.1.1", "0.1.2", "0.2.0", "0.3.0", "0.4.0", "0.4.1", "1.0.0"):
            expected = "workflow_run" if version not in ("0.4.1", "1.0.0") else "push"
            statement, extensions = registry.claims("source", "42", "archive", version)
            github = statement["predicate"]["buildDefinition"]["internalParameters"]["github"]
            self.assertEqual(github["event_name"], expected)
            self.assertEqual(extensions[20], expected)
            github["event_name"] = "push" if expected == "workflow_run" else "workflow_run"
            payload = base64.b64encode(json.dumps(statement).encode()).decode()
            bundle = dict(dsseEnvelope=dict(payloadType="application/vnd.in-toto+json", payload=payload))
            with patch.object(registry.subprocess, "run") as verify, self.assertRaises(ValueError):
                registry.provenance(bundle, "source", "42", "archive", version)
            verify.assert_not_called()
        with self.assertRaises(ValueError):
            registry.publication_event("0.2.1")

    def test_hypothetical_cutover_and_certificate_event(self):
        # Exercise only the existing DER comparison with a synthetic certificate.
        # This does not exercise Sigstore verification or fetch trust material.
        verifier = Path("tools/npm-provenance.js").read_text()
        loop = verifier[verifier.index("for (const [id, value] of Object.entries(extensions))"):]
        fixture = """
            import assert from "node:assert/strict";
            const extensions = JSON.parse(process.argv[1]);
            const cert = {extension(oid) {
              const id = oid.split(".").at(-1);
              const bytes = Buffer.from(id === "20" ? process.argv[2] : extensions[id]);
              return {value: Buffer.concat([Buffer.from([12, bytes.length]), bytes])};
            }};
        """
        version = "0.5.0"
        self.assertNotIn(version, registry.LEGACY)
        for legacy, expected, wrong in (
            (registry.LEGACY, "push", "workflow_run"),
            (registry.LEGACY | {version}, "workflow_run", "push"),
        ):
            with patch.object(registry, "LEGACY", legacy):
                statement, extensions = registry.claims("source", "42", "archive", version)
                github = statement["predicate"]["buildDefinition"]["internalParameters"]["github"]
                self.assertEqual(github["event_name"], expected)
                self.assertEqual(extensions[20], expected)
                for event in (expected, wrong):
                    result = subprocess.run(
                        ["node", "--input-type=module", "-e", fixture + loop, json.dumps(extensions), event],
                        capture_output=True, text=True, timeout=10,
                    )
                    if event == expected:
                        self.assertEqual(result.returncode, 0, result.stderr)
                    else:
                        self.assertNotEqual(result.returncode, 0)
                        self.assertIn("ERR_ASSERTION", result.stderr)
                github["event_name"] = wrong
                payload = base64.b64encode(json.dumps(statement).encode()).decode()
                bundle = dict(dsseEnvelope=dict(payloadType="application/vnd.in-toto+json", payload=payload))
                with patch.object(registry.subprocess, "run") as verify, self.assertRaises(ValueError):
                    registry.provenance(bundle, "source", "42", "archive", version)
                verify.assert_not_called()

    def test_exact_run(self):
        data, binding = self.inspect()
        self.assertEqual(data, self.data)
        self.assertEqual(json.loads(binding)["artifact"], 9)

    def test_ci_workflow_runs_the_required_steps(self):
        # GitHub names an unnamed step "Run " plus its command or action.
        steps = []
        for line in Path(r.CI).read_text().split("    steps:\n")[1].splitlines():
            if line.startswith("      - "):
                key, value = line[8:].split(": ", 1)
                steps.append(value if key == "name" else "Run " + value.split(" #")[0])
        required = [step["name"] for step in self.job["steps"]]
        self.assertEqual([name for name in steps if name in required], required)

    def test_job_set(self):
        renamed = dict(self.job, name="legacy-seed")
        for jobs in ([], [self.job, renamed], [self.job, self.job], [renamed]):
            with self.subTest(names=[j["name"] for j in jobs]), self.assertRaises(ValueError):
                self.inspect(jobs=jobs)

    def test_job_execution(self):
        steps = self.job["steps"]
        for i, step in enumerate(steps):
            for replacement in ([], [dict(step, conclusion="skipped")], [dict(step, conclusion="failure")],
                                [dict(step, name=steps[i-1]["name"])], [dict(step, number=True)]):
                with self.subTest(index=i, replacement=replacement), self.assertRaises(ValueError):
                    self.inspect(jobs=[dict(self.job, steps=steps[:i] + replacement + steps[i+1:])])
            swapped = steps.copy()
            swapped[i] = dict(step, name=steps[i-1]["name"])
            swapped[i-1] = dict(steps[i-1], name=step["name"])
            with self.assertRaises(ValueError):
                self.inspect(jobs=[dict(self.job, steps=swapped)])
        test, rehearsal = steps[2:4]
        for change in [
            dict(conclusion="failure"),
            dict(head_sha="c" * 40),
            dict(run_attempt=2),
            dict(completed_at="2026-01-01T00:11:00Z"),
            dict(steps=[]),
            dict(steps=[test]),
            dict(steps=[rehearsal, test]),
            dict(steps=[test, dict(rehearsal, conclusion="skipped")]),
            dict(steps=[test, dict(rehearsal, name="Other")]),
            dict(steps=steps[:3] + [dict(rehearsal, started_at="2026-01-01T00:02:00Z")] + steps[4:]),
            dict(steps=steps + [dict(test, number=6, started_at=self.job["completed_at"],
                                     completed_at=self.job["completed_at"])]),
        ]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.inspect(jobs=[dict(self.job, **change)])

    def test_artifact_set(self):
        for artifacts in (
            [],
            [self.meta, dict(self.meta, id=10, name="legacy-seed-15d9708")],
            [self.meta, self.meta],
            [dict(self.meta, name="icon-evidence-other")],
            [dict(self.meta, digest="sha256:" + "0" * 64)],
            [dict(self.meta, created_at="2026-01-01T00:06:00Z")],
            [dict(self.meta, created_at="2026-01-01T00:06:59Z")],
            [dict(self.meta, created_at="2026-01-01T00:08:31Z")],
            [dict(self.meta, workflow_run=dict(self.meta["workflow_run"], head_sha="c" * 40))],
        ):
            with self.subTest(artifacts=artifacts), self.assertRaises(ValueError):
                self.inspect(artifacts=artifacts)

    def test_contract_workflow_is_read_only(self):
        workflow = Path(r.CI).read_text()
        for forbidden in ("workflow_dispatch", "id-token:", ": write", "environment:", "npm publish"):
            self.assertNotIn(forbidden, workflow)


class Preparation(unittest.TestCase):
    def test_request(self):
        first = spec.load("0.1.0")
        with patch.object(spec, "target", return_value=first):
            self.assertEqual(rehearse_release.request(["--active"]), (first, False))
            self.assertEqual(rehearse_release.request(["--version", "0.1.0"]), (first, False))
            for argv in (["--version", "0.2.0"], ["--prepare", "0.2.0"], ["--prepare", "0.0.9"], [], ["--publish"],
                         ["--prepare", "0.2.0", "--consumed", "0.0.9"], ["--prepare", "0.2.0", "--other", "0.1.0"]):
                with self.subTest(argv=argv), self.assertRaises(ValueError):
                    rehearse_release.request(argv)
        moved = spec.target(pin="e" * 64)
        with patch.object(spec, "target", return_value=moved):
            with self.assertRaisesRegex(ValueError, "expected --version <prepared>"):
                rehearse_release.request(["--version", "0.1.0"])
            for version in ("0.1.0", "0.0.1", "1.0", "0.2.0-rc.1"):
                with self.subTest(version=version), self.assertRaises(ValueError):
                    rehearse_release.request(["--prepare", version])
            with self.assertRaisesRegex(ValueError, "commit notes/9.9.9.md first"):
                rehearse_release.request(["--prepare", "9.9.9"])
            with self.assertRaisesRegex(ValueError, "nothing to supersede"):
                rehearse_release.request(["--prepare", "9.9.9", "--consumed", "0.1.0"])
        with patch.object(spec, "target", return_value=first):
            # Same catalog, consumed version named explicitly: reaches the notes check.
            with self.assertRaisesRegex(ValueError, "commit notes/9.9.9.md first"):
                rehearse_release.request(["--prepare", "9.9.9", "--consumed", "0.1.0"])


if __name__ == "__main__":
    unittest.main()
