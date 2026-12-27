"""Only reconcile draft 499404850. No dispatch, retries, OIDC or npm writes."""

import json
import os
from pathlib import Path
import subprocess
import sys
import time

import icons_registry as registry
import icons_release as c
from icons_release import same, canonical, timestamp
from release import require, parse, digest

ENV = os.environ
ORIGINAL = "b78a968aa43a20b4b458035d26a015fcf2d65908"
TREE = "ddb4fb3cdf851b0c873c2bd73a262f88a44d8425"
PROOF = "962ab6a231d034a90e4a7096f4f574e4abca8528de1ec9262d3e5c41fd3fca22"
ARCHIVE = "sha256:f2c05bab8b593df972c4ff7dcb9c4cec4211e7c633d60689319f84eb8f51329c"
BINDING_HASH = "a396618faca56a50d5b7fda146ea0fbfc1b71e2abe25b385b0e8568b411f2dfb"
DRAFT_PROOF = "b6175ab35703f0dec5472598ab70590cafd31f9a549854e3b3c4fd3e640b7ad4"
REVISION = "5046143874db9f4dc3ea9a0c586f40c96d243fb7ad2514b8d7f95aaaffdbf104"
VERIFIED = "be858768ce554ee57b2c51c64b95bec119695e1f2b1b6e9f88433fcb8e016944"
OID = 52090891379
CI = 52089052438
ART = 17968272498
DRAFT = 499404850
PATH = f"releases/{DRAFT}"
FLOW = ".github/workflows/recover-030.yml"
BRANCH = "fix/icons-030-finalize"
SLOT = "zudo-icons-attempt/0.3.0/finalize"
RELEASE = c.spec.load("0.3.0")
TAGS = {
    RELEASE.tag: "1410b87c0aac5e4bfcfa0abaf623d06c8aca212a",
    RELEASE.mark: "45fab5f1ccc077c84be59b88dedaecd9d671dfa3",
}


def authority():
    sha = ENV["GITHUB_SHA"]
    same(ENV, GITHUB_EVENT_NAME="workflow_run", GITHUB_RUN_ATTEMPT="1",
         GITHUB_REF="refs/heads/main", GITHUB_REPOSITORY=c.REPO,
         GITHUB_REPOSITORY_ID=str(c.RID), GITHUB_WORKFLOW_SHA=sha,
         GITHUB_WORKFLOW_REF=c.REPO + "/" + FLOW + "@refs/heads/main")
    src = c.source()
    same(src, commit=sha)
    tree = src["tree"]
    commit = c.api("git/commits/" + sha)
    same(commit["tree"], sha=tree)
    base, head = commit["parents"]
    same(base, sha=ORIGINAL)
    pr = c.verify_merge_owner(commit, sha)
    same(pr["head"], ref=BRANCH)
    same(pr["head"]["repo"], full_name=c.REPO, id=c.RID)
    same(c.api("git/commits/" + head["sha"])["tree"], sha=tree)
    changes = subprocess.check_output(["git", "diff-tree", "-r", "--name-status", ORIGINAL, sha])
    paths = [FLOW, "tools/recover_030.py", "tools/test_recover_030.py"]
    require(changes.decode().splitlines() == ["A\t" + p for p in paths], "unexpected changes")
    main = c.api("branches/main")
    same(main, protected=True)
    same(main["commit"], sha=sha)
    checks = main["protection"]["required_status_checks"]
    same(checks, enforcement_level="everyone")
    require(dict(context="icon-contract", app_id=15368) in checks["checks"], "required CI")
    event = parse(Path(ENV["GITHUB_EVENT_PATH"]).read_bytes())
    same(event, action="completed")
    same(event["repository"], id=c.RID, full_name=c.REPO)
    upstream = event["workflow_run"]
    ci = upstream["id"]
    run = check_run(ci, sha, tree, 456734661, c.CI, "push", "success")
    same(upstream, head_sha=sha, workflow_id=456734661, event="push", run_attempt=1,
         head_branch="main", path=c.CI, status="completed", conclusion="success")
    jobs = c.api(f"actions/runs/{ci}/attempts/1/jobs")
    same(jobs, total_count=1)
    (job,) = jobs["jobs"]
    same(job, name="icon-contract", run_id=ci, run_attempt=1, head_sha=sha,
         status="completed", conclusion="success")
    wf = c.api("actions/workflows/recover-030.yml")
    same(wf, path=FLOW, state="active")
    rid = int(ENV["GITHUB_RUN_ID"])
    op = check_run(rid, sha, tree, wf["id"], FLOW, "workflow_run", None)
    now = time.time()
    require(now - 5400 <= timestamp(run["created_at"]) <= timestamp(run["updated_at"])
            <= timestamp(op["created_at"]) <= now, "stale operation")
    return digest(canonical([sha, tree, ci, rid, BINDING_HASH, VERIFIED, REVISION]).encode())


