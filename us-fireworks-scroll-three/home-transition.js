(() => {
  "use strict";

  window.createHomeTransition = (link, { reducedMotion, onStart, onBlack, onComplete }) => {
    const cover = document.createElement("div");
    cover.id = "home-fade";
    cover.hidden = true;
    cover.setAttribute("aria-hidden", "true");
    document.body.append(cover);
    const dialog = document.getElementById("photo-detail");
    const content = [document.querySelector("main"), dialog.querySelector(".detail-sheet")];
    const inputEvents = ["wheel", "touchstart", "touchmove", "touchend", "pointerdown", "pointermove", "pointerup", "click", "keydown", "keyup", "cancel"];
    let timeline = null;

    function blockSceneInput(event) {
      const control = event.target.closest?.("#site-home, #music-toggle");
      const keyboard = event.type === "keydown" || event.type === "keyup";
      if (keyboard && (event.key === "Tab" || event.ctrlKey || event.metaKey || event.altKey)) return;
      if (control && event.type !== "wheel" && event.type !== "touchmove"
          && (!keyboard || event.key === "Enter" || event.key === " ")) return;
      if (event.cancelable) event.preventDefault();
      event.stopImmediatePropagation();
    }

    link.addEventListener("click", event => {
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (timeline) return;

      onStart();
      const wasInert = content.map(node => node.inert);
      content.forEach(node => { node.inert = true; });
      for (const type of inputEvents) window.addEventListener(type, blockSceneInput, { capture: true, passive: false });
      // An open modal is in the browser's top layer. Its cover must live there too.
      (dialog.open ? dialog : document.body).append(cover);
      cover.hidden = false;
      cover.dataset.phase = "out";
      gsap.set(cover, { opacity: 0 });
      const duration = reducedMotion.matches ? .15 : 1;
      timeline = gsap.timeline({ defaults: { duration, ease: "sine.inOut" }, onComplete() {
        cover.hidden = true;
        delete cover.dataset.phase;
        gsap.set(cover, { clearProps: "opacity" });
        content.forEach((node, index) => { node.inert = wasInert[index]; });
        for (const type of inputEvents) window.removeEventListener(type, blockSceneInput, true);
        timeline = null;
        onComplete();
      } });
      timeline.to(cover, { opacity: 1 })
        .call(() => {
          onBlack();
          // The reset closes any photo dialog; keep black covering the document.
          document.body.append(cover);
          cover.dataset.phase = "in";
        })
        .to(cover, { opacity: 0 });
    });
  };
})();
