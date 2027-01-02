"""Version-aware release protocol. Only claim and submit perform remote writes.

The release is whichever reviewed manifest in contract/releases/ pins this
tree's private candidate (release_spec.target).
"""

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

import release_spec as spec
from release import digest, parse, require
from rehearse_release import NAME, stable, source

REPO = "Takazudo/zudo-icons"
RID = 1499360954
FLOW = ".github/workflows/publish-icons.yml"
CI = ".github/workflows/contract.yml"
REPORTS = {"imports.json", "browser.json", "dry-run.json", "pack.json"}
ENV = os.environ
REGISTRY = "https://registry.npmjs.org/@takazudo%2fzudo-icons"
# One standing tag ruleset retains every release tag and attempt marker.
PATTERNS = ["refs/tags/v*", "refs/tags/zudo-icons-attempt/**/*"]
TAG_POLICY = Path("contract/release-tag-policy.json")


def same(actual, **expected):
    for key, value in expected.items():
        require(type(actual[key]) is type(value) and actual[key] == value, key)


def output(name, value):
    require(re.fullmatch("[a-f0-9]+", value), "unsafe output")
    with open(ENV["GITHUB_OUTPUT"], "a") as f:
        print(name + "=" + value, file=f)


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


CI_ID = 456734661
PUBLISHER_ID = 457782564


def push_context():
    same(
        ENV,
        GITHUB_REPOSITORY=REPO,
        GITHUB_REPOSITORY_ID=str(RID),
        GITHUB_RUN_ATTEMPT="1",
        GITHUB_REF="refs/heads/main",
        GITHUB_EVENT_NAME="push",
        GITHUB_WORKFLOW_REF=REPO + "/" + FLOW + "@refs/heads/main",
    )
    sha = ENV["GITHUB_SHA"]
    require(re.fullmatch("[0-9a-f]{40}", sha), "push SHA")
    same(ENV, GITHUB_WORKFLOW_SHA=sha)
    event = parse(Path(ENV["GITHUB_EVENT_PATH"]).read_bytes())
    same(event, ref="refs/heads/main", after=sha, created=False, deleted=False, forced=False)
    same(event["repository"], id=RID, full_name=REPO)
    same(event["head_commit"], id=sha)
    state = source()
    same(state, commit=sha)
    return event, sha, state["tree"]


def run_identity(row, sha, tree):
    for field in ["head_repository", "repository"]:
        same(row[field], id=RID, full_name=REPO)
    same(row, head_sha=sha, head_branch="main", run_attempt=1, event="push")
    same(row["head_commit"], id=sha, tree_id=tree)


def event_check(run, op, sha, tree, rid, oid):
    for row in [run, op]:
        run_identity(row, sha, tree)
    same(run, id=rid, workflow_id=CI_ID, path=CI, status="completed", conclusion="success")
    same(op, id=oid, workflow_id=PUBLISHER_ID, path=FLOW, status="in_progress", conclusion=None)
    require(oid != rid and all(type(i) is int and i > 0 for i in (oid, rid)), "distinct operations")


def find_ci(sha, tree):
    same(api("branches/main")["commit"], sha=sha)
    result = api(f"actions/workflows/{CI_ID}/runs?branch=main&event=push&head_sha={sha}")
    rows = result["workflow_runs"]
    require(isinstance(rows, list) and len(rows) <= 1, "ambiguous CI")
    same(result, total_count=len(rows))
    if not rows:
        return None
    row = rows[0]
    run_identity(row, sha, tree)
    same(row, workflow_id=CI_ID, path=CI)
    require(type(row["id"]) is int and row["id"] > 0, "CI id")
    return row


