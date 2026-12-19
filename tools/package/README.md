# Zudo Icons private candidate

This private test build has 240 subject records and 240 drawable IDs in each of ten families. A public release replaces this title and paragraph and pins the result in a reviewed manifest.

[Website](https://zudo-icons.zudolab.dev/) · [Gallery](https://zudo-icons.zudolab.dev/browse/fine-line/) · [Getting started](https://zudo-icons.zudolab.dev/guide/) · [API reference](https://zudo-icons.zudolab.dev/api/) · [日本語](https://zudo-icons.zudolab.dev/ja/) · [Source](https://github.com/Takazudo/zudo-icons)

Every subject ID is drawn in ten families: Fine line, Rounded, Chisel, Solid, Duotone, Folded, Pixel, Reverse, Copper and Prism, for 2,400 drawings in total. Choose one family for a project and store only the IDs. Switching the family keeps every assignment. Each drawing is plain data, so the package ships no CSS, framework or runtime dependency.

## Install

```sh
npm install @takazudo/zudo-icons
```

The package is ESM only. Every entry point is a subpath; there is no root import.

| Import | Contents |
| --- | --- |
| `@takazudo/zudo-icons/styles/<family>/icons/<id>` | One drawing as typed data |
| `@takazudo/zudo-icons/styles/<family>/icons/<id>.svg` | The same drawing as a standalone SVG file |
| `@takazudo/zudo-icons/styles/<family>/registry` | All 240 drawings of one family, keyed by ID |
| `@takazudo/zudo-icons/metadata` | English and Japanese labels, aliases, categories and the design table, without artwork |
| `@takazudo/zudo-icons/validate` | `isId`, `isFamily` and `isDrawable` guards and the TypeScript types |
| `@takazudo/zudo-icons/build` | `resolve()` for Node build steps |

## Import one drawing

```js
import rocket from "@takazudo/zudo-icons/styles/rounded/icons/rocket";

rocket.family; // "rounded"
rocket.id; // "rocket"
rocket.viewBox; // [0, 0, 24, 24]
rocket.nodes; // ordered shapes: g, path, circle and rect
```

A bundler includes only the drawings you import. Render the nodes with your own SVG code. This function maps every paint to `currentColor` so the icon follows the text color:

```js
const fields = ["cx", "cy", "r", "x", "y", "width", "height", "rx", "opacity",
  "fill-rule", "stroke-width", "stroke-linecap", "stroke-linejoin"];

function node(n) {
  const attrs = [];
  if (n.transform)
    attrs.push(["transform", n.transform.map(([op, ...a]) => `${op}(${a.join(" ")})`).join(" ")]);
  if (n.d) attrs.push(["d", n.d.map((op) => op.join(" ")).join(" ")]);
  for (const name of fields) if (n[name] !== undefined) attrs.push([name, n[name]]);
  for (const name of ["fill", "stroke"])
    if (n[name]) attrs.push([name, n[name] === "none" ? "none" : "currentColor"]);
  const inner = (n.children ?? []).map(node).join("");
  return `<${n.kind}${attrs.map(([k, v]) => ` ${k}="${v}"`).join("")}>${inner}</${n.kind}>`;
}

export function toSVG(leaf, size = 24) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${leaf.viewBox.join(" ")}" ` +
    `width="${size}" height="${size}" fill="none" aria-hidden="true" focusable="false">` +
    leaf.nodes.map(node).join("") + "</svg>";
}
```

## Select icons at build time

`resolve()` loads only the requested drawings of one family. Run it in a Node build step and pass the plain result to the page. Duplicate IDs return one drawing, the result is sorted by ID, and `{ enabled: false }` returns an empty array, so turning icons off keeps every stored ID.

```js
import { writeFile } from "node:fs/promises";
import { resolve } from "@takazudo/zudo-icons/build";

const icons = await resolve({
  enabled: true,
  family: "rounded",
  ids: ["rocket", "book-open", "components", "rocket"],
});
icons.map((icon) => icon.id); // ["book-open", "components", "rocket"]
await writeFile("icons.json", JSON.stringify(icons));
```

The `build` entry point resolves only under the `node` condition, so a browser bundle cannot import it by accident. Unknown families or IDs throw a `TypeError`.

## Copy standalone SVG files

Each drawing also ships as an SVG file. Copy it at build time and use it as an image:

```js
import { copyFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const file = import.meta.resolve("@takazudo/zudo-icons/styles/rounded/icons/rocket.svg");
await copyFile(fileURLToPath(file), "public/rocket.svg");
```

```html
<img src="/rocket.svg" width="24" height="24" alt="">
```

An external image does not inherit the page's text color, so it renders black by default.

## Look up and validate IDs

```js
import { subjects, design } from "@takazudo/zudo-icons/metadata";
import { isDrawable, isFamily } from "@takazudo/zudo-icons/validate";

const rocket = subjects.find((subject) => subject.id === "rocket");
rocket.label; // { en: "Launch", ja: "開始" }
rocket.aliases.en; // ["setup", "start", "introduction", "getting started"]
design.families.folded; // "Folded"

isFamily("folded") && isDrawable("rocket"); // true
```

Check stored IDs and families with these guards before a lookup and keep the host's own marker for an unknown key. Never derive an ID from a label. A registry such as `@takazudo/zudo-icons/styles/rounded/registry` loads a complete family and suits pickers and galleries.

TypeScript declarations ship with every entry point. Build scripts that import `build` need `moduleResolution` `NodeNext`; `Bundler` resolves every other entry point:

```ts
import type { Family, Id, Leaf } from "@takazudo/zudo-icons/validate";
```

## Color and accessibility

`ink` is the main paint. Copper adds a `spot` and Prism a per-subject `hue`. Both default to `currentColor`. For the optional accents use `design.copper[mode]` and `design.prism[subject.prismSlot][mode]` with `mode` `"light"` or `"dark"`, only on surfaces you have checked. Use one color under forced colors.

The drawings are decorative. Keep a visible text label beside each icon, hide inline SVG from assistive technology and give icon-only buttons an accessible name. Render only drawings from this package, never markup from user input.

## License

MIT. See `LICENSE`. AI agents generated the icon collection under project direction; the [repository](https://github.com/Takazudo/zudo-icons) records the origin of every drawing.
