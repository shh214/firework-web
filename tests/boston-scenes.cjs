// Run with Playwright installed: node tests/boston-scenes.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const url = pathToFileURL(path.join(__dirname, "../us-fireworks-scroll-three/index.html"));
    await page.goto(url.href);
    const boston = page.getByRole("button", { name: "Boston", exact: true });
    await boston.waitFor({ state: "attached" });
    // Walk through the earlier chapters using the same keyboard entry as a reader.
    for (let step = 0; step < 12 && await page.locator("#axis").evaluate(el => el.inert); step++) {
      await page.keyboard.press("PageDown");
      await page.waitForTimeout(1000);
    }
    await boston.click({ timeout: 5000 });
    await page.waitForTimeout(650);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(700);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const years = page.locator(".boston-year-labels");
    const map = page.locator(".boston-river-map img");
    // Keep scrolling from the city firework through the years and into the river.
    const visibleFor = await years.evaluate(async el => {
      const deadline = performance.now() + 4000;
      let shownAt, lastWheel = -Infinity;
      while (performance.now() < deadline) {
        const now = await new Promise(requestAnimationFrame);
        if (el.style.opacity === "1") shownAt ??= now;
        else if (shownAt !== undefined) return now - shownAt;
        if (now - lastWheel >= 70) {
          window.dispatchEvent(new WheelEvent("wheel", { deltaY: 180, cancelable: true }));
          lastWheel = now;
        }
      }
      return null;
    });
    assert.notEqual(visibleFor, null, "Continuous scrolling should advance past the years");
    assert.ok(visibleFor >= 480, `The years were fully visible for only ${visibleFor} ms`);
    await page.waitForFunction(() => document.querySelector(".boston-river-caption").style.opacity === "1");
    await page.waitForTimeout(140);
    // One reverse spike is insufficient. Six events reach the distance threshold
    // within the forward-only reading interval.
    await page.evaluate(() => {
      for (let i = 0; i < 6; i++) {
        window.dispatchEvent(new WheelEvent("wheel", { deltaY: -200, cancelable: true }));
      }
    });
    await page.waitForFunction(() => document.querySelector(".boston-year-labels").style.opacity === "1");
    assert.equal(await map.evaluate(el => el.style.opacity), "0");
    await page.keyboard.press("PageDown");
    // New wheel input can start during the hold, but only movement after it counts.
    const stayedOnYears = await page.evaluate(async () => {
      const wheel = deltaY => window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
      for (let tick = 0; tick < 9; tick++) {
        wheel(tick < 4 ? 180 : 1);
        await new Promise(resolve => setTimeout(resolve, 80));
      }
      const stayed = document.querySelector(".boston-year-labels").style.opacity === "1"
        && document.querySelector(".boston-river-map img").style.opacity === "0";
      wheel(48);
      return stayed;
    });
    assert.equal(stayedOnYears, true);
    await page.waitForFunction(() => document.querySelector(".boston-river-caption").style.opacity === "1", null, { timeout: 3000 });

    // A single continuous upward scroll must return through the years to the city firework.
    const sawYearsOnReturn = await years.evaluate(async el => {
      const nextAct = document.querySelector("#next-act");
      const deadline = performance.now() + 5000;
      let sawYears = false, lastWheel = -Infinity;
      while (performance.now() < deadline) {
        const now = await new Promise(requestAnimationFrame);
        if (el.style.opacity === "1") sawYears = true;
        if (nextAct.hidden) return sawYears;
        if (now - lastWheel >= 70) {
          window.dispatchEvent(new WheelEvent("wheel", { deltaY: -200, cancelable: true }));
          lastWheel = now;
        }
      }
      return null;
    });
    assert.notEqual(sawYearsOnReturn, null, "Continuous upward scrolling should reach the city firework");
    assert.equal(sawYearsOnReturn, true, "The years should fully display during the return");
    console.log("Boston reading time and continuous scrolling in both directions passed");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
