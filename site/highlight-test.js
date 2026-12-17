import { highlight } from "./highlight.js";
import assert from "node:assert/strict";

// Pin the text a reader selects, independently of the build-time renderer.
const examples = {
  "guide/appearance/": [
    "color: #1359ad /* light */\ncolor: #72dbff /* dark */",
  ],
  "api/": [
    `import {subjects, design} from "@takazudo/zudo-icons/metadata"
import {isDrawable, isId, isFamily} from "@takazudo/zudo-icons/validate"
import icon from "@takazudo/zudo-icons/styles/rounded/icons/rocket"
import family from "@takazudo/zudo-icons/styles/rounded/registry"`,
  ],
};
for (const family of ["rounded", "folded", "off"]) {
  const ids = ["rocket", "book-open", "components", "rocket"];
  const options =
    family === "off" ? { enabled: false } : { enabled: true, family, ids };
  examples[family === "rounded" ? "guide/" : "guide/" + family + "/"] = [
    "npm ci --ignore-scripts\nnpm run build\nnpm pack ./dist --ignore-scripts\n",
    "npm install /path/to/takazudo-zudo-icons-0.0.0-private.0.tgz",
    'import { resolve } from "@takazudo/zudo-icons/build"\nawait resolve(' +
      JSON.stringify(options) +
      ")",
  ];
}

function luminance(rgb) {
  const channels = rgb.match(/^rgb\((\d+), (\d+), (\d+)\)$/);
  assert(channels, "Expected an opaque color: " + rgb);
  return channels.slice(1).reduce((sum, channel, index) => {
    const x = Number(channel) / 255;
    return (
      sum +
      [0.2126, 0.7152, 0.0722][index] *
        (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
    );
  }, 0);
}

async function palette(page, forced = false) {
  const colors = await page.locator("pre.hi-root").evaluateAll((blocks) =>
    blocks.map((block) => ({
      background: getComputedStyle(block).backgroundColor,
      foreground: [
        ...new Set(
          [...block.querySelectorAll("code, span")].map(
            (element) => getComputedStyle(element).color,
          ),
        ),
      ],
    })),
  );
  assert(colors.length);
  for (const { background, foreground } of colors) {
    const bg = luminance(background);
    for (const color of foreground) {
      const fg = luminance(color);
      const ratio = (Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05);
      assert(ratio >= 4.5, color + " on " + background + " at " + page.url());
    }
  }
  if (!forced) assert(colors.some(({ foreground }) => foreground.length >= 2));
  return colors;
}

export async function checkHighlight(browser, base) {
  const unsafe = 'const x = "</code></pre><script>alert(1)</script>&"';
  const { html } = await highlight(unsafe);
  assert(!html.includes("<script>"));
  assert(html.includes("&lt;script&gt;"));
  assert.deepEqual(await highlight(unsafe, "shell"), { source: unsafe });
  const plain = await browser.newPage({
    javaScriptEnabled: false,
    viewport: { width: 320, height: 800 },
  });
  for (const locale of ["", "ja/"]) {
    await plain.emulateMedia({ colorScheme: locale ? "dark" : "light" });
    for (const [path, expected] of Object.entries(examples)) {
      await plain.goto(base + locale + path);
      assert.equal(await plain.locator("pre pre").count(), 0);
      const code = plain.locator("pre.hi-root > code");
      assert.deepEqual(await code.allTextContents(), expected, locale + path);
      assert(
        await code.evaluateAll((nodes) =>
          nodes.every(
            (node) =>
              node.querySelector(
                node.textContent.startsWith("npm")
                  ? ".hi-fn"
                  : node.textContent.startsWith("import")
                    ? ".hi-kw"
                    : ".hi-com",
              ) &&
              node.parentElement.scrollWidth <=
                node.parentElement.clientWidth + 1,
          ),
        ),
        locale + path,
      );
      await palette(plain);
    }
  }
  await plain.close();

  const page = await browser.newPage({ colorScheme: "light" });
  page.setDefaultTimeout(5000);
  await page.goto(base + "guide/");
  const light = await palette(page);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.waitForSelector('html[data-theme="dark"]');
  const dark = await palette(page);
  assert.notDeepEqual(light, dark);
  for (const [mode, expected] of [
    ["light", light],
    ["dark", dark],
  ]) {
    await page.locator("#theme").click();
    await page.locator('#schemes button[value="' + mode + '"]').click();
    assert.deepEqual(await palette(page), expected);
  }
  await page.emulateMedia({ forcedColors: "active" });
  await palette(page, true);
  await page.emulateMedia({ forcedColors: "none" });

  await page.goto(base + "browse/rounded/#icon-rocket");
  const article = page.locator("article:visible");
  const source =
    'import icon from "@takazudo/zudo-icons/styles/rounded/icons/rocket"';
  const block = article.locator("pre.hi-root > code");
  assert.equal(await block.textContent(), source);
  assert.equal(
    await block.locator(".hi-str").textContent(),
    source.slice(source.indexOf('"')),
  );
  const button = article.locator("[data-copy=pre]");
  const status = article.locator("[role=status]");
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await button.click();
  await status.filter({ hasText: "Copied" }).waitFor();
  assert.equal(
    await page.evaluate(() => navigator.clipboard.readText()),
    source,
  );
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: () =>
          Promise.reject(new DOMException("Denied", "NotAllowedError")),
      },
    });
  });
  await button.click();
  await block.waitFor();
  assert.equal(await status.textContent(), "Select and copy");
  assert.equal(await page.evaluate(() => getSelection().toString()), source);
  await page.close();
}
