// Serve the repository first. FIREWORK_URL can override the local preview URL.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = process.env.FIREWORK_URL || "http://127.0.0.1:8001/us-fireworks-scroll-three/";
const assignments = {
  "San Diego": "radial", "St. Louis": "willow", "San Francisco": "radial",
  "Washington, DC": "willow", Seattle: "radial", Boston: "willow",
  "New York City": "radial", Nashville: "willow", Philadelphia: "radial",
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ["--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
  const errors = [], failed = [], checks = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", e => { if (e.type() === "error") errors.push(e.text()); });
    page.on("response", r => { if (r.status() >= 400) failed.push(r.url()); });
    await page.addInitScript(() => {
      window.burstSounds = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.duration > 1) {
          const record = { rate: this.playbackRate.value, visible: document.getElementById("next-act").hidden, ended: false };
          burstSounds.push(record);
          this.addEventListener("ended", () => { record.ended = true; });
        }
        return start.apply(this, args);
      };
    });
    const trails = page.locator("#city-burst-trails");
    const axis = page.locator("#axis");
    async function open(scene) {
      // Old comparison URLs must no longer expose controls or override city styles.
      await page.goto(base + "?scene=" + scene + "&effects=1&burst=spiral", { waitUntil: "networkidle" });
      await page.waitForFunction(() => document.querySelectorAll(".city-axis-city").length === 9);
      assert.equal(await page.locator("#failure").isVisible(), false);
      assert.equal(await page.locator("#burst-preview, [data-burst-style]").count(), 0);
    }
    async function choose(locator, name, audible = true) {
      const count = await page.evaluate(() => burstSounds.length);
      await locator.click();
      await trails.waitFor({ state: "visible" });
      assert.equal(await trails.getAttribute("data-city"), name);
      assert.equal(await trails.getAttribute("data-style"), assignments[name]);
      await trails.waitFor({ state: "hidden" });
      const sounds = await page.evaluate(() => burstSounds);
      assert.equal(sounds.length, count + Number(audible), name + " plays exactly one cue");
      if (audible) {
        assert.ok(Math.abs(sounds.at(-1).rate - (assignments[name] === "willow" ? .92 : 1)) < .001);
        assert.equal(sounds.at(-1).visible, true, "Cue waits until the firework scene is visible");
      }
      assert.equal(await axis.locator("[aria-current]").textContent(), name);
    }

    await open("cities");
    await page.waitForFunction(() => !document.getElementById("axis").inert);
    for (const [index, name] of Object.keys(assignments).entries()) {
      await choose(index === 0 ? page.locator(".city-entry").nth(0) : axis.getByRole("button", { name, exact: true }), name);
    }
    checks.push("All nine city assignments, dot-group entry, city-name buttons, sound, and removed picker");

    await axis.getByRole("button", { name: "Boston", exact: true }).click();
    await page.waitForFunction(() => burstSounds.at(-1)?.rate < 1);
    await axis.getByRole("button", { name: "Seattle", exact: true }).click();
    await page.waitForFunction(() => burstSounds.at(-1).ended);
    await trails.waitFor({ state: "hidden" });
    assert.equal(await trails.getAttribute("data-style"), "radial");
    assert.equal(await page.evaluate(() => burstSounds.at(-1).rate), 1);
    checks.push("Rapid switching cancels the outgoing burst and sound");

    await page.getByRole("button", { name: "Website sound", exact: true }).click();
    await choose(axis.getByRole("button", { name: "Nashville", exact: true }), "Nashville", false);
    await page.getByRole("button", { name: "Website sound", exact: true }).click();
    await page.emulateMedia({ reducedMotion: "reduce" });
    await choose(axis.getByRole("button", { name: "Boston", exact: true }), "Boston");
    await axis.focus();
    await page.keyboard.press("PageDown");
    assert.equal(await page.locator("#next-act").isHidden(), true, "Full burst has its own reading pause");
    await page.waitForTimeout(550);
    for (let step = 0; step < 8; step++) {
      await page.keyboard.press("PageDown");
      await page.waitForTimeout(800);
      if (await page.locator("#city-water-finale").evaluate(el => !el.hidden && !el.inert)) break;
    }
    await page.waitForFunction(() => !document.getElementById("city-water-finale").inert);
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await choose(page.locator("#city-water-finale").getByRole("button", { name: "New York City", exact: true }), "New York City");
    checks.push("Mute, reduced-motion dwell, and water-comparison firework entry");

    await open("finale");
    await page.waitForFunction(() => !document.getElementById("main-story-finale").inert);
    await choose(page.locator("#main-story-finale").getByRole("button", { name: "St. Louis", exact: true }), "St. Louis");
    checks.push("Main comparison uses the assigned Willow effect");

    await page.setViewportSize({ width: 390, height: 844 });
    await choose(axis.getByRole("button", { name: "Philadelphia", exact: true }), "Philadelphia");
    assert.equal(await page.locator("#burst-preview").count(), 0);
    checks.push("Mobile city selection uses the same assignment");
    assert.deepEqual(errors, []);
    assert.deepEqual(failed, []);
    console.log(JSON.stringify({ checks, errors, failed }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
