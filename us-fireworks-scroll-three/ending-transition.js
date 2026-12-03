// Gather either waterways finale into the opening spark, then reset the story.
window.createEndingTransition = function ({ reducedMotion, getTarget, onStart, onReset, onComplete }) {
  const canvas = document.createElement("canvas");
  canvas.id = "ending-transition";
  canvas.hidden = true;
  canvas.setAttribute("aria-hidden", "true");
  document.body.append(canvas);
  const context = canvas.getContext("2d");
  const main = document.querySelector("main");
  const motion = { progress: 0 };
  let timeline, dots = [], wasInert, reduced = false;

  function draw() {
    const width = innerWidth, height = innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    const pixelWidth = Math.round(width * ratio), pixelHeight = Math.round(height * ratio);
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth;
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight;
    context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    context.globalAlpha = 1;
    context.fillStyle = "#000";
    context.fillRect(0, 0, width, height);
    const { x, y } = getTarget();
    const travel = reduced ? 0 : motion.progress;
    const glow = Math.max(0, (motion.progress - .84) / .16);
    for (const dot of dots) {
      const fromX = dot.x * width, fromY = dot.y * height;
      context.globalAlpha = dot.alpha * (reduced ? 1 - motion.progress : 1);
      context.fillStyle = glow > 0 ? `rgb(${dot.rgb.map((channel, i) =>
        Math.round(channel + ([255, 241, 213][i] - channel) * glow)).join(",")})` : dot.color;
      context.beginPath();
      context.arc(fromX + (x - fromX) * travel, fromY + (y - fromY) * travel,
        dot.radius + (2 - dot.radius) * travel, 0, 2 * Math.PI);
      context.fill();
    }
  }

  function finish(completed = true) {
    timeline = null;
    canvas.hidden = true;
    canvas.style.removeProperty("opacity");
    dots = [];
    main.inert = wasInert;
    onComplete(completed);
  }

  function start(points) {
    if (timeline) return;
    reduced = reducedMotion.matches;
    dots = points.map(dot => ({ ...dot, x: dot.x / innerWidth, y: dot.y / innerHeight,
      rgb: gsap.utils.splitColor(dot.color) }));
    motion.progress = 0;
    wasInert = main.inert;
    main.inert = true;
    onStart();
    canvas.hidden = false;
    gsap.set(canvas, { opacity: 1 });
    draw();
    timeline = gsap.timeline({ onComplete: finish });
    timeline.to(motion, { progress: 1, duration: reduced ? .15 : 1.6,
      ease: "power2.inOut", onUpdate: draw })
      .call(onReset, [], reduced ? ">" : "+=.16")
      .to(canvas, { opacity: 0, duration: .28, ease: "sine.inOut" });
  }

  window.addEventListener("resize", () => { if (timeline) draw(); });
  reducedMotion.addEventListener("change", () => {
    if (timeline && reducedMotion.matches) timeline.progress(1);
  });
  return {
    start,
    cancel() {
      if (!timeline) return;
      timeline.kill();
      finish(false);
    },
    get active() { return !!timeline; },
  };
};
