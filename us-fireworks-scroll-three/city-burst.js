(() => {
  "use strict";
  const styles = {
    radial: { duration: 1.15 },
    willow: { duration: 1.65 },
  };
  const radialCities = new Set(["San Diego", "San Francisco", "Seattle", "New York City", "Philadelphia"]);
  const clamp = n => Math.max(0, Math.min(1, n));
  const smooth = n => { const t = clamp(n); return t * t * (3 - 2 * t); };
  const out = n => 1 - (1 - clamp(n)) ** 3;

  window.createCityBurst = function (canvas, circles, reducedMotion, requestDraw) {
    const ctx = canvas.getContext("2d");
    let style = "radial";
    let timeline, indices, initial, initialWidth, initialHeight, gatherVisible, active = false;
    let width = 1, height = 1;
    const motion = { gather: 0, burst: 0 };
    const point = { x: 0, y: 0 };

    function cancel() {
      timeline?.kill();
      timeline = null;
      if (active) window.fireworkAudio?.stopBurst();
      active = false;
      canvas.hidden = true;
      ctx.clearRect(0, 0, width, height);
    }

    function play(from, chosen, w, h, city, onComplete, waitForArrival = false) {
      cancel();
      style = radialCities.has(city) ? "radial" : "willow";
      initial = Float32Array.from(from);
      indices = chosen;
      // A different city's firework may be the only visible group. Gather that
      // group before releasing the newly selected city's dots.
      gatherVisible = chosen.every(i => from[i * 6 + 5] <= .01);
      initialWidth = w;
      initialHeight = h;
      motion.gather = motion.burst = 0;
      active = true;
      canvas.hidden = false;
      canvas.dataset.style = style;
      canvas.dataset.city = city;
      const reduced = reducedMotion.matches;
      const burstAt = reduced ? .2 : .56;
      timeline = gsap.timeline({
        paused: waitForArrival,
        onStart: () => window.fireworkAudio?.playCity(city),
        onUpdate: requestDraw,
        onComplete() {
          active = false;
          canvas.hidden = true;
          ctx.clearRect(0, 0, width, height);
          timeline = null;
          onComplete();
          requestDraw();
        },
      });
      timeline.to(motion, { gather: 1, duration: reduced ? .15 : .46, ease: "power2.inOut" })
        .call(() => window.fireworkAudio?.playBurst(reduced, style), [], burstAt)
        .to(motion, { burst: 1, duration: reduced ? .15 : styles[style].duration, ease: "none" }, burstAt);
      requestDraw();
    }

    function sample(p, rank, dx, dy, radius, cx, cy) {
      p = clamp(p);
      const variation = (Math.sin((rank + 1) * 78.233) * 43758.5453) % 1;
      const distance = Math.hypot(dx, dy);
      let x, y;
      if (style === "willow") {
        const arch = Math.sin(Math.PI * p);
        x = dx * out(p) + radius * .06 * Math.sin(2 * Math.PI * p) * variation;
        y = dy * out(p) - radius * (.4 + .16 * Math.abs(variation)) * arch;
      } else {
        x = dx * out(p);
        y = dy * out(p) - distance * (.08 + .05 * Math.abs(variation)) * 4 * p * (1 - p);
      }
      point.x = cx + x;
      point.y = cy + y;
      return point;
    }

    function compose(frame, positions, endFrame) {
      if (!active) return false;
      const reduced = reducedMotion.matches;
      const c = motion.gather, p = motion.burst;
      const sx = width / initialWidth, sy = height / initialHeight, sizeScale = Math.min(sx, sy);
      let cx = 0, cy = 0, radius = 0;
      for (const i of indices) { cx += positions[i * 2]; cy += positions[i * 2 + 1]; }
      cx /= indices.length;
      cy /= indices.length;
      for (const i of indices) radius = Math.max(radius, Math.hypot(positions[i * 2] - cx, positions[i * 2 + 1] - cy));
      frame.set(initial);
      for (let k = 0; k < frame.length; k += 6) {
        frame[k] *= sx;
        frame[k + 1] *= sy;
        frame[k + 2] *= sizeScale;
        frame[k + 3] *= sizeScale;
        if (gatherVisible && !reduced) {
          frame[k] += (cx - frame[k]) * c;
          frame[k + 1] += (cy - frame[k + 1]) * c;
          frame[k + 2] += (1 - frame[k + 2]) * c;
          frame[k + 3] = frame[k + 2];
        }
        frame[k + 5] *= gatherVisible ? 1 - smooth((c - .7) / .3) : 1 - c;
      }
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = "lighter";
      const stride = Math.max(1, Math.ceil(indices.length / 160));
      indices.forEach((index, rank) => {
        const k = index * 6, dx = positions[index * 2] - cx, dy = positions[index * 2 + 1] - cy;
        if (c < 1) {
          if (!reduced && !gatherVisible) {
            frame[k] += (cx - frame[k]) * c;
            frame[k + 1] += (cy - frame[k + 1]) * c;
            frame[k + 2] += (1 - frame[k + 2]) * c;
            frame[k + 3] = frame[k + 2];
          }
          frame[k + 5] = initial[k + 5] * (1 - smooth((c - .7) / .3));
          return;
        }
        const pos = sample(reduced ? 1 : p, rank, dx, dy, radius, cx, cy);
        frame[k] = pos.x;
        frame[k + 1] = pos.y;
        frame[k + 2] = frame[k + 3] = endFrame[k + 2] * (reduced ? 1 : .15 + .85 * smooth(p / .45));
        frame[k + 5] = reduced ? p : p === 0 ? 0 : .7 + .3 * smooth(p / .35);
        if (reduced || p <= 0 || p >= .95 || rank % stride !== 0) return;
        let x = pos.x, y = pos.y;
        ctx.strokeStyle = circles[index].color;
        const tail = style === "willow" ? .036 : .024;
        for (let segment = 0; segment < 6; segment++) {
          const past = Math.max(0, p - tail * (segment + 1));
          const end = sample(past, rank, dx, dy, radius, cx, cy);
          ctx.globalAlpha = .62 * (1 - segment / 6) ** 1.7 * Math.sin(Math.PI * p) ** .7;
          ctx.lineWidth = (1.1 - segment * .12) * Math.min(1.4, width / 1200);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(end.x, end.y); ctx.stroke();
          x = end.x; y = end.y;
          if (past === 0) break;
        }
      });
      const glow = smooth((c - .5) / .5) * (1 - smooth(p / .32));
      if (glow > 0) {
        const r = 18 + p * 45;
        const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        halo.addColorStop(0, "#fffbe8");
        halo.addColorStop(.12, "#ffe6b8");
        halo.addColorStop(.35, "#ffbd6855");
        halo.addColorStop(1, "#ffad3300");
        ctx.globalAlpha = glow;
        ctx.fillStyle = halo;
        ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;
      return true;
    }

    return {
      play, cancel, compose,
      resume() { timeline?.play(); },
      get active() { return active; },
      get reveal() { return motion.gather; },
      resize(w, h, dpr) {
        width = w; height = h;
        canvas.width = Math.round(w * Math.min(dpr, 1.5));
        canvas.height = Math.round(h * Math.min(dpr, 1.5));
        ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
        ctx.lineCap = "round";
      },
    };
  };
})();
