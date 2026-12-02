window.createOpeningTitle = function (section, animation, reducedMotion, requestDraw) {
  const copy = section.querySelector(".opening-copy");
  const trail = section.querySelector(".opening-trail");
  const ctx = trail.getContext("2d");
  const lines = copy.querySelectorAll(".opening-line, .opening-hint");
  const count = copy.querySelector(".opening-count-display");
  const total = window.FIREWORK_CLOUD.photos.length;
  const format = new Intl.NumberFormat("en-US");
  count.parentElement.firstChild.nodeValue = count.textContent = format.format(total);

  let atOrigin = true, reveal;
  const lift = { progress: 0 };
  let ink, launchY, trailLength, tailImage;

  function measureInk() {
    // Rasterize the laid-out rows once. Keep wrapped rows and the final count
    // exactly where the reader saw them, including the italic ink overhang.
    const stage = section.getBoundingClientRect();
    const block = copy.getBoundingClientRect();
    const mask = document.createElement("canvas");
    mask.width = Math.ceil(stage.width);
    mask.height = Math.ceil(block.height + 8);
    const brush = mask.getContext("2d", { willReadFrequently: true });
    const range = document.createRange();
    for (const line of lines) {
      const style = getComputedStyle(line);
      brush.font = style.fontStyle + " " + style.fontWeight + " " + style.fontSize + " " + style.fontFamily;
      brush.fillStyle = style.color;
      const metrics = brush.measureText("Ag");
      const baseline = (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
      const rows = new Map();
      const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        if (node.parentElement.closest('[aria-hidden="true"]')) continue;
        for (let i = 0; i < node.length; i++) {
          range.setStart(node, i);
          range.setEnd(node, i + 1);
          const rect = range.getBoundingClientRect();
          if (!rect.width) continue;
          if (!rows.has(rect.top)) rows.set(rect.top, { x: rect.left - stage.left,
            y: rect.top + rect.height / 2 - block.top + 4 + baseline, text: "" });
          rows.get(rect.top).text += node.data[i];
        }
      }
      for (const row of rows.values()) brush.fillText(row.text, row.x, row.y);
    }

    const pixels = brush.getImageData(0, 0, mask.width, mask.height).data;
    const first = lines[0].getBoundingClientRect();
    launchY = first.top + first.height / 2 - stage.top - stage.height / 2;
    trailLength = Math.min(62, stage.height * .09);
    ink = [];
    let halfWidth = 1;
    for (let y = 0; y < mask.height; y++) {
      for (let x = 0; x < mask.width; x++) {
        const i = 4 * (y * mask.width + x);
        if (pixels[i + 3] < 8) continue;
        const dx = x + .5 - stage.width / 2;
        halfWidth = Math.max(halfWidth, Math.abs(dx));
        ink.push({ x: dx, y: block.top - stage.top + y - 3.5 - stage.height / 2,
          alpha: pixels[i + 3] / 255 * pixels[i] / 199 });
      }
    }
    for (const point of ink) {
      const side = Math.abs(point.x / halfWidth);
      const row = Math.max(0, Math.min(1, (point.y - launchY) / block.height));
      point.edge = side * side * (3 - 2 * side);
      point.row = row;
      point.tail = .76 * (Math.hypot(side, .16) - .16) / .853 + .24 * row;
    }
    const dpr = Math.min(devicePixelRatio || 1, 2);
    trail.width = Math.round(stage.width * dpr);
    trail.height = Math.round(stage.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, trail.width / 2, trail.height / 2);
    // Cache the same ink at full convergence. Beyond halfway only this small
    // footprint needs to move, including when the reader reverses the flight.
    tailImage = document.createElement("canvas");
    tailImage.width = Math.ceil(8 * dpr);
    tailImage.height = Math.ceil((trailLength + 8) * dpr);
    const brushTail = tailImage.getContext("2d");
    brushTail.setTransform(dpr, 0, 0, dpr, tailImage.width / 2, 2 * dpr);
    paintInk(brushTail, 1, 0, 0);
  }

  function drawLift() {
    const p = lift.progress;
    trail.hidden = p <= 0 || p >= 1;
    if (trail.hidden) {
      copy.style.opacity = p === 0 ? "1" : "0";
      return;
    }
    if (!ink) measureInk();
    const q = Math.min(1, p * 2);
    const fold = q * q * (3 - 2 * q);
    const headY = launchY * (1 - p);
    // The sides lag behind the pinch, then catch up at the speed of the head.
    // Both this offset and its slope vanish at the halfway handoff.
    const sag = launchY * p * (1 - q) ** 2 * (1 + 2 * q);
    const end = Math.max(0, (p - .87) / .13);
    const length = trailLength * (1 - end * end * (3 - 2 * end));
    const pickup = Math.min(1, p / .014);
    copy.style.opacity = 1 - pickup;
    trail.style.opacity = pickup;
    ctx.clearRect(-trail.clientWidth / 2 - 1, -trail.clientHeight / 2 - 1,
      trail.clientWidth + 2, trail.clientHeight + 2);
    if (p < .5) {
      paintInk(ctx, fold, headY, sag);
    } else {
      const scale = length / trailLength;
      ctx.globalAlpha = 1;
      ctx.drawImage(tailImage, -4, headY - 2 * scale, 8, (trailLength + 8) * scale);
    }
  }

  function paintInk(brush, fold, headY, sag) {
    const rowLag = 2.6 * (fold * (1 - fold)) ** 2;
    brush.fillStyle = `rgb(${199 + 53 * fold} ${198 + 35 * fold} ${195 - 11 * fold})`;
    for (const point of ink) {
      const localFold = fold - rowLag * point.row;
      const spread = 1 - localFold;
      const x = point.x * spread;
      const y = headY + (point.y - launchY) * spread + sag * (point.edge + .55 * point.row)
        + trailLength * point.tail * localFold;
      const weight = 1 - point.tail;
      const thickness = 1 + fold * (.05 + .9 * weight * weight);
      const height = 1 + localFold * (1 + 4 * point.tail) + rowLag * 12 * point.row;
      brush.globalAlpha = point.alpha * (spread + fold * (.0015 + .10 * weight ** 3));
      brush.fillRect(x - thickness / 2, y - .5, thickness, height);
    }
  }

  new ResizeObserver(() => {
    ink = null;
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
    reveal = gsap.timeline({ onComplete() {
      reveal = null;
      if (!reducedMotion.matches) measureInk();
      requestDraw();
    } });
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
