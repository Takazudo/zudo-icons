"""Compile only reviewed cells. The workbench and package have separate roots."""
import hashlib
import json
import shutil
import subprocess
from pathlib import Path
from xml.etree import ElementTree as ET

import expansion
import expansion_740
from subject_dates import dated_subjects
from art import ARITY, TRANSFORMS, element, load_art, validate
from check import CONTRACT, FAMILIES, ROOT, catalog, design, package_ids, read_json

if not __debug__:
    raise SystemExit('Python assertions required')

TOOLS = ROOT / 'tools'
DESCRIPTION = '{count} semantic icon IDs, each drawn in ten visual families, as typed data and SVG files.'
KEYWORDS = ['icons', 'icon-set', 'svg', 'svg-icons', 'typescript', 'esm', 'tree-shakeable']
TEMPLATES = TOOLS / 'package'


def compact(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False)


def promote(rows, subjects, originals, candidates):
    chosen = {}
    for row in rows:
        assert set(row) == {'family', 'id', 'batch', 'source'}
        family, key = pair = row['family'], row['id']
        assert pair not in chosen and pair in originals, pair
        assert subjects[key]['batch'] == row['batch'] == '00'
        assert row['source'] == ('candidate' if pair in candidates else 'original')
        nodes = (candidates if pair in candidates else originals)[pair]
        validate(nodes, family)
        chosen[pair] = nodes
    assert list(chosen) == sorted(originals)
    return chosen


I06 = CONTRACT / 'i06'
LEDGER = 'be40a007937c34b45378a896a5ba8e87d3095fa74826ec14ea3a10f6f89f4bc4'


def decisions(rows, subjects):
    pairs = [(f, k) for f in sorted(FAMILIES) for k in subjects]
    assert len(rows) == len(pairs) == 2400
    for row, (family, key) in zip(rows, pairs):
        assert set(row) == {'family', 'id', 'batch', 'source', 'sha256'}
        assert (row['family'], row['id'], row['batch']) == (family, key, subjects[key]['batch'])
        assert row['source'] in ('original', 'candidate', 'staged', 'NEW-A')
    # Bind the exact reviewed choices, including their source byte hashes.
    assert hashlib.sha256(''.join(compact(r) + '\n' for r in rows).encode()).hexdigest() == LEDGER


def _legacy(subjects, inputs):
    def digest(path):
        return expansion.digest(inputs[path])

    from staged import inspect
    assert not I06.is_symlink() and not (CONTRACT / 'originals').is_symlink()
    assert digest(I06 / 'selections.jsonl') == LEDGER
    assert digest(I06 / 'candidate.sha256') == 'aacd81c3002dbb240dbe4fbd5e20dcbe47f58a6995c5d5cb6b136fc6dfffcaf4'
    rows = list(map(read_json, inputs[I06 / 'selections.jsonl'].splitlines()))
    decisions(rows, subjects)
    receipt = I06 / 'receipt.json'
    assert digest(receipt) == '3da3556277356ba1a81a04354b0eb5996c2267c7ea30d5e8099bee9d4c421f2f'
    proof = read_json(inputs[receipt])
    for name, sha in proof['contractSHA256'].items():
        if name.startswith('contract/'):
            assert digest(ROOT / name) == sha
    seeds = list(map(read_json, inputs[CONTRACT / 'promotions.jsonl'].splitlines()))
    cells = promote(seeds, subjects, *load_art(CONTRACT, FAMILIES, subjects, read_json, inputs))
    staged = CONTRACT / 'staged'
    for key, subject in subjects.items():
        if subject['batch'] != '00':
            inspect(staged / key, subjects, subject['batch'], cells, inputs)
    for row in rows:
        family, key, source = row['family'], row['id'], row['source']
        if source == 'NEW-A':
            path = I06 / 'NEW-A.json'
            assert (family, key) == ('prism', 'team')
            assert digest(path) == proof['sourceSHA256']['NEW-A.json']
            study = read_json(inputs[path])
            assert (study['family'], study['id'], study['license']) == (family, key, 'MIT')
            validate(study['nodes'], family)
            cells[family, key] = study['nodes']
        elif source == 'staged':
            path = staged / key / (family + '.json')
        elif source == 'candidate':
            path = CONTRACT / 'candidates.jsonl'
        else:
            path = CONTRACT / 'originals' / (family + '.jsonl')
        assert digest(path) == row['sha256'], path
    assert len(cells) == 2400
    return cells


