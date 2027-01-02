"""Fixed 640-subject proposal. Nothing here chooses a public package or a release."""
from collections import Counter
from dataclasses import dataclass
from hashlib import sha256
import json
from pathlib import Path
from types import MappingProxyType
import re

from check import (CONTRACT, FAMILIES, LEGACY_BATCHES, identity_digest, read_json,
                   unique, validate_catalog)
from staged import record

if not __debug__:
    raise SystemExit('Python assertions required')

DIRECTORY = CONTRACT / 'expansion'
PLAN = '746a8a9890c4a002ee81eab171dd8c40ea78ed8a4ed07226abff916bdc87c802'
# Reviewed changes only. A missing pin forbids the corresponding files and phase.
REGISTRATION = '096a7784f85c45415846692e00db62a50fc6f15e870f0fa82772b65bc7650c1f'
IDENTITIES_640 = 'eff574781527d2ea9090e20cbb47a1115dffe2408979089751c0ceacb265aa25'
RECEIPT = '38ebd4deca613aa1243564199cfe76885dd4ed7d1a8a36755dc12961a670acba'
BATCHES = LEGACY_BATCHES | {str(n): 20 for n in range(16, 36)}


def digest(raw):
    return sha256(raw).hexdigest()


def source(path):
    assert path.is_file() and not path.is_symlink(), path
    return path.read_bytes()


def snapshot(root=CONTRACT):
    files = {}
    for path in root.rglob('*'):
        assert not path.is_symlink(), path
        if not path.is_dir():
            files[path] = source(path)
    return MappingProxyType(files)


def lines(raw):
    return [read_json(line) for line in raw.decode('utf8').splitlines()]


def encode(rows):
    return ''.join(json.dumps(row, ensure_ascii=False, separators=(',', ':')) + '\n'
                   for row in rows).encode()


@dataclass
class Plan:
    batches: dict
    owners: dict

    def owned(self, owner):
        pairs = {pair for pair, name in self.owners.items() if name == owner}
        assert len(pairs) == 50, f'unknown assignment {owner}'
        return pairs


