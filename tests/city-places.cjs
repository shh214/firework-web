// Serve this repository, then run with Playwright installed.
// Optional environment: FIREWORK_URL, CHROME_PATH (same as the other browser suites).
const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const base = process.env.FIREWORK_URL || "http://127.0.0.1:8001/us-fireworks-scroll-three/";

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH,
    args: ["--enable-unsafe-swiftshader", "--autoplay-policy=no-user-gesture-required"] });
  const checks = [], errors = [], failed = [];
  async function newPage(reducedMotion = "no-preference", mobile = false, scene = 'cities') {
    const page = await browser.newPage({ reducedMotion, hasTouch: mobile,
      viewport: mobile ? { width: 390, height: 844 } : { width: 1920, height: 1080 } });
    page.setDefaultTimeout(20000);
    await page.addInitScript(() => {
      let factory;
      Object.defineProperty(window, 'createCityPlaces', {
        configurable: true,
        get: () => factory,
        set: implementation => { factory = options => {
          const component = implementation(options);
          window.testCityPlaces = component;
          return component;
        }; },
      });
      let burstFactory;
      window.cityBurstPlayCalls = [];
      Object.defineProperty(window, 'createCityBurst', {
        configurable: true,
        get: () => burstFactory,
        set: implementation => { burstFactory = (...options) => {
          const burst = implementation(...options), play = burst.play;
          burst.play = function (...args) {
            window.cityBurstPlayCalls.push({ city: args[4], at: performance.now(), step: document.getElementById('scene').dataset.cityStep });
            return play.apply(this, args);
          };
          return burst;
        }; },
      });
    });
    page.on("pageerror", error => errors.push(error.message));
    page.on("response", response => { if (response.status() >= 400) failed.push(response.url()); });
    await page.goto(new URL('?scene=' + scene, base).href, { waitUntil: "networkidle" });
    await page.waitForFunction(() => document.querySelectorAll(".city-axis-city").length === 9
      && !document.getElementById("axis").inert && window.FIREWORK_CITY_PLACES && window.CITY_SKYLINES);
    assert.equal(await page.locator("#failure").isVisible(), false);
    return page;
  }
  async function wheel(page, deltaY) {
    await page.evaluate(deltaY => window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true })), deltaY);
  }
  async function key(page, keyName) {
    // Card buttons correctly own their keyboard input. Give scene keys to the axis.
    await page.locator("#axis").focus();
    await page.keyboard.press(keyName);
  }
  async function step(page, expected) {
    await page.waitForFunction(expected => document.getElementById("scene").dataset.cityStep === expected, expected);
  }
  async function choose(page, city) {
    const normalize = value => value.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^newyork$/, "newyorkcity");
    const label = (await page.locator(".city-axis-city").allTextContents()).find(label => normalize(label) === normalize(city));
    assert.ok(label, "City selector exists for " + city);
    await page.locator("#axis").getByRole("button", { name: label, exact: true }).click();
    await step(page, "firework");
    await page.locator("#city-burst-trails").waitFor({ state: "hidden" });
    await page.waitForTimeout(600);
  }
  async function fullPlaces(page) {
    await page.waitForFunction(() => {
      const root = document.getElementById("city-places");
      return !root.hidden && !root.inert && root.dataset.state === "visible" && Number(root.dataset.progress) === 1;
    });
    await step(page, "places");
  }
  async function enterPlaces(page) {
    // City selection automatically enters places; no second gesture is needed.
    await fullPlaces(page);
  }
  async function years(page) {
    await step(page, "later");
    await page.waitForFunction(() => !document.getElementById("next-act").hidden
      && document.querySelector(".boston-year-labels").style.opacity === "1");
  }
  async function verifyReprise(page, city) {
    await fullPlaces(page);
    await page.waitForTimeout(550);
    const before = await page.evaluate(() => window.cityBurstPlayCalls.length);
    await page.evaluate(() => {
      const probe = window.repriseChrome = { samples: 0, burstFrames: 0, visiblePlacesFrames: 0, orderViolations: [], violations: [] };
      const guide = document.getElementById('scene-guide');
      probe.captionScenes = [];
      probe.minCaptionOpacity = 1;
      function inspect() {
        const caption = guide.dataset.scene;
        if (probe.captionScenes.at(-1) !== caption) probe.captionScenes.push(caption);
        probe.minCaptionOpacity = Math.min(probe.minCaptionOpacity, Number(getComputedStyle(guide).opacity));
        const step = document.getElementById('scene').dataset.cityStep;
        if (step === 'reprise') {
          probe.samples++;
          const burstVisible = !document.getElementById('city-burst-trails').hidden;
          if (burstVisible) probe.burstFrames++;
          const places = document.getElementById('city-places');
          const phase = document.getElementById('scene').dataset.reprisePhase;
          if (phase === 'burst' || phase === 'hold') {
            const visible = !places.hidden && Number(places.dataset.progress) === 1
              && [...places.querySelectorAll('.city-place-card')].every(card => Number(card.style.opacity) === 1);
            if (visible) probe.visiblePlacesFrames++;
            if ((!visible || !places.inert) && probe.orderViolations.length < 10) probe.orderViolations.push({ phase, hidden: places.hidden, progress: places.dataset.progress, inert: places.inert });
          }
          if (phase === 'exit' && burstVisible) probe.orderViolations.push({ phase, burstVisible });
          const year = Number(getComputedStyle(document.getElementById('main-story-year-axis')).opacity);
          const color = Number(getComputedStyle(document.getElementById('main-story-color-axis')).opacity);
          const finaleHidden = document.getElementById('main-story-finale').hidden;
          if ((year > .001 || color > .001 || !finaleHidden) && probe.violations.length < 10) probe.violations.push({ year, color, finaleHidden });
        }
        if (!probe.samples || step !== 'later') requestAnimationFrame(inspect);
      }
      requestAnimationFrame(inspect);
    });
    await key(page, 'PageDown');
    await step(page, 'reprise');
    await page.waitForFunction(before => window.cityBurstPlayCalls.length === before + 1, before);
    await years(page);
    await page.waitForTimeout(2700);
    const after = await page.evaluate(() => ({ calls: window.cityBurstPlayCalls, step: document.getElementById('scene').dataset.cityStep,
      yearsOpacity: document.querySelector('.boston-year-labels').style.opacity }));
    assert.equal(after.calls.length, before + 1, 'One down gesture replays exactly one selected-city burst');
    assert.equal(after.calls.at(-1).city, city);
    assert.equal(after.step, 'later', 'The replay automatically reaches research and does not loop back');
    assert.equal(after.yearsOpacity, '1', 'Research remains settled without a second gesture');
    const chrome = await page.evaluate(() => window.repriseChrome);
    assert.deepEqual(chrome.captionScenes, [city + ':places', city + ':years'], 'The replay keeps the Places caption until Years');
    assert.equal(chrome.minCaptionOpacity, 1, 'The caption stays visible throughout the hand-off');
    assert.ok(chrome.samples > 0 && chrome.burstFrames > 0, 'The replay is observed during its firework gather/burst');
    assert.deepEqual(chrome.violations, [], 'Main vertical axes and finale stay hidden throughout the replay');
    assert.ok(chrome.visiblePlacesFrames >= chrome.burstFrames, 'Skyline and all photos remain visible while the second firework plays');
    assert.deepEqual(chrome.orderViolations, [], 'Firework comes first, then places withdraw; visible cards are inert during the hand-off');
    assert.equal(await page.locator('#city-places').evaluate(root => root.hidden), true, 'Places have departed before the year analysis settles');
    return { city, burstCalls: after.calls.length - before };
  }
  async function verifyCards(page, city) {
    const result = await page.evaluate(city => {
      const root = document.getElementById("city-places");
      const normalize = value => value.toLowerCase().replace(/[^a-z0-9]/g, "").replace(/^newyork$/, "newyorkcity");
      const expected = window.FIREWORK_CITY_PLACES.places.filter(place => normalize(place.city) === normalize(city));
      const cards = [...root.querySelectorAll(".city-place-card")];
      const geometry = svg => [...svg.querySelectorAll("path,polyline,polygon,line,rect,circle,ellipse")]
        .map(node => [node.tagName, ...["d", "points", "x", "y", "x1", "y1", "x2", "y2", "width", "height", "cx", "cy", "r", "rx", "ry"]
          .map(key => node.getAttribute(key))]);
      const orthogonal = path => {
        const tokens = path.getAttribute('d').match(/[a-zA-Z]|-?\d+(?:\.\d+)?/g) || [];
        let x = 0, y = 0, segments = 0;
        for (let i = 0; i < tokens.length;) {
          const command = tokens[i++], beforeX = x, beforeY = y;
          if (command === 'M' || command === 'L') { x = Number(tokens[i++]); y = Number(tokens[i++]); }
          else if (command === 'H') x = Number(tokens[i++]);
          else if (command === 'V') y = Number(tokens[i++]);
          else return false;
          if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
          if (command !== 'M') {
            if (Math.abs(x - beforeX) > .01 && Math.abs(y - beforeY) > .01) return false;
            segments++;
          }
        }
        return segments > 0;
      };
      const svg = root.querySelector(".city-places-skyline svg");
      const source = new DOMParser().parseFromString(window.CITY_SKYLINES[expected[0].cityId], "image/svg+xml").documentElement;
      const archive = window.FIREWORK_VIEWPOINTS[expected[0].city] || [];
      const matchedViewpoints = expected.filter(place => place.displayCategory === 'Fireworks viewpoint'
        && place.analysisViewpoint?.labels?.some(label => archive.some(point => point.name === label
          && point.photos.some(id => place.analysisViewpoint.photoIds.includes(id)))));
      return { city: root.dataset.city, expected, matchedViewpoints: matchedViewpoints.map(place => place.id), ids: cards.map(card => card.dataset.placeId),
        photos: cards.map(card => { const img = card.querySelector("img"); return { loaded: !!img && img.complete && img.naturalWidth > 0,
          src: img?.getAttribute("src"), alt: img?.alt }; }),
        geometry: svg && geometry(svg), expectedGeometry: geometry(source),
        categories: cards.map(card => {
          const category = card.querySelector('.city-place-card-type');
          return { text: category?.textContent, hidden: !category || category.hidden, align: category && getComputedStyle(category).textAlign };
        }),
        positions: cards.map(card => ({ x: parseFloat(card.style.left), y: parseFloat(card.style.top) })),
        styles: cards.map(card => {
          const label = card.querySelector('.city-place-card-name');
          const labelBox = label.getBoundingClientRect(), photoBox = card.querySelector('img').getBoundingClientRect();
          return { width: card.getBoundingClientRect().width, labelAlign: getComputedStyle(label).textAlign,
            labelCenterError: Math.abs(labelBox.x + labelBox.width / 2 - photoBox.x - photoBox.width / 2),
            borders: [card, card.querySelector('.city-place-card-photo'), card.querySelector('img')].map(el => getComputedStyle(el).borderTopWidth) };
        }),
        leaderCount: root.querySelectorAll('.city-places-leaders path').length,
        anchors: expected.map(place => {
          const anchor = place.skylineAnchor;
          const cardLandmarkId = cards.find(card => card.dataset.placeId === place.id)?.dataset.landmarkId;
          const namedPath = anchor && [...svg.querySelectorAll('path[id]')].find(el => el.id === anchor.pathId);
          const leader = [...root.querySelectorAll('.city-places-leaders path')].find(el => el.dataset.placeId === place.id);
          if (!leader) return { anchor: !!anchor, pathId: namedPath?.id, leader: false, cardLandmarkId };
          const start = leader.getPointAtLength(0);
          const end = leader.getPointAtLength(leader.getTotalLength());
          const common = { anchor: !!anchor, pathId: namedPath?.id, leader: true, cardLandmarkId,
            connection: leader.dataset.connection, landmarkId: leader.dataset.landmarkId,
            anchorX: leader.dataset.anchorX, anchorY: leader.dataset.anchorY, leaderPathId: leader.dataset.pathId,
            orthogonal: orthogonal(leader), downwardLength: end.y - start.y };
          if (!anchor) return common;
          const expectedPoint = new DOMPoint(anchor.x, anchor.y).matrixTransform(svg.getScreenCTM());
          const actualPoint = new DOMPoint(start.x, start.y).matrixTransform(leader.getScreenCTM());
          return { ...common,
            error: Math.hypot(expectedPoint.x - actualPoint.x, expectedPoint.y - actualPoint.y) };
        }),
        dots: [...root.querySelectorAll('.city-places-leaders circle')].map(dot => ({ connection: dot.dataset.connection, landmarkId: dot.dataset.landmarkId })),
        visible: !!svg && svg.getBoundingClientRect().width > 0 && svg.getBoundingClientRect().height > 0,
        hidden: root.hidden, state: root.dataset.state };
    }, city);
    assert.equal(result.expected.length, 3, city + " has three supplied places");
    assert.equal(result.city, result.expected[0].cityId);
    assert.ok(result.matchedViewpoints.length >= 1, city + ' includes a viewing spot with an exact label/photo-ID link to the later analysis');
    assert.deepEqual(result.ids, result.expected.map(place => place.id), city + " replaces every card");
    result.photos.forEach((photo, index) => {
      assert.ok(photo.loaded, result.ids[index] + " photo is decoded");
      assert.ok(photo.src.endsWith(result.expected[index].image.src), result.ids[index] + " uses its own photograph");
      assert.equal(photo.alt, result.expected[index].image.alt);
      assert.ok(['night', 'twilight'].includes(result.expected[index].image.lighting), result.ids[index] + ' uses the curated night or twilight photograph');
    });
    assert.ok(result.visible && result.geometry.length > 0, city + " skyline is visible");
    assert.deepEqual(result.geometry, result.expectedGeometry, city + " uses its own skyline geometry");
    assert.equal(result.hidden, false);
    assert.equal(result.state, "visible");
    result.categories.forEach((category, index) => {
      assert.ok(result.expected[index].displayCategory, result.ids[index] + ' has an explicitly supplied classification');
      assert.equal(category.text, result.expected[index].displayCategory);
      assert.equal(category.hidden, false);
      assert.equal(category.align, 'center', result.ids[index] + ' classification is centered beneath its name');
    });
    result.styles.forEach(style => {
      assert.ok(style.width <= 210, 'Floating photographs stay small, including at 1920px');
      assert.ok(style.borders.every(width => parseFloat(width) === 0), 'Cards and photos have no frames');
      assert.equal(style.labelAlign, 'center', 'Thumbnail names are centered below their photographs');
      assert.ok(style.labelCenterError <= 1, 'Thumbnail label and photograph share the same center');
    });
    assert.equal(result.leaderCount, 3, city + ' draws one downward connector for each photograph');
    assert.equal(result.dots.length, result.expected.filter(place => place.skylineAnchor).length,
      'Only explicitly anchored landmarks receive endpoint markers');
    result.dots.forEach(dot => {
      assert.equal(dot.connection, 'landmark');
      assert.ok(result.expected.some(place => place.skylineAnchor?.landmarkId === dot.landmarkId));
    });
    result.anchors.forEach((anchor, index) => {
      const supplied = result.expected[index].skylineAnchor;
      assert.ok(anchor.leader, result.ids[index] + ' has its own connector');
      assert.equal(anchor.orthogonal, true, result.ids[index] + ' connector uses only straight vertical/horizontal segments');
      if (!supplied) {
        assert.equal(anchor.connection, 'context');
        assert.equal(anchor.cardLandmarkId, undefined, result.ids[index] + ' has no invented landmark association');
        assert.equal(anchor.landmarkId, undefined);
        assert.equal(anchor.leaderPathId, undefined);
        assert.equal(anchor.anchorX, undefined);
        assert.equal(anchor.anchorY, undefined);
        assert.ok(anchor.downwardLength >= 15, result.ids[index] + ' has a visible neutral connector down to the panorama');
        return;
      }
      assert.ok(anchor.anchor && anchor.leader && anchor.pathId, result.ids[index] + ' connects to a supplied original skyline path');
      assert.equal(anchor.connection, 'landmark');
      assert.equal(anchor.pathId, supplied.pathId, result.ids[index] + ' retains its original continuous skyline path reference');
      assert.equal(anchor.leaderPathId, supplied.pathId);
      assert.equal(anchor.landmarkId, supplied.landmarkId);
      assert.equal(anchor.cardLandmarkId, supplied.landmarkId);
      assert.ok(anchor.error < .75, result.ids[index] + ' leader ends at the exact supplied SVG coordinate');
    });
    if (result.expected.every(place => Number.isFinite(place.cardPosition?.x) && Number.isFinite(place.cardPosition?.y))) {
      assert.ok(new Set(result.expected.map(place => place.cardPosition.y)).size > 1, city + ' supplies varied vertical card positions');
      assert.ok(new Set(result.positions.map(position => Math.round(position.y))).size > 1, city + ' renders its vertical variation');
      const positions = result.expected.map(place => place.cardPosition).sort((a, b) => a.x - b.x);
      const gaps = positions.slice(1).map((position, index) => Math.hypot(position.x - positions[index].x, position.y - positions[index].y));
      assert.ok(Math.abs(gaps[0] - gaps[1]) >= 1, city + ' supplies uneven two-dimensional spacing');
    }
    return result.expected;
  }
  async function verifyDialog(page, place, checkNavigation = false) {
    const card = page.locator('.city-place-card[data-place-id="' + place.id + '"]');
    await card.click();
    await page.waitForFunction(() => document.getElementById("city-place-detail").open);
    await page.waitForFunction(() => {
      const img = document.querySelector(".city-place-detail-image");
      return img.complete && img.naturalWidth > 0;
    });
    const detail = await page.locator("#city-place-detail").evaluate(dialog => ({
      title: dialog.querySelector(".city-place-detail-title").textContent.trim(),
      address: dialog.querySelector(".city-place-detail-address").textContent.trim(),
      src: dialog.querySelector(".city-place-detail-image").getAttribute("src"),
      imageRight: dialog.querySelector('.city-place-detail-image').getBoundingClientRect().right,
      captionRight: dialog.querySelector('.city-place-detail-caption').getBoundingClientRect().right,
      captionAlign: getComputedStyle(dialog.querySelector('.city-place-detail-caption')).textAlign,
      text: dialog.textContent,
      summary: dialog.querySelector('.city-place-detail-summary').textContent.trim(),
      compactCredit: dialog.querySelector('.city-place-detail-credit').textContent.trim(),
      detailsOpen: dialog.querySelector('details').open,
      background: getComputedStyle(dialog).backgroundColor,
      border: getComputedStyle(dialog).borderTopWidth,
      closeWidth: dialog.querySelector('.city-place-detail-close').getBoundingClientRect().width,
      mapCount: dialog.querySelectorAll('[data-link="map"]').length,
      links: Object.fromEntries([...dialog.querySelectorAll("[data-link]")].map(link => [link.dataset.link, link.href])),
    }));
    assert.equal(detail.title, place.shortName || place.name, place.id + " short dialog title");
    assert.ok(detail.address.includes(place.address), place.id + " address");
    assert.ok(detail.src.endsWith(place.image.src), place.id + " dialog photograph");
    assert.equal(detail.captionAlign, 'right', place.id + ' enlarged caption is right-aligned');
    assert.ok(Math.abs(detail.captionRight - detail.imageRight) <= 1, place.id + ' caption aligns to the rendered photograph’s right edge');
    const concise = place.shortDescription || place.description;
    if (concise) assert.equal(detail.summary, concise, place.id + ' concise description');
    else assert.ok(place.summary.startsWith(detail.summary), place.id + ' first sentence of description');
    assert.ok(detail.text.includes(place.significance), place.id + ' full history remains in collapsed details');
    assert.equal(detail.detailsOpen, false, 'Credits and sources are collapsed by default');
    assert.equal(detail.mapCount, 1, 'Address provides the one Map link');
    assert.equal(detail.background, 'rgb(0, 0, 0)');
    assert.equal(parseFloat(detail.border), 0);
    assert.ok(detail.closeWidth <= 1, 'Dismiss control remains available to screen readers without a visible X');
    assert.ok(detail.compactCredit.includes(place.image.artist || place.image.attributionText));
    assert.ok(detail.compactCredit.includes(place.image.license));
    for (const [keyName, url] of Object.entries({ map: place.mapUrl, official: place.websiteUrl,
      source: place.image.sourcePage, license: place.image.licenseUrl })) {
      assert.equal(detail.links[keyName], new URL(url).href, place.id + " " + keyName + " link");
    }
    assert.ok(detail.text.includes(place.image.attributionText || place.image.artist), place.id + " photographer attribution");
    assert.ok(detail.text.includes(place.image.license), place.id + " license attribution");
    if (place.image.dateLabel) assert.ok(detail.text.includes(place.image.dateLabel.replace(/\s*\(EXIF\)$/, "")), place.id + " preserves photo date");
    if (checkNavigation) {
      await wheel(page, 700);
      await page.evaluate(() => {
        for (let i = 0; i < 6; i++) window.dispatchEvent(new WheelEvent("wheel", { deltaY: -80, cancelable: true }));
      });
      await page.keyboard.press("PageDown");
      assert.equal(await page.locator("#scene").getAttribute("data-city-step"), "places", "Open detail blocks scene navigation");
      assert.equal(await page.locator("#city-place-detail").evaluate(dialog => dialog.open), true);
    }
    if (checkNavigation) {
      // This hits padding on the full-screen content wrapper, not only the dialog backdrop.
      await page.mouse.click(12, 12);
      await page.waitForFunction(() => !document.getElementById('city-place-detail').open);
      assert.equal(await card.evaluate(button => button === document.activeElement), true, 'Blank black padding closes and restores focus');
      await card.click();
    }
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => !document.getElementById("city-place-detail").open);
    assert.equal(await card.evaluate(button => button === document.activeElement), true, "Closing detail restores card focus");
  }

  try {
    const timed = await newPage('no-preference', false, 'colors');
    await timed.waitForFunction(() => document.getElementById('main-story-color-axis').style.opacity === '1');
    await timed.evaluate(() => {
      const result = window.automaticPlacesTiming = {};
      let sawBurst = false;
      function inspect() {
        const now = performance.now(), root = document.getElementById('city-places');
        const burst = document.getElementById('city-burst-trails');
        if (!burst.hidden) sawBurst = true;
        if (sawBurst && burst.hidden) result.burstComplete ??= now;
        const paths = [...root.querySelectorAll('.city-places-skyline path')];
        if (!root.hidden && paths.some(path => Number(path.style.strokeDashoffset) < .999)) result.outlineStart ??= now;
        if (!root.hidden && paths.length && paths.every(path => Number(path.style.strokeDashoffset) < .0001)) result.outlineComplete ??= now;
        if (!root.hidden && window.testCityPlaces.fireworkOpacity < .9999) {
          result.fadeStart ??= now;
          if (!result.outlineComplete) result.fadedBeforeOutline = true;
        }
        if (!root.hidden && window.testCityPlaces.fireworkOpacity === 0) result.dotsGone ??= now;
        if ([...root.querySelectorAll('.city-place-card')].some(card => Number(card.style.opacity) > .01)) result.cardsStart ??= now;
        if (root.dataset.state === 'visible' && !root.inert) result.done = true;
        else requestAnimationFrame(inspect);
      }
      requestAnimationFrame(inspect);
    });
    await choose(timed, 'Boston');
    await timed.waitForFunction(() => window.automaticPlacesTiming.done);
    const timing = await timed.evaluate(() => window.automaticPlacesTiming);
    assert.ok(timing.outlineStart - timing.burstComplete >= 1850 && timing.outlineStart - timing.burstComplete <= 2250,
      'The skyline begins about 2 seconds after the firework completes, with no additional input');
    assert.equal(timing.fadedBeforeOutline, undefined, 'The firework stays fully visible throughout skyline drawing');
    assert.ok(timing.fadeStart >= timing.outlineComplete && timing.dotsGone >= timing.outlineComplete,
      'Firework fading starts only after the complete skyline is visible');
    assert.ok(timing.dotsGone - timing.outlineComplete >= 450 && timing.dotsGone - timing.outlineComplete <= 650,
      'The firework fades over about half a second after the outline finishes');
    assert.ok(timing.cardsStart >= timing.outlineComplete - 35, 'Cards follow the completed outline');
    checks.push({ automaticTiming: timing });
    checks.push({ normalMotionReprise: await verifyReprise(timed, 'Boston') });
    await timed.close();
    for (const motion of ["no-preference", "reduce"]) {
      const page = await newPage(motion);
      await choose(page, "Boston");
      // Observe in the page: driver round trips must not consume the 500 ms reading interval.
      await page.evaluate(() => {
        const root = document.getElementById("city-places");
        const send = deltaY => window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
        const report = window.placesDwellProbe = { done: false, progress: [] };
        const duringReveal = setInterval(() => {
          report.progress.push(Number(root.dataset.progress));
          send(180);
        }, 90);
        const observer = new MutationObserver(() => {
          if (root.dataset.state !== "visible" || root.inert) return;
          observer.disconnect();
          clearInterval(duringReveal);
          report.shown = performance.now();
          report.completePhotos = [...root.querySelectorAll(".city-place-card img")].every(img => img.complete && img.naturalWidth > 0);
          for (const delay of [0, 100, 200, 300, 400]) setTimeout(() => {
            send(180);
            if (root.dataset.state !== "visible") report.leftEarly = true;
          }, delay);
          setTimeout(() => {
            // 400 ms -> 520 ms is below the wheel reset gap. A leaked scroll budget would advance here.
            send(1);
            report.onePixelStayed = root.dataset.state === "visible";
            report.elapsed = performance.now() - report.shown;
            send(47);
            report.done = true;
          }, 520);
        });
        observer.observe(root, { attributes: true, attributeFilter: ["data-state", "inert"] });
      });
      await page.waitForFunction(() => window.placesDwellProbe.done);
      const probe = await page.evaluate(() => window.placesDwellProbe);
      assert.ok(probe.completePhotos, "Reading time starts after all three images load");
      assert.equal(probe.leftEarly, undefined, "Down input cannot leave during reading time");
      assert.equal(probe.onePixelStayed, true, "Animation/dwell input is discarded, not banked");
      assert.ok(probe.elapsed >= 500);
      if (motion === "no-preference") assert.ok(probe.progress.some(value => value > .1 && value < .9), "Normal reveal has intermediate frames");
      await years(page);
      await page.waitForTimeout(700);
      assert.equal(await page.locator(".boston-year-labels").evaluate(el => el.style.opacity), "1", "A single trigger settles and idles on years");

      // Return from years. At the exact full-visibility callback, up must work without a reading hold.
      await page.evaluate(() => {
        const root = document.getElementById("city-places");
        window.placesUpProbe = null;
        const observer = new MutationObserver(() => {
          if (root.dataset.state !== "visible" || root.inert) return;
          observer.disconnect();
          const shown = performance.now();
          const send = deltaY => window.dispatchEvent(new WheelEvent("wheel", { deltaY, cancelable: true }));
          // The first large event must count as only 80 pixels: 80 + 4*80 + 39 = 439.
          for (const delta of [-10000, -80, -80, -80, -80, -39]) send(delta);
          const stayed439 = root.dataset.state === "visible";
          send(-1);
          window.placesUpProbe = { stayed439, left440: root.dataset.state !== "visible", elapsed: performance.now() - shown };
        });
        observer.observe(root, { attributes: true, attributeFilter: ["data-state", "inert"] });
      });
      await key(page, "PageUp");
      await page.waitForFunction(() => window.placesUpProbe);
      const up = await page.evaluate(() => window.placesUpProbe);
      assert.equal(up.stayed439, true, "439 upward pixels stay on places, including the per-event cap");
      assert.equal(up.left440, true, "440 upward pixels return exactly one scene");
      assert.ok(up.elapsed < 500, "Up does not wait for reading time");
      await step(page, "firework");
      assert.equal(await page.locator("#axis [aria-current=true]").textContent(), "Boston");
      assert.equal(await page.locator("#next-act").evaluate(el => el.hidden), true);
      assert.equal(await page.locator("#city-places").evaluate(el => el.hidden), true);
      await page.waitForTimeout(2800);
      assert.equal(await page.locator('#scene').getAttribute('data-city-step'), 'firework', 'Up to firework does not restart the automatic reveal');
      await key(page, "PageUp");
      await step(page, "main");
      assert.equal(await page.locator("#axis [aria-current=true]").count(), 0);
      checks.push(motion + ": firework → places → years → places → firework → main; dwell, discarded input, 439/440 and release/idle");

      await choose(page, "Boston");
      await page.evaluate(() => {
        const root = document.getElementById("city-places");
        const result = window.continuousPlacesProbe = { done: false };
        const observer = new MutationObserver(() => {
          if (root.dataset.state === "visible" && !result.shown) result.shown = performance.now();
        });
        observer.observe(root, { attributes: true, attributeFilter: ["data-state"] });
        const interval = setInterval(() => {
          if (!document.getElementById("next-act").hidden) {
            clearInterval(interval); observer.disconnect();
            result.elapsed = performance.now() - result.shown; result.done = true;
          } else window.dispatchEvent(new WheelEvent("wheel", { deltaY: 180, cancelable: true }));
        }, 60);
      });
      await page.waitForFunction(() => window.continuousPlacesProbe.done);
      const continuous = await page.evaluate(() => window.continuousPlacesProbe);
      assert.ok(continuous.shown && continuous.elapsed >= 500, "Continuous down fully reveals places and holds them for 500 ms");
      await years(page);
      await page.waitForTimeout(700);
      assert.equal(await page.locator(".boston-year-labels").evaluate(el => el.style.opacity), "1");
      checks.push(motion + ": continuous downward input visits places before years and stops on release");
      await page.evaluate(() => {
        const result = window.continuousPlacesUp = { done: false, steps: [] };
        const interval = setInterval(() => {
          const current = document.getElementById("scene").dataset.cityStep;
          if (result.steps.at(-1) !== current) result.steps.push(current);
          if (current === "main") { clearInterval(interval); result.done = true; }
          else window.dispatchEvent(new WheelEvent("wheel", { deltaY: -80, cancelable: true }));
        }, 35);
      });
      await page.waitForFunction(() => window.continuousPlacesUp.done);
      assert.deepEqual(await page.evaluate(() => window.continuousPlacesUp.steps.filter(value => value !== "clearing")),
        ["later", "places", "firework", "main"], "Continuous upward input returns through every adjacent scene");
      checks.push(motion + ": continuous upward input returns years → places → firework → main");
      await page.close();
    }

    const catalog = await newPage("reduce");
    const cityNames = await catalog.locator(".city-axis-city").allTextContents();
    assert.equal(new Set(cityNames).size, 9);
    let dialogs = 0;
    const layouts = new Set();
    for (const city of cityNames) {
      await choose(catalog, city);
      await enterPlaces(catalog);
      await catalog.waitForTimeout(600);
      const places = await verifyCards(catalog, city);
      layouts.add(JSON.stringify(places.map(place => place.cardPosition)));
      for (const [index, place] of places.entries()) {
        await verifyDialog(catalog, place, index === 0);
        dialogs++;
      }
    }
    assert.equal(dialogs, 27);
    assert.equal(layouts.size, cityNames.length, 'Each city has its own irregular card positions');
    checks.push("All nine cities have distinct irregular card positions, three centered classifications and three connectors with honest landmark/context identities; all 27 dialogs retain right-edge caption alignment and attribution");
    assert.equal(await catalog.evaluate(() => document.activeElement.classList.contains("city-place-card")), true);
    const finalCity = await catalog.locator('#axis [aria-current=true]').textContent();
    checks.push({ reducedMotionReprise: await verifyReprise(catalog, finalCity) });
    await key(catalog, "PageUp");
    await fullPlaces(catalog);
    checks.push("After Escape restores card focus, PageDown still reaches years and PageUp returns to places");
    await catalog.waitForTimeout(550);
    await key(catalog, 'PageDown');
    await step(catalog, 'reprise');
    await catalog.locator('#city-burst-trails').waitFor({ state: 'visible' });
    await catalog.locator('#site-home').click();
    await catalog.waitForFunction(() => document.getElementById('cloud').classList.contains('rotatable'));
    await catalog.locator('#home-fade').waitFor({ state: 'hidden' });
    const callsAfterHome = await catalog.evaluate(() => window.cityBurstPlayCalls.length);
    await catalog.waitForTimeout(5400);
    assert.equal(await catalog.locator('#next-act').evaluate(el => el.hidden), true, 'Home cancels the pending replay-to-years handoff');
    assert.equal(await catalog.locator('#city-places').evaluate(el => el.hidden), true);
    assert.equal(await catalog.locator('#axis [aria-current=true]').count(), 0);
    assert.equal(await catalog.evaluate(() => window.cityBurstPlayCalls.length), callsAfterHome, 'No stale replay starts after Home');
    checks.push('Home during reprise cancels the active burst and its automatic research handoff');
    await catalog.close();

    const interrupted = await newPage();
    await choose(interrupted, "Boston");
    await interrupted.waitForFunction(() => {
      const root = document.getElementById("city-places");
      return root.dataset.state === "revealing" && Number(root.dataset.progress) > .08 && Number(root.dataset.progress) < .8;
    });
    await interrupted.locator("#axis").getByRole("button", { name: "Seattle", exact: true }).click();
    await interrupted.waitForTimeout(80);
    await choose(interrupted, "Nashville");
    await enterPlaces(interrupted);
    await interrupted.waitForTimeout(700);
    await verifyCards(interrupted, "Nashville");
    checks.push("Rapid city changes cancel an unfinished places reveal and retain only the final city's cards and skyline");
    await key(interrupted, 'PageDown');
    await step(interrupted, 'reprise');
    await interrupted.locator('#city-burst-trails').waitFor({ state: 'visible' });
    await choose(interrupted, 'Seattle');
    await enterPlaces(interrupted);
    await interrupted.waitForTimeout(700);
    assert.equal(await interrupted.locator('#city-places').getAttribute('data-city'), 'seattle');
    assert.equal(await interrupted.locator('#next-act').evaluate(el => el.hidden), true, 'Switching cities cancels the previous reprise handoff');
    checks.push('City switching during reprise retains the new city and cancels the old research handoff');
    await choose(interrupted, "Boston");
    await interrupted.waitForFunction(() => document.getElementById("city-places").dataset.state === "revealing"
      && Number(document.getElementById("city-places").dataset.progress) > .1);
    const origin = await interrupted.evaluate(() => performance.timeOrigin);
    await interrupted.locator("#site-home").click();
    await interrupted.waitForFunction(() => document.getElementById("cloud").classList.contains("rotatable")
      && document.getElementById("city-places").hidden);
    await interrupted.locator("#home-fade").waitFor({ state: "hidden" });
    await interrupted.waitForTimeout(5400);
    assert.equal(await interrupted.evaluate(() => performance.timeOrigin), origin, "Home stays on the same document");
    assert.deepEqual(await interrupted.evaluate(() => ({
      sphere: new URLSearchParams(location.search).get("scene"), places: document.getElementById("city-places").hidden,
      next: document.getElementById("next-act").hidden, dialog: document.getElementById("city-place-detail").open,
      globe: document.getElementById("cloud").classList.contains("rotatable"),
    })), { sphere: "sphere", places: true, next: true, dialog: false, globe: true });
    checks.push("Home during reveal cancels pending work; the globe remains visible after old animation callbacks would have fired");
    await interrupted.close();

    const pendingHome = await newPage();
    await choose(pendingHome, 'Boston');
    assert.equal(await pendingHome.locator('#city-places').evaluate(root => root.hidden), true, 'Automatic reveal is still pending');
    await pendingHome.locator('#site-home').click();
    await pendingHome.waitForFunction(() => document.getElementById('cloud').classList.contains('rotatable'));
    await pendingHome.waitForTimeout(5400);
    assert.equal(await pendingHome.locator('#city-places').evaluate(root => root.hidden), true, 'Home cancels the queued 2-second reveal');
    assert.equal(await pendingHome.locator('#axis [aria-current=true]').count(), 0);
    checks.push('Home during the completed-firework hold cancels its pending automatic reveal');
    await pendingHome.close();

    const mobile = await newPage("reduce", true);
    await choose(mobile, "Washington DC");
    await enterPlaces(mobile);
    const mobilePlaces = await verifyCards(mobile, "Washington DC");
    const place = mobilePlaces.reduce((longest, current) => current.address.length > longest.address.length ? current : longest);
    await mobile.locator('.city-place-card[data-place-id="' + place.id + '"]').click();
    await mobile.waitForFunction(() => document.getElementById("city-place-detail").open);
    const bounds = await mobile.locator("#city-place-detail").evaluate(dialog => {
      const rect = dialog.getBoundingClientRect();
      return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        width: innerWidth, height: innerHeight, dialogOverflow: dialog.scrollWidth - dialog.clientWidth,
        pageOverflow: document.documentElement.scrollWidth - innerWidth };
    });
    assert.ok(bounds.left >= -1 && bounds.right <= bounds.width + 1 && bounds.top >= -1 && bounds.bottom <= bounds.height + 1,
      "Mobile detail stays within the viewport");
    assert.ok(bounds.dialogOverflow <= 1 && bounds.pageOverflow <= 1, "Mobile address/source text has no horizontal overflow");
    await mobile.keyboard.press("Escape");
    await fullPlaces(mobile);
    await mobile.waitForTimeout(600);
    await mobile.locator("#axis").focus();
    await mobile.evaluate(() => {
      const target = document.getElementById("scene");
      const touch = y => new Touch({ identifier: 1, target, clientX: 190, clientY: y });
      target.dispatchEvent(new TouchEvent("touchstart", { touches: [touch(700)], bubbles: true, cancelable: true }));
      target.dispatchEvent(new TouchEvent("touchmove", { touches: [touch(600)], bubbles: true, cancelable: true }));
      window.continuePlacesSwipe = () => {
        target.dispatchEvent(new TouchEvent("touchmove", { touches: [touch(300)], bubbles: true, cancelable: true }));
        target.dispatchEvent(new TouchEvent("touchend", { touches: [], bubbles: true, cancelable: true }));
      };
    });
    await years(mobile);
    await mobile.waitForTimeout(600);
    await mobile.evaluate(() => {
      window.continuePlacesSwipe();
      document.getElementById("axis").dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown", repeat: true, bubbles: true, cancelable: true }));
    });
    await mobile.waitForTimeout(150);
    assert.equal(await mobile.locator(".boston-year-labels").evaluate(el => el.style.opacity), "1", "One swipe and held-key repeats cannot skip another scene");
    checks.push("390px mobile: three photos, exact anchors, minimal dialog without overflow, one scene per swipe and ignored key repeats");
    await mobile.close();
    assert.deepEqual(errors, [], "No page errors");
    assert.deepEqual(failed, [], "No failed assets");
    console.log(JSON.stringify({ checks, cities: cityNames.length, dialogs, errors, failed }, null, 2));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
