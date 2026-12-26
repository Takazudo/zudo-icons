"""Finite source grammar and review-only SVG projection."""

import hashlib
import json
import math
from xml.etree import ElementTree as ET

ARITY = dict(M=2, L=2, H=1, V=1, C=6, S=4, Q=4, T=2, A=7, Z=0)
FIELDS = {'path': {'d'}, 'rect': {'x', 'y', 'width', 'height', 'rx'},
          'circle': {'cx', 'cy', 'r'}}
TRANSFORMS = {
    'translate': {(24, 0), (0, 9), (2.5, .5), (1, 1)},
    'scale': {(-1, 1), (1.5,), (.91666667,)},
    'matrix': {(.94, -.16, -.11, .96, 0, 1.5)},
    'rotate': {(45, x, y) for x in (4.5, 12, 19.5) for y in (4.5, 12, 19.5)}
              | {(45, 17.5, 6.1)},
}
ORIGINALS = 'c12fb43e0a3678201a43273dc805c68face28ea9ea21b5caccc68e0fc027c90b'
CANDIDATES = '99da1fb634032df3f7439aa8c740c788d814dce9716c22b1b996bd6d6df9c914'


def number(v, low=-48, high=48):
    assert type(v) in (int, float) and low <= v <= high and math.isfinite(v), v


def commands(ops):
    assert isinstance(ops, list) and 0 < len(ops) <= 256 and ops[0][0] in ('m', 'M')
    for op in ops:
        assert isinstance(op, list)
        cmd, *args = op
        assert len(cmd) == 1 and cmd.isascii() and cmd.upper() in ARITY
        assert len(args) == ARITY[cmd.upper()]
        for v in args:
            number(v)
        if cmd.upper() == 'A':
            assert min(args[:2]) > 0
            assert all(type(flag) is int and flag in (0, 1) for flag in args[3:5])


def validate(nodes, family, depth=0):
    assert depth <= 4 and isinstance(nodes, list) and 0 < len(nodes) <= 32
    total = 0
    for node in nodes:
        total += 1
        kind = node['kind']
        fields = set(node) - {'kind', 'opacity'}
        if 'opacity' in node:
            number(node['opacity'], .2, 1)
        if kind == 'g':
            assert fields in ({'children'}, {'children', 'transform'})
            ops = node.get('transform', [])
            assert isinstance(ops, list) and len(ops) <= 2
            for op in ops:
                assert isinstance(op, list)
                name, *params = op
                for v in params:
                    number(v)
                assert tuple(params) in TRANSFORMS[name]
            total += validate(node['children'], family, depth + 1)
            continue
        assert kind in FIELDS
        for field in FIELDS[kind]:
            if field == 'd':
                commands(node[field])
            else:
                number(node[field], 0, 24)
                if field in ('r', 'width', 'height'):
                    assert node[field] > 0
        paint = {'ink'}
        if family == 'copper':
            paint.add('spot')
        if family == 'prism':
            paint = {'hue'}
        attributes = FIELDS[kind] | {'fill'}
        if node['fill'] == 'none':
            assert kind != 'circle' and node['stroke'] in paint
            number(node['stroke-width'], 1, 4)
            attributes |= {'stroke', 'stroke-width'}
            if kind == 'path':
                assert node['stroke-linecap'] in ('butt', 'square', 'round')
                assert node['stroke-linejoin'] in ('round', 'miter')
                attributes |= {'stroke-linecap', 'stroke-linejoin'}
        else:
            assert node['fill'] in paint
            if kind == 'path':
                assert node['fill-rule'] == 'evenodd'
                attributes.add('fill-rule')
        assert fields == attributes, fields ^ attributes
    assert total <= 64
    return total


def element(node, colors):
    """Input has passed validate. Only the proof tool chooses concrete paint."""
    el = ET.Element(node['kind'])
    for key, value in node.items():
        if key == 'kind':
            continue
        if key == 'children':
            el.extend(element(child, colors) for child in value)
            continue
        if key == 'd':
            value = ' '.join(' '.join(map(str, op)) for op in value)
        if key == 'transform':
            value = ' '.join(f"{name}({' '.join(map(str, args))})" for name, *args in value)
        if key in ('fill', 'stroke') and value != 'none':
            value = colors[value]
        el.set(key, str(value))
    return el


def load_art(root, families, subjects, read_json, inputs=None):
    sources = sorted((root / 'originals').iterdir())
    assert [p.name for p in sources] == sorted(f + '.jsonl' for f in families)
    sample = [k for k, row in subjects.items() if row['batch'] == '00']
    original, candidates = {}, {}
    paths = [*sources, root / 'candidates.jsonl']
    if inputs is None:
        inputs = {p: p.read_bytes() for p in paths}
    for path in paths:
        rows = [read_json(line) for line in inputs[path].decode('utf8').splitlines()]
        master = path in sources
        if master:
            assert [r['id'] for r in rows] == sample
        for row in rows:
            family = path.stem if master else row.pop('family')
            key = family, row['id']
            assert set(row) == {'id', 'nodes'}
            dest = original if master else candidates
            assert key not in dest and (master or key in original), key
            validate(row['nodes'], family)
            dest[key] = row['nodes']
    assert hashlib.sha256(b''.join(inputs[p] for p in sources)).hexdigest() == ORIGINALS
    assert hashlib.sha256(inputs[root / 'candidates.jsonl']).hexdigest() == CANDIDATES
    assert len(original) == 150 and len(candidates) == 7
    assert len({json.dumps(v, sort_keys=True) for v in original.values()}) == 147
    assert set(candidates) == {
        ('chisel', 'inbox'), ('chisel', 'team'), ('chisel', 'life-ring'),
        ('folded', 'pattern'), ('folded', 'markdown'),
        ('prism', 'components'), ('prism', 'rocket'),
    }
    # The two team silhouettes intentionally coincide when all paints inherit ink.
    fingerprints = {}
    for key, nodes in (original | candidates).items():
        mono = b''.join(ET.tostring(element(n, dict.fromkeys(('spot', 'ink', 'hue'), 'currentColor')))
                        for n in nodes)
        fingerprints.setdefault(mono, []).append(key)
    assert [v for v in fingerprints.values() if len(v) > 1] == [[('duotone', 'team'), ('prism', 'team')]]
    return original, candidates
