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
    await page.goto(base + '?v=title-reveal', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelectorAll('.city-axis-city').length === 9);
    await page.waitForTimeout(600);
    assert.equal(await page.locator('#site-home').isVisible(), false, 'No title on the initial spark');
    assert.equal(await page.locator('#site-header').evaluate(el => el.inert), true);
    assert.equal(await page.locator('#scene-guide').isVisible(), false, 'Intro copy waits with the title');
    assert.equal(await page.locator('#music-toggle').isVisible(), true);
    await page.evaluate(() => {
      window.titleFrames = [];
      const header = document.getElementById('site-header');
      const started = performance.now();
      let finishedAt;
      const wheel = () => window.dispatchEvent(new WheelEvent('wheel', { deltaY: 700, cancelable: true }));
      function sample() {
        const now = performance.now();
        const finished = !header.inert;
        if (finished) finishedAt ??= now;
        titleFrames.push({ time: now-started, opacity: Number(getComputedStyle(header).opacity), finished,
          burstVisible: !document.getElementById('burst-trails').hidden,
          globe: document.getElementById('cloud').classList.contains('rotatable'),
          guide: getComputedStyle(document.getElementById('scene-guide')).visibility });
        // Downward input during the reveal and its reading interval must be discarded.
        if (now-started > 100 && (!finishedAt || now-finishedAt < 350)) wheel();
        if (!finishedAt || now-finishedAt < 360) requestAnimationFrame(sample);
        else window.titleCheckDone = true;
      }
      wheel();
      requestAnimationFrame(sample);
    });
    await page.waitForFunction(() => window.titleCheckDone);
    const frames = await page.evaluate(() => titleFrames);
    const reveal = frames.find(f => f.opacity > 0);
    const end = frames.find(f => f.finished);
    assert.ok(reveal && end);
    assert.ok(reveal.time >= 750, 'Title waits for main’s 850ms opening firework to finish');
    assert.ok(frames.filter(f => f.burstVisible).every(f => f.opacity === 0));
    assert.ok(end.time-reveal.time >= 850 && end.time-reveal.time <= 1200, 'Title fades in over one second');
    assert.ok(frames.some(f => f.opacity > .2 && f.opacity < .8 && f.globe));
    assert.ok(frames.filter(f => f.finished).every(f => f.globe), 'Globe remains through the reading interval');
    assert.equal(end.guide, 'visible');
    await page.waitForTimeout(550);
    await page.keyboard.press('PageDown');
    await page.waitForFunction(() => document.getElementById('scene-guide').dataset.scene === 'matrix');
    await page.waitForTimeout(1500);
    assert.equal(await page.locator('#site-header').evaluate(el => getComputedStyle(el).opacity), '1');
    await page.locator('#site-home').click();
    await page.locator('#home-fade').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#site-header').evaluate(el => getComputedStyle(el).opacity), '1');
    checks.push('Hidden during the spark; one-second reveal after the globe; reading time and persistent home title preserved');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(base + '?v=title-reveal', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelectorAll('.city-axis-city').length === 9);
    await page.waitForTimeout(550);
    assert.equal(await page.locator('#site-home').isVisible(), false);
    await page.keyboard.press('PageDown');
    await page.waitForFunction(() => !document.getElementById('site-header').inert);
    assert.equal(await page.locator('#site-header').evaluate(el => getComputedStyle(el).opacity), '1');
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