def check_run(rid, sha, tree, wid, path, event, conclusion):
    run = c.api(f"actions/runs/{rid}")
    same(
        run,
        id=rid,
        workflow_id=wid,
        path=path,
        event=event,
        head_sha=sha,
        head_branch="main",
        run_attempt=1,
        status="completed" if conclusion else "in_progress",
        conclusion=conclusion,
    )
    for key in ("repository", "head_repository"):
        same(run[key], id=c.RID, full_name=c.REPO)
    same(run["head_commit"], id=sha, tree_id=tree)
    return run


def draft(binding, published=False):
    row = c.api(PATH)
    same(
        row,
        id=DRAFT,
        node_id="RE_kwDOWV5uus4dxFAy",
        target_commitish=ORIGINAL,
        tag_name=RELEASE.tag,
        name=RELEASE.title,
        body=RELEASE.notes.read_text(),
        assets=[],
        prerelease=False,
        draft=not published,
    )
    require(c.draft_digest(binding, DRAFT, RELEASE) == DRAFT_PROOF, "draft binding")
    revision = c.revision(row)
    if published:
        require(row["published_at"] and row == c.api("releases/tags/" + RELEASE.tag), "public readback")
    else:
        require(revision == REVISION and row["published_at"] is None, "edited draft")
    require(c.api(PATH + "/assets") == [], "assets")
    return row


def tags(binding):
    policy = c.tag_policy()
    c.retention(c.api("rulesets/" + str(policy["id"])), policy)
    for name, oid in TAGS.items():
        ref = c.api("git/ref/tags/" + name)
        same(ref, ref="refs/tags/" + name)
        same(ref["object"], type="tag", sha=oid)
        tag = c.api("git/tags/" + oid)
        same(tag, tag=name, sha=oid, message=c.tag_message(binding))
        same(tag["object"], type="commit", sha=ORIGINAL)


def history():
    check_run(CI, ORIGINAL, TREE, 456734661, c.CI, "push", "success")
    check_run(OID, ORIGINAL, TREE, 457782564, c.FLOW, "workflow_run", "failure")
    jobs = c.api(f"actions/runs/{OID}/attempts/1/jobs")
    expected = {
        "gate": (161069181767, "success"),
        "prepare": (161069258857, "success"),
        "claim": (161072091615, "success"),
        "submit": (161072278211, "success"),
        "verify": (161072858965, "failure"),
        "finalize": (161080482060, "skipped"),
    }
    same(jobs, total_count=len(expected))
    for j in jobs["jobs"]:
        jid, result = expected.pop(j["name"])
        same(j, id=jid, run_attempt=1, run_id=OID, head_sha=ORIGINAL,
             status="completed", conclusion=result)
        if j["name"] == "verify":
            failures = [s["name"] for s in j["steps"] if s["conclusion"] == "failure"]
            require(failures == ["Run python3 -B tools/icons_release.py verify"], "verify step")
    require(not expected, "missing job")
    same(c.api("git/commits/" + ORIGINAL)["tree"], sha=TREE)
    data = artifact()
    binding = canonical(dict(
        source=ORIGINAL, tree=TREE, ci=CI, run=OID, artifact=ART, archive=ARCHIVE,
        proof=PROOF, manifest=RELEASE.digest, sha256=RELEASE.sha256, package=c.NAME,
        version=RELEASE.version, recovery=c.recovery_evidence(RELEASE, data),
    ))
    require(digest(binding.encode()) == BINDING_HASH, "historical binding")
    tags(binding)
    return binding


