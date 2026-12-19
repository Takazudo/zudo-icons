"""One existing draft. No general release inputs, retry, OIDC or npm writes."""

import datetime
import json
import os
from pathlib import Path
import subprocess
import sys
import time

import release_ci as c
import icons_registry as registry
import icons_release as protocol
import release_spec as spec
from release import require, parse, digest
from release_ci import same, canonical, timestamp

ORIGINAL = "d79ef9aa3cc34f6cb2625a9da32a995a8d9dc70a"
TREE = "2304a07143a06ccd9a468b6de709193f0170a6e5"
SETUP_HASH = "a3503a797a0fbb3ec8ea19f1644db3af17bf8dcae9bd34aba5b63068e2cee9db"
PROOF = "a036d7c849e2c20bcb84aa87533e8f49a5c1dad31300fbb69223a9175db19c24"
ARCHIVE = "sha256:6b62d811e8281b4f92ae419c268ee00cec40f01f35996d2007ba304cae1fbd6d"
DRAFT_PROOF = "e6b8a8785e6515fa8210753efe30e8000474bb1e5c7d1885d938f1066741d48c"
REVISION = "707efeff6f783b0cad3943cfe5ba2e880800d36ffffec15718f53d9e17d7684e"
VERIFIED = "891e0df34c382d6eee5748113cf22749d5ef5da8efb7da81889a6356fa228a1b"
OID = 50476776345
CI = 50475145593
ART = 17304814884
DRAFT = 488996673
PATH = f"releases/{DRAFT}"
FLOW = ".github/workflows/recover-011.yml"
SLOT = "zudo-icons-attempt/0.1.1/finalize"
VERSION = '0.1.1'
RELEASE = spec.load(VERSION)
TAG_RULE = 29977852
TAG_REVISION = '2026-12-19T10:11:22.291Z'
TAGS = {
    RELEASE.tag: "c4bb450b87d25c2aab444fc8f942317df06f79a9",
    RELEASE.mark: "e449ff865cce5f978369fa437b14d503e379abaf",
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
        sha256=RELEASE.sha256,
        package=c.NAME,
        version=VERSION,
        manifest=RELEASE.digest,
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
    require(rule == TAG_RULE and revision == TAG_REVISION, "pinned tag policy")
    obj = c.api(f"rulesets/{TAG_RULE}")
    observed_revision = obj["updated_at"]
    if admin:
        # Authenticated CLI may render RFC3339 in the operator's timezone.
        observed_revision = datetime.datetime.fromisoformat(observed_revision).astimezone(
            datetime.timezone.utc
        ).isoformat(timespec="milliseconds").replace("+00:00", "Z")
    require(observed_revision == TAG_REVISION, "changed tag rule")
    same(obj, id=TAG_RULE, source_type="Repository", source=c.REPO, target="tag", enforcement="active")
    refs = obj["conditions"]["ref_name"]
    require(refs["exclude"] == [] and sorted(refs["include"]) == sorted(protocol.PATTERNS), "targets")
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
    revision = TAG_REVISION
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
    wf = c.api("actions/workflows/recover-011.yml")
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
        node_id="RE_kwDOWV5uus4dJX9B",
        target_commitish=ORIGINAL,
        tag_name=RELEASE.tag,
        name=c.NAME + " " + VERSION,
        body=RELEASE.notes.read_text(),
        assets=[],
        prerelease=False,
        draft=not published,
    )
    require(protocol.draft_digest(BINDING, DRAFT, RELEASE) == DRAFT_PROOF, "draft binding")
    revision = c.revision(row)
    if published:
        require(row["published_at"] and row == c.api("releases/tags/" + RELEASE.tag), "public readback")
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
        "prepare": (155749845811, "success"),
        "claim": (155751819975, "success"),
        "submit": (155751946805, "success"),
        "verify": (155752828390, "failure"),
        "finalize": (155752959485, "skipped"),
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
                timestamp(j["completed_at"]) < timestamp("2026-12-19T11:14:47.921Z"), "historical expiry"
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
        size_in_bytes=342050,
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
        packed=595137,
    )


def public():
    raw, proof = registry.registry(BINDING, RELEASE)
    require(proof == VERIFIED, "registry drift")
    return raw


def verify_public():
    history()
    raw = public()
    package = parse(registry.fetch(registry.DOCUMENT))
    archive = registry.metadata(package, raw, RELEASE)
    (bundle,) = [
        a["bundle"] for a in parse(registry.fetch(registry.attest(VERSION)))["attestations"]
        if a["predicateType"] == registry.SLSA
    ]
    require(digest(json.dumps([BINDING, archive, bundle], sort_keys=True).encode()) == VERIFIED, "bundle")
    registry.provenance(bundle, ORIGINAL, str(OID), archive, VERSION)
    ENV.pop("GH_TOKEN", None)
    for filename in ["release_ci.py", "icons_release.py", "release_spec.py", "icons_registry.py", "registry_proof.py", "npm-provenance.js"]:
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
            "import sys; sys.path.insert(0,'tools'); from icons_registry import installed; from release_spec import load; installed(sys.stdin.buffer.read(), load('0.1.1'))",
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
