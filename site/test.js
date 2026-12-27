import { inventory } from "./admission.js";
import { checkPaint } from "./paint-test.js";
import { checkLoading } from "./loading-test.js";
import { checkLocalSwitch } from "./local-switch-test.js";
import { checkRouter } from "./router-test.js";
import "./social-test.js";
import "./exports-test.js";
import { checkShowcase } from "./showcase-test.js";
import { checkAuthoring } from "./authoring-test.js";
import "./recipe-test.js";
import { checkHighlight } from "./highlight-test.js";
import { checkShell, checkLogo } from "./shell-test.js";
import { checkCatalog } from "./catalog-test.js";
import { checkOrder } from "./order-test.js";
import { checkThemes } from "./theme-test.js";
import { checkStability } from "./stability-test.js";
import "./search-test.js";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { preview } from "./preview.js";
import { chromium } from "playwright";
import { API } from "typescript/sync";
import {
  isExportDeclaration,
  isIdentifier,
  isImportDeclaration,
  SyntaxKind,
} from "typescript/ast";
import { design, subjects } from "../dist/metadata.js";
import { resolve } from "../dist/build.js";
const root = "evidence/site";
assert.equal(Object.keys(inventory(root)).length, 694);
checkCatalog(root);
const tsApi = new API();
function guard(source) {
  const retained = tsApi.createSourceFile("client.js", source);
  try {
    function visit(n) {
      assert(
        !isImportDeclaration(n) &&
          n.kind !== SyntaxKind.ImportKeyword &&
          !isExportDeclaration(n) &&
          !(isIdentifier(n) && n.text === "require"),
        "client must be import-free",
      );
      n.forEachChild(visit);
    }
    visit(retained.sourceFile);
  } finally {
    retained.dispose();
  }
}
const publicFiles = readdirSync(root, {
  recursive: true,
  withFileTypes: true,
}).filter((file) => file.isFile());
assert.deepEqual(
  publicFiles
    .filter((f) => !f.name.endsWith(".html"))
    .map((f) => f.name)
    .sort(),
  [
    ...subjects.map(({ id }) => id + ".json"),
    "OFL.txt",
    "PROVENANCE.json",
    "jost-variable.woff2",
    "fb7c0fb912208d22ecf1.jpg",
    "brand.svg",
    "client.js",
    "colors.css",
    "rocket.svg",
    "style.css",
    "theme.js",
  ].sort(),
);
const pages = publicFiles.filter((f) => f.name.endsWith(".html"));
assert.equal(pages.length, 44);
for (const file of pages) {
  const html = readFileSync(file.parentPath + "/" + file.name, "utf8");
  assert.doesNotMatch(
    html,
    /data-zfb-|data-props=|modulepreload|rel="prefetch"/,
  );
  const route = file.parentPath.slice(root.length + 1);
  // Home and Concept open with a statement. Every other title repeats the
  // heading.
  if (file.name === "404.html" || !/^(ja\/?)?(concept)?$/.test(route)) {
    const [, title] = html.match(/<title>(.*?) · /);
    const [, heading] = html.match(/<h1[^>]*>([^<]+)/);
    assert.equal(heading.trim(), title, route);
  }
  if (file.name === "index.html") {
    const canonical =
      "https://zudo-icons.zudolab.dev/" + (route ? route + "/" : "");
    assert(
      html.includes('<link rel="canonical" href="' + canonical + '"'),
      canonical,
    );
  }
  const scripts = Array.from(html.matchAll(/<script\b[^>]*>/g), (m) => m[0]);
  assert.equal(scripts.length, file.name === "404.html" ? 1 : 2);
  assert.match(scripts[0], /^<script src="(?:\.\.?\/)+theme\.js">$/);
  if (scripts[1])
    assert.match(scripts[1], /^<script defer src="(?:\.\.?\/)+client\.js">$/);
}
guard(readFileSync(root + "/client.js", "utf8"));
guard(readFileSync(root + "/theme.js", "utf8"));
for (const bad of [
  'import {resolve as r} from "@takazudo/zudo-icons/build"',
  "import(path)",
  'import "./proxy.js"',
])
  assert.throws(() => guard(bad), /import-free/);
assert.deepEqual(await resolve({ enabled: false }), []);
assert.equal(
  (
    await resolve({
      enabled: true,
      family: "rounded",
      ids: ["rocket", "rocket", "components", "book-open"],
    })
  ).length,
  3,
);
const hits = [];
const server = preview(hits);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port + "/",
  url = base + "demo/";
