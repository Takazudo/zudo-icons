import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Resvg } from "@resvg/resvg-js";
import { buildSync, transformSync } from "esbuild";
import { chromium } from "playwright";
import { design, subjects } from "../dist/metadata.js";

const id = "brush";
const { prismSlot } = subjects.find((row) => row.id === id);
const resource = { drawings: {}, prismSlot };
for (const family of Object.keys(design.families)) {
  resource.drawings[family] = (
    await import(`../dist/styles/${family}/icons/${id}.js`)
  ).default;
}
function pixels(source) {
  return new Resvg(source, { fitTo: { mode: "width", value: 72 } })
    .render()
    .asPng();
}
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  await page.route("https://test.invalid/**", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<html lang="en"><body data-base="../../" data-family="prism"></body></html>',
    }),
  );
  await page.goto("https://test.invalid/demo/browse/prism/?q=brush");
  await page.addScriptTag({
    content: buildSync({
      entryPoints: ["site/exports.js"],
      bundle: true,
      write: false,
    }).outputFiles[0].text,
  });
  const cases = await page.evaluate(
    ({ resource, id }) => {
      const results = [];
      const root = document.documentElement;
      for (const theme of ["light", "dark"])
        for (const mono of [false, true])
          for (const family of Object.keys(resource.drawings)) {
            root.dataset.theme = theme;
            root.classList.toggle("mono", mono);
            const code = (format) =>
              window.r04.snippet(resource, family, id, format);
            const svg = code("SVG");
            const parsed = new DOMParser().parseFromString(
              svg,
              "image/svg+xml",
            );
            if (
              parsed.documentElement.localName !== "svg" ||
              parsed.querySelector("parsererror")
            )
              throw Error(family);
            results.push({
              family,
              theme,
              mono,
              svg,
              jsx: code("JSX"),
              tsx: code("TSX"),
              leaf: code("Import"),
            });
          }
      document.body.append(window.r04.controls(resource, "prism", id));
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (value) => {
            window.copied = value;
          },
        },
      });
      return results;
    },
    { resource, id },
  );
  for (const { family, theme, mono, svg, jsx, tsx, leaf } of cases) {
    const standalone = readFileSync(
      `dist/styles/${family}/icons/${id}.svg`,
      "utf8",
    );
    const accent = family === "prism" ? design.prism[prismSlot] : design.copper;
    // The Copper brush uses ink for the handle and spot for the bristles.
    let role = 0;
    const expected =
      !mono && ["prism", "copper"].includes(family)
        ? standalone.replaceAll("currentColor", () =>
            family === "copper" && role++ === 0
              ? "currentColor"
              : accent[theme],
          )
        : standalone;
    assert(
      pixels(svg).equals(pixels(expected)),
      `${family} ${theme} mono=${mono}`,
    );
    assert.doesNotMatch(svg, /var\(/);
    assert.equal(
      leaf,
      `import icon from "@takazudo/zudo-icons/styles/${family}/icons/${id}";`,
    );
    for (const [loader, source] of [
      ["jsx", jsx],
      ["tsx", tsx],
    ]) {
      assert.doesNotMatch(source, /(stroke|fill)-[a-z]/);
      transformSync(source, { loader });
    }
    assert.match(
      tsx,
      /export function IconBrush[A-Za-z]+\(props: SVGProps<SVGSVGElement>\)/,
    );
  }
  await page.locator('[data-act="copy:Link"]').click();
  assert.equal(
    await page.evaluate(() => window.copied),
    "https://test.invalid/demo/browse/prism/?icon=brush&q=brush&mono=1#icon-brush",
  );
  const status = page.locator(".export-status");
  assert.equal(await status.textContent(), "Copied link");
  await page.evaluate(() => (document.documentElement.lang = "ja"));
  await page.locator('[data-act="copy:Link"]').click();
  assert.equal(await status.textContent(), "リンクをコピーしました");
  await page.evaluate(() => (document.documentElement.lang = "en"));
  await page.locator("summary").click();
  const example = cases.find(
    (c) => c.family === "prism" && c.theme === "dark" && c.mono,
  );
  assert.equal(await page.locator("pre").textContent(), example.svg);
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.locator('[data-act="save"]').click(),
  ]);
  assert.equal(file.suggestedFilename(), "brush-prism.svg");
  assert.equal(readFileSync(await file.path(), "utf8"), example.svg);
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {
      throw Error("denied");
    };
  });
  await page.locator(".action [data-act='copy:TSX']").click();
  assert.equal(
    await page
      .locator(".manual-copy")
      .evaluate((el) => el.value.slice(el.selectionStart, el.selectionEnd)),
    example.tsx,
  );
  await page.locator(".seg").getByText("TSX", { exact: true }).click();
  await page.evaluate(() => {
    document.documentElement.classList.remove("mono");
    document.documentElement.dataset.theme = "light";
  });
  const expectedColor = cases.find(
    (c) => c.family === "prism" && c.theme === "light" && !c.mono,
  );
  assert.equal(await page.locator("pre").textContent(), expectedColor.tsx);
  assert.equal(
    await page.locator(".manual-copy").inputValue(),
    expectedColor.tsx,
  );
  await page.evaluate(
    ({ resource, id }) => {
      document.body.replaceChildren(
        window.r04.controls(resource, "prism", id, true),
      );
    },
    { resource, id },
  );
  assert.deepEqual(
    await page
      .locator(".sizes svg")
      .evaluateAll((nodes) =>
        nodes.map((n) => Number(n.getAttribute("width"))),
      ),
    design.sizes,
  );
  assert.equal(
    await page.locator(".bottom a").getAttribute("href"),
    "https://test.invalid/demo/browse/prism/?icon=brush&q=brush#icon-brush",
  );
  console.log(
    "40 export projections passed, including download and clipboard fallback",
  );
} finally {
  await browser.close();
}
