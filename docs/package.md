# The private seed package contains 15 drawable IDs in every family

Use Linux x64, Node 24.19.0, npm 11.9.0 and Python 3.12.14. The root and the generated package are private. The seed version is a local fixture. Start in a clean checkout with a writable npm cache.

```sh
npm ci --ignore-scripts
npm exec -- playwright install chromium --only-shell
npm run build
npm test
```

The build replaces disposable `dist/` after source admission. See [imports and rendering](../tools/package/README.md) and [the three example renderers](../tools/consumer/render.js). Use `@takazudo/zudo-icons/build` from a Node ESM build step (TypeScript `NodeNext`). Its `node` export condition covers both the declarations and the asynchronous resolver. A browser bundle must reject the import even for an empty selection because the resolver can load every promoted cell. Pass only the selected data or explicit leaf imports to the browser. It imports literal leaves and returns serializable values in ASCII order. Registries are opt-in. No root entry, CSS, JSX runtime or runtime npm dependency ships.

## Promotion requires an explicit decision for every cell

[The ledger](../contract/promotions.jsonl) selects 143 originals and all seven approved alternatives from [the review](https://github.com/Takazudo/zudo-icons/pull/3#issuecomment-7777464226). The original study and alternatives retain their separate hashes. The generator requires exact key coverage, batch, source choice, ordering and grammar. It rejects optimized Python. The raster audit uses transformed bounds plus a padded monochrome render at 14, 16, 18, 24, 32 and 384 px. It requires nonempty paint, no escaped pixels and a positive clear margin at 384. The bounds are approximate and exact raster comparison cannot detect every near-copy. Human visual review remains mandatory.

The sole equal monochrome mask exception is Duotone and Prism `team`, limited to the frozen seed pair. B09 must propose a distinct Prism version for separate review before I06, without overwriting the originals. Remove the exception after approval. Keep visible text for every meaning until essential marks have verified contrast. Preserve the host control, label and focus. Do not depend on translucent details or accent colors.

### Batch workers own only their assigned directories

The catalog's two-digit batch is the assignment. For each reserved ID write only `contract/staged/<id>/<family>.json`, one file per family with exactly `id`, `family`, `author`, `origin`, `license` (MIT) and `nodes`. Use the [source grammar](delivery.md). Check an individual completed ID with `python3 -B tools/staged.py 01 home` or all 15 assigned IDs with `python3 -B tools/staged.py 01`. The command rejects mismatched ownership, missing families, malformed or duplicate art and collisions with promoted cells. It leaves the package untouched. Run the seed suite to detect unintended changes. Staged drawings are deliberately absent from the tarball.

Submit label corrections for serial integration. The integration owner alone updates shared metadata, the promotion reader and ledger, lockfile, package inventory and digest after provenance and independent visual approval. Recheck every batch together and compare all sheets before expanding the seed allowlist. B09's team correction requires a separate owner decision outside its 15 new IDs.

## Independent inventories make drift visible

The suite regenerates twice from clean output, checks exact tar paths, modes, bytes and hashes, and compares both archives with [the reviewed digest](../contract/seed.sha256). On intentional changes inspect the inventory and review the cause before changing the pin. The baseline has 480 files, 313 exported paths, 57,681 packed bytes and 346,248 installed file bytes excluding filesystem overhead. The npm pack format preserves file permissions, so generated files use 0644.

The consumer runs outside the checkout with an offline lockfile install and the actual tarball. TypeScript checks every leaf plus invalid imports. Node compares the source, registry, resolver and installed vectors. Both Preact and zudo-react SSR rasterizations match standalone SVG at 96 px. Chromium checks two hydrated roots, DOM rendering, keyboard focus, forced monochrome, external images, CSP and cold and warm loads. A stable display name preserves zudo-react island identity after minification.

The CI artifact contains `pack.json` (file bytes and SHA-256), `imports.json` (literal exports) and `browser.json` (esbuild inputs, files, compression, deltas, browser requests and warm server hits). Local copies and the test archive live in ignored `evidence/`. No test archive is uploaded.

### Disabled output matches the absent fixture byte for byte

Chromium 141.0.7390.37, Playwright 1.56.1 and esbuild 0.28.2 on Linux. Deltas in bytes sum per-file sizes relative to the 80-byte HTML page. Compression is measured offline, excluding headers. All fixtures have zero CSS.

| Fixture | Raw delta | gzip | Brotli | Cold assets after HTML |
| --- | ---: | ---: | ---: | --- |
| Absent or disabled | 0 | 0 | 0 | None |
| Rounded rocket | 1585 | 843 | 751 | app.js |
| Rocket twice | 1594 | 845 | 754 | app.js, same single leaf |
| Four assignments, three Rounded leaves | 2485 | 1045 | 926 | app.js |
| Same IDs, Folded | 2504 | 930 | 841 | app.js |
| Two external images | 517 | 326 | 283 | rocket.svg once |
| Rounded → Folded → Rounded | 19836 | 3996 | 3393 | app.js, renderer.js, rounded.js, then folded.js |
| Both hydration runtimes | 66994 | 23740 | 21342 | app.js including both frameworks |

The picker requests a full selected registry (8,466 raw bytes for Rounded and 9,720 for Folded) and discards stale results. Native module downloads cannot be aborted. Warm navigation reached the server for HTML only. The fixtures measure package consumption, not production product budgets. Product-specific cancellation, recovery, responsive layouts, no-JS navigation, accessibility and visual comparisons remain integration work.

I03 depends on acceptance of this package. That work must separate the publishable manifest from this private seed preview, enforce reviewed release inputs, provenance and registry readback, and implement the release procedure and admission tests. No release or hosting operation is part of these checks.
