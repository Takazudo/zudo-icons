"""Rehearsal fixtures use local reports and no remote services."""
from pathlib import Path
import unittest
from unittest.mock import patch

import release as r


class Rehearsal(unittest.TestCase):
    def setUp(self):
        path = r.ROOT / 'seed.tgz'
        self.data = path.read_bytes()
        self.files, self.manifest = r.inventory(path)
        self.reports = {k: r.parse((r.ROOT / f'{k}.json').read_bytes()) for k in r.REPORTS}

    def validate(self):
        return r.validate(self.files, self.manifest, self.reports, self.data)

    @patch.object(r.subprocess, 'check_output', return_value='a' * 40)
    @patch.object(r.subprocess, 'run')
    def test_rehearsal(self, run, head):
        receipt = r.receipt()
        self.assertEqual(receipt['source'], 'a' * 40)
        self.assertEqual(receipt['integrity'], self.validate())
        self.assertEqual(set(receipt['reports']), set(r.REPORTS))
        run.assert_called_once_with(['git', 'diff', '--exit-code', 'HEAD'], check=True)
        head.assert_called_once_with(['git', 'rev-parse', 'HEAD'], text=True)

    def test_stable_rejected(self):
        self.manifest.update(version='0.1.0', private=False)
        with self.assertRaisesRegex(ValueError, 'private seed'):
            self.validate()

    def test_missing_declaration(self):
        name = next(k for k in self.files if '/icons/' in k and k.endswith('.d.ts'))
        self.files.pop(name)
        self.manifest['files'].remove(name)
        with self.assertRaisesRegex(ValueError, 'seed parity'):
            self.validate()

    def test_ambiguous_report(self):
        with self.assertRaisesRegex(ValueError, 'ambiguous'):
            r.parse('{"size":1,"size":1}')

    def test_changed_dry_run(self):
        self.reports['dry-run']['integrity'] = 'sha512-invalid'
        with self.assertRaisesRegex(ValueError, 'dry run'):
            self.validate()

    def test_incomplete_install(self):
        self.reports['imports'].pop()
        with self.assertRaisesRegex(ValueError, 'installed exports'):
            self.validate()

    def test_changed_pack(self):
        self.reports['pack']['installed'] += 1
        with self.assertRaisesRegex(ValueError, 'pack mismatch'):
            self.validate()

    def test_no_release_workflow(self):
        self.assertFalse(Path('.github/workflows/release.yml').exists())
        workflow = Path('.github/workflows/contract.yml').read_text()
        for forbidden in ('workflow_dispatch', 'id-token:', ': write', 'environment:'):
            self.assertNotIn(forbidden, workflow)
        self.assertEqual([line.strip() for line in workflow.splitlines() if 'npm publish' in line],
                         ['run: npm publish ./evidence/seed.tgz --offline --ignore-scripts '
                          '--dry-run --tag latest --access public --json > evidence/dry-run.json'])


if __name__ == '__main__':
    unittest.main()
