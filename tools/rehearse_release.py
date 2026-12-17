"""Offline format rehearsal. Never produces a publication authorization."""
import base64
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import tarfile

from handoff import rehearse
from release import NAME, digest, inventory, parse, require
from generate import admit, catalog

BASE = '87a251b2c847eb583075235ac65161bca93d8c803dfe551470f647bc9ebbce2d'
PIN = '81c2ba3b734fe3df4af3cf8c8486ef120b09cb3405d882ae46e88deb06c3c5f6'
VERSION = '0.1.0'
URL = 'git+https://github.com/Takazudo/zudo-icons.git'
OUT = Path('evidence/rehearsal')


def recovery(observed, expected, attempted):
    """Classify simulated registry observations. No state allows a write."""
    if observed == 'absent' and attempted is False:
        return 'rehearsal-only'
    if (attempted is True and isinstance(observed, dict) and
            set(expected) == {'integrity', 'version', 'source', 'workflow', 'latest'} and
            all(type(v) is str and v for v in expected.values()) and
            observed == expected and expected['version'] == expected['latest'] == VERSION):
        return 'independent-readback-required'
    return 'hold'


def run(*args, cwd=None):
    env = None
    if args[0] == 'npm':
        env = {k: v for k, v in os.environ.items()
               if k in ('PATH', 'HOME', 'TMPDIR', 'npm_config_cache', 'NPM_CONFIG_CACHE')}
        env.update(npm_config_userconfig=os.devnull, npm_config_globalconfig='/dev/null.disabled',
                   npm_config_offline='true', npm_config_ignore_scripts='true')
    return subprocess.check_output(args, cwd=cwd, env=env, text=True).strip()


def source():
    require(not run('git', 'status', '--porcelain', '--untracked-files=all'), 'dirty checkout')
    return dict(commit=run('git', 'rev-parse', 'HEAD'), tree=run('git', 'rev-parse', 'HEAD^{tree}'))


def stable(root, private):
    require(digest(private.read_bytes()) == BASE, "private baseline")
    dist = root / 'dist'
    with tarfile.open(private) as archive:
        for member in archive:
            # The entire input archive is pinned before parsing.
            name = member.name.removeprefix('package/')
            raw = archive.extractfile(member).read()
            if name == 'package.json':
                manifest = parse(raw)
                require(manifest.pop('private') is True, 'private baseline')
                manifest.update(version=VERSION, repository=dict(type='git', url=URL),
                                publishConfig=dict(access='public'))
                raw = (json.dumps(manifest, indent=2) + '\n').encode()
            elif name == 'README.md':
                raw = (b'# Zudo Icons\n\n240 bilingual subjects in ten families. '
                       b'Keep visible labels for decorative icons.\n\n' + raw.split(b'\n\n', 2)[2])
            path = dist / name
            path.parent.mkdir(exist_ok=True, parents=True)
            path.write_bytes(raw)
            path.chmod(0o644)
    run('npm', 'pack', '--offline', '--ignore-scripts', '--pack-destination', '..',
        '--silent', cwd=dist)
    path, = root.glob('*.tgz')
    return path


def validate_dry(dry, raw, files, modes, sri):
    expected = dict(id=f'{NAME}@{VERSION}', name=NAME, version=VERSION,
                    size=len(raw), unpackedSize=sum(v['bytes'] for v in files.values()),
                    shasum=hashlib.sha1(raw).hexdigest(), integrity=sri,
                    filename=f'{NAME[1:].replace("/", "-")}-{VERSION}.tgz',
                    entryCount=len(files), bundled=[],
                    files=[dict(path=k, size=files[k]['bytes'], mode=modes[k])
                           for k in sorted(files)])
    require(isinstance(dry, dict) and isinstance(dry.get('files'), list)
            and all(isinstance(row, dict) and isinstance(row.get('path'), str)
                    for row in dry['files']), 'dry-run drift')
    actual = dict(dry, files=sorted(dry['files'], key=lambda row: row['path']))
    require(json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True),
            'dry-run drift')


