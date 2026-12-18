import assert from "node:assert/strict";

// Resolve held requests explicitly. Never race the spinner against a sleep.
async function hold(page, url) {
  let release, started;
  const pending = new Promise((resolve) => (release = resolve));
  const seen = new Promise((resolve) => (started = resolve));
  await page.route(
    url,
    async (route) => {
      started();
      const fail = await pending;
      if (fail)
        await route.fulfill({ contentType: "text/html", body: "stale" });
      else await route.continue().catch(() => {});
    },
    { times: 1 },
  );
  return { release, seen };
}

export async function checkLoading(browser, base) {
  for (const [prefix, motion] of [
    ["", "no-preference"],
    ["ja/", "reduce"],
  ]) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: motion,
    });
    p.setDefaultTimeout(10000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const site = base + prefix,
      gallery = site + "browse/";
    const detail = p.locator("#gallery-detail");
    const style = (name) =>
      detail.locator(".families [data-style=" + name + "]");
    const loader = detail.locator(".preview-loader");
    const global = p.locator(".route-loader[data-visible]");
    const label = prefix ? "読み込み中" : "Loading";
    if (base.endsWith("/demo/"))
      await p.addInitScript(
        () => delete Document.prototype.startViewTransition,
      );
    await p.goto(
      gallery + "prism/?icon=rocket" + (prefix ? "" : "#icon-rocket"),
    );
    await style("solid").waitFor();
    await p.evaluate(() => {
      const dialog = document.querySelector("#gallery-detail");
      const original = HTMLDialogElement.prototype.showModal;
      window.probe = {
        dialog,
        actions: dialog.querySelector(".exports"),
        changes: 0,
        shows: 0,
        animations: [],
        overlay: document.querySelector(".route-loader"),
        captures: [],
      };
      new MutationObserver(() => probe.changes++).observe(dialog, {
        attributes: true,
        attributeFilter: ["open"],
      });
      HTMLDialogElement.prototype.showModal = function () {
        probe.shows++;
        return original.call(this);
      };
      document.addEventListener("zfb:after-swap", () => {
        probe.animations.push(
          document
            .getAnimations()
            .map((a) => [
              a.animationName,
              a.effect.target.matches(".sample svg"),
            ]),
        );
      });
      document.addEventListener("zfb:after-preparation", () =>
        probe.captures.push(
          !!document.querySelector(".route-loader[data-visible]"),
        ),
      );
    });
    const box = await detail.boundingBox();
    const before = await detail.locator(".sample").innerHTML();
    await p.evaluate(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: () => new Promise((_, reject) => (window.deny = reject)),
        },
        configurable: true,
      });
    });
    await detail.locator('[data-act="copy:Import"]').first().click();
    const first = await hold(p, gallery + "solid/");
    await style("solid").press("Enter");
    await first.seen;
    await loader.waitFor();
    assert.equal(await loader.getAttribute("aria-label"), label);
    assert.equal(await detail.locator(".sample svg").isVisible(), false);
    assert.equal(await global.count(), 0);
    assert.deepEqual(await detail.boundingBox(), box);
    assert.equal(
      await loader.evaluate(
        (el) => getComputedStyle(el, "::before").animationName,
      ),
      prefix ? "none" : "loading-spin",
    );
    first.release();
    await p.waitForSelector("main[data-family=solid]");
    assert.equal(await loader.count(), 0);
    await p.evaluate(() => window.deny(new Error("Denied")));
    assert.equal(await detail.locator(".manual-copy").isVisible(), false);
    assert.notEqual(await detail.locator(".sample").innerHTML(), before);
    assert.equal(await style("solid").getAttribute("aria-current"), "page");
    assert.equal(
      await p.evaluate(() => document.activeElement.dataset.style),
      "solid",
    );
    assert.match(
      await p.locator("#locale").getAttribute("href"),
      /browse\/solid\//,
    );
    assert.equal(
      await p.locator("meta[property='og:url']").getAttribute("content"),
      "https://zudo-icons.zudolab.dev/" + prefix + "browse/solid/",
    );
    assert.deepEqual(
      await p.evaluate(() => probe.animations[0]),
      prefix ? [] : [["preview-arrive", true]],
    );
    await p.goBack();
    await p.waitForSelector("main[data-family=prism]");
    await p.goForward();
    await p.waitForSelector("main[data-family=solid]");
    assert.deepEqual(
      await p.evaluate(() => [
        probe.dialog === document.querySelector("#gallery-detail"),
        probe.dialog.matches(":modal"),
        probe.actions === probe.dialog.querySelector(".exports"),
        probe.changes,
        probe.shows,
      ]),
      [true, true, true, 0, 0],
    );
    const bad = await hold(p, gallery + "pixel/");
    await style("pixel").press("Enter");
    await loader.waitFor();
    bad.release(true);
    await detail.locator("#error button").waitFor();
    assert.equal(await loader.count(), 0);
    assert(await detail.locator(".sample svg").isVisible());
    assert.equal(await style("solid").getAttribute("aria-current"), "page");
    const slow = await hold(p, gallery + "pixel/");
    await detail.locator("#error button").press("Enter");
    await slow.seen;
    await style("copper").press("Enter");
    await p.waitForSelector("main[data-family=copper]");
    slow.release();
    await detail.locator(".exports summary").click();
    await detail.locator(".exports .seg button").last().click();
    assert.match(
      await detail.locator(".exports pre").innerText(),
      /styles\/copper\/icons\/rocket/,
    );
    await detail.locator(".exports summary").click();
    const closing = await hold(p, gallery + "folded/");
    await style("folded").press("Enter");
    await closing.seen;
    await p.keyboard.press("Escape");
    await detail.waitFor({ state: "hidden" });
    await loader.waitFor({ state: "detached" });
    closing.release();
    await p.waitForSelector("#row-rocket:focus");
    // Force a paint after verification, before ZFB can start capture.
    await p.evaluate(() => {
      document.addEventListener(
        "zfb:before-preparation",
        (event) => {
          const load = event.loader;
          event.loader = async () => {
            await load();
            await new Promise((resolve) => (probe.resume = resolve));
          };
        },
        { once: true },
      );
      document.addEventListener(
        "zfb:before-swap",
        (event) => {
          if (!document.startViewTransition) return;
          probe.layers = event.viewTransition.ready.then(() =>
            ["old(zfb-loading)", "new(zfb-loading)", "old(nav)"].map(
              (side) =>
                getComputedStyle(
                  document.documentElement,
                  "::view-transition-" + side,
                ).display,
            ),
          );
        },
        { once: true },
      );
    });
    const guide = await hold(p, site + "guide/");
    await p.locator(".nav a").nth(1).press("Enter");
    await global.waitFor();
    assert.equal(await global.getAttribute("aria-label"), label);
    assert.equal(
      await global.evaluate(
        (el) => getComputedStyle(el, "::before").animationName,
      ),
      prefix ? "none" : "loading-spin",
    );
    assert.deepEqual(await global.boundingBox(), {
      x: 0,
      y: 0,
      width: 390,
      height: 844,
    });
    assert.equal(await detail.isVisible(), false);
    assert.equal(await loader.count(), 0);
    await p.waitForFunction(
      () => getComputedStyle(probe.overlay).opacity === "1",
    );
    const patch = () =>
      p.screenshot({ clip: { x: 4, y: 4, width: 8, height: 8 } });
    const pending = await patch();
    guide.release();
    await p.waitForFunction(() => !!probe.resume);
    assert.deepEqual(await patch(), pending);
    assert(
      await global.evaluate(
        (el) =>
          el === probe.overlay &&
          getComputedStyle(el).viewTransitionName === "zfb-loading",
      ),
    );
    await p.evaluate(() => probe.resume());
    await p.waitForSelector(".reader");
    assert.equal(await global.count(), 0);
    assert(
      await p.evaluate(
        () =>
          probe.captures.at(-1) === true &&
          probe.captures.slice(0, -1).every((value) => !value),
      ),
    );
    assert(
      await p.evaluate(
        () =>
          probe.overlay.isConnected &&
          getComputedStyle(probe.overlay).opacity === "0" &&
          !document.querySelector("[data-nav-pending]"),
      ),
    );
    if (!base.endsWith("/demo/") && !prefix)
      assert.deepEqual(await p.evaluate(() => probe.layers), [
        "none",
        "none",
        "block",
      ]);
    assert.equal(await p.evaluate(() => probe.shows), 0);
    // A fragment supersedes an outstanding page load without another overlay.
    const failed = await hold(p, site);
    const delayed = await hold(p, site + "concept/");
    await p.locator(".nav a").last().click();
    await global.waitFor();
    await p.locator("a.skip").press("Enter");
    await p.waitForURL("**/#main");
    await global.waitFor({ state: "detached" });
    delayed.release();
    assert.equal(
      await p.evaluate(
        () => document.querySelector("header").getBoundingClientRect().y,
      ),
      0,
    );
    await p.locator(".brand").press("Enter");
    await global.waitFor();
    const native = p.waitForRequest(
      (r) => r.isNavigationRequest() && r.url() === site,
    );
    failed.release(true);
    await native;
    await p.waitForURL(site);
    assert.equal(await global.count(), 0);
    assert.deepEqual(errors, []);
    await p.close();
  }
  if (!base.endsWith("/demo/")) {
    // Hold the native update after ZFB has committed the new history entry.
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await p.addInitScript(() => {
      const start = Document.prototype.startViewTransition;
      Document.prototype.startViewTransition = function (update) {
        return start.call(this, async () => {
          await new Promise((resolve) => (window.resumeSwap = resolve));
          return update();
        });
      };
    });
    await p.goto(base + "browse/prism/?q=rocket&icon=rocket#icon-rocket");
    await p
      .locator("#gallery-detail .families [data-style=solid]")
      .press("Enter");
    await p.waitForFunction(() => !!window.resumeSwap);
    await p.keyboard.press("Escape");
    await p.waitForSelector("#row-rocket:focus");
    await p.evaluate(() => window.resumeSwap());
    await p.waitForSelector("main[data-family=solid] #row-rocket:focus");
    assert.equal(
      await p
        .locator("dialog[open],.preview-loader,.route-loader[data-visible]")
        .count(),
      0,
    );
    assert.equal(new URL(p.url()).hash, "");
    await p.close();
  }
  console.log(
    "Continuous modal, verified preview and route feedback passed",
    base,
  );
}
