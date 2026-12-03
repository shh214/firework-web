// Run with Playwright installed: node tests/boston-scenes.cjs
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

async function moveToBostonDot(page, dots) {
  const point = await dots.evaluate(canvas => {
    const { width, height } = canvas;
    const rect = canvas.getBoundingClientRect();
    const { data } = canvas.getContext("2d").getImageData(0, 0, width, height);
    const alpha = (x, y) => data[(y * width + x) * 4 + 3];
    // Find an interior pixel of a dot in the rendered canvas.
    for (let y = 3; y < height - 3; y += 2) {
      for (let x = 3; x < width - 3; x += 2) {
        if ([alpha(x, y), alpha(x - 2, y), alpha(x + 2, y), alpha(x, y - 2), alpha(x, y + 2)]
          .every(value => value > 90)) {
          return { x: rect.x + (x + .5) * rect.width / width, y: rect.y + (y + .5) * rect.height / height };
        }
      }
    }
    return null;
  });
  assert.ok(point, "A visible map dot is available to hover");
  await page.mouse.move(point.x, point.y);
}

async function recordLocalCircles(page, dots) {
  await moveToBostonDot(page, dots);
  // Compare rendered geometry because Chrome can change its canvas antialiasing after redraws.
  const circles = await dots.evaluate(canvas => {
    const context = canvas.getContext("2d");
    const { arc } = context;
    const circles = [];
    context.arc = function (x, y, radius, ...rest) {
      const transform = this.getTransform();
      const center = transform.transformPoint({ x, y });
      circles.push([center.x, center.y, radius * transform.a, this.globalAlpha, this.fillStyle]);
      return arc.call(this, x, y, radius, ...rest);
    };
    try {
      // Clearing the real hover redraws the current phase synchronously.
      canvas.parentElement.dispatchEvent(new PointerEvent("pointerleave", { pointerType: "mouse" }));
    } finally {
      delete context.arc;
    }
    return circles;
  });
  await page.mouse.move(0, 0);
  assert.ok(circles.length > 0);
  return circles;
}

async function hoverBostonPhoto(page, dots) {
  await moveToBostonDot(page, dots);
  const photo = page.locator(".boston-river-photo");
  await photo.waitFor({ state: "visible", timeout: 3000 });
  await page.waitForFunction(() => {
    const img = document.querySelector(".boston-river-photo img");
    return img.complete && img.naturalWidth > 0;
  });
  const details = await photo.evaluate(card => {
    const id = card.querySelector("img").getAttribute("src").match(/assets\/original-photos\/(\d+)\.jpg$/)?.[1];
    const cities = window.FIREWORK_CIRCLES.cities;
    const index = cities.findIndex(([name]) => name === "Boston");
    return { fromBoston: window.FIREWORK_CIRCLES.circles.some(([photoId, city]) => photoId === id && city === index),
      caption: card.querySelector("figcaption").textContent, year: window.FIREWORK_PHOTO_CAPTIONS[id]?.[1] };
  });
  assert.ok(details.fromBoston, "The image should use the original Boston photo ID");
  assert.equal(details.caption, Number.isInteger(details.year) ? String(details.year) : "Year unknown");
}

async function checkCityFinale(page) {
  const finale = page.locator("#city-water-finale");
  const axis = page.locator("#axis");
  const wheel = delta => page.evaluate(deltaY => {
    window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
  }, delta);
  await page.waitForTimeout(550);
  await wheel(180);
  await page.locator(".viewpoint-marks:not([inert])").waitFor();
  await page.waitForTimeout(550);
  await wheel(180);
  await finale.waitFor({ state: "visible" });
  await page.waitForFunction(() => !document.getElementById("city-water-finale").inert);
  assert.deepEqual(await axis.evaluate(el => [el.style.opacity, el.inert]), ["0", true]);
  const buttons = finale.getByRole("button");
  assert.equal(await buttons.count(), 9);
  const bostonBox = await finale.getByRole("button", { name: "Boston", exact: true }).boundingBox();
  const { width, height } = page.viewportSize();
  assert.ok(Math.abs((bostonBox.x + bostonBox.width / 2) / width - .5) < .1);
  assert.ok(Math.abs((bostonBox.y + bostonBox.height / 2) / height - .5) < .1);
  assert.equal(await finale.locator("[data-highlighted]").count(), 0);
  const mapSources = await page.evaluate(() => Object.fromEntries([
    ["Boston", "assets/boston-overview.svg?v=boston-river-fit"],
    ...window.FIREWORK_CITY_WATER_MAPS.map(city => [
      city.city, "city-water-maps/" + (city.scenes[1].basemap ?? city.basemap),
    ]),
  ]));
  for (const [name, src] of Object.entries(mapSources)) {
    const button = finale.getByRole("button", { name, exact: true });
    await button.hover();
    assert.equal(await button.locator(".city-finale-name").evaluate(el => getComputedStyle(el).opacity), "1");
    assert.equal(await button.getAttribute("data-highlighted"), "");
    assert.equal(await button.locator(".city-finale-map img").getAttribute("src"), src);
    await page.waitForFunction(src => {
      const image = document.querySelector("#city-water-finale [data-highlighted] .city-finale-map img");
      return image?.getAttribute("src") === src && image.complete && image.naturalWidth > 0;
    }, src);
  }
  await page.mouse.move(0, 0);
  assert.equal(await finale.locator("[data-highlighted]").count(), 0);
  await page.evaluate(() => {
    for (const deltaY of [-80, -80, -80, -80, -80, -39]) {
      window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
    }
    if (document.getElementById("city-water-finale").inert) throw new Error("439 pixels should keep the finale open");
    window.dispatchEvent(new WheelEvent("wheel", { deltaY: -1, cancelable: true }));
  });
  await finale.waitFor({ state: "hidden" });
  assert.deepEqual(await axis.evaluate(el => [el.style.opacity, el.inert]), ["1", false]);
  assert.equal(await page.locator(".boston-river-overview").getAttribute("aria-hidden"), "false");
}

