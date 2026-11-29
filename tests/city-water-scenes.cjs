// Run with Playwright installed: node tests/city-water-scenes.cjs [city-slug ...]
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

global.window = {};
require("../us-fireworks-scroll-three/circle-layout.js");
require("../us-fireworks-scroll-three/assets/photo-captions.js");
require("../us-fireworks-scroll-three/city-water-stories.js");
require("../us-fireworks-scroll-three/city-water-maps/regions.js");

const source = window.FIREWORK_CIRCLES;
const enabled = window.FIREWORK_WATER_STORY_CITIES;
const requested = process.argv.slice(2);
const cities = window.FIREWORK_CITY_WATER_MAPS.filter(city => enabled.has(city.slug)
  && (!requested.length || requested.includes(city.slug)));
assert.equal(cities.length, requested.length || enabled.size, "Each requested city must have an enabled map story");

const anyDots = canvas => canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data
  .some((value, i) => i % 4 === 3 && value > 48);

async function checkDirectReflow(page, dots) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { firstPositions, lowestAlpha, waterAlpha } = await dots.evaluate(async canvas => {
    const context = canvas.getContext("2d");
    const { arc, clearRect } = context;
    const firstPositions = new Set();
    let first = true, lowestAlpha = 1;
    context.clearRect = function (...args) {
      first = true;
      return clearRect.apply(this, args);
    };
    context.arc = function (x, y, radius, ...args) {
      if (radius > 0) {
        lowestAlpha = Math.min(lowestAlpha, this.globalAlpha);
        if (first) firstPositions.add(`${x.toFixed(1)},${y.toFixed(1)}`);
        first = false;
      }
      return arc.call(this, x, y, radius, ...args);
    };
    try {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 1750));
      return { firstPositions: firstPositions.size, lowestAlpha, waterAlpha: window.FIREWORK_CITY_WATER_CIRCLES.opacity };
    } finally {
      delete context.arc;
      delete context.clearRect;
    }
  });
  assert.ok(firstPositions > 4, "Color circles should move across multiple frames");
  assert.ok(lowestAlpha >= waterAlpha - .01, "Color circles should move without fading away");
  await page.emulateMedia({ reducedMotion: "reduce" });
}

