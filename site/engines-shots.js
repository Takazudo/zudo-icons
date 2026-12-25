import { mkdirSync } from "node:fs";
import * as playwright from "playwright";
import { preview } from "./preview.js";

// Temporary: pictures of every page type and open state in one engine.
const engine = process.argv[2];
const out = "evidence/shots";
mkdirSync(out, { recursive: true });
const server = preview([]).listen(0, "127.0.0.1");
await new Promise((ready) => server.once("listening", ready));
const base = "http://127.0.0.1:" + server.address().port + "/";
const gallery = "browse/copper/";
const full = { fullPage: true };
const states = {
  home: ["", null, full],
  concept: ["concept/", null, full],
  guide: ["guide/", null, full],
  folded: ["guide/folded/", null, full],
  using: ["guide/using-icons/", null, full],
  appearance: ["guide/appearance/", null, full],
  creating: ["guide/creating-icons/", null, full],
  api: ["api/", null, full],
  license: ["license/", null, full],
  credits: ["credits/", null, full],
  missing: ["browse/unknown/", null, full],
  gallery: [gallery],
  scrolled: [
    gallery,
    async (p) => {
      await p.evaluate(() => scrollTo(0, 900));
    },
  ],
  bottom: [
    gallery,
    async (p) => {
      await p.evaluate(() => scrollTo(0, document.body.scrollHeight));
    },
  ],
  languages: [gallery, (p) => p.locator("#locale").click()],
  theme: [gallery, (p) => p.locator("#theme-toggle").click()],
  detail: [
    gallery,
    async (p) => {
      await p.locator("#row-camera").click();
      await p.waitForTimeout(150);
    },
  ],
  code: [
    gallery,
    async (p) => {
      await p.locator("#row-camera").click();
      const code = p.locator("article:visible details").first();
      await code.locator("summary").click();
      await code.scrollIntoViewIfNeeded();
    },
  ],
  empty: [gallery, (p) => p.fill("#search", "zzzz")],
  mono: [gallery, (p) => p.locator("#mono").click()],
  failed: [
    gallery,
    async (p) => {
      await p.route("**/browse/solid/", (route) => route.abort());
      await p.selectOption("#family-filter", "solid");
      await p.locator("#error button").waitFor();
    },
  ],
  compare: [
    "",
    async (p) => {
      await p.locator(".tile:visible").nth(2).click();
      await p.locator("#quick .choice").first().waitFor();
    },
  ],
  subject: [
    "concept/",
    async (p) => {
      await p.selectOption("#subject", "camera");
      await p.waitForTimeout(200);
    },
  ],
  recipe: [
    "guide/",
    async (p) => {
      await p.selectOption("[data-choice=recipe]", "prism");
      await p.waitForTimeout(60);
    },
    full,
  ],
  tree: ["guide/", (p) => p.locator(".tree summary").first().click(), full],
  nojs: [gallery, null, { js: false }],
};
const jobs = [];
for (const [width, height] of [
  [320, 640],
  [390, 844],
  [921, 900],
  [1280, 800],
])
  for (const lang of ["en", "ja"])
    for (const theme of ["light", "dark"])
      for (const name of Object.keys(states))
        jobs.push({ width, height, lang, theme, name });
const total = jobs.length;
const failed = [];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    const browser = await playwright[engine].launch();
    while (jobs.length) {
      const { width, height, lang, theme, name } = jobs.shift();
      const [path, act, options = {}] = states[name];
      const js = options.js !== false;
      const context = await browser.newContext({
        viewport: { width, height },
        colorScheme: theme,
        reducedMotion: "reduce",
        javaScriptEnabled: js,
      });
      const page = await context.newPage();
      page.setDefaultTimeout(6000);
      const file = [name, lang, theme, width].join("-");
      try {
        await page.goto(base + (lang === "ja" ? "ja/" : "") + path);
        if (js)
          await page.evaluate(async () => void (await document.fonts.ready));
        if (act) await act(page);
        await page.mouse.move(0, 0);
        await page.waitForTimeout(60);
        await page.screenshot({
          path: out + "/" + file + ".jpg",
          type: "jpeg",
          quality: 80,
          animations: "disabled",
          fullPage: !!options.fullPage,
        });
        const wide = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (wide > 0) console.log("PROBE wider than the screen", file, wide);
      } catch (error) {
        failed.push(file);
        console.log("PROBE no picture", file, error.message.split("\n")[0]);
      }
      await context.close();
    }
    await browser.close();
  }),
);
console.log("PROBE pictures", engine, total - failed.length, "of", total);
server.close();
