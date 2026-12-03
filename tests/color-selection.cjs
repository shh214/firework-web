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
        window.selectionSampleDone = false;
        const started = performance.now();
        const sample = () => {
          const mix = Number(gallery.style.getPropertyValue("--grid-mix"));
          const opacity = Number(gallery.style.getPropertyValue("--gallery-opacity"));
          const positions = [...gallery.querySelectorAll(".color-burst")].map(burst => {
            const box = burst.getBoundingClientRect(), slot = burst.parentElement;
            const row = slot.getBoundingClientRect();
            return { x: box.x + box.width / 2, y: box.y + box.height / 2, width: box.width,
              sourceX: row.x + row.width / 2 + parseFloat(slot.style.getPropertyValue("--grid-x")),
              sourceY: row.y + row.height / 2 + parseFloat(slot.style.getPropertyValue("--grid-y")),
              opacity: Number(getComputedStyle(burst).opacity) };
          });
          selectionFrames.push({ time: performance.now() - started, mix, opacity, positions, inert: gallery.inert });
          if (gallery.inert || opacity !== 1) requestAnimationFrame(sample);
          else selectionSampleDone = true;
        };
        sample();
        window.dispatchEvent(new WheelEvent("wheel", { deltaY: 140, cancelable: true }));
      });
    }
    async function settled() {
      await page.waitForFunction(() => !document.querySelector(".color-gallery").inert);
      assert.equal(await page.locator("#color-explanation").getAttribute("data-mode"), "explore");
    }
    for (const reduced of [false, true]) {
      await openMatrix(reduced ? "reduce" : "no-preference");
      await observeSelection();
      // Input cannot skip the zoom or flight; releasing the gesture still completes both.
      await page.evaluate(async () => {
        for (let i = 0; i < 10; i++) {
          window.dispatchEvent(new WheelEvent("wheel", { deltaY: 700, cancelable: true }));
          await new Promise(resolve => setTimeout(resolve, 80));
        }
      });
      await settled();
      await page.waitForFunction(() => selectionSampleDone);
      const frames = await page.evaluate(() => selectionFrames);
      const finished = frames.at(-1);
      assert.ok(finished.time >= 950 && finished.time < 1200, "Zoom and flight finish in one second without an intervening pause");
      const zoomFrames = frames.filter(frame => frame.time <= 480);
      for (const frame of zoomFrames) {
        assert.ok(frame.positions.every(point => Math.abs(point.x - point.sourceX) < .1 && Math.abs(point.y - point.sourceY) < .1),
          "Every selected image stays centered on its original grid cell during the zoom");
        assert.ok(frame.positions.every(point => point.opacity === 1), "All seven selected images are highlighted equally");
      }
      if (!reduced) {
        const departure = frames.find(frame => frame.mix < 1);
        assert.ok(departure.time >= 480 && departure.time < 600, "The flight starts immediately after the half-second zoom");
        assert.ok(finished.time - departure.time >= 450 && finished.time - departure.time < 600,
          "Movement to the row takes half a second");
        for (let i = 0; i < 7; i++) {
          const initial = frames[0].positions[i].width, large = departure.positions[i].width;
          const intermediate = zoomFrames.filter(frame => frame.positions[i].width > initial + (large - initial) * .15
            && frame.positions[i].width < initial + (large - initial) * .85);
          assert.ok(intermediate.length >= 5, "Each image visibly grows through multiple intermediate sizes");
          assert.ok(large > initial * 2, "The zoom starts small and ends noticeably larger");
          assert.ok(zoomFrames.every((frame, index) => index === 0 || frame.positions[i].width >= zoomFrames[index - 1].positions[i].width),
            "Zoom grows continuously without snapping backward");
        }
      }
      assert.ok(finished.mix === 0 && !finished.inert, "The gallery finishes at the color row");
      if (process.env.FIREWORK_SCREENSHOTS && !reduced) await page.screenshot({
        path: path.join(process.env.FIREWORK_SCREENSHOTS, "color-selection-row.png") });
      // Returning to the matrix can interrupt the forward animation.
      await page.keyboard.press("PageUp");
      await page.waitForFunction(() => document.getElementById("cities").style.opacity === "1");
      checks.push((reduced ? "Reduced motion" : "Normal motion") + ": half-second source reveal followed by half-second movement; reverse restores grid");
    }

    await openMatrix();
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(250);
    await page.keyboard.press("PageUp");
    await page.waitForFunction(() => document.getElementById("cities").style.opacity === "1");
    await page.waitForTimeout(2200);
    assert.equal(await gallery.evaluate(el => el.style.getPropertyValue("--gallery-opacity")), "0");
    assert.equal(await page.locator("#scene-guide").getAttribute("data-scene"), "matrix");
    checks.push("Reversing during the zoom cancels the flight without a stale transition");

    await page.waitForTimeout(550);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(150);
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
