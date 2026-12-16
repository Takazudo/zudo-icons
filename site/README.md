# Local bilingual preview

Use the pinned Linux toolchain in [the package guide](../docs/package.md). After the package build and checks, run from the repository root.

```sh
node site/build.js
node site/test.js
```

The build writes static pages into ignored `evidence/site/`. For manual inspection run `python3 -m http.server 4173 --bind 127.0.0.1 --directory evidence/site`. Try `/ja/browse/folded/#icon-rocket` with scripting disabled. The named links in each detail keep the current ID across languages and families. With scripting, search both languages, change family, follow browser history and deny clipboard permission. The selection stays local.

The generated documents contain one family and repeat closed SVG projections at the displayed sizes. The art-free client swaps trusted same-origin family pages on explicit choice. Use only generated documents on this origin. No runtime package or styleguide dependency is required. Regenerate after changes to the seed. The test intentionally checks the current 15 drawable subjects and will need review at catalog expansion.

The script starts a temporary loopback server and records synthetic screenshots under `evidence/`. Run the existing packed consumer suite separately for disabled and sparse graph and transfer evidence. CI covers the package suite. The site checks are local. Review rendered pages with real screen readers and system high contrast settings before sign-off. No publishing step is included.
