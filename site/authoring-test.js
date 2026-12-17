import assert from "node:assert/strict";
import recipes from "./recipes.js";

export async function checkAuthoring(browser, mount) {
  const route = "guide/creating-icons/";
  const plain = await browser.newPage({ javaScriptEnabled: false });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.context().grantPermissions(["clipboard-write", "clipboard-read"]);
  for (const prefix of ["", "ja/"]) {
    const lang = prefix ? "ja" : "en";
    const url = mount + prefix + route;
    for (const from of [
      "guide/",
      "guide/folded/",
      "guide/off/",
      "credits/",
      "browse/rounded/",
    ]) {
      await plain.goto(mount + prefix + from);
      assert.equal(
        await plain
          .locator('main a[href$="guide/creating-icons/"]')
          .evaluate((a) => a.href),
        url,
      );
    }
    await plain.locator('main a[href$="guide/creating-icons/"]').click();
    assert.equal(plain.url(), url);
    assert.equal(
      await plain.locator("link[rel=canonical]").getAttribute("href"),
      "https://zudo-icons.zudolab.dev/" + prefix + route,
    );
    assert.deepEqual(await plain.locator(".prompt pre").allTextContents(), [
      recipes[lang].prompt,
      ...recipes.families.map((f) => f[lang].prompt),
    ]);
    assert.equal(await plain.locator("[data-copy]:visible").count(), 0);
    await page.goto(mount + prefix + "guide/");
    await page.locator('main a[href$="guide/creating-icons/"]').click();
    await page.waitForURL(url);
    const links = page.locator(".authoring nav a:visible");
    await links.first().waitFor();
    assert.deepEqual(
      await links.evaluateAll((nodes) => nodes.map((a) => a.hash)),
      recipes.families.map((f) => "#" + f.id),
    );
    await links.last().click();
    await page.waitForURL(url + "#prism");
    await page.waitForFunction(() => {
      const heading = document
        .querySelector("#prism h3")
        .getBoundingClientRect();
      return (
        heading.top >=
          document.querySelector("header").getBoundingClientRect().bottom &&
        heading.bottom <= innerHeight
      );
    });
    const prompt = page.locator(".prompt").last();
    await prompt.locator("summary").press("Enter");
    const source = recipes.families.at(-1)[lang].prompt;
    await prompt.locator("button").click();
    await prompt
      .locator("[role=status]")
      .filter({ hasText: prefix ? "コピーしました" : "Copied" })
      .waitFor();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      source,
    );
    await page.evaluate(() =>
      Object.defineProperty(navigator, "clipboard", { value: undefined }),
    );
    await prompt.locator("button").click();
    assert.equal(
      await prompt.locator("[role=status]").textContent(),
      prefix ? "選択してコピー" : "Select and copy",
    );
    assert.equal(await page.evaluate(() => getSelection().toString()), source);
    await page.locator("#locale").click();
    await page.waitForURL(mount + (prefix ? "" : "ja/") + route);
    await page
      .locator(prefix ? "html[lang=en] article" : "html[lang=ja] article")
      .first()
      .waitFor();
  }
  await page.close();
  await plain.close();
}
