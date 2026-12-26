// No network by default. Compare decompressed response bytes, including error pages.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { folder, hash, inventory, origin } from "./admission.js";

export function verifyReceipt(expected) {
  const bytes = readFileSync(folder + "/receipt.json");
  assert.equal(hash(bytes), expected, "receipt digest");
  const receipt = JSON.parse(bytes);
  assert.equal(receipt.origin, origin);
  assert.deepEqual(inventory(folder + "/assets", true), receipt.files);
  return receipt;
}

export function assertLiveOrigin(base) {
  assert.equal(base, origin, "expected the canonical gallery origin");
}

// The previous version may lack a new asset or serve old bytes or headers.
class StaleEdgeResponse extends Error {}

export async function readback(base, receipt, { signal } = {}) {
  // Only the local admission harness can also target a loopback server.
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(base))
    assertLiveOrigin(base);
  const mime = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
    ".svg": "image/svg+xml",
    ".json": "application/json",
    ".jpg": "image/jpeg",
    ".woff2": "font/woff2",
    ".txt": "text/plain",
  };
  async function check(path, name, status) {
    const response = await fetch(base + path, {
      redirect: "error",
      credentials: "omit",
      // Cloudflare injects its analytics script only when a client accepts HTML.
      headers: name.endsWith(".html") ? { accept: "text/html" } : {},
      signal: AbortSignal.any([
        AbortSignal.timeout(15000),
        ...(signal ? [signal] : []),
      ]),
    });
    if (status === 200 && response.status === 404) {
      await response.body?.cancel();
      throw new StaleEdgeResponse(`Expected 200 at ${path}, got 404`);
    }
    assert.equal(response.status, status, path);
    const type = response.headers.get("content-type")?.split(";")[0];
    assert(
      type === mime[extname(name)] ||
        (name.endsWith(".js") && type === "application/javascript"),
      path,
    );
    assert.equal(
      response.headers.get("content-security-policy"),
      "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
      path,
    );
    // Only the three shipped directives are allowed. Keep duplicates visible
    // even when Fetch combines multiple Cache-Control fields into one list.
    const directives = (response.headers.get("cache-control") ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .sort();
    if (directives.join() !== "max-age=0,must-revalidate,public")
      throw new StaleEdgeResponse(
        `Cache-Control mismatch at ${path}: ${directives.join(", ")}`,
      );
    assert.equal(
      response.headers.get("x-content-type-options"),
      "nosniff",
      path,
    );
    assert.equal(response.headers.get("referrer-policy"), "no-referrer", path);
    const actual = hash(new Uint8Array(await response.arrayBuffer()));
    const expected = receipt.files[name].sha256;
    if (actual !== expected)
      throw new StaleEdgeResponse(
        `Asset digest mismatch at ${path}: expected ${expected}, got ${actual}`,
      );
  }
  let successful = 0;
  for (const name of Object.keys(receipt.files)) {
    if (name === "_headers" || name.endsWith("404.html")) continue;
    await check("/" + name.replace(/index\.html$/, ""), name, 200);
    successful++;
  }
  for (const prefix of ["", "ja/"]) {
    for (const path of [
      "browse/unknown/",
      "browse/unknown",
      "missing/deep/path/",
    ]) {
      await check("/" + prefix + path, prefix + "404.html", 404);
    }
  }
  console.log(
    "Read back " +
      successful +
      " successful paths and six localized 404 responses",
    receipt.commit,
  );
}

const compressedPaths = ["/browse/fine-line/", "/client.js", "/style.css"];

// Cloudflare serves these uncompressed when Cache-Control has no-transform.
export async function assertCompressed(base) {
  for (const path of compressedPaths) {
    const response = await fetch(base + path, {
      redirect: "error",
      credentials: "omit",
      headers: { "accept-encoding": "br, gzip" },
      signal: AbortSignal.timeout(15000),
    });
    const encoding = response.headers.get("content-encoding");
    await response.arrayBuffer();
    assert.equal(response.status, 200, path);
    assert(
      ["br", "gzip"].includes(encoding),
      `Uncompressed response at ${path}: content-encoding ${encoding}`,
    );
    console.log("Compressed", path, encoding);
  }
}

// After a successful deploy, retry the entire readback under one deadline.
export async function waitForReadback(
  base,
  receipt,
  { timeoutMs = 120_000, intervalMs = 5_000 } = {},
) {
  const signal = AbortSignal.timeout(timeoutMs);
  for (;;) {
    try {
      await readback(base, receipt, { signal });
      return;
    } catch (error) {
      if (!(error instanceof StaleEdgeResponse)) throw error;
      if (signal.aborted) throw error;
      console.log(error.message + "; waiting for edge convergence");
      try {
        await delay(intervalMs, undefined, { signal });
      } catch (waitError) {
        if (signal.aborted) throw error;
        throw waitError;
      }
    }
  }
}

if (import.meta.main) {
  const [digest, url] = process.argv.slice(2);
  const receipt = verifyReceipt(digest);
  if (url) {
    assertLiveOrigin(url);
    await readback(url, receipt);
  } else console.log("Local asset inventory verified", receipt.commit);
}
