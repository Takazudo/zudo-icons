"""Read-only proposal checks. The only written files are ignored review evidence."""
import argparse
import json
from pathlib import Path
import re
import subprocess
import tempfile

from check import ROOT, catalog, design, identity_digest
import expansion as ex
from generate import inspect_tree, successor, svg


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT).decode()


def art_diff(plan, branch, base, head):
    assert re.fullmatch('[a-f0-9]{40}', base) and re.fullmatch('[a-f0-9]{40}', head)
    changed = git('diff', '--name-only', '--no-renames', '-z', f'{base}...{head}', '--').split('\0')[:-1]
    if branch.startswith('art/') or any(p.startswith('contract/staged/') for p in changed):
        assert re.fullmatch('art/i[0-9]{3}', branch), 'expected art/iNNN'
        owner = branch[4:].upper()
        ex.check_ownership(plan, owner, changed)
        return owner


def review_sources(plan, path):
    """Before proposing a receipt, compare each reviewed Git tree and its external evidence."""
    for review in ex.lines(ex.source(path)):
        owner = review['owner']
        paths = sorted(ex.cell_path(pair).as_posix() for pair in plan.owned(owner))
        expected = git('hash-object', '--no-filters', '--', *paths).splitlines()
        tree = git('ls-tree', '-r', review['head'], '--', *paths)
        records = [line.split() for line in tree.splitlines()]
        assert records == [['100644', 'blob', sha, name] for name, sha in zip(paths, expected)], owner
        proof = ex.source(path.parent / (owner + '.evidence'))
        assert proof.strip() and ex.digest(proof) == review['evidenceSHA256'], owner
        for name in paths:
            author = ex.read_json(ex.source(ROOT / name))['author']
            assert author.strip().casefold() != review['reviewer'].strip().casefold(), owner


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
    subprocess.run(['node', ROOT / 'tools/review.js', out], check=True,
                   input=json.dumps(dict(report=report, images=images)).encode())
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
    config = design()
    old, proposal = inspect_tree(legacy, owner)
    if owner:
        sheet(owner, old, proposal, config, evidence())
        return
    ledger = proposal.inventory()
    out = evidence()
    (out / 'selections.jsonl').write_bytes(ledger)
    (out / 'groups.json').write_text(json.dumps(proposal.group_hashes(), indent=2) + '\n')
    if args.review:
        raw = ex.receipt(proposal, ex.source(args.review))
        review_sources(plan, args.review)
        (out / 'receipt.json').write_bytes(raw)
        print('Proposed RECEIPT', ex.digest(raw))
    print(out, '— HOLD for independent review. No admission or publication.')


if __name__ == '__main__':
    main()
