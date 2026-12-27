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
