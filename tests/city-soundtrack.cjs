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
      muted: clip.muted, volume: clip.volume, time: clip.currentTime, duration: clip.duration, loop: clip.loop,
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
      window.cityRecordingVolumes = [];
      document.addEventListener('playing', event => {
        if (event.target.id === 'city-soundtrack') cityRecordingPlays.push({ city: event.target.dataset.city,
          volume: event.target.volume, at: performance.now(),
          duringAnimation: !document.getElementById('city-burst-trails').hidden });
      }, true);
      document.addEventListener('volumechange', event => {
        if (event.target.id === 'city-soundtrack') cityRecordingVolumes.push({
          city: event.target.dataset.city, volume: event.target.volume, time: event.target.currentTime,
          step: document.getElementById('scene').dataset.cityStep });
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
  async function mix(page, volume, musicVolume) {
    await page.waitForFunction(({ volume, musicVolume }) =>
      Math.abs(document.getElementById('city-soundtrack').volume - volume) < .001
      && Math.abs(document.getElementById('background-music').volume - musicVolume) < .001,
    { volume, musicVolume });
  }
  async function interruptAnalysisFade(page, city = null) {
    // Invoke the UI handler on an intermediate audio frame so driver latency
    // cannot turn this cancellation check into a click after the fade finished.
    await page.evaluate(city => {
      window.cityFadeInterruption = null;
      const clip = document.getElementById('city-soundtrack');
      const interrupt = () => {
        if (document.getElementById('scene').dataset.cityStep !== 'later'
          || clip.volume >= .38 || clip.volume <= .22) return;
        clip.removeEventListener('volumechange', interrupt);
        window.cityFadeInterruption = { city: clip.dataset.city, volume: clip.volume };
        const target = city ? Array.from(document.querySelectorAll('#axis .city-axis-city'))
          .find(button => button.textContent === city) : document.getElementById('site-home');
        target.click();
      };
      clip.addEventListener('volumechange', interrupt);
    }, city);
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
      assert.ok(Math.abs(current.volume - .85) < .001, `${city} starts at the initial firework recording level`);
      assert.equal(await page.evaluate(() => cityRecordingPlays.at(-1).duringAnimation), true);
    }
    checks.push('All nine real MP3s start at 85% volume during their corresponding city animation after a trusted click');

    await choose(page, 'Boston');
    const beforePlaces = (await state(page)).time;
    const placesPlayCount = await page.evaluate(() => cityRecordingPlays.length);
    await page.evaluate(() => { cityRecordingVolumes.length = 0; });
    await page.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
    await page.waitForTimeout(650);
    await mix(page, .4, .03);
    const placesFade = await page.evaluate(() => cityRecordingVolumes);
    assert.ok(placesFade.some(sample => sample.step === 'places' && sample.volume > .41 && sample.volume < .84),
      'Entering Places gradually lowers the initial recording from 85% to 40%');
    assert.ok(placesFade.every(sample => sample.city === 'Boston' && sample.volume >= .119 && sample.volume <= .851),
      'The initial Places fade allows the brief 12% explosion duck without exceeding the scene level');
    assert.equal(await page.evaluate(() => cityRecordingPlays.length), placesPlayCount);
    assert.ok((await state(page)).time > beforePlaces);
    checks.push('Entering Places smoothly fades the initial 85% recording to 40% without restarting it');
    const startCount = await page.evaluate(() => cityRecordingPlays.length);
    const beforeReprise = (await state(page)).time;
    if (process.env.SOUNDTRACK_SCREENSHOT) await page.screenshot({ path: process.env.SOUNDTRACK_SCREENSHOT });
    await page.evaluate(() => { cityRecordingVolumes.length = 0; });
    await key(page, 'PageDown');
    await page.waitForFunction(() => document.getElementById('scene').dataset.cityStep === 'reprise');
    await mix(page, .4, .03);
    await page.waitForFunction(() => document.getElementById('scene').dataset.cityStep === 'later');
    await mix(page, .2, .02);
    const fadeVolumes = await page.evaluate(() => cityRecordingVolumes);
    const analysisFade = fadeVolumes.filter(sample => sample.step === 'later');
    assert.ok(analysisFade.some(sample => sample.volume > .21 && sample.volume < .39),
      'Entering analysis fades through intermediate recording levels instead of jumping');
    assert.ok(analysisFade.every(sample => sample.volume >= .199 && sample.volume <= .401),
      'The analysis fade stays between 40% and 20%, independently of the reprise explosion duck');
    assert.ok(fadeVolumes.every(sample => sample.city === 'Boston' && sample.volume >= .119 && sample.volume <= .401),
      'The reprise never raises the recording back to 85% before the analysis fade');
    assert.equal(await page.evaluate(() => cityRecordingPlays.length), startCount, 'A same-city replay does not restart the recording');
    assert.ok((await state(page)).time > beforeReprise);
    checks.push('Places/reprise restore recording to 40% after the explosion duck; analysis smoothly lowers it to 20%, with 2% music, without restarting');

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
    await mix(page, .2, .02);
    checks.push('Global mute pauses city audio and unmute resumes the same playhead at the quiet analysis level');

    await page.waitForFunction(() => document.querySelector('.boston-year-labels').style.opacity === '1');
    const beforeReturn = (await state(page)).time;
    const returnPlayCount = await page.evaluate(() => cityRecordingPlays.length);
    await key(page, 'PageUp');
    await page.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
    await mix(page, .4, .03);
    assert.equal((await state(page)).city, 'Boston');
    assert.ok((await state(page)).time > beforeReturn);
    assert.equal(await page.evaluate(() => cityRecordingPlays.length), returnPlayCount,
      'Returning to places changes volume without replaying the clip');
    checks.push('Returning from years to Places restores 40% while preserving the recording playhead');

    await interruptAnalysisFade(page);
    await key(page, 'PageDown');
    await page.waitForFunction(() => window.cityFadeInterruption);
    await stopped(page);
    await page.waitForTimeout(1200);
    assert.ok(Math.abs((await state(page)).volume - .85) < .001, 'Home cancels the fade and resets gain on the stopped recording');
    assert.ok(Math.abs((await state(page)).musicVolume - .12) < .001);
    await page.getByRole('button', { name: 'Website sound', exact: true }).click();
    await page.getByRole('button', { name: 'Website sound', exact: true }).click();
    assert.equal((await state(page)).src, null, 'Unmuting at Home cannot revive the previous city');
    checks.push('Home during a volume fade stops/unloads the recording, cancels the fade, restores music, and rejects stale playback');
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

    const viewpoints = await open('viewpoints&city=Boston');
    const beforeInteraction = await state(viewpoints);
    assert.equal(beforeInteraction.city, 'Boston');
    assert.equal(beforeInteraction.paused, true, 'A direct link waits for a trusted interaction before playback');
    assert.ok(Math.abs(beforeInteraction.volume - .2) < .001, 'Direct viewpoints prepare the quiet level before playback');
    assert.equal(await viewpoints.evaluate(() => cityRecordingPlays.length), 0);
    await viewpoints.getByRole('button', { name: 'Website sound', exact: true }).click();
    await viewpoints.waitForFunction(() => document.getElementById('city-soundtrack').currentTime > .08);
    await mix(viewpoints, .2, .02);
    assert.ok(Math.abs(await viewpoints.evaluate(() => cityRecordingPlays[0].volume) - .2) < .001,
      'The first audible direct-link frame is already at the analysis volume');
    await viewpoints.locator('#site-home').click();
    await stopped(viewpoints);
    checks.push('Direct-linked viewing locations prepare and begin playback at 20%, with no louder startup frame');
    await viewpoints.close();

    const switching = await open();
    await choose(switching, 'Nashville');
    await choose(switching, 'Seattle');
    assert.equal((await state(switching)).city, 'Seattle');
    assert.ok((await state(switching)).time < 2);
    await switching.waitForTimeout(2500);
    assert.equal((await state(switching)).city, 'Seattle');
    assert.equal(await switching.locator('#city-soundtrack').count(), 1);
    await switching.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
    await switching.waitForTimeout(550);
    await interruptAnalysisFade(switching, 'Boston');
    await key(switching, 'PageDown');
    await switching.waitForFunction(() => window.cityFadeInterruption);
    assert.equal(await switching.evaluate(() => cityFadeInterruption.city), 'Seattle');
    await switching.waitForFunction(() => {
      const clip = document.getElementById('city-soundtrack');
      return clip.dataset.city === 'Boston' && !clip.paused && clip.currentTime > .08;
    });
    assert.ok(Math.abs(await switching.evaluate(() => cityRecordingPlays.at(-1).volume) - .85) < .001,
      'A newly selected city starts at 85% after interrupting the previous fade');
    await switching.waitForTimeout(1200);
    assert.equal((await state(switching)).city, 'Boston');
    assert.ok((await state(switching)).volume >= .119,
      'The new recording remains audible through its own explosion duck');
    await switching.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
    await mix(switching, .4, .03);
    // Reproduce a queued animation callback after selection has been cleared.
    await switching.locator('#site-home').click();
    await switching.evaluate(() => window.fireworkAudio.playCity('Boston'));
    await stopped(switching);
    checks.push('Switching during a fade starts the new source at 85% and settles Places at 40%; old fades and callbacks cannot revive the previous city');
    await switching.close();

    const end = await open('finale', 'reduce');
    await end.locator('#main-story-finale').getByRole('button', { name: 'St. Louis', exact: true }).click();
    await end.waitForFunction(() => document.getElementById('city-soundtrack').currentTime > .1);
    assert.equal((await state(end)).city, 'St. Louis');
    assert.ok(Math.abs(await end.evaluate(() => cityRecordingPlays.at(-1).volume) - .85) < .001);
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
