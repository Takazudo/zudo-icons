"""One existing draft. No general release inputs, retry, OIDC or npm writes."""

import json
import os
from pathlib import Path
import subprocess
import sys
import time

import release_ci as c
import registry_proof as registry
from release import require, parse, digest
from release_ci import same, canonical, timestamp

ORIGINAL = "e4e09ef851369bb9e52cc410842ae7f2502baf0d"
TREE = "7c9a07b0bfd15e45c502381e80286b3e36539c30"
SETUP_HASH = "c187c80252f09c2ac000d50a4d3632f613bf058f627b9ad199a5a280f97cc00b"
PROOF = "641b14e297e869bfacd4a62cea8db27dea82e4e3e414e8e2ba7e5a30f2cbcf85"
ARCHIVE = "sha256:84aa3a65a84652fd1bf707677858b97f9a9aa4647fb559fdc433f3c9de837b67"
DRAFT_PROOF = "4ffcb29344c18464c849372e8cac304b64d63ff4ed6137d65fabcfcb8c37a6c7"
REVISION = "0abac4d31ae0b910318d94140adc5bb542cb898a2f2eaac0b9fd48d93cbf9700"
VERIFIED = "5373e58c545d7dc735a4f370a2c068ecf325242ca0e23e0f60ad73a49b030906"
OID = 50047227668
CI = 50043873604
ART = 17110249403
DRAFT = 486305941
PATH = f"releases/{DRAFT}"
FLOW = ".github/workflows/recover-010.yml"
SLOT = "zudo-icons-attempt/0.1.0/finalize"
TAGS = {
    c.TAG: "5ae41ff5f3ec298f7426dbf4dfc1f3769c307ca4",
    c.MARK: "298f8c99b693f2c33af36adb51eec4b02c4480a1",
}
BINDING = canonical(
    dict(
        source=ORIGINAL,
        tree=TREE,
        ci=CI,
        run=OID,
        artifact=ART,
        archive=ARCHIVE,
        proof=PROOF,
        sha256=c.PIN,
        package=c.NAME,
        version=c.VERSION,
    )
)
ENV = os.environ
ADMIN = dict(strict=True, admins=True, force=False, delete=False, pr=True, bypass=False)


def check_context(sha, tree, ci):
    main = c.api("branches/main")
    same(main, protected=True)
    same(main["commit"], sha=sha)
    same(c.api("git/commits/" + sha)["tree"], sha=tree)
    checks = main["protection"]["required_status_checks"]
    same(checks, enforcement_level="everyone")
    (check,) = [x for x in checks["checks"] if x["context"] == "icon-contract"]
    same(check, app_id=15368)
    check_run(ci, sha, tree, 456734661, c.CI, "push", "success")
    rows = c.api(f"actions/runs/{ci}/attempts/1/jobs")
    same(rows, total_count=2)
    require(sorted(j["name"] for j in rows["jobs"]) == ["icon-contract", "legacy-seed"], "checks")
    for job in rows["jobs"]:
        same(job, run_id=ci, head_sha=sha, run_attempt=1, status="completed", conclusion="success")
        require(job["steps"] and all(s["conclusion"] == "success" for s in job["steps"]), "steps")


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


def protections(rule, revision, admin=False):
    require(type(rule) is int and rule > 0 and rule != 29795651, "slot rule")
    for rid, updated, targets in [
        (29795651, "2026-12-17T10:43:43.076Z", list(TAGS)),
        (rule, revision, [SLOT]),
    ]:
        obj = c.api(f"rulesets/{rid}")
        same(
            obj,
            id=rid,
            source_type="Repository",
            source=c.REPO,
            target="tag",
            enforcement="active",
            updated_at=updated,
        )
        refs = obj["conditions"]["ref_name"]
        require(
            refs["exclude"] == []
            and sorted(refs["include"]) == sorted("refs/tags/" + t for t in targets),
            "targets",
        )
        require(sorted(x["type"] for x in obj["rules"]) == ["deletion", "update"], "retention")
        if admin or "bypass_actors" in obj:
            same(obj, bypass_actors=[])
    if admin:
        policy = c.api("branches/main/protection")
        same(policy["required_status_checks"], strict=True)
        same(policy["enforce_admins"], enabled=True)
        for k in ("allow_force_pushes", "allow_deletions"):
            same(policy[k], enabled=False)
        same(policy["required_pull_request_reviews"], required_approving_review_count=0)


