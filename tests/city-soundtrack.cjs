// Serve the repository first. Optional: FIREWORK_URL, CHROME_PATH, SOUNDTRACK_SCREENSHOT.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.FIREWORK_URL || 'http://127.0.0.1:8013/us-fireworks-scroll-three/';
const cities = { 'San Diego': 'san-diego', 'St. Louis': 'st-louis', 'San Francisco': 'san-francisco',
  'Washington, DC': 'washington-dc', Seattle: 'seattle', Boston: 'boston',
  'New York City': 'new-york-city', Nashville: 'nashville', Philadelphia: 'philadelphia' };

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ['--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required'] });
  const errors = [], failed = [], checks = [];
  const state = page => page.evaluate(() => {
    const clip = document.getElementById('city-soundtrack'), music = document.getElementById('background-music');
    return { city: clip.dataset.city || null, src: clip.getAttribute('src'), paused: clip.paused,
      muted: clip.muted, time: clip.currentTime, duration: clip.duration, loop: clip.loop,
      musicVolume: music.volume, musicMuted: music.muted, step: document.getElementById('scene').dataset.cityStep };
  });
  async function open(scene = 'cities', reducedMotion = 'no-preference', mobile = false) {
    const page = await browser.newPage({ reducedMotion,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1920, height: 1080 } });
    page.setDefaultTimeout(20000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() >= 400) failed.push(r.url()); });
    await page.addInitScript(() => {
      window.cityRecordingPlays = [];
      document.addEventListener('playing', event => {
        if (event.target.id === 'city-soundtrack') cityRecordingPlays.push({ city: event.target.dataset.city,
          at: performance.now(), duringAnimation: !document.getElementById('city-burst-trails').hidden });
      }, true);
    });
    await page.goto(new URL('?scene=' + scene, base).href, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => document.querySelectorAll('.city-axis-city').length === 9 && window.fireworkAudio);
    assert.equal(await page.locator('#failure').isVisible(), false);
    assert.equal(await page.evaluate(() => Boolean(window.BOSTON_WATER && window.BOSTON_RIVER_OVERVIEW)), true);
    return page;
  }
  async function choose(page, city) {
    await page.locator('#axis').getByRole('button', { name: city, exact: true }).click();
    await page.waitForFunction(city => {
      const audio = document.getElementById('city-soundtrack');
      return audio.dataset.city === city && !audio.paused && audio.currentTime > .08;
    }, city);
  }
  async function stopped(page) {
    await page.waitForFunction(() => {
      const audio = document.getElementById('city-soundtrack');
      return audio.paused && !audio.getAttribute('src') && !audio.dataset.city && audio.currentTime === 0;
    });
  }
  async function key(page, value) {
    await page.locator('#axis').focus();
    await page.keyboard.press(value);
  }

  try {
    const page = await open();
    assert.equal((await state(page)).src, null, 'Main city overview has no ambient recording');
    for (const [city, slug] of Object.entries(cities)) {
      await choose(page, city);
      const current = await state(page);
      assert.equal(current.src, `assets/audio/cities/${slug}.mp3`);
      assert.ok(Math.abs(current.duration - 60) < .1);
      assert.equal(current.loop, false);
      assert.equal(await page.evaluate(() => cityRecordingPlays.at(-1).duringAnimation), true);
    }
    checks.push('All nine real MP3s map to their cities and start during the animation after a trusted click');

    await choose(page, 'Boston');
    await page.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
    await page.waitForTimeout(650);
    assert.ok(Math.abs((await state(page)).musicVolume - .06) < .001, 'Music stays at half volume beneath the recording');
    const startCount = await page.evaluate(() => cityRecordingPlays.length);
    const beforeReprise = (await state(page)).time;
    if (process.env.SOUNDTRACK_SCREENSHOT) await page.screenshot({ path: process.env.SOUNDTRACK_SCREENSHOT });
    await key(page, 'PageDown');
    await page.waitForFunction(() => document.getElementById('scene').dataset.cityStep === 'later');
    assert.equal(await page.evaluate(() => cityRecordingPlays.length), startCount, 'A same-city replay does not restart the recording');
    assert.ok((await state(page)).time > beforeReprise);
    checks.push('Recording continues through places, firework reprise, and years without restarting; music remains ducked');

    const sound = page.getByRole('button', { name: 'Website sound', exact: true });
    await sound.click();
    let current = await state(page);
    assert.equal(current.muted, true);
    assert.equal(current.musicMuted, true);
    assert.equal(current.paused, true);
    const pausedAt = current.time;
    await page.waitForTimeout(150);
    assert.equal((await state(page)).time, pausedAt);
    await sound.click();
    await page.waitForFunction(time => document.getElementById('city-soundtrack').currentTime > time, pausedAt);
    checks.push('Global mute pauses city audio and unmute resumes the same playhead');

    await page.locator('#site-home').click();
    await stopped(page);
    await page.waitForTimeout(1200);
    assert.ok(Math.abs((await state(page)).musicVolume - .12) < .001);
    await page.getByRole('button', { name: 'Website sound', exact: true }).click();
    await page.getByRole('button', { name: 'Website sound', exact: true }).click();
    assert.equal((await state(page)).src, null, 'Unmuting at Home cannot revive the previous city');
    checks.push('Home immediately stops and unloads the recording, restores music, and rejects stale playback');
    await page.close();

    for (const reduced of ['no-preference', 'reduce']) {
      const returning = await open('cities', reduced, reduced === 'reduce');
      await choose(returning, 'Boston');
      await returning.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
      await key(returning, 'PageUp');
      await returning.waitForFunction(() => document.getElementById('scene').dataset.cityStep === 'firework'
        && document.getElementById('city-places').hidden);
      await returning.waitForTimeout(150);
      await key(returning, 'PageUp');
      await stopped(returning);
      await returning.waitForFunction(() => document.getElementById('scene').dataset.cityStep === 'main');
      checks.push(`${reduced}: scrolling back to the city overview stops the clip (including mobile)`);
      await returning.close();
    }

    const delayed = await open();
    let release;
    const gate = new Promise(resolve => { release = resolve; });
    await delayed.route('**/assets/audio/cities/boston.mp3', async route => {
      await gate;
      try { await route.continue(); } catch { /* cancelled request */ }
    });
    await delayed.locator('#axis').getByRole('button', { name: 'Boston', exact: true }).click();
    await delayed.waitForTimeout(120);
    await delayed.locator('#site-home').click();
    release();
    await stopped(delayed);
    await delayed.waitForTimeout(1100);
    assert.equal(await delayed.evaluate(() => cityRecordingPlays.length), 0);
    checks.push('Delayed MP3 responses cannot start playback after returning Home');
    await delayed.close();

    const switching = await open();
    await choose(switching, 'Nashville');
    await choose(switching, 'Seattle');
    assert.equal((await state(switching)).city, 'Seattle');
    assert.ok((await state(switching)).time < 2);
    await switching.waitForTimeout(2500);
    assert.equal((await state(switching)).city, 'Seattle');
    assert.equal(await switching.locator('#city-soundtrack').count(), 1);
    // Reproduce a queued animation callback after selection has been cleared.
    await switching.locator('#site-home').click();
    await switching.evaluate(() => window.fireworkAudio.playCity('Seattle'));
    await stopped(switching);
    checks.push('Rapid city switching replaces the old source; cancelled animation callbacks stay silent');
    await switching.close();

    const end = await open('finale', 'reduce');
    await end.locator('#main-story-finale').getByRole('button', { name: 'St. Louis', exact: true }).click();
    await end.waitForFunction(() => document.getElementById('city-soundtrack').currentTime > .1);
    assert.equal((await state(end)).city, 'St. Louis');
    await end.locator('#site-home').click();
    await stopped(end);
    checks.push('Comparison-map entry uses the corresponding city clip and clears it on exit');
    await end.close();

    const ending = await open();
    await choose(ending, 'Philadelphia');
    await ending.locator('#city-burst-trails').waitFor({ state: 'hidden' });
    await ending.evaluate(() => { document.getElementById('city-soundtrack').currentTime = 59.7; });
    await ending.waitForFunction(() => document.getElementById('city-soundtrack').ended);
    await ending.waitForTimeout(600);
    assert.ok(Math.abs((await state(ending)).musicVolume - .12) < .001);
    assert.equal((await state(ending)).paused, true);
    checks.push('The clip ends once after 60 seconds and restores normal music without looping');
    await ending.close();

    assert.deepEqual(errors, []);
    assert.deepEqual(failed, []);
    console.log(JSON.stringify({ checks, errors, failed }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ checks, errors, failed }, null, 2));
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
