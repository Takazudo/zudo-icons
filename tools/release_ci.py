"""Fixed 0.1.0 CI protocol. Only claim and submit perform remote writes."""

import datetime
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
import urllib.request
import zipfile

from rehearse_release import PIN, VERSION, NAME, stable, source
from release import digest, parse, require

REPO = "Takazudo/zudo-icons"
RID = 1499360954
TAG = "v0.1.0"
MARK = "zudo-icons-attempt/0.1.0/publish"
FLOW = ".github/workflows/publish-icons.yml"
CI = ".github/workflows/contract.yml"
NOTES = Path("notes/0.1.0.md")
REPORTS = {"imports.json", "browser.json", "dry-run.json", "pack.json"}
ENV = os.environ


def same(actual, **expected):
    for key, value in expected.items():
        require(type(actual[key]) is type(value) and actual[key] == value, key)


def output(name, value):
    require(re.fullmatch("[a-f0-9]+", value), "unsafe output")
    with open(ENV["GITHUB_OUTPUT"], "a") as f:
        print(name + "=" + value, file=f)


def proof():
    (path,) = Path("evidence/rehearsal").glob("attempt-*/receipt.json")
    state = parse(path.read_bytes())
    same(
        state,
        **source(),
        attempt=path.parent.name,
        package=NAME,
        version=VERSION,
        purpose="offline-rehearsal-only",
        packed=593223,
        sha256=PIN,
        notes=digest(NOTES.read_bytes()),
    )
    require(state["reports"] == {n: digest((path.parent / n).read_bytes()) for n in REPORTS}, "reports")
    del state["attempt"]
    state["workflow"] = digest(Path(CI).read_bytes())
    state["publisher"] = digest(Path(FLOW).read_bytes())
    return json.dumps(state, sort_keys=True).encode()


def archive(raw, meta):
    same(meta, expired=False, size_in_bytes=len(raw), digest="sha256:" + digest(raw))
    with zipfile.ZipFile(io.BytesIO(raw)) as z:
        require(
            sorted(z.namelist()) == ["browser.json", "imports.json", "pack.json", "stable.json"],
            "members",
        )
        require(all(i.file_size < 16000000 for i in z.infolist()) and not z.testzip(), "inventory")
        return z.read("stable.json")


def api(path, create=None, binary=False, *, finalize=False):
    # gh does read-only downloads including GitHub's signed artifact redirect.
    url = "repos/" + REPO + "/" + path
    if create is None:
        data = subprocess.check_output(["gh", "api", url], timeout=60)
        return data if binary else parse(data)

    # Never follow redirects or retry a write.
    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, *args):
            return None

    req = urllib.request.Request(
        "https://api.github.com/" + url,
        json.dumps(create).encode(),
        {"Authorization": "Bearer " + ENV["GH_TOKEN"], "Content-Type": "application/json"},
    )
    if finalize:
        require(path == "releases/" + ENV["DRAFT"] and create == {"draft": False}, "finalization only")
        req.method = "PATCH"
    with urllib.request.build_opener(NoRedirect).open(req, timeout=30) as res:
        require(res.status == (200 if finalize else 201), "create acknowledgement")
        return parse(res.read())


def event_check(event, run, op, sha, tree, rid, oid, wid):
    same(event, action="completed")
    same(event["repository"], id=RID, full_name=REPO)
    for row in [event["workflow_run"], run, op]:
        for field in ["head_repository", "repository"]:
            same(row[field], id=RID, full_name=REPO)
        same(row, head_sha=sha, head_branch="main", run_attempt=1)
        same(row["head_commit"], id=sha, tree_id=tree)
    for row in [event["workflow_run"], run]:
        same(
            row,
            id=rid,
            workflow_id=456734661,
            path=CI,
            event="push",
            status="completed",
            conclusion="success",
        )
    same(
        op,
        id=oid,
        workflow_id=wid,
        path=FLOW,
        event="workflow_run",
        status="in_progress",
        conclusion=None,
    )
    require(
        oid != rid and wid != 456734661 and all(type(i) is int and i > 0 for i in (oid, rid, wid)),
        "distinct operations",
    )


