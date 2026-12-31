# Zudo Icons

740 semantic icon IDs, each drawn in ten visual families: 7,400 drawings in one MIT-licensed package. npm releases up to 0.4.0 contain the first 640 IDs. Choose one family for a project and store only the IDs. You can switch to another family, or turn icons off, without touching a single assignment.

**[Website](https://zudo-icons.zudolab.dev/)** · [Gallery](https://zudo-icons.zudolab.dev/browse/fine-line/) · [Getting started](https://zudo-icons.zudolab.dev/guide/) · [API reference](https://zudo-icons.zudolab.dev/api/) · [日本語](https://zudo-icons.zudolab.dev/ja/) · [npm](https://www.npmjs.com/package/@takazudo/zudo-icons)

## One ID, ten families

An ID such as `rocket` or `book-open` names a meaning, not a picture. Every ID has a reviewed drawing in all ten families, on the same 24 × 24 grid:

| Family    | Slug        | Character                                         |
| --------- | ----------- | ------------------------------------------------- |
| Fine line | `fine-line` | Thin square-capped strokes and straight spines    |
| Rounded   | `rounded`   | Round caps and joins, open curves                 |
| Chisel    | `chisel`    | Flat masses with 45° cuts and stencil breaks      |
| Solid     | `solid`     | Broad soft shapes with open counters              |
| Duotone   | `duotone`   | A line drawing over a pale second layer           |
| Folded    | `folded`    | Overlapping paper planes; launch is a paper plane |
| Pixel     | `pixel`     | A 16 × 16 cell grid                               |
| Reverse   | `reverse`   | Shapes cut out of a rounded tile                  |
| Copper    | `copper`    | Ink plus one warm accent detail                   |
| Prism     | `prism`     | One hue per subject in layered transparency       |

Browse them all in the [Gallery](https://zudo-icons.zudolab.dev/browse/fine-line/), or compare one subject across families on the [home page](https://zudo-icons.zudolab.dev/). The [Concept page](https://zudo-icons.zudolab.dev/concept/) explains the idea.

## Install

```sh
npm install @takazudo/zudo-icons
```

The package is ESM only, ships TypeScript declarations and has no runtime dependencies, CSS or framework code. Each drawing is plain data: a family, an ID, a viewBox and an ordered list of shapes.

### Import drawings directly

```js
import rocket from "@takazudo/zudo-icons/styles/rounded/icons/rocket";
import bookOpen from "@takazudo/zudo-icons/styles/rounded/icons/book-open";

rocket.id; // "rocket"
bookOpen.viewBox; // [0, 0, 24, 24]
```

A bundler includes only the drawings you import. From 0.2.0, `toSVG()` renders a drawing as an SVG string that follows the text color:

```js
import { toSVG } from "@takazudo/zudo-icons/svg";

toSVG(rocket, { size: 18 }); // "<svg …>…</svg>"
```

The [package README](tools/package/README.md#render-svg) covers its options.

### Select icons at build time

Keep the family in project configuration and the IDs with your content. A Node build step resolves just that selection:

```js
import { resolve } from "@takazudo/zudo-icons/build";

const icons = await resolve({
  enabled: true,
  family: "folded",
  ids: ["rocket", "book-open", "components", "rocket"],
});
icons.map((icon) => icon.id); // ["book-open", "components", "rocket"]
icons[0].family; // "folded"

(await resolve({ enabled: false })).length; // 0
```

Change `family` to restyle every icon at once. `{ enabled: false }` returns nothing while your stored IDs stay intact. The `build` entry point is available only under the Node condition, so browser code cannot import it by accident.

### Use standalone SVG files

Every drawing also ships as `styles/<family>/icons/<id>.svg`. Copy the file at build time, or download it from the Gallery, and use it as an image:

```html
<img src="/rocket.svg" width="24" height="24" alt="" />
```

### Look up subjects

```js
import { subjects } from "@takazudo/zudo-icons/metadata";
import { isDrawable } from "@takazudo/zudo-icons/validate";

subjects.length; // 740
subjects.find((subject) => subject.id === "rocket").label; // { en: "Launch", ja: "開始" }
isDrawable("rocket"); // true
```

The metadata module holds English and Japanese labels and search aliases without any artwork. A registry such as `@takazudo/zudo-icons/styles/rounded/registry` loads one complete family for pickers. See the [package README](tools/package/README.md) and the [API reference](https://zudo-icons.zudolab.dev/api/) for every entry point, rendering, color and accessibility.

## Semantic IDs stay stable

IDs are lowercase kebab-case keys that never change meaning or get recycled. Labels, aliases and categories can be corrected in a reviewed catalog change without affecting assignments. The [catalog rules](docs/catalog.md) cover search, renames and the identity checksum.

## Make your own icon

Need a subject that is not in the catalog? [Make your own icon](https://zudo-icons.zudolab.dev/guide/creating-icons/) shows how to draw one in a matching family, with or without an AI assistant, using the [bilingual drawing recipes](site/recipes.json). A project-local icon does not need to be added to the package.

## Documentation

| Topic                                        | Document                             |
| -------------------------------------------- | ------------------------------------ |
| Contributing drawings or code                | [CONTRIBUTING.md](CONTRIBUTING.md)   |
| Building and testing the package             | [docs/package.md](docs/package.md)   |
| Catalog and ID rules                         | [docs/catalog.md](docs/catalog.md)   |
| Drawing rules and review                     | [docs/drawing.md](docs/drawing.md)   |
| Vector grammar, typed exports and provenance | [docs/delivery.md](docs/delivery.md) |
| Website preview and build                    | [site/README.md](site/README.md)     |
| Website hosting and deployment               | [site/hosting.md](site/hosting.md)   |
| Releasing to npm                             | [RELEASE.md](RELEASE.md)             |

## License and provenance

Released under the [MIT License](LICENSE). Copyright (c) 2026 Zudo Icons contributors.

AI agents generated Zudo Icons and its icon collection under project direction. Every packaged drawing is traceable to its source record: the [original family files](contract/originals), the [reviewed alternatives](contract/candidates.jsonl), the [staged drawings](contract/staged) and the [second expansion](contract/expansion-740) with their author, origin and license fields, and the [I06 selection ledger](contract/i06/selections.jsonl) that picks one source per family and ID. Contributions must be original and carry the same provenance; see [CONTRIBUTING.md](CONTRIBUTING.md).
