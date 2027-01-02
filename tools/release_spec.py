"""Reviewed release manifests. Reads only checked-in files; no network or writes."""

import json
import re
from pathlib import Path

from release import NAME, digest, parse, require

ROOT = Path("contract/releases")
I06 = Path("contract/i06/candidate.sha256")
UNDATED = Path("contract/candidate-640.sha256")
DATED = Path("contract/candidate-dated.sha256")
PRIVATE = Path("contract/candidate-740.sha256")
# Unprepared catalogs rehearse under a prerelease that is never published.
REHEARSAL = "0.0.0-rehearsal.0"
SEMVER = re.compile(r"(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})")
HEX = re.compile(r"[a-f0-9]{64}")
FIELDS = {
    "schema": int,
    "package": str,
    "version": str,
    "previous": (str, type(None)),
    "notes": str,
    "notesSha256": str,
    "candidate": str,
    "sha256": str,
    "integrity": str,
    "packed": int,
    "installed": int,
    "files": int,
    "exports": int,
}


def core(version):
    match = SEMVER.fullmatch(version)
    require(match, "release version")
    return tuple(map(int, match.groups()))


def loose(version):
    """Order any registry version by its numeric core only."""
    match = re.match(r"(\d+)\.(\d+)\.(\d+)", version)
    require(match, "registry version")
    return tuple(map(int, match.groups()))


class Release:
    def __init__(self, manifest, raw, prepared=True):
        self.manifest = manifest
        self.raw = raw
        self.prepared = prepared
        self.version = manifest["version"]
        self.previous = manifest["previous"]
        self.notes = Path(manifest["notes"])
        self.tag = "v" + self.version
        self.mark = "zudo-icons-attempt/" + self.version + "/publish"
        self.title = NAME + " " + self.version
        for key in ("candidate", "sha256", "integrity", "packed", "installed", "files", "exports"):
            setattr(self, key, manifest[key])

    @property
    def digest(self):
        return digest(self.raw)


def validate(manifest, raw, name):
    require(type(manifest) is dict and set(manifest) == set(FIELDS), "manifest fields")
    for key, kind in FIELDS.items():
        value = manifest[key]
        require(type(value) is not bool and isinstance(value, kind), "manifest type " + key)
    version = manifest["version"]
    core(version)
    require(name == version + ".json", "manifest name")
    require(raw == (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode(), "canonical manifest")
    require(manifest["schema"] == 1 and manifest["package"] == NAME, "manifest identity")
    require(manifest["notes"] == "notes/" + version + ".md", "notes path")
    notes = Path(manifest["notes"]).read_bytes()
    require(digest(notes) == manifest["notesSha256"] and notes.strip(), "notes digest")
    for key in ("notesSha256", "candidate", "sha256"):
        require(HEX.fullmatch(manifest[key]), "manifest digest " + key)
    require(re.fullmatch(r"sha512-[A-Za-z0-9+/]{86}==", manifest["integrity"]), "integrity")
    require(all(manifest[k] > 0 for k in ("packed", "installed", "files", "exports")), "sizes")


def manifests(root=ROOT):
    rows = []
    for path in sorted(root.glob("*")):
        raw = path.read_bytes()
        manifest = parse(raw)
        validate(manifest, raw, path.name)
        rows.append(Release(manifest, raw))
    rows.sort(key=lambda r: core(r.version))
    require(rows, "no release manifest")
    # One reviewed chain: each manifest names its direct predecessor.
    previous = None
    for row in rows:
        require(row.previous == previous, "release chain " + row.version)
        previous = row.version
    return rows


def load(version, root=ROOT):
    (row,) = [r for r in manifests(root) if r.version == version]
    return row


def active(root=ROOT):
    return manifests(root)[-1]


def subject_count(candidate):
    """Older reviewed candidates keep their own published totals."""
    if candidate == I06.read_text().strip():
        return 240
    return 640 if candidate in {p.read_text().strip() for p in (UNDATED, DATED)} else 740


def private_pin():
    require(PRIVATE.is_file() and not PRIVATE.is_symlink(), "HOLD: missing successor candidate pin")
    raw = PRIVATE.read_bytes()
    require(re.fullmatch(rb"[a-f0-9]{64}\n", raw), "private candidate pin")
    pin = raw[:-1].decode("ascii")
    require(pin not in {p.read_text().strip() for p in (I06, UNDATED, DATED)}, "historical candidate")
    return pin


def target(root=ROOT, pin=None):
    """The latest manifest when it pins this tree's candidate, else an unpinned rehearsal."""
    latest = active(root)
    pin = private_pin() if pin is None else pin
    if latest.candidate == pin:
        return latest
    rehearsal = dict(latest.manifest, version=REHEARSAL, previous=latest.version, candidate=pin)
    for key in ("sha256", "integrity", "packed", "installed", "files", "exports"):
        rehearsal[key] = None
    row = Release(rehearsal, b"", prepared=False)
    row.tag = row.mark = None
    return row


def manifest_bytes(manifest):
    return (json.dumps(manifest, indent=2, sort_keys=True) + "\n").encode()
