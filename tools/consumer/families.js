import assert from "node:assert/strict";
import { parentPort, workerData } from "node:worker_threads";
import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { subjects, design } from "@takazudo/zudo-icons/metadata";
import { resolve } from "@takazudo/zudo-icons/build";
import { toSVG } from "@takazudo/zudo-icons/svg";
import { jsx } from "@takazudo/zfb/zudo-react/jsx-runtime";
import { renderToString } from "@takazudo/zfb/zudo-react/server";
import { h } from "preact";
import { render } from "preact-render-to-string";
import { icon } from "./render.js";
const base = "@takazudo/zudo-icons";
const { expected, subjects: rows } = JSON.parse(readFileSync("expected.json"));
const paths = [];
const pixels = (svg) =>
  new Resvg(svg, {
    fitTo: { mode: "width", value: 96 },
    font: { loadSystemFonts: false },
  }).render().pixels;
const z = (tag, props, children) => jsx(tag, { ...props, children });
const p = (tag, props, children) => h(tag, props, ...children);
const asSvg = (html) =>
  html.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ');
for (const family of workerData) {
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
parentPort.postMessage(paths);