def inspect_tree(subjects=None, owner=None, *, masks=True):
    inputs = expansion.snapshot()
    captured = catalog(inputs)
    assert subjects is None or subjects == captured
    subjects = captured
    plan = expansion.assignments(subjects, inputs)
    proposal = expansion.inspect_proposals(subjects, plan, CONTRACT / 'staged', owner, inputs)
    legacy = _legacy(subjects, inputs)
    assert set(legacy) == {(f, k) for f in FAMILIES for k in subjects}
    if expansion.RECEIPT is not None:
        expansion.verify_receipt(proposal)
    expansion.check_geometry(legacy, proposal.cells)
    # A single mask index across old and pending cells, including the other writers.
    # Only a caller that runs the larger index of the second expansion may skip it.
    if not masks:
        proposal.unchanged()
        return legacy, proposal
    try:
        audit({f'{f}/{k}': svg(nodes) for (f, k), nodes in (legacy | proposal.cells).items()},
              [f'{f}/{k}' for f, k in proposal.cells])
    except subprocess.CalledProcessError as error:
        raise ValueError(error.stderr.decode()) from error
    proposal.unchanged()
    return legacy, proposal


def admit(subjects):
    """Historical i06 selection for the original gallery and archive."""
    legacy, _ = inspect_tree(subjects)
    return legacy


def successor():
    """Only production input for the expanded package."""
    legacy, proposal = inspect_tree(masks=expansion_740.RECEIPT is None)
    expansion.verify_receipt(proposal)
    from proposals import review_sources
    review_sources(proposal, proposal.inputs[expansion.DIRECTORY / 'reviews.jsonl'])
    proposal.unchanged()
    cells = legacy | proposal.cells
    assert len(cells) == 6400
    assert set(cells) == {(f, k) for f in FAMILIES for k in proposal.subjects}
    return expansion_740.extend(proposal.subjects, cells, proposal.inputs, proposal.cells)


def svg(nodes, colors=None):
    root = ET.Element('svg', xmlns='http://www.w3.org/2000/svg', viewBox='0 0 24 24', fill='none')
    if colors is None:
        colors = dict.fromkeys(('spot', 'ink', 'hue'), 'currentColor')
    root.extend(element(node, colors) for node in nodes)
    return ET.tostring(root, encoding='unicode') + '\n'


def audit(images, pending=()):
    command = ['node', TOOLS / 'extent.js']
    if pending:
        command.append('--proposals')
        images = dict(cells=images, pending=pending)
    subprocess.run(command, input=compact(images).encode(), check=True, stderr=subprocess.PIPE)


def declarations(groups):
    text = ''
    for name, values in groups.items():
        text += f'export type {name} = ' + ' | '.join(map(compact, values)) + '\n'
        text += f'export declare function is{name}(value: unknown): value is {name}\n'
    commands = [f'readonly ["{op}"' + ',number' * arity + ']'
                for letter, arity in ARITY.items() for op in (letter, letter.lower())]
    transforms = ['readonly ' + compact([name, *args])
                  for name, options in TRANSFORMS.items() for args in sorted(options)]
    return (text + 'export type Command = ' + ' | '.join(commands) +
            '\nexport type Transform = ' + ' | '.join(transforms) +
            '\n' + (TEMPLATES / 'types.d.ts').read_text())


def compile_package():
    subjects, cells = successor()
    # Only IDs from the frozen i06 and expansion registrations may have unknown dates.
    original = catalog()
    legacy = original.keys() | expansion.assignments(original).batches.keys()
    raw = expansion.source(CONTRACT / 'subject-dates.jsonl')
    return _render(dated_subjects(subjects, raw, legacy=legacy), cells)


def historical_package():
    legacy, proposal = inspect_tree()
    return _render(catalog(proposal.inputs), legacy, historical=True)


