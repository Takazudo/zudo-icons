import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync } from "node:fs";
import * as playwright from "playwright";
import { preview } from "./preview.js";

// Temporary: what a real Firefox window shows above and between the fixed bars,
// and which page WebKit asks while an outdated page is still being left.
const engine = process.argv[2];
const server = preview([]).listen(0, "127.0.0.1");
await new Promise((ready) => server.once("listening", ready));
const base = "http://127.0.0.1:" + server.address().port + "/";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const shoot = (file) =>
  execFileSync("import", [
    "-window",
    "root",
    "-crop",
    "2100x640+0+0",
    "+repage",
    file,
  ]);
async function screen() {
  const out = "evidence/shots";
  mkdirSync(out, { recursive: true });
  for (const density of ["1", "1.25", "1.5"])
    for (const [width, lang] of [
      [1280, ""],
      [921, "ja/"],
      [600, ""],
    ]) {
      const browser = await playwright[engine].launch({
        headless: false,
        args: [`--width=${width}`, "--height=800"],
        firefoxUserPrefs: { "layout.css.devPixelsPerPx": density },
      });
      const page = await browser.newPage({ viewport: null });
      await page.goto(base + lang + "browse/copper/");
      await page.waitForSelector("#gallery.interactive");
      await page.mouse.move(200, 500);
      const steps = {
        top: () => {},
        wheel1: () => page.mouse.wheel(0, 100),
        wheel2: () => page.mouse.wheel(0, 100),
        wheel3: () => page.mouse.wheel(0, 137),
        wheel4: () => page.mouse.wheel(0, 251),
        center: () =>
          page
            .locator("#row-camera")
            .evaluate((row) => row.scrollIntoView({ block: "center" })),
        pagedown: () => page.keyboard.press("PageDown"),
        space: () => page.keyboard.press("Space"),
        end: () => page.keyboard.press("End"),
        up: () => page.mouse.wheel(0, -333),
      };
      for (const [name, act] of Object.entries(steps)) {
        await act();
        await wait(600);
        const state = await page.evaluate(() => {
          const box = (selector) => {
            const { top, bottom } = document
              .querySelector(selector)
              .getBoundingClientRect();
            return top.toFixed(3) + ".." + bottom.toFixed(3);
          };
          return {
            density: devicePixelRatio,
            scrollY,
            header: box("header"),
            filter: box(".filter"),
            left: mozInnerScreenX,
            top: mozInnerScreenY,
            inner: innerWidth + "x" + innerHeight,
          };
        });
        const file = [density, width, name].join("-");
        console.log("PROBE screen", file, JSON.stringify(state));
        const hide = (on) =>
          page.evaluate((on) => {
            for (const node of document.querySelectorAll(
              ".results, .results *",
            ))
              node.style.visibility = on ? "hidden" : "";
          }, on);
        shoot(`${out}/${file}-a.png`);
        await hide(true);
        await wait(80);
        shoot(`${out}/${file}-b.png`);
        await hide(false);
        const shade = (value) =>
          page.evaluate((value) => {
            document.querySelector("header").style.boxShadow = value;
          }, value);
        await shade("0 -2px var(--paper)");
        await wait(80);
        shoot(`${out}/${file}-c.png`);
        await shade("");
      }
      await browser.close();
    }
}
async function race() {
  const browser = await playwright[engine].launch();
  const page = await browser.newPage();
  const demo = base + "demo/";
  await page.addInitScript(() => {
    addEventListener("pagehide", () => {
      sessionStorage.setItem(
        "left",
        document.querySelector("main").dataset.family +
          " " +
          document.querySelector("#locale")?.id,
      );
      sessionStorage.setItem(
        "times",
        1 + Number(sessionStorage.getItem("times")),
      );
    });
  });
  await page.goto(demo + "browse/prism/?q=start&mono=1#icon-rocket");
  const ask = () =>
    page.evaluate(() => [
      Math.round(performance.timeOrigin % 1e6),
      sessionStorage.getItem("left"),
      sessionStorage.getItem("times"),
      document.querySelector("main").dataset.family,
    ]);
  for (let round = 0; round < 6; round++) {
    const to = round % 2 ? "prism" : "solid";
    const html = readFileSync(`evidence/site/browse/${to}/index.html`, "utf8");
    const target = demo + `browse/${to}/`;
    await page.route(target, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: html.replace('id="locale"', "broken"),
      }),
    );
    await page.route(
      (url) => url.href.startsWith(target + "?"),
      async (route) => {
        await wait(300);
        await route.continue();
      },
      { times: 1 },
    );
    const before = await ask();
    await page.locator("#family-filter").selectOption(to);
    await page.waitForURL(`**/browse/${to}/?**`);
    await page.waitForSelector("#gallery.interactive");
    const early = await ask();
    await wait(1200);
    await page.waitForSelector("#gallery.interactive");
    const late = await ask();
    await page.unroute(target);
    console.log(
      "PROBE race",
      engine,
      to,
      JSON.stringify({ before, early, late }),
    );
  }
  await browser.close();
}
try {
  if (engine === "firefox") await screen();
  await race();
} finally {
  server.close();
}
