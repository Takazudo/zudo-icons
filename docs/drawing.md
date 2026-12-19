# The same subject must read in every family

The [optical rules](#optical-rules), [family signatures](#family-signatures), [color guidance](#color-and-accessible-use) and [review procedure](#review-procedure-and-evidence) apply to every new drawing. The rest of this page records the original drawing study: 15 subjects in ten families (150 drawings) and seven proposed revisions, reviewed before the catalog grew to 240 subjects. The current package retains 142 original cells and all seven revisions and replaces Prism `team` with a new drawing; see [the I06 selection](package.md#i06-admission-and-review). The study sheets below show that seed set, not the current catalog.

## History: the original study

The fifteen columns are the initial vocabulary. All 150 originals remain in [originals](../contract/originals). The comparison view overlays only the seven named proposals in [candidates](../contract/candidates.jsonl). Candidate status confers no export permission. Independent review must confirm each choice before inclusion.

### Seven decisions for review

[![Originals on the left and candidates on the right, in monochrome at 14, 16, 18, 24, 32 and 96 pixels](proofs/pairs.png)](proofs/pairs.png)

Each row recommends the candidate. Three originals were exact copies of Solid. Four others touched the frame. Clearances below are the smallest empty border in pixels at 384 px, with an unclipped transparent gutter. Negative values indicate overflow.

| Family / subject | Clear pixels | Reading at small sizes and reason |
| --- | ---: | --- |
| Chisel / inbox | 16 → 16 | Separating the sloped lid from the tray opens a horizontal channel at 14. The notch and cut lower corners keep the tray legible. |
| Chisel / life-ring | 16 → 16 | A faceted outer rim and octagonal hole distinguish it from the circular Solid ring. Check the four small slots at 14 so it does not read as a stop sign. |
| Chisel / team | 16 → 16 | Two beveled heads and a shoulder gap keep the people count at 14. The narrow second profile needs the 18 px check too. |
| Folded / markdown | 0 → 16 | The arrow no longer ends flush right. The M and arrow still separate at 18. At 14 use with text because the fold is fine. |
| Folded / pattern | −1 → 15 | The upper diamond clears the edge. The tilted three-by-three rhythm remains distinct from the square Pixel lattice. Inspect the faint alternate diamonds at 14. |
| Prism / components | 0 → 16 | The lower diamond gains room on both axes. Four forms still read as one group at 14, including the separate upper circle. |
| Prism / rocket | −1 → 15 | The rotated fin no longer protrudes. At 14 the window is tiny but the diagonal body and separate exhaust survive. |

The last four use a centered 22/24 inset (stored scale 0.91666667, translated by 1 on both axes). No other cell gets that transform by default. Keep the three Chisel redraws in Chisel only. Do not apply a global fit, per-consumer tweak or family-wide recoloring to make variants.

**Shared contours need an explicit decision.** The candidate matrix has no two subjects with identical alpha in the same family. Between families, Duotone and Prism `team` have exactly the same two-person alpha mask, including the 45% second figure. Retain this one proposed exception for continuity of the small people symbol, subject to independent approval. If declined, redraw Prism before promotion. Never rely on the hue to communicate which subject is assigned.

Ignoring both paint and opacity also groups Copper/Duotone `pattern`, Solid/Prism `kanban`, `mind-map`, `pattern` and Solid with the two `team` variants. Retain these common arrangements provisionally because their differentiated layers or spot rhythm survive ordinary rendering. Limit these exceptions to the seed set. Recheck in mono. A new exact match or a new differing-ID lookalike blocks promotion until redrawn or explicitly justified.

## Optical rules

Use a square `0 0 24 24` viewBox with uniform scaling, a centered optical mass and normally one unit clear around painted edges, including joins, round caps and transformed corners. Overshoot that guide only where a pointed tip or curved terminal needs it. Require a positive clear gutter at 384 px. Keep critical gaps near two units or wider. Inspect actual rasterization before choosing a thinner gap. No non-scaling strokes, hidden clipping, host offsets or stretching to fill a box.

| CSS pixels | Fine 1.55 / Rounded 2 in device pixels at 1× | What to inspect |
| ---: | ---: | --- |
| 14 | 0.90 / 1.17 | Compact navigation. Recognize silhouette first. Check small counters, M and downward arrow, braces gap, tray notch and second head. |
| 16 | 1.03 / 1.33 | Pixel must resolve to one device pixel per source cell at 1×. Check small squares and baselines. |
| 18 | 1.16 / 1.50 | Primary navigation. Center in a 28 px slot with five pixels per side. Do not shift the child rail or disclosure. |
| 24 | 1.55 / 2.00 | Inspect joins, mirrored parts, tint seams and odd-even holes on the native grid. |
| 32 | 2.07 / 2.67 | Check weight against adjacent icons and Pixel's two-pixel lattice. |
| 96 and 384 | 4× and 16× the design grid | Inspect overshoot, miters and seams. Enlargements cannot certify the compact sizes. |

### Family signatures

The last column is the observed median alpha coverage at 14 / 18 px in the proposed set. Use it to flag outliers for inspection. Equalizing the weights would erase intentional differences.

| Slug | Construction and failure to watch | Coverage % |
| --- | --- | ---: |
| fine-line | Start at 1.55 units. Square caps, miter joins, straight spines. Keep the newspaper columns and rocket window open. | 25.9 / 25.9 |
| rounded | Start at 2. Round caps and joins, open curves and diagonal motion. Preserve the rotated component and generous book gutter. | 29.4 / 29.5 |
| chisel | Flat mass, 45° cut planes and visible stencil breaks. Use butt ends near 2.9 for line details. Avoid softened tips. | 36.1 / 36.0 |
| solid | Broad soft masses with transparent counters. Detail strokes near 3.05. Keep cube faces divided and the tray notch open. | 39.0 / 38.8 |
| duotone | Foreground near 2.1 where stroked with a 20–55% second layer. Keep an opaque anchor if the pale face disappears. | 28.6 / 28.6 |
| folded | Upper-left light, lower-right ink, overlapping planes and angled edges. Detail strokes near 2.45. The paper plane means launch. | 23.1 / 23.1 |
| pixel | Native 16 × 16 orthogonal cells at 1.5 units each. Use filled integer runs with a border. Never pixelate an outline by filter. | 35.2 / 35.2 |
| reverse | Rounded 21-unit tile inset 1.5 with transparent even-odd counters. Check newspaper bands against a changing surface. No white patches. | 55.3 / 55.4 |
| copper | Ink plus one spot role, often a bookmark, diamond or check. Start near 2.05 on lines. Keep a complete reading when the spot inherits ink. | 29.9 / 29.9 |
| prism | One stored hue per key and layered alpha. Start near 2.65 on stroked details. Check the negative center and full-strength anchor in mono. | 25.9 / 26.1 |

### Color and accessible use

`ink` maps to `currentColor`. Copper's `spot` accepts one validated host accent. Prism's `hue` uses the subject's explicit slot in the [design table](../contract/design.json) and the supplied theme. Without a known safe surface and theme, in mono, on selected or active rows and under forced colors, map both roles to foreground. Preserve meaningful cutouts. Use the system foreground in forced colors and leave color adjustment enabled. Never infer state, category or availability from hue alone.

[![Copper with the normal accent, an alternate blue, a rejected weak accent and selected foreground in both themes](proofs/accents.png)](proofs/accents.png)

The offline test linearizes sRGB and compares (lighter luminance + 0.05) / (darker + 0.05). It uses unrounded ratios for acceptance and rounds displayed results. For a single tint it first blends sRGB channels over the surface at the stated alpha and rounds to 8 bits. Test the final composite for multiple layers. These samples include blue alternatives #1359ad and #72dbff and reject #eeeeee and #333333 on the respective themes.

| Surface | Ink | Copper | Blue | Opaque Prism minimum | Prism at 45% |
| --- | ---: | ---: | ---: | ---: | ---: |
| #f2f3f2 | 9.32 | 5.65 | 6.17 | 4.71 | 1.85–2.03 |
| #f6e9dd | 8.70 | 5.27 | 5.76 | 4.39 | 1.81–1.98 |
| #242629 | 10.32 | 7.58 | 9.60 | 7.52 | 2.67–3.05 |
| #3a302b | 8.73 | 6.41 | 8.12 | 6.36 | 2.48–2.87 |

Require 3∶1 against adjacent colors for essential graphical marks and focus indicators, and 4.5∶1 for normal label text. See [WCAG non-text contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html). Pale layers, especially Prism's second person and Duotone's cube faces, can fall below 3∶1. Keep them decorative beside visible text. For a standalone informative use, supply a tested high-contrast rendering that retains all necessary features or provide visible equivalent text. Simply substituting ink while keeping faint alpha does not guarantee contrast.

Hide decorative inline SVGs with `aria-hidden="true" focusable="false"` or use empty alt for decorative images. Name the enclosing button or link once in the active language. A meaningful standalone graphic needs `role="img"` and an escaped localized accessible name or equivalent image alt. Do not add focus stops to decorative art. Keep a separate focusable target with an unobscured focus ring and keyboard activation. Test hover, focus, selection, disabled, RTL, zoom and forced colors. An external SVG image needs its own resolved foreground since it cannot inherit page color.

## Review procedure and evidence

1. Generate the [sheets](#regenerate-the-study-sheets) and compare the same cell across families at 14 and 18 first, then 16, 24, 32 and 96. Review light and dark color and mono at native zoom. Inspect at 1× and 2× in actual consumers before shipping. Check both language labels and hide them once to judge recognition. Compare against semantic neighbors such as gradient versus waves, list rows versus board columns and components versus a repeated motif.
2. Measure painted bounds in padded cells, alpha coverage as the sum of opacity divided by frame area, stroke weights, negative spaces, alignment and duplicate masks. Check for copied path runs even where colors differ. Any spill, missing counter, unseen essential detail, ambiguous label, unsafe content or unexplained clone blocks acceptance. Compare a flagged cell in its row and column and record a per-ID decision. Fix drawings at source.
3. Record tested commit, fixture, renderer/version, scale, output paths, measurements, exceptions, dispositions and reviewer. A second reviewer must inspect both code and pixels at the actual head. Keep partial sets outside release manifests. Recheck all cross-family and cross-batch collisions after integration. Never update baselines just to pass.

The initial proof used Inkscape 1.4 and Pillow 12.3.0. At 14, 16, 18, 24, 32, 96 and 384 px the 150 structured originals and seven structured alternatives each matched their corresponding vector drawing byte-for-byte as decoded RGBA pixels with fixed paints. The proposed set had zero overflow across those sizes, a minimum one-pixel clear border at 96 and six pixels at 384. The PNGs are review samples rendered from this repository with Inkscape at 96 dpi. The optional audit repeats the mask checks. Consumer screenshots, browser behavior and independent review remain separate gates.

## Regenerate the study sheets

Generate all comparison sheets of the original study in a new directory with `python3 -B tools/proof.py /tmp/icon-proof`. It needs only the Python standard library. Open the SVGs at 100% zoom. For the optional ink bounds and duplicate check, run `python3 -B tools/measure.py` with Inkscape and Pillow available. The sheets illustrate the contract and stay outside the package exports.

[![The original 15 subjects in ten families at 14 px on light](proofs/candidate-light-14.png)](proofs/candidate-light-14.png)
[![The original 15 subjects in ten families at 18 px on dark](proofs/candidate-dark-18.png)](proofs/candidate-dark-18.png)
