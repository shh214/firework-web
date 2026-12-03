// Serve the repository, then run with Playwright. Optional: FIREWORK_URL, CHROME_PATH, FIREWORK_SCREENSHOTS.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const base = process.env.FIREWORK_URL || "http://127.0.0.1:8001/us-fireworks-scroll-three/";

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ["--enable-unsafe-swiftshader"] });
  const errors = [], failed = [], checks = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => { if (response.status() >= 400) failed.push(response.url()); });
    const gallery = page.locator(".color-gallery");
    async function openMatrix(reducedMotion = "no-preference") {
      await page.emulateMedia({ reducedMotion });
      await page.goto(base + "?scene=sphere", { waitUntil: "networkidle" });
      await page.waitForFunction(() => document.getElementById("cloud").classList.contains("rotatable"));
      await page.waitForFunction(() => !document.getElementById("site-header").inert);
      await page.waitForTimeout(550);
      await page.keyboard.press("PageDown");
      await page.waitForFunction(() => document.getElementById("cities").style.opacity === "1");
      await page.waitForTimeout(550);
    }
    async function observeSelection() {
      await page.evaluate(() => {
        const gallery = document.querySelector(".color-gallery");
        window.selectionFrames = [];
        const started = performance.now();
        const sample = () => {
          const mix = Number(gallery.style.getPropertyValue("--grid-mix"));
          const opacity = Number(gallery.style.getPropertyValue("--gallery-opacity"));
          const positions = [...gallery.querySelectorAll(".color-burst")].map(burst => {
            const box = burst.getBoundingClientRect(), slot = burst.parentElement;
            const row = slot.getBoundingClientRect();
            return { x: box.x + box.width / 2, y: box.y + box.height / 2,
              sourceX: row.x + row.width / 2 + parseFloat(slot.style.getPropertyValue("--grid-x")),
              sourceY: row.y + row.height / 2 + parseFloat(slot.style.getPropertyValue("--grid-y")),
              opacity: Number(getComputedStyle(burst).opacity) };
          });
          selectionFrames.push({ time: performance.now() - started, mix, opacity, positions, inert: gallery.inert });
          if (gallery.inert || opacity !== 1) requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
    }
    async function settled() {
      await page.waitForFunction(() => !document.querySelector(".color-gallery").inert);
      assert.equal(await page.locator("#color-explanation").getAttribute("data-mode"), "explore");
    }
    for (const reduced of [false, true]) {
      await openMatrix(reduced ? "reduce" : "no-preference");
      await page.keyboard.press("PageDown");
      await observeSelection();
      await page.waitForFunction(() => document.querySelector(".color-gallery").style.getPropertyValue("--gallery-opacity") === "1");
      if (process.env.FIREWORK_SCREENSHOTS) await page.screenshot({
        path: path.join(process.env.FIREWORK_SCREENSHOTS, "color-selection-hold" + (reduced ? "-reduced" : "") + ".png") });
      // Downward input during the hold is discarded; releasing the gesture still completes the flight.
      await page.evaluate(async () => {
        for (let i = 0; i < 10; i++) {
          window.dispatchEvent(new WheelEvent("wheel", { deltaY: 700, cancelable: true }));
          await new Promise(resolve => setTimeout(resolve, 80));
        }
      });
      assert.equal(await gallery.evaluate(el => el.style.getPropertyValue("--grid-mix")), "1");
      await settled();
      const frames = await page.evaluate(() => selectionFrames);
      const hold = frames.find(frame => frame.opacity === 1 && frame.mix === 1);
      const departure = frames.find(frame => frame.time > hold.time && (frame.mix < 1 || frame.opacity < 1));
      assert.ok(departure.time - hold.time >= 1950, "The fully visible selection stays at its source for two seconds");
      assert.ok(departure.time - hold.time < 2300, "The flight begins automatically after the hold");
      for (const frame of frames.filter(frame => frame.time >= hold.time && frame.time < departure.time)) {
        assert.ok(frame.positions.every(point => Math.abs(point.x - point.sourceX) < .1 && Math.abs(point.y - point.sourceY) < .1),
          "Every selected image stays centered on its original grid cell during the hold");
        assert.ok(frame.positions.every(point => point.opacity === 1), "All seven selected images are highlighted equally");
      }
      assert.ok(frames.at(-1).mix === 0 && !frames.at(-1).inert, "The gallery finishes at the color row");
      if (process.env.FIREWORK_SCREENSHOTS && !reduced) await page.screenshot({
        path: path.join(process.env.FIREWORK_SCREENSHOTS, "color-selection-row.png") });
      // Returning to the matrix does not require the forward hold.
      await page.keyboard.press("PageUp");
      await page.waitForFunction(() => document.getElementById("cities").style.opacity === "1");
      checks.push((reduced ? "Reduced motion" : "Normal motion") + ": source positions held for two seconds, then row completes without more input; reverse restores grid");
    }

    await openMatrix();
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(500);
    await page.keyboard.press("PageUp");
    await page.waitForFunction(() => document.getElementById("cities").style.opacity === "1");
    await page.waitForTimeout(2200);
    assert.equal(await gallery.evaluate(el => el.style.getPropertyValue("--gallery-opacity")), "0");
    assert.equal(await page.locator("#scene-guide").getAttribute("data-scene"), "matrix");
    checks.push("Reversing during the hold cancels the delayed flight without a stale transition");

    await page.waitForTimeout(550);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(450);
    await page.setViewportSize({ width: 390, height: 844 });
    const aligned = await gallery.evaluate(el => [...el.querySelectorAll(".color-burst")].every(burst => {
      const box = burst.getBoundingClientRect(), slot = burst.parentElement, row = slot.getBoundingClientRect();
      return Math.abs(box.x + box.width / 2 - row.x - row.width / 2 - parseFloat(slot.style.getPropertyValue("--grid-x"))) < .1;
    }));
    assert.equal(aligned, true);
    await settled();
    await page.waitForTimeout(550);
    await page.keyboard.press("PageDown");
    await page.waitForFunction(() => !document.getElementById("axis").inert);
    checks.push("Resize retains source alignment; the completed color scene can advance to cities");
    assert.deepEqual(errors, []);
    assert.deepEqual(failed, []);
    console.log(JSON.stringify({ checks, errors, failed }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
