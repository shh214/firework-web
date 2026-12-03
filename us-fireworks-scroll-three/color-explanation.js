(() => {
  "use strict";

  // The formulas are representative colorants. The framing centers the visible burst.
  // Each size ratio also scales the dot. A completed cutout retains its original photo ID.
  // https://www.acs.org/content/dam/acsorg/education/students/highschool/chemistryclubs/July_ChemClubCal.pdf
  // https://inchemistry.acs.org/atomic-news/the-boom-in-fireworks.html
  const colors = [
    ["brilliant_orange", "2638268119", "Calcium chloride (CaCl₂)", "Brilliant orange", [209.4, 46.8, 57.0], .90],
    ["deep_red", "3689615371", "Strontium carbonate (SrCO₃)", "Deep red", [107.7, 50.2, 49.5], .98, true],
    ["silvery_white", "183144473", "Titanium or magnesium (Ti / Mg)", "Silvery white", [131.2, 51.2, 48.2], .78, true],
    ["lavender", "185773120", "Strontium and copper compounds (SrCO₃ + CuCl)", "Lavender", [147.6, 58.1, 57.1], .86],
    ["yellow", "185772909", "Sodium chloride (NaCl)", "Yellow", [121.2, 51.1, 48.3], .95, true],
    ["bright_green", "55425461232", "Barium chloride (BaCl₂)", "Bright green", [130.9, 50, 50], 1, true],
    ["blue", "19345201070", "Copper(I) chloride (CuCl)", "Blue", [125.7, 49.4, 50.1], .71, true],
  ];
  const assetPath = "assets/color-explanation/";
  const originStep = -2;
  const sphereStep = -1;
  const galleryStep = 1;
  const wheelThreshold = 140;
  const cityWheelThreshold = 48;
  const selectionStop = .85;
  const selectionZoomDuration = .5;
  const selectionMoveDuration = .5;

  function createChapterScroll(showStep, cityEntry, readingTime) {
    let start, end;
    let step = originStep, readyAt = 0, suspended = false;
    const isAnchored = () => step <= galleryStep;
    const sphereAnchor = () => Math.round(start / 2);
    const anchor = () => step === originStep ? 0 : step === sphereStep ? sphereAnchor()
      : Math.round(start + (end - start) * step / galleryStep);
    const canAdvance = (direction, continuingReturn) => direction < 0
      ? !continuingReturn || readyAt !== Infinity
      : performance.now() >= readyAt;

    function scrollTo(top) {
      if (Math.abs(window.scrollY - top) >= 1) window.scrollTo({ top, behavior: "instant" });
    }

    function select(next, immediate = false) {
      step = next;
      readyAt = Infinity;
      showStep(step, immediate);
      if (isAnchored()) scrollTo(anchor());
    }

    function entersFromCities(direction, distance) {
      return direction < 0 && window.scrollY - distance <= end;
    }

    function advance(direction) {
      if (!isAnchored()) {
        select(galleryStep);
        return;
      }
      if (step === originStep && direction < 0) return;
      if (!canAdvance(direction)) return;
      select(step + direction);
      if (!isAnchored()) scrollTo(end + 1);
    }

    // Catch native scrolling that can arrive without a cancelable input event,
    // such as touch inertia or a scrollbar drag across the entire chapter.
    function onScroll() {
      if (start === undefined || suspended) return;
      if (!isAnchored() && cityEntry.syncScroll()) return;
      if (step <= sphereStep && Math.abs(window.scrollY - anchor()) > 1) {
        advance(Math.sign(window.scrollY - anchor()));
      }
      if (isAnchored()) scrollTo(anchor());
      else if (entersFromCities(-1, 0)) select(galleryStep);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    const gestures = window.bindSceneGestures((direction, distance, continuingReturn) => {
      if (start === undefined) return null;
      if (suspended) return { ready: false };
      if (!isAnchored() && cityEntry.handlesScroll(direction)) {
        return { ready: cityEntry.canAdvance(direction, continuingReturn), advance: cityEntry.advance, threshold: cityWheelThreshold };
      }
      if (!isAnchored() && !entersFromCities(direction, distance) || step === originStep && direction < 0) return null;
      return { ready: canAdvance(direction, continuingReturn), advance, threshold: wheelThreshold };
    });

    return {
      suspend(value) {
        suspended = value;
        readyAt = Infinity;
        gestures.reset();
      },
      showSphere() {
        gestures.reset();
        select(sphereStep, true);
      },
      showOrigin() {
        gestures.reset();
        select(originStep, true);
      },
      playOpening() {
        if (step !== originStep) return;
        gestures.reset();
        select(sphereStep);
      },
      get atCities() { return !isAnchored(); },
      get awaitingScene() { return readyAt === Infinity; },
      sceneShown() {
        if (!suspended && readyAt === Infinity) readyAt = performance.now() + readingTime;
      },
      resize(nextStart, nextEnd) {
        const firstLayout = start === undefined;
        start = nextStart;
        end = nextEnd;
        if (firstLayout) {
          const y = window.scrollY;
          const initial = y <= 0 ? originStep : y <= sphereAnchor() ? sphereStep : y > end ? galleryStep + 1
            : Math.max(0, Math.round(galleryStep * (y - start) / (end - start)));
          select(initial, true);
        } else if (isAnchored()) {
          scrollTo(anchor());
        } else if (window.scrollY <= end) {
          scrollTo(end + 1);
        }
      },
    };
  }

  window.createColorExplanation = function (section, circles, photoIndex, smooth, reducedMotion, requestDraw, cityEntry, readingTime, contentReady = () => true) {
    const canvas = document.getElementById("cloud");
    const gallery = section.querySelector(".color-gallery");
    const detail = section.querySelector(".color-detail");
    const colorName = detail.querySelector(".color-name");
    const material = detail.querySelector(".color-material");
    const slots = colors.map(([family, id, colorant, name, [zoom, centerX, centerY], relativeSize, completed], column) => {
      const index = photoIndex.get(id);
      if (circles[index]?.family !== family) {
        throw new Error("Color explanation point does not match the circle layout: " + family);
      }

      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "color-slot";
      slot.setAttribute("aria-label", name + ", " + colorant);
      slot.setAttribute("aria-pressed", "false");
      const burst = document.createElement("span");
      burst.className = "color-burst";
      const picture = new Image();
      picture.alt = "";
      picture.src = assetPath + id + (completed ? "-completed.png" : ".png");
      picture.style.width = zoom + "%";
      picture.style.transform = `translate(-${centerX}%, -${centerY}%)`;
      burst.append(picture);
      slot.append(burst);
      gallery.append(slot);
      slot.addEventListener("pointerenter", event => {
        if (event.pointerType === "mouse") highlightColor(column);
      });
      slot.addEventListener("focus", () => highlightColor(column));
      slot.addEventListener("click", () => highlightColor(column));

      return { index, slot, name, colorant, relativeSize, x: 0, y: 0, size: 0, diameter: 0 };
    });

    const animation = { opening: 0, matrixTravel: 0, matrixOpacity: 1, collapse: 0, cityArrival: 0 };
    const spark = document.querySelector(".origin-glow");
    const showGlow = window.createOriginGlow(spark, reducedMotion);
    let previousStep = originStep, activeColor = -1, cityTransition, galleryTransition;
    const scroll = createChapterScroll(showStep, cityEntry, readingTime);

    function positionDetail() {
      if (activeColor < 0) return;
      detail.style.left = slots[activeColor].x + "px";
    }

    function highlightColor(column) {
      if (column === activeColor) return;
      if (activeColor >= 0) slots[activeColor].slot.setAttribute("aria-pressed", "false");
      activeColor = column;
      const { slot, name, colorant } = slots[column];
      slot.setAttribute("aria-pressed", "true");
      colorName.textContent = name;
      material.textContent = colorant;
      positionDetail();
    }

    function resize(width, height, matrixFrame, contentTop = 0) {
      const spacing = width / slots.length;
      const burstSize = Math.min(spacing * .86, height * .126, 130);
      const rowY = contentTop + (height - contentTop) * .44;
      section.style.setProperty("--color-label-top", rowY + burstSize / 2 + 14 + "px");
      section.style.setProperty("--color-column", spacing + "px");
      const dotSize = Math.min(spacing * .42, Math.max(12, Math.min(width, height) * .028));
      slots.forEach((entry, column) => {
        entry.x = (column + .5) * spacing;
        entry.y = rowY;
        entry.size = burstSize * entry.relativeSize;
        entry.diameter = dotSize * entry.relativeSize;
        const k = entry.index * 6;
        const gridSize = Math.max(matrixFrame[k + 2], matrixFrame[k + 3]);
        const style = entry.slot.style;
        style.left = entry.x + "px";
        style.top = entry.y + "px";
        style.width = entry.size + "px";
        style.setProperty("--grid-x", matrixFrame[k] - entry.x + "px");
        style.setProperty("--grid-y", matrixFrame[k + 1] - entry.y + "px");
        style.setProperty("--grid-scale", String(gridSize / entry.size));
      });
      positionDetail();
    }

    function setAnimation(property, value, duration, ease, immediate) {
      if (property === "opening") window.fireworkAudio?.stopBurst();
      gsap.killTweensOf(animation, property);
      if (immediate) animation[property] = value;
      else if (animation[property] !== value) {
        // Start audio in this accepted input event; an animation-frame callback
        // can lose the browser's permission to begin audible media playback.
        if (property === "opening" && value === 1) window.fireworkAudio?.playBurst(reducedMotion.matches);
        gsap.to(animation, {
          [property]: value,
          duration: reducedMotion.matches ? .15 : duration,
          ease,
          onUpdate: requestDraw,
        });
      }
    }

    function playGalleryTransition(entering, immediate) {
      galleryTransition?.kill();
      const target = Number(!entering);
      if (immediate) {
        animation.matrixOpacity = target;
        return;
      }
      const reduced = reducedMotion.matches;
      galleryTransition = gsap.timeline({ onUpdate: requestDraw });
      if (entering && animation.matrixOpacity > selectionStop) {
        // Enlarge the selection in place for half a second, then immediately
        // move it into the color row over the next half second.
        galleryTransition.to(animation, { matrixOpacity: selectionStop,
          duration: selectionZoomDuration, ease: "none" });
        galleryTransition.to(animation, { matrixOpacity: 0,
          duration: selectionMoveDuration, ease: "power2.inOut" });
      } else {
        galleryTransition.to(animation, { matrixOpacity: target,
          duration: reduced ? .3 : 1.12, ease: "power2.inOut" });
      }
    }

    function playCityTransition(entering, immediate) {
      cityTransition?.kill();
      if (immediate) {
        animation.collapse = animation.cityArrival = Number(entering);
        return;
      }
      const reduced = reducedMotion.matches;
      cityTransition = gsap.timeline({ onUpdate: requestDraw });
      if (entering) {
        cityTransition.to(animation, { collapse: 1, duration: reduced ? .15 : .64, ease: "power2.inOut" });
        cityTransition.to(animation, { cityArrival: 1, duration: reduced ? .15 : 1.35, ease: "none" },
          reduced ? "+=.12" : "+=.32");
      } else {
        if (animation.cityArrival > 0) {
          cityTransition.to(animation, { cityArrival: 0, duration: reduced ? .15 : .85, ease: "none" });
        }
        if (animation.collapse > 0) {
          cityTransition.to(animation, { collapse: 0, duration: reduced ? .15 : .50, ease: "power2.inOut" });
        }
      }
    }

    function showStep(step, immediate) {
      if (immediate || step === originStep || previousStep === originStep) {
        const atOrigin = step === originStep;
        canvas.inert = atOrigin;
        spark.inert = !atOrigin;
        showGlow(atOrigin);
        const target = Number(!atOrigin);
        const duration = Math.abs(target - animation.opening) * (atOrigin ? .85 / 1.5 : .85);
        const reducedBurst = reducedMotion.matches && !immediate && target === 1 && animation.opening !== target;
        setAnimation("opening", target, duration, "none", immediate || reducedMotion.matches);
        if (reducedBurst) window.fireworkAudio?.playBurst(true);
      }
      const exploring = step === galleryStep;
      const enteringCities = step > galleryStep;
      section.dataset.mode = exploring ? "explore" : enteringCities ? "cities" : "outside";
      gallery.inert = true;
      section.setAttribute("aria-hidden", String(!exploring));
      if (exploring && activeColor < 0) highlightColor(0);

      if (immediate || (step >= 0) !== (previousStep >= 0)) {
        setAnimation("matrixTravel", Number(step >= 0), step >= 0 ? 1.35 : .85, "none", immediate);
      }
      if (immediate || (step <= 0) !== (previousStep <= 0)) {
        playGalleryTransition(step > 0, immediate);
      }
      if (immediate || enteringCities !== (previousStep > galleryStep)) {
        playCityTransition(enteringCities, immediate);
      }
      previousStep = step;
      requestDraw();
    }

    reducedMotion.addEventListener("change", () => {
      if (reducedMotion.matches) {
        setAnimation("opening", Number(previousStep !== originStep), 0, "none", true);
        requestDraw();
      }
    });

    function startReadingWhenShown() {
      if (!scroll.awaitingScene || !contentReady()) return;
      const { matrixTravel, matrixOpacity, collapse, cityArrival } = animation;
      const atCities = Number(previousStep > galleryStep);
      if (animation.opening !== Number(previousStep > originStep) || matrixTravel !== Number(previousStep >= 0) || matrixOpacity !== Number(previousStep <= 0)
          || collapse !== atCities || cityArrival !== atCities) return;

      if (previousStep === galleryStep) gallery.inert = false;
      scroll.sceneShown();
    }

    function readFrame() {
      const { matrixTravel, matrixOpacity, collapse, cityArrival } = animation;
      // Smoothly enlarge at the original grid cell before starting the flight.
      // Reduced motion uses stationary fades with the same half-second phases.
      const selection = smooth((1 - matrixOpacity) / (1 - selectionStop));
      const travel = Math.max(0, 1 - matrixOpacity / selectionStop);
      const galleryOpacity = reducedMotion.matches && travel > 0 ? smooth(Math.abs(2 * travel - 1)) : selection;
      const gridMix = reducedMotion.matches ? Number(travel < .5) : 1 - travel;
      const gridOpacity = matrixOpacity * (1 - .7 * selection);
      gallery.style.setProperty("--gallery-opacity", String(galleryOpacity));
      gallery.style.setProperty("--grid-mix", String(gridMix));
      gallery.style.setProperty("--grid-scale-mix", String(gridMix * (reducedMotion.matches ? .3 : 1 - .7 * selection)));
      section.style.setProperty("--caption-opacity", String(smooth((.30 - matrixOpacity) / .30) * (1 - collapse)));
      gallery.style.setProperty("--burst-scale", reducedMotion.matches ? "1" : String(1 - .82 * collapse));
      gallery.style.setProperty("--burst-visibility", String(1 - collapse));
      startReadingWhenShown();
      return { opening: animation.opening, matrixTravel, matrixOpacity, gridOpacity, selectionOpacity: selection, cityArrival, pointOpacity: smooth((collapse - .22) / .78) };
    }

    return { slots, scroll, resize, readFrame,
      get chapter() { return previousStep; },
      get atMatrix() { return previousStep === 0 && animation.matrixTravel === 1 && animation.matrixOpacity === 1; },
      get atSphere() { return previousStep === sphereStep && animation.opening === 1 && animation.matrixTravel === 0; } };
  };
})();