def wait_for_ci(release):
    from icons_registry import publication_event

    event, sha, tree = push_context()
    commit = api(f"commits/{sha}")
    if not release_intent(commit, sha, release):
        print("HOLD: no matching release merge")
        return
    same(commit["parents"][0], sha=event["before"])
    require(release.prepared and publication_event(release.version) == "push", "legacy release")
    # Only this read-only job waits. A run cannot disappear or change once observed.
    deadline = time.monotonic() + 35 * 60
    pinned = None
    for attempt in range(70):
        if attempt:
            time.sleep(min(30, max(0, deadline - time.monotonic())))
        require(time.monotonic() < deadline, "CI timeout")
        try:
            row = find_ci(sha, tree)
        except (subprocess.CalledProcessError, subprocess.TimeoutExpired):
            # A failed read observes nothing. It uses up one lookup and never admits a run.
            print("CI lookup failed; retrying within the same limits")
            continue
        require(time.monotonic() < deadline, "CI timeout")
        if row is None:
            require(pinned is None, "CI disappeared")
            continue
        if pinned is None:
            pinned = row["id"]
        same(row, id=pinned)
        if row["status"] == "completed":
            same(row, conclusion="success")
            admitted = int(time.time())
            require(admitted - 5400 <= timestamp(row["created_at"]) <= timestamp(row["updated_at"])
                    <= admitted, "stale CI")
            output("upstream", str(pinned))
            output("admitted", str(admitted))
            return
        require(row["status"] in ("queued", "in_progress", "waiting", "pending", "requested"), "CI state")
        same(row, conclusion=None)
    raise ValueError("CI timeout")


