# Catalog and semantic IDs

[The catalog](../contract/subjects.jsonl) has one UTF-8 JSON object per line in ascending ASCII ID order. [The design table](../contract/design.json) fixes family names, viewBox, optical sizes and the palette. Both files are independent of vector imports. The package exposes the same data through `@takazudo/zudo-icons/metadata` without the internal `batch` field.

## Assign and look up subjects

- Persist only `id` (a lowercase kebab-case key) for each assignment. Family is a separate project choice. Category, label, language, path, display order, color and search rank can never change the assigned meaning.
- `label.en` and `label.ja` name the same sense. `aliases` are search terms in each language. Normalize query and terms with NFKC, case fold and collapse whitespace for lookup. Prefer exact IDs and labels, then aliases with category context. Show ambiguous matches for a person to choose. Empty input or no match makes no assignment.
- `category` supplies domain context. `near` lists related IDs to compare, never redirects. Use `map` for an overview, `tree` for page hierarchy, `folder-tree` for paths and `sitemap` for reporting lines. Use `check` for confirmation, `success` for a completed outcome and `list-checks` for several tasks. A launch can be a rocket or a paper plane. Its ID stays `rocket`.
- `prismSlot` is an explicit zero-based palette index. `batch` is a source partition, never a public namespace. All 240 keys have reviewed artwork across every family. Check membership before lookup.

## Change the catalog

- Correct labels and search terms in the existing record; the key stays the same. Because `contract/i06/receipt.json` pins the SHA-256 of `contract/subjects.jsonl` and `tools/generate.py` pins that receipt, a correction is a reviewed change that updates both pins together. A rename requires a documented, direct old-key alias to a live key, deprecation period, collision checks and migration notes. Removing a key or changing its meaning is breaking. Never recycle IDs or turn a local alias into a global redirect.
- The identity checksum pins ID, batch and slot per line, with one space between fields and a final LF. Review any change to that mapping explicitly.
- Every change to the catalog or artwork changes the packed bytes and therefore needs a new [release](../RELEASE.md).
