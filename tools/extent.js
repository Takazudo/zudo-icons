// Rasterize with a guard band. A clipped viewport alone hides escaped strokes.
import { Resvg } from "@resvg/resvg-js";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";

const legacySizes = [14, 16, 18, 24, 32, 384];
export const reviewSizes = [
  ...new Set([
    ...legacySizes,
    96,
    ...[14, 16, 18, 24, 32, 96].map((n) => n * 2),
  ]),
];

export function measure(key, svg, size, proposal) {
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
  const pixel = size === 16 && key.startsWith("pixel/") && proposal;
  let margin = side;
  let alpha = 0;
  for (let i = 0; i < side * side; i++) {
    const opacity = pixels[i * 4 + 3];
    if (!opacity) continue;
    alpha += opacity;
    if (pixel) assert.equal(opacity, 255, key + " fractional cell");
    const x = i % side,
      y = Math.floor(i / side);
    margin = Math.min(margin, x, y, side - 1 - x, side - 1 - y);
  }
  assert(
    margin < side && margin >= pad + Number(size === 384 || pixel),
    `${key} empty or clipped at ${size}: ${margin}`,
  );
  return {
    gutter: margin - pad,
    coverage: alpha / (size * size * 255),
    pixels,
  };
}

assert.equal(typeof import.meta.main, "boolean", "Use the pinned Node version");
if (import.meta.main) {
  const input = JSON.parse(readFileSync(0, "utf8"));
  const { cells, pending } =
    process.argv[2] === "--proposals" ? input : { cells: input, pending: [] };
  const proposals = new Set(pending);
  for (const size of proposals.size ? reviewSizes : legacySizes) {
    const masks = new Map();
    for (const [key, svg] of Object.entries(cells)) {
      const { pixels } = measure(key, svg, size, proposals.has(key));
      const hash = createHash("sha256").update(pixels).digest("hex");
      const prior = masks.get(hash);
      assert(!prior, `duplicate ${prior} ${key} at ${size}`);
      masks.set(hash, key);
      // Let Node finalize native raster buffers between batches. The mask
      // index must span the entire size, including every earlier batch.
      if (masks.size % 128 === 0)
        await new Promise((done) => setImmediate(done));
    }
  }
}