def timestamp(value):
    require(type(value) is str, "UTC timestamp")
    require(re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z", value), "timestamp")
    return datetime.datetime.fromisoformat(value.replace("Z", "+00:00")).timestamp()


def canonical(setup):
    return json.dumps(setup, sort_keys=True, separators=(",", ":"))


def revision(row):
    same(row["author"], login="github-actions[bot]", id=41898282)
    require(timestamp(row["updated_at"]) >= timestamp(row["created_at"]) and row["node_id"], "revision")
    return digest(json.dumps([row["node_id"], row["created_at"], row["updated_at"]]).encode())


def receipt_path():
    (path,) = Path("evidence/rehearsal").glob("attempt-*/receipt.json")
    return path


def proof(release):
    path = receipt_path()
    state = parse(path.read_bytes())
    same(
        state,
        **source(),
        attempt=path.parent.name,
        package=NAME,
        version=release.version,
        prepared=release.prepared,
        purpose="offline-rehearsal-only",
        notes=digest(release.notes.read_bytes()),
    )
    if release.prepared:
        same(
            state,
            sha256=release.sha256,
            integrity=release.integrity,
            packed=release.packed,
            installed=release.installed,
        )
    require(state["reports"] == {n: digest((path.parent / n).read_bytes()) for n in REPORTS}, "reports")
    del state["attempt"]
    state["workflow"] = digest(Path(CI).read_bytes())
    state["publisher"] = digest(Path(FLOW).read_bytes())
    state["manifest"] = release.digest
    return json.dumps(state, sort_keys=True).encode()


def inspect(release):
    """Bind this operation to the exact successful main push CI run and artifact."""
    from icons_registry import publication_event

    require(release.prepared and publication_event(release.version) == "push", "legacy release")
    event, sha, tree = push_context()
    rid, oid = int(ENV["UPSTREAM"]), int(ENV["GITHUB_RUN_ID"])
    admitted = int(ENV["ADMITTED"])
    selected = find_ci(sha, tree)
    require(selected is not None, "missing CI")
    same(selected, id=rid, status="completed", conclusion="success")
    run = api(f"actions/runs/{rid}")
    op = api(f"actions/runs/{oid}")
    same(api("actions/workflows/publish-icons.yml"), id=PUBLISHER_ID, path=FLOW, state="active")
    event_check(run, op, sha, tree, rid, oid)
    commit = api("git/commits/" + sha)
    same(commit["tree"], sha=tree)
    require(len(commit["parents"]) == 2, "merge required")
    same(commit["parents"][0], sha=event["before"])
    now = time.time()
    # Both runs start from the same push. CI must finish before evidence admission.
    require(
        now - 5400 <= timestamp(run["created_at"]) <= timestamp(run["updated_at"]) <= admitted <= now
        and now - 5400 <= timestamp(op["created_at"]) <= admitted
        and abs(timestamp(run["created_at"]) - timestamp(op["created_at"])) <= 120,
        "stale run",
    )
    jobs = api(f"actions/runs/{rid}/attempts/1/jobs")
    same(jobs, total_count=1)
    require([j["name"] for j in jobs["jobs"]] == ["icon-contract"], "jobs")
    (job,) = jobs["jobs"]
    same(job, run_id=rid, run_attempt=1, head_sha=sha, status="completed", conclusion="success")
    last = timestamp(job["started_at"])
    contract_end = timestamp(job["completed_at"])
    require(
        timestamp(run["run_started_at"]) <= last <= contract_end <= timestamp(run["updated_at"]),
        "job interval",
    )
    number = 0
    for step in job["steps"]:
        same(step, status="completed", conclusion="success")
        require(
            type(step["number"]) is int and number < step["number"]
            and last <= timestamp(step["started_at"]) <= timestamp(step["completed_at"]) <= contract_end,
            "execution",
        )
        last, number = timestamp(step["completed_at"]), step["number"]
    names = [s["name"] for s in job["steps"]]
    upload = re.search(r"^      - uses: (actions/upload-artifact@[0-9a-f]{40}) ",
                       Path(CI).read_text(), re.MULTILINE)
    require(upload, "pinned artifact action")
    checks = [
        "Run node scripts/agent-workflows/check.mjs",
        "Run node --test scripts/agent-workflows/contract.test.mjs",
        "Run npm test",
        "Verify offline stable-format rehearsal (no release)",
        "Run " + upload[1],
    ]
    require([name for name in names if name in checks] == checks, "checks")
    transfer = job["steps"][names.index(checks[-1])]
    artifacts = api(f"actions/runs/{rid}/artifacts")
    same(artifacts, total_count=1)
    require([m["name"] for m in artifacts["artifacts"]] == ["icon-evidence-" + sha], "artifacts")
    (meta,) = artifacts["artifacts"]
    same(
        meta["workflow_run"],
        id=rid,
        repository_id=RID,
        head_repository_id=RID,
        head_sha=sha,
        head_branch="main",
    )
    require(timestamp(transfer["started_at"]) <= timestamp(meta["created_at"])
            <= timestamp(transfer["completed_at"]), "artifact creation")
    require(timestamp(meta["expires_at"]) > now and 0 < meta["size_in_bytes"] < 8000000, "artifact")
    aid = meta["id"]
    data = archive(api(f"actions/artifacts/{aid}/zip", binary=True), meta)
    same(
        parse(data),
        commit=sha,
        tree=tree,
        publisher=digest(Path(FLOW).read_bytes()),
        workflow=digest(Path(CI).read_bytes()),
        manifest=release.digest,
        sha256=release.sha256,
        packed=release.packed,
        notes=digest(release.notes.read_bytes()),
        package=NAME,
        version=release.version,
        prepared=True,
    )
    binding = dict(
        source=sha,
        tree=tree,
        ci=rid,
        admitted=admitted,
        run=oid,
        artifact=aid,
        archive=meta["digest"],
        proof=digest(data),
        manifest=release.digest,
        sha256=release.sha256,
        package=NAME,
        version=release.version,
    )
    return data, canonical(binding)


def retention(rule, policy):
    same(
        rule,
        id=policy["id"],
        target="tag",
        enforcement="active",
        source=REPO,
        updated_at=policy["updated_at"],
        source_type="Repository",
    )
    patterns = rule["conditions"]["ref_name"]
    same(patterns, exclude=[])
    require(sorted(patterns["include"]) == sorted(PATTERNS), "tag patterns")
    # Reader tokens can lack the bypass list. Pin the admin-inspected revision.
    require(
        rule.get("bypass_actors", []) == []
        and {r["type"] for r in rule["rules"]} == {"deletion", "update"},
        "tag retention",
    )


def versions(package):
    return set(package.get("versions", {})) | (set(package.get("time", {})) - {"created", "modified"})


def published(package, release):
    """True only when the registry holds exactly the reviewed bytes for this version."""
    if release.version not in versions(package):
        return False
    row = package.get("versions", {}).get(release.version)
    require(row and row["dist"]["integrity"] == release.integrity, "conflicting registry version")
    return True


def registration(package, release, consumed=lambda version: False):
    same(package, name=NAME)
    require(any(m["name"] == "takazudo" for m in package["maintainers"]), "scope maintainer")
    seen = versions(package)
    require(
        isinstance(package["versions"], dict)
        and release.version not in seen
        and release.version not in package["dist-tags"].values(),
        "already used",
    )
    require(all(spec.loose(v) < spec.core(release.version) for v in seen), "version order")
    published_ = predecessor(package, release, consumed)
    require(package["dist-tags"].get("latest") == published_, "latest predecessor")
    # The packed version differs per release, so compare the private catalog:
    # a catalog already published under an ancestor is never a new release.
    if published_ is not None:
        chain = {r.version: r for r in spec.manifests()}
        require(chain[published_].candidate != release.candidate, "catalog already published as " + published_)


def predecessor(package, release, consumed):
    """Newest published ancestor. Skipped ancestors must be absent and claimed."""
    chain = {r.version: r for r in spec.manifests()}
    version = release.previous
    while version is not None:
        if version in package["versions"]:
            return version
        require(version not in versions(package) and consumed(version), "unclaimed predecessor " + version)
        version = chain[version].previous
    return None


def exact_ref(name):
    """Exact tag lookup; matching-refs is a prefix match."""
    ref = "refs/tags/" + name
    return [row for row in api("git/matching-refs/tags/" + name) if row["ref"] == ref]


def all_releases():
    rows, page = [], 1
    while True:
        batch = api(f"releases?per_page=100&page={page}")
        require(isinstance(batch, list) and page <= 100, "release listing")
        rows += batch
        if len(batch) < 100:
            return rows
        page += 1


def marker_exists(version):
    return bool(exact_ref("zudo-icons-attempt/" + version + "/publish"))


def release_intent(commit, sha, release):
    """Only the reviewed release PR merge adding this manifest can publish."""
    same(commit, sha=sha)
    if len(commit.get("parents", [])) != 2:
        return False
    files = commit.get("files", [])
    return len(files) == 2 and {f["filename"]: f["status"] for f in files} == {
        f"contract/releases/{release.version}.json": "added",
        f"notes/{release.version}.md": "added",
    }


def verify_merge_owner(commit, sha):
    # On a non-default branch the commit can be associated with many PRs.
    seen = set()
    matches = []
    for page in range(1, 11):
        rows = api(f"commits/{sha}/pulls?per_page=100&page={page}")
        require(isinstance(rows, list) and len(rows) <= 100, "PR page")
        for row in rows:
            require(isinstance(row, dict), "PR record")
            number = row.get("number")
            require(type(number) is int and number > 0 and number not in seen, "PR number")
            seen.add(number)
            base = row.get("base")
            require(isinstance(base, dict) and type(base.get("ref")) is str and base["ref"], "PR base")
            require("merged_at" in row and "merge_commit_sha" in row, "PR merge fields")
            # Validate even rows that would otherwise be excluded before selection.
            if "merged" in row:
                same(row, merged=row["merged_at"] is not None)
            if row["merged_at"] is not None:
                timestamp(row["merged_at"])
                require(isinstance(row["merge_commit_sha"], str)
                        and re.fullmatch("[0-9a-f]{40}", row["merge_commit_sha"]), "merged SHA")
                if base["ref"] == "main" and row["merge_commit_sha"] == sha:
                    matches.append(row)
        if len(rows) < 100:
            break
    else:
        raise ValueError("incomplete PR listing")

    require(len(matches) == 1, "exact merged release PR")
    listed = matches[0]
    detail = api(f"pulls/{listed['number']}")
    same(detail, number=listed["number"], merged=True, merge_commit_sha=sha, merged_at=listed["merged_at"])
    ref = listed["head"]["ref"]
    require(type(ref) is str and ref, "PR head ref")
    same(detail["head"], ref=ref)
    for pr in (listed, detail):
        same(pr["base"], ref="main")
        same(pr["base"]["repo"], full_name=REPO, id=RID)
        same(pr["head"], sha=commit["parents"][1]["sha"])
        same(pr["head"]["repo"], full_name=REPO, id=RID)
        if pr is detail or "merged_by" in pr:
            same(pr["merged_by"], login="Takazudo", id=128233)


def tag_policy():
    policy = parse(TAG_POLICY.read_bytes())
    require(set(policy) == {"id", "updated_at"}, "tag policy fields")
    require(type(policy["id"]) is int and policy["id"] > 0, "ruleset ID")
    timestamp(policy["updated_at"])
    return policy


def package_document():
    with urllib.request.urlopen(REGISTRY, timeout=20) as r:
        require(r.status == 200 and not r.url.startswith("http:"), "registry")
        return parse(r.read())


def ready(release, after=False):
    policy = tag_policy()
    retention(api(f"rulesets/{policy['id']}"), policy)
    if not after:
        registration(package_document(), release, marker_exists)
    branch = api("branches/main")
    same(branch, protected=True)
    checks = branch["protection"]["required_status_checks"]
    same(checks, enforcement_level="everyone")
    (check,) = [x for x in checks["checks"] if x["context"] == "icon-contract"]
    same(check, app_id=15368)
    same(branch["commit"], sha=ENV["GITHUB_SHA"])


def tag_message(binding):
    return canonical(dict(binding=binding, tagPolicySha256=digest(TAG_POLICY.read_bytes())))


def verify_tag(name, oid, binding):
    message = tag_message(binding)
    require(re.fullmatch("[a-f0-9]{40}", oid), "tag object")
    ref = api("git/ref/tags/" + name)
    same(ref, ref="refs/tags/" + name)
    same(ref["object"], type="tag", sha=oid)
    tag = api("git/tags/" + oid)
    same(tag, sha=oid, tag=name)
    require(tag["message"] in (message, message + "\n"), "tag message")
    same(tag["object"], type="commit", sha=ENV["GITHUB_SHA"])


def create_tag(name, binding):
    obj = api(
        "git/tags", dict(tag=name, message=tag_message(binding), object=ENV["GITHUB_SHA"], type="commit")
    )
    oid = obj["sha"]
    ref = "refs/tags/" + name
    created = api("git/refs", dict(ref=ref, sha=oid))
    same(created, ref=ref)
    same(created["object"], sha=oid, type="tag")
    verify_tag(name, oid, binding)
    return oid


def draft_digest(binding, draft_id, release):
    return digest(
        json.dumps(
            [binding, draft_id, release.tag, release.title, release.notes.read_text(), True, False, []]
        ).encode()
    )


def claim(binding, release):
    # Existing marker, tag or release for this version refuses before any write.
    for name in [release.mark, release.tag]:
        require(exact_ref(name) == [], "existing tag")
    require(all(x["tag_name"] != release.tag for x in all_releases()), "existing release")
    ready(release)
    marker = create_tag(release.mark, binding)
    tag = create_tag(release.tag, binding)
    draft = dict(
        tag_name=release.tag,
        target_commitish=ENV["GITHUB_SHA"],
        name=release.title,
        body=release.notes.read_text(),
        draft=True,
        prerelease=False,
    )
    result = api("releases", draft)
    draft_id = result["id"]
    readback = api(f"releases/{draft_id}")
    same(readback, id=draft_id, assets=[], **draft)
    same(readback, published_at=None)
    output("revision", revision(readback))
    output("draftproof", draft_digest(binding, draft_id, release))
    output("marker", marker)
    output("tag", tag)
    output("draft", str(draft_id))


def rebuild(release):
    # Run only the fixed pack chain without GitHub or OIDC environment variables.
    from test_package import pack

    private = Path("evidence/candidate.tgz")
    private.parent.mkdir(exist_ok=True)
    private.write_bytes(pack()[0])
    with tempfile.TemporaryDirectory() as tmp:
        raw = stable(Path(tmp), private, release).read_bytes()
        if release.prepared:
            require(len(raw) == release.packed and digest(raw) == release.sha256, "submit pack")
        with open("evidence/submit.tgz", "xb") as f:
            f.write(raw)


def submit(binding, release):
    verify_tag(release.mark, ENV["MARKER"], binding)
    verify_tag(release.tag, ENV["TAG_OBJECT"], binding)
    draft_id = int(ENV["DRAFT"])
    # Draft visibility requires push access. Consume the verified readback
    # directly from the successful same-run job without granting writes here.
    same(ENV, DRAFT_PROOF=draft_digest(binding, draft_id, release))
    ready(release)
    path = Path("evidence/submit.tgz")
    require(digest(path.read_bytes()) == release.sha256, "submission digest")
    require(ENV.get("ACTIONS_ID_TOKEN_REQUEST_URL") and ENV.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN"),
            "OIDC required")
    require(not Path(".npmrc").exists() and not Path(".npmrc").is_symlink(), "unexpected npm config")
    env = {
        k: v
        for k, v in ENV.items()
        if (k.startswith("GITHUB_") and k != "GITHUB_TOKEN")
        or k in ("ACTIONS_ID_TOKEN_REQUEST_TOKEN", "ACTIONS_ID_TOKEN_REQUEST_URL")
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


def check_release(row, published_, release):
    same(
        row,
        id=int(ENV["DRAFT"]),
        tag_name=release.tag,
        target_commitish=ENV["GITHUB_SHA"],
        name=release.title,
        body=release.notes.read_text(),
        draft=not published_,
        prerelease=False,
        assets=[],
    )
    if published_:
        require(row["published_at"] is not None, "release not published")
        revision(row)
    else:
        same(row, published_at=None)
        same(ENV, REVISION=revision(row))


def finish(binding, mode, release):
    import icons_registry as registry

    same(ENV, DRAFT_PROOF=draft_digest(binding, int(ENV["DRAFT"]), release))
    if mode == "verify":
        raw, result = registry.wait_for_registry(binding, release)
        ENV.pop("GH_TOKEN", None)
        registry.installed(raw, release)
        output("verified", result)
        return
    _, result = registry.registry(binding, release)
    same(ENV, VERIFIED=result)
    ready(release, after=True)
    verify_tag(release.mark, ENV["MARKER"], binding)
    verify_tag(release.tag, ENV["TAG_OBJECT"], binding)
    path = "releases/" + str(int(ENV["DRAFT"]))
    row = api(path)
    check_release(row, False, release)
    require(api(path + "/assets") == [], "unexpected release assets")
    same(api(path), **row)
    # Single PATCH by verified immutable ID. Never retry a lost response.
    response = api(path, dict(draft=False), finalize=True)
    for readback in [response, api(path), api("releases/tags/" + release.tag)]:
        same(readback, node_id=row["node_id"])
        check_release(readback, True, release)


def held(release):
    """True when this tree has nothing to release. Registry errors and conflicts raise."""
    if not release.prepared:
        print("HOLD: no reviewed manifest pins this catalog; see RELEASE.md")
        return True
    if published(package_document(), release):
        print("HOLD: " + release.title + " is already published with the reviewed bytes")
        return True
    return False


def prepare(release):
    if held(release):
        return
    sha = ENV["GITHUB_SHA"]
    commit = api(f"commits/{sha}")
    if not release_intent(commit, sha, release):
        print("HOLD: this main commit did not merge the matching release manifest and notes")
        return
    verify_merge_owner(commit, sha)
    data, binding = inspect(release)
    require(data == proof(release), "independent reports")
    output("binding", digest(binding.encode()))
    ready(release)
    output("ready", "1")


def main(mode):
    release = spec.target()
    if mode == "status":
        print(json.dumps(dict(version=release.version, prepared=release.prepared,
                              tag=release.tag, marker=release.mark), sort_keys=True))
        return
    if mode == "proof":
        with open("evidence/stable.json", "xb") as f:
            f.write(proof(release))
        return
    if mode == "compare":
        stable_proof = Path("evidence/stable.json").read_bytes()
        require(stable_proof == proof(release), "stable proof")
        require(digest(Path("evidence/submit.tgz").read_bytes()) == parse(stable_proof)["sha256"], "submit rehearsal")
        print("Read-only release parity:", release.version, parse(stable_proof)["sha256"])
        return
    if mode == "consumer":
        from icons_registry import installed

        installed(Path("evidence/submit.tgz").read_bytes(), release)
        return
    if mode == "rebuild":
        rebuild(release)
        return
    if mode == "gate":
        if not held(release):
            output("candidate", "1")
        return
    if mode == "wait":
        wait_for_ci(release)
        return
    if mode == "prepare":
        prepare(release)
        return
    require(release.prepared, "unprepared release")
    data, binding = inspect(release)
    same(ENV, BINDING=digest(binding.encode()))
    if mode == "claim":
        claim(binding, release)
    elif mode in ("verify", "finalize"):
        finish(binding, mode, release)
    elif mode == "submit":
        submit(binding, release)
    else:
        raise ValueError("operation")


if __name__ == "__main__":
    main(sys.argv[1])
