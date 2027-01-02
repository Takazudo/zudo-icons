# Catalog and semantic IDs

The [original 240 subjects](../contract/subjects.jsonl), the [400 additions](../contract/expansion/subjects.jsonl) and the [100 later additions](../contract/expansion-740/subjects.jsonl) each use one UTF-8 JSON object per line in ascending ASCII ID order. [The design table](../contract/design.json) fixes family names, viewBox, optical sizes and the palette. These files are independent of vector imports. The package exposes the same data through `@takazudo/zudo-icons/metadata` without the internal `batch` and `compare` fields.

## Assign and look up subjects

- Persist only `id` (a lowercase kebab-case key) for each assignment. Family is a separate project choice. Category, label, language, path, display order, color and search rank can never change the assigned meaning.
- `label.en` and `label.ja` name the same sense. `aliases` are search terms in each language. Normalize query and terms with NFKC, case fold and collapse whitespace for lookup. Prefer exact IDs and labels, then aliases with category context. Show ambiguous matches for a person to choose. Empty input or no match makes no assignment.
- `category` supplies domain context. `near` lists related IDs to compare, never redirects. Use `map` for an overview, `tree` for page hierarchy, `folder-tree` for paths and `sitemap` for reporting lines. Use `check` for confirmation, `success` for a completed outcome and `list-checks` for several tasks. A launch can be a rocket or a paper plane. Its ID stays `rocket`.
- `prismSlot` is an explicit zero-based palette index. `batch` is a source partition, never a public namespace. All 740 keys have reviewed artwork across every family. Check membership before lookup.

## Change the catalog

- Keep keys stable when correcting labels and search terms. The i06 receipt pins the exact bytes of `contract/subjects.jsonl`. Preserve that history and use a separately reviewed successor for changes. See the [expansion procedure](expansion.md). A rename requires a documented, direct old-key alias to a live key, deprecation period, collision checks and migration notes. Removing a key or changing its meaning is breaking. Never recycle IDs or turn a local alias into a global redirect.
- The identity checksum pins ID, batch and slot per line, with one space between fields and a final LF. Review any change to that mapping explicitly.
- Every admitted change to the catalog or artwork changes the packed bytes and therefore needs a new [release](../RELEASE.md).

## Subject dates

The [date table](../contract/subject-dates.jsonl) has one row per ID in ASCII order. The generator joins it after admission. The `subjects` array from `@takazudo/zudo-icons/metadata` keeps its original order and includes two read-only fields per ID. Each `DatedSubject` remains assignable to the original `Subject` type.

- `createdDate` is the first day the collection accepted the ID.
- `updatedDate` starts on that day. Advance it for an accepted change in meaning, related subjects or drawing in any of the ten families. Preserve the history across renames, formatting, regeneration and repository moves.
- Use real calendar dates in Asia/Tokyo as `YYYY-MM-DD`. New IDs require both dates. Unknown historical dates may be `null`. An update cannot precede creation.

[Admission of the first 240](https://github.com/Takazudo/zudo-icons/pull/49) was on 2026-12-17. The [400 additional subjects](https://github.com/Takazudo/zudo-icons/pull/283) entered [main](https://github.com/Takazudo/zudo-icons/pull/197) on 2026-12-27. The registration added 192 public reverse `near` links to 127 older IDs, so those IDs also have an update on 2026-12-27. The other 113 kept both original dates. Compare the two metadata exports from 0.2.0 and 0.3.0 to reproduce this distinction. The [100 later subjects](https://github.com/Takazudo/zudo-icons/pull/299) were accepted on 2026-12-31. They added public reverse links to 121 older IDs, which have an update on that day.

The Gallery defaults to catalog order. The `sort` query accepts `created-asc`, `created-desc`, `updated-asc` and `updated-desc`. Equal dates retain catalog order, and unknown dates always come last. Search, category and style changes keep the selected order.
