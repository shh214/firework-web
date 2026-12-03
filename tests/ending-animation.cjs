// Serve the repository, then run with Playwright installed. Optional: FIREWORK_URL, CHROME_PATH, FIREWORK_SCREENSHOTS.
const assert = require("node:assert/strict");
const path = require("node:path");
const { chromium } = require("playwright");
const base = process.env.FIREWORK_URL || "http://127.0.0.1:8001/us-fireworks-scroll-three/";

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ["--enable-unsafe-swiftshader"] });
  const errors = [], failed = [], checks = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => { if (response.status() >= 400) failed.push(response.url()); });
    const wheel = deltaY => page.evaluate(deltaY => {
      window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
    }, deltaY);
    async function open(scene = "finale") {
      await page.goto(base + "?scene=" + scene, { waitUntil: "networkidle" });
      await page.waitForFunction(() => document.querySelectorAll(".city-axis-city").length === 9);
      assert.equal(await page.locator("#failure").isVisible(), false);
      await page.waitForTimeout(550);
      await page.evaluate(() => {
        window.endingTiming = {};
        const overlay = document.getElementById("ending-transition"), spark = document.querySelector(".origin-glow");
        const observer = new MutationObserver(() => {
          if (!overlay.hidden) endingTiming.started = true;
          if (endingTiming.started && overlay.hidden && !spark.inert && !endingTiming.shownAt) {
            endingTiming.shownAt = performance.now();
          }
          if (endingTiming.shownAt && spark.inert && !endingTiming.burstAt) endingTiming.burstAt = performance.now();
        });
        observer.observe(overlay, { attributes: true, attributeFilter: ["hidden"] });
        observer.observe(spark, { attributes: true, attributeFilter: ["inert"] });
      });
    }
    async function atOpening() {
      await page.waitForFunction(() => document.getElementById("scene-guide").dataset.scene === "opening"
        && document.getElementById("ending-transition").hidden);
      assert.equal(await page.evaluate(() => scrollY), 0);
      assert.equal(await page.locator(".origin-glow").evaluate(el => el.inert), false);
      assert.equal(await page.locator("main").evaluate(el => el.inert), false);
      assert.equal(await page.locator("#main-story-finale").isHidden(), true);
      assert.equal(await page.locator("#next-act").isHidden(), true);
      assert.equal(await page.evaluate(() => new URL(location.href).searchParams.has("scene")), false);
    }
    async function noReverse() {
      await page.evaluate(() => {
        for (let i = 0; i < 12; i++) window.dispatchEvent(new WheelEvent("wheel", { deltaY: -200, cancelable: true }));
        window.dispatchEvent(new KeyboardEvent("keydown", { key: "PageUp", cancelable: true }));
        const dispatch = (type, y) => window.dispatchEvent(new TouchEvent(type, {
          touches: type === "touchend" ? [] : [new Touch({ identifier: 1, target: document.body, clientX: 100, clientY: y })],
          cancelable: true,
        }));
        dispatch("touchstart", 100);
        dispatch("touchmove", 350);
        dispatch("touchend", 350);
      });
      await atOpening();
    }
    async function automaticBurst() {
      await page.waitForFunction(() => endingTiming.burstAt);
      const delay = await page.evaluate(() => endingTiming.burstAt - endingTiming.shownAt);
      assert.ok(delay >= 950 && delay < 1400, `Opening bursts after one second without a scroll (${delay}ms)`);
      await page.waitForFunction(() => document.getElementById("cloud").classList.contains("rotatable"));
      await page.waitForTimeout(550);
      assert.equal(await page.locator("#cloud").evaluate(el => el.classList.contains("rotatable")), true,
        "Automatic replay stops at the fully formed globe");
    }
    async function screenshot(name) {
      if (process.env.FIREWORK_SCREENSHOTS) await page.screenshot({ path: path.join(process.env.FIREWORK_SCREENSHOTS, name + ".png") });
    }

    await open();
    await screenshot("ending-before");
    const timeOrigin = await page.evaluate(() => performance.timeOrigin);
    // Record real canvas geometry through convergence and trigger input during the return.
    await page.evaluate(() => {
      const canvas = document.getElementById("ending-transition"), ctx = canvas.getContext("2d");
      const fillRect = ctx.fillRect, arc = ctx.arc;
      window.endingFrames = [];
      let sample;
      ctx.fillRect = function (...args) {
        sample = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity, count: 0 };
        endingFrames.push(sample);
        return fillRect.apply(this, args);
      };
      ctx.arc = function (x, y, ...args) {
        sample.minX = Math.min(sample.minX, x); sample.maxX = Math.max(sample.maxX, x);
        sample.minY = Math.min(sample.minY, y); sample.maxY = Math.max(sample.maxY, y);
        sample.count++;
        return arc.call(this, x, y, ...args);
      };
      window.endingHoldBlocked = null;
      const watch = () => {
        if (!canvas.hidden || document.getElementById("scene-guide").dataset.scene !== "opening") {
          requestAnimationFrame(watch);
        } else {
          window.dispatchEvent(new WheelEvent("wheel", { deltaY: 700, cancelable: true }));
          requestAnimationFrame(() => { endingHoldBlocked = !document.querySelector(".origin-glow").inert; });
        }
      };
      requestAnimationFrame(watch);
    });
    await wheel(48);
    await page.locator("#ending-transition").waitFor({ state: "visible" });
    await page.waitForTimeout(700);
    await screenshot("ending-gathering");
    await wheel(-700);
    await wheel(700);
    await page.keyboard.press("PageUp");
    await atOpening();
    await page.waitForFunction(() => endingHoldBlocked !== null);
    assert.equal(await page.evaluate(() => endingHoldBlocked), true, "Returned spark has its own reading pause");
    const geometry = await page.evaluate(() => {
      const first = endingFrames[0], last = endingFrames.at(-1);
      const spark = document.querySelector(".origin-glow").getBoundingClientRect();
      return { first, last, x: spark.x + spark.width / 2, y: spark.y + spark.height / 2,
        hasIntermediate: endingFrames.some(frame => frame.maxX - frame.minX > 20 && frame.maxX - frame.minX < 500) };
    });
    assert.ok(geometry.first.count > 100 && geometry.first.maxX - geometry.first.minX > 500);
    assert.ok(geometry.hasIntermediate, "The dots move through intermediate positions");
    assert.equal(geometry.last.count, geometry.first.count, "All visible dots reach the convergence point");
    assert.ok(geometry.last.maxX - geometry.last.minX < .001 && geometry.last.maxY - geometry.last.minY < .001);
    assert.ok(Math.abs(geometry.last.minX - geometry.x) < .5 && Math.abs(geometry.last.minY - geometry.y) < .5,
      "Dots overlap at the real opening spark");
    assert.equal(await page.evaluate(() => performance.timeOrigin), timeOrigin, "Return does not reload the page");
    await noReverse();
    await screenshot("ending-opening");
    await automaticBurst();
    checks.push("Main finale gathers all dots into the exact spark position, blocks upward return, and automatically bursts after one second");

    // City route, reduced motion, and a touch gesture on a narrow viewport.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    await open("viewpoints&city=Boston");
    await page.keyboard.press("PageDown");
    await page.waitForFunction(() => document.getElementById("city-soundtrack").currentTime > .05);
    await page.waitForFunction(() => !document.getElementById("city-water-finale").inert);
    await wheel(700);
    assert.equal(await page.locator("#ending-transition").isHidden(), true, "The finale gets its reading pause");
    await page.waitForTimeout(550);
    await page.evaluate(() => {
      const touch = y => new Touch({ identifier: 2, target: document.body, clientX: 150, clientY: y });
      window.dispatchEvent(new TouchEvent("touchstart", { touches: [touch(500)], cancelable: true }));
      window.dispatchEvent(new TouchEvent("touchmove", { touches: [touch(400)], cancelable: true }));
    });
    await atOpening();
    await noReverse();
    await screenshot("ending-mobile-opening");
    assert.equal(await page.locator("#city-soundtrack").evaluate(audio => audio.paused && !audio.getAttribute("src")), true,
      "Returning to the opening stops and unloads the city recording");
    await automaticBurst();
    checks.push("City finale also automatically replays on mobile with touch and reduced motion");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await open();
    await wheel(48);
    await page.waitForTimeout(350);
    await page.setViewportSize({ width: 768, height: 900 });
    await atOpening();
    await noReverse();
    // Even a fresh downward gesture during the pause cannot skip the one second.
    await wheel(700);
    await atOpening();
    await automaticBurst();
    checks.push("Resizing during convergence still lands on the opening spark");

    await open();
    await wheel(48);
    await page.waitForTimeout(250);
    await page.locator("#site-home").click();
    await page.locator("#home-fade").waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.getElementById("cloud").classList.contains("rotatable"));
    assert.equal(await page.locator("main").evaluate(el => el.inert), false);
    assert.equal(await page.locator("#ending-transition").isHidden(), true);
    checks.push("Title navigation safely interrupts the ending animation");

    await open();
    await wheel(48);
    await atOpening();
    await page.locator("#site-home").click();
    await page.locator("#home-fade").waitFor({ state: "hidden" });
    await page.waitForTimeout(1100);
    assert.equal(await page.locator("#cloud").evaluate(el => el.classList.contains("rotatable")), true);
    assert.equal(await page.locator("main").evaluate(el => el.inert), false);
    assert.equal(await page.evaluate(() => new URL(location.href).searchParams.get("scene")), "sphere");
    checks.push("Title navigation cancels a pending automatic replay without leaving a stale timer");

    await open("");
    await page.waitForTimeout(1200);
    assert.equal(await page.locator(".origin-glow").evaluate(el => el.inert), false);
    checks.push("Fresh visits still wait for the first scroll; automatic replay applies only to the ending");
    assert.deepEqual(errors, []);
    assert.deepEqual(failed, []);
    console.log(JSON.stringify({ checks, errors, failed }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
