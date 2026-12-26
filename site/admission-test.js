import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import {
  readFileSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
  symlinkSync,
} from "node:fs";
import { extname } from "node:path";
import { brotliCompressSync, gzipSync } from "node:zlib";
import { chromium } from "playwright";
import { folder, hash, inventory, origin } from "./admission.js";
import {
  assertCompressed,
  assertLiveOrigin,
  verifyReceipt,
  readback,
  waitForReadback,
} from "./readback.js";

const scratch = mkdtempSync("evidence/reject-");
try {
  assert.throws(() => inventory(scratch));
  writeFileSync(scratch + "/extra.txt", "extra");
  assert.throws(() => inventory(scratch), /extra.txt/);
  rmSync(scratch + "/extra.txt");
  symlinkSync("absent", scratch + "/client.js");
  assert.throws(() => inventory(scratch), /client.js/);
} finally {
  rmSync(scratch, { recursive: true });
}
const digest = hash(readFileSync(folder + "/receipt.json"));
assert.throws(() => verifyReceipt("0".repeat(64)), /receipt digest/);
const receipt = verifyReceipt(digest);
assertLiveOrigin("https://zudo-icons.zudolab.dev");
for (const other of [
  "https://v1-zudo-icons.example.workers.dev",
  "https://zudo-icons.example.workers.dev",
  "https://zudo-icons.zudolab.dev.example.org",
  "https://zudo-icons.zudolab.dev@other.example.org",
  "https://zudo-icons.zudolab.dev/",
  "http://zudo-icons.zudolab.dev",
]) {
  assert.throws(() => assertLiveOrigin(other), /canonical gallery origin/);
  await assert.rejects(readback(other, receipt), /canonical gallery origin/);
}
const asset = (name) => readFileSync(folder + "/assets/" + name);
const card = "og/fb7c0fb912208d22ecf1.jpg";
assert.deepEqual(receipt.files[card], {
  bytes: 39746,
  sha256: "fb7c0fb912208d22ecf102153e6e34cb0fb0f2d5e39cf70259f6ab5df5967dbb",
});
const provenance = JSON.parse(asset("fonts/jost/PROVENANCE.json"));
assert.equal(provenance.license, "OFL-1.1");
assert.equal(provenance.licenseFile, "OFL.txt");
assert.match(asset("fonts/jost/OFL.txt").toString(), /SIL OPEN FONT LICENSE/);
const [face] = provenance.faces;
assert.equal(face.shippedFile, "jost-variable.woff2");
assert.equal(
  face.sha256,
  "aff94248816469c86f148da7113fb914922215395e651c13d1ad58dec2c26653",
);
assert.deepEqual(receipt.files["fonts/jost/jost-variable.woff2"], {
  sha256: face.sha256,
  bytes: face.bytes,
});
const headers = asset("_headers")
  .toString()
  .trim()
  .split("\n")
  .slice(1)
  .map((line) => line.trim().split(": "));
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".woff2": "font/woff2",
  ".txt": "text/plain",
  ".js": "text/javascript",
};
// Model force-trailing-slash and nearest 404.html on loopback only.
let cacheOverride;
let wrongFontType = false;
let staleApiResponses = 0;
let apiRequests = 0;
let statusOverride;
let requests = [];
let compress;
let uncompressedPath;
let injectBeacon = false;
const server = createServer((req, res) => {
  const path = new URL(req.url, "http://localhost").pathname;
  requests?.push(path);
  const name = path.slice(1) + (path.endsWith("/") ? "index.html" : "");
  const found = Object.hasOwn(receipt.files, name) && name !== "_headers";
  const file = found
    ? name
    : (path.startsWith("/ja/") ? "ja/" : "") + "404.html";
  for (const [key, value] of headers) res.setHeader(key, value);
  if (cacheOverride === null) res.removeHeader("Cache-Control");
  else if (cacheOverride !== undefined)
    res.setHeader("Cache-Control", cacheOverride);
  const type =
    wrongFontType && file.endsWith(".woff2")
      ? "application/octet-stream"
      : types[extname(file)];
  const encoded =
    path !== uncompressedPath &&
    req.headers["accept-encoding"].split(", ").includes(compress);
  if (encoded) res.setHeader("Content-Encoding", compress);
  res.writeHead(statusOverride?.(path) ?? (found ? 200 : 404), {
    "content-type": type,
  });
  if (path === "/api/") {
    apiRequests++;
    if (staleApiResponses > 0) {
      staleApiResponses--;
      return res.end("older version");
    }
  }
  // Cloudflare rewrites a page only when the client accepts HTML.
  if (
    injectBeacon &&
    file.endsWith(".html") &&
    req.headers.accept.includes("text/html")
  )
    return res.end(asset(file) + "<script></script>");
  const encode = compress === "br" ? brotliCompressSync : gzipSync;
  res.end(encoded ? encode(asset(file)) : asset(file));
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
try {
  assert.throws(() => assertLiveOrigin(base), /canonical gallery origin/);
  await readback(base, receipt);
  const fullPass = requests;
  requests = undefined;
  wrongFontType = true;
  await assert.rejects(readback(base, receipt), /jost-variable\.woff2/);
  wrongFontType = false;
  types[".jpg"] = "application/octet-stream";
  await assert.rejects(readback(base, receipt), /fb7c0fb912208d22ecf1/);
  types[".jpg"] = "image/jpeg";
  const policy = "public, max-age=0, must-revalidate";
  for (cacheOverride of [
    "public, max-age=31536000, must-revalidate",
    null,
    "public, max-age=0, must-revalidate, no-transform",
    "public, must-revalidate",
    "max-age=0, must-revalidate",
    "public, max-age=0, x-must-revalidate",
    [policy, "max-age=31536000"],
    policy + ", max-age=0",
    policy + ", s-maxage=60",
    policy + ", stale-while-revalidate=60",
    policy + ", immutable",
    policy + ", private",
  ]) {
    await assert.rejects(readback(base, receipt), /Cache-Control/);
  }
  cacheOverride = "MUST-REVALIDATE,	Public,MAX-AGE=0";
  await readback(base, receipt);
  cacheOverride = undefined;
  injectBeacon = true;
  await assert.rejects(readback(base, receipt), /Asset digest mismatch/);
  injectBeacon = false;
  const changed = structuredClone(receipt);
  changed.files["api/index.html"].sha256 = "0".repeat(64);
  await assert.rejects(readback(base, changed), /\/api\//);
  // Reproduce an old API page followed by an edge missing a new comparison.
  const beach = "/compare/beach.json";
  assert(fullPass.indexOf(beach) > fullPass.indexOf("/api/"));
  let missing = true;
  statusOverride = (path) => {
    if (path === beach && missing) {
      missing = false;
      return 404;
    }
  };
  requests = [];
  staleApiResponses = 1;
  await waitForReadback(base, receipt, { intervalMs: 0 });
  assert.deepEqual(requests, [
    ...fullPass.slice(0, fullPass.indexOf("/api/") + 1),
    ...fullPass.slice(0, fullPass.indexOf(beach) + 1),
    ...fullPass,
  ]);
  requests = undefined;
  const beforeMissing = apiRequests;
  statusOverride = (path) => (path === "/api/" ? 404 : undefined);
  await assert.rejects(
    waitForReadback(base, receipt, { timeoutMs: 1000, intervalMs: 650 }),
    /Expected 200 at \/api\/, got 404/,
  );
  assert(apiRequests - beforeMissing >= 2);
  // Even a one-off wrong status outside this case must fail immediately.
  for (const [target, status] of [
    ["/browse/unknown/", 200],
    ["/api/", 503],
  ]) {
    let failures = 0;
    statusOverride = (path) => {
      if (path === target && failures++ === 0) return status;
    };
    await assert.rejects(waitForReadback(base, receipt, { intervalMs: 0 }), {
      code: "ERR_ASSERTION",
      actual: status,
      message: new RegExp(target),
    });
  }
  statusOverride = undefined;
  staleApiResponses = Infinity;
  await assert.rejects(
    waitForReadback(base, receipt, { timeoutMs: 1000, intervalMs: 1000 }),
    /Asset digest mismatch at \/api\//,
  );
  staleApiResponses = 0;
  const beforeHeaderFailure = apiRequests;
  cacheOverride = null;
  // A stale edge can also serve the previous policy. It must converge in time.
  await assert.rejects(
    waitForReadback(base, receipt, { timeoutMs: 1000, intervalMs: 1000 }),
    /Cache-Control/,
  );
  cacheOverride = undefined;
  wrongFontType = true;
  await assert.rejects(waitForReadback(base, receipt), /jost-variable\.woff2/);
  assert.equal(apiRequests - beforeHeaderFailure, 2);
  wrongFontType = false;
  await assert.rejects(assertCompressed(base), /browse\/fine-line/);
  for (compress of ["br", "gzip"]) {
    await assertCompressed(base);
    for (uncompressedPath of ["/client.js", "/style.css"])
      await assert.rejects(
        assertCompressed(base),
        new RegExp("Uncompressed response at " + uncompressedPath),
      );
    uncompressedPath = undefined;
  }
  // Digests cover decompressed bytes.
  await readback(base, receipt);
  compress = undefined;
  const browser = await chromium.launch();
  try {
    for (const prefix of ["/", "/ja/"]) {
      const page = await browser.newPage({ javaScriptEnabled: false });
      for (const suffix of [
        "browse/unknown",
        "browse/unknown/",
        "missing/deep/path/",
      ]) {
        const response = await page.goto(base + prefix + suffix);
        assert.equal(response.status(), 404);
        assert.equal(
          await page.locator("html").getAttribute("lang"),
          prefix === "/" ? "en" : "ja",
        );
        assert((await page.locator("main a").boundingBox()).height >= 44);
        await page.locator("main a").click();
        assert.equal(page.url(), base + prefix + "browse/rounded/");
      }
      await page.close();
      const app = await browser.newPage();
      await app.goto(base + prefix + "browse/prism/#icon-team");
      assert.equal(
        await app.evaluate(() => document.activeElement.id),
        "icon-team",
      );
      await app.selectOption("#family-filter", "folded");
      await app.waitForURL(
        (url) =>
          url.origin === base &&
          url.pathname === prefix + "browse/folded/" &&
          url.hash === "#icon-team" &&
          url.searchParams.get("icon") === "team",
      );
      await app.waitForSelector("main[data-family=folded]");
      assert.equal(
        await app.locator('link[rel="canonical"]').getAttribute("href"),
        origin + prefix + "browse/folded/",
      );
      await app.close();
    }
  } finally {
    await browser.close();
  }
} finally {
  server.close();
}
