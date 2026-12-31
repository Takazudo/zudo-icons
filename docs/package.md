# Build and verify the package

`npm run build` generates the package into `dist/` from the catalog and the reviewed drawings. This candidate is private and keeps the version `0.0.0-private.0`. A release repacks it, rewriting only `package.json` (version, repository, public access and removal of `private`) and the opening paragraph of `README.md`; see [RELEASE.md](../RELEASE.md). The package README that users read is [tools/package/README.md](../tools/package/README.md).

Production generation calls `generate.successor()` and stops without [verified admission](expansion.md#qualify-the-successor), including independent human rights review and the reviewed receipt digest. There is no fallback to the historical archive. Use a full checkout containing every reviewed commit.

Use Linux x64 with the versions pinned in `mise.toml`. Run `mise install` in a clean checkout with a writable npm cache. The npm version matters: it decides the archive bytes that the candidate pin records.

```sh
npm ci --ignore-scripts
npm run format:md:check
npm exec -- playwright install chromium --only-shell
python3 -B tools/test_package_fixture.py
```

This isolated test first reproduces the historical private archive and the public-format 0.2.0 archive against their existing pins. It then injects the staged catalog at the package API in memory, builds twice in separate temporary directories and exercises both private and offline rehearsal archives. It creates no review records or candidate pin. Fixture hashes cannot establish admission.

## Verify the admitted package

After the integration owner has completed admission, run these commands from the repository root.

```sh
python3 -B tools/proposals.py --complete
npm run build
python3 -B tools/test_package.py
```

On first use the last command prints a digest only after two identical clean packs and then stops at the missing pin. Independently reproduce and review that digest before recording its single lowercase hex line in `contract/candidate-740.sha256`. Preserve the [i06 pin](../contract/i06/candidate.sha256), the [undated 640-subject pin](../contract/candidate-640.sha256) and the [dated 640-subject pin](../contract/candidate-dated.sha256) of 0.4.0. From a clean checkout containing the reviewed new pin, run the following.

```sh
npm test
python3 -B tools/icons_release.py status
python3 -B tools/test_release_admission.py
python3 -B tools/rehearse_release.py --active
```

Expect `0.0.0-rehearsal.0`, `prepared: false` and no tag or attempt marker. Continue with the [offline parity checks](../RELEASE.md#offline-verification). Do not prepare a release.

`npm test` checks the catalog and every drawing, packs twice, compares the archive with the reviewed successor pin, and installs it outside the checkout to exercise TypeScript, SSR and a browser. The reports in `evidence/` list every path, size, hash, export and network request.

The 740 IDs across ten families give 7,400 leaves. Each contributes three files and two exports. Four shared modules and ten registries each add two files and one export. The manifest, README, license and private loader add four files. This gives 22,232 files and 14,814 exports. Checks compare exact paths, conditions and targets as well as counts.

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
