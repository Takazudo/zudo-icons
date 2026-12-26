// Blind pairs for human review. All SVG here comes from the validated projection.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Resvg } from "@resvg/resvg-js";

import { measure, reviewSizes } from "./extent.js";

const { report, images } = JSON.parse(readFileSync(0, "utf8"));
const out = process.argv[2];
const options = { font: { loadSystemFonts: false } };
const measurements = {};
for (const [key, variants] of Object.entries(images)) {
  const stats = (measurements[key] = {});
  for (const size of reviewSizes) {
    const { gutter, coverage } = measure(
      key,
      variants["light-mono"],
      size,
      true,
    );
    stats[size] = { gutter, coverage };
  }
  if (/^(copper|prism)\//.test(key)) {
    for (const theme of ["light", "dark"]) {
      const mono = measure(key, variants[theme + "-mono"], 96, true);
      const color = measure(key, variants[theme + "-color"], 96, true);
      assert(!mono.pixels.equals(color.pixels), key + " invisible accent");
    }
  }
}

// Ten rows, five family pairs per row. A missing comparison stays blank.
const { comparisons } = report;
assert.equal(comparisons.length, 50);
for (const mode of ["light-color", "light-mono", "dark-color", "dark-mono"]) {
  for (const dpr of [1, 2]) {
    for (const size of [14, 16, 18, 24, 32, 96]) {
      const px = dpr * size;
      const gap = dpr * 8;
      const step = 2 * px + 4 * gap;
      const width = step * 5;
      const height = (px + 2 * gap) * 10;
      const bg = mode.startsWith("light") ? "#f2f3f2" : "#242629";
      let body = `<rect width="${width}" height="${height}" fill="${bg}"/>`;
      for (const [i, row] of comparisons.entries()) {
        for (const [side, key] of [row.id, row.compare].entries()) {
          if (side && row.state === "missing-new-comparator") continue;
          const x = gap + Math.floor(i / 10) * step + side * (px + gap);
          const y = gap + (i % 10) * (px + 2 * gap);
          const svg = images[row.family + "/" + key][mode];
          body += svg.replace(
            "<svg ",
            `<svg x="${x}" y="${y}" width="${px}" height="${px}" `,
          );
        }
      }
      const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`;
      const sheet = new Resvg(doc, options).render();
      writeFileSync(join(out, `${mode}-${size}-${dpr}x.png`), sheet.asPng());
    }
  }
}
report.renderer = "@resvg/resvg-js";
report.measurements = measurements;
writeFileSync(join(out, "review.json"), JSON.stringify(report, null, 2) + "\n");