async function checkCity(browser, city) {
  const viewport = city.slug === "seattle" ? { width: 390, height: 844 } : { width: 1120, height: 760 };
  const page = await browser.newPage({ reducedMotion: "reduce", viewport });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  try {
    const url = pathToFileURL(path.join(__dirname, "../us-fireworks-scroll-three/index.html"));
    await page.goto(url.href);
    const axis = page.locator("#axis");
    const button = axis.getByRole("button", { name: city.city, exact: true });
    const boston = axis.getByRole("button", { name: "Boston", exact: true });
    await button.waitFor({ state: "attached", timeout: 10000 });
    const cityNames = await axis.locator("button").allTextContents();
    async function checkAxis(scene) {
      const [opacity, inert, top] = await axis.evaluate(el => [getComputedStyle(el).opacity, el.inert, el.getBoundingClientRect().top]);
      assert.deepEqual([opacity, inert, top], ["1", false, 0], `The city axis should stay visible at the top during ${scene}`);
      assert.deepEqual(await axis.getByRole("button").allTextContents(), cityNames);
      assert.equal(await button.getAttribute("aria-current"), "true");
      await boston.click({ trial: true, timeout: 3000 });
    }
    for (let step = 0; step < 12 && await axis.evaluate(el => el.inert); step++) {
      await page.keyboard.press("PageDown");
      await page.waitForTimeout(850);
    }
    await button.click({ timeout: 5000 });
    await page.waitForTimeout(650);
    await checkAxis("the selected color columns");
    await page.keyboard.press("PageDown"); // The selected city's firework.
    await page.waitForTimeout(650);
    await checkAxis("the city firework");
    await page.keyboard.press("PageDown");
    const years = page.locator(".boston-year-labels");
    const map = page.locator(".boston-river-map-details");
    const local = page.locator(".boston-river-map-local img");
    const overview = page.locator(".boston-river-overview");
    const dots = page.locator(".boston-river-circles");
    await page.waitForFunction(() => document.querySelector(".boston-year-labels").style.opacity === "1");
    await checkAxis("the years");
    const cityIndex = source.cities.findIndex(([name]) => name === city.city);
    const counts = new Map();
    for (const [id, index] of source.circles) {
      const year = window.FIREWORK_PHOTO_CAPTIONS[id]?.[1];
      if (index === cityIndex && Number.isInteger(year)) counts.set(year, (counts.get(year) ?? 0) + 1);
    }
    const start = Math.min(...counts.keys()), end = Math.max(...counts.keys());
    const labels = await years.locator("li").evaluateAll(items => items.map(item => item.getAttribute("aria-label")));
    assert.deepEqual(labels, Array.from({ length: end - start + 1 }, (_, i) => {
      const year = start + i, count = counts.get(year) ?? 0;
      return year + ", " + count + (count === 1 ? " photograph" : " photographs");
    }));
    assert.match(await years.getAttribute("aria-label"), /by capture year$/);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(200);
    assert.equal(await years.evaluate(el => el.style.opacity), "1", "The year scene must retain its reading time");
    await page.waitForTimeout(380);
    if (city.slug === "new-york-city") await checkDirectReflow(page, dots);
    else await page.keyboard.press("PageDown");
    await page.waitForFunction(() => document.querySelector(".boston-year-labels").style.opacity === "0");
    assert.equal(await map.evaluate(el => el.style.opacity), "0");
    assert.ok(await dots.evaluate(anyDots), "The water layout must appear before its map");
    await checkAxis("the circles alone");
    await page.waitForTimeout(650);
    await page.keyboard.press("PageDown");
    await page.waitForFunction(() => document.querySelector(".boston-river-map-details").style.opacity === "1");
    const localBox = await map.boundingBox();
    const localAsset = "city-water-maps/" + (city.scenes[0].basemap ?? city.basemap);
    assert.equal(await local.getAttribute("src"), localAsset);
    assert.ok(await local.evaluate(img => img.complete && img.naturalWidth > 0));
    await checkAxis("the local map");
    await page.waitForTimeout(650);
    await page.keyboard.press("PageDown");
    await page.waitForFunction(() => document.querySelector(".boston-river-overview").getAttribute("aria-hidden") === "false");
    assert.deepEqual(await map.boundingBox(), localBox);
    const overviewAsset = "city-water-maps/" + (city.scenes[1].basemap ?? city.basemap);
    assert.equal(await overview.getAttribute("src"), overviewAsset);
    assert.ok(await overview.evaluate(img => img.complete && img.naturalWidth > 0));
    if (city.slug === "new-york-city") {
      assert.match(await local.getAttribute("alt"), /Hudson River/);
      assert.match(await overview.getAttribute("alt"), /Hudson River/);
      const localCirclesUseOverviewRiver = await page.evaluate(() => {
        const ny = window.FIREWORK_CITY_WATER_MAPS.find(city => city.slug === "new-york-city");
        const profile = window.createCityWaterProfile(ny);
        const localPoints = profile.localLayout().filter(point => point.visible);
        const context = document.createElement("canvas").getContext("2d");
        const [originX, originY] = profile.nearOrigin;
        const [scaleX, scaleY] = profile.nearScale;
        return localPoints.every(({ x, y }) =>
          context.isPointInPath(profile.overviewMask, originX + x * scaleX, originY + y * scaleY, "evenodd"));
      });
      assert.ok(localCirclesUseOverviewRiver, "The close-up circles must sit on the same Hudson River as the overview");
    }
    assert.ok(await dots.evaluate(anyDots));
    await checkAxis("the overview map");

    // An upward wheel burst crosses the overview, local map, circles, and years in order.
    const visited = await page.evaluate(async () => {
      const act = document.getElementById("next-act");
      const map = document.querySelector(".boston-river-map-details");
      const yearLabels = document.querySelector(".boston-year-labels");
      const localImage = document.querySelector(".boston-river-map-local");
      const seen = new Set();
      const deadline = performance.now() + 4500;
      while (!act.hidden && performance.now() < deadline) {
        if (yearLabels.style.opacity === "1") seen.add("years");
        else if (map.style.opacity === "0") seen.add("circles");
        else if (localImage.style.opacity === "1") seen.add("local");
        window.dispatchEvent(new WheelEvent("wheel", { deltaY: -200, cancelable: true }));
        await new Promise(resolve => setTimeout(resolve, 65));
      }
      if (act.hidden) seen.add("firework");
      return [...seen];
    });
    assert.deepEqual(visited, ["local", "circles", "years", "firework"]);

    // Together the eight cities exercise real city changes from each water-story scene.
    const sceneIndex = window.FIREWORK_CITY_WATER_MAPS.indexOf(city) % 4;
    for (let step = 0; step <= sceneIndex; step++) {
      await page.waitForTimeout(650);
      await page.keyboard.press("PageDown");
    }
    await page.waitForFunction(sceneIndex => {
      if (document.getElementById("next-act").hidden) return false;
      const mapShown = document.querySelector(".boston-river-map-details").style.opacity === "1";
      const yearsShown = document.querySelector(".boston-year-labels").style.opacity === "1";
      const overviewShown = document.querySelector(".boston-river-overview").getAttribute("aria-hidden") === "false";
      return yearsShown === (sceneIndex === 0) && mapShown === (sceneIndex >= 2) && overviewShown === (sceneIndex === 3);
    }, sceneIndex, { timeout: 3000 });
    if (cityIndex % 2 === 0) {
      await boston.focus();
      await page.keyboard.press("Enter");
    } else {
      await boston.click();
    }
    await page.locator("#next-act").waitFor({ state: "hidden" });
    assert.equal(await boston.getAttribute("aria-current"), "true");
    assert.equal(await button.getAttribute("aria-current"), null);
    assert.deepEqual(errors, []);
    console.log(city.city + " passed · " + labels.length + " year labels · years, circles, local map, overview, and return");
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader"],
  });
  try {
    for (const city of cities) await checkCity(browser, city);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
