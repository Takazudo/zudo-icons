"""Second expansion, 640 to 740 subjects. Chained to the first receipt and never edits it.

Without a pinned RECEIPT only the first 640 subjects are admitted, so the current package build
stops. The drawings can still be checked.
"""
import argparse
from collections import Counter
from pathlib import Path
import re
import subprocess

from check import CONTRACT, FAMILIES, identity_digest, read_json
import expansion as ex
from staged import record

if not __debug__:
    raise SystemExit('Python assertions required')

DIRECTORY = CONTRACT / 'expansion-740'
PLAN = '356d3fdef7b8ca542d49f50a0da4da09a0098e372a5f80acaa610b46abf00b67'
REGISTRATION = '52228012798b506e81f1e1ac7375f3b32653e9b86248d5ebe00860fd176d9bbc'
IDENTITIES = 'b344a7f59277543789fab721d0f95d2fccda3c1b95404a517e8639730074e909'
RECEIPT = '5667c7abcac110b25bb0d7901f8171b01bc0cd817f8980ff3a4d7565d720b15d'
ADDED = {str(n): 20 for n in range(36, 41)}
BATCHES = ex.BATCHES | ADDED
EVIDENCE = {'receipt.json', 'selections.jsonl', 'reviews.jsonl'}
REVIEW_FIELDS = {'owner', 'head', 'selectionSHA256', 'inputsSHA256', 'reviewer', 'evidenceSHA256',
                 'code', 'pixels', 'rights'}


def cell_path(pair):
    family, key = pair
    return Path('contract/expansion-740/staged') / key / (family + '.json')