async function checkMainFinale(page, url) {
  const entry = new URL(url);
  entry.searchParams.set("scene", "years");
  await page.goto(entry.href);
  const years = page.locator("#main-story-year-axis");
  const colors = page.locator("#main-story-color-axis");
  const cities = page.locator(".city-axis-city");
  const finale = page.locator("#main-story-finale");
  const nextAct = page.locator("#next-act");
  const yearAxisShown = () => document.getElementById("main-story-year-axis").getAttribute("aria-hidden") === "false";
  const colorAxisShown = () => document.getElementById("main-story-color-axis").getAttribute("aria-hidden") === "false";
  async function checkCityYears(city, waitBeforeScroll = 550, returningToPlaces = false) {
    await page.locator('#city-burst-trails').waitFor({ state: 'hidden' });
    await page.waitForTimeout(waitBeforeScroll);
    // A fresh city selection reveals its places automatically. A deliberate
    // return to its firework stays there until the reader advances again.
    if (returningToPlaces) await page.keyboard.press("PageDown");
    await page.waitForFunction(() => document.getElementById("city-places").dataset.state === "visible");
    assert.equal(await nextAct.isVisible(), false, "Places appears before the city years");
    await page.waitForTimeout(550);
    await page.keyboard.press("PageDown");
    await nextAct.waitFor({ state: "visible" });
    await page.waitForFunction(() => {
      const labels = document.querySelector(".boston-year-labels");
      return !labels.hidden && labels.style.opacity === "1";
    });
    const labels = page.locator(".boston-year-labels");
    assert.equal(await labels.getAttribute("aria-label"), `${city} fireworks photographs by capture year`);
    assert.ok(await labels.locator("li").evaluateAll(items => items.length > 0
      && items.every(item => item.style.left && item.style.top)), `${city} year labels should be positioned on every visit`);
    assert.ok(await page.locator(".boston-river-circles").evaluate(canvas => {
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      return data.some((value, index) => index % 4 === 3 && value > 0);
    }), `${city} year dots should be painted on every visit`);
  }
  async function returnToCityFirework(city) {
    await page.keyboard.press("PageUp");
    await nextAct.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.getElementById("city-places").dataset.state === "visible");
    // The reverse path visits places, and upward input bypasses its reading hold.
    await page.evaluate(() => {
      for (const deltaY of [-80, -80, -80, -80, -80, -39]) {
        window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
      }
      const places = document.getElementById("city-places");
      if (places.dataset.state !== "visible" || Number(places.dataset.progress) !== 1) {
        throw new Error("439 pixels should keep the places scene fully visible");
      }
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: -1, cancelable: true }));
    });
    await page.waitForFunction(city => document.getElementById("scene").dataset.cityStep === "firework"
      && document.getElementById("scene-guide").dataset.scene === `${city}:firework`
      && Number(document.getElementById("city-places").dataset.progress) === 0, city);
    assert.equal(await nextAct.isVisible(), false, "Returning from places restores the city firework");
  }
  await page.waitForFunction(yearAxisShown);
  assert.deepEqual(await years.locator("text").allTextContents(), ["2026", "2004"]);
  const columns = await cities.evaluateAll(buttons => buttons.map(({ offsetLeft }) => offsetLeft));
  await page.waitForTimeout(550);
  await page.keyboard.press("PageDown");
  await page.waitForFunction(colorAxisShown);
  assert.deepEqual(await colors.locator("text").allTextContents(), ["Red", "Orange", "Yellow", "Green", "Blue", "Lavender", "White/gray"]);
  assert.deepEqual(await cities.evaluateAll(buttons => buttons.map(({ offsetLeft }) => offsetLeft)), columns);
  assert.equal(await years.getAttribute("aria-hidden"), "true");
  await page.keyboard.press("PageDown");
  assert.equal(await finale.isVisible(), false, "The color chart has its own reading time");
  await page.waitForTimeout(550);
  await page.keyboard.press("PageDown");
  await page.waitForFunction(() => !document.getElementById("main-story-finale").inert);
  assert.equal(await finale.getByRole("button").count(), 9);
  assert.equal(await page.locator("#next-act").isVisible(), false);
  assert.equal(await colors.getAttribute("aria-hidden"), "true");
  await finale.getByRole("button", { name: "Boston", exact: true }).click();
  await finale.waitFor({ state: "hidden" });
  await checkCityYears("Boston");
  await returnToCityFirework("Boston");
  await page.waitForTimeout(2500);
  assert.equal(await page.locator('#city-places').evaluate(el => el.hidden), true,
    'Returning upward to the firework must not loop back automatically');
  await checkCityYears("Boston", 550, true);
  await page.locator("#axis").getByRole("button", { name: "Seattle", exact: true }).click();
  await nextAct.waitFor({ state: "hidden" });
  // Switching cities keeps blending briefly after the page has scrolled back.
  await checkCityYears("Seattle", 800);
  await returnToCityFirework("Seattle");
  await page.evaluate(() => {
    for (const deltaY of [-80, -80, -80, -80, -80, -40]) {
      window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
    }
  });
  await page.waitForFunction(() => !document.getElementById("main-story-finale").inert);
  await page.keyboard.press("PageUp");
  await page.waitForFunction(colorAxisShown);
  assert.equal(await finale.isVisible(), false);
  await page.keyboard.press("PageUp");
  await page.waitForFunction(yearAxisShown);
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce", viewport: { width: 1246, height: 794 } });
    const url = pathToFileURL(path.join(__dirname, "../fireworks-atlas/index.html"));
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
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const years = page.locator(".boston-year-labels");
    const map = page.locator(".boston-river-map-details");
    const credits = page.locator("#boston-river .boston-river-map-credits");
    const dots = page.locator(".boston-river-circles");
    await page.mouse.move(0, 0);
    // Continuous scrolling must fully display both places and years before the river.
    const visibleFor = await years.evaluate(async el => {
      const places = document.getElementById("city-places");
      const deadline = performance.now() + 11000;
      let shownAt, placesShownAt, placesVisibleFor, lastWheel = -Infinity;
      while (performance.now() < deadline) {
        const now = await new Promise(requestAnimationFrame);
        if (places.dataset.state === "visible") placesShownAt ??= now;
        else if (placesShownAt !== undefined) placesVisibleFor ??= now - placesShownAt;
        if (el.style.opacity === "1") shownAt ??= now;
        else if (shownAt !== undefined) return { years: now - shownAt, places: placesVisibleFor };
        if (now - lastWheel >= 70) {
          window.dispatchEvent(new WheelEvent("wheel", { deltaY: 180, cancelable: true }));
          lastWheel = now;
        }
      }
      return null;
    });
    assert.notEqual(visibleFor, null, "Continuous scrolling should advance past the years");
    assert.ok(visibleFor.places >= 480, `Places were fully visible for only ${visibleFor.places} ms`);
    assert.ok(visibleFor.years >= 480, `The years were fully visible for only ${visibleFor.years} ms`);
    await page.waitForTimeout(1500);
    assert.equal(await map.evaluate(el => el.style.opacity), "0");
    assert.equal(await map.getAttribute("aria-hidden"), "true");
    assert.equal(await credits.isVisible(), false);
    assert.deepEqual(await page.locator("#axis").evaluate(el => [el.style.opacity, el.inert]), ["1", false]);
    const mapBounds = await map.boundingBox();
    const viewport = page.viewportSize();
    assert.ok(Math.abs(mapBounds.width - viewport.width * .78 * .9) < 1);
    assert.ok(Math.abs(mapBounds.height - mapBounds.width * 858 / 1486) < 1);
    assert.ok(Math.abs(mapBounds.x + mapBounds.width / 2 - viewport.width / 2) < 1);
    assert.ok(Math.abs(mapBounds.y + mapBounds.height / 2 - viewport.height / 2) < 1);
    const densityChecks = await dots.evaluate(canvas => {
      const mapRect = document.querySelector(".boston-river-map").getBoundingClientRect();
      const canvasRect = canvas.getBoundingClientRect();
      const scale = mapRect.width / 1486;
      const toX = x => (mapRect.left - canvasRect.left + x * scale) * canvas.width / canvasRect.width;
      const toY = y => (mapRect.top - canvasRect.top + y * scale) * canvas.height / canvasRect.height;
      const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
      function measure(left, top, right, bottom) {
        const startX = Math.round(toX(left)), endX = Math.round(toX(right));
        const startY = Math.round(toY(top)), endY = Math.round(toY(bottom));
        let painted = 0, peak = 0;
        for (let y = startY; y < endY; y++) {
          for (let x = startX; x < endX; x++) {
            const alpha = data[(y * canvas.width + x) * 4 + 3];
            if (alpha > 0) painted++;
            peak = Math.max(peak, alpha);
          }
        }
        return { painted, peak };
      }
      return [
        [measure(385, 0, 452, 858), measure(490, 0, 557, 858)],
        [measure(0, 110, 1486, 187), measure(0, 197, 1486, 274)],
      ];
    });
    for (const [end, inside] of densityChecks) {
      assert.ok(end.painted > 0 && end.painted < inside.painted / 2, "The end should extend past the old edge and have fewer dots");
    }
    const localCircles = await recordLocalCircles(page, dots);
    // Pixel peaks vary with antialiasing and overlapping circles. Check each
    // rendered circle's alpha to compare opacity independently of density.
    assert.equal(new Set(localCircles.map(circle => circle[3])).size, 1,
      "Dots at the end and further in should have the same opacity");
    assert.ok(localCircles[0][3] > 0, "The river dots should be visible");
    await page.waitForFunction(() => {
      const opacity = Number(document.querySelector(".boston-river-map-details").style.opacity);
      return opacity > 0 && opacity < 1;
    });
    await page.waitForFunction(() => document.querySelector(".boston-river-map-details").style.opacity === "1");
    assert.ok((await credits.boundingBox()).y > mapBounds.y + mapBounds.height, "Map credits should sit below the image");
    assert.equal(await page.getByRole("heading", { name: "Charles River", exact: true }).count(), 0);
    assert.equal(await page.getByText("Each dot shows the dominant color", { exact: false }).count(), 0);
    assert.deepEqual(await recordLocalCircles(page, dots), localCircles, "Revealing the map should keep the circle layout");
    await page.waitForTimeout(140);
    // One reverse spike is insufficient. Six events reach the distance threshold
    // within the forward-only reading interval.
    const returnOnce = () => {
      for (let i = 0; i < 6; i++) {
        window.dispatchEvent(new WheelEvent("wheel", { deltaY: -200, cancelable: true }));
      }
    };
    const settledDots = await dots.evaluate(canvas => canvas.toDataURL());
    await page.evaluate(returnOnce);
    await page.waitForFunction(snapshot => {
      const alpha = Number(document.querySelector(".boston-river-map-details").style.opacity);
      return alpha > .7 && alpha < .95 && document.querySelector(".boston-river-circles").toDataURL() !== snapshot;
    }, settledDots, { timeout: 2500 });
    await page.waitForFunction(() => document.querySelector(".boston-year-labels").style.opacity === "1"
      && document.querySelector(".boston-river-map-details").style.opacity === "0");
    await page.keyboard.press("PageDown");
    // New wheel input can start during the hold, but only movement after it counts.
    const stayedOnYears = await page.evaluate(async () => {
      const wheel = deltaY => window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
      for (let tick = 0; tick < 9; tick++) {
        wheel(tick < 4 ? 180 : 1);
        await new Promise(resolve => setTimeout(resolve, 80));
      }
      const stayed = document.querySelector(".boston-year-labels").style.opacity === "1"
        && document.querySelector(".boston-river-map-details").style.opacity === "0";
      wheel(48);
      return stayed;
    });
    assert.equal(stayedOnYears, true);
    await page.waitForTimeout(1550);
    assert.deepEqual(await recordLocalCircles(page, dots), localCircles, "Returning to the circles-only scene should restore the circle layout");
    assert.equal(await map.evaluate(el => el.style.opacity), "0");
    await page.waitForFunction(() => document.querySelector(".boston-river-map-details").style.opacity === "1", null, { timeout: 3000 });

    const overview = page.locator(".boston-river-overview");
    const localMap = page.locator(".boston-river-map-local");
    const localTransform = await page.locator(".boston-river-map-camera").evaluate(el => el.style.transform);
    await page.keyboard.press("PageDown");
    await page.waitForTimeout(220);
    assert.equal(await localMap.evaluate(el => el.style.opacity), "1", "The local map should have its own reading time");
    await page.waitForTimeout(340);
    await hoverBostonPhoto(page, dots);
    await page.keyboard.press("PageDown");
    await page.waitForFunction(() => {
      const scale = new DOMMatrix(getComputedStyle(document.querySelector(".boston-river-map-camera")).transform).a;
      const { frame, nearScale } = window.BOSTON_RIVER_OVERVIEW;
      return scale < .995 && scale > 1486 / frame.width * nearScale[0] + .002;
    });
    assert.equal(await page.locator(".boston-river-photo").isVisible(), false, "Hide the photo while zooming");
    await page.waitForTimeout(2150);
    assert.deepEqual(await map.boundingBox(), mapBounds, "Zooming out should keep the original map frame");
    const overviewBounds = await overview.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const { x, y, width } = window.BOSTON_RIVER_OVERVIEW.frame;
      return { x: rect.x + x * rect.width / 1486, y: rect.y + y * rect.height / 858,
        width: width * rect.width / 1486, height: width * rect.height / 1486 };
    });
    for (const key of ["x", "y", "width", "height"]) {
      assert.ok(Math.abs(overviewBounds[key] - mapBounds[key]) < 1, `The overview should fill the frame (${key})`);
    }
    assert.ok((await credits.boundingBox()).y > mapBounds.y + mapBounds.height, "Credits should remain outside the fitted overview");
    assert.equal(await localMap.getAttribute("aria-hidden"), "true");
    assert.ok(await overview.evaluate(el => el.complete && el.naturalWidth > 0));
    const reachCoverage = await dots.evaluate(canvas => {
      const copy = document.createElement("canvas");
      copy.width = canvas.width;
      copy.height = canvas.height;
      const context = copy.getContext("2d");
      context.drawImage(canvas, 0, 0);
      const { data } = context.getImageData(0, 0, copy.width, copy.height);
      const map = document.querySelector(".boston-river-map").getBoundingClientRect();
      const rect = canvas.getBoundingClientRect();
      const scale = map.width / 1486;
      const bands = [0, 0, 0, 0];
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 64) continue;
        const x = ((i - 3) / 4 % copy.width * rect.width / copy.width + rect.left - map.left) / scale;
        const reach = Math.floor(x / 340);
        if (reach >= 0 && reach < bands.length) bands[reach]++;
      }
      return bands;
    });
    assert.ok(reachCoverage.every(count => count > 10), "The dots should reach the narrow western stretches and the harbor end");
    await hoverBostonPhoto(page, dots);
    await page.mouse.move(0, 0);
    await checkCityFinale(page);
    await page.locator(".viewpoint-marks:not([inert])").waitFor();
    await page.evaluate(returnOnce);
    await page.waitForFunction(() => document.querySelector('.boston-river-map-details').style.opacity === '1');
    await page.evaluate(returnOnce);
    await page.waitForFunction(transform => document.querySelector(".boston-river-map-camera").style.transform === transform,
      localTransform);
    assert.deepEqual(await recordLocalCircles(page, dots), localCircles, "Returning from the overview should restore the local dots");

    // Continuous upward scrolling visits years and places before the city firework.
    const returnScenes = await years.evaluate(async el => {
      const nextAct = document.querySelector("#next-act");
      const places = document.getElementById("city-places");
      const deadline = performance.now() + 6500;
      let sawYears = false, sawPlaces = false, lastWheel = -Infinity;
      while (performance.now() < deadline) {
        const now = await new Promise(requestAnimationFrame);
        if (el.style.opacity === "1") sawYears = true;
        if (places.dataset.state === "visible") sawPlaces = true;
        if (nextAct.hidden && sawPlaces && Number(places.dataset.progress) === 0
          && document.getElementById("scene-guide").dataset.scene === "Boston:firework") {
          return { sawYears, sawPlaces };
        }
        if (now - lastWheel >= 70) {
          window.dispatchEvent(new WheelEvent("wheel", { deltaY: -200, cancelable: true }));
          lastWheel = now;
        }
      }
      return null;
    });
    assert.notEqual(returnScenes, null, "Continuous upward scrolling should reach the city firework");
    assert.equal(returnScenes.sawYears, true, "The years should fully display during the return");
    assert.equal(returnScenes.sawPlaces, true, "Places should fully display during the return");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await checkMainFinale(page, url);
    console.log("Boston scenes, places reading and reverse thresholds, continuous return, and both routes to the nine-city finale passed");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
