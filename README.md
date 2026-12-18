# Zudo Icons

One subject, ten drawing families. A project can switch family or turn icons off without losing its choices. This repository builds and releases [`@takazudo/zudo-icons`](https://www.npmjs.com/package/@takazudo/zudo-icons). The [I06 catalog](docs/package.md) covers 240 subjects in all ten families, with 2,400 explicit decisions. Every release follows [the version-aware procedure](RELEASE.md).

AI agents generated Zudo Icons and its icon collection under project direction. Use the [bilingual drawing recipes](site/recipes.json) to design a project-local icon. To contribute to the collection, record the drawing’s origin and follow the [authorship and review requirements](docs/delivery.md#source-of-truth-and-provenance).

Run `python3 -B tools/check.py` with Python 3.10 or newer. For the full **icon-contract** check, use [the pinned build and test commands](docs/package.md). See [the packaged API guide](tools/package/README.md) for static imports and subset selection.

## Find a subject

[The catalog](contract/subjects.jsonl) has one UTF-8 JSON object per line in ascending ASCII ID order. [The design table](contract/design.json) fixes family names, viewBox, optical sizes and the palette. Both files are independent of vector imports.

- Persist only `id` (a lowercase kebab-case key) for each assignment. Family is a separate project choice. Category, label, language, path, display order, color and search rank can never change the assigned meaning.
- `label.en` and `label.ja` name the same sense. `aliases` are search terms in each language. Normalize query and terms with NFKC, case fold and collapse whitespace for lookup. Prefer exact IDs and labels, then aliases with category context. Show ambiguous matches for a person to choose. Empty input or no match makes no assignment.
- `category` supplies domain context. `near` lists related IDs to compare, never redirects. Use `map` for an overview, `tree` for page hierarchy, `folder-tree` for paths and `sitemap` for reporting lines. Use `check` for confirmation, `success` for a completed outcome and `list-checks` for several tasks. A launch can be a rocket or a paper plane. Its ID stays `rocket`.
- `prismSlot` is an explicit zero-based palette index. `batch` is a source partition, never a public namespace. All 240 keys have reviewed artwork across every family. Check membership before lookup.
- Correct labels and search terms in place. A rename requires a documented, direct old-key alias to a live key, deprecation period, collision checks and migration notes. Removing a key or changing its meaning is breaking. Never recycle IDs or turn a local alias into a global redirect. The identity checksum pins ID, batch and slot per line, with one space between fields and a final LF. Review any change to that mapping explicitly.

MIT licensed. Contribute only original drawings with traceable authorship.

## Review the first 150 drawings

- [Visual decisions, comparisons and acceptance rubric](docs/drawing.md)
- [Vector grammar, SSR, subset and release requirements](docs/delivery.md)
- [Original structured masters](contract/originals) and [seven separate candidates](contract/candidates.jsonl)

Generate all comparison sheets in a new directory with `python3 -B tools/proof.py /tmp/icon-proof`. Open the SVGs at 100% zoom. For the optional ink bounds and duplicate check, use `python3 -B tools/measure.py` with Inkscape and Pillow available. The source-only check needs just the standard library. The review sheets are illustrations of the contract and stay outside package exports.

[![Ten families at 14 px on light](docs/proofs/candidate-light-14.png)](docs/proofs/candidate-light-14.png)
[![Ten families at 18 px on dark](docs/proofs/candidate-dark-18.png)](docs/proofs/candidate-dark-18.png)
