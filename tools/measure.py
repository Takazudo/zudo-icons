"""Optional pixel audit with Inkscape and Pillow. Writes only temporary files."""

import os
import subprocess
import tempfile
from collections import defaultdict
from pathlib import Path
from statistics import median
from xml.etree import ElementTree as ET

from PIL import Image

from art import load_art
from check import CONTRACT, FAMILIES, catalog, read_json
from proof import ORDER, SIZES, glyph, write


def measure(art, px, directory, label):
    pad = max(4, px // 8)
    pitch = px + 2 * pad
    svg = ET.Element('svg', xmlns='http://www.w3.org/2000/svg',
                     width=str(pitch * 15), height=str(pitch * 10))
    cells = {}
    for row, family in enumerate(FAMILIES):
        for col, subject in enumerate(ORDER):
            key = family, subject
            x, y = col * pitch + pad, row * pitch + pad
            cells[key] = (x, y)
            glyph(svg, art[key], dict.fromkeys(['ink', 'spot', 'hue'], '#000000'), x, y, px)
    path = directory / f'{label}-{px}.svg'
    write(svg, path)
    subprocess.run(['inkscape', '--export-type=png', str(path)], check=True,
                   env={**os.environ, 'XDG_CONFIG_HOME': str(directory),
                        'XDG_CACHE_HOME': str(directory)})
    alpha = Image.open(path.with_suffix('.png')).getchannel('A')
    assert alpha.size == (pitch * 15, pitch * 10)
    coverage, identical, margins = defaultdict(list), defaultdict(list), {}
    for key, (x, y) in cells.items():
        cell = alpha.crop((x - pad, y - pad, x + px + pad, y + px + pad))
        left, top, right, bottom = cell.getbbox()
        margin = min(left, top, pitch - right, pitch - bottom) - pad
        margins[key] = margin
        family, subject = key
        mass = sum(i * count for i, count in enumerate(cell.histogram())) / (255 * px * px)
        coverage[family].append(mass)
        identical[cell.tobytes()].append(key)
    print(label, px, 'median alpha coverage %', *(round(100 * median(coverage[f]), 1) for f in FAMILIES))
    duplicates = [group for group in identical.values() if len(group) > 1]
    print('identical alpha', duplicates)
    print('minimum clear pixels', min(margins.values()), 'overflow',
          {k: v for k, v in margins.items() if v < 0})
    if px == 384:
        print('edge contacts', {k: v for k, v in margins.items() if v <= 0})
    return margins, duplicates


if __name__ == '__main__':
    if not __debug__:
        raise SystemExit('Run without Python optimization')
    original, alternatives = load_art(CONTRACT, FAMILIES, catalog(), read_json)
    with tempfile.TemporaryDirectory() as tmp:
        before, _ = measure(original, 384, Path(tmp), 'original')
        for size in (*SIZES, 384):
            after, duplicates = measure(original | alternatives, size, Path(tmp), 'candidate')
            assert min(after.values()) >= 0 and (size < 96 or min(after.values()) > 0)
            assert duplicates == [[('duotone', 'team'), ('prism', 'team')]]
            if size == 384:
                for k in alternatives:
                    print(k, 'clear pixels', before[k], '->', after[k])
