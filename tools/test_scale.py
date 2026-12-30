"""Run only in the temporary copy created by test_expansion.py."""
import subprocess
import sys
import time

from check import ROOT, CONTRACT, catalog, identity_digest
import expansion as ex
import expansion_740
from generate import audit, successor, svg
from proposals import binding, dependencies, git
from test_expansion import draft


def markers(family, index):
    # Twelve binary marks give 4096 distinct silhouettes even at 14 px.
    fill = 'hue' if family == 'prism' else 'ink'
    nodes = [dict(kind='rect', x=3 + 4.5 * (bit % 4), y=3 + 4.5 * (bit // 4),
                  width=3, height=3, rx=0, fill=fill)
             for bit in range(12) if index & (1 << bit)]
    if family == 'reverse':
        nodes.append({'kind': 'path', 'fill': fill, 'fill-rule': 'evenodd',
                      'd': [['M', 3, 17], ['H', 20], ['V', 21], ['H', 3], ['Z'],
                            ['M', 5, 18], ['H', 18], ['V', 20], ['H', 5], ['Z']]})
    else:
        bar = dict(kind='rect', x=3, y=18, width=16.5, height=3, rx=0,
                   fill='spot' if family == 'copper' else fill)
        if family in ('duotone', 'folded', 'prism'):
            bar['opacity'] = .4
        nodes.append(bar)
    return nodes


def exercise():
    old = catalog()
    plan = ex.assignments(old)
    raw = ex.encode(draft(plan))
    rows, _ = ex.register(old, plan, raw, None)
    ex.REGISTRATION, ex.IDENTITIES_640 = ex.digest(raw), identity_digest(rows)
    ex.RECEIPT = expansion_740.RECEIPT = None
    (ex.DIRECTORY / 'subjects.jsonl').write_bytes(raw)
    for index, ((family, key), owner) in enumerate(sorted(plan.owners.items()), 1):
        path = ROOT / ex.cell_path((family, key))
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(ex.encode([dict(id=key, family=family, author='fixture',
                                         origin=owner + ' scale test', license='MIT',
                                         nodes=markers(family, index))]))
    git('init', '-q')
    git('add', 'contract')
    git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid',
        'commit', '-qm', 'temporary scale fixture')
    head = git('rev-parse', 'HEAD').strip()
    proposal = ex.inspect_proposals(old, plan, CONTRACT / 'staged')
    reviews = ex.encode([dict(owner=owner, head=head, reviewer='test', selectionSHA256=value,
                              inputsSHA256=binding(dependencies(proposal, owner)),
                              evidenceSHA256='2'*64, code='accepted', pixels='accepted', rights='accepted')
                         for owner, value in proposal.group_hashes().items()])
    assert len(ex.lines(reviews)) == 80 and len(proposal.cells) == 4000
    receipt = ex.receipt(proposal, reviews)
    (ex.DIRECTORY / 'reviews.jsonl').write_bytes(reviews)
    (ex.DIRECTORY / 'selections.jsonl').write_bytes(proposal.inventory())
    (ex.DIRECTORY / 'receipt.json').write_bytes(receipt)
    ex.RECEIPT = ex.digest(receipt)
    start = time.monotonic()
    subjects, cells = successor()
    assert len(subjects) == 640 and len(cells) == 6400
    print(f'640 subjects / 6400 cells in {time.monotonic() - start:.2f}s', flush=True)
    # Replay the first legacy mask as a proposal after two complete batches.
    images = {f'solid/{i}': svg(markers('solid', i)) for i in range(1, 257)}
    images['solid/replay'] = images['solid/1']
    try:
        audit(images, ['solid/replay'])
    except subprocess.CalledProcessError as error:
        assert b'duplicate solid/1 solid/replay at 14' in error.stderr, error.stderr
    else:
        raise AssertionError('lost earlier masks across a batch boundary')
    if sys.platform == 'linux':
        import resource
        peak = resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss
        print(f'Peak child RSS {peak} KiB', flush=True)
        assert peak < 2 * 1024 * 1024, 'raster memory regression'


if __name__ == '__main__':
    assert (ROOT / '.scale-fixture').is_file() and not (ROOT / '.git').exists()
    exercise()
