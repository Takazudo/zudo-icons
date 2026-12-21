# Build and verify the package

`npm run build` generates the package from the catalog into `dist/`: 240 subjects with a drawing in each of ten families. The repository root and this generated candidate are private and carry the local fixture version `0.0.0-private.0`. A release repacks the candidate with only `package.json` (version, repository, public access and removal of `private`) and the opening paragraph of `README.md` rewritten, and pins the result in a reviewed manifest; see [RELEASE.md](../RELEASE.md). The consumer-facing package README comes from [tools/package/README.md](../tools/package/README.md).

Use Linux x64 with the versions pinned in `mise.toml`: Node 24.19.0, npm 11.9.0 and Python 3.12.14. Run `mise install` in a clean checkout with a writable npm cache.

```sh
npm ci --ignore-scripts
npm run format:md:check
npm exec -- playwright install chromium --only-shell
npm run build
npm test
node site/build.js
node site/test.js
```

The build replaces disposable `dist/` after source admission. See [imports and rendering](../tools/package/README.md) and [the three example renderers](../tools/consumer/render.js). Use `@takazudo/zudo-icons/build` from a Node ESM build step (TypeScript `NodeNext`). Its `node` export condition covers both the declarations and the asynchronous resolver. A browser bundle must reject the import even for an empty selection because the resolver can load every promoted cell. Pass only the selected data or explicit leaf imports to the browser. It imports literal leaves and returns serializable values in ASCII order. Registries are opt-in. No root entry, CSS, JSX runtime or runtime npm dependency ships.

## I06 admission and review

AI agents generated Zudo Icons and its icon collection under project direction. To trace a packaged drawing, look up its family and ID in the selection ledger below, then inspect the corresponding source record. Preserve the [MIT notice](../LICENSE) when redistributing the package or its icons. New drawings require [provenance and rights review](delivery.md#source-of-truth-and-provenance).

[Issue 48](https://github.com/Takazudo/zudo-icons/issues/48) records the full selection against `15d970815745c5f417cd2661851306458f8fb574`. The [selection ledger](../contract/i06/selections.jsonl) is sorted by family and ID. Its digest pins each batch, source and exact source-file SHA-256. The generator enforces the complete Cartesian product and checks these inputs before rendering.

- The original [seed decisions](../contract/promotions.jsonl) remain historical evidence. Retain 142 original cells and all seven [reviewed alternatives](drawing.md) under the repository MIT license. Original family files and the alternatives file are hashed as whole JSONL files. Select by family and ID.
- All 2,250 [staged drawings](../contract/staged) from R1–R5 retain their individual authorship, origin and MIT declarations. Resolve a staged entry as `contract/staged/<id>/<family>.json`. No batch is enabled separately.
- Replace only Prism team with the separately authored [NEW-A](../contract/i06/NEW-A.json). This is a new study, distinct from historical B09. The [unaltered study receipt](../contract/i06/receipt.json) records the earlier pre-admission state and both alternatives. The private study ZIP hashes to `6e9f76edcea5826c44c4494b7080f20b2721ff7569dfa4c94c09a2dc0cff105f`. The subsequent independent review reported 4.93 minimum essential contrast, 4.83 separation and four components in 180/180 checks. NEW-B stays outside the candidate. The prior Prism team master remains intact. No equal-mask exception applies to the current catalog.

Every selected cell passes the grammar and padded bounds and duplicate checks at 14, 16, 18, 24, 32 and 384 px. These checks cannot rule out every near-copy. Keep visible labels and review the rendered output independently.

## Reproduce and inspect

Run the commands above on the exact draft commit. Two clean builds and packs must match the [candidate pin](../contract/i06/candidate.sha256). The independent path allowlist comprises 2,400 × three leaf files, ten × two registry files, three × two shared modules and four support files. There are 7,230 files, 4,813 export keys, 595,174 packed bytes and 4,074,168 installed file bytes. No private source ledger or proof sheet ships. The published 0.1.0 archive is recorded in [its manifest](../contract/releases/0.1.0.json); its README predates the current package README.

Compare `sha256sum evidence/candidate.tgz` with the pin and inspect `evidence/pack.json` for all paths, sizes and hashes. Keep the archive private. The offline consumer installs it outside the checkout and checks installed bytes, literal TypeScript paths, registries, resolution and both SSR projections against source and SVG. Inspect `evidence/imports.json` and `evidence/browser.json` for exports, input graphs, transfer sizes, cold and warm requests and hydration. The icon-contract job retains the JSON reports. The separate legacy-seed job checks out the fixed historical revision for [I03](../RELEASE.md).

For the site, compare `evidence/site/` with the generated standalone assets using the site tests. Inspect the local EN/JA screenshots under `evidence/` and use `node site/preview.js` for loopback review. The browser suite covers both mounts and all 9,600 fragment destinations. Native Windows speech, IME composition and OS forced colors remain unverified. I06 itself published and deployed nothing; releases follow [RELEASE.md](../RELEASE.md) and the site deploys as described in [the hosting guide](../site/hosting.md).

## Historical seed measurements

The following figures describe only the earlier 15-ID fixture. Use the current browser report for full-family payloads.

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
