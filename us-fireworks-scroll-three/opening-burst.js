// Each spark follows its photograph to its current projected place on the globe.
window.createOpeningBurst = function (canvas, circles) {
  const ctx = canvas.getContext("2d");
  const trailStride = Math.max(1, Math.ceil(circles.length / 180));
  const sparks = circles.map(({ color }, index) => {
    // Stable variation keeps the same flight path on the return trip and on resize.
    const seed = Math.sin(index * 78.233 + 1) * 43758.5453;
    const variation = seed - Math.floor(seed);
    return { color, variation, delay: .065 * variation };
  });

  function distance(time) {
    const remaining = 1 - Math.max(0, Math.min(1, time));
    return 1 - remaining * remaining;
  }

  function altitude(dy, lift, p) {
    return dy * p - 4 * lift * p * (1 - p);
  }

  function drawTrail(spark, time, cx, cy, dx, dy, lift, head, opacity) {
    ctx.strokeStyle = spark.color;
    let x = cx + dx * head, y = cy + altitude(dy, lift, head);
    for (let segment = 0; segment < 5; segment++) {
      const p = distance(time - (segment + 1) * (.018 + .014 * spark.variation));
      const tailX = cx + dx * p, tailY = cy + altitude(dy, lift, p);
      const strength = 1 - segment / 5;
      ctx.lineWidth = (.7 + .85 * spark.variation) * strength;
      ctx.globalAlpha = opacity * strength * strength;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
      x = tailX;
      y = tailY;
      if (p === 0) break;
    }
  }

  function draw(progress, source, frame, width, height, reduced, contentTop = 0) {
    ctx.clearRect(0, 0, width, height);
    const cx = width / 2, cy = (height + contentTop) / 2;
    const glow = reduced ? 1 - progress : Math.max(0, 1 - progress / .28);
    if (glow > 0) {
      const radius = 15 + (reduced ? 0 : 12 * (1 - glow));
      const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      halo.addColorStop(0, "#fffbe8");
      halo.addColorStop(.10, "#ffedbc");
      halo.addColorStop(.20, "#ffc074b0");
      halo.addColorStop(.52, "#ff99542a");
      halo.addColorStop(1, "#ff873200");
      ctx.globalAlpha = glow;
      ctx.fillStyle = halo;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
    if (!progress) return;
    for (let i = 0; i < sparks.length; i++) {
      const spark = sparks[i], k = i * 6;
      const time = (progress - spark.delay) / (1 - spark.delay);
      const p = reduced ? 1 : distance(time);
      const dx = source[k] - cx, dy = source[k+1] - cy;
      const lift = Math.hypot(dx, dy) * (.06 + .15 * spark.variation);
      frame[k] = cx + dx * p;
      frame[k+1] = cy + altitude(dy, lift, p);
      frame[k+2] = source[k+2] * p;
      frame[k+3] = source[k+3] * p;
      frame[k+5] = source[k+5] * (reduced ? progress : Math.min(1, p * 3));
      if (!reduced && i % trailStride === 0 && time > 0) {
        const fade = Math.min(1, time * 14) * (1 - time) ** .8;
        drawTrail(spark, time, cx, cy, dx, dy, lift, p, fade);
      }
    }
    ctx.globalAlpha = 1;
  }

  return {
    resize(width, height, dpr) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      ctx.lineCap = "round";
    },
    setVisible(visible) { canvas.hidden = !visible; },
    draw,
  };
};
