// Serve the repository first. Optional: FIREWORK_URL, CHROME_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.FIREWORK_URL || 'http://127.0.0.1:8013/us-fireworks-scroll-three/';

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ['--enable-unsafe-swiftshader', '--autoplay-policy=document-user-activation-required'] });
  const checks = [], errors = [];
  const state = page => page.evaluate(() => {
    const clip = document.getElementById('city-soundtrack');
    return { city: clip.dataset.city, time: clip.currentTime, volume: clip.volume, paused: clip.paused,
      muted: clip.muted, src: clip.getAttribute('src'), plays: cityAudioProbe.plays.length,
      cues: cityAudioProbe.cues.length, activeSources: cityAudioProbe.activeSources,
      effectPaused: document.getElementById('opening-firework-sound').paused };
  });
  const volume = (page, target) => page.waitForFunction(target =>
    Math.abs(document.getElementById('city-soundtrack').volume - target) < .001, target);
  async function cue(page, after, city, backend, visual = false) {
    await page.waitForFunction(after => cityAudioProbe.cues.length > after, after);
    if (backend === 'web-audio') await page.waitForFunction(after =>
      cityAudioProbe.cues[after].renderGain !== undefined, after);
    const started = await page.evaluate(after => cityAudioProbe.cues[after], after);
    assert.equal(started.backend, backend);
    assert.equal(started.city, city);
    const gain = backend === 'web-audio' ? started.renderGain : started.gain;
    assert.ok(Math.abs(gain - .42) < .001, `${backend}: actual explosion plays at 42% (got ${gain})`);
    assert.equal(started.clipPaused, false, 'Crowd recording continues during the explosion');
    if (visual) assert.equal(started.duringAnimation, true, 'Cue starts during the visible city burst');
    await volume(page, .12);
    assert.equal((await state(page)).paused, false, 'Ducking changes volume without pausing the crowd');
    return started;
  }
  async function playCue(page) {
    const before = (await state(page)).cues;
    await page.evaluate(() => window.fireworkAudio.playBurst(false, 'radial'));
    return before;
  }
  async function stopped(page) {
    await page.waitForFunction(() => {
      const clip = document.getElementById('city-soundtrack');
      return clip.paused && !clip.getAttribute('src') && clip.currentTime === 0
        && document.getElementById('opening-firework-sound').paused && cityAudioProbe.activeSources === 0;
    });
  }

  try {
    for (const backend of ['web-audio', 'html-audio']) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
      page.setDefaultTimeout(20000);
      page.on('pageerror', error => errors.push(`${backend}: ${error.message}`));
      await page.addInitScript(backend => {
        window.cityAudioProbe = { cues: [], plays: [], activeSources: 0 };
        const recordCue = (path, gain) => {
          const clip = document.getElementById('city-soundtrack');
          cityAudioProbe.cues.push({ backend: path, gain, city: clip.dataset.city,
            clipPaused: clip.paused, time: clip.currentTime,
            duringAnimation: !document.getElementById('city-burst-trails').hidden });
        };
        if (backend === 'html-audio') {
          // Exercise the existing fallback instead of mocking media playback.
          window.AudioContext = class { constructor() { throw new Error('Forced HTML audio fallback'); } };
        } else {
          const createSource = AudioContext.prototype.createBufferSource;
          AudioContext.prototype.createBufferSource = function (...args) {
            const source = createSource.apply(this, args);
            const connect = source.connect, start = source.start;
            let output;
            source.connect = function (destination, ...args) {
              output = destination;
              return connect.call(this, destination, ...args);
            };
            source.start = function (...args) {
              const gain = output.gain.value;
              const result = start.apply(this, args);
              cityAudioProbe.activeSources++;
              recordCue('web-audio', gain);
              const sample = cityAudioProbe.cues.at(-1);
              // AudioParam.value can still be its default before the rendering
              // thread applies setValueAtTime(now). Check during the cue itself.
              setTimeout(() => { sample.renderGain = output.gain.value; }, 60);
              return result;
            };
            source.addEventListener('ended', () => { cityAudioProbe.activeSources--; });
            return source;
          };
        }
        document.addEventListener('playing', event => {
          if (event.target.id === 'opening-firework-sound') recordCue('html-audio', event.target.volume);
          if (event.target.id === 'city-soundtrack') cityAudioProbe.plays.push({
            city: event.target.dataset.city, volume: event.target.volume, time: event.target.currentTime });
        }, true);
      }, backend);
      await page.goto(new URL('?scene=cities', base).href, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.fireworkAudio && document.querySelectorAll('.city-axis-city').length === 9);
      assert.equal(await page.locator('#failure').isVisible(), false);

      await page.locator('#axis').getByRole('button', { name: 'Boston', exact: true }).click();
      await cue(page, 0, 'Boston', backend, true);
      const initial = await state(page);
      assert.ok(Math.abs(await page.evaluate(() => cityAudioProbe.plays[0].volume) - .85) < .001);
      await volume(page, .85);
      assert.ok((await state(page)).time > initial.time);
      assert.equal((await state(page)).plays, initial.plays);
      await page.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
      await volume(page, .4);
      await page.waitForTimeout(550);
      checks.push(`${backend}: real initial explosion plays at 42% alongside 12% crowd, then restores 85% and settles Places at 40%`);

      const beforeReprise = await state(page);
      await page.locator('#axis').focus();
      await page.keyboard.press('PageDown');
      await cue(page, beforeReprise.cues, 'Boston', backend, true);
      await page.waitForFunction(() => document.getElementById('scene').dataset.cityStep === 'later'
        && document.querySelector('.boston-year-labels').style.opacity === '1');
      await volume(page, .2);
      assert.equal((await state(page)).plays, beforeReprise.plays);
      assert.ok((await state(page)).time > beforeReprise.time);
      checks.push(`${backend}: reprise explosion remains clear, crowd never restarts, and analysis settles at 20%`);

      // In the settled scene, change the requested level while a real cue is
      // playing. Its completion must restore the latest level, not the old one.
      await page.waitForTimeout(650);
      const beforeChange = await state(page);
      await cue(page, await playCue(page), 'Boston', backend);
      await page.evaluate(() => window.fireworkAudio.setCityScene('places'));
      await page.waitForTimeout(180);
      assert.ok(Math.abs((await state(page)).volume - .12) < .001, 'A scene change cannot override the active explosion duck');
      await volume(page, .4);
      assert.equal((await state(page)).plays, beforeChange.plays);
      assert.ok((await state(page)).time > beforeChange.time);
      await page.evaluate(() => window.fireworkAudio.setCityScene('analysis'));
      await volume(page, .2);
      checks.push(`${backend}: cue completion restores the latest scene level without seeking or replaying`);

      await cue(page, await playCue(page), 'Boston', backend);
      const sound = page.getByRole('button', { name: 'Website sound', exact: true });
      await sound.click();
      await page.waitForFunction(() => document.getElementById('city-soundtrack').paused
        && document.getElementById('opening-firework-sound').paused && cityAudioProbe.activeSources === 0);
      const muted = await state(page);
      assert.equal(muted.muted, true);
      await page.waitForTimeout(700);
      assert.equal((await state(page)).time, muted.time);
      await sound.click();
      await page.waitForFunction(time => document.getElementById('city-soundtrack').currentTime > time, muted.time);
      await volume(page, .2);
      assert.equal((await state(page)).cues, muted.cues, 'Unmute resumes ambience without reviving the cancelled explosion');
      checks.push(`${backend}: muting cancels the cue, pauses ambience, and unmute resumes its existing playhead at 20%`);

      await cue(page, await playCue(page), 'Boston', backend);
      const beforeSwitch = await state(page);
      await page.locator('#axis').getByRole('button', { name: 'Seattle', exact: true }).click();
      await cue(page, beforeSwitch.cues, 'Seattle', backend, true);
      const newPlay = await page.evaluate(() => cityAudioProbe.plays.at(-1));
      assert.equal(newPlay.city, 'Seattle');
      assert.ok(Math.abs(newPlay.volume - .85) < .001, 'Switching clears the previous city duck before new playback');
      await page.locator('#site-home').click();
      await stopped(page);
      const afterHome = await state(page);
      await page.evaluate(() => window.fireworkAudio.playCity('Seattle'));
      await page.waitForTimeout(900);
      await stopped(page);
      assert.equal((await state(page)).cues, afterHome.cues);
      checks.push(`${backend}: city switching replaces the active cue; Home stops both layers and stale callbacks stay silent`);
      await page.close();
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({ checks, errors }, null, 2));
  } catch (error) {
    console.error(JSON.stringify({ checks, errors }, null, 2));
    throw error;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
