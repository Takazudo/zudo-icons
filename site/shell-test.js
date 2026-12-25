import assert from "node:assert/strict";

const githubMark =
  "M12 .5C5.649.5.5 5.649.5 12a11.5 11.5 0 0 0 7.86 10.915c.575.106.785-.25.785-.556 0-.274-.01-1-.016-1.962-3.198.695-3.873-1.541-3.873-1.541-.523-1.327-1.277-1.68-1.277-1.68-1.044-.714.079-.699.079-.699 1.154.082 1.761 1.186 1.761 1.186 1.026 1.758 2.692 1.25 3.348.956.104-.743.401-1.25.73-1.537-2.553-.29-5.238-1.276-5.238-5.682 0-1.255.448-2.282 1.182-3.086-.119-.29-.512-1.458.111-3.04 0 0 .964-.309 3.159 1.18A10.98 10.98 0 0 1 12 6.036c.977.005 1.963.132 2.883.387 2.193-1.49 3.155-1.18 3.155-1.18.625 1.582.232 2.75.114 3.04.736.804 1.18 1.831 1.18 3.086 0 4.417-2.689 5.389-5.25 5.673.412.355.779 1.056.779 2.129 0 1.538-.014 2.778-.014 3.156 0 .31.207.668.79.555A11.502 11.502 0 0 0 23.5 12C23.5 5.649 18.351.5 12 .5Z";

export async function checkGithub(page, lang) {
  const name = lang === "ja" ? "GitHub リポジトリ" : "GitHub repository";
  const link = page.getByRole("link", { name, exact: true });
  assert.equal(await link.count(), 1);
  assert.equal(await page.locator("header .tools .git").count(), 1);
  assert(await link.evaluate((el) => el.matches("header .tools .git")));
  assert(await link.isVisible());
  assert.deepEqual(
    await link.evaluate((el) => [
      el.getAttribute("href"),
      el.target,
      el.rel,
      el.getAttribute("aria-label"),
      el.title,
      el.innerText.trim(),
      el.previousElementSibling.id,
      el.nextElementSibling.className,
    ]),
    [
      "https://github.com/Takazudo/zudo-icons",
      "_blank",
      "noopener noreferrer",
      name,
      name,
      "",
      "languages",
      "appearance",
    ],
  );
  assert.deepEqual(
    await link
      .locator("svg")
      .evaluate((svg) => [
        svg.getAttribute("width"),
        svg.getAttribute("height"),
        svg.getAttribute("viewBox"),
        svg.getAttribute("fill"),
        svg.getAttribute("aria-hidden"),
        svg.querySelectorAll("path").length,
        svg.querySelector("path").getAttribute("d"),
        svg.getBoundingClientRect().width,
        svg.getBoundingClientRect().height,
      ]),
    ["20", "20", "0 0 24 24", "currentColor", "true", 1, githubMark, 20, 20],
  );
  const box = await link.boundingBox();
  // Firefox reports 40.00002.
  assert.deepEqual(
    [box.width, box.height].map((side) => +side.toFixed(2)),
    [40, 40],
  );
  const tools = await page.locator("header .tools").boundingBox();
  assert(box.x >= tools.x && box.x + box.width <= tools.x + tools.width + 0.5);
  assert(box.y >= tools.y && box.y + box.height <= tools.y + tools.height);
  const brand = await page.locator(".brand").boundingBox();
  assert(brand.x + brand.width < tools.x, "brand and tools overlap");
}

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
    await checkGithub(page, path.startsWith("ja/") ? "ja" : "en");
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
  for (const width of [1440, 1280, 921, 920, 761, 760, 390, 355, 320]) {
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
      await checkGithub(page, lang);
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
    // The keyboard goes on in the details. A click keeps its place in the list.
    if (width <= 920) {
      await page.waitForSelector("#gallery-detail[open] #icon-rocket:focus");
      await page.keyboard.press("Escape");
      await page.waitForSelector("#row-rocket:focus");
    } else {
      await page.waitForSelector("#details #icon-rocket:focus");
      await page.locator("#row-heart").click();
      await page.waitForSelector("#details #icon-heart:not(:focus)");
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
  // The header covers the top of the window, where the browser puts the target
  // of a link and the next control on the way back.
  await page.setViewportSize({ width: 390, height: 700 });
  await page.goto(base + "guide/using-icons/");
  await page.locator("[data-syntax]").first().waitFor();
  await page.locator("a.skip").press("Enter");
  await page.waitForSelector("main:focus");
  assert.equal(await page.evaluate(() => scrollY), 0);
  const controls = page.locator("main :is(a, button, pre, summary):visible");
  await page.locator("footer a").first().focus();
  for (const control of (await controls.all()).reverse()) {
    await page.keyboard.press("Shift+Tab");
    const [name, focused, bottom, header] = await control.evaluate((el) => [
      el.innerText,
      el === document.activeElement,
      el.getBoundingClientRect().bottom,
      document.querySelector("header").getBoundingClientRect().bottom,
    ]);
    assert(focused, name);
    assert(bottom > header, `${name} ends at ${bottom}`);
  }
  // On paper nothing scrolls, and a fixed link would show on every page.
  await page.goto(base + "guide/");
  await page.emulateMedia({ media: "print" });
  assert.deepEqual(
    await page.evaluate(() => [
      document.querySelector("a.skip").checkVisibility(),
      Array.from(document.querySelectorAll(".reader pre")).some(
        (el) => el.scrollHeight > el.clientHeight,
      ),
    ]),
    [false, false],
  );
  // A name on two lines stays in the middle of its tile.
  await page.emulateMedia({ media: null });
  await page.setViewportSize({ width: 360, height: 700 });
  for (const prefix of ["", "ja/"]) {
    await page.goto(base + prefix + "browse/fine-line/");
    const wrapped = await page
      .locator(".item :is(b, code)")
      .evaluateAll((names) =>
        names.flatMap((name) => {
          const tile = name.parentElement.getBoundingClientRect();
          const text = name.firstChild;
          const range = new Range();
          const lines = [];
          for (let i = 0; i < text.length; i++) {
            if (text.data[i] === " ") continue;
            range.setStart(text, i);
            range.setEnd(text, i + 1);
            const { top, left, right } = range.getBoundingClientRect();
            if (lines.at(-1)?.top !== top)
              lines.push({ top, left, start: text.data.slice(i) });
            lines.at(-1).right = right;
          }
          if (lines.length < 2) return [];
          return lines.map(({ start, left, right }) => ({
            start,
            offset: (left + right - tile.left - tile.right) / 2,
          }));
        }),
      );
    assert(wrapped.length > 0);
    for (const { start, offset } of wrapped) {
      assert(Math.abs(offset) < 2, `${start} is ${offset} px off center`);
      assert.doesNotMatch(start, /^[ァィゥェォッャュョー]/);
    }
  }
  // The page ends before these sections reach the top of a tall window.
  await page.setViewportSize({ width: 1920, height: 1080 });
  const marked = (hasText) =>
    page.locator(".outline [aria-current]", { hasText }).waitFor();
  async function choose(hasText) {
    await page.locator(".outline a", { hasText }).click();
    await marked(hasText);
  }
  await page.goto(base + "credits/");
  await choose("Artwork & source");
  await page.goto(base + "concept/");
  await choose("Copper");
  await choose("Prism");
  await page.goBack();
  await marked("Copper");
  await page.evaluate(() => scrollTo(0, 0));
  await marked("Fine line");
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await marked("Prism");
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
