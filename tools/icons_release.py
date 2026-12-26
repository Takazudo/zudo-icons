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
            number < step["number"]
            and last <= timestamp(step["started_at"]) <= timestamp(step["completed_at"]) <= contract_end,
            "execution",
        )
        last, number = timestamp(step["completed_at"]), step["number"]
    names = [s["name"] for s in job["steps"]]
    a, b = "Run npm test", "Verify offline stable-format rehearsal (no release)"
    require(names.count(a) == names.count(b) == 1 and names.index(a) < names.index(b), "checks")
    rehearsal_end = timestamp(job["steps"][names.index(b)]["completed_at"])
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
    require(rehearsal_end <= timestamp(meta["created_at"]) <= contract_end, "artifact creation")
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
        run=oid,
        artifact=aid,
        archive=meta["digest"],
        proof=digest(data),
        manifest=release.digest,
        sha256=release.sha256,
        package=NAME,
        version=release.version,
    )
    if release.version == "0.3.0":
        same(wf, id=457782564)
        same(parse(data), publisher="68adae6949d03ace486626bd9ca6264a8d11afa86e96571a3675421adfd946f9")
        require(recovery_intent(api("commits/" + sha), sha), "recovery merge")
        binding["recovery"] = recovery_evidence(release, data)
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
    pulls = api(f"commits/{sha}/pulls")
    matches = [pr for pr in pulls if pr["base"]["ref"] == "main"
               and pr.get("merge_commit_sha") == sha and pr.get("merged_at")]
    require(len(matches) == 1, "exact merged release PR")
    pr = api(f"pulls/{matches[0]['number']}")
    same(pr, merged=True, merge_commit_sha=sha)
    same(pr["base"], ref="main")
    same(pr["base"]["repo"], full_name=REPO, id=RID)
    same(pr["head"], sha=commit["parents"][1]["sha"])
    same(pr["merged_by"], login="Takazudo", id=128233)
    return pr


# Temporary exception for #287 only. Remove after recovery, keeping the history fix.
ORIGINAL = "ae1430a07d046af3df392e94ad1928175764d363"
ORIGINAL_TREE = "e93c1b0ee6a88630ac77c4173b8c0ae71d860bcd"
ORIGINAL_CI = 52001182014
FAILED = 52002882774
FAILED_JOB = 160787106652
ORIGINAL_ARTIFACT = 17933022135
ORIGINAL_ZIP = "sha256:51e87528937abcc5612eb382e8b2793cb9539c0d5b8a600420ae73f2fea95e8e"


def recovery_intent(commit, sha):
    """Only the immediate two-parent successor of #285 can be considered."""
    same(commit, sha=sha)
    parents = commit["parents"]
    paths = {FLOW, "RELEASE.md", "tools/icons_release.py", "tools/test_icons_release.py"}
    return (len(parents) == 2 and parents[0]["sha"] == ORIGINAL
            and len(commit["files"]) == len(paths)
            and {f["filename"]: f["status"] for f in commit["files"]} == dict.fromkeys(paths, "modified"))


def recovery_owners(commit, sha, release):
    # Only prepare has pull-requests: read. Its output binds both merges to this run.
    recovery = verify_merge_owner(commit, sha)
    same(recovery, number=287)
    same(recovery["head"], ref="fix/icons-030-preclaim-recovery")
    same(recovery["head"]["repo"], full_name=REPO, id=RID)
    head = api("git/commits/" + recovery["head"]["sha"])
    same(head["tree"], sha=commit["commit"]["tree"]["sha"])
    original = api("commits/" + ORIGINAL)
    same(original["commit"]["tree"], sha=ORIGINAL_TREE)
    require(release_intent(original, ORIGINAL, release), "original release merge")
    same(verify_merge_owner(original, ORIGINAL), number=285)


