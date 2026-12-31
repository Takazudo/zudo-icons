"""Cheap, offline checks. Run from any directory with Python 3.10+."""

import hashlib
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path

from art import load_art, validate

ROOT = Path(__file__).resolve().parents[1]
CONTRACT = ROOT / 'contract'
IDENTITIES = '8e63b3b750e6d3be95868f834e852064570127cc4ce4d0938c25cec61dd929a6'
LEGACY_BATCHES = {f'{i:02}': 15 for i in range(16)}
FAMILIES = 'fine-line rounded chisel solid duotone folded pixel reverse copper prism'.split()


def unique(pairs):
    result = {}
    for key, value in pairs:
        assert key not in result, f'duplicate key {key}'
        result[key] = value
    return result


def read_json(source):
    return json.loads(source, object_pairs_hook=unique)


def catalog(inputs=None):
    path = CONTRACT / 'subjects.jsonl'
    raw = path.read_bytes() if inputs is None else inputs[path]
    rows = [read_json(line) for line in raw.decode('utf8').splitlines()]
    return validate_catalog(rows, LEGACY_BATCHES, IDENTITIES)


def identity_digest(subjects):
    frozen = ''.join(f"{k} {r['batch']} {r['prismSlot']}\n" for k, r in subjects.items())
    return hashlib.sha256(frozen.encode()).hexdigest()


def validate_catalog(rows, batches, identities):
    subjects = unique((r['id'], r) for r in rows)
    assert list(subjects) == sorted(subjects)
    assert Counter(r['batch'] for r in rows) == batches
    for key, row in subjects.items():
        assert set(row) == {'id', 'category', 'label', 'aliases', 'near', 'prismSlot', 'batch'}, key
        for slug in (key, row['category']):
            assert re.fullmatch('[a-z0-9]+(-[a-z0-9]+)*', slug), key
        assert type(row['prismSlot']) is int and 0 <= row['prismSlot'] < 6, key
        assert set(row['label']) == set(row['aliases']) == {'en', 'ja'}, key
        for lang, aliases in row['aliases'].items():
            assert isinstance(aliases, list) and len(aliases) >= 2, key
            terms = [row['label'][lang], *aliases]
            assert all(isinstance(t, str) and t and t.strip() == t and t.isprintable() for t in terms), key
            assert len({' '.join(unicodedata.normalize('NFKC', t).casefold().split()) for t in terms}) == len(terms), key
        assert row['near'] and sorted(set(row['near'])) == row['near'], key
        for peer in row['near']:
            assert key != peer and peer in subjects and key in subjects[peer]['near'], key
    assert identity_digest(subjects) == identities, 'identity mapping drift'
    return subjects


def package_ids():
    import expansion
    import expansion_740
    legacy = catalog()
    plan = expansion.assignments(legacy)
    # Derive expected identities from the frozen assignment plan, independently
    # of the registration and any selections used by the generator.
    keys = sorted(legacy.keys() | plan.batches.keys())
    assert len(keys) == 640
    if expansion_740.RECEIPT is not None:
        keys = sorted([*keys, *expansion_740.assignments(keys).batches])
        assert len(keys) == 740
    return keys


def package_paths(*, historical=False):
    """Every path the package may ship, computed without the generator."""
    keys = catalog() if historical else package_ids()
    paths = {'README.md', 'LICENSE', 'loaders.js', 'package.json'}
    modules = ['metadata', 'validate', 'build', 'svg']
    for family in FAMILIES:
        modules.append(f'styles/{family}/registry')
        for key in keys:
            leaf = f'styles/{family}/icons/{key}'
            modules.append(leaf)
            paths.add(leaf + '.svg')
    return paths | {path + ext for path in modules for ext in ('.js', '.d.ts')}


def package_exports(paths):
    """Derive every literal public mapping and condition from the independent inventory."""
    exports = {}
    for path in paths:
        if path.endswith('.svg'):
            exports['./' + path] = './' + path
        elif path.endswith('.d.ts'):
            base = './' + path.removesuffix('.d.ts')
            target = {'types': './' + path, 'import': base + '.js'}
            exports[base] = {'node': target} if base == './build' else target
    return exports


