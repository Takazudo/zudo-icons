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
  // document.fonts.ready also waits for client.js in Firefox and WebKit.
  await page.evaluate(async () => {
    for (const font of document.fonts)
      if (font.status === "loading") await font.loaded;
  });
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
    for (const [route, control] of [
      [gallery, "#search"],
      ["ja/" + gallery, "#search"],
      ["concept/", "#subject"],
      ["ja/concept/", "#subject"],
      ["guide/creating-icons/", "[data-choice]"],
    ]) {
      const page = await open(browser, viewport);
      const client = await firstPaint(page, base + route);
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
      // WebKit can run client.js before a late style sheet arrives.
      const styles = await hold(page, "**/style.css");
      const client = page.waitForResponse("**/client.js");
      await page.goto(base + gallery + link, { waitUntil: "commit" });
      await styles.seen;
      await (await client).finished();
      await page.waitForTimeout(100);
      styles.release();
      await page.waitForLoadState();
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

// The address names the selected icon even when the reader has not chosen one.
// That must not open its details or scroll to its row.
async function checkUnasked(browser, base) {
  for (const viewport of [desktop, phone]) {
    const page = await open(browser, viewport);
    let chosen = "brush";
    async function still(step) {
      await frames(page);
      assert.deepEqual(
        await page.evaluate(() => [
          scrollY,
          document.querySelector("#gallery-detail").open,
          document.querySelector(".results .chosen").id,
        ]),
        [0, false, "row-" + chosen],
        `${step} at ${viewport.width}`,
      );
    }
    async function language(code) {
      await page.locator("#locale").click();
      await page.locator(`#languages [data-locale=${code}]`).click();
      await page.waitForSelector(`html[lang=${code}] #gallery.interactive`);
    }
    await page.goto(base + gallery);
    await enhanced(page);
    await page.locator("a.skip").press("Enter");
    await page.waitForSelector("main:focus");
    await still("skipping to the content");
    await page.goto(base + gallery + "?icon=brush");
    await enhanced(page);
    await still("opening the address of an untouched Gallery");
    if (viewport === phone) {
      await page.locator("#row-heart").click();
      await page.keyboard.press("Escape");
      await page.waitForSelector("#row-heart:focus");
      chosen = "heart";
    }
    await language("ja");
    await still("switching the language");
    // An outdated tab leaves the next page to the browser. It asks twice, once
    // through the HTTP cache and once past it.
    await page.route(
      base + gallery,
      (route) => route.fulfill({ body: "another version" }),
      { times: 2 },
    );
    await language("en");
    await still("switching the language in an outdated tab");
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
    // zfb-runtime 10.2.0 keeps the Back entry's saved scroll while it loads.
    await page.evaluate(() => scrollTo(0, 300));
    await page.waitForFunction(() => scrollY === 300);
    assert.equal(await page.evaluate(() => history.state.scrollY), y);
    back.release();
    await page.waitForSelector("#gallery.interactive");
    await kept();
    await page.close();
  }
}

// The drawings for an example arrive last, or never. The text must not move.
async function checkExamples(browser, base) {
  for (const [viewport, route, control] of [
    [phone, "guide/", "[data-choice]"],
    [desktop, "ja/guide/using-icons/", "[data-syntax]"],
  ]) {
    const page = await open(browser, viewport);
    // The animation after Back also moves the text.
    await page.emulateMedia({ reducedMotion: "reduce" });
    const choice = page.locator(control).first();
    const example = page.locator("[data-example] pre").first();
    let expected, text;
    async function kept(step) {
      const tops = await page
        .locator(".reader h2")
        .evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
      expected ??= tops;
      const moved = Math.max(...tops.map((y, i) => Math.abs(y - expected[i])));
      assert(moved < 10, `${route}: ${step} moved the text by ${moved}`);
      text ??= await example.textContent();
      assert.equal(await example.textContent(), text);
    }
    let drawings = await hold(page, "**/compare/*.json");
    const client = await firstPaint(page, base + route);
    await kept("start");
    client.release();
    await drawings.seen;
    assert.equal(await choice.isVisible(), false);
    await kept("client.js");
    drawings.release();
    await choice.waitFor();
    await kept("loading");

    await page
      .locator(".reader h2")
      .last()
      .evaluate((el) => el.scrollIntoView());
    await page.waitForFunction(() => history.state.scrollY === scrollY);
    expected = undefined;
    await kept("scrolling");
    await page.reload();
    await choice.waitFor();
    await kept("reloading");
    await page.locator("header .brand").click();
    await page.waitForSelector("#shuffle");
    await page.goBack();
    await choice.waitFor();
    await kept("returning");

    drawings = await hold(page, "**/compare/*.json");
    await page.reload();
    await drawings.seen;
    const failure = page.waitForEvent("requestfailed");
    drawings.release(true);
    await failure;
    await kept("failing");
    assert.equal(await choice.isVisible(), false);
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
  await checkUnasked(browser, base);
  await checkReturn(browser, base);
  await checkExamples(browser, base);
  await checkWithoutClient(browser, base);
  console.log("Layout, shared links and scroll position stay still on load");
}
