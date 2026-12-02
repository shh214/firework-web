window.createOpeningTitle = function (section, reducedMotion, requestDraw) {
  const lines = section.querySelectorAll(".opening-line, .opening-hint");
  const count = section.querySelector(".opening-count-display");
  const total = window.FIREWORK_CLOUD.photos.length;
  const format = new Intl.NumberFormat("en-US");
  count.parentElement.firstChild.nodeValue = format.format(total);
  let timeline;

  reducedMotion.addEventListener("change", () => {
    if (reducedMotion.matches) timeline?.progress(1);
  });

  function show(visible) {
    timeline?.kill();
    timeline = null;
    section.inert = !visible;
    if (!visible && section.hidden) return;
    timeline = gsap.timeline({ onComplete() {
      section.hidden = !visible;
      timeline = null;
      requestDraw();
    } });
    if (visible) {
      section.hidden = false;
      gsap.set(section, { opacity: 1 });
      const value = { photos: 0 };
      count.textContent = "0";
      timeline.fromTo(lines, { opacity: 0, y: 6 }, {
        opacity: 1, y: 0, duration: .42, stagger: .46, ease: "power2.out",
      }, 0);
      timeline.to(value, { photos: total, duration: .6, ease: "steps(14)",
        onUpdate() { count.textContent = format.format(Math.round(value.photos)); },
      }, 0);
      timeline.fromTo(count, { y: -6 }, { y: 0, duration: .6, ease: "bounce.out" }, 0);
    } else {
      timeline.to(section, { opacity: 0, duration: .3, ease: "power1.inOut" });
    }
    if (reducedMotion.matches) timeline.progress(1);
  }
  return { show, get animating() { return Boolean(timeline); } };
};
