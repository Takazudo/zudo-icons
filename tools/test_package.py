"""Check the promotion boundary before any package is packed."""
import hashlib
import json
import subprocess
import tarfile
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

import generate
import release_spec as spec
from check import package_paths, package_exports
from staged import inspect
from generate import CONTRACT, FAMILIES, ROOT, I06, decisions, audit, catalog, load_art, promote, read_json, svg, validate


class Admission(unittest.TestCase):
    def test_no_package_fallback(self):
        with patch.object(generate, 'successor', side_effect=AssertionError('HOLD')), \
                self.assertRaisesRegex(AssertionError, 'HOLD'):
            generate.compile_package()

    def test_choice(self):
        subjects = catalog()
        sources = load_art(CONTRACT, FAMILIES, subjects, read_json)
        rows = list(map(read_json, (CONTRACT / 'promotions.jsonl').read_bytes().splitlines()))
        for bad in [rows[:-1], rows + rows[:1], [rows[0] | {'batch': '01'}, *rows[1:]],
                    [r | {'source': 'original'} for r in rows]]:
            with self.assertRaises(AssertionError):
                promote(bad, subjects, *sources)
        with self.assertRaises(AssertionError):
            read_json('{"id":"a","id":"b"}')

    def test_decisions(self):
        rows = list(map(read_json, (I06 / 'selections.jsonl').read_bytes().splitlines()))
        subjects = catalog()
        decisions(rows, subjects)
        for bad in [[], rows[:-1], rows + rows[:1], [rows[1], *rows[1:]],
                    *[[rows[0] | change, *rows[1:]] for change in
                      ({'source': ''}, {'source': 'unknown'}, {'source': 'NEW-A'},
                       {'sha256': '0' * 64}, {'id': 'unknown'}, {'extra': True}, {'batch': 1})]]:
            with self.assertRaises(AssertionError):
                decisions(bad, subjects)

    def test_extent(self):
        dot = dict(kind='circle', cx=12, cy=12, r=1, fill='ink')
        line = dict(kind='path', d=[['M', 1, 1], ['L', 2, 2]], fill='ink', **{'fill-rule': 'evenodd'})
        for shape in [dot | {'r': float('inf')}, dot | {'cx': False}, dot | {'onclick': 'x'},
                      line | {'d': [['M', 0, 0], ['A', 1, 2, 3, 0, 2, 1, 2]]}]:
            with self.assertRaises(AssertionError):
                validate([shape], 'rounded')
        for nodes in [[line], [dot | {'cx': 0}], [dot | {'cx': 1}],
                      [dict(kind='g', transform=[['scale', 1.5]], children=[dot | {'cx': 18}])],
                      [dot, line | {'d': [['M', 12, 12], ['l', 36, 0], ['l', 0, 2], ['Z']]}]]:
            validate(nodes, 'rounded')
            with self.assertRaises(subprocess.CalledProcessError):
                audit({'test/invalid': svg(nodes)})
        with self.assertRaises(subprocess.CalledProcessError):
            audit({'a/x': svg([dot]), 'b/y': svg([dot])})
        with self.assertRaises(subprocess.CalledProcessError):
            audit({'duotone/team': svg([dot]), 'prism/team': svg([dot])})

    def test_ownership(self):
        subjects = catalog()
        key = next(k for k, row in subjects.items() if row['batch'] == '01')
        with tempfile.TemporaryDirectory() as tmp:
            directory = Path(tmp) / key
            directory.mkdir()
            with self.assertRaises(AssertionError):
                inspect(directory, subjects, '02', {})
            with self.assertRaises(AssertionError):
                inspect(directory, subjects, '01', {})
            for family in FAMILIES:
                node = dict(kind='circle', cx=12, cy=12, r=1,
                            fill='hue' if family == 'prism' else 'ink')
                cell = dict(family=family, id=key, author='test', origin='fixture',
                            license='MIT', nodes=[node])
                (directory / (family + '.json')).write_text(json.dumps(cell))
            cells = {}
            inspect(directory, subjects, '01', cells)
            self.assertEqual(len(cells), 10)
            with self.assertRaises(AssertionError):
                inspect(directory, subjects, '01', cells)

    def test_search(self):
        subjects = catalog()
        for term, key in [('todo view', 'list-checks'), ('TODO ビュー', 'list-checks'),
                          ('mind maps', 'mind-map'), ('color gradients', 'gradient'),
                          ('インストール', 'package')]:
            self.assertEqual([k for k, row in subjects.items()
                              if term in row['aliases']['en'] + row['aliases']['ja']], [key])


def digest(data):
    return hashlib.sha256(data).hexdigest()


def pack():
    return pack_tree(generate.compile_package(), ROOT / 'dist')


def pack_tree(files, out, *, historical=False):
    generate.write_package(files, out)
    expected = {p.relative_to(out).as_posix(): p.read_bytes() for p in out.rglob('*') if p.is_file()}
    manifest = read_json(expected['package.json'])
    assert (len(expected), len(manifest['exports'])) == ((7232, 4814) if historical else (19232, 12814))
    assert manifest['private'] is True
    allowed = package_paths(historical=historical)
    assert manifest['exports'] == package_exports(allowed)
    assert set(expected) == allowed, set(expected) ^ allowed
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['npm', 'pack', '--offline', '--ignore-scripts', '--silent', '--pack-destination', tmp],
                       cwd=out, check=True)
        archive, = Path(tmp).glob('*.tgz')
        inventory = {}
        with tarfile.open(archive) as tar:
            for entry in tar:
                assert entry.isfile() and entry.mode == 0o644 and entry.name.startswith('package/')
                name = entry.name.removeprefix('package/')
                data = tar.extractfile(entry).read()
                assert name not in inventory and data == expected[name], name
                inventory[name] = dict(bytes=len(data), sha256=digest(data))
        assert set(inventory) == allowed, set(inventory) ^ allowed
        return archive.read_bytes(), inventory


if __name__ == '__main__':
    if not unittest.TextTestRunner().run(unittest.defaultTestLoader.loadTestsFromTestCase(Admission)).wasSuccessful():
        raise SystemExit(1)
    archive, files = pack()
    assert (archive, files) == pack(), 'pack drift'
    print('Reproduced successor SHA-256:', digest(archive))
    assert digest(archive) == spec.private_pin(), 'Unexpected candidate archive'
    evidence = ROOT / 'evidence'
    evidence.mkdir(exist_ok=True)
    (evidence / 'candidate.tgz').write_bytes(archive)
    report = dict(sha256=digest(archive), packed=len(archive), installed=sum(x['bytes'] for x in files.values()))
    print(report)
    (evidence / 'pack.json').write_text(json.dumps(dict(**report, files=files), indent=2) + '\n')
