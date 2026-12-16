# Local bilingual preview

Use the pinned Linux toolchain in [the package guide](../docs/package.md). After the package build and checks, run from the repository root.

```sh
node site/build.js
node site/test.js
```

The build writes static pages into ignored `evidence/site/`. For manual inspection run `node site/preview.js`. Try `/ja/browse/folded/#icon-rocket` with scripting disabled. The named links in each detail keep the current ID across languages and families. With scripting, search both languages, change family, follow browser history and deny clipboard permission. The selection stays local.

The generated documents contain one family and repeat closed SVG projections at the displayed sizes. The art-free client swaps trusted same-origin family pages on explicit choice. Use only generated documents on this origin. No runtime package or styleguide dependency is required. Regenerate after changes to the seed. The test intentionally checks the current 15 drawable subjects and will need review at catalog expansion.

The script starts a temporary loopback server and records synthetic screenshots under `evidence/`. Run the existing packed consumer suite separately for disabled and sparse graph and transfer evidence. CI covers the package suite. The site checks are local. Review rendered pages with real screen readers and system high contrast settings before sign-off. No publishing step is included.

Use http://127.0.0.1:4173/ or http://127.0.0.1:4173/demo/ for the local preview. The preview serves the localized 404 document at unknown family paths with a trailing slash and redirects the slashless form first. A static host needs equivalent missing-route handling for the English and Japanese trees. No host configuration is included.

The build pins the exact HTML bytes for each language and family in the generated client. Serve those documents and the client together without HTML rewriting. On loopback or HTTPS the enhanced switch checks SHA-256 before parsing. Mismatches leave the current selection intact and expose retry and a native link. The digest is a consistency check within a trusted build. Native links also work without Web Crypto.

In the guide, Rounded, Folded and Off are separate documents. Each renders four stable assignments, an unmapped row and native disclosures with the same child alignment. Off omits the drawings. The documentation shell remains available in every mode.
