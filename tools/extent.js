// Rasterize with a guard band. A clipped viewport alone hides escaped strokes.
import { Resvg } from "@resvg/resvg-js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const cells = JSON.parse(readFileSync(0, "utf8"));
for (const size of [14, 16, 18, 24, 32, 384]) {
  const masks = new Map();
  for (const [key, svg] of Object.entries(cells)) {
    const pad = Math.ceil(size / 4);
    const side = size + 2 * pad;
    const extra = (24 * pad) / size;
    const image = new Resvg(
      svg.replace(
        'viewBox="0 0 24 24"',
        `width="${side}" height="${side}" viewBox="${-extra} ${-extra} ${24 + 2 * extra} ${24 + 2 * extra}"`,
      ),
      { font: { loadSystemFonts: false } },
    );
    const box = image.getBBox();
    assert(
      box && [box.x, box.y, box.width, box.height].every(Number.isFinite),
      key,
    );
    // Also catch a detached contour entirely beyond the guard band.
    assert(
      box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= 24 &&
        box.y + box.height <= 24,
      `${key} escaped geometry ${[box.x, box.y, box.width, box.height, side]}`,
    );
    const pixels = image.render().pixels;
    let margin = side;
    for (let i = 0; i < side * side; i++) {
      if (!pixels[i * 4 + 3]) continue;
      const x = i % side,
        y = Math.floor(i / side);
      margin = Math.min(margin, x, y, side - 1 - x, side - 1 - y);
    }
    assert(
      margin < side && margin >= pad + Number(size === 384),
      `${key} empty or clipped at ${size}: ${margin}`,
    );
    const hash = createHash("sha256").update(pixels).digest("hex");
    const prior = masks.get(hash);
    assert(
      !prior || (prior === "duotone/team" && key === "prism/team"),
      `duplicate ${prior} ${key} at ${size}`,
    );
    masks.set(hash, key);
  }
}