def _render(subjects, cells, *, historical=False):
    assert list(subjects) == (list(catalog()) if historical else package_ids())
    assert set(cells) == {(f, k) for f in FAMILIES for k in subjects}
    config = design()
    images = {f'{f}/{k}': svg(nodes) for (f, k), nodes in cells.items()}
    keys = list(subjects)
    groups = dict(Id=list(subjects), Family=FAMILIES, Drawable=keys)
    files, exports = {}, {}

    def module(path, js, types):
        files[path + '.js'] = js
        files[path + '.d.ts'] = types
        exports['./' + path] = {'types': './' + path + '.d.ts', 'import': './' + path + '.js'}

    public = [{k: v for k, v in row.items() if k != 'batch'} for row in subjects.values()]
    module('metadata', f'export const subjects = {compact(public)};\nexport const design = {compact(config)};\n',
           (TEMPLATES / ('i06-metadata.d.ts' if historical else 'metadata.d.ts')).read_text())
    module('validate', ''.join(f'export const is{name} = value => {compact(values)}.includes(value);\n'
                               for name, values in groups.items()), declarations(groups))
    module('build', (TEMPLATES / 'build.js').read_text(), (TEMPLATES / 'build.d.ts').read_text())
    module('svg', (TEMPLATES / 'svg.js').read_text(), (TEMPLATES / 'svg.d.ts').read_text())
    # Only Node build tools should resolve the graph of all promoted leaves.
    exports['./build'] = {'node': exports['./build']}
    loaders = ['export const loaders = {']
    for family in sorted(FAMILIES):
        loaders.append(f'  "{family}": {{')
        imports, bindings = [], []
        for index, key in enumerate(keys):
            nodes = cells[family, key]
            path = f'styles/{family}/icons/{key}'
            leaf = dict(family=family, id=key, viewBox=config['viewBox'], nodes=nodes)
            module(path, f'export default {compact(leaf)};\n',
                   'import type {Leaf} from "../../../validate.js";\n'
                   f'declare const icon: Leaf<"{family}","{key}">;\nexport default icon;\n')
            files[path + '.svg'] = images[f'{family}/{key}']
            exports['./' + path + '.svg'] = './' + path + '.svg'
            imports.append(f'import i{index} from "./icons/{key}.js";')
            bindings.append(f'"{key}":i{index}')
            loaders.append(f'    "{key}": () => import("./{path}.js"),')
        loaders.append('  },')
        module(f'styles/{family}/registry',
               '\n'.join(imports) + '\nexport default {' + ','.join(bindings) + '};\n',
               'import type {Drawable, Leaf} from "../../validate.js";\n'
               f'declare const registry: {{readonly [K in Drawable]: Leaf<"{family}", K>}};\n'
               'export default registry;\n')
    files['loaders.js'] = '\n'.join(loaders) + '\n};\n'
    files['LICENSE'] = (ROOT / 'LICENSE').read_text()
    files['README.md'] = (TEMPLATES / ('i06.md' if historical else 'README.md')).read_text()
    manifest = dict(name='@takazudo/zudo-icons', version='0.0.0-private.0', private=True,
                    description=DESCRIPTION.format(count=len(keys)),
                    keywords=KEYWORDS, homepage='https://zudo-icons.zudolab.dev/',
                    bugs=dict(url='https://github.com/Takazudo/zudo-icons/issues'),
                    type='module', license='MIT', sideEffects=False,
                    # npm evaluates each entry against the whole tree: over 7,000 literal paths took over a minute.
                    files=['*.js', '*.d.ts', 'styles'], exports=dict(sorted(exports.items())))
    files['package.json'] = json.dumps(manifest, indent=2) + '\n'
    return files


def write_package(files, out):
    # Only the local, disposable output tree can be replaced.
    if out == ROOT / 'dist' and out.exists():
        shutil.rmtree(out)
    out.mkdir()
    for name, text in sorted(files.items()):
        path = out / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding='utf8', newline='\n')
        path.chmod(0o644)  # npm retains mode bits, including a restrictive caller umask.
    print(len(files), 'package files')


if __name__ == '__main__':
    write_package(compile_package(), ROOT / 'dist')
