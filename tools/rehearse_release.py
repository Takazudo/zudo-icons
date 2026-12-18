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
import release_spec as spec

# Frozen 0.1.0 pins. release_ci.py and registry_proof.py stay byte-identical
# to the published 0.1.0 verifier, so they keep importing these names.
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


def stable(root, private, release=None):
    version = VERSION if release is None else release.version
    base = BASE if release is None else release.candidate
    require(digest(private.read_bytes()) == base, "private baseline")
    dist = root / 'dist'
    with tarfile.open(private) as archive:
        for member in archive:
            # The entire input archive is pinned before parsing.
            name = member.name.removeprefix('package/')
            raw = archive.extractfile(member).read()
            if name == 'package.json':
                manifest = parse(raw)
                require(manifest.pop('private') is True, 'private baseline')
                manifest.update(version=version, repository=dict(type='git', url=URL),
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


def validate_dry(dry, raw, files, modes, sri, version=VERSION):
    expected = dict(id=f'{NAME}@{version}', name=NAME, version=version,
                    size=len(raw), unpackedSize=sum(v['bytes'] for v in files.values()),
                    shasum=hashlib.sha1(raw).hexdigest(), integrity=sri,
                    filename=f'{NAME[1:].replace("/", "-")}-{version}.tgz',
                    entryCount=len(files), bundled=[],
                    files=[dict(path=k, size=files[k]['bytes'], mode=modes[k])
                           for k in sorted(files)])
    require(isinstance(dry, dict) and isinstance(dry.get('files'), list)
            and all(isinstance(row, dict) and isinstance(row.get('path'), str)
                    for row in dry['files']), 'dry-run drift')
    actual = dict(dry, files=sorted(dry['files'], key=lambda row: row['path']))
    require(json.dumps(actual, sort_keys=True) == json.dumps(expected, sort_keys=True),
            'dry-run drift')


def check(path, baseline, dry, release=None):
    release = release or spec.load(VERSION)
    raw = path.read_bytes()
    if release.prepared:
        require(digest(raw) == release.sha256, 'unexpected stable digest ' + digest(raw))
    files, pkg = inventory(path)
    if release.prepared:
        require(len(files) == release.files and len(pkg['exports']) == release.exports,
                'inventory drift')
    require(
            set(files) == set(baseline) == set(pkg['files']) | {'package.json'} and
            {k for k in files if files[k] != baseline[k]} == {'package.json', 'README.md'},
            'inventory drift')
    require(pkg['name'] == NAME and pkg['version'] == release.version and 'private' not in pkg
            and pkg['repository'] == dict(type='git', url=URL)
            and pkg['publishConfig'] == {'access': 'public'}, 'metadata')
    sri = 'sha512-' + base64.b64encode(hashlib.sha512(raw).digest()).decode()
    total = sum(v['bytes'] for v in files.values())
    with tarfile.open(path) as archive:
        modes = {m.name.removeprefix('package/'): m.mode for m in archive}
    require(set(modes) == set(files) and set(modes.values()) == {0o644}, 'archive modes')
    validate_dry(dry, raw, files, modes, sri, release.version)
    report = dict(files=files, sha256=digest(raw), integrity=sri, packed=len(raw), installed=total)
    if release.prepared:
        require(dict(sha256=release.sha256, integrity=release.integrity, packed=release.packed,
                     installed=release.installed) ==
                {k: report[k] for k in ('sha256', 'integrity', 'packed', 'installed')},
                'manifest drift')
    return report


def request(argv):
    """--active (CI), --version X (prepared X only) or --prepare X (new manifest)."""
    current = spec.target()
    if argv == ['--active']:
        return current, False
    require(argv[:1] in (['--version'], ['--prepare']) and len(argv) == 2 or
            argv[:1] == ['--prepare'] and len(argv) == 4 and argv[2] == '--consumed',
            'expected --active, --version <prepared version> or --prepare <new version>')
    if argv[0] == '--version':
        require(current.prepared and argv[1] == current.version,
                'expected --version ' + (current.version if current.prepared else '<prepared>'))
        return current, False
    version, latest = argv[1], spec.active()
    require(spec.core(version) > spec.core(latest.version), 'version must follow ' + latest.version)
    require(not (spec.ROOT / (version + '.json')).exists(), 'manifest exists')
    # A claimed but unpublished version is consumed. Its catalog may move to
    # the next version only when the author names it explicitly.
    consumed = argv[3] if len(argv) == 4 else None
    require(not current.prepared or consumed == current.version,
            'this catalog is already prepared as ' + current.version)
    require(consumed is None or current.prepared, 'nothing to supersede')
    notes = Path('notes/' + version + '.md')
    require(notes.is_file(), 'commit ' + str(notes) + ' first')
    manifest = dict(latest.manifest, version=version, previous=latest.version, notes=str(notes),
                    notesSha256=digest(notes.read_bytes()), candidate=current.candidate)
    release = spec.Release(manifest, b'', prepared=False)
    return release, True


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    attempt = Path(tempfile.mkdtemp(prefix='attempt-', dir=OUT))
    print('Rehearsal directory:', attempt, flush=True)
    release, prepare = request(sys.argv[1:])
    state = source()
    require(run('npm', '--version') == '11.9.0', 'npm pin')
    require(len(admit(catalog())) == 2400, 'selections')
    notes = release.notes.read_bytes()
    require(digest(notes) == release.manifest['notesSha256'], 'notes drift')
    private = Path('evidence/candidate.tgz')
    require(digest(private.read_bytes()) == release.candidate, 'run npm test first')
    baseline, _ = inventory(private)
    with tempfile.TemporaryDirectory() as first, tempfile.TemporaryDirectory() as second:
        root = Path(first)
        path = stable(root, private, release)
        require(path.read_bytes() == stable(Path(second), private, release).read_bytes(), 'pack drift')
        evidence = root / 'evidence'
        evidence.mkdir()
        path.rename(evidence / 'candidate.tgz')
        dry = run('npm', 'publish', './evidence/candidate.tgz', '--offline', '--ignore-scripts',
                  '--dry-run', '--tag', 'latest', '--access', 'public', '--json', cwd=root)
        report = check(evidence / 'candidate.tgz', baseline, parse(dry), release)
        for altered in (dict(parse(dry), integrity='invalid'), dict(parse(dry), files=[])):
            try:
                check(evidence / 'candidate.tgz', baseline, altered, release)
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
        state.update(attempt=attempt.name, purpose='offline-rehearsal-only', package=NAME,
                     version=release.version, prepared=release.prepared,
                     notes=digest(notes), reports=proofs,
                     **{k: v for k, v in report.items() if k != 'files'})
        receipt = attempt / 'receipt.json'
        raw = (json.dumps(state, sort_keys=True) + '\n').encode()
        rehearse((evidence / 'candidate.tgz').read_bytes(), notes,
                 {name: (attempt / name).read_bytes() for name in proofs}, state, raw)
        require(source()['commit'] == state['commit'], 'source changed during handoff')
        if prepare:
            _, pkg = inventory(evidence / 'candidate.tgz')
            manifest = dict(release.manifest, sha256=report['sha256'], integrity=report['integrity'],
                            packed=report['packed'], installed=report['installed'],
                            files=len(report['files']), exports=len(pkg['exports']))
            target = spec.ROOT / (release.version + '.json')
            with open(target, 'xb') as f:
                f.write(spec.manifest_bytes(manifest))
            print('Prepared', target, '- review and commit it with', release.notes)
        receipt.write_bytes(raw)
        print(receipt.read_text())


if __name__ == '__main__':
    main()