def assignments(legacy, inputs=None):
    path = DIRECTORY / 'assignments.txt'
    raw = source(path) if inputs is None else inputs[path]
    assert digest(raw) == PLAN, 'assignment drift'
    batches, owners = {}, {}
    for i, line in enumerate(raw.decode('ascii').splitlines()):
        batch, odd, even, *ids = line.split(' ')
        assert (batch, odd, even) == (str(16 + i // 2), f'I{2*i+1:03}', f'I{2*i+2:03}')
        assert len(ids) == 10
        for key in ids:
            assert re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*', key)
            assert key not in legacy and key not in batches, key
            batches[key] = batch
            for index, family in enumerate(FAMILIES):
                owners[family, key] = odd if index < 5 else even
    assert Counter(batches.values()) == {str(n): 20 for n in range(16, 36)}
    assert Counter(owners.values()) == {f'I{n:03}': 50 for n in range(1, 81)}
    assert len(legacy) == 240 and len(batches) == 400 and len(owners) == 4000
    return Plan(batches, owners)


def register(legacy, plan, raw, identities, batches=BATCHES):
    """Keep the historical rows immutable. Only extend existing near lists in memory."""
    additions = unique((row['id'], row) for row in lines(raw))
    assert list(additions) == sorted(plan.batches), 'expected exactly the planned IDs in ASCII order'
    combined = {key: dict(row, near=row['near'].copy()) for key, row in legacy.items()}
    comparators = {}
    categories = {row['category'] for row in legacy.values()}
    for key, row in additions.items():
        assert row['batch'] == plan.batches[key] and row['category'] in categories, key
        comparators[key] = row.pop('compare')
        assert comparators[key] in row['near'], key
        for peer in row['near']:
            if peer in legacy:
                combined[peer]['near'].append(key)
        combined[key] = row
    for key in legacy:
        combined[key]['near'].sort()
    ordered = dict(sorted(combined.items()))
    assert len(ordered) == sum(batches.values())
    # An unsigned projection is available solely to calculate pins for catalog review.
    if identities is None:
        identities = identity_digest(ordered)
    return validate_catalog(list(ordered.values()), batches, identities), comparators


def registry(legacy, plan, inputs=None):
    required = {'assignments.txt'}
    assert (REGISTRATION is None) == (IDENTITIES_640 is None)
    if REGISTRATION is not None:
        required.add('subjects.jsonl')
    if RECEIPT is not None:
        assert REGISTRATION is not None
        required.update({'receipt.json', 'selections.jsonl', 'reviews.jsonl'})
    assert not DIRECTORY.is_symlink()
    found = {p.name for p in DIRECTORY.iterdir()}
    assert found == required, f'unexpected or missing expansion files {found ^ required}'
    if inputs is not None:
        require_set({DIRECTORY / name for name in required},
                    {p for p in inputs if DIRECTORY in p.parents})
    if REGISTRATION is None:
        return legacy, {}
    path = DIRECTORY / 'subjects.jsonl'
    raw = source(path) if inputs is None else inputs[path]
    assert digest(raw) == REGISTRATION, 'registration drift'
    return register(legacy, plan, raw, IDENTITIES_640)


def paint(nodes, opacity=1):
    for node in nodes:
        alpha = opacity * node.get('opacity', 1)
        if node['kind'] == 'g':
            yield from paint(node['children'], alpha)
        else:
            yield node, alpha


def signature(nodes, family):
    """Mechanical recipe constraints only. Construction and legibility still need review."""
    shapes = list(paint(nodes))
    opacities = {a for _, a in shapes}
    assert 1 in opacities, 'missing opaque anchor'
    if family in ('duotone', 'folded', 'prism'):
        assert len(opacities) > 1, 'missing translucent layer'
        if family == 'duotone':
            assert all(.2 <= a <= .55 for a in opacities - {1}), 'duotone tint'
    else:
        assert opacities == {1}, 'expected opaque ink'
    if family == 'copper':
        assert {n.get('stroke', n['fill']) for n, _ in shapes} == {'ink', 'spot'}, 'copper roles'
    if family == 'reverse':
        assert any(n['kind'] == 'path' and n['fill'] == 'ink' and
                   sum(op[0].upper() == 'M' for op in n['d']) >= 2 for n, _ in shapes), 'reverse cutout'
    for n, _ in shapes:
        if 'stroke-linecap' in n:
            cap, join = {'fine-line': ('square', 'miter'), 'chisel': ('butt', 'miter'),
                         'folded': ('butt', 'miter')}.get(family, ('round', 'round'))
            assert (n['stroke-linecap'], n['stroke-linejoin']) == (cap, join), family
        if family == 'pixel':
            assert n['fill'] == 'ink'
            if n['kind'] == 'rect':
                assert n['rx'] == 0 and all(n[k] % 1.5 == 0 for k in ('x', 'y', 'width', 'height'))
            else:
                assert n['kind'] == 'path' and all(
                    op.upper() in ('M', 'H', 'V', 'L', 'Z') and all(x % 1.5 == 0 for x in values)
                    for op, *values in n['d']), 'pixel lattice'


def check_geometry(legacy, proposed):
    """Historical seed exceptions cannot be extended by changing only color or opacity."""
    def geometry(value):
        if isinstance(value, list):
            return tuple(map(geometry, value))
        if isinstance(value, dict):
            return tuple(sorted((k, geometry(v)) for k, v in value.items()
                                if k not in ('stroke', 'fill', 'opacity')))
        return value

    if proposed:
        seen = {geometry(nodes): pair for pair, nodes in legacy.items()}
        for pair, nodes in proposed.items():
            shape = geometry(nodes)
            assert shape not in seen, f'reused geometry {seen[shape]} {pair}'
            seen[shape] = pair


def cell_path(pair):
    family, key = pair
    return Path('contract/staged') / key / (family + '.json')


def require_set(expected, actual):
    missing, extra = expected - actual, actual - expected
    assert not (missing or extra), (f'{len(missing)} missing {sorted(missing)[:3]}, '
                                    f'{len(extra)} unexpected {sorted(extra)[:3]}')


def check_ownership(plan, owner, changed):
    require_set({cell_path(pair).as_posix() for pair in plan.owned(owner)}, set(changed))


@dataclass
class Proposal:
    plan: Plan
    subjects: dict
    comparisons: dict
    cells: dict
    selections: list
    inputs: dict
    root: Path

    def unchanged(self):
        assert snapshot(self.root) == self.inputs, 'contract changed during inspection'

    def inventory(self):
        require_set(set(self.plan.owners), set(self.cells))
        assert self.plan.batches.keys() <= self.subjects.keys()
        assert len(self.selections) == len(self.plan.owners)
        assert [(r['family'], r['id']) for r in self.selections] == sorted(self.plan.owners)
        return encode(self.selections)

    def group_hashes(self):
        groups = {owner: [] for owner in sorted(set(self.plan.owners.values()))}
        for row in self.selections:
            groups[row['owner']].append(row)
        return {owner: digest(encode(rows)) for owner, rows in groups.items()}


def inspect_proposals(legacy, plan, staged, owner=None, inputs=None):
    if inputs is None:
        inputs = snapshot(staged.parent)
    subjects, comparisons = registry(legacy, plan, inputs)
    assert digest(inputs[DIRECTORY / 'assignments.txt']) == PLAN
    assert not staged.is_symlink() and staged.is_dir()
    previous = {k for k, row in legacy.items() if row['batch'] != '00'}
    keys = {p.name for p in staged.iterdir()}
    assert previous <= keys, f'missing legacy staging {previous - keys}'
    extra = keys - previous
    assert extra <= set(comparisons), f'unknown or unregistered staging {extra - set(comparisons)}'
    cells, selections = {}, []
    for key in sorted(extra):
        directory = staged / key
        assert directory.is_dir() and not directory.is_symlink(), directory
        files = sorted(directory.iterdir())
        assert files, directory
        for path in files:
            family = path.stem
            pair = family, key
            assert path.name == family + '.json' and pair in plan.owners and pair not in cells, path
            assigned = plan.owners[pair]
            try:
                raw = inputs[path]
                row = record(path, key, family, raw)
                prefix = assigned + ' '
                assert row['origin'].startswith(prefix) and row['origin'][len(prefix):].strip(), prefix
                assert all(row[k].isprintable() for k in ('origin', 'author')), 'provenance'
                signature(row['nodes'], family)
            except (AssertionError, KeyError, TypeError, ValueError, IndexError) as error:
                raise ValueError(f'{path}: {error}') from error
            cells[pair] = row['nodes']
            selections.append(dict(family=family, id=key, batch=plan.batches[key], owner=assigned,
                                   source='staged', sha256=digest(raw)))
            assert source(path) == raw, f'source drift {path}'
    # A transient directory listing must never hide a captured proposal.
    require_set({staged / key / (family + '.json') for family, key in cells},
                {p for p in inputs if staged in p.parents and p.relative_to(staged).parts[0] not in previous})
    # Local writers only own their 50. Builds require every started assignment to be whole.
    if owner is not None:
        required = plan.owned(owner)
        require_set(required, required.intersection(cells))
    else:
        owners = {plan.owners[p] for p in cells}
        required = set().union(*(plan.owned(name) for name in owners))
        require_set(required, set(cells))
    selections.sort(key=lambda row: (row['family'], row['id']))
    return Proposal(plan, subjects, comparisons, cells, selections, inputs, staged.parent)


def receipt(proposal, reviews):
    """Bind external review records to the precise 50 source hashes reviewed per assignment."""
    ledger = proposal.inventory()
    hashes = proposal.group_hashes()
    rows = lines(reviews)
    assert [row['owner'] for row in rows] == list(hashes), 'expected exactly 80 ordered reviews'
    for row in rows:
        assert set(row) == {'owner', 'head', 'selectionSHA256', 'inputsSHA256', 'reviewer', 'evidenceSHA256',
                            'code', 'pixels', 'rights'}
        assert row['selectionSHA256'] == hashes[row['owner']], row['owner']
        assert re.fullmatch('[0-9a-f]{40}', row['head'])
        assert re.fullmatch('[0-9a-f]{64}', row['inputsSHA256'])
        assert re.fullmatch('[0-9a-f]{64}', row['evidenceSHA256'])
        assert isinstance(row['reviewer'], str) and row['reviewer'].strip() and row['reviewer'].isprintable()
        assert all(row[field] == 'accepted' for field in ('code', 'pixels', 'rights'))
    return encode([dict(schema=1, previousReceipt=digest(proposal.inputs[proposal.root / 'i06/receipt.json']),
                        previousLedger=digest(proposal.inputs[proposal.root / 'i06/selections.jsonl']),
                        plan=PLAN, registration=REGISTRATION, identities=IDENTITIES_640,
                        subjects=640, cells=6400, additions=digest(ledger), reviews=digest(reviews))])


def verify_receipt(proposal):
    assert RECEIPT is not None, 'HOLD: no independently reviewed successor receipt'
    # Only the snapshot that supplied the validated artwork may supply evidence.
    # Filesystem reads in unchanged() can reject drift, never authorize admission.
    inputs = proposal.inputs
    assert inputs[DIRECTORY / 'selections.jsonl'] == proposal.inventory(), 'selection drift'
    expected = receipt(proposal, inputs[DIRECTORY / 'reviews.jsonl'])
    assert inputs[DIRECTORY / 'receipt.json'] == expected and digest(expected) == RECEIPT, 'receipt drift'
