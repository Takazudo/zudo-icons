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
          .first()
          .evaluate((a) => a.href),
        url,
      );
    }
    await plain
      .locator('main a[href$="guide/creating-icons/"]:visible')
      .first()
      .click();
    assert.equal(plain.url(), url);
    assert.equal(
      await plain.locator("link[rel=canonical]").getAttribute("href"),
      "https://zudo-icons.zudolab.dev/" + prefix + route,
    );
    assert.deepEqual(await plain.locator(".prompt pre").allTextContents(), [
      recipes[lang].prompt,
      ...recipes.families.map((f) => f[lang].prompt),
    ]);
    assert.equal(await plain.locator("[data-doc-copy]:visible").count(), 0);
    assert.equal(await plain.locator(".artStrip a:visible").count(), 2);
    const sample = await plain.locator("#idea").inputValue();
    assert.match(sample, prefix ? /メトロノーム/ : /metronome/);
    assert.equal(
      await plain.locator(".reader h1").textContent(),
      prefix ? "自分のアイコンを作る" : "Make your own icon",
    );
    await page.goto(mount + prefix + "guide/");
    await page.locator(".compactNav summary").click();
    await page.locator('.compactNav a[href$="guide/creating-icons/"]').click();
    await page.waitForURL(url);
    const select = page.locator('select[data-choice="recipe"]');
    const idea = page.locator("#idea");
    const custom = "Test <svg> & 日本語";
    await idea.fill(custom);
    await page.locator(".notes summary").press("Enter");
    await page.locator("#theme-toggle").click();
    await page.locator('#schemes button[value="dark"]').click();
    for (const family of recipes.families) {
      await select.selectOption(family.id);
      assert.equal(new URL(page.url()).searchParams.get("recipe"), family.id);
      assert.equal(await idea.inputValue(), custom);
      assert.deepEqual(
        await page.locator(".artStrip a:visible").allTextContents(),
        family.references.map((r) => r.id),
      );
      const notes = await page.locator(".notes pre:visible").textContent();
      assert(!notes.includes("[subject]"));
      assert(
        notes.includes(family[lang].prompt.split("\n").slice(1).join("\n")),
      );
      for (const { url } of family.references) assert(notes.includes(url));
      await page.locator("[data-copy-idea]").click();
      await page
        .locator(".promptActions [role=status]")
        .filter({ hasText: prefix ? "コピーしました" : "Copied" })
        .waitFor();
      assert.equal(
        await page.evaluate(() => navigator.clipboard.readText()),
        custom + "\n\n" + notes,
      );
    }
    await page.locator(".advanced > summary").click();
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
    await page.locator("[data-copy-idea]").click();
    await page.locator(".manual").waitFor();
    assert.equal(
      await page.evaluate(() => getSelection().toString()),
      custom +
        "\n\n" +
        (await page.locator(".notes pre:visible").textContent()),
    );
    await page.locator("#locale").click();
    await page.locator("#languages a:not([aria-current])").click();
    await page.waitForURL(
      mount + (prefix ? "" : "ja/") + route + "?recipe=prism",
    );
    await page.waitForSelector("html[lang=" + (prefix ? "en" : "ja") + "]");
    assert.equal(await select.inputValue(), "prism");
    assert.equal(await idea.inputValue(), custom);
    await page.locator("[data-reset-idea]").click();
    assert.match(
      await idea.inputValue(),
      prefix ? /metronome/ : /メトロノーム/,
    );
  }
  await page.close();
  await plain.close();
}
