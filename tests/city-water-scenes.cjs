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

async function checkMapFrame(page, box, { width, height }) {
  const contentTop = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scene-content-top')) || 0);
  const expectedWidth = width < 700 ? Math.min(width * .9, (height - contentTop - 24) * 1.732)
    : Math.min(width * .78, 1260, height * 1.48) * .9;
  assert.ok(Math.abs(box.width - expectedWidth) < 1, "The map should retain Mingl's responsive frame");
  assert.ok(Math.abs(box.height - box.width * 858 / 1486) < 1);
  assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 1, "The map should be horizontally centered");
  assert.ok(Math.abs(box.y + box.height / 2 - (height + contentTop) / 2) < 1, "The map should be centered below the mobile header");
}

async function pointOnCircle(page, slug, overview) {
  return page.evaluate(({ slug, overview }) => {
    const city = window.FIREWORK_CITY_WATER_MAPS.find(city => city.slug === slug);
    const profile = window.createCityWaterProfile(city);
    const frame = document.querySelector(".boston-river-map").getBoundingClientRect();
    const scale = frame.width / 1486;
    const layout = overview ? profile.overviewLayout() : profile.localLayout();
    const visible = layout.filter(dot => dot.visible);
    // Prefer a reliably hittable dot high in the frame to exercise the card's upper bound.
    const dot = visible.filter(dot => dot.r * scale >= 2).sort((a, b) => a.y - b.y)[0]
      ?? visible.sort((a, b) => b.r - a.r)[0];
    const { id } = dot.source;
    return {
      id, x: frame.left + dot.x * scale, y: frame.top + dot.y * scale,
      year: window.FIREWORK_PHOTO_CAPTIONS[id]?.[1],
    };
  }, { slug, overview });
}

async function checkHoverPhoto(page, target, selector = ".boston-river-photo") {
  const card = page.locator(selector);
  await page.mouse.move(target.x, target.y);
  await card.waitFor({ state: "visible", timeout: 3000 });
  const sourcePath = `assets/original-photos/${target.id}.jpg`;
  await page.waitForFunction(({ selector, sourcePath }) => {
    const img = document.querySelector(selector + " img");
    return img.src.endsWith(sourcePath) && img.complete && img.naturalWidth > 0;
  }, { selector, sourcePath }, { timeout: 3000 });
  assert.equal(await card.locator("figcaption").textContent(), Number.isInteger(target.year) ? String(target.year) : "Year unknown");
  assert.equal(await card.evaluate(el => getComputedStyle(el).pointerEvents), "none");
  assert.ok(await card.locator("img").evaluate(el => {
    const style = getComputedStyle(el);
    const borders = [style.borderTopWidth, style.borderRightWidth, style.borderBottomWidth, style.borderLeftWidth];
    return style.boxShadow === "none" && borders.every(width => width === "0px");
  }), "The original photo should have no visible frame");
  const { x, y, width, height } = await card.boundingBox();
  assert.ok(y >= -1 && y + height <= target.y + 1, "The photo should fit above its circle");
  assert.ok(x >= -1 && x + width <= page.viewportSize().width + 1, "The photo should fit inside the viewport");
  await page.mouse.move(0, page.viewportSize().height - 1);
  await card.waitFor({ state: "hidden", timeout: 3000 });
}

async function captureEarlyLayouts(page) {
  await page.evaluate(() => {
    const buildFirework = window.layoutCityFirework;
    const buildYears = window.createFireworkYearLayout;
    window.layoutCityFirework = (indices, frame, positions, ...args) => {
      buildFirework(indices, frame, positions, ...args);
      window.testFireworkDots = () => indices.map(i => [
        window.FIREWORK_CLOUD.photos[i].id, positions[i * 2], positions[i * 2 + 1], frame[i * 6 + 2] / 2,
      ]);
    };
    window.createFireworkYearLayout = (labels, records, getFireworkDot) => {
      const years = buildYears(labels, records, getFireworkDot);
      window.testYearDots = () => records.flatMap(([id]) => {
        const point = years.position(id);
        return point ? [[id, ...point]] : [];
      });
      return years;
    };
  });
}

async function pointInEarlyLayout(page, layout) {
  return page.evaluate(layout => {
    const dots = layout === "firework" ? window.testFireworkDots() : window.testYearDots();
    const point = dots.findLast(([, x, y, r], index) => r >= 2 && y > 60 && dots.slice(index + 1)
      .every(([, nextX, nextY, nextR]) => Math.hypot(x - nextX, y - nextY) > nextR + 1));
    const [id, x, y] = point;
    return { id, x, y, year: window.FIREWORK_PHOTO_CAPTIONS[id]?.[1] };
  }, layout);
}

