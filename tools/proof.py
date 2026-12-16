"""Render review sheets only. No raw markup from source files is accepted."""

import sys
from pathlib import Path
from xml.etree import ElementTree as ET

from art import element, load_art
from check import CONTRACT, FAMILIES, catalog, design, read_json, spot_color

ORDER = ('rocket book-open components markdown braces newspaper list-checks '
         'mind-map kanban pattern gradient waves inbox team life-ring').split()
SIZES = (14, 16, 18, 24, 32, 96)


def canvas(w, h, background):
    svg = ET.Element('svg', xmlns='http://www.w3.org/2000/svg', width=str(w), height=str(h))
    ET.SubElement(svg, 'rect', width=str(w), height=str(h), fill=background)
    return svg


def text(svg, x, y, label, ink, size=12, anchor='start'):
    ET.SubElement(svg, 'text', x=str(x), y=str(y), fill=ink, **{
        'font-family': 'DejaVu Sans', 'font-size': str(size), 'text-anchor': anchor
    }).text = label


def glyph(svg, nodes, colors, x, y, px):
    group = ET.SubElement(svg, 'g', fill='none', transform=f'translate({x} {y}) scale({px/24})')
    group.extend(element(n, colors) for n in nodes)


def grid(art, subjects, config, mode, px, mono=False):
    dark = mode == 'dark'
    bg, ink = ('#242629', '#d3d5d9') if dark else ('#f2f3f2', '#3a4146')
    pitch = max(76, px + 16)
    step = max(44, px + 16)
    svg = canvas(126 + pitch * 15, 82 + step * 10, bg)
    text(svg, 16, 28, f'{px} px   /   {mode}   /   {"mono" if mono else "color"}', ink, 16)
    for col, subject in enumerate(ORDER):
        x = 124 + col * pitch + pitch // 2
        text(svg, x, 57, subject, ink, 10, 'middle')
        for row, family in enumerate(FAMILIES):
            y = 66 + row * step + step // 2
            if col == 0:
                text(svg, 16, y + 4, config['families'][family], ink)
            hue = config['prism'][subjects[subject]['prismSlot']][mode]
            colors = dict(ink=ink, spot=ink if mono else config['copper'][mode],
                          hue=ink if mono else hue)
            glyph(svg, art[family, subject], colors, x - px // 2, y - px // 2, px)
    return svg


def pairs(original, candidates):
    svg = canvas(866, 906, '#f2f3f2')
    ink = '#30383e'
    text(svg, 20, 30, 'Original', ink, 17)
    text(svg, 444, 30, 'Candidate', ink, 17)
    for offset in (0, 424):
        for x, px in zip((36, 82, 130, 182, 242, 350), SIZES):
            text(svg, x + offset, 54, str(px), ink, 11, 'middle')
    for i, (key, variant) in enumerate(candidates.items()):
        y = 122 + 120 * i
        for offset, nodes in [(0, original[key]), (424, variant)]:
            text(svg, 20 + offset, y - 27, '  /  '.join(key), ink)
            for x, px in zip((36, 82, 130, 182, 242, 350), SIZES):
                left, top = x + offset - px // 2, y - px // 2
                if px == 96:
                    ET.SubElement(svg, 'rect', x=str(left), y=str(top),
                                  width='96', height='96', fill='#ffffff')
                glyph(svg, nodes, dict.fromkeys(('ink', 'hue', 'spot'), ink), left, top, px)
    return svg


def accents(art, config):
    svg = canvas(760, 340, '#f2f3f2')
    for dark, bg, ink, alt, weak in [
        (False, '#f2f3f2', '#3a4146', '#1359ad', '#eeeeee'),
        (True, '#242629', '#d3d5d9', '#72dbff', '#333333'),
    ]:
        mode = 'dark' if dark else 'light'
        x = 380 if dark else 0
        ET.SubElement(svg, 'rect', x=str(x), y='0', width='380', height='340', fill=bg)
        text(svg, x + 20, 32, 'Copper   /   ' + mode, ink, 17)
        for row, (name, color) in enumerate([('Default', config['copper'][mode]),
                                               ('Alternate', alt), ('Weak → ink', weak),
                                               ('Selected', ink)]):
            y = 78 + 69 * row
            text(svg, x + 20, y + 5, name, ink)
            colors = dict(ink=ink, spot=spot_color(color, bg, ink))
            for col, key in enumerate(['components', 'rocket', 'team', 'life-ring']):
                glyph(svg, art['copper', key], colors, x + 116 + col * 64, y - 16, 32)
    return svg


def write(svg, path):
    with path.open('xb') as out:
        ET.ElementTree(svg).write(out, encoding='utf-8')


if __name__ == '__main__':
    if not __debug__ or len(sys.argv) != 2:
        raise SystemExit('Usage: python3 -B tools/proof.py NEW_DIRECTORY')
    destination = Path(sys.argv[1])
    subjects, config = catalog(), design()
    original, candidates = load_art(CONTRACT, FAMILIES, subjects, read_json)
    destination.mkdir()
    write(pairs(original, candidates), destination / 'pairs.svg')
    write(accents(original, config), destination / 'accents.svg')
    for mode in ('light', 'dark'):
        for px in SIZES:
            for name, art, mono in [('original', original, False),
                                    ('candidate', original | candidates, False),
                                    ('mono', original | candidates, True)]:
                write(grid(art, subjects, config, mode, px, mono),
                      destination / f'{name}-{mode}-{px}.svg')
