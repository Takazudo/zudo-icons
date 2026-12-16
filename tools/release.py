"""Validate local private seed reports. No release or network operations."""
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tarfile

ROOT = Path('evidence')
NAME = '@takazudo/zudo-icons'
VERSION = '0.0.0-seed.0'
REPORTS = ('pack', 'imports', 'browser', 'dry-run')


def require(value, reason):
    if not value:
        raise ValueError(reason)


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), 'ambiguous JSON')
    return obj


def parse(raw):
    return json.loads(raw, object_pairs_hook=unique)


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def inventory(path):
    files = {}
    with tarfile.open(path, 'r:gz') as archive:
        for member in archive:
            name = member.name.removeprefix('package/')
            require(member.isfile() and name != member.name and name not in files
                    and not {'', '.', '..'}.intersection(name.split('/')), 'invalid member')
            data = archive.extractfile(member).read()
            require(data.strip(), 'empty member')
            files[name] = dict(bytes=len(data), sha256=digest(data))
            if name == 'package.json':
                manifest = parse(data)
    require('package.json' in files, 'missing manifest')
    return files, manifest


def validate(files, manifest, reports, data):
    require(manifest['name'] == NAME and manifest['version'] == VERSION
            and manifest['private'] is True, 'private seed only')
    require(set(files) == set(manifest['files']) | {'package.json'}, 'package tree')
    cells = [parse(line) for line in Path('contract/promotions.jsonl').read_text().splitlines()]
    stems = {f"styles/{row['family']}/icons/{row['id']}" for row in cells}
    require(len(stems) == len(cells) == 150 and
            {key for key in files if '/icons/' in key} ==
            {stem + ext for stem in stems for ext in ('.js', '.d.ts', '.svg')}, 'seed parity')
    installed = sum(row['bytes'] for row in files.values())
    require(reports['pack'] == dict(sha256=digest(data), packed=len(data),
                                    installed=installed, files=files), 'pack mismatch')
    require(sorted(reports['imports']) == sorted(manifest['exports']), 'installed exports')
    require(set(reports['browser']['cases']) == {
        'absent', 'disabled', 'single', 'repeat', 'three', 'switched', 'external',
        'switch', 'hydrate'}, 'browser coverage')
    dry = reports['dry-run']
    integrity = 'sha512-' + base64.b64encode(hashlib.sha512(data).digest()).decode()
    require(dry['name'] == NAME and dry['version'] == VERSION and dry['size'] == len(data)
            and dry['unpackedSize'] == installed and dry['integrity'] == integrity
            and sorted((item['path'], item['size']) for item in dry['files']) ==
            sorted((key, row['bytes']) for key, row in files.items()), 'dry run mismatch')
    return integrity


def receipt():
    path = ROOT / 'seed.tgz'
    data = path.read_bytes()
    require(digest(data) == Path('contract/seed.sha256').read_text().strip(), 'seed pin')
    raw = {name: (ROOT / f'{name}.json').read_bytes() for name in REPORTS}
    integrity = validate(*inventory(path), {k: parse(v) for k, v in raw.items()}, data)
    subprocess.run(['git', 'diff', '--exit-code', 'HEAD'], check=True)
    source = subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip()
    return dict(purpose='private-seed-rehearsal', repository='https://github.com/Takazudo/zudo-icons',
                source=source, package=NAME, version=VERSION, sha256=digest(data),
                integrity=integrity, reports={k: digest(v) for k, v in raw.items()})


if __name__ == '__main__':
    require(len(sys.argv) == 1, 'no operations accepted')
    result = json.dumps(receipt(), sort_keys=True)
    (ROOT / 'rehearsal.json').write_text(result + '\n')
    print(result)
