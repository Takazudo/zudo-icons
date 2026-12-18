import assert from "node:assert/strict";

// ZFB commits the history entry before the transition callback swaps the DOM.
export async function checkShell(browser, base) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(10000);
  const link = page.locator("#locale");
  async function checkRoute(path) {
    await page.waitForURL(base + path);
    await page
      .locator(
        'link[rel=canonical][href="https://zudo-icons.zudolab.dev/' +
          path +
          '"]',
      )
      .waitFor({ state: "attached" });
    assert.equal(
      await page.locator("link[rel=canonical]").getAttribute("href"),
      "https://zudo-icons.zudolab.dev/" + path,
    );
    assert.equal(
      await page
        .locator(".brand use")
        .evaluate((el) => new URL(el.getAttribute("href"), location.href).href),
      base + "brand.svg#mark",
    );
    assert.equal(await page.locator(".brand").innerText(), "zudo-icons");
    assert.match(await page.title(), /zudo-icons/);
    assert.equal(await page.locator("main h1").count(), 1);
    assert.equal(await page.locator(".nav a").count(), 3);
    assert.equal(await link.innerText(), path.startsWith("ja/") ? "JA" : "EN");
    assert.equal(
      await link.evaluate((el) => el.href),
      base + (path.startsWith("ja/") ? path.slice(3) : "ja/" + path),
    );
  }
  for (const mode of ["no-preference", "reduce"]) {
    await page.emulateMedia({ reducedMotion: mode });
    await page.goto(base);
    await page.locator(".nav a").nth(1).press("Enter");
    await checkRoute("guide/");
    await page.locator("main a[href$='/api/']:visible").first().click();
    await checkRoute("api/");
    await page.goBack();
    await checkRoute("guide/");
    await page.goForward();
    await checkRoute("api/");
  }
  for (const width of [1440, 1280, 921, 920, 761, 760, 390, 320]) {
    await page.setViewportSize({ width, height: width === 320 ? 740 : 844 });
    await page.goto(base + "guide/creating-icons/?recipe=rounded#idea");
    const mark = await page.locator(".brand use").elementHandle();
    for (const lang of ["en", "ja"]) {
      assert(
        await mark.evaluate(
          (el) => el === document.querySelector(".brand use"),
        ),
      );
      assert.equal(
        await page.locator(".brand").evaluate((el) => el.href),
        base + (lang === "ja" ? "ja/" : ""),
      );
      assert.equal(await page.locator("html").getAttribute("lang"), lang);
      assert(await page.locator(".nav").isVisible());
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        0,
        String(width),
      );
      const header = await page.locator("header").boundingBox();
      assert.equal(header.y, 0);
      assert.equal(
        (await page.locator(".nav").boundingBox()).y >= 40,
        width <= 760,
      );
      await link.press("Enter");
      const dialog = page.locator("#languages");
      assert(await dialog.isVisible());
      assert.equal(
        await dialog.locator("[aria-current]:focus").getAttribute("lang"),
        lang,
      );
      assert.equal(await link.getAttribute("aria-expanded"), "true");
      await page.keyboard.press("Escape");
      await page.waitForSelector("#locale:focus[aria-expanded=false]");
      await link.press("Space");
      const next = dialog.locator("a:not([aria-current])");
      const target = new URL(await next.evaluate((a) => a.href));
      assert.equal(
        target.search + target.hash,
        new URL(page.url()).search + new URL(page.url()).hash,
      );
      await next.press("Enter");
      await page.waitForURL(target.href);
      await page.waitForSelector(
        "html[lang=" + (lang === "en" ? "ja" : "en") + "]",
      );
    }
    await page.goto(base + "browse/fine-line/");
    await page.locator("#row-rocket").press("Enter");
    if (width <= 920) {
      await page.waitForSelector("#gallery-detail[open]");
      await page.keyboard.press("Escape");
      await page.waitForSelector("#row-rocket:focus");
    } else {
      await page.waitForSelector("#details #icon-rocket:visible");
      await page.evaluate(() => scrollBy(0, 600));
      const detail = await page.locator("#details").boundingBox();
      assert(
        detail.y >= (await page.locator("header").boundingBox()).height - 1,
      );
      assert(
        detail.y + detail.height <=
          (await page.locator("footer").boundingBox()).y + 1,
      );
    }
  }
  assert.deepEqual(errors, []);
  await page.close();
  console.log("ZFB history, responsive navigation, keyboard and focus passed");
}

// A mounted header alone does not keep an external SVG use painted in
// WebKit. Simulate an unavailable repeat fetch after the first good paint.
export async function checkLogo(browser, base) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    colorScheme: "dark",
    hasTouch: true,
  });
  try {
    await page.goto(base + "concept/");
    await page.evaluate(async () => {
      await document.fonts.ready;
      const link = document.querySelector(".brand");
      const mark = link.querySelector("use");
      window.logoFrames = [];
      for (const phase of ["zfb:before-swap", "zfb:after-swap"])
        document.addEventListener(phase, () => {
          const current = document.querySelector(".brand use");
          logoFrames.push([
            current === mark && link.contains(current),
            current.getBBox().width > 98,
            new URL(current.getAttribute("href"), location.href).href,
          ]);
        });
    });
    let repeats = 0;
    await page.route("**/brand.svg", (route) => {
      repeats++;
      return route.abort();
    });
    const logo = page.locator(".brand svg");
    const original = await logo.screenshot();
    for (const [selector, path] of [
      ['.nav a[href$="/guide/"]', "guide/"],
      ['.nav a[href$="/browse/fine-line/"]', "browse/fine-line/"],
      ['.nav a[href$="/guide/"]', "guide/"],
      ['.nav a[href$="/concept/"]', "concept/"],
      ['.nav a[href$="/guide/"]', "guide/"],
      [".brand", ""],
    ]) {
      if (selector === ".brand") await page.locator(selector).press("Enter");
      else await page.locator(selector).tap();
      await page.waitForSelector(
        'link[rel=canonical][href="https://zudo-icons.zudolab.dev/' +
          path +
          '"]',
        { state: "attached" },
      );
      const expected = [true, true, base + "brand.svg#mark"];
      assert.deepEqual(await page.evaluate(() => logoFrames.splice(0)), [
        expected,
        expected,
      ]);
      assert.equal(repeats, 0);
      assert.deepEqual(await logo.screenshot(), original);
    }
    assert.equal(await page.evaluate(() => document.activeElement.id), "main");
  } finally {
    await page.close();
  }
}
