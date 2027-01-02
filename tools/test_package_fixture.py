"""Offline test only. Never write a pin, admission record or production artifact."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
from unittest.mock import patch

import expansion_740
import generate
import rehearse_release as rehearsal
import release_spec as spec
from check import package_ids
from release import digest, inventory, parse
from test_package import pack_tree


def historical(root):
    archive, baseline = pack_tree(generate.historical_package(), root / 'private', historical=True)
    release = spec.load('0.2.0')
    assert digest(archive) == spec.I06.read_text().strip() == release.candidate
    verify_format(root, archive, baseline, release)
    print('Historical', release.version, release.candidate, release.sha256)


def verify_format(root, archive, baseline, release):
    private = root / 'input' / 'private.tgz'
    private.parent.mkdir()
    private.write_bytes(archive)
    path = rehearsal.stable(root, private, release)
    # npm pack supplies the same inventory without invoking publication.
    dry, = parse(rehearsal.run('npm', 'pack', '--offline', '--ignore-scripts', '--dry-run',
                               '--json', cwd=root / 'dist'))
    rehearsal.check(path, baseline, dry, release)
    return path.read_bytes()


def candidate(root):
    previous, _, proposal = expansion_740.pending()
    proposal.inventory()
    # Inject only at the package API. No simulated review, receipt or ledger.
    with patch.object(generate, 'successor', return_value=(proposal.subjects, previous | proposal.cells)) as api, \
            patch.object(generate, 'package_ids', return_value=list(proposal.subjects)):
        files = generate.compile_package()
        api.assert_called_once_with()
    return pack_tree(files, root / 'dist')


def consumer(root, archive):
    for name in ('package.json', 'package-lock.json', 'contract', 'tools'):
        (root / name).symlink_to(generate.ROOT / name)
    evidence = root / 'evidence'
    evidence.mkdir()
    path = evidence / 'candidate.tgz'
    path.write_bytes(archive)
    files, pkg = inventory(path)
    print('Fixture only:', len(files), 'files,', len(pkg['exports']), 'exports')
    (evidence / 'pack.json').write_text(json.dumps(dict(files=files)))
    subprocess.run(['node', 'tools/verify.js'], cwd=root, check=True)


def fixture(first, second):
    archive, baseline = candidate(first)
    assert (archive, baseline) == candidate(second), 'fixture pack drift'
    release = spec.target(pin=digest(archive))
    assert not release.prepared and release.version == spec.REHEARSAL
    print('Test-only staged inputs, two identical private packs:', digest(archive))
    consumer(first, archive)
    with tempfile.TemporaryDirectory() as a, tempfile.TemporaryDirectory() as b:
        raw = verify_format(Path(a), archive, baseline, release)
        assert raw == verify_format(Path(b), archive, baseline, release)
        print('Test-only rehearsal, two identical packs:', digest(raw))
        consumer(Path(a), raw)


if __name__ == '__main__':
    assert rehearsal.run('npm', '--version') == '11.9.0'
    with tempfile.TemporaryDirectory() as tmp:
        historical(Path(tmp))
    # The pending IDs apply to every independent path check of the fixture.
    with patch.object(expansion_740, 'RECEIPT', None):
        base = package_ids()
    ids = sorted([*base, *expansion_740.assignments(base).batches])
    with tempfile.TemporaryDirectory() as first, tempfile.TemporaryDirectory() as second, \
            patch('check.package_ids', return_value=ids):
        fixture(Path(first), Path(second))