def evidence(ci, rule):
    # Read only the archived canonical bytes. No replay of the expired setup.
    raw = sys.stdin.buffer.read()
    require(digest(raw.removesuffix(b"\n")) == SETUP_HASH, "archive digest")
    same(parse(subprocess.check_output(["gh", "api", "user"], timeout=30)), login="Takazudo", id=128233)
    src = c.source()
    check_context(src["commit"], src["tree"], ci)
    revision = c.api(f"rulesets/{rule}")["updated_at"]
    protections(rule, revision, True)
    draft()
    print(
        canonical(
            dict(
                schema=1,
                admin=ADMIN,
                originalSetup=SETUP_HASH,
                sha=src["commit"],
                tree=src["tree"],
                ci=ci,
                rule=rule,
                revision=revision,
                observed=int(time.time()),
                draft=DRAFT,
            )
        )
    )


def fresh(observed, created, now):
    require(now - 3600 < observed <= created <= now, "stale evidence")


def authority():
    sha = ENV["GITHUB_SHA"]
    same(
        ENV,
        GITHUB_EVENT_NAME="workflow_dispatch",
        GITHUB_RUN_ATTEMPT="1",
        GITHUB_REF="refs/heads/main",
        GITHUB_REPOSITORY=c.REPO,
        GITHUB_REPOSITORY_ID=str(c.RID),
        GITHUB_WORKFLOW_SHA=sha,
        GITHUB_WORKFLOW_REF=c.REPO + "/" + FLOW + "@refs/heads/main",
    )
    event = parse(Path(ENV["GITHUB_EVENT_PATH"]).read_bytes())
    same(event["sender"], login="Takazudo", id=128233)
    same(event["repository"], id=c.RID, full_name=c.REPO)
    same(ENV, OLD_SETUP_PRESENT="false")
    e = parse(event["inputs"]["evidence"])
    src = c.source()
    same(src, commit=sha)
    same(e, schema=1, admin=ADMIN, originalSetup=SETUP_HASH, sha=sha, tree=src["tree"], draft=DRAFT)
    require(
        set(e) == set("schema admin originalSetup sha tree ci rule revision observed draft".split()),
        "fields",
    )
    same(e["admin"], **ADMIN)
    require(type(e["ci"]) is int and e["ci"] > 0 and type(e["observed"]) is int, "identity")
    check_context(sha, src["tree"], e["ci"])
    wf = c.api("actions/workflows/recover-010.yml")
    same(wf, path=FLOW, state="active")
    rid = int(ENV["GITHUB_RUN_ID"])
    run = check_run(rid, sha, src["tree"], wf["id"], FLOW, "workflow_dispatch", None)
    for k in ("actor", "triggering_actor"):
        same(run[k], login="Takazudo", id=128233)
    now = time.time()
    fresh(e["observed"], timestamp(run["created_at"]), now)
    protections(e["rule"], e["revision"])
    return digest(canonical([e, rid, wf["id"], BINDING, VERIFIED, REVISION]).encode())


def draft(published=False):
    row = c.api(PATH)
    same(
        row,
        id=DRAFT,
        node_id="RE_kwDOWV5uus4c_HCV",
        target_commitish=ORIGINAL,
        tag_name=c.TAG,
        name=c.NAME + " " + c.VERSION,
        body=c.NOTES.read_text(),
        assets=[],
        prerelease=False,
        draft=not published,
    )
    require(c.draft_digest(BINDING, DRAFT) == DRAFT_PROOF, "draft binding")
    revision = c.revision(row)
    if published:
        require(row["published_at"] and row == c.api("releases/tags/" + c.TAG), "public readback")
    else:
        require(revision == REVISION and row["published_at"] is None, "edited draft")
    require(c.api(PATH + "/assets") == [], "assets")
    return row


