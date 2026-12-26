"""Exercise the successor boundaries without adding any drawings or authorizing a release."""
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from check import catalog, design, identity_digest, read_json
import expansion as ex
import generate
from proposals import art_diff, review_sources, sheet


def draft(plan):
    # Deliberately synthetic metadata held only in the test's temporary directory.
    rows = []
    for i, key in enumerate(sorted(plan.batches)):
        rows.append(dict(id=key, category='design', batch=plan.batches[key], prismSlot=i % 6,
                         near=['rocket'], compare='rocket', label=dict(en=key, ja=f'試験{i}'),
                         aliases=dict(en=['one', 'two'], ja=['一', '二'])))
    return rows


class Expansion(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.old = catalog()
        cls.plan = ex.assignments(cls.old)

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.directory = self.root / 'expansion'
        self.directory.mkdir()
        self.staged = self.root / 'staged'
        self.staged.mkdir()
        for name, row in self.old.items():
            if row['batch'] != '00':
                (self.staged / name).mkdir()
        (self.directory / 'assignments.txt').write_bytes(ex.source(ex.DIRECTORY / 'assignments.txt'))
        self.entries = draft(self.plan)
        raw = ex.encode(self.entries)
        (self.directory / 'subjects.jsonl').write_bytes(raw)
        rows, _ = ex.register(self.old, self.plan, raw, None)
        pins = patch.multiple(ex, DIRECTORY=self.directory, REGISTRATION=ex.digest(raw),
                              IDENTITIES_640=identity_digest(rows), RECEIPT=None)
        pins.start()
        self.addCleanup(pins.stop)

    def inspect(self, owner=None):
        return ex.inspect_proposals(self.old, self.plan, self.staged, owner)

    def test_plan(self):
        self.assertEqual(len(self.plan.owners), 4000)
        self.assertEqual(self.plan.owners['fine-line', 'align-top'], 'I001')
        self.assertEqual(self.plan.owners['prism', 'paw'], 'I080')
        self.assertEqual(set(self.plan.batches) & set(self.old), set())
        for owner in ('I000', 'I081', 'i001', 'I01'):
            with self.assertRaises(AssertionError):
                self.plan.owned(owner)
        paths = [ex.cell_path(p).as_posix() for p in self.plan.owned('I001')]
        ex.check_ownership(self.plan, 'I001', paths)
        for bad in [paths[:-1], paths + ['tools/check.py'], [*paths[1:], paths[1]]]:
            with self.assertRaises(AssertionError):
                ex.check_ownership(self.plan, 'I001', bad)
        with patch('proposals.git', return_value='\0'.join(paths) + '\0'):
            self.assertEqual(art_diff(self.plan, 'art/i001', '1'*40, '2'*40), 'I001')
            for branch in ('art/i002', 'other', 'art/I001'):
                with self.assertRaises(AssertionError):
                    art_diff(self.plan, branch, '1'*40, '2'*40)
        plan = self.directory / 'assignments.txt'
        plan.write_bytes(plan.read_bytes().replace(b'align-top', b'other-key'))
        with self.assertRaisesRegex(AssertionError, 'assignment drift'):
            ex.assignments(self.old)

    def test_registration(self):
        expanded, _ = ex.registry(self.old, self.plan)
        self.assertEqual(len(expanded), 640)
        self.assertIn('align-top', expanded['rocket']['near'])
        self.assertEqual(self.old, catalog())
        with self.assertRaises(AssertionError):
            ex.register(self.old, self.plan, ex.encode(self.entries[:-1]), None)
        for change in [dict(id='rocket'), dict(id='foreign'), dict(id=self.entries[1]['id']),
                       dict(prismSlot=True), dict(prismSlot=6), dict(batch='35'), dict(near=['invalid']),
                       dict(compare='play'), dict(compare='align-top', near=['align-top']),
                       dict(aliases=dict(en=['ONE', 'Ｏne'], ja=['一', '二']))]:
            with self.subTest(change=change), self.assertRaises(AssertionError):
                ex.register(self.old, self.plan, ex.encode([self.entries[0] | change, *self.entries[1:]]), None)
        with self.assertRaisesRegex(AssertionError, 'identity mapping'):
            ex.register(self.old, self.plan, ex.encode(self.entries), '0'*64)
        (self.directory / 'subjects.jsonl').write_bytes(ex.encode(self.entries) + b'\n')
        with self.assertRaisesRegex(AssertionError, 'registration drift'):
            self.inspect()

    def fixture(self):
        for i, (family, key) in enumerate(sorted(self.plan.owned('I001'))):
            nodes = [dict(kind='circle', cx=12, cy=12, r=2 + i / 8, fill='ink')]
            if family == 'duotone':
                nodes.append(dict(nodes[0], cx=15, opacity=.3))
            row = dict(id=key, family=family, author='unit test', origin='I001 synthetic test',
                       license='MIT', nodes=nodes)
            path = self.staged / key / (family + '.json')
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(ex.encode([row]))

    def test_partial(self):
        self.fixture()
        partial = self.inspect('I001')
        self.assertEqual(len(partial.cells), 50)
        with self.assertRaisesRegex(AssertionError, '50 missing'):
            self.inspect('I002')
        with self.assertRaisesRegex(AssertionError, '3950 missing'):
            partial.inventory()
        other = self.staged / 'ungroup/copper.json'
        other.write_bytes(ex.encode([dict(id='ungroup', family='copper', author='unit test',
                                         origin='I002 synthetic test', license='MIT',
                                         nodes=[dict(kind='circle', cx=x, cy=8, r=2, fill=color)
                                                for x, color in [(6, 'ink'), (18, 'spot')]])]))
        self.assertEqual(len(self.inspect('I001').cells), 51)
        with self.assertRaisesRegex(AssertionError, '49 missing'):
            self.inspect()
        other.unlink()
        # Missing even a single owned path fails both local and ordinary build intake.
        (self.staged / 'align-top/solid.json').unlink()
        for owner in (None, 'I001'):
            with self.assertRaisesRegex(AssertionError, '1 missing'):
                self.inspect(owner)

    def test_invalid_cells(self):
        self.fixture()
        path = self.staged / 'align-top/solid.json'
        good = read_json(path.read_bytes())
        for bad in [dict(id='align-bottom'), dict(family='prism'), dict(author=' '),
                    dict(origin='I002 other writer'), dict(origin='I001 '), dict(license='pending'),
                    dict(nodes=[dict(kind='script')]), dict(nodes=[dict(good['nodes'][0], fill='spot')]),
                    dict(nodes=[dict(good['nodes'][0], onload='x')])]:
            path.write_bytes(ex.encode([good | bad]))
            with self.subTest(change=bad), self.assertRaises(ValueError):
                self.inspect()
        path.write_bytes(ex.encode([good]).replace(b'"kind":', b'"kind":"x","kind":'))
        with self.assertRaisesRegex(ValueError, 'duplicate key'):
            self.inspect()
        path.write_bytes(ex.encode([good]))
        for name in ('other.json', 'solid.JSON', 'solid.json.bak', '.hidden'):
            stray = path.parent / name
            stray.touch()
            with self.assertRaises(AssertionError):
                self.inspect()
            stray.unlink()
        bad = self.staged / 'unknown'
        bad.symlink_to(path.parent)
        with self.assertRaisesRegex(AssertionError, 'unknown'):
            self.inspect()
        bad.unlink()
        path.unlink()
        path.symlink_to(path.parent / 'chisel.json')
        with self.assertRaises(ValueError):
            self.inspect()

    def test_proposals_never_select_themselves(self):
        self.fixture()
        proposal = self.inspect()
        historical = {('solid', 'rocket'): ['historical']}
        with patch.object(generate, 'inspect_tree', return_value=(historical, proposal)):
            self.assertIs(generate.admit(self.old), historical)
            with self.assertRaisesRegex(AssertionError, 'HOLD'):
                generate.successor()
        (self.directory / 'receipt.json').write_bytes(b'{}')
        with self.assertRaisesRegex(AssertionError, 'unexpected'):
            self.inspect()

    def test_style_and_geometry(self):
        dot = dict(kind='circle', cx=12, cy=12, r=4, fill='ink')
        for family in ('pixel', 'reverse', 'duotone', 'folded', 'copper', 'prism'):
            with self.subTest(family=family), self.assertRaises(AssertionError):
                ex.signature([dot], family)
        with self.assertRaisesRegex(AssertionError, 'reused geometry'):
            ex.check_geometry({('solid', 'rocket'): [dot]},
                              {('prism', 'align-top'): [dict(dot, fill='hue', opacity=.5)]})
        with self.assertRaises(subprocess.CalledProcessError):
            generate.audit({'pixel/invalid': generate.svg([dot])}, ['pixel/invalid'])

    def test_masks_and_sheets(self):
        self.fixture()
        proposal = self.inspect()
        dot = proposal.cells['solid', 'align-top'][0]
        for bad in [dot, dict(dot, cx=0), dict(dot, cx=dot['r'])]:
            with self.assertRaises(subprocess.CalledProcessError):
                generate.audit({'solid/rocket': generate.svg([dot]), 'solid/align-top': generate.svg([bad])})
        references = {(f, 'rocket'): nodes for (f, _), nodes in proposal.cells.items()}
        proposal.comparisons['align-top'] = 'paw'
        sheet('I001', references, proposal, design(), self.root)
        report = read_json((self.root / 'review.json').read_bytes())
        self.assertEqual(report['missing'], 5)
        self.assertEqual(len(report['comparisons']), 50)
        self.assertEqual(len(list(self.root.glob('*.png'))), 48)
        self.assertTrue(all(v['384']['gutter'] > 0 for v in report['measurements'].values()))
        self.assertTrue((self.root / 'dark-color-96-2x.png').read_bytes().startswith(b'\x89PNG'))

    def test_review_sources(self):
        # Use real Git objects for a read-only check of the evidence binding.
        paths = [('solid', k) for k, r in self.old.items() if r['batch'] == '01']
        review = self.root / 'review.jsonl'
        proof = self.root / 'I001.evidence'
        proof.write_bytes(b'temporary evidence')
        row = dict(owner='I001', head='HEAD', evidenceSHA256=ex.digest(proof.read_bytes()),
                   reviewer='test reviewer')
        review.write_bytes(ex.encode([row]))
        with patch.object(self.plan, 'owned', return_value=paths):
            review_sources(self.plan, review)
            proof.write_bytes(b'drift')
            with self.assertRaises(AssertionError):
                review_sources(self.plan, review)

    def test_full_ledger(self):
        # Only synthetic hashes, never actual artwork, reviews or a persistent receipt.
        proposal = self.inspect()
        for (family, key), owner in sorted(self.plan.owners.items()):
            proposal.cells[family, key] = []
            proposal.selections.append(dict(family=family, id=key, batch=self.plan.batches[key],
                                            owner=owner, source='staged', sha256=ex.digest((family + key).encode())))
        reviews = [dict(owner=owner, head='1'*40, reviewer='test', selectionSHA256=value,
                        evidenceSHA256='2'*64, code='accepted', pixels='accepted', rights='accepted')
                   for owner, value in proposal.group_hashes().items()]
        for change in [dict(rights='pending'), dict(owner='I002'), dict(selectionSHA256='0'*64)]:
            with self.assertRaises(AssertionError):
                ex.receipt(proposal, ex.encode([reviews[0] | change, *reviews[1:]]))
        raw = ex.encode(reviews)
        receipt = ex.receipt(proposal, raw)
        (self.directory / 'reviews.jsonl').write_bytes(raw)
        (self.directory / 'receipt.json').write_bytes(receipt)
        ledger = self.directory / 'selections.jsonl'
        ledger.write_bytes(proposal.inventory())
        with patch.object(ex, 'RECEIPT', ex.digest(receipt)):
            ex.verify_receipt(proposal)
            for bad in (proposal.selections[1:], proposal.selections + proposal.selections[:1],
                        [proposal.selections[1], *proposal.selections[1:]]):
                ledger.write_bytes(ex.encode(bad))
                with self.assertRaisesRegex(AssertionError, 'selection drift'):
                    ex.verify_receipt(proposal)
            ledger.write_bytes(proposal.inventory())
            (self.directory / 'receipt.json').write_bytes(receipt + b'\n')
            with self.assertRaisesRegex(AssertionError, 'receipt drift'):
                ex.verify_receipt(proposal)


if __name__ == '__main__':
    unittest.main()
