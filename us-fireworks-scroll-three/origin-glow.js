// A smooth point of light with narrow emissions that rotate past its silhouette.
window.createOriginGlow = function (canvas, reducedMotion) {
  const ctx = canvas.getContext("2d");
  ctx.setTransform(canvas.width / 40, 0, 0, canvas.height / 40, canvas.width / 2, canvas.height / 2);

  // Bake the bright filament and its scattered light into one feathered stroke.
  const ray = document.createElement("canvas");
  ray.width = 96;
  ray.height = 48;
  const brush = ray.getContext("2d");
  const image = brush.createImageData(ray.width, ray.height);
  for (let x = 0; x < ray.width; x++) {
    const along = x / (ray.width - 1);
    const envelope = (1 - along) ** 1.05;
    for (let y = 0; y < ray.height; y++) {
      const across = (y + .5 - ray.height / 2) / 4;
      const filament = Math.exp(-.5 * (across / (.36 + .23 * (1 - along))) ** 2);
      const scatter = Math.exp(-.5 * (across / (1.15 + along * .8)) ** 2);
      const i = (y * ray.width + x) * 4;
      image.data[i] = 255;
      image.data[i + 1] = 194 + 54 * filament;
      image.data[i + 2] = 134 + 99 * filament;
      image.data[i + 3] = 255 * envelope * (.74 * filament + .26 * scatter);
    }
  }
  brush.putImageData(image, 0, 0);

  const core = ctx.createRadialGradient(0, 0, 0, 0, 0, 12);
  core.addColorStop(0, "#fffef7");
  core.addColorStop(.10, "#fffbe9");
  core.addColorStop(.19, "#ffe8bd");
  core.addColorStop(.30, "#b98957");
  core.addColorStop(.48, "#4a3121");
  core.addColorStop(.73, "#140e0a");
  core.addColorStop(1, "#000");
  const slits = [
    { phase: .1, latitude: .19, reach: 1 },
    { phase: 2.26, latitude: -.48, reach: .68 },
    { phase: 3.65, latitude: .36, reach: .90 },
    { phase: 5.19, latitude: -.14, reach: .52 },
  ];
  let active = false, frame = 0;

  function draw(now) {
    frame = 0;
    const angle = reducedMotion.matches ? .7 : now * .00093;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#000";
    ctx.fillRect(-20, -20, 40, 40);
    ctx.fillStyle = core;
    ctx.fillRect(-12, -12, 24, 24);
    ctx.globalCompositeOperation = "lighter";
    for (const { phase, latitude, reach } of slits) {
      const longitude = angle + phase;
      const depth = Math.cos(latitude) * Math.cos(longitude);
      if (depth < -.24) continue;
      const x = Math.cos(latitude) * Math.sin(longitude);
      const y = Math.sin(latitude) * .85 + depth * .53;
      // Maximum transmission occurs just as the opening turns into view.
      const alignment = .32 + .68 * Math.exp(-2.8 * (depth - .18) ** 2);
      const emerging = Math.min(1, (depth + .24) / .35);
      const intensity = alignment * emerging * reach;
      ctx.save();
      ctx.rotate(Math.atan2(y, x) + angle * .42 + .38);
      ctx.globalAlpha = intensity;
      const length = 11 + 7 * intensity;
      ctx.drawImage(ray, 1.4, -5.2, length, 10.4);
      // Softer spill beside the filament keeps the slit from reading as a spoke.
      ctx.rotate(.16);
      ctx.globalAlpha = .31 * intensity * intensity;
      ctx.drawImage(ray, 1.6, -4, length * .78, 8);
      ctx.restore();
    }
    if (!reducedMotion.matches) frame = requestAnimationFrame(draw);
  }

  function sync() {
    cancelAnimationFrame(frame);
    if (active && !document.hidden) draw(performance.now());
  }
  reducedMotion.addEventListener("change", sync);
  document.addEventListener("visibilitychange", sync);
  return visible => { active = visible; sync(); };
};
