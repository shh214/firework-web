// Serve the repo, then run with Playwright installed. Optional: FIREWORK_URL and CHROME_PATH.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = process.env.FIREWORK_URL || "http://127.0.0.1:8001/us-fireworks-scroll-three/";

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ["--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
  const errors = [], failed = [], checks = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
    page.on("pageerror", e => errors.push(e.message));
    page.on("response", r => { if (r.status() >= 400) failed.push(r.url()); });
    await page.addInitScript(() => {
      window.musicStarts = 0;
      document.addEventListener("playing", event => {
        if (event.target.id === "background-music") musicStarts++;
      }, true);
    });
    const home = page.locator("#site-home"), axis = page.locator("#axis");
    async function open(scene) {
      await page.goto(base + "?scene=" + scene, { waitUntil: "networkidle" });
      await page.waitForFunction(() => document.querySelectorAll(".city-axis-city").length === 9);
      assert.equal(await page.locator("#failure").isVisible(), false);
    }
    async function headerBounds() {
      const bounds = await page.evaluate(() => {
        const home = document.getElementById("site-home");
        const title = home.getBoundingClientRect(), note = document.getElementById("music-toggle").getBoundingClientRect();
        const tick = document.querySelector(".city-axis-ticks .axis-domain").getBoundingClientRect();
        return { left: title.left, right: title.right, top: title.top, bottom: title.bottom,
          noteLeft: note.left, axisY: tick.y, color: getComputedStyle(home).color,
          scrollWidth: home.scrollWidth, width: title.width };
      });
      assert.ok(bounds.left >= 0 && bounds.top >= 0);
      assert.ok(bounds.right + 12 <= bounds.noteLeft, "Title clears the sound button");
      assert.ok(bounds.axisY >= bounds.bottom + 12, "City axis sits below the title");
      assert.ok(bounds.scrollWidth <= bounds.width + 1, "Title text fits its link");
      assert.equal(bounds.color, "rgb(255, 255, 255)");
    }
    async function goHome(checkFade = false) {
      const before = await page.evaluate(() => ({ time: document.getElementById("background-music").currentTime,
        starts: musicStarts, page: performance.timeOrigin }));
      if (checkFade) await page.evaluate(() => {
        window.homeFrames = [];
        const cover = document.getElementById("home-fade");
        document.getElementById("site-home").addEventListener("click", () => {
          const started = performance.now();
          function sample() {
            const home = document.getElementById("site-home"), note = document.getElementById("music-toggle");
            const hit = element => {
              const r = element.getBoundingClientRect();
              return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
            };
            homeFrames.push({ time: performance.now() - started, hidden: cover.hidden,
              phase: cover.dataset.phase, opacity: Number(getComputedStyle(cover).opacity),
              home: hit(home), note: hit(note), scene: new URLSearchParams(location.search).get("scene") });
            if (!cover.hidden) requestAnimationFrame(sample);
            else {
              // Check inside the reading interval, before browser-driver round trips consume it.
              window.dispatchEvent(new WheelEvent("wheel", { deltaY: 700, cancelable: true }));
              requestAnimationFrame(() => {
                window.homeReadingBlocked = document.getElementById("cloud").classList.contains("rotatable");
              });
            }
          }
          requestAnimationFrame(sample);
        }, { once: true });
      });
      await home.click();
      if (checkFade) {
        await page.waitForTimeout(180);
        // A second home click and scrolling cannot restart or skip the fade.
        await home.click();
        await page.mouse.wheel(0, 700);
        await page.keyboard.press("PageDown");
      }
      await page.waitForFunction(() => document.getElementById("cloud").classList.contains("rotatable")
        && document.getElementById("next-act").hidden && document.getElementById("city-burst-trails").hidden);
      await page.locator("#home-fade").waitFor({ state: "hidden" });
      await page.waitForTimeout(150);
      const after = await page.evaluate(() => ({ time: document.getElementById("background-music").currentTime,
        starts: musicStarts, page: performance.timeOrigin, scene: new URLSearchParams(location.search).get("scene"),
        axis: document.getElementById("axis").inert, detail: document.getElementById("photo-detail").open }));
      assert.equal(after.page, before.page, "Home does not reload the page");
      assert.equal(after.starts, before.starts, "Music is not restarted");
      assert.ok(after.time >= before.time);
      assert.equal(after.scene, "sphere");
      assert.equal(after.axis, true);
      assert.equal(after.detail, false);
      assert.equal(await page.locator("main").evaluate(el => el.inert), false);
      if (checkFade) {
        const frames = await page.evaluate(() => homeFrames);
        const toGlobe = frames.find(f => f.phase === "in");
        const finished = frames.find(f => f.hidden);
        assert.ok(toGlobe.time >= 850 && toGlobe.time <= 1300, "Fade to black takes one second");
        assert.ok(finished.time - toGlobe.time >= 850 && finished.time - toGlobe.time <= 1300, "Globe fades in over one second");
        assert.ok(frames.some(f => f.phase === "out" && f.opacity > .2 && f.opacity < .8 && f.scene === "cities"));
        assert.ok(frames.some(f => f.phase === "in" && f.opacity > .2 && f.opacity < .8 && f.scene === "sphere"));
        assert.ok(frames.some(f => f.opacity > .98), "Scene changes through full black");
        assert.ok(frames.every(f => f.home && f.note), "Title and sound control remain above the fade");
      }
    }

    await open("cities");
    await headerBounds();
    assert.equal(await home.textContent(), "FIREWORKS ON THE FOURTH");
    await home.hover();
    assert.equal(await home.evaluate(el => getComputedStyle(el).textDecorationLine), "none");
    await goHome(true);
    // The fully revealed globe gets its reading time before another scene can start.
    assert.equal(await page.evaluate(() => homeReadingBlocked), true);
    await page.waitForTimeout(550);
    await page.mouse.wheel(0, 700);
    await page.waitForFunction(() => !document.getElementById("cloud").classList.contains("rotatable"));
    checks.push("One-second fade out and fade in preserve title/music, ignore repeated input, and allow reading time afterward");

    await open("cities");
    await axis.getByRole("button", { name: "Boston", exact: true }).click();
    await page.waitForTimeout(220);
    await goHome();
    await page.waitForTimeout(2400);
    assert.equal(await page.locator("#cloud").evaluate(el => el.classList.contains("rotatable")), true);
    checks.push("Home cancels a running city burst without a stale completion");

    await open("cities");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await axis.getByRole("button", { name: "Boston", exact: true }).click();
    await page.locator("#city-burst-trails").waitFor({ state: "hidden" });
    await page.waitForTimeout(550);
    await page.keyboard.press("PageDown");
    await page.waitForFunction(() => document.querySelector(".boston-year-labels").style.opacity === "1");
    await headerBounds();
    await page.waitForTimeout(550);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(600);
    await goHome();
    checks.push("Home resets the year/river story and works with reduced motion");

    await open("finale");
    await page.waitForFunction(() => !document.getElementById("main-story-finale").inert);
    await goHome();
    // Open an actual globe photograph and its detail dialog through the keyboard.
    await page.keyboard.press("]");
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => !document.getElementById("photo-field").hidden && !document.getElementById("photo-field").inert);
    if (!await page.locator("#photo-detail").evaluate(el => el.open)) {
      await page.locator("#photo-field button").first().click();
    }
    await page.waitForFunction(() => document.getElementById("photo-detail").open);
    assert.equal(await home.evaluate(el => el.closest("dialog")?.id), "photo-detail");
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await home.click();
    await page.waitForTimeout(180);
    assert.equal(await page.locator("#home-fade").evaluate(el => el.parentElement.id), "photo-detail");
    const note = page.locator("#music-toggle");
    await note.click();
    assert.equal(await page.locator("#background-music").evaluate(el => el.muted), true);
    assert.equal(await page.locator("#photo-detail").evaluate(el => el.open), true);
    await page.locator("#home-fade").waitFor({ state: "hidden" });
    assert.equal(await note.evaluate(el => el.parentElement.tagName), "BODY");
    await note.click();
    assert.equal(await page.locator("#background-music").evaluate(el => el.muted), false);
    await goHome();
    assert.equal(await page.locator("#photo-field").isHidden(), true);
    checks.push("Photo dialog fades through black; title and sound remain usable in the top layer and afterward");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await open("sphere");
    await page.waitForFunction(() => document.getElementById("cloud").classList.contains("rotatable"));
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForFunction(() => document.getElementById("cloud").classList.contains("rotatable"));
    await open("cities");
    for (const width of [2560, 768, 390, 320]) {
      await page.setViewportSize({ width, height: width === 2560 ? 1390 : 844 });
      await page.waitForTimeout(100);
      await headerBounds();
    }
    await goHome();
    checks.push("Globe links survive refresh; title, audio button, and axis fit desktop/tablet/mobile");
    assert.deepEqual(errors, []);
    assert.deepEqual(failed, []);
    console.log(JSON.stringify({ checks, errors, failed }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
