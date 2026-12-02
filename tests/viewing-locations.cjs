// Run with Playwright installed and the local photo atlas in place.
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

async function checkSeattle(browser) {
  const viewport = { width: 1240, height: 800 };
  const page = await browser.newPage({ viewport, reducedMotion: "no-preference" });
  const errors = [];
  const resources = new Set();
  page.on("requestfinished", request => resources.add(new URL(request.url()).pathname.split("/").pop()));
  page.on("pageerror", error => errors.push(error.message));
  const url = process.env.VIEWPOINT_PAGE ? new URL(process.env.VIEWPOINT_PAGE)
    : pathToFileURL(resolve(__dirname, "../us-fireworks-scroll-three/index.html"));
  url.search = "?scene=viewpoints&city=Seattle";
  try {
    await page.goto(url.href);
    const marks = page.locator(".viewpoint-marks:not([inert])");
    const paths = marks.locator("line");
    const figure = page.locator(".viewpoint-photos");
    await marks.waitFor();
    assert.equal(await paths.count(), 0);
    assert.ok(await figure.isHidden());
    assert.equal(await page.locator(".boston-river-map-details").evaluate(el => +el.style.opacity), .30);
    const point = await page.evaluate(() => window.FIREWORK_VIEWPOINTS.Seattle.find(p => p.name.includes("Fairview") && p.photos.length === 3));
    const mark = marks.getByRole("button", { name: point.name, exact: true });
    await mark.hover();
    const images = figure.locator("img");
    await figure.waitFor();
    assert.equal(await figure.innerText(), point.name);
    assert.equal(await images.count(), point.photos.length);
    async function checkPhoto(index) {
      await images.nth(index).evaluate((img, id) => {
        if (!img.src.endsWith("/" + id + ".jpg")) throw new Error("Wrong photograph: " + img.src);
        return img.decode();
      }, point.photos[index]);
      const expected = await page.evaluate(id => {
        const point = window.createCityWaterProfile(window.FIREWORK_CITY_WATER_MAPS.find(c => c.slug === "seattle"))
          .overviewLayout().find(node => node.source.id === id);
        return [point.x, point.y];
      }, point.photos[index]);
      const ends = await paths.evaluateAll(lines => lines.map(el => ["x2", "y2"].map(key => +el.getAttribute(key))));
      assert.ok(ends.some(([x, y]) => x === expected[0] && y === expected[1]));
      const styles = await paths.evaluateAll(lines => lines.map(line => {
        const css = getComputedStyle(line);
        return [css.opacity, css.stroke, css.strokeWidth, css.strokeDasharray, css.animationName].join("|");
      }));
      assert.equal(new Set(styles).size, 1);
      assert.ok(styles[0].endsWith("|viewpoint-sightline"));
    }
    assert.equal(await paths.count(), 3);
    await checkPhoto(0);
    await images.nth(1).hover();
    await checkPhoto(1);
    const box = await figure.boundingBox();
    const spot = await mark.boundingBox();
    const label = await figure.locator("figcaption").boundingBox();
    const centerX = spot.x + spot.width / 2, centerY = spot.y + spot.height / 2;
    const labelGap = Math.max(label.x - centerX, centerX - label.x - label.width);
    assert.ok(Math.abs(labelGap - 18) < 1, "Place name sits next to its mark");
    assert.ok(Math.abs(label.y + label.height / 2 - centerY) < 1, "Place name aligns with the mark center");
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= viewport.width && box.y + box.height <= viewport.height);
    const photoGap = Math.max(box.y - centerY, centerY - box.y - box.height);
    assert.ok(Math.abs(photoGap - 18) < 1, "Photos are spaced from the mark center");
    assert.equal(await figure.evaluate(el => getComputedStyle(el).backgroundColor), "rgba(0, 0, 0, 0)");
    if (process.env.VIEWPOINT_SCREENSHOTS) await page.screenshot({ path: resolve(process.env.VIEWPOINT_SCREENSHOTS,
      "viewpoints-desktop.png") });
    const frame = await marks.boundingBox();
    await page.mouse.move(frame.x + 2, frame.y + 2);
    await figure.waitFor({ state: "hidden" });
    assert.equal(await paths.count(), 0);
    await mark.click();
    await figure.waitFor();
    await page.mouse.move(0, 0);
    await figure.waitFor({ state: "hidden" });
    assert.equal(await paths.count(), 0);
    await mark.focus();
    await page.keyboard.press("Enter");
    assert.ok(await images.first().evaluate(img => img.parentElement === document.activeElement));
    await page.keyboard.press("ArrowRight");
    await checkPhoto(1);
    await page.keyboard.press("Escape");
    await figure.waitFor({ state: "hidden" });
    await page.keyboard.press("PageUp");
    await marks.waitFor({ state: "hidden" });
    await page.waitForFunction(() => document.querySelector(".boston-river-map-details").style.opacity === "1");
    assert.ok(await page.locator(".boston-river-overview").evaluate(img => img.naturalWidth > 0));
    for (const name of ["fireworks-atlas.webp", "city-viewpoints.js", "viewpoint-photos.js", "boston-river.js"]) {
      assert.ok(resources.has(name), name + " should load");
    }
    assert.deepEqual(errors, []);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader"] });
  try {
    await checkSeattle(browser);
    console.log("Viewing locations passed on desktop.");
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
