import assert from "node:assert/strict";
import { hold } from "./loading-test.js";

const desktop = { width: 1280, height: 800 };
const phone = { width: 390, height: 844 };
const gallery = "browse/fine-line/";

async function open(browser, viewport) {
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(10000);
  return page;
}
// Stop between the first paint and client.js, where a slow connection stops.
async function firstPaint(page, url) {
  const client = await hold(page, "**/client.js");
  await page.addInitScript(() => {
    window.shift = 0;
    new PerformanceObserver((list) => {
      for (const { value } of list.getEntries()) shift += value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  await page.goto(url, { waitUntil: "commit" });
  await page.waitForFunction(() => document.readyState === "interactive");
  await frames(page);
  await page.evaluate(async () => void (await document.fonts.ready));
  return client;
}
const frames = (page) =>
  page.evaluate(async () => {
    for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  });
const enhanced = (page) =>
  page.waitForFunction(
    () => !document.querySelector("header .appearance").hidden,
  );

async function checkTakeover(browser, base) {
  const positions = () =>
    Array.from(
      document.querySelectorAll(
        "html, .catalog, .results, .comparison, header a",
      ),
      (el) => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [el.localName, x, y, width, height];
      },
    );
  for (const viewport of [desktop, phone])
    for (const route of [gallery, "ja/" + gallery, "concept/", "ja/concept/"]) {
      const page = await open(browser, viewport);
      const client = await firstPaint(page, base + route);
      const control = route.includes("concept") ? "#subject" : "#search";
      for (const selector of [control, "#theme-toggle"])
        assert.equal(
          await page.evaluate((s) => {
            document.querySelector(s).focus();
            return document.activeElement.localName;
          }, selector),
          "body",
        );
      const before = await page.evaluate(positions);
      client.release();
      await enhanced(page);
      assert.deepEqual(await page.evaluate(positions), before, route);
      assert(await page.locator(control).isVisible());
      await frames(page);
      const shift = await page.evaluate(() => window.shift);
      assert(shift < 0.05, `${route} at ${viewport.width}: ${shift}`);
      await page.close();
    }
}

async function checkEarlyChoice(browser, base) {
  for (const viewport of [desktop, phone]) {
    const page = await open(browser, viewport);
    const client = await firstPaint(page, base + gallery);
    const row = page.locator(".results .item").nth(4);
    await row.click();
    assert.equal(await page.evaluate(() => scrollY), 0);
    client.release();
    await enhanced(page);
    assert.equal(await row.getAttribute("aria-current"), "true");
    const id = (await row.getAttribute("id")).replace("row-", "");
    assert(await page.locator("#icon-" + id).isVisible());
    await page.close();
  }
}

async function checkSharedLinks(browser, base) {
  for (const width of [1280, 1440])
    for (const link of [
      "?icon=git-branch#icon-git-branch",
      "#icon-git-branch",
      "?icon=git-branch",
    ]) {
      const page = await open(browser, { ...desktop, width });
      await page.goto(base + gallery + link);
      // The fragment may still scroll the page in the frame after loading.
      await frames(page);
      const [bar, row] = await page.evaluate(() =>
        ["#tools", "#row-git-branch.chosen"].map((selector) =>
          document.querySelector(selector).getBoundingClientRect().toJSON(),
        ),
      );
      assert(
        row.top >= bar.bottom && row.bottom <= desktop.height,
        `${link} at ${width}: row at ${row.top}, filter ends at ${bar.bottom}`,
      );
      await page.close();
    }
}

async function checkReturn(browser, base) {
  for (const viewport of [desktop, phone]) {
    const page = await open(browser, viewport);
    await page.goto(base + gallery);
    await page.locator("#row-git-branch").click();
    if (viewport === phone) await page.keyboard.press("Escape");
    await page.evaluate(() => scrollBy(0, 500));
    await page.waitForFunction(() => history.state.scrollY === scrollY);
    const y = await page.evaluate(() => scrollY);
    // The web font can still change the heading above by a few pixels.
    const kept = async () => {
      await frames(page);
      const now = await page.evaluate(() => scrollY);
      assert(Math.abs(now - y) < 10, `${viewport.width}: ${y} became ${now}`);
    };
    await page.reload();
    await kept();
    await page.locator("header .nav a").last().click();
    await page.waitForSelector(".conceptLayout");
    const back = await hold(page, base + gallery);
    await page.goBack({ waitUntil: "commit" });
    await back.seen;
    // Scrolling on while the Gallery loads must not replace its position.
    await page.evaluate(() => scrollTo(0, 300));
    await page.waitForFunction(() => history.state.scrollY === 300);
    back.release();
    await page.waitForSelector("#gallery.interactive");
    await kept();
    await page.close();
  }
}

// A failed or stalled client.js must leave every detail readable.
async function checkWithoutClient(browser, base) {
  for (const stalled of [false, true]) {
    const page = await open(browser, desktop);
    if (stalled) {
      await page.clock.install();
      await firstPaint(page, base + gallery);
      assert.equal(await page.locator("#icon-rocket").isVisible(), false);
      await page.clock.fastForward(10000);
    } else {
      await page.route("**/client.js", (route) => route.abort());
      await page.goto(base + gallery);
    }
    assert.equal(await page.locator("#plain a[data-style]").count(), 10);
    assert(await page.locator("#plain").isVisible());
    assert.equal(
      await page
        .locator("#details article")
        .evaluateAll(
          (articles) => articles.filter((el) => el.checkVisibility()).length,
        ),
      240,
    );
    assert.equal(await page.locator("#tools").isVisible(), false);
    await page.close();
  }
}

export async function checkStability(browser, base) {
  await checkTakeover(browser, base);
  await checkEarlyChoice(browser, base);
  await checkSharedLinks(browser, base);
  await checkReturn(browser, base);
  await checkWithoutClient(browser, base);
  console.log("Layout, shared links and scroll position stay still on load");
}
