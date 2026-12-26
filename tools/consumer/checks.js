import assert from "node:assert/strict";
import { readFileSync, writeFileSync, realpathSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { subjects, design } from "@takazudo/zudo-icons/metadata";
import { resolve } from "@takazudo/zudo-icons/build";
import { toSVG } from "@takazudo/zudo-icons/svg";
import { isId, isDrawable, isFamily } from "@takazudo/zudo-icons/validate";
import { jsx } from "@takazudo/zfb/zudo-react/jsx-runtime";
import { renderToString } from "@takazudo/zfb/zudo-react/server";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { icon } from "./render.js";
const base = "@takazudo/zudo-icons";
const dir = "node_modules/" + base;
assert.equal(realpathSync(dir), process.cwd() + "/" + dir);
const { expected, subjects: rows } = JSON.parse(readFileSync("expected.json"));
assert.deepEqual(subjects, rows);
const manifest = JSON.parse(readFileSync(dir + "/package.json"));
const paths = ["./build", "./validate", "./metadata", "./svg"];
const pixels = (svg) =>
  new Resvg(svg, {
    fitTo: { mode: "width", value: 96 },
    font: { loadSystemFonts: false },
  }).render().pixels;
const z = (tag, props, children) => jsx(tag, { ...props, children });
const p = (tag, props, children) => h(tag, props, ...children);
const asSvg = (html) =>
  html.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
for (const family of Object.keys(design.families)) {
  const root = "./styles/" + family;
  paths.push(root + "/registry");
  const { default: registry } = await import(
    base + root.slice(1) + "/registry"
  );
  const cells = expected.filter((c) => c.family === family);
  assert.equal(cells.length, 640);
  assert.deepEqual(
    Object.keys(registry),
    rows.map((row) => row.id),
  );
  assert.deepEqual(Object.values(registry), cells);
  assert.deepEqual(
    await resolve({
      enabled: true,
      family,
      ids: cells.map((c) => c.id).reverse(),
    }),
    cells,
  );
  for (const cell of cells) {
    const path = root + "/icons/" + cell.id;
    paths.push(path, path + ".svg");
    const spec = base + path.slice(1);
    const { default: leaf } = await import(spec);
    assert.equal(leaf, registry[cell.id]);
    assert.deepEqual(leaf, cell);
    const svg = readFileSync(
      new URL(import.meta.resolve(spec + ".svg")),
      "utf8",
    );
    const mask = pixels(svg);
    assert(mask.equals(pixels(toSVG(leaf))), spec + " toSVG mismatch");
    if (family === "prism" || family === "copper") {
      const slot = subjects.find((row) => row.id === leaf.id).prismSlot;
      const accent = (family === "prism" ? design.prism[slot] : design.copper)
        .light;
      const tinted = render(icon(p, leaf, accent));
      assert(tinted.includes(accent), spec);
      assert(!mask.equals(pixels(asSvg(tinted))));
      assert(pixels(toSVG(leaf, { accent })).equals(pixels(asSvg(tinted))));
    } else {
      assert.equal(toSVG(leaf, { accent: "red" }), toSVG(leaf), spec);
    }
    for (const html of [render(icon(p, leaf)), renderToString(icon(z, leaf))]) {
      assert(html.includes("currentColor"));
      assert(mask.equals(pixels(asSvg(html))), spec + " SSR mismatch");
    }
  }
}
assert.equal(paths.length, 12814);
assert.deepEqual(Object.keys(manifest.exports), paths.sort());
for (const row of rows) {
  assert(isId(row.id));
  assert.equal(
    isDrawable(row.id),
    expected.some((e) => e.id === row.id),
  );
}
for (const bad of ["__proto__", "constructor", "../rocket", "", null, 7, {}]) {
  assert(!isFamily(bad) && !isId(bad) && !isDrawable(bad));
  await assert.rejects(resolve({ enabled: true, family: bad, ids: [] }));
  await assert.rejects(
    resolve({ enabled: true, family: "rounded", ids: [bad] }),
  );
}
const hostile = {
  toString() {
    throw Error("hostile");
  },
};
const select = (change) => ({
  enabled: true,
  family: "rounded",
  ids: ["rocket"],
  ...change,
});
for (const [selection, ...expected] of [
  [null, "got null"],
  [Object.create(null), "plain object", "got object"],
  [Symbol("s"), "got Symbol(s)"],
  [{}, "Missing fields: enabled"],
  [{ enabled: 1 }, "true or false, got 1"],
  [{ enabled: hostile }, "true or false, got object"],
  [{ enabled: false, ids: [] }, 'Remove: "ids"'],
  [{ enabled: true }, "Missing fields: family, ids"],
  [{ enabled: true, family: "rounded" }, "Missing fields: ids"],
  [
    { enabled: true, family: "rounded", id: [], [Symbol("x")]: 1 },
    "Missing fields: ids",
    'Unexpected fields: "id", Symbol(x)',
  ],
  [
    select({ family: "round" }),
    'Unknown family: "round"',
    ...Object.keys(design.families),
  ],
  [select({ family: Symbol("f") }), "Unknown family: Symbol(f)"],
  [select({ family: hostile }), "Unknown family: object"],
  [select({ ids: "rocket" }), 'array, got "rocket"'],
  [
    select({ ids: ["rocket", "rokcet"] }),
    'ids[1]: "rokcet"',
    "https://zudo-icons.zudolab.dev/browse/",
  ],
  [select({ ids: ["rocket", "rocket", Symbol("i")] }), "ids[2]: Symbol(i)"],
  [select({ ids: [hostile] }), "ids[0]: object"],
  [select({ ids: [, "rocket"] }), "ids[0]: undefined"],
])
  await assert.rejects(resolve(selection), (error) => {
    assert(error instanceof TypeError);
    for (const text of expected)
      assert(error.message.includes(text), error.message + " lacks " + text);
    return true;
  });
for (const bad of [
  null,
  {},
  false,
  { enabled: false, ids: [] },
  { enabled: true, family: "rounded", ids: ["unknown-subject"] },
])
  await assert.rejects(resolve(bad));
assert.deepEqual(
  await resolve({ enabled: true, family: "prism", ids: [] }),
  [],
);
assert.deepEqual(await resolve(), []);
assert.deepEqual(await resolve({ enabled: false }), []);
const dot = {
  viewBox: [0, 0, 24, 24],
  nodes: [
    {
      kind: "g",
      transform: [["rotate", 45, 12, 12]],
      opacity: 0.5,
      children: [{ kind: "circle", cx: 0, cy: 12, r: 1, fill: "hue" }],
    },
  ],
};
assert.equal(
  toSVG(dot, { size: 18, accent: 'var(--a,"<&>")' }),
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true" focusable="false">' +
    '<g opacity="0.5" transform="rotate(45 12 12)">' +
    '<circle cx="0" cy="12" r="1" fill="var(--a,&quot;&lt;&amp;&gt;&quot;)"/></g></svg>',
);
assert.equal(toSVG(dot, { size: undefined, accent: undefined }), toSVG(dot));
const shape = (node) => [{ ...dot, nodes: [node] }];
for (const [args, text] of [
  [[undefined], "Expected a drawing, got undefined"],
  [[{}], "Expected a drawing"],
  [[dot, 32], "{ size: 24 }, got 32"],
  [[dot, null], "{ size: 24 }, got null"],
  [[dot, { color: "red" }], "Unexpected options: color"],
  [[dot, { size: 0 }], "positive number, got 0"],
  [[dot, { size: NaN }], "positive number, got NaN"],
  [[dot, { size: "24" }], "positive number, got 24"],
  [[dot, { accent: "" }], "Expected accent"],
  [[dot, { accent: 7 }], "CSS color, got 7"],
  [shape({ kind: "script" }), "Unknown shape: script"],
  [shape({ kind: "constructor" }), "Unknown shape: constructor"],
])
  assert.throws(
    () => toSVG(...args),
    (error) => {
      assert(error instanceof TypeError);
      assert(error.message.includes(text), error.message + " lacks " + text);
      return true;
    },
  );
for (const suffix of [
  "",
  "/styles/rounded/icons/unknown-subject",
  "/styles/rounded/icons/rocket.js",
  "/loaders.js",
])
  await assert.rejects(import(base + suffix), {
    code: "ERR_PACKAGE_PATH_NOT_EXPORTED",
  });
writeFileSync("imports.json", JSON.stringify(paths, null, 2));
console.log(
  "All 6400 installed leaves, SVGs, registries, toSVG and both SSR projections passed",
);
