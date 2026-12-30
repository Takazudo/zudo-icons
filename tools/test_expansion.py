"""Exercise the successor boundaries without adding any drawings or authorizing a release."""
from pathlib import Path
import shutil
import sys
import subprocess
import tempfile
import unittest
from unittest.mock import patch

from check import catalog, design, identity_digest, read_json
import expansion as ex
import expansion_740
import generate
from proposals import art_diff, binding, check_commit, dependencies, git, review_sources, reviewed_receipt, sheet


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
        plan = self.directory / 'assignments.txt'
        plan.write_bytes(plan.read_bytes().replace(b'align-top', b'other-key'))
        with self.assertRaisesRegex(AssertionError, 'assignment drift'):
            ex.assignments(self.old)

    def test_art_pr_commits(self):
        repo = self.root / 'repo'
        repo.mkdir()
        root = patch('proposals.ROOT', repo)
        root.start()
        self.addCleanup(root.stop)
        git('init', '-q')
        shutil.copytree(self.directory, repo / 'contract/expansion')
        paths = sorted(ex.cell_path(p).as_posix() for p in self.plan.owned('I001'))
        legacy = {(family, key) for key, row in self.old.items() if row['batch'] != '00'
                  for family in ex.FAMILIES}
        for pair in legacy | set(self.plan.owners):
            path = repo / ex.cell_path(pair)
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text('original')
        git('add', 'contract')

        blob = git('hash-object', '-w', 'contract/expansion/assignments.txt').strip()

        def commit(parent=None, edits=None, tree=None):
            if parent:
                git('read-tree', tree or parent)
            for name, mode in (edits or {}).items():
                if mode is None:
                    git('update-index', '--force-remove', name)
                else:
                    git('update-index', '--add', '--cacheinfo', mode, blob, name)
            return git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid',
                       'commit-tree', git('write-tree').strip(), '-m', 'fixture',
                       *(['-p', parent] if parent else [])).strip()

        base = commit()
        regular = '100644'
        branch = 'art/i001-final-contrast'
        edit = {paths[0]: regular}
        head = commit(base, edit)
        self.assertEqual(art_diff(self.plan, branch, base, head), 'I001')
        self.assertIsNone(art_diff(self.plan, 'tools', base, commit(base, {'README.md': regular})))
        missing = commit(base, dict.fromkeys(paths))
        full = commit(missing, dict.fromkeys(paths, regular))
        self.assertEqual(art_diff(self.plan, 'art/i001', missing, full), 'I001')

        def reject(tip, name=branch, target=base):
            with self.subTest(name=name, target=target, tip=tip), self.assertRaises(AssertionError):
                art_diff(self.plan, name, target, tip)

        for name in ('art/i002-final-contrast', 'art/i081-final-contrast', 'art/i001', 'tools',
                     'art/I001-final-contrast', 'art/i01-final-contrast', branch + '-extra'):
            reject(head, name)
        for name in ('art/i002', 'other', 'art/I001'):
            reject(full, name, missing)
        reject(head, target=commit(base, {'contract/expansion/receipt.json': regular}))
        reject(base)
        reject(full, target=missing)
        reject(git('rev-parse', head + '^{tree}').strip())
        reject(blob)
        reject('HEAD')
        with self.assertRaises(subprocess.CalledProcessError):
            art_diff(self.plan, branch, base, '0' * 40)
        reject(head, target=blob)
        with patch.object(ex, 'RECEIPT', 'a' * 64):
            reject(head)
        all_changed = commit(base, dict.fromkeys(paths, regular))
        reject(all_changed)
        reject(all_changed, 'art/i001')
        other = ex.cell_path(next(iter(self.plan.owned('I002')))).as_posix()
        for extra in ('README.md', 'contract/expansion/receipt.json', 'contract/subjects.jsonl',
                      ex.cell_path(next(iter(legacy))).as_posix(), other):
            reject(commit(base, {**edit, extra: regular}))
        new = 'contract/staged/unknown/prism.json'
        for edits in ({paths[0]: None}, {paths[0]: '120000'}, {paths[0]: '100755'},
                      {new: regular}, {paths[0]: None, new: regular}, {**edit, other: None}):
            reject(commit(base, edits))
        for defect in ({other: None}, {other: '120000'}, {new: regular},
                       {other: None, new: regular}, {'contract/expansion/receipt.json': regular},
                       {'contract/expansion/subjects.jsonl': None}):
            incomplete = commit(base, defect)
            tip = commit(incomplete, edit)
            reject(tip, target=incomplete)
            # Even if the target has since restored the full tree, their merge base lacks it.
            reject(tip, target=commit(incomplete, tree=base))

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
        with self.assertRaisesRegex(AssertionError, 'solid.json'):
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

    def test_source_swap(self):
        self.fixture()
        record = ex.record

        def swap(path, *args):
            row = record(path, *args)
            path.write_bytes(b'{}')
            return row

        with patch.object(ex, 'record', swap), self.assertRaisesRegex(AssertionError, 'source drift'):
            self.inspect()

    def test_review_sources(self):
        self.fixture()
        proposal = self.inspect()
        proposal.inputs = dict(proposal.inputs)
        proposal.inputs.update(ex.snapshot())
        for path in self.staged.glob('*/*.json'):
            proposal.inputs[ex.CONTRACT / path.relative_to(self.root)] = path.read_bytes()
        proposal.inputs[ex.CONTRACT / 'expansion/subjects.jsonl'] = ex.source(self.directory / 'subjects.jsonl')
        proposal.comparisons['align-top'] = 'paw'
        with self.assertRaisesRegex(AssertionError, 'missing-new-comparator'):
            dependencies(proposal, 'I001')
        for family, _ in self.plan.owned('I001'):
            proposal.cells[family, 'paw'] = []
            proposal.inputs[ex.CONTRACT / 'staged/paw' / (family + '.json')] = b'peer'
        inputs = dependencies(proposal, 'I001')
        registration = 'contract/expansion/subjects.jsonl'
        peer = 'contract/staged/paw/solid.json'
        seed = 'contract/originals/solid.jsonl'
        repo = self.root / 'repo'
        repo.mkdir()
        with patch('proposals.ROOT', repo):
            git('init', '-q')
            for name, raw in inputs.items():
                path = repo / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(raw)
            def commit():
                git('add', 'contract')
                git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid',
                    'commit', '-qm', 'temporary fixture')
                return git('rev-parse', 'HEAD').strip()

            head = commit()
            check_commit(head, inputs)
            with self.assertRaisesRegex(AssertionError, 'requires a commit'):
                check_commit(git('rev-parse', 'HEAD^{tree}').strip(), inputs)
            for name in (registration, peer, seed):
                with self.subTest(name=name):
                    check_commit(head, inputs)
                    with self.assertRaisesRegex(AssertionError, 'stale review input'):
                        check_commit(head, inputs | {name: b'drift'})
                    (repo / name).unlink()
                    with self.assertRaisesRegex(AssertionError, name):
                        check_commit(commit(), inputs)
                    (repo / name).write_bytes(inputs[name])

            proof = self.root / 'I001.evidence'
            report = dict(owner='I001', reviewer='fixture reviewer', commit=head, inputsSHA256=binding(inputs),
                          selectionSHA256=proposal.group_hashes()['I001'], dirty=False, missing=0,
                          code='test only', pixels='test only', rights='test only')
            def reviews():
                return ex.encode([dict(owner='I001', reviewer=report['reviewer'], head=head,
                                       inputsSHA256=binding(inputs), selectionSHA256=report['selectionSHA256'],
                                       evidenceSHA256=ex.digest(proof.read_bytes()))])
            proof.write_bytes(ex.encode([report]))
            review_sources(proposal, reviews(), self.root)
            for change in (dict(missing=1), dict(dirty=True), dict(inputsSHA256='0'*64)):
                proof.write_bytes(ex.encode([report | change]))
                with self.assertRaises(AssertionError):
                    review_sources(proposal, reviews(), self.root)

    def test_review_swap(self):
        path = self.root / 'reviews.jsonl'
        original = b'original'
        path.write_bytes(original)
        proposal = self.inspect()

        def swap(_, raw):
            self.assertEqual(raw, original)
            path.write_bytes(b'replacement')
            return b'fixture'

        with patch.object(proposal, 'unchanged'), patch.object(ex, 'receipt', swap), patch('proposals.review_sources', return_value={}) as verify:
            with self.assertRaisesRegex(AssertionError, 'review source drift'):
                reviewed_receipt(proposal, path)
            verify.assert_called_once_with(proposal, original, self.root)

    def test_full_scale(self):
        # Never inherit proposed artwork, reviews or pins from the working tree.
        source = ex.CONTRACT.parent
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / '.scale-fixture').touch()
            shutil.copytree(source / 'tools', root / 'tools', ignore=shutil.ignore_patterns('__pycache__'))
            (root / 'node_modules').symlink_to(source / 'node_modules', target_is_directory=True)
            contract = root / 'contract'
            shutil.copytree(ex.CONTRACT, contract, ignore=shutil.ignore_patterns('staged', 'expansion'))
            (contract / 'expansion').mkdir()
            shutil.copyfile(ex.CONTRACT / 'expansion/assignments.txt', contract / 'expansion/assignments.txt')
            for key, row in self.old.items():
                if row['batch'] != '00':
                    shutil.copytree(ex.CONTRACT / 'staged' / key, contract / 'staged' / key)
            subprocess.run([sys.executable, '-B', 'tools/test_scale.py'], cwd=root, check=True, timeout=300)

    def test_successor_uses_captured_sources(self):
        # A complete synthetic ledger and real Git commit. Only the drawing inspection
        # is substituted. Admission still checks the exact Git blobs for all 80 owners.
        for name in ('i06/receipt.json', 'i06/selections.jsonl', 'subjects.jsonl',
                     'design.json', 'promotions.jsonl', 'candidates.jsonl',
                     *(f'originals/{f}.jsonl' for f in ex.FAMILIES)):
            path = self.root / name
            path.parent.mkdir(exist_ok=True)
            path.write_bytes(ex.source(ex.CONTRACT / name))
        proposal = self.inspect()
        for (family, key), owner in sorted(self.plan.owners.items()):
            path = self.staged / key / (family + '.json')
            path.parent.mkdir(exist_ok=True)
            raw = ex.encode([dict(author='test fixture', id=key, family=family)])
            path.write_bytes(raw)
            proposal.cells[family, key] = []
            proposal.selections.append(dict(family=family, id=key, batch=self.plan.batches[key],
                                            owner=owner, source='staged', sha256=ex.digest(raw)))
        legacy = {(family, key): [] for family in ex.FAMILIES for key in self.old}
        with tempfile.TemporaryDirectory() as tmp, patch('proposals.ROOT', Path(tmp)), \
                patch.object(ex, 'CONTRACT', self.root), patch.object(expansion_740, 'RECEIPT', None), \
                patch.object(generate, 'inspect_tree', return_value=(legacy, proposal)):
            shutil.copytree(self.root, Path(tmp) / 'contract')
            git('init', '-q')
            git('add', 'contract')
            git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid',
                'commit', '-qm', 'temporary snapshot test')
            head = git('rev-parse', 'HEAD').strip()
            proposal.inputs = ex.snapshot(self.root)
            reviews = ex.encode([dict(owner=owner, head=head, reviewer='test', selectionSHA256=value,
                                      inputsSHA256=binding(dependencies(proposal, owner)),
                                      evidenceSHA256='2'*64, code='accepted', pixels='accepted', rights='accepted')
                                 for owner, value in proposal.group_hashes().items()])
            receipt = ex.receipt(proposal, reviews)
            (self.directory / 'reviews.jsonl').write_bytes(reviews)
            (self.directory / 'receipt.json').write_bytes(receipt)
            (self.directory / 'selections.jsonl').write_bytes(proposal.inventory())
            with patch.object(ex, 'RECEIPT', ex.digest(receipt)):
                proposal.inputs = ex.snapshot(self.root)
                subjects, cells = generate.successor()
                self.assertEqual((len(subjects), len(cells)), (640, 6400))
                read = Path.read_bytes
                for name in ('expansion/selections.jsonl', 'expansion/receipt.json',
                             'expansion/reviews.jsonl', 'i06/receipt.json', 'i06/selections.jsonl'):
                    target = self.root / name
                    valid = read(target)
                    invalid = b'' if name.endswith('reviews.jsonl') else b'invalid'

                    def transient(path):
                        if path != target:
                            return read(path)
                        path.write_bytes(valid)
                        try:
                            return read(path)
                        finally:
                            path.write_bytes(invalid)

                    with self.subTest(name=name):
                        target.write_bytes(invalid)
                        proposal.inputs = ex.snapshot(self.root)
                        with patch.object(Path, 'read_bytes', transient):
                            with self.assertRaisesRegex(AssertionError, "selection drift|receipt drift|expected exactly 80"):
                                ex.verify_receipt(proposal)
                            with self.assertRaisesRegex(AssertionError, "selection drift|receipt drift|expected exactly 80"):
                                generate.successor()
                        proposal.unchanged()
                    target.write_bytes(valid)
                proposal.inputs = ex.snapshot(self.root)
                with patch.object(Path, 'read_bytes', side_effect=AssertionError('unexpected disk read')):
                    self.assertEqual(ex.receipt(proposal, reviews), receipt)
                    ex.verify_receipt(proposal)

    def test_full_ledger(self):
        # Only synthetic hashes, never actual artwork, reviews or a persistent receipt.
        (self.root / 'i06').mkdir()
        for name in ('receipt.json', 'selections.jsonl'):
            shutil.copyfile(ex.CONTRACT / 'i06' / name, self.root / 'i06' / name)
        proposal = self.inspect()
        for (family, key), owner in sorted(self.plan.owners.items()):
            proposal.cells[family, key] = []
            proposal.selections.append(dict(family=family, id=key, batch=self.plan.batches[key],
                                            owner=owner, source='staged', sha256=ex.digest((family + key).encode())))
        reviews = [dict(owner=owner, head='1'*40, inputsSHA256='3'*64, reviewer='test', selectionSHA256=value,
                        evidenceSHA256='2'*64, code='accepted', pixels='accepted', rights='accepted')
                   for owner, value in proposal.group_hashes().items()]
        for change in [dict(inputsSHA256=''), dict(rights='pending'), dict(owner='I002'), dict(selectionSHA256='0'*64)]:
            with self.assertRaises(AssertionError):
                ex.receipt(proposal, ex.encode([reviews[0] | change, *reviews[1:]]))
        raw = ex.encode(reviews)
        receipt = ex.receipt(proposal, raw)
        (self.directory / 'reviews.jsonl').write_bytes(raw)
        (self.directory / 'receipt.json').write_bytes(receipt)
        ledger = self.directory / 'selections.jsonl'
        ledger.write_bytes(proposal.inventory())
        with patch.object(ex, 'RECEIPT', ex.digest(receipt)):
            proposal.inputs = ex.snapshot(self.root)
            ex.verify_receipt(proposal)
            for bad in (proposal.selections[1:], proposal.selections + proposal.selections[:1],
                        [proposal.selections[1], *proposal.selections[1:]]):
                ledger.write_bytes(ex.encode(bad))
                proposal.inputs = ex.snapshot(self.root)
                with self.assertRaisesRegex(AssertionError, 'selection drift'):
                    ex.verify_receipt(proposal)
            ledger.write_bytes(proposal.inventory())
            (self.directory / 'receipt.json').write_bytes(receipt + b'\n')
            proposal.inputs = ex.snapshot(self.root)
            with self.assertRaisesRegex(AssertionError, 'receipt drift'):
                ex.verify_receipt(proposal)


if __name__ == '__main__':
    unittest.main()
