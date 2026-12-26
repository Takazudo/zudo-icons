"""Read-only proposal checks. The only written files are ignored review evidence."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import subprocess
import tempfile

from check import ROOT, catalog, design, identity_digest
import expansion as ex
from generate import inspect_tree, successor, svg


def git(*args):
    return subprocess.check_output(['git', '--no-replace-objects', *args], cwd=ROOT).decode()


def correction_inventory(plan, start, base, head):
    assert ex.RECEIPT is None, 'corrections closed after admission'
    registration = {'contract/expansion/assignments.txt': ex.PLAN,
                    'contract/expansion/subjects.jsonl': ex.REGISTRATION}
    proposed = {ex.cell_path(pair).as_posix() for pair in plan.owners}
    assert len(proposed) == 4000
    legacy = {ex.cell_path((family, key)).as_posix()
              for key, row in catalog().items() if row['batch'] != '00'
              for family in ex.FAMILIES}
    expected = proposed | legacy | set(registration)
    for commit in dict.fromkeys((start, base, head)):
        tree = git('ls-tree', '-r', '-z', commit, '--', 'contract/staged', 'contract/expansion')
        actual = set()
        for entry in tree.split('\0')[:-1]:
            meta, path = entry.split('\t', 1)
            assert meta.startswith('100644 blob '), path
            actual.add(path)
        ex.require_set(expected, actual)
        for path, pin in registration.items():
            assert ex.digest(git('show', f'{commit}:{path}').encode()) == pin, path


def art_diff(plan, branch, base, head):
    assert re.fullmatch('[a-f0-9]{40}', base) and re.fullmatch('[a-f0-9]{40}', head)
    for commit in (base, head):
        assert git('cat-file', '-t', commit).strip() == 'commit', 'expected commit'
    start, = git('merge-base', '--all', base, head).splitlines()
    diff = git('diff', '--name-status', '--no-renames', '-z', start, head, '--').split('\0')[:-1]
    statuses, changed = diff[::2], diff[1::2]
    correction = re.fullmatch('art/(i[0-9]{3})-final-contrast', branch)
    if correction:
        owner = correction[1].upper()
        owned = {ex.cell_path(pair).as_posix() for pair in plan.owned(owner)}
        assert changed and set(changed) < owned, 'expected 1–49 owned paths only'
        assert set(statuses) == {'M'}, 'corrections must modify existing files'
        correction_inventory(plan, start, base, head)
        return owner
    if branch.startswith('art/') or any(p.startswith('contract/staged/') for p in changed):
        assert re.fullmatch('art/i[0-9]{3}', branch), 'expected art/iNNN'
        owner = branch[4:].upper()
        ex.check_ownership(plan, owner, changed)
        assert set(statuses) == {'A'}, 'expected 50 additions'
        return owner


def dependencies(proposal, owner):
    """Resolve the actual selected legacy sources, including seed overrides."""
    paths = {'design.json', 'subjects.jsonl', 'expansion/assignments.txt',
             'expansion/subjects.jsonl', 'i06/receipt.json', 'i06/selections.jsonl',
             'promotions.jsonl'}
    selected = {(r['family'], r['id']): r['source']
                for r in ex.lines(proposal.inputs[ex.CONTRACT / 'i06/selections.jsonl'])}
    for family, key in proposal.plan.owned(owner):
        paths.add(f'staged/{key}/{family}.json')
        peer = proposal.comparisons[key]
        if peer in proposal.plan.batches:
            assert (family, peer) in proposal.cells, 'missing-new-comparator'
            choice = 'staged'
        else:
            choice = selected[family, peer]
        paths.add({'staged': f'staged/{peer}/{family}.json', 'candidate': 'candidates.jsonl',
                   'original': f'originals/{family}.jsonl', 'NEW-A': 'i06/NEW-A.json'}[choice])
    return {'contract/' + path: proposal.inputs[ex.CONTRACT / path] for path in sorted(paths)}


def binding(inputs):
    return ex.digest(ex.encode([[name, ex.digest(data)] for name, data in sorted(inputs.items())]))


def check_commit(head, inputs):
    assert re.fullmatch('[0-9a-f]{40}', head)
    assert git('cat-file', '-t', head).strip() == 'commit', 'review requires a commit'
    tree = git('ls-tree', '-r', '-z', head, '--', *inputs)
    actual = {}
    for line in tree.split('\0')[:-1]:
        meta, name = line.split('\t', 1)
        actual[name] = meta
    for name, raw in inputs.items():
        blob = hashlib.sha1(f'blob {len(raw)}\0'.encode() + raw).hexdigest()
        assert actual.get(name) == '100644 blob ' + blob, f'missing or stale review input {name}'


def review_sources(proposal, reviews, directory=None):
    proofs = {}
    for review in ex.lines(reviews):
        owner = review['owner']
        inputs = dependencies(proposal, owner)
        check_commit(review['head'], inputs)
        assert review['inputsSHA256'] == binding(inputs), owner
        for pair in proposal.plan.owned(owner):
            author = ex.read_json(inputs[ex.cell_path(pair).as_posix()])['author']
            assert author.strip().casefold() != review['reviewer'].strip().casefold(), owner
        if directory is not None:
            path = directory / (owner + '.evidence')
            raw = proofs[path] = ex.source(path)
            assert ex.digest(raw) == review['evidenceSHA256'], owner
            proof = ex.read_json(raw)
            assert type(proof['missing']) is int and proof['missing'] == 0 and proof['dirty'] is False
            assert proof['commit'] == review['head']
            for field in ('owner', 'selectionSHA256', 'inputsSHA256', 'reviewer'):
                assert proof[field] == review[field], field
            for field in ('code', 'pixels', 'rights'):
                assert isinstance(proof[field], str) and proof[field].strip(), field
    return proofs


def reviewed_receipt(proposal, path):
    reviews = ex.source(path)
    raw = ex.receipt(proposal, reviews)
    proofs = review_sources(proposal, reviews, path.parent)
    proposal.unchanged()
    for name, data in {**proofs, path: reviews}.items():
        assert ex.source(name) == data, f'review source drift {name}'
    return raw


def evidence():
    root = ROOT / 'evidence' / 'expansion'
    root.mkdir(exist_ok=True, parents=True)
    return Path(tempfile.mkdtemp(dir=root))


def sheet(owner, legacy, proposal, config, out):
    cells = legacy | proposal.cells
    rows, images = [], {}
    for family, key in sorted(proposal.plan.owned(owner)):
        peer = proposal.comparisons[key]
        available = (family, peer) in cells
        rows.append(dict(family=family, id=key, compare=peer,
                         state='available' if available else 'missing-new-comparator'))
        for name in ([key, peer] if available else [key]):
            nodes = cells[family, name]
            slot = proposal.subjects[name]['prismSlot']
            variants = {}
            for theme, ink in [('light', '#3a4146'), ('dark', '#d3d5d9')]:
                variants[theme + '-mono'] = svg(nodes, dict.fromkeys(('ink', 'hue', 'spot'), ink))
                variants[theme + '-color'] = svg(nodes, dict(
                    ink=ink, spot=config['copper'][theme], hue=config['prism'][slot][theme]))
            images[family + '/' + name] = variants
    missing = [r for r in rows if r['state'] != 'available']
    for r in missing:
        print(r['state'], r['family'], r['id'], 'vs', r['compare'])
    report = dict(owner=owner, commit=git('rev-parse', 'HEAD').strip(),
                  dirty=bool(git('status', '--porcelain', '--untracked-files=all')),
                  selectionSHA256=proposal.group_hashes()[owner], comparisons=rows,
                  missing=len(missing), status='review required', registration=ex.REGISTRATION)
    if not missing:
        report['inputsSHA256'] = binding(dependencies(proposal, owner))
    with tempfile.TemporaryDirectory(dir=out.parent) as work:
        subprocess.run(['node', ROOT / 'tools/review.js', work], check=True,
                       input=json.dumps(dict(report=report, images=images)).encode())
        proposal.unchanged()
        assert git('rev-parse', 'HEAD').strip() == report['commit'], 'HEAD changed'
        for file in Path(work).iterdir():
            file.rename(out / file.name)
    print(out, '—', len(missing), 'pending comparisons. Independent review still required.')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--paths', metavar='I001', help='list exactly the 50 owned paths')
    modes.add_argument('--registration', type=Path, help='validate an unsigned catalog for Task 02')
    modes.add_argument('--owner', metavar='I001', help='validate and render a complete assignment')
    modes.add_argument('--pr', nargs=3, metavar=('BRANCH', 'BASE', 'HEAD'), help='verify art PR ownership')
    modes.add_argument('--inventory', action='store_true', help='require all 4000 and emit source hashes')
    modes.add_argument('--review', type=Path, help='verify independent review records and derive receipt')
    modes.add_argument('--complete', action='store_true', help='require the pinned successor and all 6400')
    args = parser.parse_args()
    if args.paths or args.registration or args.pr:
        legacy = catalog()
        plan = ex.assignments(legacy)
    if args.paths:
        for pair in sorted(plan.owned(args.paths)):
            print(ex.cell_path(pair))
        return
    if args.registration:
        raw = ex.source(args.registration)
        rows, _ = ex.register(legacy, plan, raw, None)
        print('Unsigned draft only. Verify fixed fields independently before pinning.')
        print('REGISTRATION', ex.digest(raw))
        print('IDENTITIES_640', identity_digest(rows))
        return
    if args.complete:
        subjects, cells = successor()
        print(len(subjects), 'qualified subjects,', len(cells), 'cells. No package or release change.')
        return
    owner = args.owner
    if args.pr:
        owner = art_diff(plan, *args.pr)
        if owner is None:
            return
    old, proposal = inspect_tree(owner=owner)
    config = design(proposal.inputs)
    if owner:
        sheet(owner, old, proposal, config, evidence())
        return
    ledger = proposal.inventory()
    raw = reviewed_receipt(proposal, args.review) if args.review else None
    proposal.unchanged()
    out = evidence()
    (out / 'selections.jsonl').write_bytes(ledger)
    (out / 'groups.json').write_text(json.dumps(proposal.group_hashes(), indent=2) + '\n')
    if args.review:
        (out / 'receipt.json').write_bytes(raw)
        print('Proposed RECEIPT', ex.digest(raw))
    print(out, '— HOLD for independent review. No admission or publication.')


if __name__ == '__main__':
    main()
