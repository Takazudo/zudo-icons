"""Exercise offline rejection cases without registry or GitHub access."""
import unittest
import tempfile
from unittest.mock import patch
import rehearse_release as rehearsal
from pathlib import Path
from rehearse_release import check, parse


class Admission(unittest.TestCase):
    def test_dry_fields(self):
        report = dict(id='@takazudo/zudo-icons@0.1.0', name='@takazudo/zudo-icons',
                      version='0.1.0', size=3, unpackedSize=9,
                      shasum='a9993e364706816aba3e25717850c26c9cd0d89d', integrity='sri',
                      filename='takazudo-zudo-icons-0.1.0.tgz', bundled=[], entryCount=1,
                      files=[dict(path='LICENSE', size=9, mode=0o644)])
        args = (b'abc', {'LICENSE': {'bytes': 9}}, {'LICENSE': 0o644}, 'sri')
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
            with self.assertRaisesRegex(ValueError, 'expected --version'):
                rehearsal.main()
            fresh, = set(Path(directory).iterdir()) - {old}
            self.assertFalse((fresh / 'receipt.json').exists())
            self.assertEqual(receipt.read_text(), 'previous success')

    def test_bad_archive(self):
        with self.assertRaisesRegex(ValueError, 'stable digest'):
            check(Path('evidence/candidate.tgz'), {}, {})

    def test_ambiguous(self):
        with self.assertRaises(ValueError):
            parse('{"version":"0.1.0","version":"0.1.0"}')


if __name__ == '__main__':
    unittest.main()
