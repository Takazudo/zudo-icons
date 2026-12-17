import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { subjects, design } from "../dist/metadata.js";

// Compare static projections with standalone assets in one ink. Keep the
// per-subject Prism slot check separate so monochrome cannot hide a swap.
function pixels(svg) {
  return new Resvg(svg, {
    fitTo: { mode: "width", value: 96 },
    font: { loadSystemFonts: false },
  }).render().pixels;
}

export function checkCatalog(root) {
  assert.equal(subjects.length, 240);
  for (const family of Object.keys(design.families)) {
    const pages = ["", "ja/"].map((prefix) => {
      const html = readFileSync(
        root + "/" + prefix + "browse/" + family + "/index.html",
        "utf8",
      );
      const rows = Array.from(
        html.matchAll(/<a id="row-([^"]+)"[^>]*>(<svg.*?<\/svg>)/gs),
      );
      const samples = Array.from(
        html.matchAll(/<div class="sample">(<svg.*?<\/svg>)/gs),
      );
      assert.equal(rows.length, 240);
      assert.equal(samples.length, 240);
      return { rows, samples };
    });
    for (const [index, { id, prismSlot }] of subjects.entries()) {
      const expected = pixels(
        readFileSync("dist/styles/" + family + "/icons/" + id + ".svg", "utf8"),
      );
      const accent = family === "prism" ? "--p" + prismSlot : "--spot";
      for (const { rows, samples } of pages) {
        assert.equal(rows[index][1], id);
        for (const svg of [rows[index][2], samples[index][1]]) {
          const mono = svg
            .replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ')
            .replaceAll("var(" + accent + ",currentColor)", "currentColor");
          assert(!mono.includes("var("), family + "/" + id);
          assert(expected.equals(pixels(mono)), family + "/" + id);
        }
      }
    }
  }
  console.log("EN/JA row and detail raster parity passed for 2400 cells");
}