def recovery_evidence(release, data):
    """Recheck the original first attempts in every job that consumes the binding."""
    require(release.prepared and release.version == "0.3.0", "recovery version")
    require(release.digest == "b52b2e6ad3b3a6e851b5a453d73809762adc91c562a138fb2be849acb8f8ce81",
            "recovery manifest")
    require(release.candidate == "9f81c890d7ac3e32ddf60d04a18b2a0802fc8c753422ed0df6b512469280a7d5",
            "recovery candidate")
    require(release.sha256 == "415f9c2d78e247107249aac974e8fceb623379f60e79bdef89d1b6c283b48af7",
            "recovery archive")
    ci = api(f"actions/runs/{ORIGINAL_CI}")
    failed = api(f"actions/runs/{FAILED}")
    for run in (ci, failed):
        for field in ("repository", "head_repository"):
            same(run[field], id=RID, full_name=REPO)
        same(run, head_branch="main", head_sha=ORIGINAL, run_attempt=1, status="completed")
        same(run["head_commit"], id=ORIGINAL, tree_id=ORIGINAL_TREE)
    same(ci, id=ORIGINAL_CI, workflow_id=456734661, path=CI, event="push", conclusion="success")
    same(failed, id=FAILED, workflow_id=457782564, path=FLOW, event="workflow_run", conclusion="failure")
    require(timestamp(ci["updated_at"]) <= timestamp(failed["created_at"]), "recovery order")

    jobs = api(f"actions/runs/{FAILED}/attempts/1/jobs")
    expected = dict(gate="success", prepare="failure", claim="skipped", submit="skipped",
                    verify="skipped", finalize="skipped")
    same(jobs, total_count=len(expected))
    require(len(jobs["jobs"]) == len(expected) and
            {j["name"]: j["conclusion"] for j in jobs["jobs"]} == expected, "pre-claim failure")
    for job in jobs["jobs"]:
        same(job, run_id=FAILED, run_attempt=1, head_sha=ORIGINAL, status="completed")
        if job["name"] == "prepare":
            same(job, id=FAILED_JOB)
            failures = [s["name"] for s in job["steps"] if s["conclusion"] == "failure"]
            require(failures == ["Run npm test"], "prepare failure")
        elif job["conclusion"] == "skipped":
            same(job, steps=[])

    artifacts = api(f"actions/runs/{ORIGINAL_CI}/artifacts")
    same(artifacts, total_count=1)
    (meta,) = artifacts["artifacts"]
    same(meta, id=ORIGINAL_ARTIFACT, name="icon-evidence-" + ORIGINAL, digest=ORIGINAL_ZIP,
         expired=False, size_in_bytes=920454)
    same(meta["workflow_run"], id=ORIGINAL_CI, head_sha=ORIGINAL, head_branch="main",
         repository_id=RID, head_repository_id=RID)
    original = archive(api(f"actions/artifacts/{ORIGINAL_ARTIFACT}/zip", binary=True), meta)
    # Only source identity and the publisher checkout configuration may differ.
    expected_proof = dict(parse(data), commit=ORIGINAL, tree=ORIGINAL_TREE,
                          publisher="9c99788c022640f9eed2a85939417a8c0d7c661b853302b713cad97496b7fd95")
    require(original == json.dumps(expected_proof, sort_keys=True).encode(), "original reports")
    return dict(source=ORIGINAL, tree=ORIGINAL_TREE, ci=ORIGINAL_CI, artifact=ORIGINAL_ARTIFACT,
                archive=ORIGINAL_ZIP, proof=digest(original), failed=FAILED, prepare=FAILED_JOB,
                candidate=release.candidate, releasePr=285, recoveryPr=287)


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
    if release.version == "0.3.0":
        if not recovery_intent(commit, sha):
            print("HOLD: not the one-shot recovery merge")
            return
        recovery_owners(commit, sha, release)
    elif release_intent(commit, sha, release):
        verify_merge_owner(commit, sha)
    else:
        print("HOLD: this main commit did not merge the matching release manifest and notes")
        return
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
