"""Exercise offline rejection cases without registry or GitHub access."""
import io
import tarfile
import unittest
import tempfile
from unittest.mock import patch
import rehearse_release as rehearsal
import release_spec as spec
from check import package_paths
from pathlib import Path
from rehearse_release import check, parse


class Admission(unittest.TestCase):
    def test_dry_fields(self):
        report = dict(id='@takazudo/zudo-icons@0.1.0', name='@takazudo/zudo-icons',
                      version='0.1.0', size=3, unpackedSize=9,
                      shasum='a9993e364706816aba3e25717850c26c9cd0d89d', integrity='sri',
                      filename='takazudo-zudo-icons-0.1.0.tgz', bundled=[], entryCount=1,
                      files=[dict(path='LICENSE', size=9, mode=0o644)])
        args = (b'abc', {'LICENSE': {'bytes': 9}}, {'LICENSE': 0o644}, 'sri', '0.1.0')
        rehearsal.validate_dry(report, *args)
        for field, value in dict(id='other', shasum='0'*40, entryCount=2,
                                 bundled=['extra'], filename='other.tgz',
                                 files=[dict(report['files'][0], mode=0o755)]).items():
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, 'dry-run drift'):
                rehearsal.validate_dry(dict(report, **{field: value}), *args)

    def test_rejected_attempt(self):
        with tempfile.TemporaryDirectory() as directory, patch.object(
                rehearsal, 'OUT', Path(directory)), patch('sys.argv', ['script', '--version', 'wrong']):
            old = Path(directory) / 'attempt-old'
            old.mkdir()
            receipt = old / 'receipt.json'
            receipt.write_text('previous success')
            with patch.object(spec, 'target', return_value=spec.load('0.2.0')), \
                    self.assertRaisesRegex(ValueError, 'expected --version'):
                rehearsal.main()
            fresh, = set(Path(directory).iterdir()) - {old}
            self.assertFalse((fresh / 'receipt.json').exists())
            self.assertEqual(receipt.read_text(), 'previous success')

    def test_bad_archive(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'invalid.tgz'
            path.write_bytes(b'invalid archive')
            with self.assertRaisesRegex(ValueError, 'stable digest'):
                check(path, {}, {}, spec.load('0.1.0'))

    def test_no_historical_fallback(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(spec, 'PRIVATE', Path(tmp) / 'absent'):
            with self.assertRaisesRegex(ValueError, 'HOLD'):
                spec.target()
        self.assertEqual(spec.UNDATED.read_text(), spec.load('0.3.0').candidate + '\n')
        self.assertEqual(spec.DATED.read_text(), spec.load('0.4.0').candidate + '\n')
        self.assertEqual([spec.subject_count(spec.load(v).candidate) for v in ('0.2.0', '0.3.0', '0.4.0')],
                         [240, 640, 640])
        self.assertEqual(spec.subject_count('0' * 64), 740)
        for old in (spec.I06, spec.UNDATED, spec.DATED):
            with patch.object(spec, 'PRIVATE', old), self.assertRaisesRegex(ValueError, 'historical candidate'):
                spec.target()

    def test_archive_paths(self):
        release = spec.target(pin='0' * 64)
        with tempfile.TemporaryDirectory() as directory:
            def archive(names):
                path = Path(directory) / 'package.tgz'
                with tarfile.open(path, 'w:gz') as tar:
                    for name in sorted(names):
                        data = b'{"name": "other"}'
                        info = tarfile.TarInfo('package/' + name)
                        info.size = len(data)
                        tar.addfile(info, io.BytesIO(data))
                files, _ = rehearsal.inventory(path)
                changed = dict.fromkeys(('package.json', 'README.md'))
                return path, {**files, **changed}
            paths = package_paths()
            # The exact path set reaches the later metadata comparison.
            with self.assertRaisesRegex(ValueError, 'metadata'):
                check(*archive(paths), {}, release)
            for names in (paths | {'stray.js'}, paths - {'styles/pixel/icons/rocket.svg'}):
                with self.assertRaisesRegex(ValueError, 'inventory drift'):
                    check(*archive(names), {}, release)

    def test_ambiguous(self):
        with self.assertRaises(ValueError):
            parse('{"version":"0.1.0","version":"0.1.0"}')


if __name__ == '__main__':
    unittest.main()
