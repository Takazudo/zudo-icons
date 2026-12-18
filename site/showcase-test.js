import assert from "node:assert/strict";

export async function checkShowcase(browser, mount) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const requests = [];
  page.on("request", (req) => requests.push(new URL(req.url()).pathname));
  for (const prefix of ["", "ja/"]) {
    await page.goto(mount + prefix);
    const subject = page.locator("#subject");
    const rocket = page.locator(
      ".mosaic [data-preview=rocket][data-style=solid]",
    );
    assert(await rocket.isVisible());
    assert.equal(await page.locator(".comparison a").count(), 10);
    assert.equal(await page.locator(".families article").count(), 10);
    assert.equal(
      await page
        .locator("footer a", { hasText: "@Takazudo" })
        .getAttribute("href"),
      "https://x.com/Takazudo",
    );
    await rocket.press("Enter");
    await page.locator("#quick[open]").waitFor();
    await page.keyboard.press("Escape");
    assert(await rocket.evaluate((el) => el === document.activeElement));
    await rocket.click();
    await page.locator("#quick .primary").click();
    await page.waitForURL(mount + prefix + "browse/solid/#icon-rocket");
    await page.locator("#icon-rocket:visible").waitFor();
    await page.goBack();
    await subject.selectOption("headphones");
    await page
      .locator(".comparison [data-preview=headphones][data-style=pixel]")
      .click();
    await page.locator("#quick select").selectOption("folded");
    await page
      .locator('#quick a[href="browse/folded/#icon-headphones"]')
      .waitFor();
    await page.keyboard.press("Escape");
    const before = await page.locator(".tile").first().getAttribute("href");
    await page.locator("#shuffle").click();
    assert.notEqual(
      await page.locator(".tile").first().getAttribute("href"),
      before,
    );
    await page.goto(mount + prefix + "browse/pixel/#icon-headphones");
    await page.locator("#category").selectOption("media");
    await page.locator("#mono").check();
    assert.equal(new URL(page.url()).hash, "#icon-headphones");
    await page.setViewportSize({ width: 920, height: 960 });
    await page.locator(".inline-detail #icon-headphones:visible").waitFor();
    await page.setViewportSize({ width: 921, height: 960 });
    await page.locator(".layout > #details #icon-headphones:visible").waitFor();
    await page.locator("#category").selectOption("writing");
    assert.equal(new URL(page.url()).hash, "");
    await page.locator("#clear").click();
    await page.waitForFunction(
      () =>
        document.querySelectorAll("li[data-terms]:not([hidden])").length ===
        240,
    );
    await page.setViewportSize({ width: 1440, height: 960 });
  }
  const assets = new Set(
    requests
      .filter((p) => p.includes("/compare/"))
      .map((p) => p.split("/").pop()),
  );
  assert.deepEqual([...assets], ["headphones.json"]);
  await page.close();
}
