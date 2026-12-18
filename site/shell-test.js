import assert from "node:assert/strict";

export async function checkShell(browser, base) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.setDefaultTimeout(10000);
  await page.goto(base + "guide/");
  const geometry = () =>
    page.evaluate(() => {
      const footer = document.querySelector("footer").getBoundingClientRect();
      return [
        footer.height,
        document.documentElement.scrollHeight -
          Math.round(scrollY + footer.bottom),
        document.documentElement.scrollWidth - innerWidth,
      ];
    });
  const direct = {};
  for (const path of ["ja/guide/", "browse/rounded/", "guide/"]) {
    await page.goto(base + path);
    direct[path] = { geometry: await geometry(), title: await page.title() };
    assert.deepEqual(direct[path].geometry.slice(1), [0, 0]);
  }
  assert.equal(await page.locator(".zfb-route-announcer").count(), 0);
  async function announced(path) {
    await page.waitForURL(base + path);
    await page.waitForFunction(
      (title) =>
        document.title === title &&
        document.querySelector(".zfb-route-announcer")?.textContent ===
          document.title,
      direct[path].title,
    );
    const a = page.locator(".zfb-route-announcer");
    assert.equal(await a.count(), 1);
    assert.deepEqual(
      await a.evaluate((el) => {
        const style = getComputedStyle(el),
          box = el.getBoundingClientRect();
        return [
          el.ariaLive,
          el.ariaAtomic,
          el.ariaHidden,
          style.position,
          style.overflow,
          style.clipPath,
          style.whiteSpace,
          box.width,
          box.height,
        ];
      }),
      [
        "assertive",
        "true",
        null,
        "absolute",
        "hidden",
        "inset(50%)",
        "nowrap",
        1,
        1,
      ],
    );
    await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
    assert.deepEqual(await geometry(), direct[path].geometry);
  }
  for (let i = 0; i < 2; i++) {
    await page.locator("header nav a").nth(1).click();
    await announced("browse/rounded/");
    await page.locator("header nav a").nth(2).click();
    await announced("guide/");
  }
  await page.goBack();
  await announced("browse/rounded/");
  await page.goForward();
  await announced("guide/");
  await page.locator("#locale").click();
  await announced("ja/guide/");
  for (const lang of ["", "ja/"]) {
    await page.goto(base + lang + "browse/rounded/#icon-accessibility");
    for (const width of [320, 390, 779, 780, 1023, 1024, 1279, 1280, 1440]) {
      const height = width === 1024 ? 480 : width < 780 ? 844 : 900;
      await page.setViewportSize({ width, height });
      await page.evaluate(() => scrollTo(0, 0));
      const box = (selector) => page.locator(selector).boundingBox();
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      assert.equal(await page.locator("header nav").isVisible(), width >= 780);
      if (width < 780) {
        await page.locator(".menu summary").press("Enter");
        assert(await page.locator(".menu a").first().isVisible());
        await page.keyboard.press("Escape");
        assert(await page.locator(".menu summary:focus").count());
      }
      if (width <= 920) {
        assert(await page.locator("ul .inline-detail #details").count());
        assert(
          (await box("#details")).y >= (await box("#row-accessibility")).y,
        );
        continue;
      }
      assert((await box("#tools")).y <= (await box("#details")).y);
      for (const y of [1050, 3000, 100000, 1050]) {
        await page.evaluate((y) => scrollTo(0, y), y);
        const header = await box("header"),
          rail = await box("#details");
        assert.equal(header.y, 0);
        assert(
          rail.y >= header.height && rail.y + rail.height <= height,
          JSON.stringify({ lang, width, y, header, rail }),
        );
        assert(rail.y + rail.height <= (await box("footer")).y + 1);
        assert((await box("#icon-accessibility")).y > header.height);
      }
      if (width === 1024) {
        const last = page.locator("article:visible a").last();
        await last.focus();
        assert((await box("article:visible a:focus")).y < height);
        await page.locator("article:visible summary").last().click();
      }
    }
    await page
      .locator("#row-rocket")
      .evaluate((el) => el.scrollIntoView({ block: "center" }));
    const before = await page.evaluate(() => scrollY);
    await page.locator("#row-rocket").click();
    assert.equal(await page.evaluate(() => scrollY), before);
    assert(await page.locator("#icon-rocket:focus").count());
    // Use the visible sticky link without Playwright auto-scrolling it.
    const api = await page.locator("header nav a").last().boundingBox();
    await page.mouse.click(api.x + api.width / 2, api.y + api.height / 2);
    await page.waitForSelector('header nav a[aria-current][href$="api/"]');
    await page.goBack();
    await page.waitForSelector("#icon-rocket:focus");
    await page.waitForFunction(
      () => document.querySelector("#count")?.textContent,
    );
    assert.equal(await page.evaluate(() => scrollY), before);
    await page.keyboard.press("Escape");
    assert(await page.locator("#row-rocket:focus").count());
  }
  await page.close();
  for (const mode of ["normal", "reduce", "unsupported"]) {
    const p = await browser.newPage({
      reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
    });
    p.on("pageerror", (err) => errors.push(err.message));
    await p.addInitScript((mode) => {
      if (mode === "unsupported") document.startViewTransition = undefined;
      window.framesSeen = [];
      document.addEventListener("zfb:before-swap", (event) => {
        event.viewTransition.ready.then(() => {
          const names = document
            .getAnimations()
            .map((a) => a.effect.pseudoElement)
            .filter(Boolean);
          window.framesSeen.push(names);
        });
      });
    }, mode);
    await p.goto(base);
    await p.evaluate(() => (window.shell = document.querySelector("header")));
    async function check(path, n) {
      await p.waitForFunction((n) => window.framesSeen.length === n, n, {
        timeout: 10000,
      });
      assert.equal(p.url(), base + path);
      assert(
        await p.evaluate(
          () => window.shell === document.querySelector("header"),
        ),
      );
      assert.equal(
        await p.locator("#locale").evaluate((a) => a.href),
        base + "ja/" + path,
      );
      assert.equal(
        await p
          .locator("header nav a")
          .first()
          .evaluate((a) => a.href),
        base + "#styles",
      );
      assert.equal(
        await p
          .locator("header use")
          .evaluate(
            (el) => new URL(el.getAttribute("href"), location.href).href,
          ),
        base + "brand.svg#mark",
      );
      assert.equal(
        await p.locator("link[rel=canonical]").getAttribute("href"),
        "https://zudo-icons.zudolab.dev/" + path,
      );
      const names = await p.evaluate(() => window.framesSeen.at(-1));
      if (mode === "normal")
        assert(
          names.some((x) => x.includes("(content)")),
          JSON.stringify(names),
        );
      else assert.deepEqual(names, []);
      assert(names.every((x) => x.includes("(content)")));
    }
    await p.locator("header nav a").nth(2).click();
    await check("guide/", 1);
    await p.locator(".choices a").nth(1).click();
    await check("guide/folded/", 2);
    await p.locator("header nav a").last().click();
    await check("api/", 3);
    await p.goBack();
    await check("guide/folded/", 4);
    await p.goBack();
    await check("guide/", 5);
    await p.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Sticky detail, header identity, transition scope and history passed",
  );
}
