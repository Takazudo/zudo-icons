import assert from "node:assert/strict";
import { orderedSubjects } from "./order.js";
import { subjects } from "../dist/metadata.js";

const sample = Object.freeze([
  { id: "z", createdDate: null, updatedDate: null },
  { id: "x", createdDate: "2024-02-29", updatedDate: "2024-04-02" },
  { id: "c", createdDate: "2024-02-29", updatedDate: null },
  { id: "y", createdDate: "2024-03-01", updatedDate: "2024-04-02" },
  { id: "a", createdDate: null, updatedDate: "2024-03-31" },
]);
for (const [mode, expected] of [
  ["", "zxcya"],
  ["created-asc", "xcyza"],
  ["created-desc", "yxcza"],
  ["updated-asc", "axyzc"],
  ["updated-desc", "xyazc"],
])
  assert.equal(
    orderedSubjects(sample, mode)
      .map((row) => row.id)
      .join(""),
    expected,
    mode,
  );

export async function checkOrder(page, url) {
  const sort = page.locator("#sort");
  const category = page.locator("#category");
  const visible = page.locator("li[data-terms]:not([hidden]) code");
  const ids = (rows) => rows.map((row) => row.id);
  await page.goto(url + "?sort=invalid");
  await sort.waitFor();
  assert.equal(await sort.inputValue(), "");
  assert(!new URL(page.url()).searchParams.has("sort"));
  assert.equal(await sort.locator("option").count(), 5);
  for (const [field, key] of [
    ["created", "createdDate"],
    ["updated", "updatedDate"],
  ]) {
    for (const direction of ["asc", "desc"]) {
      const mode = field + "-" + direction;
      await sort.selectOption(mode);
      const dates = [...new Set(subjects.map((row) => row[key]))].sort();
      if (direction === "desc") dates.reverse();
      const expected = dates.flatMap((date) =>
        subjects.filter((row) => row[key] === date),
      );
      assert.deepEqual(await visible.allTextContents(), ids(expected));
      assert.equal(new URL(page.url()).searchParams.get("sort"), mode);
    }
  }
  await category.selectOption("directions");
  await page.fill("#search", "arrow");
  const results = await visible.allTextContents();
  assert(results.length > 1);
  await page.locator("#family-filter").selectOption("solid");
  await page.waitForURL((location) => location.pathname.endsWith("/solid/"));
  await page.reload();
  await sort.waitFor();
  assert.equal(await sort.inputValue(), "updated-desc");
  assert.equal(await category.inputValue(), "directions");
  assert.equal(await page.inputValue("#search"), "arrow");
  assert.deepEqual(await visible.allTextContents(), results);
  await page.fill("#search", "no-matching-subject-here");
  await page.click("#clear");
  assert.equal(await sort.inputValue(), "updated-desc");
  await sort.selectOption("");
  assert.deepEqual(await visible.allTextContents(), ids(subjects));
  assert(!new URL(page.url()).searchParams.has("sort"));
  console.log("Gallery subject order passed", url);
}

async function checkControlSizes(page, where) {
  for (const selector of ["#category", "#sort", "#search"]) {
    const [text, room] = await page.locator(selector).evaluate((control) => {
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
    assert(text <= room, `${where} ${selector}: ${text} > ${room}`);
  }
}

// Test the closed native select. Its value and accessible name can still be
// correct when the two direction arrows paint as the same ellipsis.
export async function checkOrderLayout(page, url) {
  await page.goto(url);
  await page.waitForSelector("#gallery.interactive");
  await page.evaluate(() => document.fonts.ready);
  const sort = page.locator("#sort");
  for (const width of [320, 390, 760, 761, 920, 921, 1100, 1101, 1440]) {
    await page.setViewportSize({ width, height: 700 });
    for (const scale of width < 760 ? [100] : [100, 150, 200]) {
      const where = `${url} at ${width}px, ${scale}% text`;
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = size + "%";
        window.scrollTo(0, 0);
      }, scale);
      await checkControlSizes(page, where);
      if (scale > 100) {
        await sort.selectOption("updated-asc");
        const asc = await sort.screenshot();
        await sort.selectOption("updated-desc");
        const desc = await sort.screenshot();
        assert(!asc.equals(desc), where + " hides the direction arrow");
        await sort.selectOption("");
      }
      if (width < 760 || width > 921) continue;
      await page.locator(".results .item").nth(80).focus();
      for (let step = 1; step <= 15; step++) {
        await page.keyboard.press("Shift+Tab");
        const { id, top, edge } = await page.evaluate(() => {
          const row = document.activeElement;
          const edge = Math.max(
            document.querySelector("header").getBoundingClientRect().bottom,
            document.querySelector("#tools").getBoundingClientRect().bottom,
          );
          return { id: row.id, top: row.getBoundingClientRect().top, edge };
        });
        assert(
          top >= edge,
          `${where}: ${id} at ${top} under toolbar at ${edge}`,
        );
        if (step === 15) assert.equal(id, "row-" + subjects[65].id, where);
      }
    }
  }
}
