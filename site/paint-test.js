import assert from "node:assert/strict";

// Measure the missing sector of the painted ring. Rotating a solid circle
// changes antialiasing pixels too, but leaves its center of mass stationary.
async function ring(page) {
  const bytes = await page.screenshot({
    clip: { x: 171, y: 398, width: 48, height: 48 },
  });
  return page.evaluate(async (png) => {
    const image = await createImageBitmap(
      new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]),
    );
    const context = new OffscreenCanvas(48, 48).getContext("2d");
    context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, 48, 48).data;
    let x = 0,
      y = 0,
      n = 0;
    for (let i = 0; i < 48 * 48; i++) {
      if (pixels[i * 4] > 100) continue;
      x += (i % 48) - 23.5;
      y += Math.floor(i / 48) - 23.5;
      n++;
    }
    return [x / n, y / n];
  }, bytes.toString("base64"));
}

export async function checkPaint(browser, base) {
  for (const motion of ["no-preference", "reduce"]) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      forcedColors: "active",
      colorScheme: "light",
      reducedMotion: motion,
    });
    try {
      await p.goto(base);
      let release;
      const held = new Promise((resolve) => (release = resolve));
      await p.route(base + "guide/", async (route) => {
        await held;
        await route.continue();
      });
      await p.locator(".nav a").nth(1).press("Enter");
      await p.waitForFunction(
        () =>
          getComputedStyle(document.querySelector(".route-loader")).opacity ===
          "1",
      );
      const samples = [];
      for (let i = 0; i < 5; i++) {
        samples.push(await ring(p));
        await p.waitForTimeout(70);
      }
      release();
      await p.waitForSelector(".reader");
      const travel = Math.max(
        ...samples.map(([x, y]) =>
          Math.hypot(x - samples[0][0], y - samples[0][1]),
        ),
      );
      if (motion === "reduce") assert.equal(travel, 0);
      else assert(travel > 4, JSON.stringify(samples));
    } finally {
      await p.close();
    }
  }
  const desktop = {
    viewport: { width: 1440, height: 900 },
    colorScheme: "dark",
  };
  const reference = await browser.newPage(desktop);
  const p = await browser.newPage(desktop);
  try {
    await p.goto(base + "browse/fine-line/");
    await p.evaluate(() => {
      window.paints = [];
      document.addEventListener("zfb:before-swap", (e) => {
        const old = document.querySelector("main");
        window.paints.push(
          e.viewTransition.ready.then(
            () => "snapshots",
            (err) => err.name,
          ),
        );
        document.addEventListener(
          "zfb:after-swap",
          () => {
            const incoming =
              document.querySelector(".reader") ||
              document.querySelector("main");
            const animation = incoming
              .getAnimations()
              .find((a) => a.animationName === "route-arrive");
            window.frame = { removed: !old.isConnected, animation };
            animation?.pause();
          },
          { once: true },
        );
      });
    });
    for (const [selector, path] of [
      ['.nav a[href$="/concept/"]', "concept/"],
      ['.nav a[href$="/guide/"]', "guide/"],
      ['a[href$="/guide/appearance/"]:visible', "guide/appearance/"],
      ['a[href$="/guide/using-icons/"]:visible', "guide/using-icons/"],
    ]) {
      await p.evaluate(() => (window.frame = null));
      // Exercise a slow sidebar request after a fast header navigation.
      const slow = path === "guide/using-icons/";
      let release;
      if (slow) {
        const held = new Promise((resolve) => (release = resolve));
        await p.route(
          base + path,
          async (route) => {
            await held;
            await route.fallback();
          },
          { times: 1 },
        );
      }
      await p.locator(selector).first().press("Enter");
      if (slow) {
        await p.waitForFunction(
          () =>
            getComputedStyle(document.querySelector(".route-loader"))
              .opacity === "1",
        );
        release();
      }
      await p.waitForURL(base + path);
      await p.waitForFunction(() => window.frame);
      assert.equal(await p.evaluate(() => paints.at(-1)), "AbortError", path);
      assert(await p.evaluate(() => frame.removed));
      // Match compositing and glyph rasterization against an independent
      // direct load with no outgoing document. Compare every sampled frame.
      await reference.goto(base + path);
      await reference.evaluate(async () => {
        await document.fonts.ready;
        const target =
          document.querySelector(".reader") || document.querySelector("main");
        target.classList.add("route-arrive");
        const animation = target
          .getAnimations()
          .find((a) => a.animationName === "route-arrive");
        animation.pause();
        window.frame = { animation };
      });
      const frames = [];
      const times = [0, 16.67, 33.33, 50, 66.67, 150, 250, 300];
      const positions = [];
      for (const t of times) {
        for (const page of [p, reference]) {
          const sample = await page.evaluate(async (time) => {
            frame.animation.currentTime = time;
            await new Promise(requestAnimationFrame);
            return {
              y: document.querySelector("main h1").getBoundingClientRect().y,
              overlay: getComputedStyle(document.querySelector(".route-loader"))
                .opacity,
              opacity: +getComputedStyle(frame.animation.effect.target).opacity,
            };
          }, t);
          assert.equal(sample.overlay, "0");
          assert(sample.opacity >= 0.15 && sample.opacity <= 1);
          if (page === p) positions.push(sample.y);
          frames.push(
            (await page.locator("main h1").first().screenshot()).toString(
              "base64",
            ),
          );
        }
      }
      await p.evaluate(() => frame.animation.finish());
      const { ghostPixels, peaks } = await p.evaluate(async (frames) => {
        const samples = [];
        for (const png of frames) {
          const bitmap = await createImageBitmap(
            new Blob([Uint8Array.from(atob(png), (c) => c.charCodeAt(0))]),
          );
          const { width, height } = bitmap;
          const ctx = new OffscreenCanvas(width, height).getContext("2d");
          ctx.drawImage(bitmap, 0, 0);
          samples.push(ctx.getImageData(0, 0, width, height).data);
        }
        const peaks = [];
        const ghostPixels = samples
          .filter((_, i) => i % 2 === 0)
          .map((frame, index) => {
            const final = samples[index * 2 + 1];
            if (frame.length !== final.length)
              throw Error("Heading dimensions changed");
            let count = 0,
              peak = 0;
            for (let i = 0; i < final.length; i += 4) {
              if (final[i] < 65 && frame[i] > 125) count++;
              peak = Math.max(peak, frame[i]);
            }
            peaks.push(peak);
            return count;
          });
        return { ghostPixels, peaks };
      }, frames);
      assert.deepEqual(
        ghostPixels,
        times.map(() => 0),
        path,
      );
      // A barely visible 92–100% fade passes the overlap check. Require
      // actual sRGB text contrast growth and zudo-doc's 12px ease-out.
      assert(
        peaks[0] > 40 &&
          peaks[4] > peaks[0] + 35 &&
          peaks[5] > peaks[4] + 25 &&
          peaks[7] > peaks[0] + 120,
        path + " " + peaks,
      );
      assert(
        Math.abs(positions[7] - positions[0] - 12) < 0.5,
        path + " " + positions,
      );
      assert(
        positions[5] - positions[0] > 7 && positions[5] - positions[0] < 9,
      );
      assert(positions[6] < positions[7]);
      if (path === "guide/appearance/") {
        assert.equal(await p.locator("#theme").count(), 1);
        assert(
          await p.locator("h2#theme").evaluate((el) => {
            const r = document.createRange();
            r.selectNodeContents(el);
            return r.getClientRects().length === 1 && el.clientWidth > 300;
          }),
        );
      }
    }
  } finally {
    await reference.close();
    await p.close();
  }
}
