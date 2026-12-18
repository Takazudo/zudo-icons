import assert from "node:assert/strict";
import { design } from "../dist/metadata.js";

export async function checkShowcase(browser, mount) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const requests = [];
  page.on("request", (req) => {
    const path = new URL(req.url()).pathname;
    if (path.includes("/compare/")) requests.push(path.split("/").pop());
  });
  const quick = page.locator("#quick[open]");
  const selected = quick.locator('.choice[aria-pressed="true"]');
  async function verify(id, style) {
    await quick.locator(".choice").first().waitFor();
    assert.equal(await quick.locator(".choice > svg").count(), 10);
    assert.equal(await quick.locator("small code").textContent(), id);
    assert.deepEqual(
      await quick
        .locator(".choice")
        .evaluateAll((els) => els.map((el) => el.dataset.style)),
      Object.keys(design.families),
    );
    assert.equal(await selected.getAttribute("data-style"), style);
    assert.deepEqual(
      await quick
        .locator(".sizes svg")
        .evaluateAll((els) =>
          els.map((el) => Number(el.getAttribute("width"))),
        ),
      design.sizes,
    );
    assert.equal(
      await page.evaluate(() => getComputedStyle(document.body).overflow),
      "hidden",
    );
    assert.equal(await quick.evaluate((el) => el.matches(":modal")), true);
  }

  for (const prefix of ["", "ja/"]) {
    await page.setViewportSize({ width: 1440, height: 1000 });
    const base = mount + prefix;
    requests.length = 0;
    await page.goto(base);
    const subject = page.locator("#subject");
    const rocket = page.locator(
      ".mosaic [data-compare=rocket][data-style=solid]",
    );
    assert(await rocket.isVisible());
    assert.equal(await page.locator(".comparison a").count(), 10);
    assert.equal(
      await page
        .locator("footer a", { hasText: "@Takazudo" })
        .getAttribute("href"),
      "https://x.com/Takazudo",
    );
    assert.deepEqual(requests, []);
    await rocket.press("Enter");
    await verify("rocket", "solid");
    await page.keyboard.press("Escape");
    await quick.waitFor({ state: "hidden" });
    await page.waitForFunction(
      () => !new URL(location.href).searchParams.has("compare"),
    );
    assert(await rocket.evaluate((el) => el === document.activeElement));
    await rocket.click();
    await quick.locator("a.btn").click();
    await page.waitForURL(base + "browse/solid/?icon=rocket#icon-rocket");
    await page.waitForSelector("main[data-family=solid]");
    await page.goBack();
    await subject.waitFor();
    if (await quick.isVisible()) {
      await page.keyboard.press("Escape");
      await quick.waitFor({ state: "hidden" });
    }
    await subject.selectOption("headphones");
    await page
      .locator(".comparison [data-compare=headphones][data-style=pixel]")
      .click();
    await verify("headphones", "pixel");
    await quick.locator("[data-style=folded]").click();
    await verify("headphones", "folded");
    assert.equal(
      await quick.locator("a.btn").evaluate((el) => el.href),
      base + "browse/folded/?icon=headphones#icon-headphones",
    );
    await page.mouse.click(1, 1);
    await quick.waitFor({ state: "hidden" });
    assert.deepEqual([...new Set(requests)].sort(), [
      "headphones.json",
      "rocket.json",
    ]);
    const before = await page.locator(".tile").first().getAttribute("href");
    await page.locator("#shuffle").click();
    await page.waitForFunction(
      (href) => document.querySelector(".tile").getAttribute("href") !== href,
      before,
    );
    await page.goto(base + "concept/?subject=synth");
    assert.equal(await page.locator(".chapter").count(), 10);
    await page
      .locator(".comparison [data-compare=synth][data-style=prism]")
      .click();
    await verify("synth", "prism");
    await page.keyboard.press("Escape");
    assert.equal(
      await page.locator("[data-browse-style=prism]").evaluate((el) => el.href),
      base + "browse/prism/?icon=synth#icon-synth",
    );
    for (const [width, height] of [
      [390, 844],
      [320, 740],
    ]) {
      await page.setViewportSize({ width, height });
      await page.goto(base + "?compare=synth&style=rounded");
      await verify("synth", "rounded");
      assert(await quick.evaluate((el) => el.scrollWidth <= el.clientWidth));
      await quick.locator(".seg button").last().click();
      assert.equal(
        await quick.locator(".seg button").last().getAttribute("aria-pressed"),
        "true",
      );
      assert.equal(
        new URL(
          await quick.locator("a.btn").evaluate((el) => el.href),
        ).searchParams.get("mono"),
        "1",
      );
      await quick.locator(".seg button").first().click();
      await quick.locator(".square").click();
      await quick.waitFor({ state: "hidden" });
    }
  }
  await page.close();
}
