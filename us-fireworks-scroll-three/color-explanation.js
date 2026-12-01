(() => {
  "use strict";

  // The formulas are representative colorants. The framing centers the visible burst.
  // Each size ratio also scales the dot. A completed cutout retains its original photo ID.
  // https://www.acs.org/content/dam/acsorg/education/students/highschool/chemistryclubs/July_ChemClubCal.pdf
  // https://inchemistry.acs.org/atomic-news/the-boom-in-fireworks.html
  const colors = [
    ["brilliant_orange", "2638268119", "CaCl₂", "Brilliant orange", [209.4, 46.8, 57.0], .90],
    ["deep_red", "3689615371", "SrCO₃", "Deep red", [107.7, 50.2, 49.5], .98, true],
    ["silvery_white", "183144473", "Ti / Mg", "Silvery white", [131.2, 51.2, 48.2], .78, true],
    ["lavender", "185773120", "SrCO₃ + CuCl", "Lavender", [147.6, 58.1, 57.1], .86],
    ["yellow", "185772909", "NaCl", "Yellow", [121.2, 51.1, 48.3], .95, true],
    ["bright_green", "55425461232", "BaCl₂", "Bright green", [130.9, 50, 50], 1, true],
    ["blue", "19345201070", "CuCl", "Blue", [125.7, 49.4, 50.1], .71, true],
  ];
  const assetPath = "assets/color-explanation/";
  const originStep = -2;
  const sphereStep = -1;
  const questionStep = 1;
  const galleryStep = 2;
  const wheelThreshold = 140;
  const cityWheelThreshold = 48;

  function createChapterScroll(showStep, cityEntry, readingTime) {
    let start, end;
    let step = originStep, readyAt = 0;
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
      if (start === undefined) return;
      if (!isAnchored() && cityEntry.syncScroll()) return;
      if (step === originStep && window.scrollY > 0) advance(1);
      else if (step === sphereStep && Math.abs(window.scrollY - sphereAnchor()) > 1) {
        advance(Math.sign(window.scrollY - sphereAnchor()));
      }
      if (isAnchored()) scrollTo(anchor());
      else if (entersFromCities(-1, 0)) select(galleryStep);
    }

    window.addEventListener("scroll", onScroll, { passive: true });
    window.bindSceneGestures((direction, distance, continuingReturn) => {
      if (start === undefined) return null;
      if (!isAnchored() && cityEntry.handlesScroll(direction)) {
        return { ready: cityEntry.canAdvance(direction, continuingReturn), advance: cityEntry.advance, threshold: cityWheelThreshold };
      }
      if (!isAnchored() && !entersFromCities(direction, distance) || step === originStep && direction < 0) return null;
      return { ready: canAdvance(direction, continuingReturn), advance, threshold: wheelThreshold };
    });

    return {
      get atCities() { return !isAnchored(); },
      get awaitingScene() { return readyAt === Infinity; },
      sceneShown() {
        if (readyAt === Infinity) readyAt = performance.now() + readingTime;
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

  window.createColorExplanation = function (section, circles, photoIndex, smooth, reducedMotion, requestDraw, cityEntry, readingTime) {
    const question = section.querySelector(".color-question");
    const gallery = section.querySelector(".color-gallery");
    const captions = section.querySelector(".color-captions");
    const slots = colors.map(([family, id, formula, name, [zoom, centerX, centerY], relativeSize, completed], column) => {
      const index = photoIndex.get(id);
      if (circles[index]?.family !== family) {
        throw new Error("Color explanation point does not match the circle layout: " + family);
      }

      const slot = document.createElement("button");
      slot.type = "button";
      slot.className = "color-slot";
      slot.setAttribute("aria-label", name + ", " + formula);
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
      slot.addEventListener("pointermove", event => {
        if (event.pointerType === "mouse") highlightColor(column);
      });
      slot.addEventListener("focus", () => highlightColor(column));
      slot.addEventListener("click", () => highlightColor(column));

      const caption = document.createElement("p");
      caption.className = "color-caption";
      caption.setAttribute("aria-hidden", "true");
      const heading = document.createElement("strong");
      heading.textContent = formula;
      caption.append(heading, " · " + name);
      captions.append(caption);
      return { index, slot, burst, caption, relativeSize, x: 0, y: 0, diameter: 0 };
    });

    const animation = { opening: 0, matrixTravel: 0, matrixOpacity: 1, collapse: 0, cityArrival: 0 };
    let previousStep = originStep, activeColor = -1, pendingOpacity, cityTransition;
    const scroll = createChapterScroll(showStep, cityEntry, readingTime);

    function highlightColor(column) {
      if (column === activeColor || (column >= 0 && gallery.inert)) return;
      activeColor = column;
      slots.forEach(({ slot, burst, caption }, i) => {
        const selected = i === column;
        slot.setAttribute("aria-pressed", String(selected));
        burst.classList.toggle("is-lit", selected);
        caption.classList.toggle("is-selected", selected);
        caption.setAttribute("aria-hidden", String(!selected));
      });
    }

    gallery.addEventListener("pointerleave", event => {
      if (event.pointerType === "mouse") {
        highlightColor(slots.findIndex(({ slot }) => slot.matches(":focus-visible")));
      }
    });
    gallery.addEventListener("focusout", event => {
      if (!gallery.contains(event.relatedTarget) && !gallery.matches(":hover")) highlightColor(-1);
    });

    function resize(width, height) {
      const spacing = width / slots.length;
      const burstSize = Math.min(spacing * .86, height * .126, 130);
      const dotSize = Math.min(spacing * .42, Math.max(12, Math.min(width, height) * .028));
      slots.forEach((entry, i) => {
        entry.x = (i + .5) * spacing;
        entry.y = height * .51;
        entry.diameter = dotSize * entry.relativeSize;
        entry.burst.style.width = burstSize * entry.relativeSize + "px";
        entry.slot.style.left = i * spacing + "px";
        entry.slot.style.width = spacing + "px";
      });
    }

    function setAnimation(property, value, duration, ease, immediate) {
      gsap.killTweensOf(animation, property);
      if (immediate) animation[property] = value;
      else if (animation[property] !== value) {
        gsap.to(animation, {
          [property]: value,
          duration: reducedMotion.matches ? .15 : duration,
          ease,
          onUpdate: requestDraw,
        });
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
      pendingOpacity = undefined;
      const questionVisible = step === questionStep;
      const exploring = step === galleryStep;
      const enteringCities = step > galleryStep;
      section.dataset.mode = questionVisible ? "question" : exploring ? "explore" : enteringCities ? "cities" : "outside";
      question.setAttribute("aria-hidden", String(!questionVisible));
      captions.setAttribute("aria-hidden", String(!exploring));
      gallery.inert = true;
      highlightColor(-1);

      if (immediate || (step === originStep) !== (previousStep === originStep)) {
        setAnimation("opening", Number(step > originStep), step === originStep ? .85 : 1.55, "none", immediate);
      }
      if (immediate || (step >= 0) !== (previousStep >= 0)) {
        setAnimation("matrixTravel", Number(step >= 0), step >= 0 ? 1.35 : .85, "none", immediate);
      }
      if (immediate || (step <= 0) !== (previousStep <= 0)) {
        setAnimation("matrixOpacity", Number(step <= 0), .55, "power2.inOut", immediate);
      }
      if (immediate || enteringCities !== (previousStep > galleryStep)) {
        playCityTransition(enteringCities, immediate);
      }
      previousStep = step;
      requestDraw();
    }

    function startReadingWhenShown() {
      if (!scroll.awaitingScene || pendingOpacity) return;
      const { matrixTravel, matrixOpacity, collapse, cityArrival } = animation;
      const atCities = Number(previousStep > galleryStep);
      if (animation.opening !== Number(previousStep > originStep) || matrixTravel !== Number(previousStep >= 0) || matrixOpacity !== Number(previousStep <= 0)
          || collapse !== atCities || cityArrival !== atCities) return;

      const transitions = section.getAnimations({ subtree: true })
        .filter(item => item.transitionProperty === "opacity" && item.playState !== "finished");
      if (!transitions.length) {
        if (previousStep === galleryStep) gallery.inert = false;
        scroll.sceneShown();
        return;
      }
      const settled = Promise.allSettled(transitions.map(item => item.finished));
      pendingOpacity = settled;
      settled.then(() => {
        if (pendingOpacity !== settled) return;
        pendingOpacity = undefined;
        requestDraw();
      });
    }

    function readFrame() {
      const { matrixTravel, matrixOpacity, collapse, cityArrival } = animation;
      gallery.style.setProperty("--burst-scale", reducedMotion.matches ? "1" : String(1 - .82 * collapse));
      gallery.style.setProperty("--burst-visibility", String(1 - collapse));
      startReadingWhenShown();
      return { opening: animation.opening, matrixTravel, matrixOpacity, cityArrival, pointOpacity: smooth((collapse - .22) / .78) };
    }

    return { slots, scroll, resize, readFrame,
      get inPhotoActs() { return previousStep > originStep && previousStep <= 0 && animation.opening === 1; },
      get atMatrix() { return previousStep === 0 && animation.matrixTravel === 1 && animation.matrixOpacity === 1; },
      get atSphere() { return previousStep === sphereStep && animation.opening === 1 && animation.matrixTravel === 0; } };
  };
})();