def tags():
    for name, oid in TAGS.items():
        ref = c.api("git/ref/tags/" + name)
        same(ref, ref="refs/tags/" + name)
        same(ref["object"], type="tag", sha=oid)
        tag = c.api("git/tags/" + oid)
        same(tag, tag=name, sha=oid, message=canonical(dict(binding=BINDING, setupSha256=SETUP_HASH)))
        same(tag["object"], type="commit", sha=ORIGINAL)


def history():
    check_run(CI, ORIGINAL, TREE, 456734661, c.CI, "push", "success")
    check_run(OID, ORIGINAL, TREE, 457782564, c.FLOW, "workflow_run", "failure")
    jobs = c.api(f"actions/runs/{OID}/attempts/1/jobs")
    expected = {
        "prepare": (154284266588, "success"),
        "claim": (154287854771, "success"),
        "submit": (154288200018, "success"),
        "verify": (154291137664, "failure"),
        "finalize": (154291487736, "skipped"),
    }
    same(jobs, total_count=len(expected))
    for j in jobs["jobs"]:
        jid, result = expected.pop(j["name"])
        same(
            j,
            id=jid,
            run_attempt=1,
            run_id=OID,
            head_sha=ORIGINAL,
            status="completed",
            conclusion=result,
        )
        if j["name"] in ("claim", "submit"):
            require(
                timestamp(j["completed_at"]) < timestamp("2026-12-17T12:36:05Z"), "historical expiry"
            )
    require(not expected, "missing job")
    same(c.api("git/commits/" + ORIGINAL)["tree"], sha=TREE)
    artifact()
    tags()


def artifact():
    meta = c.api(f"actions/artifacts/{ART}")
    same(
        meta,
        id=ART,
        expired=False,
        name="icon-evidence-" + ORIGINAL,
        digest=ARCHIVE,
        size_in_bytes=341999,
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
        notes=digest(c.NOTES.read_bytes()),
        sha256=c.PIN,
        packed=593223,
    )


def public():
    raw, proof = registry.registry(BINDING)
    require(proof == VERIFIED, "registry drift")
    return raw


def verify_public():
    history()
    raw = public()
    package = parse(registry.fetch(registry.ROOT + registry.PACKAGE))
    archive = registry.metadata(package, raw)
    (bundle,) = [
        a["bundle"]
        for a in parse(registry.fetch(registry.ATTEST))["attestations"]
        if a["predicateType"] == registry.SLSA
    ]
    require(
        digest(json.dumps([BINDING, archive, bundle], sort_keys=True).encode()) == VERIFIED, "bundle"
    )
    (entry,) = bundle["verificationMaterial"]["tlogEntries"]
    require(int(entry["logIndex"]) == 4448499876, "Rekor")
    registry.provenance(bundle, ORIGINAL, str(OID), archive)
    ENV.pop("GH_TOKEN")
    for filename in ["release_ci.py", "registry_proof.py", "npm-provenance.js"]:
        require(
            Path("tools", filename).read_bytes() == Path("../historical/tools", filename).read_bytes(),
            "verifier drift",
        )
    os.chdir("../historical")
    same(c.source(), commit=ORIGINAL, tree=TREE)
    historical_install(raw)


def historical_install(raw):
    # check.ROOT is fixed at import. Start with a clean module graph and
    # only the original checkout's tools and dependencies.
    subprocess.run(
        [
            sys.executable,
            "-I",
            "-B",
            "-c",
            "import sys; sys.path.insert(0,'tools'); from registry_proof import installed; installed(sys.stdin.buffer.read())",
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
    require(c.api("git/matching-refs/tags/" + SLOT) == [], "attempt exists")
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
    history()
    public()
    row = draft()
    reserve(token)
    require(authority() == token, "changed authority")
    tags()
    public()
    require(row == draft(), "draft drift")
    result = c.api(PATH, dict(draft=False), finalize=True)
    same(result, id=DRAFT, draft=False)
    require(draft(True) == result, "response drift")


if __name__ == "__main__":
    if sys.argv[1] == "evidence":
        evidence(int(sys.argv[2]), int(sys.argv[3]))
    elif sys.argv[1] == "rehearse":
        verify_public()
    elif sys.argv[1] == "admit":
        admit()
    elif sys.argv[1] == "finalize":
        finalize()
    else:
        raise SystemExit("unsupported operation")
