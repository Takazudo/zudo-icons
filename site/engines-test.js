import assert from "node:assert/strict";
import * as playwright from "playwright";
import { checkLoading } from "./loading-test.js";
import { checkLocalSwitch } from "./local-switch-test.js";
import { preview } from "./preview.js";
import { checkRouter } from "./router-test.js";
import { checkLogo, checkShell } from "./shell-test.js";
import { checkShowcase } from "./showcase-test.js";
import { checkStability } from "./stability-test.js";
import { checkThemes } from "./theme-test.js";

// The short way through the site that a reader takes, with the pages, dialogs
// and menus where engines have differed before.
async function checkTour(browser, base) {
  for (const prefix of ["", "ja/"])
    for (const viewport of [
      { width: 1280, height: 800 },
      { width: 390, height: 844 },
    ]) {
      const phone = viewport.width === 390;
      const page = await browser.newPage({
        viewport,
        colorScheme: "light",
        // Only Chromium asks for this. The others allow a copy after a click.
        permissions:
          browser.browserType().name() === "chromium"
            ? ["clipboard-write"]
            : [],
      });
      page.setDefaultTimeout(10000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") errors.push(m.text());
      });
      const site = base + prefix;
      const menu = page.locator("header .nav a");
      async function arrived(path, content) {
        await page.waitForURL((url) => url.href.startsWith(site + path));
        await page.locator(content).first().waitFor();
        assert.deepEqual(
          await page.evaluate(() => [
            document.documentElement.lang,
            document.documentElement.scrollWidth <= innerWidth,
            document.querySelector("header").getBoundingClientRect().y,
            document.querySelectorAll("main h1").length,
          ]),
          [prefix ? "ja" : "en", true, 0, 1],
          path,
        );
      }

      await page.goto(site);
      await arrived("", ".tile");
      const tile = page.locator(".tile").first();
      await tile.click();
      const styles = page.locator("#quick .choice");
      await styles.first().waitFor();
      assert.equal(await styles.count(), 10);
      await page.locator("#quick .choice[data-style=prism]").click();
      await page.waitForSelector(
        ".choice[data-style=prism][aria-pressed=true]",
      );
      await page.keyboard.press("Escape");
      await page.waitForSelector("#quick", { state: "hidden" });
      assert(await tile.evaluate((el) => el === document.activeElement));

      await menu.nth(0).click();
      await arrived("browse/fine-line/", "#gallery.interactive");
      await page.fill("#search", prefix ? "だうんろーど" : "down load");
      const row = page.locator("#row-download");
      await page.waitForFunction(
        () => !document.querySelector("#row-rocket").checkVisibility(),
      );
      await row.click();
      const title = page.locator("#icon-download");
      await title.waitFor();
      const icon = page.locator("article", { has: title });
      await icon.locator("[data-act='copy:SVG']").first().click();
      await icon.locator(".export-status", { hasText: "SVG" }).waitFor();
      const [file] = await Promise.all([
        page.waitForEvent("download"),
        icon.locator("[data-act=save]").click(),
      ]);
      assert.equal(file.suggestedFilename(), "download-fine-line.svg");
      if (phone) {
        await page.keyboard.press("Escape");
        await title.waitFor({ state: "hidden" });
        assert(await row.evaluate((el) => el === document.activeElement));
      }

      await page.locator("#theme-toggle").click();
      await page.locator("#schemes button[value=dark]").click();
      await page.waitForSelector("html[data-theme=dark]");
      assert.equal(await page.locator("#schemes").isVisible(), false);

      await menu.nth(2).click();
      await arrived("concept/", ".conceptLayout");
      await menu.nth(1).click();
      await arrived("guide/", ".labHead .field");
      await page.selectOption("[data-choice=recipe]", "folded");
      await page.locator("[data-recipe=folded]").waitFor();
      await page.goBack();
      await arrived("concept/", ".conceptLayout");
      await page.goBack();
      await arrived("browse/fine-line/", "#row-download.chosen");
      assert(await row.isVisible());

      await page.goto(site + "browse/solid/?icon=git-branch#icon-git-branch");
      await arrived("browse/solid/", "#gallery.interactive");
      await page.locator("#icon-git-branch").waitFor();
      assert.equal(await page.locator("#gallery-detail").isVisible(), phone);
      assert.equal(
        await page.locator("html").getAttribute("data-theme"),
        "dark",
      );
      assert.deepEqual(errors, []);
      await page.close();
    }
}

const engine = process.argv[2];
const server = preview([]).listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = "http://127.0.0.1:" + server.address().port + "/demo/";
// checkAuthoring and checkHighlight are missing because they read the
// clipboard, which only Chromium allows in a test. checkPaint compares pixels
// with limits measured in Chromium.
for (const check of [
  checkTour,
  checkShell,
  checkLogo,
  checkLocalSwitch,
  checkStability,
  checkRouter,
  checkThemes,
  checkShowcase,
  checkLoading,
]) {
  const browser = await playwright[engine].launch();
  const start = performance.now();
  const seconds = () => ((performance.now() - start) / 1000).toFixed(1) + " s";
  // Closing the browser shows where a check hangs in a browser call. The
  // rejection ends a check that waits for a request instead.
  const { promise: late, reject } = Promise.withResolvers();
  const timer = setTimeout(async () => {
    await browser.close();
    reject(Error("Still running after 90 seconds"));
  }, 90000);
  try {
    await Promise.race([check(browser, base), late]);
    console.log("passed", engine, browser.version(), check.name, seconds());
  } catch (error) {
    // Report every check. The engines run only in CI, where a round is slow.
    process.exitCode = 1;
    console.error("FAILED", engine, check.name, seconds(), error);
  }
  clearTimeout(timer);
  await browser.close();
}
server.close();
