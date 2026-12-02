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
  // One continuous ascent carries both the narrowing caption and its streak.
  flight.to(copy, { top: "0%", yPercent: -50, duration: 1.30,
    ease: t => t * (.55 + .45 * t),
  }, 0)
    .to(ink, { scaleX: .008, scaleY: .48, duration: .80, ease: "power2.inOut" }, 0)
    .fromTo(streak, { opacity: 0, scaleY: .26 }, { opacity: 1, scaleY: .55, duration: .18 }, .61)
    .to(ink, { opacity: 0, duration: .16 }, .64)
    .to(streak, { scaleY: 1, duration: .49, ease: "power1.in" }, .79)
    .addLabel("ignition", 1.30)
    .to(streak, { opacity: 0, scaleY: .08, duration: .16 }, "ignition")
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
