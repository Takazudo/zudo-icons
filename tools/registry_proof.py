"""Verify public bytes and npm's GitHub Actions SLSA v1 bundle."""

import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import urllib.request

from release import inventory, parse, digest, require

ROOT = "https://registry.npmjs.org/"
PACKAGE = "@takazudo%2fzudo-icons"
TARBALL = ROOT + "@takazudo/zudo-icons/-/zudo-icons-0.1.0.tgz"
ATTEST = ROOT + "-/npm/v1/attestations/" + PACKAGE + "@0.1.0"
SLSA = "https://slsa.dev/provenance/v1"


def fetch(url):
    with urllib.request.urlopen(url, timeout=25) as res:
        require(res.url == url and res.status == 200, "registry response")
        data = res.read(8000000)
        require(0 < len(data) < 8000000, "registry size")
        return data


def metadata(package, raw):
    from release_ci import same, NAME, VERSION, PIN

    require(len(raw) == 593223 and digest(raw) == PIN, "public package bytes")
    same(package, name=NAME)
    same(package["dist-tags"], latest=VERSION)
    version = package["versions"][VERSION]
    same(version, name=NAME, version=VERSION)
    require(not version.get("stub"), "stub")
    sha = hashlib.sha512(raw).digest()
    same(
        version["dist"],
        tarball=TARBALL,
        integrity="sha512-" + base64.b64encode(sha).decode(),
        shasum=hashlib.sha1(raw).hexdigest(),
    )
    info = version["dist"]["attestations"]
    same(info, url=ATTEST)
    same(info["provenance"], predicateType=SLSA)
    return sha.hex()


def claims(sha, run, archive):
    from release_ci import FLOW, REPO, RID

    repo = "https://github.com/" + REPO
    ref = "refs/heads/main"
    workflow = repo + "/" + FLOW + "@" + ref
    invocation = f"{repo}/actions/runs/{run}/attempts/1"
    github = dict(event_name="workflow_run", repository_id=str(RID), repository_owner_id="128233")
    build = dict(
        buildType="https://slsa-framework.github.io/github-actions-buildtypes/workflow/v1",
        externalParameters=dict(workflow=dict(ref=ref, repository=repo, path=FLOW)),
        internalParameters=dict(github=github),
        resolvedDependencies=[dict(uri="git+" + repo + "@" + ref, digest=dict(gitCommit=sha))],
    )
    details = dict(
        builder=dict(id="https://github.com/actions/runner/github-hosted"),
        metadata=dict(invocationId=invocation),
    )
    statement = dict(
        _type="https://in-toto.io/Statement/v1",
        predicateType=SLSA,
        subject=[dict(name="pkg:npm/%40takazudo/zudo-icons@0.1.0", digest=dict(sha512=archive))],
        predicate=dict(buildDefinition=build, runDetails=details),
    )
    return statement, {
        9: workflow,
        10: sha,
        11: "github-hosted",
        12: repo,
        13: sha,
        14: ref,
        15: str(RID),
        17: "128233",
        18: workflow,
        19: sha,
        20: "workflow_run",
        21: invocation,
        22: "public",
    }


def provenance(bundle, sha, run, archive):
    statement, extensions = claims(sha, run, archive)
    env = bundle["dsseEnvelope"]
    require(
        env["payloadType"] == "application/vnd.in-toto+json"
        and parse(base64.b64decode(env["payload"], validate=True)) == statement,
        "wrong provenance",
    )
    with tempfile.TemporaryDirectory() as cache:
        subprocess.run(
            ["node", "tools/npm-provenance.js", shutil.which("npm"), cache],
            input=json.dumps(dict(bundle=bundle, extensions=extensions)).encode(),
            check=True,
            env={k: os.environ[k] for k in ("PATH", "HOME")},
        )


def registry(binding, verify=False):
    raw = fetch(TARBALL)
    package = parse(fetch(ROOT + PACKAGE))
    archive = metadata(package, raw)
    attestations = parse(fetch(ATTEST))["attestations"]
    (bundle,) = [a["bundle"] for a in attestations if a["predicateType"] == SLSA]
    if verify:
        provenance(bundle, os.environ["GITHUB_SHA"], os.environ["GITHUB_RUN_ID"], archive)
    return raw, digest(json.dumps([binding, archive, bundle], sort_keys=True).encode())


def installed(raw):
    from release_ci import PIN, stable
    from test_package import pack

    private = Path("evidence/registry-baseline.tgz")
    private.parent.mkdir(exist_ok=True)
    private.write_bytes(pack()[0])
    with tempfile.TemporaryDirectory() as tmp:
        require(stable(Path(tmp), private).read_bytes() == raw, "reproduced registry tarball")
        # The installed consumer compares against this exact stable tree.
        shutil.copytree(Path(tmp) / "dist", "dist", dirs_exist_ok=True)
    require(digest(raw) == PIN, "download")
    # Rehearsal must not replace the private reports uploaded by contract CI.
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for name in ("tools", "contract", "dist"):
            shutil.copytree(name, root / name)
        for name in ("package.json", "package-lock.json"):
            shutil.copyfile(name, root / name)
        consume(root, raw)


def consume(root, raw):
    path = root / "evidence/candidate.tgz"
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(raw)
    files, _ = inventory(path)
    require(len(files) == 7230, "inventory")
    (path.parent / "pack.json").write_text(json.dumps(dict(files=files)))
    subprocess.run(
        ["node", "tools/verify.js"],
        cwd=root,
        check=True,
        env={k: os.environ[k] for k in ("PATH", "HOME")},
    )
