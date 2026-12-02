window.createOpeningTitle = function (section, animation, reducedMotion, requestDraw) {
  const copy = section.querySelector(".opening-copy");
  const letters = section.querySelector(".opening-letters");
  const thread = section.querySelector(".opening-thread");
  const lines = copy.querySelectorAll(".opening-line, .opening-hint");
  const count = copy.querySelector(".opening-count-display");
  const total = window.FIREWORK_CLOUD.photos.length;
  const format = new Intl.NumberFormat("en-US");
  count.parentElement.firstChild.nodeValue = count.textContent = format.format(total);

  let atOrigin = true, reveal;
  const lift = { progress: 0 };
  let glyphs, launchY, tailLength;

  function measureLetters() {
    const stage = section.getBoundingClientRect();
    const centerX = stage.left + stage.width / 2;
    const centerY = stage.top + stage.height / 2;
    const fragment = document.createDocumentFragment();
    const range = document.createRange();
    const firstLine = lines[0].getBoundingClientRect();
    const copyHeight = copy.offsetHeight;
    launchY = firstLine.top + firstLine.height / 2 - centerY;
    tailLength = Math.min(54, stage.height * .075);
    thread.style.height = tailLength + "px";
    glyphs = [];
    let halfWidth = 1;
    // Measure the typeset letters in place, including kerning and wrapped rows.
    for (const line of lines) {
      const style = getComputedStyle(line);
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest('[aria-hidden="true"]')) continue;
        for (let i = 0; i < node.length; i++) {
          const char = node.data[i];
          if (!char.trim()) continue;
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = range.getBoundingClientRect();
          const el = document.createElement("span");
          el.textContent = char;
          Object.assign(el.style, {
            fontSize: style.fontSize, color: style.color, lineHeight: rect.height + "px",
            left: rect.left - stage.left + "px", top: rect.top - stage.top + "px",
          });
          const x = rect.left + rect.width / 2 - centerX;
          const y = rect.top + rect.height / 2 - centerY;
          halfWidth = Math.max(halfWidth, Math.abs(x));
          glyphs.push({ el, x, y });
          fragment.append(el);
        }
      }
    }
    for (const glyph of glyphs) {
      glyph.side = glyph.x / halfWidth;
      const row = Math.max(0, (glyph.y - launchY) / copyHeight);
      glyph.tail = tailLength * (.72 * Math.abs(glyph.side) + .28 * row);
    }
    letters.replaceChildren(fragment);
  }

  function drawLift() {
    const p = lift.progress;
    const moving = p > 0 && p < 1;
    copy.style.opacity = p === 0 ? "1" : "0";
    const folding = moving && p < .5;
    letters.hidden = !folding;
    thread.hidden = !moving || p <= .44;
    if (!moving) return;
    if (!glyphs) measureLetters();

    // p measures the tip's distance along its path. From halfway onward only
    // the thread travels, with its tip landing at the center of the burst canvas.
    const threadMix = Math.max(0, Math.min(1, (p - .44) / .06));
    if (!thread.hidden) {
      thread.style.opacity = threadMix;
      const length = Math.min(1, (1 - p) / .065);
      thread.style.transform = `translateY(${launchY * (1 - p)}px) scaleY(${length})`;
    }
    if (!folding) return;
    letters.style.opacity = 1 - threadMix;
    for (const { el, x, y, side, tail } of glyphs) {
      // A letter near the crease moves first. The outer letters hang back,
      // turn toward the fold, and join the same short vertical trail.
      const delay = .38 * (Math.hypot(side, .1) - .1);
      const t = Math.max(0, (p * 2 - delay) / (1 - delay));
      const fold = t * t * (3 - 2 * t);
      const spread = 1 - fold;
      const bend = 68 * Math.tanh(3 * side) * Math.sin(Math.PI * t);
      const dy = (launchY * .5 + tail - y) * t;
      el.style.transform = `translate(${-x * fold}px, ${dy}px) rotate(${bend}deg) scale(${spread}, ${1 - .75 * fold})`;
    }
  }

  new ResizeObserver(() => {
    glyphs = null;
    drawLift();
  }).observe(section);
  const flight = gsap.timeline({
    paused: true,
    onUpdate: requestDraw,
    onComplete() { section.hidden = true; requestDraw(); },
    onReverseComplete: requestDraw,
  });
  flight.to(lift, { progress: 1, duration: 1.65, ease: "power1.in", onUpdate: drawLift })
    .addLabel("ignition")
    .to(animation, { opening: 1, duration: 1.55, ease: "none" }, "ignition");

  function show(origin, immediate) {
    atOrigin = origin;
    section.inert = !origin;
    section.hidden = false;
    if (immediate || reducedMotion.matches) {
      flight.pause().progress(origin ? 0 : 1);
      section.hidden = !origin;
    } else if (origin) {
      flight.timeScale(1.5).reverse();
    } else {
      flight.timeScale(1).play();
    }
    if (!origin || !immediate || reducedMotion.matches) return;
    const value = { photos: 0 };
    count.textContent = "0";
    reveal = gsap.timeline({ onComplete() { reveal = null; requestDraw(); } });
    reveal.fromTo(lines, { opacity: 0, y: 6 }, {
      opacity: 1, y: 0, duration: .8, stagger: .95, ease: "power2.out",
    }, 0)
      .to(value, { photos: total, duration: .85, ease: "steps(18)",
        onUpdate() { count.textContent = format.format(Math.round(value.photos)); },
      }, 0)
      .fromTo(count, { y: -6 }, { y: 0, duration: .85, ease: "bounce.out" }, 0);
  }

  reducedMotion.addEventListener("change", () => {
    if (!reducedMotion.matches) return;
    reveal?.progress(1);
    flight.pause().progress(atOrigin ? 0 : 1);
    section.hidden = !atOrigin;
    requestDraw();
  });
  return { show, get animating() { return Boolean(reveal) || flight.isActive(); } };
};
