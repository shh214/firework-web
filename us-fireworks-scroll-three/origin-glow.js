// A smooth shell occludes the rotating light shafts until they reach its rim.
window.createOriginGlow = function (canvas, reducedMotion) {
  const ctx = canvas.getContext("2d");
  const radius = 6;
  ctx.setTransform(canvas.width / 40, 0, 0, canvas.height / 40, canvas.width / 2, canvas.height / 2);
  const shell = ctx.createRadialGradient(-2, -2.5, .3, 0, 0, radius);
  shell.addColorStop(0, "#ffedc7");
  shell.addColorStop(.40, "#d89b58");
  shell.addColorStop(.82, "#6a3d22");
  shell.addColorStop(1, "#3c241b");

  function surface([lon, lat]) {
    const a = lon * Math.PI / 180, b = lat * Math.PI / 180;
    return [Math.sin(a) * Math.cos(b), -Math.sin(b), Math.cos(a) * Math.cos(b)];
  }
  const vents = [[-30,14], [15,27], [46,-48], [103,3], [149,41], [181,-12], [228,9]].map(surface);
  let active = false, frame = 0;

  function draw(now) {
    frame = 0;
    const angle = reducedMotion.matches ? .45 : now * .00115;
    const sin = Math.sin(angle), cos = Math.cos(angle);
    function project([x, y, z]) {
      const u = x * cos + z * sin, depth = z * cos - x * sin;
      return { x: radius * (.94 * u - .342 * y), y: radius * (.342 * u + .94 * y), depth };
    }
    ctx.clearRect(-20, -20, 40, 40);
    for (const [i, vent] of vents.entries()) {
      const { x, y, depth } = project(vent);
      if (depth <= 0) continue;
      const distance = Math.hypot(x, y);
      const pulse = (.5 + .5 * Math.sin(2.5 * angle + i * 2.1)) ** 3;
      const strength = (1 - depth * depth) * (.28 + .72 * pulse) * Math.min(1, depth * 6);
      const dx = x / distance, dy = y / distance;
      const length = radius + 3 + 10 * strength;
      const light = ctx.createLinearGradient(x, y, dx * length, dy * length);
      light.addColorStop(0, "#fff6cf");
      light.addColorStop(.32, "#ffc074");
      light.addColorStop(1, "rgba(255,148,51,0)");
      ctx.globalAlpha = strength;
      ctx.fillStyle = light;
      const width = .7 + 1.8 * strength;
      ctx.beginPath();
      ctx.moveTo(x - dy * .45, y + dx * .45);
      ctx.lineTo(dx * length - dy * width, dy * length + dx * width);
      ctx.lineTo(dx * length + dy * width, dy * length - dx * width);
      ctx.lineTo(x + dy * .45, y - dx * .45);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = shell;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, 2 * Math.PI);
    ctx.fill();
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
