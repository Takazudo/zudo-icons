"""Validate batches 41–48 without admitting it to the production catalog."""
import expansion as ex
import expansion_740 as previous
from check import CONTRACT, FAMILIES
from staged import record


def check():
    legacy, _, current = previous.pending()
    previous.verify_receipt(current)
    directory = CONTRACT / 'expansion-900'
    inputs = current.inputs
    batches, owners = {}, {}
    lines = inputs[directory / 'assignments.txt'].decode('ascii').splitlines()
    assert len(lines) == 16
    for index, line in enumerate(lines):
        batch, first, second, *keys = line.split()
        assert (batch, first, second) == (str(41 + index // 2), f'I{101 + 2*index}', f'I{102 + 2*index}')
        assert len(keys) == 10
        for key in keys:
            assert key not in current.subjects and key not in batches, key
            batches[key] = batch
            for i, family in enumerate(FAMILIES):
                owners[family, key] = first if i < 5 else second
    plan = ex.Plan(batches, owners)
    subjects, comparisons = ex.register(current.subjects, plan, inputs[directory / 'subjects.jsonl'], None,
                previous.BATCHES | {str(i): 20 for i in range(41, 49)})
    staged = directory / 'staged'
    paths = {staged / key / (family + '.json'): (family, key) for family, key in owners}
    ex.require_set(set(paths), {p for p in inputs if staged in p.parents})
    cells = {}
    for path, (family, key) in paths.items():
        row = record(path, key, family, inputs[path])
        assert row['origin'].startswith(owners[family, key] + ' '), path
        ex.signature(row['nodes'], family)
        cells[family, key] = row['nodes']
    proposal = ex.Proposal(plan, subjects, comparisons, cells, [], inputs, CONTRACT)
    previous.check_drawings(legacy | current.cells, proposal)
    current.unchanged()
    print('Checked 160 proposed subjects and 1,600 drawings against all 7,400 existing drawings.')


if __name__ == '__main__':
    check()
