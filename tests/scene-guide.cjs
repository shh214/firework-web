const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.FIREWORK_URL || 'http://127.0.0.1:8001/us-fireworks-scroll-three/';
const screenshotDir = process.env.FIREWORK_SCREENSHOTS;
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ['--enable-unsafe-swiftshader'] });
  const errors = [], failed = [], checks = [];
  const page = await browser.newPage({ viewport: { width: 1920, height: 909 }, reducedMotion: 'reduce' });
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', r => { if (r.status() >= 400) failed.push(r.url()); });
  try {
    async function open(scene) {
      await page.goto(base + '?scene=' + scene + '&v=three-line-caption', { waitUntil: 'networkidle' });
      await page.waitForFunction(() => document.querySelectorAll('.city-axis-city').length === 9);
      await page.waitForTimeout(650);
    }
    async function next() { await page.keyboard.press('PageDown'); await page.waitForTimeout(950); }
    async function key(expected) {
      await page.waitForFunction(value => document.getElementById('scene-guide').dataset.scene === value, expected);
    }
    async function bounds() {
      const r = await page.evaluate(() => {
        const box = s => { const r = document.querySelector(s).getBoundingClientRect(); return { x:r.x, y:r.y, right:r.right, bottom:r.bottom, width:r.width, height:r.height }; };
        return { guide:box('#scene-guide'), title:box('#site-home'), scene:box('#scene'),
          heading:box('#scene-guide h2'), description:box('.scene-guide-description'), hintBox:box('.scene-guide-hint'),
          tick:box('.city-axis-ticks .axis-domain'), axis:box('#axis'), axisVisible:!document.getElementById('axis').inert,
          passThrough:getComputedStyle(document.getElementById('scene-guide')).pointerEvents,
          backing:getComputedStyle(document.getElementById('scene-guide'),'::before').content,
          alignment:getComputedStyle(document.getElementById('scene-guide')).textAlign,
          hint:document.querySelector('.scene-guide-hint').textContent,
          scrollIcon:document.querySelector('.scene-guide-action[data-action="scroll"]') !== null,
          verticalAxes:[...document.querySelectorAll('#main-story-year-axis, #main-story-color-axis')]
            .filter(el => el.getAttribute('aria-hidden') === 'false')
            .map(el => el.querySelector('.axis-domain').getBoundingClientRect().bottom),
          matrixLabels:document.getElementById('scene-guide').dataset.scene === 'matrix'
            ? [...document.querySelectorAll('#cities text')].map(el => el.getBoundingClientRect().bottom) : [],
          finaleLabels:[...document.querySelectorAll('.city-finale:not([hidden]) .city-finale-name')]
            .map(el => el.getBoundingClientRect().bottom),
          yearLabels:[...document.querySelectorAll('.boston-year-labels:not([hidden]) li')]
            .map(el => el.getBoundingClientRect().bottom),
          credits:[...document.querySelectorAll('.boston-river-map-credits:not([hidden])')]
            .filter(el => el.getClientRects().length)
            .map(el => el.getBoundingClientRect().top),
          contentTop:parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scene-content-top')),
          viewport:innerWidth, viewportHeight:innerHeight, scroll:document.documentElement.scrollWidth };
      });
      assert.ok(r.guide.y >= r.title.bottom + 8, 'Explanation clears title');
      assert.ok(r.guide.right <= r.viewport, 'Explanation fits viewport');
      assert.equal(r.alignment, 'center', 'Explanation text is center-aligned');
      assert.ok(Math.abs(r.guide.x + r.guide.width / 2 - r.viewport / 2) < 1, 'Explanation is horizontally centered');
      assert.ok(Math.abs(r.guide.bottom - (r.viewportHeight - Math.max(r.viewportHeight * .04, r.viewport < 700 ? 56 : 32))) < 1, 'Explanation sits below the images near the bottom');
      assert.ok(r.description.y >= r.heading.bottom + 1, 'Description starts on its own line below the heading');
      assert.ok(r.hintBox.y >= r.description.bottom + 3, 'Interaction hint starts on its own third line');
      assert.equal(r.scrollIcon, /\bscroll\b/i.test(r.hint), 'Only scrolling instructions show the scroll icon');
      for (const bottom of r.verticalAxes) assert.ok(bottom + 24 < r.guide.y, 'Year and color plots leave room for the caption');
      for (const bottom of r.matrixLabels) assert.ok(bottom + 24 < r.guide.y, 'All nine photo-grid city labels clear the caption');
      for (const bottom of r.finaleLabels) assert.ok(bottom + 16 < r.guide.y, 'Finale hover labels clear the caption');
      for (const bottom of r.yearLabels) assert.ok(bottom + 16 < r.guide.y, 'City year rows clear the caption');
      for (const top of r.credits) assert.ok(top >= r.guide.bottom + 2, 'Wrapped map credits clear the interaction hint');
      assert.ok(r.scroll <= r.viewport, 'No horizontal page overflow');
      assert.equal(r.scene.x, 0, 'Scene starts at the left of the viewport');
      assert.equal(r.scene.width, r.viewport, 'Scene retains the entire viewport width');
      assert.equal(r.passThrough, 'none', 'Explanation does not intercept interactions with the visualization');
      assert.equal(r.backing, 'none', 'Caption has no floating black panel');
      if(r.axisVisible) {
        assert.ok(r.tick.y >= r.title.bottom + 12, 'City axis clears the title');
        assert.ok(r.axis.bottom < r.guide.y, 'City axis stays above the lower caption');
      }
      if (r.viewport >= 700) {
        assert.equal(r.contentTop, 0, 'Desktop explanation does not reserve chart space');
        assert.ok(r.guide.height <= 66, 'Desktop caption fits in three compact lines');
      } else {
        assert.ok(r.contentTop >= r.title.bottom + 20 && r.contentTop < r.guide.y, 'Mobile plot retains its header spacing');
      }
    }
    for(const scene of ['cities','years','colors','finale','sphere']) {
      await open(scene); await key(scene); await bounds();
      if (screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-'+scene+'.png')});
    }
    await next(); await key('matrix'); await bounds();
    if (screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-matrix.png')});
    await next(); await key('chemistry'); await bounds();
    assert.equal(await page.locator('#color-note').count(),0);
    await page.locator('.color-slot').nth(1).click();
    assert.equal(await page.locator('.color-name').textContent(),'Deep red');
    assert.match(await page.locator('.color-material').textContent(),/Strontium/);
    if (screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-chemistry.png')});
    checks.push('Every main chapter updates its explanation; color names and colorants stay under the images');
    await open('cities');
    await page.locator('#axis').getByRole('button',{name:'Boston',exact:true}).click();
    await page.waitForTimeout(1000); await key('Boston:firework'); await bounds();
    if (screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-boston.png')});
    for(const scene of ['Boston:places','Boston:years','Boston:water:2','Boston:water:3','Boston:water:4','Boston:viewpoints','finale']) {
      if (scene !== 'Boston:places' && scene !== 'Boston:water:3') await page.keyboard.press('PageDown');
      await key(scene);
      if (scene === 'Boston:places') {
        await page.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
      }
      await bounds();
      if (scene !== 'Boston:water:2') await page.waitForTimeout(950);
      if(scene==='Boston:water:3' && screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-map.png')});
    }
    await page.keyboard.press('PageUp'); await page.waitForTimeout(750); await key('Boston:viewpoints');
    await page.locator('#axis').getByRole('button',{name:'San Francisco',exact:true}).click();
    await page.waitForTimeout(950); await key('San Francisco:firework');
    await page.locator('#site-home').click(); await page.waitForTimeout(750); await key('sphere');
    checks.push('Boston firework, places, years, river, maps, viewpoints and finale; city switching returns to its firework as on main');
    await open('viewpoints&city=Seattle'); await key('Seattle:viewpoints'); await bounds();
    assert.equal(await page.locator('.viewpoint-title').isVisible(), false, 'Viewpoint explanation uses the shared caption');
    assert.equal(await page.locator('.viewpoint-marks').evaluate(el => el.inert), false);
    if(screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-viewpoints.png')});
    for(const size of [{width:2560,height:1390},{width:1440,height:950},{width:768,height:1024},{width:390,height:844},{width:320,height:568},{width:844,height:390}]) {
      await page.setViewportSize(size);
      for(const scene of ['cities','years','colors','finale']) { await open(scene); await bounds(); }
      if(size.width===390 && screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-mobile.png')});
      await page.locator('#main-story-finale .city-finale-city').last().hover(); await bounds();
      await open('sphere'); await next(); await key('matrix'); await bounds();
      if(screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-matrix-'+size.width+'.png')});
      await open('cities');
      await page.locator('#axis').getByRole('button',{name:'Boston',exact:true}).click();
      await page.locator('#city-burst-trails').waitFor({state:'hidden'});
      await page.waitForTimeout(550);
      await key('Boston:places');
      await page.waitForFunction(() => document.getElementById('city-places').dataset.state === 'visible');
      await bounds();
      if(size.width===390 && screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-mobile-places.png')});
      await page.waitForTimeout(550); // Places has a 500 ms reading interval.
      await next(); await key('Boston:years'); await bounds();
      checks.push('Full-width centered plot, accessible city axis, places caption, and no horizontal overflow at '+size.width+'×'+size.height);
    }
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await open('sphere');
    await page.waitForFunction(()=>!document.getElementById('site-header').inert);
    await page.locator('#cloud').focus();
    await page.keyboard.press(']'); await page.keyboard.press('Enter');
    await page.waitForFunction(() => !document.getElementById('photo-field').inert);
    assert.equal(await page.locator('#photo-detail').evaluate(el=>el.open),false);
    await key('photos'); await bounds();
    const selectedId = await page.evaluate(()=>window.FIREWORK_CLOUD.photos[0].id);
    const selectedPhoto = await page.locator('#photo-field figure').filter({has:page.locator('img[src$="/'+selectedId+'.jpg"]')}).boundingBox();
    const title = await page.locator('#site-home').boundingBox();
    assert.ok(selectedPhoto.y >= title.y + title.height + 16, 'Selected photograph clears the mobile title');
    if (screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-mobile-photos.png')});
    checks.push('The closer photo view keeps its header clearance and uses the shared lower caption on a phone');
    assert.deepEqual(errors,[]); assert.deepEqual(failed,[]);
    console.log(JSON.stringify({checks,errors,failed},null,2));
  } catch(e) { if (screenshotDir) await page.screenshot({path:path.join(screenshotDir,'guide-failure.png')}); console.error({errors,failed}); throw e; }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