def timestamp(value):
    require(type(value) is str, "UTC timestamp")
    require(re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z", value), "timestamp")
    return datetime.datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()


def inspect():
    same(
        ENV,
        GITHUB_REPOSITORY=REPO,
        GITHUB_REPOSITORY_ID=str(RID),
        GITHUB_RUN_ATTEMPT="1",
        GITHUB_REF="refs/heads/main",
        GITHUB_EVENT_NAME="workflow_run",
        GITHUB_WORKFLOW_REF=REPO + "/" + FLOW + "@refs/heads/main",
    )
    sha = ENV["GITHUB_SHA"]
    tree = source()["tree"]
    same(source(), commit=sha)
    same(ENV, GITHUB_WORKFLOW_SHA=sha)
    event = parse(Path(ENV["GITHUB_EVENT_PATH"]).read_bytes())
    rid, oid = int(ENV["UPSTREAM"]), int(ENV["GITHUB_RUN_ID"])
    run = api(f"actions/runs/{rid}")
    op = api(f"actions/runs/{oid}")
    wf = api("actions/workflows/publish-icons.yml")
    same(wf, path=FLOW, state="active")
    event_check(event, run, op, sha, tree, rid, oid, wf["id"])
    same(api("git/commits/" + sha)["tree"], sha=tree)
    now = time.time()
    require(
        now - 5400
        <= timestamp(run["created_at"])
        <= timestamp(run["updated_at"])
        <= timestamp(op["created_at"])
        <= now,
        "stale run",
    )
    jobs = api(f"actions/runs/{rid}/attempts/1/jobs")
    same(jobs, total_count=2)
    require(sorted(j["name"] for j in jobs["jobs"]) == ["icon-contract", "legacy-seed"], "jobs")
    for job in jobs["jobs"]:
        same(job, run_id=rid, run_attempt=1, head_sha=sha, status="completed", conclusion="success")
        last = timestamp(job["started_at"])
        require(
            timestamp(run["run_started_at"])
            <= last
            <= timestamp(job["completed_at"])
            <= timestamp(run["updated_at"]),
            "job interval",
        )
        number = 0
        for step in job["steps"]:
            same(step, status="completed", conclusion="success")
            require(
                number < step["number"]
                and last
                <= timestamp(step["started_at"])
                <= timestamp(step["completed_at"])
                <= timestamp(job["completed_at"]),
                "execution",
            )
            last, number = timestamp(step["completed_at"]), step["number"]
        require(number > 0, "empty execution")
        if job["name"] == "icon-contract":
            names = [s["name"] for s in job["steps"]]
            a, b = "Run npm test", "Verify offline stable-format rehearsal (no release)"
            contract_end = timestamp(job["completed_at"])
            require(names.count(a) == names.count(b) == 1 and names.index(a) < names.index(b), "checks")
            rehearsal_end = timestamp(job["steps"][names.index(b)]["completed_at"])
    artifacts = api(f"actions/runs/{rid}/artifacts")
    same(artifacts, total_count=2)
    (meta,) = [m for m in artifacts["artifacts"] if m["name"] == "icon-evidence-" + sha]
    same(
        meta["workflow_run"],
        id=rid,
        repository_id=RID,
        head_repository_id=RID,
        head_sha=sha,
        head_branch="main",
    )
    require(
        rehearsal_end <= timestamp(meta["created_at"]) <= contract_end,
        "artifact creation",
    )
    require(timestamp(meta["expires_at"]) > now and 0 < meta["size_in_bytes"] < 8000000, "artifact")
    aid = meta["id"]
    data = archive(api(f"actions/artifacts/{aid}/zip", binary=True), meta)
    same(
        parse(data),
        commit=sha,
        tree=tree,
        publisher=digest(Path(FLOW).read_bytes()),
        workflow=digest(Path(CI).read_bytes()),
        sha256=PIN,
        packed=593223,
        notes=digest(NOTES.read_bytes()),
        package=NAME,
        version=VERSION,
    )
    binding = dict(
        source=sha,
        tree=tree,
        ci=rid,
        run=oid,
        artifact=aid,
        archive=meta["digest"],
        proof=digest(data),
        sha256=PIN,
        package=NAME,
        version=VERSION,
    )
    return data, json.dumps(binding, sort_keys=True, separators=(",", ":"))


def retention(rule, setup):
    same(
        rule,
        id=setup["rule"],
        target="tag",
        enforcement="active",
        source=REPO,
        updated_at=setup["rulesUpdated"],
        source_type="Repository",
    )
    patterns = rule["conditions"]["ref_name"]
    same(patterns, exclude=[])
    require(
        sorted(patterns["include"]) == sorted(["refs/tags/" + TAG, "refs/tags/" + MARK]), "tag patterns"
    )
    # Reader tokens can lack the bypass list. Pin the admin-inspected revision.
    require(
        rule.get("bypass_actors", []) == []
        and {r["type"] for r in rule["rules"]} == {"deletion", "update"},
        "tag retention",
    )


def registration(package):
    same(package, name=NAME)
    require(any(m["name"] == "takazudo" for m in package["maintainers"]), "scope maintainer")
    require(
        isinstance(package["versions"], dict)
        and VERSION not in package["versions"]
        and VERSION not in package["time"]
        and VERSION not in package["dist-tags"].values(),
        "already used",
    )


def validate_setup(setup, now):
    require(
        type(setup) is dict
        and set(setup)
        == {
            "repository",
            "package",
            "version",
            "workflow",
            "tree",
            "publisher",
            "contract",
            "publish",
            "adminProtection",
            "noBypass",
            "rule",
            "rulesUpdated",
            "verified",
            "npmSettings",
        },
        "setup fields",
    )
    same(
        setup,
        repository=REPO,
        package=NAME,
        version=VERSION,
        workflow="publish-icons.yml",
        tree=source()["tree"],
        publisher=digest(Path(FLOW).read_bytes()),
        contract=digest(Path(CI).read_bytes()),
        publish=True,
        adminProtection=True,
        noBypass=True,
    )
    receipt = setup["npmSettings"]
    expected = dict(
        schema=1,
        source="npmjs.com/package-settings",
        operator="takazudo",
        account="takazudo",
        provider="github",
        package=NAME,
        repository=REPO,
        workflow="publish-icons.yml",
        environment=None,
        directPublish=True,
        distTag=False,
        status="pending-validation",
    )
    require(
        type(receipt) is dict and set(receipt) == set(expected) | {"observed", "deadline"},
        "npm receipt fields",
    )
    same(receipt, **expected)
    observed = timestamp(receipt["observed"])
    verified = timestamp(setup["verified"])
    deadline = timestamp(receipt["deadline"])
    require(
        now - 3600 < observed <= verified <= now < deadline <= observed + 48 * 3600, "setup validity"
    )
    require(timestamp(setup["rulesUpdated"]) <= verified, "future rules")
    rule = setup["rule"]
    require(type(rule) is int and rule > 0, "ruleset ID")
    return rule


def canonical(setup):
    return json.dumps(setup, sort_keys=True, separators=(",", ":"))


def ready(published=False):
    setup = parse(ENV["SETUP"])
    rule = validate_setup(setup, time.time())
    retention(api(f"rulesets/{rule}"), setup)
    if not published:
        with urllib.request.urlopen(
            "https://registry.npmjs.org/@takazudo%2fzudo-icons", timeout=20
        ) as r:
            require(r.status == 200 and not r.url.startswith("http:"), "registry")
            registration(parse(r.read()))
    branch = api("branches/main")
    same(branch, protected=True)
    checks = branch["protection"]["required_status_checks"]
    same(checks, enforcement_level="everyone")
    (check,) = [c for c in checks["checks"] if c["context"] == "icon-contract"]
    same(check, app_id=15368)
    same(branch["commit"], sha=ENV["GITHUB_SHA"])


def tag_message(binding):
    # Commit the observation without exposing the settings in public tags.
    return canonical(dict(binding=binding, setupSha256=digest(canonical(parse(ENV["SETUP"])).encode())))


def verify_tag(name, oid, message):
    message = tag_message(message)
    require(re.fullmatch("[a-f0-9]{40}", oid), "tag object")
    ref = api("git/ref/tags/" + name)
    same(ref, ref="refs/tags/" + name)
    same(ref["object"], type="tag", sha=oid)
    tag = api("git/tags/" + oid)
    same(tag, sha=oid, tag=name)
    require(tag["message"] in (message, message + "\n"), "tag message")
    same(tag["object"], type="commit", sha=ENV["GITHUB_SHA"])


def create_tag(name, message):
    obj = api(
        "git/tags", dict(tag=name, message=tag_message(message), object=ENV["GITHUB_SHA"], type="commit")
    )
    oid = obj["sha"]
    ref = "refs/tags/" + name
    created = api("git/refs", dict(ref=ref, sha=oid))
    same(created, ref=ref)
    same(created["object"], sha=oid, type="tag")
    verify_tag(name, oid, message)
    return oid


def draft_digest(binding, draft_id):
    return digest(
        json.dumps(
            [binding, draft_id, TAG, NAME + " " + VERSION, NOTES.read_text(), True, False, []]
        ).encode()
    )


def claim(binding):
    for name in [MARK, TAG]:
        require(api("git/matching-refs/tags/" + name) == [], "existing tag")
    releases = api("releases?per_page=100")
    require(len(releases) < 100 and all(x["tag_name"] != TAG for x in releases), "existing release")
    ready()
    marker = create_tag(MARK, binding)
    tag = create_tag(TAG, binding)
    draft = dict(
        tag_name=TAG,
        target_commitish=ENV["GITHUB_SHA"],
        name=NAME + " " + VERSION,
        body=NOTES.read_text(),
        draft=True,
        prerelease=False,
    )
    result = api("releases", draft)
    draft_id = result["id"]
    readback = api(f"releases/{draft_id}")
    same(readback, id=draft_id, assets=[], **draft)
    same(readback, published_at=None)
    output("revision", revision(readback))
    output("draftproof", draft_digest(binding, draft_id))
    output("marker", marker)
    output("tag", tag)
    output("draft", str(draft_id))


def rebuild():
    # Run only the fixed pack chain without GitHub or OIDC environment variables.
    from test_package import pack

    private = Path("evidence/candidate.tgz")
    private.parent.mkdir(exist_ok=True)
    private.write_bytes(pack()[0])
    with tempfile.TemporaryDirectory() as tmp:
        raw = stable(Path(tmp), private).read_bytes()
        require(len(raw) == 593223 and digest(raw) == PIN, "submit pack")
        with open("evidence/submit.tgz", "xb") as f:
            f.write(raw)


def submit(binding):
    verify_tag(MARK, ENV["MARKER"], binding)
    verify_tag(TAG, ENV["TAG_OBJECT"], binding)
    draft_id = int(ENV["DRAFT"])
    # Draft visibility requires push access. Consume the verified readback
    # directly from the successful same-run job without granting writes here.
    same(ENV, DRAFT_PROOF=draft_digest(binding, draft_id))
    ready()
    path = Path("evidence/submit.tgz")
    require(digest(path.read_bytes()) == PIN, "submission digest")
    env = {
        k: v
        for k, v in ENV.items()
        if k.startswith(("GITHUB_", "ACTIONS_ID_TOKEN_"))
        or k in ("PATH", "HOME", "CI", "RUNNER_ENVIRONMENT", "RUNNER_OS")
    }
    env.update(
        NPM_CONFIG_USERCONFIG="/dev/null",
        NPM_CONFIG_GLOBALCONFIG="/dev/null.disabled",
        NPM_CONFIG_FETCH_RETRIES="0",
    )
    require(subprocess.check_output(["npm", "--version"], env=env).strip() == b"11.9.0", "npm version")
    subprocess.run(
        [
            "npm",
            "publish",
            str(path.resolve()),
            "--ignore-scripts",
            "--access",
            "public",
            "--tag",
            "latest",
            "--provenance",
            "--registry=https://registry.npmjs.org/",
        ],
        env=env,
        check=True,
    )


def revision(row):
    same(row["author"], login="github-actions[bot]", id=41898282)
    require(timestamp(row["updated_at"]) >= timestamp(row["created_at"]) and row["node_id"], "revision")
    return digest(json.dumps([row["node_id"], row["created_at"], row["updated_at"]]).encode())


def check_release(row, published):
    same(
        row,
        id=int(ENV["DRAFT"]),
        tag_name=TAG,
        target_commitish=ENV["GITHUB_SHA"],
        name=NAME + " " + VERSION,
        body=NOTES.read_text(),
        draft=not published,
        prerelease=False,
        assets=[],
    )
    if published:
        require(row["published_at"] is not None, "release not published")
        revision(row)
    else:
        same(row, published_at=None)
        same(ENV, REVISION=revision(row))


def finish(binding, mode):
    from registry_proof import registry, installed

    same(ENV, DRAFT_PROOF=draft_digest(binding, int(ENV["DRAFT"])))
    raw, result = registry(binding, verify=mode == "verify")
    if mode == "verify":
        ENV.pop("GH_TOKEN", None)
        installed(raw)
        output("verified", result)
        return
    same(ENV, VERIFIED=result)
    ready(published=True)
    verify_tag(MARK, ENV["MARKER"], binding)
    verify_tag(TAG, ENV["TAG_OBJECT"], binding)
    path = "releases/" + str(int(ENV["DRAFT"]))
    row = api(path)
    check_release(row, False)
    require(api(path + "/assets") == [], "unexpected release assets")
    same(api(path), **row)
    # Single PATCH by verified immutable ID. Never retry a lost response.
    response = api(path, dict(draft=False), finalize=True)
    for readback in [response, api(path), api("releases/tags/" + TAG)]:
        same(readback, node_id=row["node_id"])
        check_release(readback, True)


def main(mode):
    if mode == "receipt":
        setup = parse(sys.stdin.read())
        validate_setup(setup, time.time())
        print(canonical(setup))
        return
    if mode == "proof":
        with open("evidence/stable.json", "xb") as f:
            f.write(proof())
        return
    if mode == "compare":
        require(Path("evidence/stable.json").read_bytes() == proof(), "stable proof")
        require(digest(Path("evidence/submit.tgz").read_bytes()) == PIN, "submit rehearsal")
        print("Read-only release parity:", PIN)
        return
    if mode == "consumer":
        from registry_proof import installed

        installed(Path("evidence/submit.tgz").read_bytes())
        return
    if mode == "rebuild":
        rebuild()
        return
    data, binding = inspect()
    key = digest(binding.encode())
    if mode == "prepare":
        require(data == proof(), "independent reports")
        output("binding", key)
        if ENV.get("SETUP"):
            ready()
            output("ready", "1")
        else:
            print("HOLD: setup absent")
        return
    same(ENV, BINDING=key)
    if mode == "claim":
        claim(binding)
    elif mode in ("verify", "finalize"):
        finish(binding, mode)
    elif mode == "submit":
        submit(binding)
    else:
        raise ValueError("operation")


if __name__ == "__main__":
    main(sys.argv[1])