async function checkDirectReflow(page, dots) {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  const { firstPositions, lowestAlpha, waterAlpha, outsideCanvas } = await dots.evaluate(async canvas => {
    const context = canvas.getContext("2d");
    const { arc, clearRect } = context;
    const firstPositions = new Set();
    let first = true, lowestAlpha = 1, outsideCanvas = 0;
    context.clearRect = function (...args) {
      first = true;
      return clearRect.apply(this, args);
    };
    context.arc = function (x, y, radius, ...args) {
      if (radius > 0) {
        const transform = this.getTransform();
        const center = transform.transformPoint({ x, y });
        if (center.x - radius * transform.a < 0 || center.x + radius * transform.a > canvas.width ||
            center.y - radius * transform.d < 0 || center.y + radius * transform.d > canvas.height) outsideCanvas++;
        lowestAlpha = Math.min(lowestAlpha, this.globalAlpha);
        if (first) firstPositions.add(`${x.toFixed(1)},${y.toFixed(1)}`);
        first = false;
      }
      return arc.call(this, x, y, radius, ...args);
    };
    try {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", cancelable: true }));
      await new Promise(resolve => setTimeout(resolve, 1750));
      return { firstPositions: firstPositions.size, lowestAlpha, outsideCanvas, waterAlpha: window.FIREWORK_CITY_WATER_CIRCLES.opacity };
    } finally {
      delete context.arc;
      delete context.clearRect;
    }
  });
  assert.ok(firstPositions > 4, "Color circles should move across multiple frames");
  assert.equal(outsideCanvas, 0, "Every circle should stay fully inside the canvas throughout the transition");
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
    const testEarlyScenes = city.slug === "new-york-city";
    if (testEarlyScenes) await captureEarlyLayouts(page);
    await button.click({ timeout: 5000 });
    await page.locator('#city-burst-trails').waitFor({ state: 'hidden' });
    await page.waitForTimeout(550);
    await checkAxis("the city firework");
    if (testEarlyScenes) await checkHoverPhoto(page, await pointInEarlyLayout(page, "firework"), ".city-firework-photo");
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
    if (testEarlyScenes) await checkHoverPhoto(page, await pointInEarlyLayout(page, "years"));
    if (testEarlyScenes || city.slug === "san-diego") await checkDirectReflow(page, dots);
    else await page.keyboard.press("PageDown");
    await page.waitForFunction(() => document.querySelector(".boston-year-labels").style.opacity === "0");
    assert.equal(await map.evaluate(el => el.style.opacity), "0");
    assert.ok(await dots.evaluate(anyDots), "The water layout must appear before its map");
    await checkAxis("the circles alone");
    if (testEarlyScenes) await checkHoverPhoto(page, await pointOnCircle(page, city.slug, false));
    await page.waitForFunction(() => document.querySelector(".boston-river-map-details").style.opacity === "1");
    const localBox = await map.boundingBox();
    await checkMapFrame(page, localBox, viewport);
    const localAsset = "city-water-maps/" + (city.scenes[0].basemap ?? city.basemap);
    assert.equal(await local.getAttribute("src"), localAsset);
    assert.ok(await local.evaluate(img => img.complete && img.naturalWidth > 0));
    await checkAxis("the local map");
    await checkHoverPhoto(page, await pointOnCircle(page, city.slug, false));
    if (city.slug === "seattle") {
      await page.keyboard.press("PageUp");
      await page.waitForFunction(() => document.querySelector(".boston-year-labels").style.opacity === "1");
      await page.waitForTimeout(600);
      assert.equal(await years.evaluate(el => el.style.opacity), "1", "One upward input returns to the years and stays there");
      await page.keyboard.press("PageDown");
      await page.waitForFunction(() => document.querySelector(".boston-river-map-details").style.opacity === "1");
    }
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
    await checkHoverPhoto(page, await pointOnCircle(page, city.slug, true));
    if (city.slug === "seattle") {
      const landscape = { width: 900, height: 450 };
      await page.setViewportSize(landscape);
      await page.waitForFunction(() =>
        document.documentElement.style.getPropertyValue("--scene-content-top") === "0px");
      await checkMapFrame(page, await map.boundingBox(), landscape);
      await page.setViewportSize(viewport);
    }

    // An upward wheel burst crosses the overview and local map, then goes straight to the years.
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
    assert.deepEqual(visited, ["local", "years", "firework"]);

    // Together the eight cities exercise real city changes from each water-story scene.
    const sceneIndex = window.FIREWORK_CITY_WATER_MAPS.indexOf(city) % 4;
    for (let step = 0; step <= Math.min(sceneIndex, 1); step++) {
      await page.waitForTimeout(650);
      await page.keyboard.press("PageDown");
    }
    if (sceneIndex === 3) {
      await page.waitForFunction(() => document.querySelector(".boston-river-map-details").style.opacity === "1");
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
    await page.locator('#city-burst-trails').waitFor({ state: 'hidden' });
    assert.equal(await boston.getAttribute("aria-current"), "true");
    assert.equal(await button.getAttribute("aria-current"), null);
    if (city.slug === "seattle") {
      const finale = page.locator("#city-water-finale");
      const seattle = finale.getByRole("button", { name: "Seattle", exact: true });
      async function openFinale() {
        for (let step = 0; step < 5; step++) {
          await page.waitForTimeout(600);
          await page.keyboard.press("PageDown");
          if (step === 1) await page.waitForFunction(() => document.querySelector(".boston-river-map-details").style.opacity === "1");
        }
        await seattle.waitFor({ state: "visible" });
      }
      await openFinale();
      // Keyboard focus previews a city and selecting it opens its firework.
      await seattle.focus();
      assert.equal(await seattle.getAttribute("data-highlighted"), "");
      await page.keyboard.press("Enter");
      await page.locator("#next-act").waitFor({ state: "hidden" });
      await page.locator('#city-burst-trails').waitFor({ state: 'hidden' });
      assert.equal(await button.getAttribute("aria-current"), "true");
      await openFinale();
      // The current city is also a valid selection.
      await seattle.click();
      await page.locator("#next-act").waitFor({ state: "hidden" });
      await page.locator('#city-burst-trails').waitFor({ state: 'hidden' });
      assert.equal(await button.getAttribute("aria-current"), "true");
      await page.waitForTimeout(600);
      await page.keyboard.press("PageDown");
      await years.waitFor({ state: "visible" });
    }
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
