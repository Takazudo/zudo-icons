import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

export async function checkRouter(browser, base) {
  for (const mode of ["motion", "reduce", "fallback"]) {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: mode === "reduce" ? "reduce" : "no-preference",
    });
    p.setDefaultTimeout(10000);
    const errors = [],
      requests = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    p.on("request", (r) => requests.push(r.url()));
    if (mode === "fallback")
      await p.addInitScript(
        () => delete Document.prototype.startViewTransition,
      );
    await p.goto(base);
    await p.evaluate(() => {
      window.shell = document.querySelector("header");
      window.framesSeen = [];
      document.addEventListener("zfb:before-swap", (e) => {
        e.viewTransition.ready
          .then(() =>
            framesSeen.push(
              document
                .getAnimations()
                .map((a) => a.effect.pseudoElement)
                .filter(Boolean),
            ),
          )
          .catch(() => {});
      });
    });
    async function destination(path) {
      const canonical = "https://zudo-icons.zudolab.dev/" + path;
      await p.waitForFunction(
        (c) => document.querySelector("link[rel=canonical]").href === c,
        canonical,
      );
      const html = readFileSync("evidence/site/" + path + "index.html", "utf8");
      assert.deepEqual(
        await p.evaluate((source) => {
          const expected = new DOMParser().parseFromString(source, "text/html");
          const describe = (d) => [
            d.documentElement.lang,
            d.title,
            ...Array.from(
              d.querySelectorAll(
                "meta[property],meta[name^=twitter],meta[name=description]",
              ),
              (m) => m.outerHTML,
            ),
            d.querySelector(".nav [aria-current]")?.textContent,
            d.querySelector("#locale").textContent,
          ];
          return [
            window.shell === document.querySelector("header"),
            document.querySelector("header").getBoundingClientRect().y,
            JSON.stringify(describe(document)) ===
              JSON.stringify(describe(expected)),
            document.querySelectorAll("#quick").length,
            document.documentElement.scrollWidth === innerWidth,
          ];
        }, html),
        [true, 0, true, 1, true],
      );
      assert.equal(p.url().split(/[?#]/)[0], base + path);
    }
    const guide = p.locator(".nav a").nth(1);
    await guide.press("Enter");
    await destination("guide/");
    await p.waitForFunction(() => framesSeen.length);
    const layers = await p.evaluate(() => framesSeen[0]);
    if (mode === "motion") {
      assert(layers.length > 0);
      assert(
        layers.every((name) => name.endsWith("(content)")),
        JSON.stringify(layers),
      );
    } else assert.deepEqual(layers, []);
    assert.equal(await p.evaluate(() => document.activeElement.id), "main");
    await p
      .locator('main a[href$="/using-icons/"]:visible')
      .first()
      .press("Enter");
    await destination("guide/using-icons/");
    await p.locator('a[href="#size"]').press("Enter");
    await p.waitForURL("**/#size");
    await p.waitForFunction(() => scrollY > 0);
    await p.evaluate(() => scrollTo({ top: 333, behavior: "instant" }));
    await p.waitForFunction(() => scrollY === 333);
    const offset = await p.evaluate(() => scrollY);
    await p.locator(".nav a").first().press("Enter");
    await destination("browse/fine-line/");
    await p.goBack();
    await destination("guide/using-icons/");
    assert.equal(new URL(p.url()).hash, "#size");
    await p.waitForFunction((y) => Math.abs(scrollY - y) < 2, offset);
    await p.goForward();
    await destination("browse/fine-line/");
    await p.locator("#search").fill("はじめに");
    await p.locator("#row-rocket").press("Enter");
    await p.selectOption("#family-filter", "solid");
    await destination("browse/solid/");
    await p.locator("#locale").press("Enter");
    await p.locator("[data-locale=ja]").press("Enter");
    await destination("ja/browse/solid/");
    assert.equal(await p.inputValue("#search"), "はじめに");
    assert.equal(new URL(p.url()).hash, "#icon-rocket");
    assert(!requests.some((url) => new URL(url).searchParams.has("q")));
    await p.locator("#theme").press("Enter");
    assert.equal(
      await p.locator("#theme").getAttribute("aria-expanded"),
      "true",
    );
    await p.keyboard.press("Escape");
    assert.deepEqual(errors, []);
    await p.close();
  }
  const p = await browser.newPage();
  await p.goto(base + "browse/prism/");
  // Release the first request only once the family request has started.
  let release;
  const held = new Promise((resolve) => (release = resolve));
  await p.route(
    base + "guide/",
    async (r) => {
      await held;
      await r.continue().catch(() => {});
    },
    { times: 1 },
  );
  await Promise.all([
    p.waitForRequest(base + "guide/"),
    p.locator(".nav a").nth(1).click(),
  ]);
  await p.route(
    base + "browse/solid/",
    async (r) => {
      release();
      await r.continue();
    },
    { times: 1 },
  );
  await p.selectOption("#family-filter", "solid");
  await p.waitForSelector("main[data-family=solid]");
  await p.goBack();
  await p.waitForSelector("main[data-family=prism]");
  assert.equal(
    new URL(p.url()).pathname,
    new URL(base + "browse/prism/").pathname,
  );
  const deep = base + "browse/prism/?icon=rocket#icon-rocket";
  await p.goto(deep);
  await p.locator(".nav a").nth(1).click();
  await p.waitForSelector(".reader");
  let stale = 0;
  await p.route(
    base + "browse/prism/",
    (r) => {
      stale++;
      return r.fulfill({ contentType: "text/html", body: "stale" });
    },
    { times: 2 },
  );
  const reload = p.waitForRequest(
    (r) => r.isNavigationRequest() && r.url() === deep.split("#")[0],
    { timeout: 10000 },
  );
  await p.goBack();
  await reload;
  await p.waitForSelector("#icon-rocket:visible");
  assert.equal(p.url(), deep);
  assert.equal(stale, 1);
  await p.close();
  const plain = await browser.newPage({ javaScriptEnabled: false });
  await plain.goto(base);
  await plain.locator(".nav a").nth(1).click();
  assert.equal(plain.url(), base + "guide/");
  await plain.close();
  console.log("Verified ZFB transitions, metadata, history and fallback", base);
}
