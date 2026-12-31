import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { hold } from "./loading-test.js";

const frame = (p) =>
  p.evaluate(
    () =>
      new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      ),
  );

// Count live listeners per node so retained controls cannot silently gain
// duplicate handlers across local commits.
function countListeners() {
  const counts = new WeakMap();
  const bump = (target, delta) =>
    counts.set(target, (counts.get(target) || 0) + delta);
  const add = EventTarget.prototype.addEventListener;
  EventTarget.prototype.addEventListener = function (type, fn, options) {
    const signal = typeof options === "object" ? options?.signal : undefined;
    const once = typeof options === "object" && options?.once;
    if (fn && !once && !signal?.aborted) {
      bump(this, 1);
      signal?.addEventListener("abort", () => bump(this, -1));
    }
    return add.call(this, type, fn, options);
  };
  window.listenerCount = (node) => counts.get(node) || 0;
}

// Sample every frame of a local switch. Final-state checks alone cannot see
// a one-frame scrim, an entrance animation or a replaced subtree.
function installProbe() {
  if (window.probe) {
    probe.stop = true;
    probe.observer.disconnect();
  }
  if (!window.counters) {
    // Wrap shared entry points once; each probe reads the global tallies.
    window.counters = { syncs: 0, transitions: [], started: [] };
    const sync = window.r04.syncHistoryEntry;
    window.r04.syncHistoryEntry = (...args) => {
      counters.syncs++;
      return sync(...args);
    };
    const start = document.startViewTransition;
    if (start)
      document.startViewTransition = function (...args) {
        const transition = start.apply(this, args);
        const entry = { skipped: null };
        counters.transitions.push(entry);
        transition.ready.then(
          () => (entry.skipped = false),
          () => (entry.skipped = true),
        );
        return transition;
      };
    document.addEventListener(
      "animationstart",
      (e) =>
        counters.started.push([
          e.animationName,
          !!e.target.closest?.("#details article .stamp, .selectBox"),
        ]),
      true,
    );
  }
  const q = (s) => document.querySelector(s);
  const article = q("#details article:not([hidden])");
  const nodes = {
    header: q("header"),
    main: q("main"),
    gallery: q("#gallery"),
    headline: q("#gallery .headline"),
    tools: q("#tools"),
    search: q("#search"),
    styles: q("#family-filter"),
    category: q("#category"),
    mono: q("#mono"),
    results: q(".results"),
    row: q(".results .item.chosen"),
    item: q(".results .item.chosen").parentElement,
    details: q("#details"),
    article,
    stamp: article.querySelector(".stamp"),
    exports: article.querySelector(".exports"),
    locale: q("#locale"),
    footer: q("footer"),
  };
  const box = (el) => {
    const r = el.getBoundingClientRect();
    return [r.x, r.y, r.width, r.height].map(Math.round).join(",");
  };
  window.probe = {
    nodes,
    frames: [],
    removed: [],
    started: counters.started.length,
    transitions: counters.transitions.length,
    stop: false,
  };
  probe.observer = new MutationObserver((records) => {
    for (const record of records)
      for (const node of record.removedNodes)
        for (const [name, kept] of Object.entries(nodes))
          if (node === kept || node.contains?.(kept)) probe.removed.push(name);
  });
  probe.observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  const overlay = q(".route-loader");
  const current = probe;
  const tick = () => {
    if (current.stop) return;
    const loaders = document.querySelectorAll(".preview-loader");
    current.frames.push({
      overlay:
        overlay.hasAttribute("data-visible") ||
        getComputedStyle(overlay).opacity !== "0",
      arrive: !!q(".route-arrive"),
      animations: document
        .getAnimations()
        .map((a) => a.animationName || "transition"),
      loaders: loaders.length,
      contained: [...loaders].every((el) =>
        el.parentElement.matches("#details article .stamp, .selectBox"),
      ),
      scroll: scrollY,
      rail: nodes.details.scrollTop,
      row: box(nodes.row),
      details: box(nodes.details),
      tools: box(nodes.tools),
      focus: document.activeElement,
    });
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

// Assert the whole sampled interaction, including transient frames.
function report(steady) {
  probe.stop = true;
  probe.observer.disconnect();
  const { frames, nodes } = probe;
  const first = frames[0];
  const live = {
    header: "header",
    main: "main",
    gallery: "#gallery",
    headline: "#gallery .headline",
    tools: "#tools",
    search: "#search",
    styles: "#family-filter",
    category: "#category",
    mono: "#mono",
    results: ".results",
    details: "#details",
    locale: "#locale",
    footer: "footer",
  };
  const allowed = ["loading-spin", "loader-reveal", "preview-arrive"];
  return {
    frames: frames.length > 2,
    overlay: frames.some((f) => f.overlay),
    arrive: frames.some((f) => f.arrive),
    animations: [...new Set(frames.flatMap((f) => f.animations))].filter(
      (name) => !allowed.includes(name) && name !== "transition",
    ),
    started: counters.started
      .slice(probe.started)
      .filter(([name, inside]) => !inside || !allowed.includes(name)),
    loaders: frames.some((f) => f.loaders > 1 || !f.contained),
    pending: frames.some((f) => f.loaders === 1),
    scroll: frames.every((f) => f.scroll === first.scroll),
    rail: frames.every((f) => f.rail === first.rail),
    layout: frames.every(
      (f) =>
        f.row === first.row &&
        f.details === first.details &&
        f.tools === first.tools,
    ),
    // Focus never falls back to the document during a commit.
    focus: frames.every((f) =>
      steady
        ? f.focus === first.focus
        : f.focus !== document.body && f.focus.isConnected,
    ),
    identity: Object.entries(live)
      .filter(([name, s]) => nodes[name] !== document.querySelector(s))
      .map(([name]) => name),
    panel:
      nodes.article ===
        document.querySelector("#details article:not([hidden])") &&
      nodes.stamp.isConnected &&
      nodes.exports === nodes.article.querySelector(".exports") &&
      nodes.row === document.querySelector(".results .item.chosen") &&
      nodes.item === nodes.row.parentElement,
    removed: [...new Set(probe.removed)],
    transitions: counters.transitions
      .slice(probe.transitions)
      .every((t) => t.skipped !== false),
  };
}

// Give each locale its own browser in the engine tour. Both runs compare
// every grid SVG with the destination after each style change.
export const switchChecks = [
  function checkEnglishSwitch(browser, base) {
    return checkLocalSwitch(browser, base, [english]);
  },
  function checkJapaneseSwitch(browser, base) {
    return checkLocalSwitch(browser, base, [japanese]);
  },
];
const english = ["", "no-preference", "dark", false];
const japanese = ["ja/", "reduce", "light", true];

export async function checkLocalSwitch(
  browser,
  base,
  cases = [english, japanese],
) {
  for (const [prefix, motion, scheme, fallback] of cases) {
    const p = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      reducedMotion: motion,
      colorScheme: scheme,
    });
    p.setDefaultTimeout(10000);
    const errors = [],
      documents = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    p.on("request", (r) => documents.push(new URL(r.url()).pathname));
    await p.addInitScript(countListeners);
    if (fallback)
      await p.addInitScript(
        () => delete Document.prototype.startViewTransition,
      );
    await p.addInitScript(() => {
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: async (value) => (window.copied = value) },
        configurable: true,
      });
    });
    const site = base + prefix,
      gallery = site + "browse/";
    const label = prefix ? "読み込み中" : "Loading";
    const panel = p.locator("#details article:not([hidden])");
    const style = (name) =>
      panel.locator(".style-links [data-style=" + name + "]");
    const loader = p.locator(".preview-loader");
    // Keep the full grid and all asserted panels in the reference document.
    // Avoid sending several megabytes of unrelated detail markup over
    // Playwright on every comparison. The live page has all 740 panels.
    const expected = (family, ids) => {
      const panels = new Set();
      const source = readFileSync(
        "evidence/site/" + prefix + "browse/" + family + "/index.html",
        "utf8",
      ).replace(/<article\b.*?<\/article>/gs, (article) => {
        const [, id] = article.match(/<h2 id="icon-([^"]+)"/);
        panels.add(id);
        return ids.includes(id) ? article : "";
      });
      assert.equal(panels.size, 740);
      for (const id of ids) assert(panels.has(id), id);
      return source;
    };
    async function stationary(steady) {
      assert.deepEqual(await p.evaluate(report, steady), {
        frames: true,
        overlay: false,
        arrive: false,
        animations: [],
        started: [],
        loaders: false,
        pending: true,
        scroll: true,
        rail: true,
        layout: true,
        focus: true,
        identity: [],
        panel: true,
        removed: [],
        transitions: true,
      });
    }
    // Compare live family-dependent nodes with the verified destination.
    async function matches(family, ids) {
      const result = await p.evaluate(
        ({ source, family, ids }) => {
          const page = new DOMParser().parseFromString(source, "text/html");
          const article = (d, id) =>
            d.getElementById("icon-" + id).closest("article");
          const grid = (d) =>
            [...d.querySelectorAll(".results .item svg")].map(
              (svg) => svg.outerHTML,
            );
          const same = (live, next, selector) =>
            live.querySelector(selector).innerHTML ===
            next.querySelector(selector).innerHTML;
          const articles = ids.map((id) => {
            const live = article(document, id);
            const next = article(page, id);
            const links = [
              ...live.querySelectorAll(".style-links [data-style]"),
            ];
            return (
              live.dataset.leaf === next.dataset.leaf &&
              // The preview may carry its short arrival class.
              live
                .querySelector(".sample")
                .innerHTML.replace(' class="preview-arrive"', "") ===
                next.querySelector(".sample").innerHTML &&
              same(live, next, ".sizes") &&
              same(live, next, ".native") &&
              live.querySelector("hr + .spread b").textContent ===
                next.querySelector("hr + .spread b").textContent &&
              links.length === 10 &&
              links.every(
                (a) =>
                  (a.getAttribute("aria-current") === "page") ===
                  (a.dataset.style === family),
              )
            );
          });
          return [
            document.querySelector("main").dataset.family === family &&
              document.querySelector("#gallery").dataset.family === family,
            document.querySelector("#family-filter").value === family,
            ...articles,
            document
              .querySelector("#details article:not([hidden])")
              .querySelectorAll(".families .chosen").length <= 1,
            JSON.stringify(grid(document)) === JSON.stringify(grid(page)),
            document.title === page.title,
            document.querySelector("link[rel=canonical]").href ===
              page.querySelector("link[rel=canonical]").href,
            [...document.querySelectorAll("#locale,[data-locale]")].every((a) =>
              new URL(a.href).pathname.endsWith("/browse/" + family + "/"),
            ),
            document.querySelector("#plain h2").textContent ===
              page.querySelector("#plain h2").textContent,
            document.querySelectorAll("#error").length === 1,
            document.querySelectorAll("#gallery-detail").length === 1,
            document.querySelectorAll("#details article").length === 740,
          ];
        },
        { source: expected(family, ids), family, ids },
      );
      assert.deepEqual(result, Array(result.length).fill(true), family);
    }
    // Every export reflects the committed family and the selected subject.
    async function exportsMatch(family, id) {
      const leaf = await p.evaluate(
        ({ source, id }) => {
          const page = new DOMParser().parseFromString(source, "text/html");
          const article = page.getElementById("icon-" + id).closest("article");
          return [article.dataset.leaf, article.dataset.slot];
        },
        { source: expected(family, [id]), id },
      );
      for (const format of ["SVG", "JSX", "TSX", "Import"]) {
        await panel
          .locator('[data-act="copy:' + format + '"]')
          .first()
          .click();
        const [copied, wanted] = await p.evaluate(
          ({ leaf, family, id, format }) => [
            window.copied,
            window.r04.snippet(
              {
                drawings: { [family]: JSON.parse(leaf[0]) },
                prismSlot: Number(leaf[1]),
              },
              family,
              id,
              format,
            ),
          ],
          { leaf, family, id, format },
        );
        assert.equal(copied, wanted, format);
      }
      assert.match(
        await p.evaluate(() => window.copied),
        new RegExp("styles/" + family + "/icons/" + id + "\\b"),
      );
    }
    async function settled(family) {
      await p.waitForSelector("main[data-family=" + family + "]");
      await frame(p);
      assert.equal(await loader.count(), 0);
      assert.equal(await p.locator("[aria-busy]").count(), 0);
    }
    const quiet = async () => {
      await p.waitForTimeout(150);
      await frame(p);
    };

    // Start deep in the grid with a scrolled panel, as a reader would.
    await p.goto(gallery + "fine-line/?icon=arrow-down#icon-arrow-down");
    await style("solid").waitFor();
    await p.evaluate(() => {
      scrollTo(0, scrollY + 37);
      document.querySelector("#details").scrollTop = 41;
    });
    await frame(p);
    const counts = () =>
      p.evaluate(() =>
        [
          "#search",
          "#family-filter",
          "#category",
          "#row-arrow-down",
          "#row-rocket",
          "#locale",
          "#languages",
          "#gallery",
          "#gallery-detail",
          "#details",
        ].map((s) => listenerCount(document.querySelector(s))),
      );
    const listeners = await counts();
    const history0 = await p.evaluate(() => history.length);

    // B. A detail-originated change stays inside the preview.
    await style("solid").focus();
    await p.evaluate(installProbe);
    const held = await hold(p, gallery + "solid/");
    await style("solid").press("Enter");
    await held.seen;
    await loader.waitFor();
    assert.deepEqual(
      await loader.evaluate((el) => [
        el.getAttribute("role"),
        el.getAttribute("aria-label"),
        el.parentElement.matches("#details article:not([hidden]) .stamp"),
        el.closest(".inspectArt").getAttribute("aria-busy"),
        getComputedStyle(el, "::before").animationName,
      ]),
      [
        "status",
        label,
        true,
        "true",
        motion === "reduce" ? "none" : "loading-spin",
      ],
    );
    // The previous verified drawing stays painted, dimmed, under the spinner.
    await p.waitForFunction(
      () =>
        getComputedStyle(
          document.querySelector("#details article:not([hidden]) .sample svg"),
        ).opacity === "0.35",
    );
    assert(await panel.locator(".sample svg").isVisible());
    const [spinner, stamp, rail] = await Promise.all([
      loader.boundingBox(),
      panel.locator(".stamp").boundingBox(),
      p.locator("#details").boundingBox(),
    ]);
    assert.deepEqual(spinner, stamp);
    assert(
      stamp.x >= rail.x &&
        stamp.y >= rail.y &&
        stamp.x + stamp.width <= rail.x + rail.width,
    );
    assert.equal(await p.locator(".route-loader[data-visible]").count(), 0);
    assert(new URL(p.url()).pathname.endsWith("/fine-line/"));
    held.release();
    await settled("solid");
    await stationary(true);
    await matches("solid", ["arrow-down", "rocket", "brush"]);
    assert(
      await style("solid").evaluate((el) => el === document.activeElement),
    );
    const url = new URL(p.url());
    assert.equal(url.pathname, new URL(gallery + "solid/").pathname);
    assert.equal(url.searchParams.get("icon"), "arrow-down");
    assert.equal(url.hash, "#icon-arrow-down");
    assert.equal(await p.evaluate(() => history.length), history0 + 1);
    await p.waitForFunction(
      () =>
        document.querySelector("#route-status").textContent === document.title,
    );

    // Rapid A → B → C with responses out of order: only the newest commits.
    await p.evaluate(installProbe);
    const pixel = await hold(p, gallery + "pixel/");
    const reverse = await hold(p, gallery + "reverse/");
    await style("pixel").click();
    await pixel.seen;
    await style("reverse").click();
    await reverse.seen;
    assert.equal(await loader.count(), 1);
    reverse.release();
    await settled("reverse");
    pixel.release();
    await quiet();
    await stationary(false);
    await matches("reverse", ["arrow-down", "rocket"]);

    // Returning to the committed family cancels the pending one.
    const prism = await hold(p, gallery + "prism/");
    await style("prism").click();
    await prism.seen;
    await loader.waitFor();
    await style("reverse").click();
    await loader.waitFor({ state: "detached" });
    assert.equal(await p.locator("[aria-busy]").count(), 0);
    prism.release();
    await quiet();
    await matches("reverse", ["arrow-down"]);
    assert(new URL(p.url()).pathname.endsWith("/reverse/"));

    // A failed request keeps the last verified content with local retry.
    const broken = await hold(p, gallery + "pixel/");
    await style("pixel").press("Enter");
    await broken.seen;
    await loader.waitFor();
    broken.release(true);
    const retry = panel.locator("#error button");
    await retry.waitFor();
    assert.equal(await loader.count(), 0);
    assert.equal(await p.locator("[aria-busy]").count(), 0);
    assert.equal(
      await panel
        .locator(".sample svg")
        .evaluate((el) => getComputedStyle(el).opacity),
      "1",
    );
    assert(
      await style("pixel").evaluate((el) => el === document.activeElement),
    );
    await matches("reverse", ["arrow-down"]);
    assert(new URL(p.url()).pathname.endsWith("/reverse/"));
    assert.equal(
      await panel
        .locator("#error a[data-zfb-reload]")
        .evaluate((a) => new URL(a.href).pathname),
      new URL(gallery + "pixel/").pathname,
    );
    assert.equal(await retry.textContent(), prefix ? "再試行" : "Retry");
    await retry.press("Enter");
    await settled("pixel");
    assert.equal(await p.locator("#error:not(:empty)").count(), 0);
    await matches("pixel", ["arrow-down", "rocket"]);

    // C. The toolbar select uses the same preview feedback and keeps focus.
    await p.locator("#family-filter").focus();
    await p.evaluate(installProbe);
    const toolbar = await hold(p, gallery + "prism/");
    await p.locator("#family-filter").selectOption("prism");
    await toolbar.seen;
    await loader.waitFor();
    assert(
      await loader.evaluate((el) =>
        el.parentElement.matches("#details article:not([hidden]) .stamp"),
      ),
    );
    toolbar.release();
    await settled("prism");
    await stationary(true);
    await matches("prism", ["arrow-down", "rocket"]);
    assert(await p.locator("#family-filter:focus").count());
    assert.equal(await p.locator("#gallery-detail[open]").count(), 0);

    // Back and Forward between family entries stay local as well.
    await p.evaluate(installProbe);
    await p.goBack();
    await settled("pixel");
    await p.goForward();
    await settled("prism");
    assert.deepEqual(
      await p.evaluate(() => [
        probe.frames.some((f) => f.overlay || f.arrive),
        probe.nodes.main === document.querySelector("main"),
        probe.nodes.gallery === document.querySelector("#gallery"),
        probe.nodes.article ===
          document.querySelector("#details article:not([hidden])"),
        [...new Set(probe.removed)],
      ]),
      [false, true, true, true, []],
    );
    await matches("prism", ["arrow-down", "rocket"]);

    // Back to an entry that selects another icon, with a local error shown.
    await style("fine-line").click();
    await settled("fine-line");
    await p.locator("#search").fill("rocket");
    await panel.locator("#icon-rocket").waitFor();
    const refused = await hold(p, gallery + "pixel/");
    await style("pixel").click();
    await refused.seen;
    refused.release(true);
    await panel.locator("#error button").waitFor();
    const kept = await p.evaluateHandle(() => document.querySelector("main"));
    await p.goBack();
    await settled("prism");
    await panel.locator("#icon-arrow-down").waitFor();
    assert.deepEqual(
      await p.evaluate(
        (main) => [
          main === document.querySelector("main"),
          document.querySelectorAll("#details article:not([hidden])").length,
          document.querySelectorAll("#error").length,
          !!document.querySelector("#details #error"),
          document.querySelector("#search").value,
        ],
        kept,
      ),
      [true, 1, 1, false, ""],
    );
    await matches("prism", ["arrow-down", "rocket"]);

    // Exports follow the family, then the next selected subject.
    await exportsMatch("prism", "arrow-down");
    await p.locator("#row-rocket").click();
    await panel.locator("#icon-rocket").waitFor();
    await exportsMatch("prism", "rocket");

    // Retained controls must not gain handlers, and a click pushes once.
    assert.deepEqual(await counts(), listeners);
    const before = await p.evaluate(() => [history.length, counters.syncs]);
    await p.locator("#row-arrow-down").click();
    assert.deepEqual(await p.evaluate(() => [history.length, counters.syncs]), [
      before[0] + 1,
      before[1] + 1,
    ]);
    await p.locator("#search").pressSequentially("a");
    assert.equal(await p.evaluate(() => counters.syncs), before[1] + 2);
    await p.locator("#search").fill("");
    await p.locator("#row-rocket").click();
    await panel.locator("#icon-rocket").waitFor();

    // Selecting another icon during loading cancels the family change.
    const requested = documents.length;
    const selecting = await hold(p, gallery + "fine-line/");
    await style("fine-line").click();
    await selecting.seen;
    await loader.waitFor();
    await p.locator("#row-arrow-down").click();
    await loader.waitFor({ state: "detached" });
    assert.equal(await p.locator("[aria-busy]").count(), 0);
    selecting.release();
    await quiet();
    await matches("prism", ["arrow-down"]);
    assert.equal(
      documents.slice(requested).filter((path) => path.endsWith("/fine-line/"))
        .length,
      1,
    );

    // Filtering while pending also cancels it deterministically.
    const filtering = await hold(p, gallery + "solid/");
    await style("solid").click();
    await filtering.seen;
    await p.locator("#search").fill("down");
    await loader.waitFor({ state: "detached" });
    filtering.release();
    await quiet();
    await matches("prism", ["arrow-down"]);
    assert.equal(await p.inputValue("#family-filter"), "prism");

    // Text style links (no previews yet) are patched in place, keeping focus.
    await p.locator("#search").fill("hourglass");
    await panel.locator("#icon-hourglass").waitFor();
    const text = panel.locator(
      ".style-links:not(.families) [data-style=fine-line]",
    );
    await text.focus();
    const textLink = await text.elementHandle();
    await text.press("Enter");
    await settled("fine-line");
    assert(await textLink.evaluate((a) => a === document.activeElement));
    assert.equal(await textLink.getAttribute("aria-current"), "page");
    await matches("fine-line", ["hourglass", "arrow-down"]);

    // Scrolling while a toolbar change is pending is kept at commit.
    await p.locator("#search").fill("");
    await p.locator("#row-arrow-down").click();
    await p.locator("#family-filter").focus();
    const scrolling = await hold(p, gallery + "prism/");
    await p.locator("#family-filter").selectOption("prism");
    await scrolling.seen;
    await p.evaluate(() => scrollTo(0, scrollY + 600));
    const moved = await p.evaluate(() => scrollY);
    scrolling.release();
    await settled("prism");
    assert.equal(await p.evaluate(() => scrollY), moved);

    // An empty result has no preview; feedback stays with the Style control.
    await p.locator("#search").fill("zz-no-match");
    await p.locator(".empty").waitFor();
    await p.locator("#family-filter").focus();
    const empty = await hold(p, gallery + "solid/");
    await p.locator("#family-filter").selectOption("solid");
    await empty.seen;
    await loader.waitFor();
    assert.deepEqual(
      await loader.evaluate((el) => [
        el.parentElement.matches(".selectBox"),
        el.parentElement.contains(document.querySelector("#family-filter")),
        document.querySelector(".catalog").getAttribute("aria-busy"),
        !!document.querySelector(".route-loader[data-visible]"),
      ]),
      [true, true, "true", false],
    );
    const shell = await p.evaluateHandle(() => [
      document.querySelector("main"),
      document.querySelector("#tools"),
    ]);
    empty.release();
    await settled("solid");
    assert(
      await shell.evaluate(
        ([main, tools]) =>
          main === document.querySelector("main") &&
          tools === document.querySelector("#tools"),
      ),
    );
    assert.equal(await p.inputValue("#search"), "zz-no-match");
    assert(await p.locator(".empty").isVisible());
    assert(await p.locator("#family-filter:focus").count());
    assert.equal(new URL(p.url()).searchParams.get("q"), "zz-no-match");
    await p.locator("#search").fill("");
    await p.locator("#row-rocket").click();
    await panel.locator("#icon-rocket").waitFor();

    // Resizing across the breakpoint while pending cancels the change.
    const resizing = await hold(p, gallery + "fine-line/");
    await style("fine-line").click();
    await resizing.seen;
    await p.setViewportSize({ width: 920, height: 900 });
    await loader.waitFor({ state: "detached" });
    resizing.release();
    await quiet();
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.locator("#details #icon-rocket:visible").waitFor();
    await matches("solid", ["rocket"]);

    // A. Genuine navigation keeps the page loader and the entrance.
    await p.evaluate(() => {
      window.arrivals = [];
      document.addEventListener("zfb:after-swap", () =>
        arrivals.push(
          document
            .getAnimations()
            .some((a) => a.animationName === "route-arrive"),
        ),
      );
    });
    const guide = await hold(p, site + "guide/");
    await p.locator(".nav a").nth(1).click();
    await guide.seen;
    await p.locator(".route-loader[data-visible]").waitFor();
    assert.equal(await loader.count(), 0);
    guide.release();
    await p.waitForSelector(".reader");
    await p.locator(".nav a").nth(2).click();
    await p.waitForURL(site + "concept/");
    await p.waitForFunction(() => arrivals.length === 2);
    assert.deepEqual(
      await p.evaluate(() => arrivals),
      fallback || motion === "reduce" ? [false, false] : [true, true],
    );
    await p.goBack();
    await p.waitForSelector(".reader");
    await p.goBack();
    await settled("solid");
    assert.equal(await p.locator(".route-loader[data-visible]").count(), 0);

    // Navigating away while a local change is pending lets the page win.
    await panel.locator(".families").waitFor();
    const away = await hold(p, gallery + "pixel/");
    await style("pixel").click();
    await away.seen;
    await p.locator(".nav a").nth(2).click();
    await p.waitForURL(site + "concept/");
    assert.equal(await loader.count(), 0);
    away.release();
    await quiet();
    assert(p.url().startsWith(site + "concept/"));
    // Only the two requests refused above, which only Chromium reports.
    const reported = browser.browserType().name() === "chromium" ? 2 : 0;
    assert.deepEqual(
      errors,
      Array(reported).fill("Failed to load resource: net::ERR_FAILED"),
    );
    await p.close();
  }
  console.log("Local desktop Gallery family switching passed", base);
}
