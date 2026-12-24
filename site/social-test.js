import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readdirSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "./preview.js";

const origin = "https://zudo-icons.zudolab.dev";
const digest =
  "fb7c0fb912208d22ecf102153e6e34cb0fb0f2d5e39cf70259f6ab5df5967dbb";
const image = "og/fb7c0fb912208d22ecf1.jpg";
const pages = readdirSync("evidence/site", { recursive: true }).filter((name) =>
  name.endsWith(".html"),
);
assert.equal(pages.length, 44);
const server = preview().listen(0, "127.0.0.1");
await once(server, "listening");
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ javaScriptEnabled: false });
  for (const prefix of ["/", "/demo/"]) {
    const base = "http://127.0.0.1:" + server.address().port + prefix;
    const response = await fetch(base + image, { redirect: "error" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    const bytes = Buffer.from(await response.arrayBuffer());
    assert.equal(bytes.length, 39746);
    assert.equal(createHash("sha256").update(bytes).digest("hex"), digest);
    assert(bytes.includes(Buffer.from([0xff, 0xc2]))); // progressive SOF
    await page.goto(base + image);
    assert.deepEqual(
      await page
        .locator("img")
        .evaluate((img) => [img.naturalWidth, img.naturalHeight]),
      [1200, 630],
    );
    const descriptions = new Set();
    for (const file of pages) {
      const path = file.replace(/index\.html$/, ""),
        ja = file.startsWith("ja/");
      const res = await fetch(base + path, { redirect: "error" });
      assert.equal(res.status, 200);
      assert.match(
        res.headers.get("content-security-policy"),
        /default-src 'self'/,
      );
      // Parse only the original response head, without executing any application code.
      const head = (await res.text()).split("</head>")[0] + "</head>";
      const { title, entries, canonical, alternates } = await page.evaluate(
        (source) => {
          const doc = new DOMParser().parseFromString(source, "text/html");
          return {
            title: doc.title,
            canonical: doc.querySelector("link[rel=canonical]")?.href,
            alternates: Array.from(
              doc.head.querySelectorAll("link[rel=alternate]"),
              (el) => [el.hreflang, el.href],
            ),
            entries: Array.from(
              doc.head.querySelectorAll("meta[property],meta[name]"),
              (el) => [el.getAttribute("property") || el.name, el.content],
            ),
          };
        },
        head,
      );
      const meta = Object.fromEntries(entries);
      assert.equal(entries.length, Object.keys(meta).length, file);
      if (file.endsWith("404.html")) {
        assert.equal(meta.robots, "noindex");
        assert.equal(canonical, undefined);
        assert.deepEqual(alternates, []);
        assert(!entries.some(([key]) => /^(og|twitter):/.test(key)));
        continue;
      }
      assert.equal(canonical, origin + "/" + path);
      const english = path.replace(/^ja\//, "");
      assert.deepEqual(alternates, [
        ["en", origin + "/" + english],
        ["ja", origin + "/ja/" + english],
        ["x-default", origin + "/" + english],
      ]);
      assert.match(title, /zudo-icons/);
      assert(meta.description?.length >= 24, file);
      assert.equal(/[ぁ-んァ-ン一-龯]/.test(meta.description), ja, file);
      assert.equal(/[ぁ-んァ-ン一-龯]/.test(meta["og:image:alt"]), ja, file);
      assert.match(meta["og:image:alt"], /zudo-icons/);
      descriptions.add(meta.description);
      const expected = {
        "og:type": "website",
        "og:site_name": "zudo-icons",
        "og:title": title,
        "og:description": meta.description,
        "og:url": canonical,
        "og:locale": ja ? "ja_JP" : "en_US",
        "og:locale:alternate": ja ? "en_US" : "ja_JP",
        "og:image": origin + "/" + image,
        "og:image:type": "image/jpeg",
        "og:image:width": "1200",
        "og:image:height": "630",
        "twitter:card": "summary_large_image",
        "twitter:title": title,
        "twitter:description": meta.description,
        "twitter:image": origin + "/" + image,
        "twitter:image:alt": meta["og:image:alt"],
        "twitter:creator": "@Takazudo",
      };
      for (const [key, value] of Object.entries(expected))
        assert.equal(meta[key], value, file + " " + key);
    }
    assert.equal(descriptions.size, 42);
    console.log(
      prefix,
      "42 unique localized social descriptions, two noindex recoveries and approved 1200×630 JPEG passed",
    );
  }
} finally {
  await browser.close();
  server.close();
}
