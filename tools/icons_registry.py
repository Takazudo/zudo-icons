"""Version-aware public registry checks. Read-only: fetches, verifies and installs."""

import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile

from release import inventory, parse, digest, require
from registry_proof import fetch

ROOT = "https://registry.npmjs.org/"
PACKAGE = "@takazudo%2fzudo-icons"
DOCUMENT = ROOT + PACKAGE
SLSA = "https://slsa.dev/provenance/v1"


def tarball(version):
    return ROOT + "@takazudo/zudo-icons/-/zudo-icons-" + version + ".tgz"


def attest(version):
    return ROOT + "-/npm/v1/attestations/" + PACKAGE + "@" + version


def metadata(package, raw, release):
    from icons_release import same, NAME

    require(len(raw) == release.packed and digest(raw) == release.sha256, "public package bytes")
    same(package, name=NAME)
    require(package["dist-tags"].get("latest") == release.version, "latest")
    version = package["versions"][release.version]
    same(version, name=NAME, version=release.version)
    require(not version.get("stub"), "stub")
    sha = hashlib.sha512(raw).digest()
    integrity = "sha512-" + base64.b64encode(sha).decode()
    require(integrity == release.integrity, "manifest integrity")
    same(
        version["dist"],
        tarball=tarball(release.version),
        integrity=integrity,
        shasum=hashlib.sha1(raw).hexdigest(),
    )
    info = version["dist"]["attestations"]
    same(info, url=attest(release.version))
    same(info["provenance"], predicateType=SLSA)
    return sha.hex()


def claims(sha, run, archive, version):
    from icons_release import FLOW, REPO, RID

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
        subject=[
            dict(name="pkg:npm/%40takazudo/zudo-icons@" + version, digest=dict(sha512=archive))
        ],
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


def provenance(bundle, sha, run, archive, version):
    statement, extensions = claims(sha, run, archive, version)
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


def registry(binding, release, verify=False):
    raw = fetch(tarball(release.version))
    package = parse(fetch(DOCUMENT))
    archive = metadata(package, raw, release)
    attestations = parse(fetch(attest(release.version)))["attestations"]
    (bundle,) = [a["bundle"] for a in attestations if a["predicateType"] == SLSA]
    if verify:
        provenance(bundle, os.environ["GITHUB_SHA"], os.environ["GITHUB_RUN_ID"], archive, release.version)
    return raw, digest(json.dumps([binding, archive, bundle], sort_keys=True).encode())


def installed(raw, release):
    from rehearse_release import stable
    from test_package import pack

    private = Path("evidence/registry-baseline.tgz")
    private.parent.mkdir(exist_ok=True)
    private.write_bytes(pack()[0])
    with tempfile.TemporaryDirectory() as tmp:
        require(stable(Path(tmp), private, release).read_bytes() == raw, "reproduced registry tarball")
        # The installed consumer compares against this exact stable tree.
        shutil.copytree(Path(tmp) / "dist", "dist", dirs_exist_ok=True)
    if release.prepared:
        require(digest(raw) == release.sha256, "download")
    # Rehearsal must not replace the private reports uploaded by contract CI.
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        for name in ("tools", "contract", "dist"):
            shutil.copytree(name, root / name)
        for name in ("package.json", "package-lock.json"):
            shutil.copyfile(name, root / name)
        consume(root, raw, release)


def consume(root, raw, release):
    path = root / "evidence/candidate.tgz"
    path.parent.mkdir(exist_ok=True)
    path.write_bytes(raw)
    files, _ = inventory(path)
    require(not release.prepared or len(files) == release.files, "inventory")
    (path.parent / "pack.json").write_text(json.dumps(dict(files=files)))
    subprocess.run(
        ["node", "tools/verify.js"],
        cwd=root,
        check=True,
        env={k: os.environ[k] for k in ("PATH", "HOME")},
    )
