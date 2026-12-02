window.createOpeningTitle = function (section, animation, reducedMotion, requestDraw) {
  const copy = section.querySelector(".opening-copy");
  const ink = section.querySelector(".opening-ink");
  const streak = section.querySelector(".opening-streak");
  const lines = ink.querySelectorAll(".opening-line, .opening-hint");
  const count = ink.querySelector(".opening-count-display");
  const total = window.FIREWORK_CLOUD.photos.length;
  const format = new Intl.NumberFormat("en-US");
  count.parentElement.firstChild.nodeValue = count.textContent = format.format(total);

  let atOrigin = true, reveal;
  // The top of the flight area is the burst canvas's center. Percentage positions
  // keep the streak's tip on that center even if the viewport changes mid-flight.
  gsap.set(copy, { y: 0, yPercent: -100 });
  const flight = gsap.timeline({
    paused: true,
    onUpdate: requestDraw,
    onComplete() { section.hidden = true; requestDraw(); },
    onReverseComplete: requestDraw,
  });
  // This timeline is measured in distance: 0 is the caption, .5 is halfway
  // to the origin, and 1 is ignition. All parts follow the same flight speed.
  const ascent = gsap.timeline({ paused: true, defaults: { ease: "none" } });
  ascent.to(copy, { top: "0%", yPercent: -50, duration: 1 }, 0)
    .to(ink, { scaleX: .008, scaleY: .48, duration: .5, ease: "sine.out" }, 0)
    .fromTo(streak, { opacity: 0, scaleY: .2 }, { opacity: 1, duration: .20, ease: "sine.inOut" }, .30)
    .to(ink, { opacity: 0, duration: .20, ease: "sine.inOut" }, .30)
    .to(streak, { scaleY: 1, duration: .47, ease: "sine.inOut" }, .30)
    .to(streak, { scaleY: .36, duration: .23, ease: "sine.inOut" }, .77);

  // Accelerate off the page, then coast toward the burst with a little
  // velocity left at contact so the ascent never appears to stop and wait.
  flight.to(ascent, { time: 1, duration: 1.38, ease: t => .22 * t + .78 * t * t * (3 - 2 * t) })
    .addLabel("ignition")
    .to(streak, { opacity: 0, scaleY: .08, duration: .16, ease: "sine.out" }, "ignition")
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
