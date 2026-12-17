// No network by default. Compare decompressed response bytes, including error pages.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { extname } from "node:path";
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

export async function readback(base, receipt) {
  // Only the local admission harness can also target a loopback server.
  if (!/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}$/.test(base))
    assertLiveOrigin(base);
  const mime = {
    ".html": "text/html",
    ".css": "text/css",
    ".js": "text/javascript",
    ".svg": "image/svg+xml",
  };
  async function check(path, name, status) {
    const response = await fetch(base + path, {
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(15000),
    });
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
    // Only the four shipped directives are allowed. Keep duplicates visible
    // even when Fetch combines multiple Cache-Control fields into one list.
    const directives = (response.headers.get("cache-control") ?? "")
      .split(",")
      .map((item) => item.trim().toLowerCase())
      .sort();
    assert.deepEqual(
      directives,
      ["max-age=0", "must-revalidate", "no-transform", "public"],
      `Cache-Control mismatch at ${path}: ${directives.join(", ")}`,
    );
    assert.equal(
      response.headers.get("x-content-type-options"),
      "nosniff",
      path,
    );
    assert.equal(response.headers.get("referrer-policy"), "no-referrer", path);
    assert.equal(
      hash(new Uint8Array(await response.arrayBuffer())),
      receipt.files[name].sha256,
      path,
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

if (import.meta.main) {
  const [digest, url] = process.argv.slice(2);
  const receipt = verifyReceipt(digest);
  if (url) {
    assertLiveOrigin(url);
    await readback(url, receipt);
  } else console.log("Local asset inventory verified", receipt.commit);
}
