"""Boundaries of the second expansion. Never admits, publishes or edits the working tree."""
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from check import catalog, package_ids, read_json
import expansion as ex
import expansion_740 as second
import generate
from proposals import binding, git


class SecondExpansion(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        legacy = catalog()
        cls.inputs = dict(ex.snapshot())
        cls.old, _ = ex.registry(legacy, ex.assignments(legacy, cls.inputs), cls.inputs)
        cls.plan = second.assignments(cls.old, cls.inputs)
        # The proposal alone, whether or not evidence has been admitted beside it.
        for name in second.EVIDENCE:
            cls.inputs.pop(second.DIRECTORY / name, None)
        cls.registration = cls.inputs[second.DIRECTORY / 'subjects.jsonl']

    def setUp(self):
        pin = patch.object(second, 'RECEIPT', None)
        pin.start()
        self.addCleanup(pin.stop)

    def inspect(self, changes=(), **options):
        inputs = {**self.inputs, **dict(changes)}
        return second.inspect(self.old, {k: v for k, v in inputs.items() if v is not None}, **options)

    def path(self, family, key):
        return second.CONTRACT.parent / second.cell_path((family, key))

    def test_one_mask_index_covers_both(self):
        # The larger index replaces the first one, never drops its proposals.
        first = self.inspect()
        with patch.object(generate, 'inspect_tree', return_value=({}, first)) as tree, \
                patch.object(ex, 'verify_receipt'), patch('proposals.review_sources'), \
                patch.object(first, 'unchanged'), patch.object(second, 'extend') as extend, \
                patch.object(second, 'RECEIPT', 'pinned'):
            with self.assertRaises((AssertionError, KeyError)):
                generate.successor()
            tree.assert_called_once_with(masks=False)
            extend.assert_not_called()
        with patch('generate.audit') as audit:
            second.check_drawings({('solid', 'check'): []}, first, [('solid', 'check')])
            self.assertIn('solid/check', audit.call_args.args[1])
            self.assertEqual(len(audit.call_args.args[1]), 1001)

    def test_plan(self):
        self.assertEqual(self.plan.owners['fine-line', 'checkbox'], 'I081')
        self.assertEqual(self.plan.owners['prism', 'anchor'], 'I100')
        for owner in ('I080', 'I101'):
            with self.assertRaises(AssertionError):
                self.plan.owned(owner)
        path = second.DIRECTORY / 'assignments.txt'
        with self.assertRaisesRegex(AssertionError, 'assignment drift'):
            second.assignments(self.old, {path: self.inputs[path].replace(b'checkbox', b'tickbox1')})

    def test_registration(self):
        before = {key: list(row['near']) for key, row in self.old.items()}
        rows, _ = ex.register(self.old, self.plan, self.registration, second.IDENTITIES, second.BATCHES)
        self.assertEqual(len(rows), 740)
        self.assertIn('checkbox', rows['check']['near'])
        self.assertEqual(before, {key: row['near'] for key, row in self.old.items()})
        entries = ex.lines(self.registration)
        for change in (dict(id='check'), dict(batch='35'), dict(batch='36', near=['invalid']),
                       dict(prismSlot=6), dict(category='unknown'),
                       dict(aliases=dict(en=['only one'], ja=['一', '二']))):
            with self.subTest(change=change), self.assertRaises(AssertionError):
                ex.register(self.old, self.plan, ex.encode([entries[0] | change, *entries[1:]]),
                            None, second.BATCHES)
        with self.assertRaisesRegex(AssertionError, 'registration drift'):
            self.inspect({second.DIRECTORY / 'subjects.jsonl': self.registration + b'\n'})

    def test_drawings(self):
        proposal = self.inspect()
        self.assertEqual((len(proposal.subjects), len(proposal.cells)), (740, 1000))
        path = self.path('solid', 'checkbox')
        with self.assertRaisesRegex(AssertionError, '1 missing'):
            self.inspect({path: None})
        self.assertEqual(len(self.inspect({path: None}, partial=True).cells), 999)
        for stray in (path.parent / 'other.json', path.parent.parent / 'unknown/solid.json'):
            with self.assertRaisesRegex(AssertionError, 'unexpected'):
                self.inspect({stray: b'{}'})
        good = read_json(self.inputs[path])
        for bad in (dict(id='button'), dict(family='prism'), dict(origin='I082 other owner'),
                    dict(origin='I081 '), dict(author=' '), dict(license='pending'),
                    dict(nodes=[dict(kind='script')])):
            with self.subTest(change=bad), self.assertRaises(ValueError):
                self.inspect({path: ex.encode([good | bad])})

    def test_duplicates(self):
        proposal = self.inspect()
        solid = proposal.cells['solid', 'checkbox']
        with self.assertRaisesRegex(AssertionError, 'reused geometry'):
            second.check_drawings({('solid', 'check'): solid}, proposal)
        proposal.cells = {('solid', 'checkbox'): [dict(kind='circle', cx=12, cy=12, r=4, fill='ink')]}
        same_mask = [dict(kind='ellipse', cx=12, cy=12, rx=4, ry=4, fill='ink')]
        with self.assertRaisesRegex(ValueError, 'duplicate'):
            second.check_drawings({('solid', 'check'): same_mask}, proposal)

    def test_pending_never_ships(self):
        subjects, cells = {}, {}
        self.assertEqual(second.extend(subjects, cells, self.inputs), (subjects, cells))
        self.assertEqual(package_ids(), list(self.old))
        with self.assertRaisesRegex(AssertionError, 'HOLD'):
            second.verify_receipt(self.inspect())
        with self.assertRaisesRegex(AssertionError, 'unexpected'):
            self.inspect({second.DIRECTORY / 'receipt.json': b'{}'})

    def test_neighbours_are_bound(self):
        inputs = second.dependencies(self.inspect(), 'I097')
        self.assertIn('contract/expansion-740/staged/u-turn/solid.json', inputs)
        self.assertNotIn('contract/expansion-740/staged/cat/solid.json', inputs)

    def test_admission(self):
        # Synthetic reviews against a real commit of the real drawings, in a temporary repository.
        proposal = self.inspect()
        previous = {(f, k): [] for f in ex.FAMILIES for k in self.old}
        with tempfile.TemporaryDirectory() as tmp, patch('proposals.ROOT', Path(tmp)):
            for owner in proposal.group_hashes():
                for name, raw in second.dependencies(proposal, owner).items():
                    path = Path(tmp) / name
                    path.parent.mkdir(parents=True, exist_ok=True)
                    path.write_bytes(raw)
            git('init', '-q')
            git('add', 'contract')
            git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid',
                'commit', '-qm', 'temporary fixture')
            head = git('rev-parse', 'HEAD').strip()
            rows = [dict(owner=owner, head=head, reviewer='test', selectionSHA256=value,
                         inputsSHA256=binding(second.dependencies(proposal, owner)), evidenceSHA256='2' * 64,
                         code='accepted', pixels='accepted', rights='accepted')
                    for owner, value in proposal.group_hashes().items()]
            for change in (dict(rights='pending'), dict(owner='I082'), dict(selectionSHA256='0' * 64)):
                with self.assertRaises(AssertionError):
                    second.receipt(proposal, ex.encode([rows[0] | change, *rows[1:]]))
            author = next(iter(ex.lines(self.inputs[self.path('solid', 'checkbox')])))['author']
            for change in (dict(reviewer=author), dict(inputsSHA256='0' * 64), dict(head='0' * 40)):
                with self.subTest(change=change), self.assertRaises(Exception):
                    second.review_sources(proposal, ex.encode([rows[0] | change, *rows[1:]]))
            proofs = Path(tmp) / 'proofs'
            proofs.mkdir()
            with self.assertRaises(AssertionError):
                second.review_sources(proposal, ex.encode(rows), proofs)
            for row in rows:
                proof = ex.encode([{**row, 'commit': head, 'missing': 0, 'dirty': False}])
                (proofs / (row['owner'] + '.evidence')).write_bytes(proof)
                row['evidenceSHA256'] = ex.digest(proof)
            second.review_sources(proposal, ex.encode(rows), proofs)
            (proofs / 'I100.evidence').write_bytes(b'{}')
            with self.assertRaises(AssertionError):
                second.review_sources(proposal, ex.encode(rows), proofs)
            reviews = ex.encode(rows)
            receipt = second.receipt(proposal, reviews)
            evidence = {second.DIRECTORY / 'reviews.jsonl': reviews,
                        second.DIRECTORY / 'receipt.json': receipt,
                        second.DIRECTORY / 'selections.jsonl': proposal.inventory()}
            with patch.object(second, 'RECEIPT', ex.digest(receipt)), \
                    patch.object(second, 'check_drawings') as drawings, \
                    patch.object(ex.Proposal, 'unchanged'):
                subjects, cells = second.extend(self.old, previous, {**self.inputs, **evidence})
                self.assertEqual((len(subjects), len(cells)), (740, 7400))
                self.assertEqual(package_ids(), list(subjects))
                drawings.assert_called_once()
                for path in evidence:
                    with self.subTest(path=path.name), self.assertRaises((AssertionError, ValueError)):
                        second.extend(self.old, previous, {**self.inputs, **evidence, path: b'{}'})


if __name__ == '__main__':
    unittest.main()