const browser = await chromium.launch();
const failures = [];
try {
  function results(page, locale) {
    return page.getByRole("list", {
      name: locale ? "アイコンの検索結果" : "Icon search results",
      exact: true,
    });
  }
  async function checkCurrent(scope, name, state = "page") {
    const link = scope.getByRole("link", { name, exact: true });
    assert.equal(await link.getAttribute("aria-current"), state);
    const mark = link.locator(".current-mark");
    assert(await mark.isVisible());
    assert.equal(await mark.innerText(), "✓");
    assert.equal(await mark.getAttribute("aria-hidden"), "true");
  }
  const plain = await browser.newPage({ javaScriptEnabled: false });
  for (const [mount, locale] of [
    [base, ""],
    [url, "ja/"],
  ]) {
    await plain.goto(mount + locale + "browse/rounded/");
    assert.equal(
      await results(plain, locale).getByRole("listitem").count(),
      640,
    );
    assert(await plain.locator("#search-privacy").isHidden());
    await checkCurrent(plain.locator("#plain"), "Rounded");
    const brand = plain.locator("header .brand");
    assert.equal((await brand.innerText()).trim(), "zudo-icons");
    assert.equal(
      await brand.locator("svg").getAttribute("aria-hidden"),
      "true",
    );
    assert(
      await brand.locator("use").evaluate((el) => el.getBBox().width > 98),
    );
    const href = await plain
      .locator('link[rel="icon"]')
      .evaluate((el) => el.href);
    assert.equal(href, mount + "brand.svg");
    const asset = await plain.request.get(href);
    assert.equal(asset.status(), 200);
    assert.equal(asset.headers()["content-type"], "image/svg+xml");
    const svg = await asset.text();
    assert.match(svg, /viewBox="0 0 100 100"/);
    const geometry = svg.match(/<g id="mark">(.+)<\/g>/)[1];
    assert.equal(
      createHash("sha256").update(geometry).digest("hex"),
      "a25f81cec87a9d281197b6360aa88dfd235b76b879e68ac2b937d0f63b1fd226",
    );
  }
  async function checkGuideAndRecovery() {
    for (const locale of ["", "ja/"]) {
      const guide = url + locale + "guide/";
      await plain.goto(guide);
      await checkCurrent(plain.locator("nav.choices"), "Rounded");
      assert.deepEqual(
        (await plain.locator("pre.hi-root").first().textContent())
          .trim()
          .split("\n"),
        [
          "npm ci --ignore-scripts",
          "npm run build",
          "npm pack ./dist --ignore-scripts",
        ],
      );
      assert.match(
        await plain.locator("pre.hi-root").nth(1).textContent(),
        /^npm install /,
      );
      let baseline;
      for (const [index, variant] of [
        [0, "rounded"],
        [1, "folded"],
        [2, "off"],
        [0, "rounded"],
      ]) {
        await plain.locator("nav.choices a").nth(index).click();
        assert.equal(
          await plain.locator(".tree svg").count(),
          variant === "off" ? 0 : 4,
        );
        assert.deepEqual(
          await plain
            .locator(".tree details")
            .evaluateAll((ds) => ds.map((d) => d.dataset.id)),
          ["rocket", "book-open", "components", "rocket"],
        );
        const rail = await plain.locator(".rail").first().boundingBox();
        baseline ??= rail.x;
        assert.equal(rail.x, baseline);
        await plain.locator(".tree summary").first().click();
        assert(!(await plain.locator(".rail").first().isVisible()));
        await plain.locator(".tree summary").first().click();
        assert(await plain.locator(".rail").first().isVisible());
        await plain.screenshot({
          path:
            "evidence/" + (locale ? "ja" : "en") + "-tree-" + variant + ".png",
          fullPage: true,
        });
      }
      // The LICENSE file breaks its lines in the middle of sentences.
      await plain.goto(url + locale + "license/");
      for (const text of await plain.locator(".terms p").allInnerTexts())
        assert.doesNotMatch(text, /\n/);
      for (const mount of [base, url])
        for (const suffix of ["unknown", "unknown/"]) {
          const css = plain.waitForResponse(
            (r) => r.url() === mount + "style.css",
            { timeout: 4000 },
          );
          const response = await plain.goto(
            mount + locale + "browse/" + suffix,
          );
          assert.equal(response.status(), 404);
          const sheet = await css;
          assert.equal(sheet.url(), mount + "style.css");
          assert.equal(sheet.status(), 200);
          const height = (await plain.locator("main a").boundingBox()).height;
          assert(height >= 44);
          console.log(
            new URL(plain.url()).pathname,
            "stylesheet",
            sheet.status(),
            "link height",
            height,
          );
          await plain.screenshot({
            path:
              "evidence/404-" +
              (mount === base ? "root" : "demo") +
              "-" +
              (locale ? "ja" : "en") +
              ".png",
          });
          assert.equal(
            await plain.locator("html").getAttribute("lang"),
            locale ? "ja" : "en",
          );
          await Promise.all([
            plain.waitForURL(mount + locale + "browse/rounded/", {
              waitUntil: "load",
            }),
            plain.locator("main a").click(),
          ]);
          assert.equal(plain.url(), mount + locale + "browse/rounded/");
        }
    }
    console.log(
      "installation, sparse disclosure rail, opt-out and localized 404 passed",
    );
  }
  await checkGuideAndRecovery();
  await checkThemes(browser, url);
  await checkStability(browser, url);
  await checkShowcase(browser, url);
  await checkShell(browser, url);
  for (const mount of [base, url]) await checkLogo(browser, mount);
  for (const mount of [base, url]) await checkRouter(browser, mount);
  for (const mount of [base, url]) await checkLoading(browser, mount);
  for (const mount of [base, url]) await checkLocalSwitch(browser, mount);
  await checkPaint(browser, base);
  await checkHighlight(browser, url);
  for (const mount of [base, url]) await checkAuthoring(browser, mount);
  // Navigate every fragment. Keep the two histories in separate contexts
  // so the two mounts can run concurrently without sharing page state.
  async function checkIndex(mount, plain) {
    let total = 0;
    for (const lang of ["", "ja/"])
      for (const fam of Object.keys(design.families)) {
        const path = lang + "browse/" + fam + "/";
        await plain.goto(mount + path);
        const links = await plain
          .locator("li a")
          .evaluateAll((as) => as.map((a) => a.hash));
        assert.equal(links.length, 640);
        assert.deepEqual(
          links,
          subjects.map(({ id }) => "#icon-" + id),
        );
        const language = lang ? "ja" : "en";
        const cards = await plain
          .locator("li[data-terms]")
          .evaluateAll((items) =>
            items.map((item) => [
              item.querySelector("b").textContent,
              JSON.parse(item.dataset.terms),
            ]),
          );
        assert.deepEqual(
          cards,
          subjects.map(({ id, label, aliases, category }) => [
            label[language],
            [id, Object.values(label), Object.values(aliases).flat(), category],
          ]),
        );
        const keywords = await plain
          .locator("#details article .keywords")
          .allTextContents();
        assert.deepEqual(
          keywords,
          subjects.map(
            ({ aliases }) =>
              (lang ? "キーワード " : "Keywords ") +
              aliases[lang ? "ja" : "en"].join(" / "),
          ),
        );
        const destinations = await plain
          .locator("article")
          .evaluateAll((list) =>
            list.map((el) =>
              Array.from(el.querySelectorAll("a"), (a) => a.href),
            ),
          );
        for (const [i, hash] of links.entries()) {
          for (const k of Object.keys(design.families))
            assert(
              destinations[i].includes(
                mount + lang + "browse/" + k + "/" + hash,
              ),
            );
          assert(
            destinations[i].includes(
              mount + (lang ? "" : "ja/") + "browse/" + fam + "/" + hash,
            ),
          );
        }
        for (const hash of links) {
          await plain.goto(mount + path + hash);
          // Scope the twelve links to the actual fragment target. A page-wide
          // :has() on every navigation repeatedly scans all 640 detail panels.
          const match = await plain.evaluate((hash) => {
            const targets = document.querySelectorAll(hash);
            const article = targets[0]?.closest("article");
            return [
              location.hash,
              targets.length,
              article?.querySelectorAll('a[href$="' + hash + '"]').length,
            ];
          }, hash);
          assert.deepEqual(match, [hash, 1, 12]);
          total++;
        }
        console.log(mount + path, total);
      }
    assert.equal(total, 12800);
    console.log("direct script-free subjects", mount, total);
    await plain.close();
  }
  const demo = await browser.newPage({ javaScriptEnabled: false });
  await Promise.all([checkIndex(base, plain), checkIndex(url, demo)]);
  const p = await browser.newPage();
  p.on("pageerror", (e) => failures.push(String(e)));
  p.on("console", (m) => {
    if (m.text().includes("Content Security Policy")) failures.push(m.text());
  });
  const paths = [];
  p.on("request", (r) =>
    paths.push(
      r.url().startsWith(url)
        ? r.url().slice(url.length)
        : r.url().slice(base.length),
    ),
  );
  const start = url + "browse/prism/";
  hits.length = 0;
  await p.goto(start + "#icon-rocket");
  console.log("cold", hits.splice(0));
  await p.locator("article:visible .style-links svg").first().waitFor();
  await p.reload();
  await p.locator("article:visible .style-links svg").first().waitFor();
  await p.evaluate(() => document.fonts.ready);
  console.log("warm", hits.splice(0));
  assert.deepEqual(
    [...new Set(paths)].sort(),
    [
      "browse/prism/",
      "browse/prism/?icon=rocket",
      "compare/rocket.json",
      "fonts/jost/jost-variable.woff2",
      "brand.svg",
      "theme.js",
      "colors.css",
      "client.js",
      "style.css",
    ].sort(),
  );
  p.setDefaultTimeout(4000);
  for (const lang of ["", "ja/"])
    for (const mode of ["light", "dark"]) {
      await p.setViewportSize({ width: 1280, height: 800 });
      await p.goto("about:blank");
      await p.emulateMedia({ colorScheme: mode });
      const browse = url + lang + "browse/prism/";
      await p.goto(browse);
      const list = results(p, lang);
      const query = lang ? "はじめに" : "rocket";
      const name = lang ? "開始 rocket" : "Launch rocket";
      const search = p.getByRole("searchbox", {
        name: lang ? "検索" : "Search",
        exact: true,
      });
      assert.equal(
        await search.getAttribute("aria-describedby"),
        "search-privacy",
      );
      const note = p.locator("#search-privacy");
      await p.locator("#privacy summary").click();
      assert(await note.isVisible());
      assert.match(
        await note.innerText(),
        lang ? /通信しません.*URL.*ログ/ : /no requests.*URL.*logs/,
      );
      await p.locator("#privacy summary").click();
      const requests = paths.length;
      await search.fill(query);
      await p.waitForFunction(
        (text) => document.querySelector("#count").textContent === text,
        lang ? "1 件" : "1 icon",
      );
      assert.equal(paths.length, requests);
      assert.equal(new URL(p.url()).searchParams.get("q"), query);
      await p.locator("#locale").click();
      const translated = p.locator(
        "#languages [data-locale=" + (lang ? "en" : "ja") + "]",
      );
      assert.equal(
        new URL(await translated.evaluate((a) => a.href)).searchParams.get("q"),
        query,
      );
      await p.keyboard.press("Escape");
      // Escape closes the native dialog before its close event is delivered.
      // Finish the focus handoff before starting another keyboard action.
      await p.locator('#locale[aria-expanded="false"]:focus').waitFor();
      const row = list.getByRole("link", { name, exact: true });
      await row.press("Enter");
      await checkCurrent(list, name, "true");
      assert.equal(
        await p.evaluate(() => document.activeElement.id),
        "icon-rocket",
      );
      await p.locator("article:visible .back").press("Enter");
      assert.equal(
        await p.evaluate(() => document.activeElement.id),
        "row-rocket",
      );
      await p.goto(browse + "#icon-rocket");
      await p.evaluate(() => document.fonts.ready);
      const ratios = await p.evaluate(() => {
        function lum(rgb) {
          const channels = rgb
            .match(/[0-9]+/g)
            .map((x) => x / 255)
            .map((x) =>
              x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4,
            );
          return channels.reduce(
            (a, b, i) => a + b * [0.2126, 0.7152, 0.0722][i],
            0,
          );
        }
        return ["input[type=search]", "#details", "li a[aria-current]"].map(
          (s) => {
            const el = document.querySelector(s);
            const a = lum(
                getComputedStyle(
                  el,
                  s.startsWith("input") ? "::placeholder" : null,
                ).color,
              ),
              b = lum(background(el));
            function background(node) {
              const color = getComputedStyle(node).backgroundColor;
              return color === "rgba(0, 0, 0, 0)"
                ? background(node.parentElement)
                : color;
            }
            return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          },
        );
      });
      console.log(mode, ratios);
      assert(Math.min(...ratios) >= 4.5);
      for (const width of [
        320, 360, 375, 390, 619, 620, 621, 760, 761, 779, 780, 781, 920, 921,
        1023, 1024, 1025, 1279, 1280, 1281, 1440,
      ]) {
        await p.setViewportSize({ width, height: 930 });
        await p.evaluate(() => scrollTo(0, 0));
        if (width <= 920 && !(await p.locator("#gallery-detail[open]").count()))
          await p.locator("#row-rocket").press("Enter");
        const samples =
          (width <= 920 ? "#gallery-detail" : "#details") +
          " article:visible .sizes svg";
        await p.locator(samples).first().waitFor();
        const info = await p
          .locator(samples)
          .evaluateAll((svgs) => [
            document.documentElement.scrollWidth,
            ...Array.from(svgs, (s) => s.getBoundingClientRect().width),
          ]);
        assert.deepEqual(info, [width, 14, 16, 18, 24, 32]);
        if ([360, 390, 1280].includes(width))
          await p.screenshot({
            path: `evidence/${lang ? "ja" : "en"}-${mode}-${width}.png`,
            fullPage: true,
          });
      }
      await p.setViewportSize({ width: 320, height: 800 });
      if (await p.locator("#gallery-detail[open]").count())
        await p.keyboard.press("Escape");
      await p.evaluate(
        () => (document.documentElement.style.fontSize = "200%"),
      );
      assert.equal(
        await p.evaluate(() => document.documentElement.scrollWidth),
        320,
      );
    }
  await p.goto(start);
  await p.setViewportSize({ width: 390, height: 840 });
  async function checkBackAndOrder() {
    await p.goto(start);
    const ids = () =>
      p.locator("li a").evaluateAll((as) => as.map((a) => a.id));
    const order = await ids();
    await p.locator("input[type=search]").fill("start");
    await p.locator("#row-rocket").press("Enter");
    await p.goBack();
    await p.waitForFunction(() => document.activeElement.id === "row-rocket");
    await p.locator("input[type=search]").fill("");
    assert.deepEqual(await ids(), order);
    await p.locator("#row-rocket").press("Enter");
    await p.goBack();
    await p.waitForFunction(() => document.activeElement.id === "row-rocket");
    await p.keyboard.press("Tab");
    assert.equal(
      await p.evaluate(() => document.activeElement.id),
      "row-rollback",
    );
    console.log("native Back, Tab continuation and canonical order passed");
  }
  async function checkExplicitReturn() {
    await p.goto(start);
    await p.locator("#row-rocket").press("Enter");
    await p.locator("article:visible .back").press("Enter");
    assert.equal(
      await p.evaluate(() => document.activeElement.id),
      "row-rocket",
    );
    console.log("explicit return passed");
  }
  async function checkDetailSwitches() {
    await p.setViewportSize({ width: 1280, height: 800 });
    await p.goto(
      start + "?icon=rocket&q=start&category=onboarding#icon-rocket",
    );
    await p.locator("#mono").click();
    await p.locator("article:visible .style-links [data-style=folded]").click();
    const checkSelection = async (locale) => {
      await p.waitForSelector(
        "html[lang=" + locale + "] main[data-family=folded]",
      );
      const link = new URL(p.url());
      assert.equal(
        link.pathname,
        "/demo/" + (locale === "ja" ? "ja/" : "") + "browse/folded/",
      );
      assert.equal(link.searchParams.get("q"), "start");
      assert.equal(link.searchParams.get("category"), "onboarding");
      assert.equal(link.searchParams.get("mono"), "1");
      assert.equal(link.searchParams.get("icon"), "rocket");
      assert.equal(
        await p.locator("#mono").getAttribute("aria-pressed"),
        "true",
      );
      assert(await p.locator("#icon-rocket").isVisible());
    };
    await checkSelection("en");
    assert.equal(
      await p.locator('meta[property="og:url"]').getAttribute("content"),
      "https://zudo-icons.zudolab.dev/browse/folded/",
    );
    assert.equal(
      await p.locator('meta[name="twitter:title"]').getAttribute("content"),
      await p.title(),
    );
    // A local family change keeps focus on the activated style control.
    await p
      .locator("article:visible .style-links [data-style=folded]:focus")
      .waitFor();
    assert.equal(
      await p.locator('link[rel="canonical"]').getAttribute("href"),
      "https://zudo-icons.zudolab.dev/browse/folded/",
    );
    await p.locator("#locale").click();
    await p.locator("#languages [data-locale=ja]").click();
    await checkSelection("ja");
    await p.reload();
    await checkSelection("ja");
    assert.equal(
      await p
        .locator('article:visible .native a[href^="./"]')
        .getAttribute("href"),
      "./#icon-rocket",
    );
    console.log("detail family, locale, reload and clean permalink passed");
  }

  // Test the independent per-subject digest, including a valid but mismatched
  // JSON file, and ensure a late response cannot overwrite a newer subject.
  async function checkComparisonFailures() {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => failures.push(String(e)));
    let documents = 0;
    page.on("request", (r) => {
      if (r.isNavigationRequest()) documents++;
    });
    for (const mount of [base, url])
      for (const lang of ["", "ja/"])
        for (const fault of ["abort", "status", "malformed", "substitution"]) {
          const route = mount + lang + "concept/";
          documents = 0;
          await page.goto(route);
          const subject = page.locator("#subject");
          const snapshot = () =>
            page.evaluate(() => [
              location.href,
              history.length,
              document.title,
              document.querySelector(".comparison").outerHTML,
            ]);
          const before = await snapshot();
          const outdated = ["malformed", "substitution"].includes(fault);
          const fail = (request) =>
            fault === "abort"
              ? request.abort()
              : request.fulfill({
                  status: fault === "status" ? 503 : 200,
                  contentType: "application/json",
                  body:
                    fault === "malformed"
                      ? "{"
                      : readFileSync(root + "/compare/brush.json"),
                });
          // A failed request is retried in place. For a file that does not
          // match, each Retry reloads the page once.
          async function recover(file, retry, done) {
            for (const target of outdated ? [retry, done] : []) {
              if (target === done) await page.unroute(file);
              await Promise.all([
                page.waitForEvent("load"),
                retry.press("Enter"),
              ]);
              await target.waitFor();
            }
            if (!outdated) await retry.press("Enter");
            await done.waitFor();
          }
          const synth = mount + "compare/synth.json";
          const options = outdated ? {} : { times: 1 };
          await page.route(synth, fail, options);
          await subject.focus();
          await subject.selectOption("synth");
          const retry = page.locator("#comparison-status .retry");
          await retry.waitFor();
          assert.deepEqual(await snapshot(), before);
          assert.equal(await subject.inputValue(), "rocket");
          assert(await subject.evaluate((el) => el === document.activeElement));
          await recover(
            synth,
            retry,
            page.locator(".comparison [data-compare=synth]").first(),
          );
          assert.equal(
            await page.locator(".comparison [data-compare=synth]").count(),
            10,
          );
          assert.equal(await subject.inputValue(), "synth");
          const headphones = mount + "compare/headphones.json";
          await page.route(headphones, fail, options);
          await page.goto(mount + lang + "?compare=headphones&style=rounded");
          const dialog = page.locator("#quick[open]");
          await dialog.locator(".retry").waitFor();
          assert.equal(
            await dialog.locator(".choice, .exports, .modalBody svg").count(),
            0,
          );
          const fallback = new URL(
            await dialog.locator("a.btn").evaluate((a) => a.href),
          );
          assert.equal(
            fallback.href,
            mount + lang + "browse/rounded/?icon=headphones#icon-headphones",
          );
          if (fault === "substitution")
            await page.screenshot({
              path:
                "evidence/retry-" +
                (mount === url ? "demo" : "root") +
                "-" +
                (lang ? "ja" : "en") +
                ".png",
            });
          await recover(
            headphones,
            dialog.locator(".retry"),
            dialog.locator(".choice[data-style=rounded][aria-pressed=true]"),
          );
          assert.equal(await dialog.locator(".choice").count(), 10);
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden" });
          assert.equal(documents, outdated ? 6 : 2);
        }
    // One wrong copy recovers without a message, also when the browser cached it.
    await page.goto(url + "concept/");
    let copies = 0;
    const serve = (request, response) => {
      if (!request.url.endsWith("/compare/book-open.json") || copies++) return;
      request.url = "/compare/brush.json";
      const { writeHead } = response;
      response.writeHead = (status, headers) =>
        writeHead.call(response, status, {
          ...headers,
          "Cache-Control": "max-age=60",
        });
    };
    server.prependListener("request", serve);
    await page.locator("#subject").selectOption("book-open");
    await page
      .locator(".comparison [data-compare=book-open]")
      .first()
      .waitFor();
    server.off("request", serve);
    assert.equal(copies, 2);
    await page.goto(url + "concept/");
    let release;
    const barrier = new Promise((r) => {
      release = r;
    });
    const delayed = url + "compare/brush.json";
    await page.route(
      delayed,
      async (route) => {
        await barrier;
        await route.continue();
      },
      { times: 1 },
    );
    const subject = page.locator("#subject");
    await Promise.all([
      page.waitForRequest(delayed),
      subject.selectOption("brush"),
    ]);
    await subject.selectOption("synth");
    await page.locator(".comparison [data-compare=synth]").first().waitFor();
    const received = page.waitForResponse(delayed);
    release();
    await (await received).finished();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        ),
    );
    assert.equal(await subject.inputValue(), "synth");
    assert.equal(
      await page.locator(".comparison [data-compare=synth]").count(),
      10,
    );
    assert.equal(new URL(page.url()).searchParams.get("subject"), "synth");
    await page.close();
    console.log(
      "verified comparisons: network failure, corrupt bytes, wrong drawing, retry and stale response passed",
    );
  }
  async function checkFamilyIntegrity() {
    const page = await browser.newPage();
    page.setDefaultTimeout(7000);
    page.on("pageerror", (e) => failures.push(String(e)));
    const family = page.locator("#family-filter");
    const failed = page.locator("#error button");
    const snapshot = () =>
      page.evaluate(() => [
        location.href,
        history.length,
        document.title,
        document.querySelector("#locale").href,
        document.querySelector("article:not([hidden])").outerHTML,
        document.querySelector("#family-filter").value,
        scrollY,
      ]);
    const fail = (fault) => (request) =>
      fault === "abort"
        ? request.abort()
        : request.fulfill({
            status: 503,
            contentType: "text/html",
            body: "<main>unavailable</main>",
          });
    await page.goto(start + "?q=start&mono=1#icon-rocket");
    await page.locator("article:visible .style-links svg").first().waitFor();
    await family.focus();
    await page.evaluate(() => scrollTo(0, 80));
    const before = await snapshot();
    for (const fault of ["abort", "status"]) {
      await page.route(url + "browse/solid/", fail(fault), { times: 1 });
      await family.selectOption("solid");
      await failed.waitFor();
      assert.deepEqual(await snapshot(), before);
      assert(await page.locator("#family-filter:focus").count());
    }
    await failed.press("Enter");
    await page.waitForSelector("main[data-family=solid]");
    // Bytes that never match cannot enter the open page. It stays as it was
    // until the browser leaves it to load the new page in full.
    await page.addInitScript(() => {
      addEventListener("pagehide", () => {
        const heading = document.querySelector("article:not([hidden]) h2");
        const { family } = document.querySelector("main").dataset;
        sessionStorage.setItem("left", JSON.stringify([family, heading?.id]));
      });
    });
    await page.goto(start + "?q=start&mono=1#icon-rocket");
    for (const [index, marker] of [
      'id="locale"',
      "row-rocket",
      "icon-rocket",
      "data-style=",
      "data-terms",
      "data-family",
    ].entries()) {
      const [from, to] = index % 2 ? ["solid", "prism"] : ["prism", "solid"];
      const html = readFileSync(root + `/browse/${to}/index.html`, "utf8");
      assert(html.includes(marker));
      let requests = 0;
      await page.route(url + `browse/${to}/`, (r) => {
        requests++;
        return r.fulfill({
          contentType: "text/html",
          body: html.replace(marker, "broken"),
        });
      });
      await family.selectOption(to);
      await page.waitForURL(`**/browse/${to}/?**`);
      await page.waitForSelector("#gallery.interactive");
      await page.unroute(url + `browse/${to}/`);
      assert.equal(requests, 2);
      assert.equal(
        await page.evaluate(() => sessionStorage.getItem("left")),
        JSON.stringify([from, "icon-rocket"]),
      );
      assert.equal(
        page.url(),
        url + `browse/${to}/?q=start&mono=1&icon=rocket#icon-rocket`,
      );
    }
    for (const [mount, width] of [
      [base, 390],
      [url, 1440],
    ]) {
      await page.setViewportSize({ width, height: 844 });
      for (const lang of ["", "ja/"])
        for (const fault of ["abort", "status"]) {
          const route = mount + lang + "browse/";
          await page.goto(route + "prism/");
          await page.route(route + "solid/", fail(fault), { times: 1 });
          const previous = await page.evaluate(() => {
            const input = document.querySelector("#search");
            input.value = "rocket";
            input.dispatchEvent(new Event("input", { bubbles: true }));
            const select = document.querySelector("#family-filter");
            select.focus();
            select.value = "solid";
            select.dispatchEvent(new Event("change", { bubbles: true }));
            return [location.href, history.length, document.title];
          });
          await failed.waitFor();
          assert.equal(
            await page.locator("#count").textContent(),
            lang ? "1 件" : "1 icon",
          );
          assert.equal(await page.locator("li[data-terms]:visible").count(), 1);
          assert.equal(await family.inputValue(), "prism");
          assert.deepEqual(
            await page.evaluate(() => [
              location.href,
              history.length,
              document.title,
            ]),
            previous,
          );
          assert(await page.locator("#family-filter:focus").count());
          await page.keyboard.press("Tab");
          assert(await page.locator("#category:focus").count());
          await page.keyboard.press("Tab");
          assert(await page.locator("#sort:focus").count());
          await page.keyboard.press("Tab");
          assert(await page.locator("#color:focus").count());
          await page.keyboard.press("Tab");
          assert(await page.locator("#mono:focus").count());
          await page.keyboard.press("Tab");
          assert(await page.locator("#error button:focus").count());
          await page.keyboard.press("Enter");
          await page.waitForSelector("main[data-family=solid]");
          assert.equal(new URL(page.url()).searchParams.get("q"), "rocket");
          assert.equal(new URL(page.url()).searchParams.get("icon"), "rocket");
        }
    }
    // A tab left open across a site update loads the new page in full. It keeps
    // the search, category, color mode, icon, dialog and scroll position.
    let documents = 0;
    page.on("request", (r) => {
      if (r.isNavigationRequest()) documents++;
    });
    const updated = /\/browse\/(solid|pixel)\//;
    const update = (route) => {
      const { pathname } = new URL(route.request().url());
      const file = pathname.replace("/demo/", "/") + "index.html";
      const body = readFileSync(root + file, "utf8") + "<!-- updated -->";
      return route.fulfill({ contentType: "text/html", body });
    };
    const state = () =>
      page.evaluate(() => [
        document.querySelector("#search").value,
        document.querySelector("#category").value,
        document.documentElement.classList.contains("mono"),
        document.querySelector(".item.chosen").id,
        document.querySelector("#gallery-detail").open,
      ]);
    for (const [lang, width] of [
      ["", 1280],
      ["ja/", 390],
    ]) {
      const phone = width === 390;
      await page.setViewportSize({ width, height: 844 });
      const query = "/?q=arrow&category=directions&mono=1&icon=arrow-up";
      await page.goto(url + lang + "browse/prism" + query);
      await page.route(updated, update);
      documents = 0;
      await family.selectOption("solid");
      await page.waitForURL(url + lang + "browse/solid" + query);
      await page.waitForSelector("#gallery.interactive");
      const kept = ["arrow", "directions", true, "row-arrow-up"];
      assert.deepEqual(await state(), [...kept, false]);
      if (phone) await page.locator("#row-arrow-up").click();
      await page.locator("article:visible [data-style=pixel]").click();
      await page.waitForURL(
        url + lang + "browse/pixel" + query + "#icon-arrow-up",
      );
      await page.waitForSelector("#gallery.interactive");
      assert.deepEqual(await state(), [...kept, phone]);
      assert.equal(documents, 2);
      await page.unroute(updated);
    }
    await page.setViewportSize({ width: 900, height: 844 });
    await page.goto(start);
    await page.evaluate(() => scrollTo(0, 900));
    await page.route(updated, update);
    await family.selectOption("solid");
    await page.waitForURL("**/browse/solid/**");
    await page.waitForSelector("#gallery.interactive");
    assert.deepEqual(await state(), ["", "", true, "row-brush", false]);
    assert(Math.abs((await page.evaluate(() => scrollY)) - 900) < 10);
    await page.unroute(updated);
    await page.goto(start);
    const pixel = url + "browse/pixel/";
    await page.route(
      pixel,
      async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 300));
        await route.continue().catch(() => {});
      },
      { times: 1 },
    );
    await Promise.all([
      page.waitForRequest(pixel),
      family.selectOption("pixel"),
    ]);
    await family.selectOption("copper");
    await page.waitForSelector("main[data-family=copper]");
    await page.waitForTimeout(400);
    assert.equal(await family.inputValue(), "copper");
    await page.close();
    console.log(
      "family document verification, focus, atomic retry and superseded navigation passed",
    );
  }
  async function checkStackedDialogs() {
    for (const [mount, lang, width] of [
      [base, "", 390],
      [url, "ja/", 320],
    ]) {
      await p.setViewportSize({ width, height: width === 390 ? 844 : 740 });
      for (const reload of [false, true]) {
        await p.goto(
          mount +
            lang +
            "browse/fine-line/?icon=brush&compare=brush&style=rounded#icon-brush",
        );
        if (reload) await p.reload();
        await p
          .locator(
            "#quick[open] .choice[data-style=rounded][aria-pressed=true]",
          )
          .waitFor();
        assert(
          await p.locator("#gallery-detail[open] #icon-brush").isVisible(),
        );
        await p.locator("#quick:focus-within").waitFor();
        await p.keyboard.press("Escape");
        await p.locator("#quick").waitFor({ state: "hidden" });
        await p.locator("#gallery-detail[open]:focus-within").waitFor();
        await p.waitForFunction(
          () => !new URL(location.href).searchParams.has("compare"),
        );
        await p.keyboard.press("Escape");
        await p.locator("#row-brush:focus").waitFor();
        assert.equal(await p.locator("dialog[open]").count(), 0);
        assert.equal(new URL(p.url()).searchParams.get("icon"), "brush");
        assert(!new URL(p.url()).searchParams.has("compare"));
      }
    }
    console.log(
      "nested comparison reload, dismissal and focus restoration passed",
    );
  }
  async function checkFamilyKeyboard() {
    for (const [mount, width, height, reducedMotion] of [
      [base, 390, 844, "no-preference"],
      [url, 1440, 900, "reduce"],
    ]) {
      await p.setViewportSize({ width, height });
      await p.emulateMedia({ reducedMotion });
      for (const lang of ["", "ja/"]) {
        const route = mount + lang + "browse/";
        await p.goto(route + "rounded/#icon-accessibility");
        const target = p.locator("#icon-accessibility");
        assert(await target.evaluate((el) => document.activeElement === el));
        assert.equal(
          await p.locator("article:visible .keywords").textContent(),
          lang
            ? "キーワード 支援 · 使いやすさ · 配慮"
            : "Keywords inclusive · assistive · a11y",
        );
        if (width === 390) {
          assert(await p.locator("#gallery-detail[open]").isVisible());
          const rect = await target.boundingBox();
          assert(rect.y >= 0 && rect.y + rect.height <= height);
          await p.keyboard.press("Escape");
          await p.locator("#row-accessibility:focus").waitFor();
        }
        const family = p.locator("#family-filter");
        for (const name of ["chisel", "solid"]) {
          await family.focus();
          await p.keyboard.press("Tab");
          assert(await p.locator("#category:focus").count());
          await p.keyboard.press("Tab");
          assert(await p.locator("#sort:focus").count());
          await p.keyboard.press("Tab");
          assert(await p.locator("#color:focus").count());
          await family.focus();
          const scroll = await p.evaluate(() => scrollY);
          const before = paths.length;
          await p.keyboard.press("ArrowDown");
          await p.waitForSelector("main[data-family=" + name + "]");
          assert.equal(
            new URL(p.url()).pathname,
            new URL(route + name + "/").pathname,
          );
          assert.equal(await family.inputValue(), name);
          await p.locator("#family-filter:focus").waitFor();
          assert.equal(await p.evaluate(() => scrollY), scroll);
          assert.equal(await p.locator("#gallery-detail[open]").count(), 0);
          assert.equal(
            new URL(p.url()).searchParams.get("icon"),
            "accessibility",
          );
          assert.equal(
            paths
              .slice(before)
              .filter((path) => path.includes("browse/" + name + "/")).length,
            1,
          );
          await p.waitForFunction(
            (label) =>
              document
                .querySelector("#route-status[role=status]")
                ?.textContent.includes(label),
            design.families[name],
          );
          if (width > 920) assert(await target.isVisible());
        }
      }
    }
    console.log("verified family keyboard navigation and reading order passed");
  }
  async function checkFilters() {
    await p.setViewportSize({ width: 1440, height: 960 });
    await checkOrder(p, url + "ja/browse/prism/");
    for (const lang of ["", "ja/"]) {
      await p.setViewportSize({ width: 1440, height: 960 });
      await p.goto(url + lang + "browse/pixel/");
      const category = p.locator("#category");
      for (const key of new Set(subjects.map((row) => row.category))) {
        await category.selectOption(key);
        assert.deepEqual(
          await p
            .locator("li[data-terms]:not([hidden]) code")
            .allTextContents(),
          subjects.filter((row) => row.category === key).map(({ id }) => id),
        );
      }
      await category.selectOption("navigation");
      await p.locator("#search").fill(lang ? "飛行機" : "Passenger airplane");
      await p.locator("#row-airplane").press("Enter");
      await p.reload();
      await p.locator("#icon-airplane:visible").waitFor();
      assert.equal(await category.inputValue(), "navigation");
      assert.equal(
        await p.inputValue("#search"),
        lang ? "飛行機" : "Passenger airplane",
      );
      await p.locator("article:visible .compare-styles").click();
      await p.locator("#quick .choice").first().waitFor();
      assert.equal(await p.locator("#quick .choice").count(), 10);
      await p.keyboard.press("Escape");
      await p.goto(url + lang + "browse/pixel/#icon-headphones");
      await p.locator("#category").selectOption("media");
      await p.locator("#mono").click();
      assert(await p.locator("#icon-headphones").isVisible());
      await p.setViewportSize({ width: 920, height: 960 });
      if (!(await p.locator("#gallery-detail[open]").count()))
        await p.locator("#row-headphones").press("Enter");
      await p.locator("#gallery-detail #icon-headphones:visible").waitFor();
      await p.setViewportSize({ width: 921, height: 960 });
      await p.locator(".catalog > #details #icon-headphones:visible").waitFor();
      await p.locator("#category").selectOption("writing");
      assert.equal(new URL(p.url()).hash, "");
      assert(await p.locator("#icon-headphones").isHidden());
      await p.locator("#search").fill("synth");
      await p.locator("#clear").waitFor();
      assert.equal(await p.locator("li[data-terms]:visible").count(), 0);
      await p.locator("#clear").click();
      await p.waitForFunction(
        () =>
          document.querySelectorAll("li[data-terms]:not([hidden])").length ===
          640,
      );
      assert.equal(await p.inputValue("#category"), "");
      await p.locator("#search").fill("synth");
      await p.locator("#row-synth").waitFor();
      assert.equal(await p.locator("li[data-terms]:visible").count(), 1);
      // "Site map" is the label of an icon in another category.
      const visible = p.locator("li[data-terms]:visible code");
      await p.locator("#search").fill("site map");
      assert.deepEqual(await visible.allTextContents(), ["map"]);
      await p.locator("#category").selectOption("planning");
      assert.deepEqual(await visible.allTextContents(), ["sitemap"]);
      for (const width of [320, 390, 760, 761, 920, 921, 1100, 1440]) {
        await p.setViewportSize({ width, height: 960 });
        for (const selector of ["#category", "#sort", "#search"]) {
          const [text, room] = await p.locator(selector).evaluate((control) => {
            const style = getComputedStyle(control);
            const pen = document.createElement("canvas").getContext("2d");
            pen.font = style.font;
            const labels =
              control.id === "search"
                ? [control.placeholder]
                : control.id === "sort"
                  ? [...control.options].map((o) => o.text)
                  : [control.options[0].text];
            return [
              Math.max(...labels.map((label) => pen.measureText(label).width)),
              // Search input clientWidth already excludes padding in Chromium.
              control.getBoundingClientRect().width -
                parseFloat(style.borderLeftWidth) -
                parseFloat(style.borderRightWidth) -
                parseFloat(style.paddingLeft) -
                parseFloat(style.paddingRight),
            ];
          });
          assert(
            text <= room,
            lang + width + selector + ": " + text + " > " + room,
          );
        }
      }
      // A larger font in the browser settings must not push the buttons out.
      await p.setViewportSize({ width: 921, height: 960 });
      await p.evaluate(
        () => (document.documentElement.style.fontSize = "150%"),
      );
      for (const [panel, width] of [
        ["#details", 921],
        ["#quick", 320],
      ]) {
        if (width === 320) {
          await p.locator("article:visible .compare-styles").click();
          await p.locator("#quick .choice").first().waitFor();
          await p.setViewportSize({ width, height: 960 });
        }
        const [content, room] = await p
          .locator(panel)
          .evaluate((el) => [el.scrollWidth, el.clientWidth]);
        assert.equal(content, room, lang + panel);
      }
    }
  }
  await checkStackedDialogs();
  await checkFamilyIntegrity();
  await checkFamilyKeyboard();
  await checkFilters();
  await checkComparisonFailures();
  await p.setViewportSize({ width: 390, height: 840 });
  await checkBackAndOrder();
  await checkExplicitReturn();
  await checkDetailSwitches();
  await p.goto(start);
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("DOM.enable");
  await cdp.send("CSS.enable");
  const { root: doc } = await cdp.send("DOM.getDocument");
  const { nodeId } = await cdp.send("DOM.querySelector", {
    nodeId: doc.nodeId,
    selector: "h1",
  });
  console.log(await cdp.send("CSS.getPlatformFontsForNode", { nodeId }));
  assert(
    (await p.locator("#row-book-open").ariaSnapshot()).includes("Open book"),
  );
  const input = p.locator("input[type=search]");
  await input.dispatchEvent("compositionstart");
  await input.fill("はじめ");
  assert.equal(await p.locator("li[data-terms]:visible").count(), 640);
  await input.dispatchEvent("compositionend");
  await input.fill("はじめに");
  assert.equal(await p.locator("li[data-terms]:visible").count(), 1);
  await p.locator("#row-rocket").press("Enter");
  await p.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(Error("denied")) },
      configurable: true,
    }),
  );
  await p.locator('.exports [data-act="copy:ID"]:visible').click();
  await p.locator(".manual-copy:visible").waitFor();
  assert.deepEqual(
    await p
      .locator(".manual-copy:visible")
      .evaluate((el) => [
        el.value,
        el.selectionStart,
        el.selectionEnd,
        el === document.activeElement,
      ]),
    ["rocket", 0, 6, true],
  );
  await p.evaluate(() => delete navigator.clipboard);
  assert.equal(await p.inputValue(".manual-copy:visible"), "rocket");
  await p.locator("article:visible .back").press("Enter");
  assert.equal(await p.evaluate(() => document.activeElement.id), "row-rocket");
  await p.locator("#row-rocket").click();
  await p.selectOption("#family-filter", "folded");
  await p.waitForURL("**/folded/**");
  await p.waitForSelector("main[data-family=folded]");
  assert.equal(new URL(p.url()).hash, "#icon-rocket");
  await p.goBack();
  await p.waitForSelector("main[data-family=prism]");
  assert(await p.locator("#icon-rocket").isVisible());
  await p.goForward();
  await p.waitForSelector("main[data-family=folded]");
  assert(await p.locator("#icon-rocket").isVisible());
  await p.emulateMedia({ forcedColors: "active" });
  for (const family of ["prism", "copper"]) {
    // Mono from an earlier check would hide an accent color that is left.
    await p.goto(base + "browse/" + family + "/?mono=0");
    assert(
      await p.evaluate(() =>
        Array.from(
          document.querySelectorAll("li svg [fill]:not([fill=none])"),
        ).every((n) => getComputedStyle(n).fill === getComputedStyle(n).color),
      ),
    );
    assert(
      await p.evaluate(() => {
        const color = (node) => getComputedStyle(node).color;
        return Array.from(document.querySelectorAll("svg")).every((svg) =>
          [color(svg.parentElement), color(document.body)].includes(color(svg)),
        );
      }),
    );
  }
  await p.goto(base + "ja/browse/rounded/");
  assert(
    (await p.locator("#row-book-open").ariaSnapshot()).includes("開いた本"),
  );
  const jaDoc = await cdp.send("DOM.getDocument");
  const jaNode = await cdp.send("DOM.querySelector", {
    nodeId: jaDoc.root.nodeId,
    selector: "h1",
  });
  console.log(await cdp.send("CSS.getPlatformFontsForNode", jaNode));
  await p.goto(base + "ja/browse/rounded/#icon-rocket");
  await p.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await p.locator('.exports .action [data-act="copy:Import"]:visible').click();
  await p.locator(".exports .export-status:visible").waitFor();
  assert.equal(
    await p.evaluate(() => navigator.clipboard.readText()),
    'import icon from "@takazudo/zudo-icons/styles/rounded/icons/rocket";',
  );
  await p.goto(base + "guide/");
  await p.locator(".tree summary").first().click();
  await p.screenshot({ path: "evidence/demo.png" });
  await p.goto(base);
  await p.screenshot({ path: "evidence/home.png", fullPage: true });
  assert.deepEqual(failures, []);
  console.log(browser.version(), "site checks passed");
} finally {
  await browser.close();
  server.close();
  tsApi.close();
}