def luminance(color):
    assert re.fullmatch('#[a-fA-F0-9]{6}', color)
    channels = [v / 255 for v in bytes.fromhex(color[1:])]
    linear = [c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in channels]
    return sum(a * b for a, b in zip(linear, (.2126, .7152, .0722)))


def contrast(a, b):
    low, high = sorted(map(luminance, (a, b)))
    return (high + .05) / (low + .05)


def spot_color(proposal, surface, ink):
    return proposal if contrast(proposal, surface) >= 3 else ink


def composite(color, surface, alpha):
    values = zip(bytes.fromhex(color[1:]), bytes.fromhex(surface[1:]))
    return '#' + bytes(round(c * alpha + s * (1 - alpha)) for c, s in values).hex()


def design(inputs=None):
    path = CONTRACT / 'design.json'
    source = path.read_bytes() if inputs is None else inputs[path]
    data = read_json(source)
    # Preserve the actual hue assigned to each slot, even if two hues pass contrast.
    assert hashlib.sha256(source).hexdigest() == '999e38345ab63dd7b943624bf57f46532c88478ea26a5b8ea0cb18da406b4d90'
    assert list(data['families']) == FAMILIES and data['viewBox'] == [0, 0, 24, 24]
    assert data['sizes'] == [14, 16, 18, 24, 32]
    assert len(data['prism']) == 6
    assert set(data) == {'viewBox', 'sizes', 'families', 'prism', 'copper'}
    assert all(set(pair) == {'light', 'dark'} for pair in [*data['prism'], data['copper']])
    for mode, ink, bg, hover, alt, weak in [
        ('light', '#3a4146', '#f2f3f2', '#f6e9dd', '#1359ad', '#eeeeee'),
        ('dark', '#d3d5d9', '#242629', '#3a302b', '#72dbff', '#333333'),
    ]:
        colors = [pair[mode] for pair in data['prism']] + [data['copper'][mode], alt, ink]
        assert len(set(colors)) == len(colors)
        for surface in (bg, hover):
            ratios = [contrast(c, surface) for c in colors]
            assert min(ratios) >= 3 and ratios[-1] >= 4.5
            assert spot_color(weak, surface, ink) == ink
            assert spot_color(alt, surface, ink) == alt
            print(mode, surface, 'Prism 0–5 / Copper / alternate / ink',
                  ' '.join(f'{n:.2f}' for n in ratios))
            faint = [contrast(composite(color, surface, .45), surface) for color in colors[:6]]
            print('45% Prism range', f'{min(faint):.2f}–{max(faint):.2f}')
    return data


def reject_bad_inputs():
    path = {'kind': 'path', 'd': [['M', 1, 1], ['L', 4, 4]], 'fill': 'ink', 'fill-rule': 'evenodd'}
    attacks = [
        {'kind': 'script'}, {'kind': 'foreignObject'}, {'kind': 'animate'},
        {'href': 'x'}, {'onload': 'x'}, {'style': 'x'}, {'fill': 'url(#x)'},
        {'opacity': True}, {'opacity': float('nan')}, {'fill': 'spot'},
        {'d': 'M0 0'}, {'d': [['M', 1]]}, {'d': [['M', 0, 0], ['L', 0, 100]]},
        {'d': [['M', 0, 0], ['A', 3, 4, 0, 2, 1, 5, 6]]},
        {'kind': 'g', 'children': [path], 'transform': [['scale', 100]]},
        {'kind': 'g', 'children': [dict(path, onclick='x')]},
    ]
    for mutation in attacks:
        node = mutation if 'children' in mutation else path | mutation
        try:
            validate([node], 'solid')
        except (AssertionError, KeyError, TypeError, ValueError, IndexError):
            continue
        raise AssertionError(f'unexpectedly allowed {mutation}')
    print(len(attacks), 'invalid vectors rejected')


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Run without Python optimization so assertions are active')
    reject_bad_inputs()
    rows = catalog()
    config = design()
    print(len(rows), 'historical subjects,', len(FAMILIES), 'families')
    print(len(package_ids()), 'planned package subjects')
    originals, candidates = load_art(CONTRACT, FAMILIES, rows, read_json)
    print(len(originals), 'originals and', len(candidates), 'candidates checked')
