"""Local-only batch intake. Never edits the promotion ledger or generated package."""
import argparse

from generate import CONTRACT, FAMILIES, audit, catalog, load_art, promote, read_json, svg, validate


def inspect(directory, subjects, batch, promoted):
    key = directory.name
    assert batch != '00' and subjects[key]['batch'] == batch, key
    assert not directory.is_symlink() and not directory.parent.is_symlink()
    assert {p.name for p in directory.iterdir()} == {f + '.json' for f in FAMILIES}
    for family in FAMILIES:
        path = directory / (family + '.json')
        assert path.is_file() and not path.is_symlink(), path
        row = read_json(path.read_bytes())
        assert set(row) == {'id', 'family', 'author', 'origin', 'license', 'nodes'}
        assert (row['id'], row['family'], row['license']) == (key, family, 'MIT')
        for field in ('author', 'origin'):
            assert isinstance(row[field], str) and row[field].strip(), field
        validate(row['nodes'], family)
        pair = family, key
        assert pair not in promoted
        promoted[pair] = row['nodes']


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('batch', choices=[f'{n:02}' for n in range(1, 16)])
    parser.add_argument('ids', nargs='*')
    args = parser.parse_args()
    subjects = catalog()
    seeds = load_art(CONTRACT, FAMILIES, subjects, read_json)
    rows = map(read_json, (CONTRACT / 'promotions.jsonl').read_bytes().splitlines())
    cells = promote(rows, subjects, *seeds)
    owned = [k for k, row in subjects.items() if row['batch'] == args.batch]
    for key in args.ids or owned:
        assert key in owned, key
        inspect(CONTRACT / 'staged' / key, subjects, args.batch, cells)
    audit({f'{f}/{k}': svg(nodes) for (f, k), nodes in cells.items()})
    print(len(cells) - 150, 'staged cells checked against 150 promoted seeds')
