"""Only reconcile draft 500098578. No dispatch, retries, OIDC or npm writes."""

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
ORIGINAL = "9e7c0f891f78affd3c9fcf6f86b6d8a59a995ddb"
TREE = "957335a89c184ccb5500bde374832c00ad7e7619"
PROOF = "705f0515f8c8530fae22434dc296821819790b71ee304235a0c399a75cc212ff"
ARCHIVE = "sha256:e8bb37e385552d4383b99abf1a189b01b87c1a6596202af8558ee7f8c99148b8"
BINDING_HASH = "4bd847edfd94e8b67263216b28b86e7281cb367bcbfc948cdb80c2f3e7587c7d"
DRAFT_PROOF = "e3cdc8f17f26488568b502c45fb1943b864f0f4b445f7c995d5507197211559e"
REVISION = "f555adade0047a1ecfd95d9dc7f945b781cd001ce0e54c811dc25c6027ca50de"
VERIFIED = "f38413ebbb197ced4bdbde2051499d284b0988616bca9138a9ac6d6be507b177"
OID = 52183838469
CI = 52182454983
ART = 18005961397
DRAFT = 500098578
PATH = f"releases/{DRAFT}"
FLOW = ".github/workflows/recover-040.yml"
BRANCH = "fix/icons-040-finalize"
SLOT = "zudo-icons-attempt/0.4.0/finalize"
RELEASE = c.spec.load("0.4.0")
TAGS = {
    RELEASE.tag: "1718da52f6df829f306854d395f653e6beb9aefa",
    RELEASE.mark: "6cf7b1be1ffdcf5e94d3553f60b985bedd7e9d0e",
}


def owner(commit, sha):
    c.verify_merge_owner(commit, sha)
    pulls = c.api(f"commits/{sha}/pulls")
    (pr,) = [p for p in pulls if p["base"]["ref"] == "main"
             and p.get("merge_commit_sha") == sha and p.get("merged_at")]
    same(pr["head"], sha=commit["parents"][1]["sha"])
    same(pr["head"]["repo"], full_name=c.REPO, id=c.RID)
    return pr


def publisher():
    runs = c.api("actions/workflows/publish-icons.yml/runs?head_sha=" + ORIGINAL)
    same(runs, total_count=1)
    (run,) = runs["workflow_runs"]
    same(run, id=OID, run_attempt=1, status="completed", conclusion="failure")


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
    pr = owner(commit, sha)
    same(pr["head"], ref=BRANCH)
    same(c.api("git/commits/" + head["sha"])["tree"], sha=tree)
    changes = subprocess.check_output(["git", "diff-tree", "-r", "--name-status", ORIGINAL, sha])
    paths = [FLOW, "tools/recover_040.py", "tools/test_recover_040.py"]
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
    wf = c.api("actions/workflows/recover-040.yml")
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
        node_id="RE_kwDOWV5uus4dzuYS",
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
        "gate": (161367355707, "success"),
        "prepare": (161367427626, "success"),
        "claim": (161370335192, "success"),
        "submit": (161370451510, "success"),
        "verify": (161370951046, "failure"),
        "finalize": (161378728518, "skipped"),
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
    commit = c.api("git/commits/" + ORIGINAL)
    same(commit["tree"], sha=TREE)
    same(owner(commit, ORIGINAL), number=291)
    publisher()
    artifact()
    binding = canonical(dict(
        source=ORIGINAL, tree=TREE, ci=CI, run=OID, artifact=ART, archive=ARCHIVE,
        proof=PROOF, manifest=RELEASE.digest, sha256=RELEASE.sha256, package=c.NAME,
        version=RELEASE.version,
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
        size_in_bytes=920446,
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
        packed=RELEASE.packed, installed=RELEASE.installed,
        manifest=RELEASE.digest, integrity=RELEASE.integrity,
        version=RELEASE.version, package=c.NAME, prepared=True,
        publisher=digest(Path(c.FLOW).read_bytes()), workflow=digest(Path(c.CI).read_bytes()),
    )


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
            "import sys; sys.path.insert(0,'tools'); from icons_registry import installed; from release_spec import load; installed(sys.stdin.buffer.read(), load('0.4.0'))",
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
    same(ENV, PROOF=token, DRAFT=str(DRAFT))
    binding = history()
    public(binding)
    row = draft(binding)
    reserve(token)
    require(authority() == token, "changed authority")
    publisher()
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
