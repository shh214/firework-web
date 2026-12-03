// Run with the same Playwright and CHROME_PATH setup as boston-scenes.cjs.
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

async function openYears(page, city) {
  await page.locator("#axis").getByRole("button", { name: city, exact: true }).click();
  await page.locator("#city-burst-trails").waitFor({ state: "hidden" });
  await page.locator('#city-places[data-state="visible"]').waitFor();
  await page.waitForTimeout(550);
  await page.keyboard.press("PageDown");
  await page.locator(".boston-year-labels:not([hidden]):not([inert])").waitFor();
}

const bostonAuthorUrl = "https://www.flickr.com/people/25515242@N00/";

async function checkProfileOpens(page, activate) {
  // Verify the navigation without depending on Flickr or leaving the local story.
  await page.context().route(bostonAuthorUrl, route => route.fulfill({ body: "Profile" }));
  const [profile] = await Promise.all([page.waitForEvent("popup"), activate()]);
  await profile.waitForURL(bostonAuthorUrl);
  await profile.close();
  await page.context().unroute(bostonAuthorUrl);
}

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
    args: ["--allow-file-access-from-files", "--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({ reducedMotion: "reduce" });
    const url = pathToFileURL(path.join(__dirname, "../us-fireworks-scroll-three/index.html"));
    url.searchParams.set("scene", "cities");
    await page.goto(url.href);
    const cities = page.locator("#axis .city-axis-city");
    await cities.first().waitFor();
    const names = await cities.allTextContents();
    assert.equal(names.length, 9);
    const summary = page.locator(".city-year-summary");
    for (const city of names) {
      await openYears(page, city);
      const checked = await page.evaluate(city => {
        const counts = new Map();
        const { circles, cities } = window.FIREWORK_CIRCLES;
        for (const [id, index] of circles) {
          if (cities[index][0] !== city) continue;
          const year = window.FIREWORK_PHOTO_CAPTIONS[id][1];
          counts.set(year, (counts.get(year) || 0) + 1);
        }
        return [...document.querySelectorAll(".city-year-button")].map(button => {
          button.focus();
          const count = counts.get(Number(button.dataset.year)) || 0;
          const text = count ? count + (count === 1 ? " photograph" : " photographs")
            : "No photographs in the collection for this year.";
          return button.hasAttribute("data-highlighted") && document.querySelector(".city-year-summary strong").textContent === text;
        });
      }, city);
      assert.ok(checked.length && checked.every(Boolean), city + " year counts and keyboard selections");
      if (city === "St. Louis") {
        await page.locator('.city-year-button[data-year="2005"]').focus();
        const author = summary.getByRole("link", { name: "Lee Bennett" });
        assert.equal(await author.getAttribute("href"), "https://www.flickr.com/people/55455788@N00/");
      }
      if (city !== "Boston") continue;
      await page.evaluate(() => document.activeElement.blur());
      await page.mouse.move(0, 1);
      const defaultCopy = page.locator(".scene-guide-copy");
      const hint = page.locator(".scene-guide-hint");
      const titleBox = await defaultCopy.locator("h2").boundingBox();
      const descriptionBox = await defaultCopy.locator("p").boundingBox();
      const hintBox = await hint.boundingBox();
      const year = page.locator('.city-year-button[data-year="2009"]');
      const bounds = await year.boundingBox();
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height - 8);
      assert.match(await summary.textContent(), /199 photographsHenry Huey Photography contributed 145/);
      assert.equal(await defaultCopy.isVisible(), false);
      assert.ok(Math.abs((await summary.locator("strong").boundingBox()).y - titleBox.y) < 1);
      assert.ok(Math.abs((await summary.locator("span").boundingBox()).y - descriptionBox.y) < 1);
      assert.ok(Math.abs((await hint.boundingBox()).y - hintBox.y) < 1);
      const author = summary.getByRole("link", { name: "Henry Huey Photography" });
      assert.equal(await author.getAttribute("href"), bostonAuthorUrl);
      assert.equal(await author.evaluate(el => getComputedStyle(el).textDecorationLine), "underline");
      await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height + 8, { steps: 5 });
      await author.hover();
      await checkProfileOpens(page, () => author.click());
      await year.focus();
      await page.keyboard.press("Tab");
      assert.ok(await author.evaluate(el => el === document.activeElement));
      await checkProfileOpens(page, () => page.keyboard.press("Enter"));
      await page.keyboard.press("Shift+Tab");
      assert.ok(await year.evaluate(el => el === document.activeElement));
      const dot = await year.evaluate(button => {
        const canvas = document.querySelector(".boston-river-circles");
        const rect = canvas.getBoundingClientRect();
        const box = button.getBoundingClientRect();
        const image = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
        let brightDot, otherMax = 0;
        for (let y = 0; y < image.height; y++) {
          for (let x = 0; x < image.width; x++) {
            const alpha = image.data[(y * image.width + x) * 4 + 3];
            const px = rect.left + (x + .5) * rect.width / image.width;
            const py = rect.top + (y + .5) * rect.height / image.height;
            if (px > box.left && px < box.right && py > box.top && py < box.bottom) {
              if (alpha === 255) brightDot = { x: px, y: py };
            } else otherMax = Math.max(otherMax, alpha);
          }
        }
        return { brightDot, otherMax };
      });
      assert.ok(dot.brightDot && dot.otherMax > 0 && dot.otherMax < 255);
      await page.mouse.move(dot.brightDot.x, dot.brightDot.y);
      await page.locator(".boston-river-photo").waitFor();
      await page.mouse.click(dot.brightDot.x, dot.brightDot.y);
      await page.locator(".boston-river-photo").waitFor();
      assert.equal(await year.getAttribute("data-highlighted"), "");
      await page.locator('.city-year-button[data-year="2020"]').hover();
      assert.match(await summary.textContent(), /No photographs.*Boston Pops/);
      await page.locator('.city-year-button[data-year="2024"]').hover();
      assert.equal(await summary.textContent().then(s => s.trim()), "No photographs in the collection for this year.");
      await page.mouse.move(0, 1);
      assert.equal(await summary.isVisible(), false);
      assert.ok(await defaultCopy.isVisible());
    }
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, reducedMotion: "reduce" });
    await phone.goto(url.href);
    await openYears(phone, "Boston");
    await phone.locator('.city-year-button[data-year="2009"]').tap();
    await checkProfileOpens(phone, () => phone.getByRole("link", { name: "Henry Huey Photography" }).tap());
    await phone.locator('.city-year-button[data-year="2020"]').tap();
    assert.match(await phone.locator(".city-year-summary").textContent(), /No photographs.*Boston Pops/);
    const info = await phone.locator(".city-year-summary").boundingBox();
    const last = await phone.locator(".city-year-button").last().boundingBox();
    const hint = await phone.locator(".scene-guide-hint").boundingBox();
    assert.ok(last.y + last.height < info.y);
    assert.ok(info.y + info.height <= hint.y);
    await phone.waitForTimeout(550);
    await phone.keyboard.press("PageDown");
    await phone.locator(".boston-year-labels").waitFor({ state: "hidden" });
    assert.equal((await phone.locator(".city-year-summary").textContent()).trim(), "");
    console.log("Verified all nine city timelines, dot and label hover, photo preview, keyboard focus, and touch.");
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
