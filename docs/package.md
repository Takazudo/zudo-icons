# Build and verify the package

`npm run build` generates the package into `dist/` from the catalog and the reviewed drawings. This candidate is private and keeps the version `0.0.0-private.0`. A release repacks it, rewriting only `package.json` (version, repository, public access and removal of `private`) and the opening paragraph of `README.md`; see [RELEASE.md](../RELEASE.md). The package README that users read is [tools/package/README.md](../tools/package/README.md).

Use Linux x64 with the versions pinned in `mise.toml`. Run `mise install` in a clean checkout with a writable npm cache. The npm version matters: it decides the archive bytes that the candidate pin records.

```sh
npm ci --ignore-scripts
npm run format:md:check
npm exec -- playwright install chromium --only-shell
npm run build
npm test
node site/build.js
node site/test.js
```

`npm test` checks the catalog and every drawing, packs twice, compares the archive with the [candidate pin](../contract/i06/candidate.sha256), and installs it outside the checkout to exercise TypeScript, SSR and a browser. The reports in `evidence/` list every path, size, hash, export and network request.

## Contracts

- There is no root entry, CSS, JSX runtime or runtime dependency. Family registries are opt-in.
- `build` exists only under the `node` export condition. A browser bundle must reject it even for an empty selection, because the resolver can load every drawing. Pass only the resolved data or explicit icon imports to the browser.
- `package.json` `files` is a short pattern list because npm checks each entry against the whole tree, and thousands of literal entries made packing take over a minute. The tests compare the archive with a path list computed separately from the generator, so a stray or missing file still fails.
- Changing the catalog, artwork, package templates or package README changes the archive. Reproduce it from two clean builds, update the candidate pin, and plan a new release.
- The tests do not cover native Windows speech, IME composition or OS forced colors.

## I06 admission and review

To trace a packaged drawing, look up its family and ID in the [selection ledger](../contract/i06/selections.jsonl), then open its source record. The ledger names one source per cell and pins that file's SHA-256. New drawings require [provenance and rights review](delivery.md#source-of-truth-and-provenance).

- The [seed decisions](../contract/promotions.jsonl) cover the first 15 subjects: original drawings plus seven [reviewed alternatives](drawing.md#lasting-decisions-from-the-original-study). They stay in the repository as provenance, and the generator verifies their digests.
- The [staged drawings](../contract/staged) cover the other 225 subjects. Each record keeps its own author, origin and license.
- Prism `team` uses the separately drawn [NEW-A](../contract/i06/NEW-A.json), because the earlier version had the same alpha mask as Duotone `team`. The [study receipt](../contract/i06/receipt.json) records the state before admission.

Automated checks cover the grammar, painted bounds and exact duplicates. They cannot rule out every near-copy, so review the rendered result as well.
