// Serve the repository, then run with Playwright. Optional: FIREWORK_URL and CHROME_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.FIREWORK_URL || 'http://127.0.0.1:8001/us-fireworks-scroll-three/';
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ['--enable-unsafe-swiftshader'] });
  const errors = [], failed = [], checks = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) failed.push(r.url()); });
    const header = page.locator('#site-header');
    const guide = page.locator('#scene-guide');
    const hint = guide.locator('.scene-guide-hint');
    async function checkOpening() {
      await page.waitForFunction(() => !document.querySelector('.origin-glow').inert
        && document.getElementById('scene-guide').dataset.scene === 'opening');
      assert.ok(await header.isHidden());
      assert.equal(await header.evaluate(el => el.inert), true);
      assert.ok(await page.locator('#site-home').isHidden());
      assert.ok(await guide.isVisible());
      assert.equal(await guide.evaluate(el => el.inert), false);
      assert.ok(await hint.isVisible());
      assert.equal(await hint.textContent(), 'Scroll to begin.');
    }

    for (const reducedMotion of ['no-preference', 'reduce']) {
      await page.emulateMedia({ reducedMotion });
      await page.goto(base);
      await checkOpening();
      assert.ok(await page.locator('#music-toggle').isVisible());
      await page.waitForTimeout(550);
      await page.keyboard.press('PageDown');
      if (reducedMotion === 'no-preference') {
        await page.waitForFunction(() => {
          const opacity = Number(getComputedStyle(document.getElementById('site-header')).opacity);
          return opacity > 0 && opacity < 1;
        });
      }
      await page.locator('#cloud.rotatable').waitFor();
      assert.equal(await guide.getAttribute('data-scene'), 'sphere');
      assert.equal(await header.evaluate(el => getComputedStyle(el).opacity), '1');
      await page.keyboard.press('PageDown');
      assert.equal(await guide.getAttribute('data-scene'), 'sphere', 'Globe retains its reading time');
      await page.keyboard.press('PageUp');
      await page.waitForFunction(() => document.getElementById('scene-guide').dataset.scene === 'opening'
        && getComputedStyle(document.getElementById('scene-guide')).opacity === '1');
      await checkOpening();
    }
    checks.push('Spark keeps its scroll hint and hides the home title on entry and return; scrolling forward reveals the title');
    await page.waitForTimeout(550);
    await page.keyboard.press('PageDown');
    await page.locator('#cloud.rotatable').waitFor();
    await page.locator('#site-home').click();
    await page.locator('#home-fade').waitFor({ state: 'hidden' });
    assert.equal(await guide.getAttribute('data-scene'), 'sphere');
    for (const scene of ['cities', 'years', 'colors', 'finale', 'sphere', 'viewpoints&city=Seattle']) {
      await page.goto(base + '?scene=' + scene + '&v=title-reveal', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => !document.getElementById('site-header').inert);
      assert.equal(await page.locator('#site-home').isVisible(), true);
    }
    checks.push('Reduced motion and direct scene links remain usable');
    assert.deepEqual(errors, []); assert.deepEqual(failed, []);
    console.log(JSON.stringify({ checks, errors, failed }, null, 2));
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
