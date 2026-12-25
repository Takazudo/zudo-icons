import assert from "node:assert/strict";
import { checkGithub } from "./shell-test.js";
import { design } from "../dist/metadata.js";

async function palette(page, mode) {
  const colors = await page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const names = [
      "bg",
      "paper",
      "selected",
      "ink",
      "sub",
      "accent",
      "edge",
      "blue",
      "spot",
      "p0",
      "p1",
      "p2",
      "p3",
      "p4",
      "p5",
    ];
    const ctx = document.createElement("canvas").getContext("2d");
    const values = Object.fromEntries(
      names.map((name) => [
        name,
        root
          .getPropertyValue(
            "--" +
              (name === "spot" || /^p[0-5]$/.test(name)
                ? name
                : "zw-color-" +
                  ({ bg: "canvas", sub: "secondary", blue: "focus" }[name] ??
                    name)),
          )
          .trim()
          .toLowerCase(),
      ]),
    );
    for (const [key, value] of Object.entries(values)) {
      if (!value.startsWith("oklch")) continue;
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      values[key] =
        "#" +
        Array.from(ctx.getImageData(0, 0, 1, 1).data.slice(0, 3), (v) =>
          v.toString(16).padStart(2, "0"),
        ).join("");
    }
    return values;
  });
  function luminance(hex) {
    if (hex === "white") hex = "#ffffff";
    if (hex.length === 4)
      hex = "#" + [...hex.slice(1)].map((x) => x + x).join("");
    return hex
      .slice(1)
      .match(/../g)
      .reduce((sum, v, i) => {
        const x = parseInt(v, 16) / 255;
        return (
          sum +
          [0.2126, 0.7152, 0.0722][i] *
            (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)
        );
      }, 0);
  }
  function contrast(a, b) {
    const x = luminance(colors[a]),
      y = luminance(colors[b]);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  }
  for (const bg of ["bg", "paper", "selected"]) {
    for (const text of ["ink", "sub", "accent", "blue"])
      assert(contrast(text, bg) >= 4.5, text);
    assert(contrast("edge", bg) >= 3);
    for (const [i, role] of [design.copper, ...design.prism].entries()) {
      const name = i ? "p" + (i - 1) : "spot";
      assert.equal(colors[name], role[mode].toLowerCase());
      assert(contrast(name, bg) >= 3, name);
    }
  }
}
export async function checkThemes(browser, url) {
  const page = await browser.newPage({
    viewport: { width: 320, height: 800 },
    colorScheme: "light",
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) =>
      console.error(e.blockedURI),
    );
    const observer = new MutationObserver(() => {
      if (document.body) {
        window.initialMode = document.documentElement.dataset.theme;
        window.initialTime = performance.now();
        observer.disconnect();
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  const theme = page.locator("#theme-toggle");
  async function check(pref, mode) {
    await page.waitForFunction(
      ([pref, mode]) =>
        document.querySelector("#theme-toggle").value === pref &&
        document.documentElement.dataset.theme === mode &&
        getComputedStyle(document.documentElement).colorScheme === mode,
      [pref, mode],
    );
    const { height, width } = await theme.boundingBox();
    assert(height >= 44 && width >= 44);
    await palette(page, mode);
  }
  const response = await page.goto(url + "browse/prism/");
  assert.match(
    response.headers()["content-security-policy"],
    /default-src 'self'/,
  );
  await check("system", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await check("system", "dark");
  await theme.focus();
  await theme.press("Enter");
  await page.keyboard.press("Escape");
  assert(await theme.evaluate((el) => el === document.activeElement));
  async function choose(value) {
    await theme.press("Enter");
    await page.locator('#schemes button[value="' + value + '"]').press("Enter");
    assert.deepEqual(
      await theme.evaluate((el) => [
        document.activeElement.id || document.activeElement.localName,
        el.getAttribute("aria-expanded"),
      ]),
      ["theme-toggle", "false"],
    );
  }
  await choose("light");
  assert.deepEqual(
    await theme.evaluate((el) => {
      const style = getComputedStyle(el);
      return [style.outlineWidth, style.outlineOffset];
    }),
    ["3px", "2px"],
  );
  await check("light", "light");
  for (const mode of ["light", "dark"]) {
    const other = mode === "light" ? "dark" : "light";
    await choose(mode);
    for (const colorScheme of [mode, other]) {
      await page.emulateMedia({ colorScheme });
      await page.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r())),
          ),
      );
      await check(mode, mode);
    }
    await page.reload();
    assert.equal(await page.evaluate(() => window.initialMode), mode);
    await page.waitForFunction(
      () => performance.getEntriesByName("first-contentful-paint").length > 0,
    );
    assert(
      await page.evaluate(
        () =>
          window.initialTime <=
          performance.getEntriesByName("first-contentful-paint")[0].startTime,
      ),
    );
    await check(mode, mode);
    const family = mode === "light" ? "copper" : "prism";
    await page.selectOption("#family-filter", family);
    await page.waitForSelector("main[data-family=" + family + "]");
    await check(mode, mode);
    await page.locator("#locale").click();
    await page.locator("#languages [data-locale]:not([aria-current])").click();
    await page.waitForURL(
      url + (mode === "light" ? "ja/" : "") + "browse/" + family + "/**",
    );
    await page.waitForSelector(
      "html[lang=" + (mode === "light" ? "ja" : "en") + "]",
    );
    await check(mode, mode);
    assert.equal(
      await theme.getAttribute("aria-label"),
      mode === "light" ? "テーマ" : "Theme",
    );
  }
  // Paper is white, also after choosing the dark theme.
  await page.evaluate(() => dispatchEvent(new Event("beforeprint")));
  await check("dark", "light");
  await page.evaluate(() => dispatchEvent(new Event("afterprint")));
  await check("dark", "dark");
  await choose("system");
  await check("system", "light");
  await page.reload();
  await check("system", "light");
  await page.evaluate(() => localStorage.setItem("theme", "invalid"));
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  await check("system", "dark");
  await page.addInitScript(() =>
    Object.defineProperty(window, "localStorage", {
      get() {
        throw Error("blocked");
      },
    }),
  );
  await page.reload();
  await check("system", "dark");
  await choose("light");
  await check("light", "light");
  assert.deepEqual(errors, []);
  await page.close();
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(url + "ja/browse/prism/");
  assert(await plain.locator("#theme-toggle").isHidden());
  await checkGithub(plain, "ja");
  for (const colorScheme of ["light", "dark"]) {
    await plain.emulateMedia({ colorScheme });
    await palette(plain, colorScheme);
    assert.equal(
      await plain.evaluate(
        () => getComputedStyle(document.documentElement).colorScheme,
      ),
      colorScheme,
    );
  }
  // The example of an image file is black in every theme.
  await plain.goto(url + "guide/appearance/");
  for (const forcedColors of ["none", "active"]) {
    await plain.emulateMedia({ forcedColors });
    assert.equal(
      await plain
        .locator(".reader img")
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      "rgb(255, 255, 255)",
    );
  }
  await plain.close();
  console.log(
    "theme, preference, first body, CSP, no-script and contrast passed",
  );
}
