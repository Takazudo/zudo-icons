"""Local-only batch intake. Never edits the promotion ledger or generated package."""
import argparse

from check import FAMILIES, read_json
from art import validate


def record(path, key, family, raw=None):
    assert path.is_file() and not path.is_symlink(), path
    row = read_json(path.read_bytes() if raw is None else raw)
    assert set(row) == {'id', 'family', 'author', 'origin', 'license', 'nodes'}
    assert (row['id'], row['family'], row['license']) == (key, family, 'MIT')
    for field in ('author', 'origin'):
        assert isinstance(row[field], str) and row[field].strip(), field
    validate(row['nodes'], family)
    return row


def inspect(directory, subjects, batch, promoted, inputs=None):
    key = directory.name
    assert batch != '00' and subjects[key]['batch'] == batch, key
    assert not directory.is_symlink() and not directory.parent.is_symlink()
    assert {p.name for p in directory.iterdir()} == {f + '.json' for f in FAMILIES}
    for family in FAMILIES:
        path = directory / (family + '.json')
        row = record(path, key, family, inputs[path] if inputs is not None else None)
        pair = family, key
        assert pair not in promoted
        promoted[pair] = row['nodes']


if __name__ == '__main__':
    from generate import admit, catalog
    parser = argparse.ArgumentParser()
    parser.add_argument('batch', choices=[f'{n:02}' for n in range(1, 16)])
    parser.add_argument('ids', nargs='*')
    args = parser.parse_args()
    subjects = catalog()
    admit(subjects)
    for key in args.ids:
        assert subjects[key]['batch'] == args.batch
    print('Checked the entire catalog including batch', args.batch)