def assignments(subjects, inputs=None):
    path = DIRECTORY / 'assignments.txt'
    raw = ex.source(path) if inputs is None else inputs[path]
    assert ex.digest(raw) == PLAN, 'assignment drift'
    batches, owners = {}, {}
    for i, line in enumerate(raw.decode('ascii').splitlines()):
        batch, odd, even, *ids = line.split(' ')
        assert (batch, odd, even) == (str(36 + i // 2), f'I{2*i+81:03}', f'I{2*i+82:03}')
        assert len(ids) == 10
        for key in ids:
            assert re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*', key)
            assert key not in subjects and key not in batches, key
            batches[key] = batch
            for index, family in enumerate(FAMILIES):
                owners[family, key] = odd if index < 5 else even
    assert Counter(batches.values()) == ADDED
    assert Counter(owners.values()) == {f'I{n:03}': 50 for n in range(81, 101)}
    assert len(subjects) == 640 and len(batches) == 100 and len(owners) == 1000
    return ex.Plan(batches, owners)


def inspect(subjects, inputs, *, partial=False):
    """Validate registration, provenance and construction of every proposed drawing."""
    assert not DIRECTORY.is_symlink()
    staged = DIRECTORY / 'staged'
    required = {'assignments.txt', 'subjects.jsonl'} | (EVIDENCE if RECEIPT is not None else set())
    ex.require_set(required, {p.name for p in inputs if p.parent == DIRECTORY})
    ex.require_set({'staged'}, {p.name for p in DIRECTORY.iterdir() if p.is_dir()})
    plan = assignments(subjects, inputs)
    raw = inputs[DIRECTORY / 'subjects.jsonl']
    assert ex.digest(raw) == REGISTRATION, 'registration drift'
    combined, comparisons = ex.register(subjects, plan, raw, IDENTITIES, BATCHES)
    assert {p.name for p in staged.iterdir()} <= plan.batches.keys(), 'unknown or unregistered staging'
    paths = {CONTRACT.parent / cell_path(pair): pair for pair in plan.owners}
    found = {p for p in inputs if staged in p.parents}
    ex.require_set(set(), found - paths.keys())
    if not partial:
        ex.require_set(set(paths), found)
    cells, selections = {}, []
    for path in found:
        family, key = pair = paths[path]
        owner = plan.owners[pair]
        try:
            row = record(path, key, family, inputs[path])
            prefix = owner + ' '
            assert row['origin'].startswith(prefix) and row['origin'][len(prefix):].strip(), prefix
            assert all(row[k].isprintable() for k in ('origin', 'author')), 'provenance'
            ex.signature(row['nodes'], family)
        except (AssertionError, KeyError, TypeError, ValueError, IndexError) as error:
            raise ValueError(f'{path}: {error}') from error
        cells[pair] = row['nodes']
        selections.append(dict(family=family, id=key, batch=plan.batches[key], owner=owner,
                               source='expansion-740', sha256=ex.digest(inputs[path])))
    selections.sort(key=lambda row: (row['family'], row['id']))
    return ex.Proposal(plan, combined, comparisons, cells, selections, inputs, CONTRACT)


def check_drawings(previous, proposal, first=()):
    """No reused geometry or raster mask between any two of the 7,400 drawings."""
    from generate import audit, svg
    ex.check_geometry(previous, proposal.cells)
    try:
        audit({f'{f}/{k}': svg(nodes) for (f, k), nodes in (previous | proposal.cells).items()},
              [f'{f}/{k}' for f, k in [*first, *proposal.cells]])
    except subprocess.CalledProcessError as error:
        raise ValueError(error.stderr.decode()) from error


def dependencies(proposal, owner):
    """Everything a reviewer of one assignment relied on, apart from older neighbours' pinned art."""
    paths = [CONTRACT / 'design.json', ex.DIRECTORY / 'receipt.json',
             DIRECTORY / 'assignments.txt', DIRECTORY / 'subjects.jsonl']
    pairs = proposal.plan.owned(owner)
    neighbours = {(family, proposal.comparisons[key]) for family, key in pairs}
    paths += [CONTRACT.parent / cell_path(pair) for pair in pairs | (neighbours & proposal.plan.owners.keys())]
    return {p.relative_to(CONTRACT.parent).as_posix(): proposal.inputs[p] for p in sorted(paths)}


def receipt(proposal, reviews):
    ledger = proposal.inventory()
    hashes = proposal.group_hashes()
    rows = ex.lines(reviews)
    assert all(set(row) == REVIEW_FIELDS for row in rows), 'review fields'
    assert [row['owner'] for row in rows] == list(hashes), 'expected exactly 20 ordered reviews'
    for row in rows:
        assert row['selectionSHA256'] == hashes[row['owner']], row['owner']
        assert re.fullmatch('[0-9a-f]{40}', row['head'])
        for field in ('inputsSHA256', 'evidenceSHA256'):
            assert re.fullmatch('[0-9a-f]{64}', row[field]), field
        assert isinstance(row['reviewer'], str) and row['reviewer'].strip() and row['reviewer'].isprintable()
        assert all(row[field] == 'accepted' for field in ('code', 'pixels', 'rights'))
    return ex.encode([dict(schema=1, previousReceipt=ex.digest(proposal.inputs[ex.DIRECTORY / 'receipt.json']),
                           previousLedger=ex.digest(proposal.inputs[ex.DIRECTORY / 'selections.jsonl']),
                           plan=PLAN, registration=REGISTRATION, identities=IDENTITIES,
                           subjects=740, cells=7400, additions=ex.digest(ledger), reviews=ex.digest(reviews))])


def review_sources(proposal, reviews, directory=None):
    """Bind each review to committed bytes and to somebody other than the author."""
    from proposals import binding, check_commit
    for review in ex.lines(reviews):
        owner = review['owner']
        inputs = dependencies(proposal, owner)
        check_commit(review['head'], inputs)
        assert review['inputsSHA256'] == binding(inputs), owner
        for pair in proposal.plan.owned(owner):
            author = read_json(inputs[cell_path(pair).as_posix()])['author']
            assert author.strip().casefold() != review['reviewer'].strip().casefold(), owner
        if directory is None:
            continue
        raw = ex.source(directory / (owner + '.evidence'))
        assert ex.digest(raw) == review['evidenceSHA256'], owner
        proof = read_json(raw)
        assert type(proof['missing']) is int and proof['missing'] == 0 and proof['dirty'] is False, owner
        assert proof['commit'] == review['head'], owner
        for field in ('owner', 'selectionSHA256', 'inputsSHA256', 'reviewer'):
            assert proof[field] == review[field], field
        for field in ('code', 'pixels', 'rights'):
            assert isinstance(proof[field], str) and proof[field].strip(), field


def verify_receipt(proposal):
    assert RECEIPT is not None, 'HOLD: no independently reviewed receipt for the second expansion'
    inputs = proposal.inputs
    assert inputs[DIRECTORY / 'selections.jsonl'] == proposal.inventory(), 'selection drift'
    reviews = inputs[DIRECTORY / 'reviews.jsonl']
    expected = receipt(proposal, reviews)
    assert inputs[DIRECTORY / 'receipt.json'] == expected and ex.digest(expected) == RECEIPT, 'receipt drift'
    review_sources(proposal, reviews)


def extend(subjects, cells, inputs, first=()):
    """Production input. Identity until the receipt is pinned."""
    if RECEIPT is None:
        return subjects, cells
    proposal = inspect(subjects, inputs)
    verify_receipt(proposal)
    check_drawings(cells, proposal, first)
    proposal.unchanged()
    return proposal.subjects, cells | proposal.cells


def pending():
    """The proposal against the admitted 640, whether or not it is admitted itself."""
    from generate import inspect_tree
    legacy, first = inspect_tree(masks=False)
    ex.verify_receipt(first)
    previous = legacy | first.cells
    return previous, first.cells, inspect(first.subjects, first.inputs)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument('--pins', action='store_true', help='print the digests of an unsigned registration')
    modes.add_argument('--check', action='store_true', help='check all 1,000 drawings against the library')
    modes.add_argument('--review', type=Path, metavar='REVIEWS', help='derive a proposed receipt')
    args = parser.parse_args()
    if args.pins:
        from check import catalog
        legacy = catalog()
        subjects, _ = ex.registry(legacy, ex.assignments(legacy))
        raw = ex.source(DIRECTORY / 'subjects.jsonl')
        rows, _ = ex.register(subjects, assignments(subjects), raw, None, BATCHES)
        print('Unsigned draft only. Verify fixed fields independently before pinning.')
        print('REGISTRATION', ex.digest(raw))
        print('IDENTITIES', identity_digest(rows))
        return
    previous, first, proposal = pending()
    check_drawings(previous, proposal, first)
    proposal.unchanged()
    print(len(proposal.cells), 'proposed drawings checked against', len(previous), 'admitted')
    if args.review:
        reviews = ex.source(args.review)
        raw = receipt(proposal, reviews)
        review_sources(proposal, reviews, args.review.parent)
        for name, data in (('selections.jsonl', proposal.inventory()), ('reviews.jsonl', reviews),
                           ('receipt.json', raw)):
            (DIRECTORY / name).write_bytes(data)
        print('Proposed RECEIPT', ex.digest(raw), '— pin it only after review.')
    else:
        print('No admission or package change.')


if __name__ == '__main__':
    main()