def check(path, baseline, dry):
    raw = path.read_bytes()
    require(digest(raw) == PIN, 'unexpected stable digest ' + digest(raw))
    files, pkg = inventory(path)
    require(len(files) == 7230 and len(pkg['exports']) == 4813 and
            set(files) == set(baseline) == set(pkg['files']) | {'package.json'} and
            {k for k in files if files[k] != baseline[k]} == {'package.json', 'README.md'},
            'inventory drift')
    require(pkg['name'] == NAME and pkg['version'] == VERSION and 'private' not in pkg
            and pkg['repository'] == dict(type='git', url=URL)
            and pkg['publishConfig'] == {'access': 'public'}, 'metadata')
    sri = 'sha512-' + base64.b64encode(hashlib.sha512(raw).digest()).decode()
    total = sum(v['bytes'] for v in files.values())
    with tarfile.open(path) as archive:
        modes = {m.name.removeprefix('package/'): m.mode for m in archive}
    require(set(modes) == set(files) and set(modes.values()) == {0o644}, 'archive modes')
    validate_dry(dry, raw, files, modes, sri)
    return dict(files=files, sha256=PIN, integrity=sri, packed=len(raw), installed=total)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    attempt = Path(tempfile.mkdtemp(prefix='attempt-', dir=OUT))
    print('Rehearsal directory:', attempt, flush=True)
    require(sys.argv[1:] == ['--version', VERSION], 'expected --version 0.1.0 only')
    state = source()
    require(run('npm', '--version') == '11.9.0', 'npm pin')
    require(len(admit(catalog())) == 2400, 'selections')
    notes = Path('notes/0.1.0.md').read_bytes()
    require(digest(notes) == 'b4faf9fc027d9435a5e716d0dd2703c75a708d9307844dc35c029ab447d61af1', 'notes drift')
    private = Path('evidence/candidate.tgz')
    require(digest(private.read_bytes()) == BASE, 'run npm test first')
    baseline, _ = inventory(private)
    with tempfile.TemporaryDirectory() as first, tempfile.TemporaryDirectory() as second:
        root = Path(first)
        path = stable(root, private)
        require(path.read_bytes() == stable(Path(second), private).read_bytes(), 'pack drift')
        require(digest(path.read_bytes()) == PIN, 'unexpected stable digest ' + digest(path.read_bytes()))
        evidence = root / 'evidence'
        evidence.mkdir()
        path.rename(evidence / 'candidate.tgz')
        dry = run('npm', 'publish', './evidence/candidate.tgz', '--offline', '--ignore-scripts',
                  '--dry-run', '--tag', 'latest', '--access', 'public', '--json', cwd=root)
        report = check(evidence / 'candidate.tgz', baseline, parse(dry))
        for altered in (dict(parse(dry), integrity='invalid'), dict(parse(dry), files=[])):
            try:
                check(evidence / 'candidate.tgz', baseline, altered)
            except ValueError as error:
                require(str(error) == 'dry-run drift', 'unexpected rejection')
            else:
                raise ValueError('accepted altered dry run')
        (evidence / 'dry-run.json').write_text(dry + '\n')
        (evidence / 'pack.json').write_text(json.dumps(report, sort_keys=True) + '\n')
        for name in ('tools', 'contract'):
            shutil.copytree(name, root / name)
        for name in ('package.json', 'package-lock.json'):
            shutil.copyfile(name, root / name)
        subprocess.run(['node', 'tools/verify.js'], cwd=root, check=True)
        require(source() == state, 'source changed')
        proofs = {}
        for name in ('pack.json', 'dry-run.json', 'imports.json', 'browser.json'):
            data = (evidence / name).read_bytes()
            proofs[name] = digest(data)
            (attempt / name).write_bytes(data)
        state.update(attempt=attempt.name, purpose='offline-rehearsal-only', package=NAME, version=VERSION,
                     notes=digest(notes), reports=proofs,
                     **{k: v for k, v in report.items() if k != 'files'})
        receipt = attempt / 'receipt.json'
        raw = (json.dumps(state, sort_keys=True) + '\n').encode()
        rehearse((evidence / 'candidate.tgz').read_bytes(), notes,
                 {name: (attempt / name).read_bytes() for name in proofs}, state, raw)
        require(source()['commit'] == state['commit'], 'source changed during handoff')
        receipt.write_bytes(raw)
        print(receipt.read_text())


if __name__ == '__main__':
    main()
