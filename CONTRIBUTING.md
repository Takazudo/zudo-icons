# Contributing to Zudo Icons

Bug reports, documentation fixes, website improvements and new drawings are welcome. Open an [issue](https://github.com/Takazudo/zudo-icons/issues) first for anything that changes the catalog, artwork or package exports, because those changes need a new release.

## Set up

Use Linux x64 with the pinned toolchain in `mise.toml`: Node 24.19.0, Python 3.12.14 and npm 11.9.0. Run `mise install` in the checkout so those versions are on `PATH`. While human review is pending, use the [isolated package fixture](docs/package.md). The production build below requires successor admission.

```sh
npm ci --ignore-scripts
npm run format:md:check
npm exec -- playwright install chromium --only-shell
npm run build
npm test
```

`npm run format:md:check` verifies Markdown and MDX with `@takazudo/mdx-formatter`. Use `npm run format:md` to rewrite those files. `npm test` checks the catalog and every drawing, packs the generated package twice and compares it with [the successor candidate pin](docs/package.md#verify-the-admitted-package), then installs it outside the checkout and exercises the TypeScript, SSR and browser consumers. For website changes also run `node site/build.js` and `node site/test.js`. [docs/package.md](docs/package.md) and [site/README.md](site/README.md) describe both suites.

## Contribute drawings

Contribute only original drawings with traceable authorship. Never trace vendor icons, logos or unlicensed artwork.

- Each drawing is a JSON record with `id`, `family`, `author`, `origin`, `license` (`MIT`) and `nodes`, stored as `contract/staged/<id>/<family>.json`. A subject needs all ten families.
- `nodes` must follow the [vector grammar](docs/delivery.md#a-small-vector-language). `npm run build` rejects a staged record with missing fields, a family gap or invalid nodes.
- Follow the [drawing rules](docs/drawing.md) and the family recipes in [site/recipes.json](site/recipes.json). Check the drawing beside its neighbors at 14, 16, 18, 24 and 32 px in light, dark and mono.
- Record modifications and permissions and keep contributor credits and the MIT notice. See [source of truth and provenance](docs/delivery.md#source-of-truth-and-provenance).
- IDs follow the [catalog rules](docs/catalog.md). Never reuse or repurpose an ID.

For the [400-subject expansion](docs/expansion.md), check the exact 50 paths for your assignment with `python3 -B tools/proposals.py --paths I001` and validate and render them with `python3 -B tools/proposals.py --owner I001`. Replace I001 with your assignment. Keep the existing 240-subject catalog, i06 receipt, selections and candidate pin unchanged. The integration owner handles registration and successor admission separately.

To use a custom icon only in your own project, follow [Make your own icon](https://zudo-icons.zudolab.dev/guide/creating-icons/) instead. It does not need to enter the catalog.

## Pull requests

Choose the base explicitly. Use `develop` once available for development and back-sync. Reserve `main` for the routing migration, reviewed promotions and release PRs. Existing assignment PRs keep `moya/icons-640-integration`. Keep each pull request focused. The **icon-contract** check must pass on the exact head. Site pull requests also run the site checks. Maintainers release new versions through the [release procedure](RELEASE.md); contributors never publish, tag or change repository settings.

By contributing you agree that your work is licensed under the [MIT License](LICENSE).
