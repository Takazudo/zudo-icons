// Temporary: record what moves the page after a shared icon link.
import * as playwright from "playwright";
import { preview } from "./preview.js";

const engine = process.argv[2];
const server = preview([]).listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = "http://127.0.0.1:" + server.address().port + "/demo/";
const browser = await playwright[engine].launch();
const recenter = `;addEventListener("load", () => requestAnimationFrame(() => document.querySelector(".results .chosen")?.scrollIntoView({ block: "center" })));`;
const variants = {
  asIs: {},
  noMargin: { css: "#gallery .inspector h2{scroll-margin-top:0}" },
  recenterOnLoad: { js: recenter },
  relative: { css: ".inspector{position:relative!important;top:0!important}" },
  noNestedScroll: { css: ".inspector{overflow:visible!important}" },
  recenterOnReady: {
    js: `;addEventListener("DOMContentLoaded", () => requestAnimationFrame(() => document.querySelector(".results .chosen")?.scrollIntoView({ block: "center" })));`,
  },
  withoutFragment: {
    js: `;{ const { href } = location; if (location.hash) { history.replaceState(history.state, "", location.pathname + location.search); addEventListener("load", () => requestAnimationFrame(() => history.replaceState(history.state, "", href))); } }`,
  },
};
for (const [name, { css = "", js = "" }] of Object.entries(variants))
  for (const [width, height] of [
    [1280, 800],
    [1440, 800],
    [390, 844],
  ])
    for (const link of [
      "?icon=git-branch#icon-git-branch",
      "#icon-git-branch",
      "?icon=git-branch",
    ])
      for (let round = 0; round < (name === "asIs" ? 4 : 2); round++) {
        const page = await browser.newPage({ viewport: { width, height } });
        page.setDefaultTimeout(8000);
        for (const [file, more] of [
          ["style.css", css],
          ["client.js", js],
        ])
          if (more)
            await page.route("**/" + file, async (route) => {
              const response = await route.fetch();
              await route.fulfill({
                response,
                body: (await response.text()) + more,
              });
            });
        await page.addInitScript(() => {
          window.notes = [];
          const h2 = () =>
            Math.round(
              document
                .querySelector("#icon-git-branch")
                ?.getBoundingClientRect().top ?? NaN,
            );
          const note = (what) =>
            notes.push(
              `${Math.round(performance.now())} ${what} y=${Math.round(scrollY)} h2=${h2()}`,
            );
          document.addEventListener("DOMContentLoaded", () => note("DCL"));
          addEventListener("load", () => note("load"));
          document.addEventListener("scroll", () => note("scroll"));
          for (const [object, method] of [
            [Element.prototype, "scrollIntoView"],
            [HTMLElement.prototype, "focus"],
            [History.prototype, "replaceState"],
            [window, "scrollTo"],
          ]) {
            const original = object[method];
            object[method] = function (...args) {
              const result = original.apply(this, args);
              note(method);
              return result;
            };
          }
          document.fonts.ready.then(() => note("fonts"));
        });
        try {
          await page.goto(base + "browse/fine-line/" + link);
          const early = await page.evaluate(() => scrollY);
          await page.waitForTimeout(700);
          console.log(
            "PROBE",
            name,
            width,
            link,
            "early",
            Math.round(early),
            JSON.stringify(
              await page.evaluate(() => {
                const top = (selector) =>
                  Math.round(
                    document.querySelector(selector).getBoundingClientRect()
                      .top,
                  );
                return {
                  y: Math.round(scrollY),
                  row: top("#row-git-branch"),
                  bar: top("#tools"),
                  h2: top("#icon-git-branch"),
                  notes: notes.join(" | "),
                };
              }),
            ),
          );
        } catch (error) {
          console.log("PROBE", name, width, link, error.message);
        }
        await page.close();
      }
await browser.close();
server.close();
