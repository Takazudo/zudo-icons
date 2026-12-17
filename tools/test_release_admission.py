"""Exercise offline rejection cases without registry or GitHub access."""
import unittest
from pathlib import Path
from rehearse_release import VERSION, check, parse, recovery


class Admission(unittest.TestCase):
    def test_registry(self):
        exact = dict(version=VERSION, latest=VERSION, source='a'*40,
                     workflow='fixture.yml', integrity='sha512-fixture')
        self.assertEqual(recovery('absent', exact, False), 'rehearsal-only')
        self.assertEqual(recovery(exact, exact, True), 'independent-readback-required')
        for observed in ('timeout', 'absent', None, {}, '404', 'partial'):
            self.assertEqual(recovery(observed, exact, True), 'hold')
        for key in exact:
            self.assertEqual(recovery(dict(exact, **{key: 'other'}), exact, True), 'hold')

    def test_bad_archive(self):
        with self.assertRaisesRegex(ValueError, 'stable digest'):
            check(Path('evidence/candidate.tgz'), {}, {})

    def test_ambiguous(self):
        with self.assertRaises(ValueError):
            parse('{"version":"0.1.0","version":"0.1.0"}')


if __name__ == '__main__':
    unittest.main()
