(() => {
  "use strict";

  const stage = document.getElementById("scene");
  const canvas = document.getElementById("cloud");
  const names = document.getElementById("cities");
  const sphere = window.FIREWORK_SPHERE;
  const cloud = window.FIREWORK_CLOUD;
  const compactness = 1.29, photoSize = 0.81;
  const cityPlacementEnd = .60;
  const readingTime = 500;
  const clamp01 = n => Math.max(0, Math.min(1, n));
  function smooth(n) {
    const t = clamp01(n);
    return t * t * (3 - 2 * t);
  }
  function meanCenters(frames, groups, count) {
    const centers = Array.from({ length: count }, () => ({ x: 0, y: 0, n: 0 }));
    for (let i = 0; i < groups.length; i++) {
      const center = centers[groups[i]];
      center.x += frames[i * 6];
      center.y += frames[i * 6 + 1];
      center.n++;
    }
    for (const center of centers) {
      center.x /= center.n;
      center.y /= center.n;
    }
    return centers;
  }

  async function start() {
    const originalCircles = window.FIREWORK_CIRCLES;
    const { matrix, bubbles } = window.createFireworkCityLayout(window.FIREWORK_MATRIX, originalCircles);
    if (cloud.photos.length !== sphere.ids.length || cloud.photos.length !== matrix.rects.length ||
        cloud.photos.some((photo, i) => photo.id !== sphere.ids[i] || photo.id !== matrix.photoIds[i])) {
      throw new Error("Photo IDs do not match the sphere and matrix layouts.");
    }
    const atlas = new Image();
    atlas.src = "fireworks-atlas.webp?v=058e6a85";
    // Load the actual label faces before measuring the city grid and chart gutters.
    // A font failure still leaves the visualization usable with the CSS fallback.
    await Promise.all([
      atlas.decode(),
      document.fonts.load('400 16px "Barlow"').catch(() => []),
      document.fonts.load('500 16px "Barlow"').catch(() => []),
    ]);
    const matrixInset = matrix.sideInset ?? 0;
    const sideMarginRatio = 2 * matrixInset / matrix.width;
    const photoIndex = new Map(matrix.photoIds.map((id, i) => [id, i]));
    const circles = new Array(matrix.photoIds.length);
    const circleOrder = bubbles.circles.map(([id, city, x, y, radius, family]) => {
      const i = photoIndex.get(id);
      if (i === undefined || circles[i] ||
          matrix.labels[matrix.groups[i]].text !== bubbles.cities[city][0]) {
        throw new Error("Circle and matrix records disagree for photo " + id);
      }
      circles[i] = { id, city, x, y, radius, family, color: bubbles.palette[family] };
      return i;
    });
    if (circleOrder.length !== circles.length) throw new Error("Incomplete circle layout");
    const renderer = window.createFireworkRenderer(canvas, atlas, cloud, circles, bubbles.alpha);
    const openingBurst = window.createOpeningBurst(document.getElementById("burst-trails"), circles);
    const count = cloud.photos.length;
    const source = new Float32Array(count * 6), target = new Float32Array(count * 6);
    const frame = new Float32Array(count * 6);
    const order = Uint16Array.from(cloud.photos, (_, i) => i);
    const tiles = cloud.photos.map((photo, i) => ({
      point: sphere.points[i],
      aspectX: photo.w / Math.max(photo.w, photo.h),
      aspectY: photo.h / Math.max(photo.w, photo.h),
    }));
    const labels = matrix.labels.map(({text}) => {
      const node = document.createElementNS("http://www.w3.org/2000/svg", "text");
      node.textContent = text;
      names.append(node);
      return node;
    });
    const endFrame = new Float32Array(count * 6);
    const mainStoryMotion = { position: 0 };
    let mainStoryFrames = [], mainStoryStep = 0, mainStoryReadyAt = Infinity;
    const fireworkPositions = new Float32Array(count * 2);
    const circlesByCity = bubbles.cities.map(() => []);
    for (const index of circleOrder) circlesByCity[circles[index].city].push(index);
    const yearAxis = document.getElementById("main-story-year-axis");
    const yearLayout = window.createMainStoryYearLayout(yearAxis, circles, circlesByCity, cloud.photos,
      window.FIREWORK_PHOTO_CAPTIONS);
    const colorAxis = document.getElementById("main-story-color-axis");
    const colorLayout = window.createMainStoryColorLayout(colorAxis, circles, circlesByCity,
      window.FIREWORK_PHOTO_COLOR_PIXELS);
    const yearStep = Number(Boolean(yearLayout));
    const colorStep = yearStep + 1;
    const finaleStep = colorStep + 1;
    const verticalAxes = yearLayout ? [[yearAxis, yearStep], [colorAxis, colorStep]] : [[colorAxis, colorStep]];
    const entry = new URLSearchParams(window.location.search).get("scene");
    let enterSphere = entry === "sphere";
    let entryStep = { cities: 0, years: yearStep, colors: colorStep, finale: finaleStep }[entry];
    let openViewpoints = entry === "viewpoints";
    let openPlaces = entry === "places";
    const axis = document.getElementById("axis");
    const axisTicks = axis.querySelector(".city-axis-ticks");
    const entries = document.getElementById("city-entries");
    const matrixRunway = document.getElementById("matrix-runway");
    const colorRunway = document.getElementById("color-runway");
    const cityHold = document.getElementById("third-act-hold");
    const nextAct = document.getElementById("next-act");
    const nextActTitle = document.getElementById("next-act-title");
    const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
    const sceneGuide = window.createSceneGuide(document.getElementById("scene-guide"), reducedMotion);
    const siteHeader = document.getElementById("site-header");
    let titleRevealed = false, titleReady = true;
    function revealTitle(immediate) {
      if (titleRevealed) return;
      titleRevealed = true;
      titleReady = false;
      siteHeader.removeAttribute("data-intro-hidden");
      const duration = immediate || reducedMotion.matches ? 0 : 1;
      sceneGuide.reveal(duration);
      gsap.fromTo(siteHeader, { autoAlpha: 0 }, { autoAlpha: 1, duration, ease: "sine.inOut",
        clearProps: "opacity,visibility", onComplete() {
          siteHeader.inert = false;
          titleReady = true;
          requestDraw();
        } });
    }
    const cityBurst = window.createCityBurst(document.getElementById("city-burst-trails"), circles, reducedMotion, requestDraw);
    const colorExplanation = window.createColorExplanation(
      document.getElementById("color-explanation"), circles, photoIndex, smooth, reducedMotion, requestDraw,
      { handlesScroll: handlesCityScroll, canAdvance: canAdvanceCity, advance: advanceCity, syncScroll: syncCityScroll },
      readingTime,
      () => titleReady,
    );
    const placesElement = document.getElementById("city-places");
    const cityPlaces = window.createCityPlaces({
      root: placesElement, reducedMotion, requestDraw, readingTime,
      onDialogChange(open) {
        colorExplanation.scroll.suspend(open);
        requestDraw();
      },
    });
    let leavingPlaces = false;
    let cityAutoReveal = null;
    let cityHomePending = false;
    let cityRepriseHold = null, cityReprisePhase = "idle", cityRepriseVersion = 0;
    function cancelCityReprise() {
      cityRepriseVersion += 1;
      cityRepriseHold?.kill();
      cityRepriseHold = null;
      cityReprisePhase = "idle";
    }
    function cancelAutomaticPlaces() {
      cityAutoReveal?.kill();
      cityAutoReveal = null;
    }
    function queueAutomaticPlaces(index) {
      cancelAutomaticPlaces();
      if (cityHomePending) return;
      // The completed burst holds for two seconds, then the skyline begins.
      // The dots stay visible until the skyline has finished drawing.
      cityAutoReveal = gsap.delayedCall(2, () => {
        cityAutoReveal = null;
        if (selectedCity === index && cityStep === "firework") showCityPlaces();
      });
    }
    const explanationIndices = new Set(colorExplanation.slots.map(({ index }) => index));
    const explanationOrder = circleOrder.filter(index => explanationIndices.has(index));
    const remainingCircles = circleOrder.filter(index => !explanationIndices.has(index));
    const waterProfiles = new Map(window.FIREWORK_CITY_WATER_MAPS
      .filter(city => window.FIREWORK_WATER_STORY_CITIES.has(city.slug)).map(city => [city.city, city]));
    const waterCities = new Map();
    function getWaterCity(index) {
      if (!waterCities.has(index)) {
        const [name] = bubbles.cities[index];
        // Year counts and water layouts use the photos originally taken in this city.
        const originalCity = originalCircles.cities.findIndex(([city]) => city === name);
        const photos = new Set(originalCircles.circles.filter(([, city]) => city === originalCity).map(([id]) => id));
        const records = bubbles.circles.filter(([, city]) => city === index);
        const map = waterProfiles.get(name);
        waterCities.set(index, {
          name, records, localRecords: records.filter(([id]) => photos.has(id)),
          profile: map && window.createCityWaterProfile(map),
        });
      }
      return waterCities.get(index);
    }
    const cityNames = bubbles.cities.map(([name]) => name);
    const waterStory = window.createCityWaterStory(
      document.getElementById("boston-river"),
      bubbles.palette,
      id => {
        const index = photoIndex.get(id);
        return [fireworkPositions[index * 2], fireworkPositions[index * 2 + 1], endFrame[index * 6 + 2] / 2];
      },
      bubbles.alpha,
      reducedMotion,
      requestDraw,
      readingTime,
      { names: cityNames, getCity: getWaterCity, selectCity: index => selectCity(index, "water-finale") },
    );
    const mainFinaleElement = document.getElementById("main-story-finale");
    const mainFinaleCredits = document.getElementById("main-story-finale-credits");
    const mainFinale = window.createCityFinale(mainFinaleElement, cityNames,
      index => selectCity(index, "main-finale"), waterStory.mapWidth, waterStory.mapHeight, requestDraw);
    let mainFinaleLayouts, mainFinalePointer, finaleFocusCity = -1;
    const mainFinaleProgress = () => clamp01(mainStoryMotion.position - colorStep);
    const fireworkPhoto = window.createCityPhotoPreview(stage, "city-firework-photo");
    const fireworkHighlight = stage.querySelector(".city-firework-highlight");
    let stagePointer;
    const cityMotion = { bloom: 0 };
    const burstFrom = new Float32Array(frame.length);
    let selectedCity = -1, cityStep = "main";
    const cityHasWaterStory = (index = selectedCity) => {
      const name = bubbles.cities[index]?.[0];
      return name === "Boston" || waterProfiles.has(name);
    };
    let cityStart, cityOffset, axisHeight;
    let pageTween, cityReadyAt = Infinity;
    const cityColumns = bubbles.cities.map((_, index) => {
      const column = document.createElement("div");
      column.className = "city-entry";
      column.addEventListener("click", () => selectCity(index));
      entries.append(column);
      return column;
    });
    const axisButtons = bubbles.cities.map(([name], index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "city-axis-city";
      const label = document.createElement("span");
      label.textContent = name;
      button.append(label);
      button.addEventListener("click", () => selectCity(index));
      button.addEventListener("pointerenter", event => {
        if (event.pointerType !== "touch") cityColumns[index].classList.add("is-previewed");
      });
      button.addEventListener("pointerleave", () => cityColumns[index].classList.remove("is-previewed"));
      axis.append(button);
      return button;
    });
    function axisElement(tag, attrs) {
      const el = document.createElementNS(names.namespaceURI, tag);
      for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
      axisTicks.append(el);
      return el;
    }
    const firstAnchor = bubbles.cities[0][1];
    const anchorStep = bubbles.cities[1][1] - firstAnchor;
    const fieldStart = firstAnchor - anchorStep / 2;
    const clusterTop = Math.min(...circles.map(({ y, radius }) => y - radius));
    const clusterBottom = Math.max(...circles.map(({ y, radius }) => y + radius));

    function showAxisSelection() {
      axis.querySelector("[aria-current]")?.removeAttribute("aria-current");
      axis.toggleAttribute("data-selected", selectedCity >= 0);
      axisButtons[selectedCity]?.setAttribute("aria-current", "true");
    }

    function fitFirework() {
      const { x } = projectCircleField(width, height);
      window.layoutCityFirework(circlesByCity[selectedCity], endFrame, fireworkPositions,
        x(bubbles.cities[selectedCity][1]), width, height, axisHeight);
    }

    function selectCity(index, origin = "axis") {
      const fromMainFinale = origin === "main-finale";
      const fromWaterFinale = origin === "water-finale";
      if (fromMainFinale && (selectedCity >= 0 || mainStoryMotion.position !== finaleStep)) return;
      if (fromWaterFinale && (cityStep !== "later" || !waterStory.atFinale)) return;
      if (origin === "axis" && (axis.inert || index === selectedCity && cityStep !== "clearing")) return;
      if (origin === "axis" && !axis.contains(document.activeElement)) axis.focus({ preventScroll: true });
      const returning = !nextAct.hidden;
      if (selectedCity < 0) cityOffset = window.scrollY - cityStart;
      // Capture before cancelling so rapid switches continue from the visible dots.
      if (selectedCity >= 0) composeCityFrame();
      else composeMainStoryFrame();
      burstFrom.set(frame);
      cancelAutomaticPlaces();
      cancelCityReprise();
      cityPlaces.reset();
      leavingPlaces = false;
      cityBurst.cancel();
      window.fireworkAudio?.stopBurst();
      pageTween?.kill();
      pageTween = null;
      gsap.killTweensOf(cityMotion);
      selectedCity = index;
      window.fireworkAudio?.prepareCity(cityNames[index]);
      cityPlaces.setCity(cityNames[index]);
      cityStep = "firework";
      cityMotion.bloom = 0;
      cityReadyAt = Infinity;
      fitFirework();
      showAxisSelection();
      cityBurst.play(burstFrom, circlesByCity[index], width, height, cityNames[index], () => {
        cityMotion.bloom = 1;
        queueAutomaticPlaces(index);
        if (fromMainFinale) {
          axis.inert = false;
          axis.focus({ preventScroll: true });
        }
      }, returning);
      if (returning) scrollBetweenScenes(cityScrollTop, () => {
        hideNextAct();
        cityBurst.resume();
        if (fromWaterFinale) {
          axis.inert = false;
          axis.focus({ preventScroll: true });
        }
      });
      requestDraw();
    }

    const cityScrollTop = () => cityStart + Math.max(1, Math.min(cityHold.offsetHeight, cityOffset));
    const scrollPage = top => window.scrollTo({ top, behavior: "instant" });

    function clearCity() {
      window.fireworkAudio?.stopCity();
      cancelAutomaticPlaces();
      cancelCityReprise();
      cityPlaces.reset();
      leavingPlaces = false;
      cityBurst.cancel();
      window.fireworkAudio?.stopBurst();
      cityStep = "clearing";
      gsap.killTweensOf(cityMotion);
      gsap.to(cityMotion, {
        bloom: 0, duration: reducedMotion.matches ? 0 : .75, ease: "power2.inOut", onUpdate: requestDraw,
        onComplete() {
          const button = axisButtons[selectedCity];
          entries.hidden = false;
          if (mainStoryMotion.position === finaleStep && document.activeElement === axis) finaleFocusCity = selectedCity;
          else if (document.activeElement === axis) button.focus({ preventScroll: true });
          selectedCity = -1;
          cityStep = "main";
          mainStoryReadyAt = Infinity;
          showAxisSelection();
          requestDraw();
        },
      });
    }

    function showNextActCity(openViewpoints = false) {
      const name = bubbles.cities[selectedCity][0];
      nextAct.dataset.city = name;
      nextActTitle.textContent = "Act IV · " + name;
      const hasWater = cityHasWaterStory();
      nextAct.toggleAttribute("data-water-scene", hasWater);
      if (hasWater) waterStory.setVisible(true, getWaterCity(selectedCity), openViewpoints);
    }

    function hideNextAct() {
      nextAct.hidden = true;
      waterStory.setVisible(false);
    }

    let openingReplay;
    const endingTransition = window.createEndingTransition({
      reducedMotion,
      getTarget: () => ({ x: width / 2, y: (height + contentTop) / 2 }),
      onStart() { colorExplanation.scroll.suspend(true); },
      onReset() { showHome(true); },
      onComplete(completed) {
        if (completed) {
          // Keep scroll input suspended for one second after the spark is fully
          // visible, then replay the existing opening burst without another gesture.
          openingReplay = gsap.delayedCall(1, () => {
            openingReplay = null;
            colorExplanation.scroll.suspend(false);
            colorExplanation.scroll.playOpening();
            requestDraw();
          });
        } else colorExplanation.scroll.suspend(false);
        if (document.activeElement !== document.getElementById("music-toggle")) canvas.focus({ preventScroll: true });
        requestDraw();
      },
    });

    function returnToOpening() {
      window.fireworkAudio?.stopCity();
      window.fireworkAudio?.stopBurst();
      let dots;
      if (selectedCity >= 0) dots = waterStory.endingDots();
      else {
        composeMainStoryFrame();
        const bounds = stage.getBoundingClientRect();
        dots = circleOrder.filter(index => frame[index * 6 + 2] > 0 && frame[index * 6 + 5] > 0).map(index => {
          const k = index * 6;
          return { x: bounds.left + frame[k], y: bounds.top + frame[k + 1], radius: frame[k + 2] / 2,
            color: circles[index].color, alpha: frame[k + 5] * bubbles.alpha };
        });
      }
      endingTransition.start(dots);
    }

    window.createHomeTransition(document.getElementById("site-home"), {
      reducedMotion,
      onStart() {
        cityHomePending = true;
        window.fireworkAudio?.stopCity();
        window.fireworkAudio?.stopBurst();
        cancelAutomaticPlaces();
        cancelCityReprise();
        endingTransition.cancel();
        openingReplay?.kill();
        openingReplay = null;
        colorExplanation.scroll.suspend(true);
      },
      onBlack: showHome,
      onComplete() {
        cityHomePending = false;
        colorExplanation.scroll.suspend(false);
        if (document.activeElement !== document.getElementById("music-toggle")) canvas.focus({ preventScroll: true });
        requestDraw();
      },
    });

    function showHome(opening = false) {
      window.fireworkAudio?.stopCity();
      cancelAutomaticPlaces();
      cancelCityReprise();
      cityPlaces.reset();
      leavingPlaces = false;
      pageTween?.kill();
      pageTween = null;
      cityBurst.cancel();
      window.fireworkAudio?.stopBurst();
      gsap.killTweensOf(cityMotion);
      gsap.killTweensOf(mainStoryMotion);
      cityMotion.bloom = 0;
      selectedCity = -1;
      cityStep = "main";
      cityReadyAt = mainStoryReadyAt = Infinity;
      mainStoryStep = mainStoryMotion.position = 0;
      finaleFocusCity = -1;
      mainFinalePointer = stagePointer = undefined;
      mainFinale.setPointer(undefined);
      drag = null;
      keyboardPhoto = -1;
      insideGlobe = false;
      explorer.reset();
      hideNextAct();
      gsap.set(nextAct, { clearProps: "opacity" });
      overviewPreview.hide();
      fireworkPhoto.hide();
      fireworkHighlight.hidden = true;
      for (const column of cityColumns) column.classList.remove("is-previewed");
      showAxisSelection();
      if (opening) colorExplanation.scroll.showOrigin();
      else colorExplanation.scroll.showSphere();
      const url = new URL(location.href);
      if (opening) url.searchParams.delete("scene");
      else url.searchParams.set("scene", "sphere");
      if (opening) url.searchParams.delete("city");
      url.searchParams.delete("effects");
      url.searchParams.delete("burst");
      history.replaceState(history.state, "", url);
      requestDraw();
    }

    function showCityPlaces(settled = false) {
      cancelAutomaticPlaces();
      cancelCityReprise();
      cityStep = "places";
      cityPlaces.setSuspended(false);
      leavingPlaces = false;
      cityReadyAt = Infinity;
      cityPlaces.setCity(cityNames[selectedCity]);
      if (settled) cityPlaces.showSettled();
      else cityPlaces.reveal();
      requestDraw();
    }

    function replayCityIntoYears() {
      cancelAutomaticPlaces();
      cancelCityReprise();
      if (placesElement.contains(document.activeElement)) axis.focus({ preventScroll: true });
      cityStep = "reprise";
      cityReadyAt = Infinity;
      leavingPlaces = false;
      cityPlaces.setSuspended(true);
      startCityReprise();
      requestDraw();
    }

    function startCityReprise() {
      cityReprisePhase = "burst";
      stage.dataset.reprisePhase = "burst";
      const index = selectedCity, version = cityRepriseVersion;
      // Replay against the still-visible panorama. Its cards and line drawing
      // only leave after this burst has finished.
      burstFrom.set(frame);
      for (let k = 5; k < burstFrom.length; k += 6) burstFrom[k] = 0;
      cityMotion.bloom = 0;
      fitFirework();
      cityBurst.play(burstFrom, circlesByCity[index], width, height, cityNames[index], () => {
        if (version !== cityRepriseVersion || selectedCity !== index || cityStep !== "reprise") {
          // Home cancels the hand-off immediately while its cover is still fading.
          // If this same burst finishes underneath it, keep its settled dot frame.
          if (cityHomePending && selectedCity === index && cityStep === "reprise") cityMotion.bloom = 1;
          return;
        }
        cityMotion.bloom = 1;
        cityReprisePhase = "hold";
        stage.dataset.reprisePhase = "hold";
        // Give the complete firework its normal reading interval before the
        // automatic hand-off; downward input during the sequence is discarded.
        cityRepriseHold = gsap.delayedCall(readingTime / 1000, () => {
          cityRepriseHold = null;
          if (version === cityRepriseVersion && selectedCity === index && cityStep === "reprise") {
            cityReprisePhase = "exit";
            stage.dataset.reprisePhase = "exit";
            cityPlaces.conceal();
            requestDraw();
          }
        });
        requestDraw();
      });
    }

    function moveBetweenActs(enter) {
      const continuous = cityHasWaterStory();
      cityReadyAt = Infinity;
      if (enter) {
        if (placesElement.contains(document.activeElement)) axis.focus({ preventScroll: true });
        cityPlaces.reset();
        leavingPlaces = false;
        cityStep = "later";
        showNextActCity();
        nextAct.hidden = false;
        if (continuous) waterStory.advance(1);
      }
      scrollBetweenScenes(enter ? () => nextAct.offsetTop : cityScrollTop, () => {
        if (enter) {
          nextActTitle.focus({ preventScroll: true });
        } else {
          hideNextAct();
          showCityPlaces(true);
          axis.focus({ preventScroll: true });
        }
      }, continuous);
    }

    function scrollBetweenScenes(destination, onArrival, immediate = false) {
      function finish() {
        pageTween = null;
        onArrival();
        requestDraw();
      }
      const from = window.scrollY;
      if (immediate || reducedMotion.matches || Math.abs(from - destination()) <= 1) {
        scrollPage(destination());
        finish();
        return;
      }
      const travel = { value: 0 };
      pageTween = gsap.to(travel, {
        value: 1, duration: .75, ease: "power2.inOut",
        onUpdate: () => scrollPage(from + (destination() - from) * travel.value),
        onComplete: finish,
      });
    }

    function handlesCityScroll(direction) {
      if (selectedCity < 0) {
        return direction > 0 || mainStoryStep > 0 || mainStoryMotion.position > 0;
      }
      return !!pageTween || cityHasWaterStory() || cityStep !== "later"
        || (direction < 0 ? window.scrollY <= nextAct.offsetTop + 1 : !canAdvanceCity(1));
    }

    function canAdvanceCity(direction, continuingReturn) {
      if (cityHomePending || endingTransition.active || cityPlaces.dialogOpen) return false;
      // Fresh downward input cannot skip the automatically choreographed reveal.
      if (direction > 0 && cityAutoReveal) return false;
      if (cityStep === "reprise") return direction < 0 && cityReprisePhase === "hold" && !cityBurst.active && cityMotion.bloom === 1;
      if (cityStep === "places") return !pageTween && !leavingPlaces && cityPlaces.ready(direction);
      if (selectedCity < 0) {
        const next = mainStoryStep + direction;
        return mainStoryMotion.position === mainStoryStep && next >= 0 && next <= finaleStep + 1
          && (direction < 0 || performance.now() >= mainStoryReadyAt);
      }
      if (direction > 0 && cityStep === "later" && waterStory.atFinale) {
        return !pageTween && waterStory.readyForEnding;
      }
      const sceneReady = direction < 0 ? !continuingReturn || cityReadyAt !== Infinity
        : performance.now() >= cityReadyAt;
      return !(cityHasWaterStory() && cityStep === "later" && !waterStory.ready(direction, continuingReturn))
        && !pageTween && cityMotion.bloom === 1 && cityStep !== "clearing"
        && sceneReady;
    }

    function advanceCity(direction) {
      if (!canAdvanceCity(direction)) return;
      if (direction > 0 && (selectedCity < 0 ? mainStoryStep === finaleStep : cityStep === "later" && waterStory.atFinale)) {
        returnToOpening();
        return;
      }
      if (selectedCity < 0) {
        const previous = mainStoryStep;
        mainStoryStep += direction;
        if (mainStoryStep === finaleStep) prepareMainFinale();
        else if (previous === finaleStep && mainFinaleElement.contains(document.activeElement)) {
          canvas.focus({ preventScroll: true });
        }
        mainStoryReadyAt = Infinity;
        gsap.to(mainStoryMotion, {
          position: mainStoryStep,
          duration: reducedMotion.matches ? 0 : Math.max(previous, mainStoryStep) === finaleStep ? 1.1 : .75,
          ease: "sine.inOut",
          onUpdate: requestDraw,
        });
        requestDraw();
        return;
      }
      if (cityStep === "reprise") {
        // Returning upward during the completed burst needs no reading delay.
        cityBurst.cancel();
        showCityPlaces(true);
      } else if (cityStep === "places") {
        if (direction > 0) replayCityIntoYears();
        else {
          if (placesElement.contains(document.activeElement)) axis.focus({ preventScroll: true });
          leavingPlaces = true;
          cityReadyAt = Infinity;
          cityPlaces.conceal();
          requestDraw();
        }
      } else if (cityStep === "later") {
        if (cityHasWaterStory() && (direction > 0 || !waterStory.atStart)) waterStory.advance(direction);
        else if (direction < 0) moveBetweenActs(false);
      } else if (direction < 0) clearCity();
      else showCityPlaces();
    }

    function syncCityScroll() {
      if (selectedCity < 0) {
        const top = cityStart + 1;
        const delta = window.scrollY - top;
        if (delta < 0 && !handlesCityScroll(-1)) return false;
        if (Math.abs(delta) > 1) {
          scrollPage(top);
          advanceCity(Math.sign(delta));
        }
        return true;
      }
      requestDraw();
      if (pageTween) return true;
      const top = cityStep === "later" ? nextAct.offsetTop : cityScrollTop();
      const delta = window.scrollY - top;
      if (Math.abs(delta) > 1 && (cityStep !== "later" || delta < 0 || !canAdvanceCity(1))) {
        // Also handle native scroll that arrives without a cancelable gesture.
        scrollPage(top);
        if (cityStep !== "later" || !cityHasWaterStory()) advanceCity(Math.sign(delta));
      }
      return true;
    }

    function startCityReadingWhenShown() {
      if (selectedCity < 0 || cityReadyAt !== Infinity || pageTween || cityMotion.bloom < 1) return;
      if (cityStep === "later" || cityStep === "firework") {
        cityReadyAt = performance.now() + readingTime;
      }
    }

    function circleAxisMetrics(scale) {
      return { fontSize: Math.max(10, 15.7 * scale), labelOffset: 13 * scale,
        tickLength: 7 * scale, strokeWidth: Math.max(.6, .75 * scale) };
    }

    function projectCircleField(viewWidth, viewHeight) {
      const margin = viewWidth * sideMarginRatio;
      const maxScale = Math.min((viewWidth - 2 * margin) / (bubbles.cities.length * anchorStep),
        viewHeight / bubbles.viewport[1]);
      // Use the same city columns in each scene, with room for the widest color label.
      const gutter = colorLayout.axisGutter(meter, circleAxisMetrics(maxScale));
      const right = viewWidth - Math.max(margin, Math.min(gutter, viewWidth * .45));
      const columnWidth = (right - margin) / bubbles.cities.length;
      const horizontalScale = columnWidth / anchorStep;
      const scale = Math.min(horizontalScale, viewHeight / bubbles.viewport[1]);
      return {
        margin, right, columnWidth, scale,
        x: anchor => margin + (anchor - fieldStart) * horizontalScale,
      };
    }

    function fitCircles() {
      const field = projectCircleField(width, height);
      const { margin, right, columnWidth, scale } = field;
      axisTicks.replaceChildren();
      const ticks = bubbles.cities.map(([, x]) => field.x(x));
      const headerBottom = document.getElementById("site-header").getBoundingClientRect().bottom;
      const y = Math.max(bubbles.axisY * scale + 40, headerBottom + 12, sceneGuide.bottom + 20, contentTop);
      const axisMetrics = circleAxisMetrics(scale);
      const { fontSize, labelOffset, tickLength, strokeWidth } = axisMetrics;
      const labelY = y + labelOffset;
      const small = columnWidth < 80;
      axisHeight = Math.ceil(labelY + (small ? 86 : fontSize + 12));
      const clusterMidpoint = (clusterTop + clusterBottom) / 2;
      const halfHeight = (clusterBottom - clusterTop) * scale / 2;
      const centerY = Math.min(height - halfHeight, Math.max(height / 2, axisHeight + halfHeight));
      circles.forEach(({ x, y, radius }, i) => {
        const k = i * 6;
        const r = radius * scale;
        endFrame[k] = Math.max(margin + r, Math.min(right - r, field.x(x)));
        endFrame[k+1] = centerY + (y - clusterMidpoint) * scale;
        endFrame[k+2] = endFrame[k+3] = 2 * r;
        endFrame[k+5] = 1;
      });
      axis.style.height = axisHeight + "px";
      placesElement.style.top = Math.max(axisHeight + 16, sceneGuide.bottom + 24) + "px";
      axis.style.fontSize = fontSize + "px";
      axis.style.setProperty("--city-axis-top", y + "px");
      axis.style.setProperty("--city-axis-label-offset", labelOffset + "px");
      axis.toggleAttribute("data-narrow", small);
      stage.style.setProperty("--city-axis-top", y + "px");
      axisElement("line", {class:"axis-domain", x1:ticks[0], x2:ticks.at(-1), y1:y, y2:y, "stroke-width":strokeWidth});
      ticks.forEach((x, i) => {
        for (const control of [axisButtons[i], cityColumns[i]]) {
          control.style.left = (margin + i * columnWidth) + "px";
          control.style.width = columnWidth + "px";
        }
        axisElement("line", {class:"axis-tick", x1:x, x2:x, y1:y, y2:y+tickLength, "stroke-width":strokeWidth});
      });
      mainStoryFrames = [];
      if (yearLayout) {
        const positions = new Float32Array(count * 2);
        for (const index of circleOrder) {
          positions[index * 2] = endFrame[index * 6];
          positions[index * 2 + 1] = endFrame[index * 6 + 1];
        }
        yearLayout(positions, { width, height, axisHeight, field, axisMetrics });
        const years = endFrame.slice();
        for (const index of circleOrder) {
          years[index * 6] = positions[index * 2];
          years[index * 6 + 1] = positions[index * 2 + 1];
        }
        mainStoryFrames[yearStep - 1] = years;
      }
      const colors = endFrame.slice();
      colorLayout.fit(colors, { height, axisHeight, field, axisMetrics });
      mainStoryFrames[colorStep - 1] = colors;
      if (selectedCity >= 0) fitFirework();
    }

    function prepareMainFinale() {
      mainFinaleLayouts ??= cityNames.map((_, index) => waterStory.overviewFor(index));
      mainFinale.setMaps(index => mainFinaleLayouts[index].profile);
    }

    function fitMainFinale() {
      const finale = endFrame.slice();
      const frames = mainFinale.frames();
      for (const index of circleOrder) {
        const { city } = circles[index];
        const point = mainFinaleLayouts[city].byId.get(cloud.photos[index].id);
        const { x, y, scale } = frames[city];
        const k = index * 6;
        const withinMap = point && point.x >= 0 && point.x <= waterStory.mapWidth
          && point.y >= 0 && point.y <= waterStory.mapHeight;
        finale[k] = x + (withinMap ? point.x : waterStory.mapWidth / 2) * scale;
        finale[k + 1] = y + (withinMap ? point.y : waterStory.mapHeight / 2) * scale;
        finale[k + 2] = finale[k + 3] = withinMap ? 2 * point.r * scale : 0;
        finale[k + 5] = withinMap ? .45 : 0;
      }
      mainStoryFrames[finaleStep - 1] = finale;
    }
    const meter = document.createElement("canvas").getContext("2d");
    const orientation = [1,0,0, 0,1,0, 0,0,1];
    let width, height, contentTop = 76;
    let sourceCenters, targetCenters, requested = false;

    const explorer = window.createPhotoExplorer(canvas, cloud.photos, reducedMotion, requestDraw);
    const overviewPreview = window.createCityPhotoPreview(stage, "overview-photo",
      (canvas, id) => renderer.drawThumbnail(canvas, photoIndex.get(id)));
    let globeX, globeY, globeRadius;
    function projectSphere() {
      const view = sphere.view;
      const scale = Math.min((height - contentTop) / view.referenceHeight, width * 0.87 / view.diameter);
      const plane = scale * view.diameter / view.span;
      globeX = width / 2 - view.center[0] * plane;
      globeY = (height + contentTop) / 2 - view.center[1] * plane;
      // Screen silhouette of the unit sphere after compacting and perspective projection.
      globeRadius = plane / Math.sqrt(compactness ** 2 - 1 / view.distance ** 2);
      for (let i = 0; i < count; i++) {
        const k = i * 6, tile = tiles[i];
        // Same projection, framing, shading and tuning as the chosen sphere.
        window.projectFireworkTile(tile, orientation, view, 1 / compactness);
        source[k] = width / 2 + tile.gx * plane / tile.inverseP;
        source[k+1] = (height + contentTop) / 2 + tile.gy * plane / tile.inverseP;
        source[k+2] = tile.side * scale * photoSize * tile.aspectX;
        source[k+3] = tile.side * scale * photoSize * tile.aspectY;
        source[k+4] = tile.z;
        source[k+5] = 1 - tile.shade;
      }
      order.sort((a, b) => source[a*6+4] - source[b*6+4] || a - b);
      sourceCenters = meanCenters(source, matrix.groups, labels.length);
    }

    let cellWidth, cellHeight;
    function fitMatrix() {
      const margin = width * sideMarginRatio;
      const contentWidth = matrix.width - 2 * matrixInset;
      const scale = Math.min((width - 2 * margin) / contentWidth, (height - contentTop) / matrix.height);
      cellWidth = matrix.columnPitch * scale;
      cellHeight = matrix.rowPitch * scale;
      explorer.setGridPitch(cellWidth, cellHeight);
      const left = (width - matrix.width * scale) / 2;
      const top = contentTop + (height - contentTop - matrix.height * scale) / 2;
      for (let i = 0; i < count; i++) {
        const [cx, cy, w, h] = matrix.rects[i], k = i * 6;
        target[k] = left + cx * scale;
        target[k+1] = top + cy * scale;
        target[k+2] = w * scale;
        target[k+3] = h * scale;
        target[k+5] = 1;
      }
      targetCenters = meanCenters(target, matrix.groups, labels.length);
      // Keep the two approved rows on narrow screens. Allow a larger label
      // only when its full name still fits before the next city's left edge.
      const { fontFamily, fontWeight } = getComputedStyle(names);
      meter.font = `${fontWeight} 100px ${fontFamily}`;
      let fontSize = Math.max(matrix.labelSize * scale, 9);
      for (let i = 0; i < labels.length - 1; i++) {
        const a = matrix.labels[i], b = matrix.labels[i+1];
        if (b.y !== a.y) continue;
        const available = (b.x - a.x) * scale - 3;
        fontSize = Math.min(fontSize, available * 100 / meter.measureText(a.text).width);
      }
      names.style.fontSize = fontSize + "px";
      meter.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
      labels.forEach((node, i) => {
        const {text, x, y} = matrix.labels[i];
        const ascent = meter.measureText(text).actualBoundingBoxAscent;
        node.setAttribute("x", String(left + x * scale));
        node.setAttribute("y", String(top + y * scale + ascent));
      });
    }

    function drawColorCircles(placement, reveal, pointOpacity) {
      if (reveal === 1 && pointOpacity === 1) {
        composeMainStoryFrame();
        renderer.draw(frame, circleOrder, 1);
        return;
      }
      frame.set(endFrame);
      if (reveal > 0) {
        for (const index of remainingCircles) frame[index * 6 + 5] = reveal * pointOpacity;
      }

      // In reduced motion the seven circles fade between stationary positions.
      const travel = reducedMotion.matches ? Number(placement >= .5) : smooth(placement);
      const opacity = reducedMotion.matches ? pointOpacity * smooth(Math.abs(2 * placement - 1)) : pointOpacity;
      for (const { index, x, y, diameter } of colorExplanation.slots) {
        const k = index * 6;
        frame[k] = x + (endFrame[k] - x) * travel;
        frame[k+1] = y + (endFrame[k+1] - y) * travel;
        frame[k+2] = frame[k+3] = diameter + (endFrame[k+2] - diameter) * travel;
        frame[k+5] = opacity;
      }
      renderer.draw(frame, reveal === 0 ? explanationOrder : circleOrder, 1);
    }

    function composeMainStoryFrame() {
      frame.set(endFrame);
      const position = mainStoryMotion.position;
      if (position === 0) return;
      const lower = Math.floor(position);
      const progress = position - lower;
      const from = mainStoryFrames[lower - 1] ?? endFrame;
      const to = mainStoryFrames[lower] ?? from;
      for (const index of circleOrder) {
        const k = index * 6;
        for (let i = k; i < k + 6; i++) {
          frame[i] = from[i] + (to[i] - from[i]) * progress;
        }
      }
      if (mainFinale.highlighted >= 0) {
        const ending = mainStoryFrames[finaleStep - 1];
        const lift = mainFinaleProgress() * (.55 / .45);
        for (const index of circlesByCity[mainFinale.highlighted]) {
          const alpha = index * 6 + 5;
          frame[alpha] += ending[alpha] * lift;
        }
      }
    }

    function composeCityFrame() {
      if (cityBurst.compose(frame, fireworkPositions, endFrame)) return;
      const { bloom } = cityMotion;
      if (bloom === 1) frame.set(endFrame);
      else composeMainStoryFrame();
      for (const index of circleOrder) {
        if (circles[index].city !== selectedCity) frame[index * 6 + 5] *= 1 - bloom;
      }
      for (const index of circlesByCity[selectedCity]) {
        const k = index * 6;
        frame[k] += (fireworkPositions[index * 2] - frame[k]) * bloom;
        frame[k + 1] += (fireworkPositions[index * 2 + 1] - frame[k + 1]) * bloom;
        frame[k + 2] += (endFrame[k + 2] - frame[k + 2]) * bloom;
        frame[k + 3] = frame[k + 2];
        frame[k + 5] += (1 - frame[k + 5]) * bloom;
      }
      if (cityStep === "places") {
        const opacity = cityPlaces.fireworkOpacity;
        for (const index of circleOrder) frame[index * 6 + 5] *= opacity;
      }
    }

    function updateFireworkPhoto() {
      const settled = cityStep === "firework" && cityMotion.bloom === 1 && nextAct.hidden;
      const index = settled && stagePointer && circlesByCity[selectedCity]?.findLast(i => {
        const k = i * 6;
        return Math.hypot(frame[k] - stagePointer.x, frame[k + 1] - stagePointer.y) <= frame[k + 2] / 2;
      });
      if (typeof index !== "number") {
        fireworkHighlight.hidden = true;
        fireworkPhoto.hide();
        return;
      }
      const k = index * 6;
      const x = frame[k], y = frame[k + 1], diameter = frame[k + 2];
      Object.assign(fireworkHighlight.style, {
        left: x + "px", top: y + "px", width: diameter + "px", height: diameter + "px",
        backgroundColor: circles[index].color,
      });
      fireworkHighlight.hidden = false;
      fireworkPhoto.show(cloud.photos[index].id, x, y, diameter / 2, axisHeight);
    }

    function trackPointer(event) {
      if (event.pointerType === "touch") return;
      const bounds = stage.getBoundingClientRect();
      keyboardPhoto = -1;
      stagePointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
      updateOverviewHover();
      mainFinalePointer = { x: event.clientX, y: event.clientY };
      if (mainFinale.setPointer(mainFinalePointer)) requestDraw();
      updateFireworkPhoto();
    }
    stage.addEventListener("pointerenter", trackPointer);
    stage.addEventListener("pointermove", trackPointer);
    stage.addEventListener("wheel", event => {
      if (!event.ctrlKey && !event.metaKey) trackPointer(event);
    }, { passive: true });
    function leaveFirework() {
      stagePointer = undefined;
      updateOverviewHover();
      mainFinalePointer = undefined;
      if (mainFinale.setPointer(undefined)) requestDraw();
      updateFireworkPhoto();
    }
    stage.addEventListener("pointerleave", leaveFirework);
    stage.addEventListener("pointercancel", leaveFirework);

    function draw() {
      requested = false;
      if (!cityHomePending && cityStep === "reprise" && cityReprisePhase === "exit" && !cityPlaces.busy && cityPlaces.progress === 0) moveBetweenActs(true);
      if (cityStep === "places" && leavingPlaces && !cityPlaces.busy && cityPlaces.progress === 0) {
        leavingPlaces = false;
        cityStep = "firework";
        cityReadyAt = Infinity;
      }
      const chapter = colorExplanation.scroll.atCities
        ? mainStoryStep === finaleStep ? "finale" : mainStoryStep === colorStep ? "colors" : mainStoryStep === 0 ? "cities" : "years"
        : ({ "-2": "opening", "-1": "sphere", 0: "matrix", 1: "chemistry" })[colorExplanation.chapter];
      sceneGuide.update({ chapter, city: selectedCity >= 0 ? cityNames[selectedCity] : null,
        waterScene: cityStep === "later" ? waterStory.targetScene : 0, places: cityStep === "places", reprise: cityStep === "reprise", exploring: explorer.active });
      stage.dataset.cityStep = cityStep;
      stage.dataset.reprisePhase = cityStep === "reprise" ? cityReprisePhase : "";
      // Reveal only once the opening has finished forming the globe. Direct
      // links to later chapters show their navigation without replaying the intro.
      if (colorExplanation.atSphere || colorExplanation.chapter >= 0) {
        revealTitle(colorExplanation.chapter >= 0);
      }
      const nextTop = nextAct.hidden ? Infinity : nextAct.getBoundingClientRect().top;
      waterStory.draw(axisHeight);
      if (cityStep === "later" && cityHasWaterStory() && waterStory.atStart) {
        moveBetweenActs(false);
        return;
      }
      startCityReadingWhenShown();
      const { opening, matrixTravel: t, matrixOpacity, gridOpacity, selectionOpacity, pointOpacity, cityArrival } = colorExplanation.readFrame();
      if (!colorExplanation.scroll.atCities) mainStoryReadyAt = Infinity;
      else if (selectedCity < 0 && cityArrival === 1 && mainStoryMotion.position === mainStoryStep
          && mainStoryReadyAt === Infinity) mainStoryReadyAt = performance.now() + readingTime;
      const placement = clamp01(cityArrival / cityPlacementEnd);
      const reveal = smooth((cityArrival - cityPlacementEnd) / (1 - cityPlacementEnd));
      if (opening === 1 && burstInProgress && colorExplanation.atSphere) {
        openingSpinAt = performance.now() + 550;
      }
      burstInProgress = opening < 1;
      explorer.setLayout(colorExplanation.atSphere ? source : colorExplanation.atMatrix ? target : null,
        colorExplanation.atMatrix);
      updateOverviewHover();
      const namesOpacity = (1 - explorer.progress) * smooth((t - .79) / .20) * matrixOpacity;
      names.style.opacity = String(namesOpacity);
      names.setAttribute("aria-hidden", String(namesOpacity === 0));
      // Clear the previous chart's labels during gathering, while navigation
      // remains locked until the full city burst completes.
      const cityReveal = cityStep === "reprise" ? 1 : cityBurst.active ? cityBurst.reveal : cityMotion.bloom;
      const mainFinaleVisibility = mainFinaleProgress() * (1 - cityReveal);
      const finaleInteractive = mainStoryStep === finaleStep && mainFinaleVisibility === 1 && selectedCity < 0;
      mainFinale.show(mainFinaleVisibility, finaleInteractive, mainFinalePointer);
      if (mainFinaleVisibility > 0 && !mainStoryFrames[finaleStep - 1]) fitMainFinale();
      if (finaleInteractive && finaleFocusCity >= 0) {
        mainFinale.focusCity(finaleFocusCity);
        finaleFocusCity = -1;
      }
      mainFinaleCredits.hidden = mainFinale.highlighted < 0;
      const finaleProgress = Math.max(waterStory.finaleProgress, mainFinaleVisibility);
      axis.style.opacity = String(reveal * (1 - finaleProgress));
      axis.inert = finaleProgress > 0 || !colorExplanation.scroll.atCities || cityArrival < 1;
      entries.hidden = selectedCity >= 0 || axis.inert;
      for (const [axis, step] of verticalAxes) {
        const opacity = reveal * clamp01(1 - 2 * Math.abs(mainStoryMotion.position - step)) * (1 - cityReveal);
        axis.style.opacity = String(opacity);
        axis.setAttribute("aria-hidden", String(opacity < 1));
      }
      if (nextTop <= 0) {
        updateFireworkPhoto();
        return;
      }
      canvas.classList.toggle("rotatable", colorExplanation.atSphere);
      openingBurst.setVisible(opening < 1);
      if (opening < 1) {
        openingBurst.draw(opening, source, frame, width, height, reducedMotion.matches, contentTop);
        renderer.draw(frame, opening === 0 ? [] : order);
      } else if (explorer.active) {
        explorer.draw(frame, order, renderer);
      } else if (selectedCity >= 0) {
        composeCityFrame();
        renderer.draw(frame, circleOrder, 1);
      } else if (t === 1) {
        if (matrixOpacity > 0) {
          if (matrixOpacity === 1) renderer.draw(target, order);
          else {
            frame.set(target);
            for (let i = 0; i < count; i++) frame[i * 6 + 5] = gridOpacity;
            for (const index of explanationIndices) frame[index * 6 + 5] = 1 - selectionOpacity;
            renderer.draw(frame, order);
          }
        } else if (pointOpacity > 0) {
          drawColorCircles(placement, reveal, pointOpacity);
        } else {
          renderer.draw(target, []);
        }
      } else if (t === 0) {
        renderer.draw(source, order);
      } else {
        const travel = smooth(t / 0.88);
        for (let i = 0; i < count; i++) {
          const k = i * 6, city = matrix.groups[i];
          // Animate from the last sphere orientation into the city cells.
          // A city's center travels first, then its members settle into cells.
          const delay = 0.055 + 0.035 * (1 - source[k+4]);
          const place = reducedMotion.matches ? smooth(t) : smooth((t - delay) / (1 - delay));
          const lead = reducedMotion.matches ? 0 : travel - place;
          const from = sourceCenters[city], to = targetCenters[city];
          frame[k] = source[k] + (target[k] - source[k]) * place + (to.x - from.x) * lead;
          frame[k+1] = source[k+1] + (target[k+1] - source[k+1]) * place + (to.y - from.y) * lead;
          frame[k+2] = source[k+2] + (target[k+2] - source[k+2]) * place;
          frame[k+3] = source[k+3] + (target[k+3] - source[k+3]) * place;
          frame[k+4] = source[k+4] * (1 - travel);
          frame[k+5] = source[k+5] + (matrixOpacity - source[k+5]) * place;
        }
        renderer.draw(frame, order);
      }
      updateFireworkPhoto();
    }
    function requestDraw() {
      if (!requested) {
        requested = true;
        requestAnimationFrame(draw);
      }
    }
    function resize() {
      contentTop = sceneGuide.resize();
      width = stage.clientWidth;
      height = stage.clientHeight;
      if (!width || !height) return;
      explorer.resize(width, height, contentTop);
      const matrixLength = matrixRunway.offsetHeight;
      renderer.resize(width, height, Math.min(devicePixelRatio || 1, 2));
      openingBurst.resize(width, height, Math.min(devicePixelRatio || 1, 2));
      cityBurst.resize(width, height, devicePixelRatio || 1);
      fitMatrix();
      fitCircles();
      colorExplanation.resize(width, height, target, contentTop);
      cityStart = matrixLength + colorRunway.offsetHeight;
      if (openViewpoints) {
        openViewpoints = false;
        const requested = new URLSearchParams(location.search).get("city") || "Seattle";
        selectedCity = cityNames.includes(requested) ? cityNames.indexOf(requested) : cityNames.indexOf("Seattle");
        cityStep = "later";
        cityOffset = 1;
        cityMotion.bloom = 1;
        fitFirework();
        nextAct.hidden = false;
        showNextActCity(true);
        window.fireworkAudio?.prepareCity(cityNames[selectedCity]);
        window.fireworkAudio?.playCity(cityNames[selectedCity]);
        showAxisSelection();
        scrollPage(nextAct.offsetTop);
      }
      if (openPlaces) {
        openPlaces = false;
        const requested = new URLSearchParams(location.search).get("city") || "Boston";
        selectedCity = cityNames.includes(requested) ? cityNames.indexOf(requested) : cityNames.indexOf("Boston");
        cityOffset = 1;
        cityMotion.bloom = 1;
        fitFirework();
        showAxisSelection();
        scrollPage(cityStart + 1);
        showCityPlaces();
        window.fireworkAudio?.prepareCity(cityNames[selectedCity]);
        window.fireworkAudio?.playCity(cityNames[selectedCity]);
      }
      if (enterSphere) {
        scrollPage(Math.round(matrixLength / 2));
        enterSphere = false;
      }
      if (Number.isInteger(entryStep)) {
        if (entryStep === finaleStep) prepareMainFinale();
        mainStoryStep = mainStoryMotion.position = entryStep;
        entryStep = undefined;
        scrollPage(cityStart + 1);
      }
      if (selectedCity >= 0 && !pageTween) {
        if (cityStep !== "later") scrollPage(cityScrollTop());
        else if (window.scrollY < nextAct.offsetTop) scrollPage(nextAct.offsetTop);
      }
      colorExplanation.scroll.resize(matrixLength, cityStart);
      projectSphere();
      requestDraw();
    }
    // Rotate toward the requested screen direction. Its perpendicular is the
    // rotation axis, so equal x/y motion gives a fixed bottom-left to top-right axis.
    function rotate(dx, dy) {
      const angle = Math.hypot(dx, dy);
      if (!angle) return;
      const nx = dx / angle, ny = dy / angle;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      for (let i = 0; i < 3; i++) {
        const x = orientation[i], y = orientation[i+3], z = orientation[i+6];
        const along = nx * x + ny * y;
        const shift = (cos - 1) * along + sin * z;
        orientation[i] = x + nx * shift;
        orientation[i+3] = y + ny * shift;
        orientation[i+6] = cos * z - sin * along;
      }
      projectSphere();
    }

    const atSphere = () => !explorer.active && colorExplanation.atSphere;
    const radiansPerMs = 2 * Math.PI / 36000;
    const recoveryMs = 1200;
    let burstInProgress = false, openingSpinAt = -Infinity;
    let spinDirectionX = Math.SQRT1_2, spinDirectionY = Math.SQRT1_2;
    let drag = null, spinFrame = null, lastSpinTime, releasedAt = -Infinity;
    let insideGlobe = false, keyboardPhoto = -1;
    function overviewLayout() {
      if (explorer.active) return null;
      return colorExplanation.atSphere ? source : colorExplanation.atMatrix ? target : null;
    }

    function inGlobe(x, y) {
      return (x - globeX) ** 2 + (y - globeY) ** 2 <= globeRadius ** 2;
    }

    function pickOverviewPhoto(layout, x, y) {
      if (layout === source && !inGlobe(x, y)) return -1;
      let nearest = -1, minDistance = Infinity;
      // Nearest centers partition the globe. Exact ties go to the frontmost photo.
      // In the matrix, each occupied cell stops at its own edges, leaving group gaps empty.
      for (let n = order.length - 1; n >= 0; n--) {
        const i = order[n], k = i * 6;
        const dx = x - layout[k], dy = y - layout[k+1];
        if (layout === target && (Math.abs(dx) > cellWidth / 2 || Math.abs(dy) > cellHeight / 2)) continue;
        const distance = dx * dx + dy * dy;
        if (distance < minDistance) {
          nearest = i;
          minDistance = distance;
        }
      }
      return nearest;
    }

    function updateOverviewHover() {
      const layout = overviewLayout();
      if (!layout) keyboardPhoto = -1;
      let i = keyboardPhoto;
      if (layout && stagePointer && i < 0 && !drag) {
        i = pickOverviewPhoto(layout, stagePointer.x, stagePointer.y);
      }
      const inside = layout === source && stagePointer && inGlobe(stagePointer.x, stagePointer.y);
      if (insideGlobe && !inside) releasedAt = performance.now();
      insideGlobe = Boolean(inside);
      canvas.classList.toggle("photo-hit", i >= 0 && !drag);
      if (i < 0 || drag) overviewPreview.hide();
      else {
        const k = i * 6;
        overviewPreview.show(cloud.photos[i].id, layout[k], layout[k+1], layout[k+3] / 2, 0);
      }
      syncAutoRotation();
    }
    function canSpin() {
      return atSphere() && !drag && !insideGlobe && keyboardPhoto < 0 && !document.hidden && !reducedMotion.matches;
    }
    function spin(now) {
      spinFrame = null;
      if (!canSpin()) return;
      const elapsed = Math.max(0, now - lastSpinTime);
      const start = Math.max(releasedAt, openingSpinAt);
      const speed = smooth((now - elapsed / 2 - start) / recoveryMs);
      const angle = elapsed * radiansPerMs * speed;
      lastSpinTime = now;
      if (angle > 0) {
        rotate(angle * spinDirectionX, angle * spinDirectionY);
        renderer.draw(source, order);
      }
      spinFrame = requestAnimationFrame(spin);
    }
    function syncAutoRotation() {
      if (!canSpin()) {
        if (spinFrame !== null) cancelAnimationFrame(spinFrame);
        spinFrame = null;
      } else if (spinFrame === null) {
        lastSpinTime = performance.now();
        spinFrame = requestAnimationFrame(spin);
      }
    }
    function endDrag() {
      drag = null;
      releasedAt = performance.now();
      updateOverviewHover();
    }
    canvas.addEventListener("pointerdown", e => {
      const layout = overviewLayout();
      if (!layout || !e.isPrimary || e.button !== 0) return;
      const bounds = canvas.getBoundingClientRect();
      const hit = pickOverviewPhoto(layout, e.clientX - bounds.left, e.clientY - bounds.top);
      drag = { id: e.pointerId, layout, hit, x: e.clientX, y: e.clientY, moved: false };
      keyboardPhoto = -1;
      updateOverviewHover();
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener("pointermove", e => {
      if (!drag || drag.id !== e.pointerId) return;
      if (overviewLayout() !== drag.layout) { endDrag(); return; }
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      const distance = Math.hypot(dx, dy);
      if (!distance) return;
      if (!drag.moved) {
        if (distance < 5) return;
        drag.moved = true;
        if (e.pointerType === "touch" && Math.abs(dy) > Math.abs(dx)) { endDrag(); return; }
      }
      if (atSphere()) {
        spinDirectionX = dx / distance;
        spinDirectionY = dy / distance;
        const speed = 3.4 / Math.min(width, height);
        rotate(dx * speed, dy * speed);
        requestDraw();
      }
      drag.x = e.clientX;
      drag.y = e.clientY;
    });
    for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) {
      canvas.addEventListener(event, e => {
        if (drag?.id !== e.pointerId) return;
        if (event === "pointerup" && !drag.moved && drag.hit >= 0 && drag.layout === overviewLayout()
            && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 5) explorer.select(drag.hit);
        endDrag();
      });
    }
    canvas.addEventListener("keydown", e => {
      if (!overviewLayout() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "[" || e.key === "]") {
        e.preventDefault();
        keyboardPhoto = keyboardPhoto < 0 ? (e.key === "]" ? 0 : count - 1)
          : (keyboardPhoto + (e.key === "]" ? 1 : -1) + count) % count;
        updateOverviewHover();
      } else if (e.key === "Enter" && keyboardPhoto >= 0) {
        e.preventDefault();
        explorer.select(keyboardPhoto);
        updateOverviewHover();
      }
    });
    canvas.addEventListener("blur", () => {
      keyboardPhoto = -1;
      updateOverviewHover();
    });
    window.addEventListener("keydown", e => {
      if (!atSphere() || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        rotate(e.key === "ArrowLeft" ? -0.12 : 0.12, 0);
        requestDraw();
      }
    });

    document.addEventListener("visibilitychange", syncAutoRotation);
    resize();
    new ResizeObserver(resize).observe(stage);
    reducedMotion.addEventListener("change", requestDraw);
  }
  start().catch(error => {
    console.error(error);
    document.getElementById("failure").hidden = false;
  });
})();