def artifact():
    meta = c.api(f"actions/artifacts/{ART}")
    same(
        meta,
        id=ART,
        expired=False,
        name="icon-evidence-" + ORIGINAL,
        digest=ARCHIVE,
        size_in_bytes=920453,
    )
    same(
        meta["workflow_run"],
        id=CI,
        repository_id=c.RID,
        head_repository_id=c.RID,
        head_sha=ORIGINAL,
        head_branch="main",
    )
    require(timestamp(meta["expires_at"]) > time.time(), "expired")
    data = c.archive(c.api(f"actions/artifacts/{ART}/zip", binary=True), meta)
    require(digest(data) == PROOF, "receipt")
    same(
        parse(data),
        commit=ORIGINAL,
        tree=TREE,
        notes=digest(RELEASE.notes.read_bytes()),
        sha256=RELEASE.sha256,
        packed=1570833, manifest=RELEASE.digest, integrity=RELEASE.integrity,
    )
    return data


def public(binding, verify=False):
    raw, proof = registry.registry(binding, RELEASE)
    require(proof == VERIFIED, "registry drift")
    if verify:
        # Verify the pinned bundle against the original publisher identity.
        package = parse(registry.fetch(registry.DOCUMENT))
        archive = registry.metadata(package, raw, RELEASE)
        attestations = parse(registry.fetch(registry.attest(RELEASE.version)))["attestations"]
        (bundle,) = [a["bundle"] for a in attestations if a["predicateType"] == registry.SLSA]
        require(digest(json.dumps([binding, archive, bundle], sort_keys=True).encode()) == VERIFIED,
                "attestation drift")
        registry.provenance(bundle, ORIGINAL, str(OID), archive, RELEASE.version)
    return raw


def verify_public():
    binding = history()
    vacant()
    ENV.pop("GH_TOKEN", None)
    raw = public(binding, verify=True)
    os.chdir("../historical")
    same(c.source(), commit=ORIGINAL, tree=TREE)
    historical_install(raw)


def vacant():
    require(c.api("git/matching-refs/tags/" + SLOT) == [], "attempt exists")


def historical_install(raw):
    # check.ROOT is fixed at import. Start with a clean module graph and
    # only the original checkout's tools and dependencies.
    subprocess.run(
        [
            sys.executable,
            "-I",
            "-B",
            "-c",
            "import sys; sys.path.insert(0,'tools'); from icons_registry import installed; from release_spec import load; installed(sys.stdin.buffer.read(), load('0.3.0'))",
        ],
        input=raw,
        check=True,
        env={key: ENV[key] for key in ("PATH", "HOME")},
    )


def admit():
    token = authority()
    verify_public()
    c.output("proof", token)


def reserve(token):
    ref = "refs/tags/" + SLOT
    vacant()
    message = canonical(dict(run=int(ENV["GITHUB_RUN_ID"]), proof=token, draft=DRAFT))
    obj = c.api("git/tags", dict(tag=SLOT, message=message, object=ENV["GITHUB_SHA"], type="commit"))
    created = c.api("git/refs", dict(ref=ref, sha=obj["sha"]))
    for row in [created, c.api("git/ref/tags/" + SLOT)]:
        same(row, ref=ref)
        same(row["object"], type="tag", sha=obj["sha"])
    tag = c.api("git/tags/" + obj["sha"])
    same(tag, tag=SLOT, sha=obj["sha"], message=message)
    same(tag["object"], type="commit", sha=ENV["GITHUB_SHA"])


def finalize():
    token = authority()
    same(ENV, PROOF=token)
    binding = history()
    public(binding)
    row = draft(binding)
    reserve(token)
    require(authority() == token, "changed authority")
    tags(binding)
    public(binding)
    require(row == draft(binding), "draft drift")
    result = c.api(PATH, dict(draft=False), finalize=True)
    same(result, id=DRAFT, draft=False)
    require(draft(binding, True) == result, "response drift")


if __name__ == "__main__":
    if sys.argv[1] == "rehearse":
        verify_public()
    elif sys.argv[1] == "admit":
        admit()
    elif sys.argv[1] == "finalize":
        finalize()
    else:
        raise SystemExit("unsupported operation")
