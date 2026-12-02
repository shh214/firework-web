(() => {
  "use strict";

  window.createViewpointPhotos = (figure, map, onPhoto) => {
    const caption = figure.querySelector("figcaption");
    const strip = figure.querySelector(".viewpoint-images");
    const viewport = figure.parentElement;
    let point, current;

    function position() {
      if (!point) return;
      const frame = map.getBoundingClientRect();
      const bounds = viewport.getBoundingClientRect();
      const x = frame.left - bounds.left + frame.width * point.x / 100;
      const y = frame.top - bounds.top + frame.height * point.y / 100;
      const width = figure.offsetWidth, height = figure.offsetHeight;
      // Place the photos outward from the water, keeping the selected mark exposed.
      const preferredX = point.x < 50 ? x - width : x;
      const left = Math.max(6, Math.min(preferredX, bounds.width - width - 6));
      figure.style.left = left + "px";
      const gap = 18;
      const above = y - height - gap;
      const axisBottom = document.getElementById("axis").getBoundingClientRect().bottom - bounds.top;
      const top = above >= axisBottom + 4 ? above : Math.min(y + gap, bounds.height - height - 6);
      figure.style.top = top + "px";

      const captionX = x + gap + caption.offsetWidth <= bounds.width - 6 ? x + gap : x - gap - caption.offsetWidth;
      caption.style.left = (captionX - left) + "px";
      caption.style.top = (y - top) + "px";
    }

    const resize = new ResizeObserver(position);
    resize.observe(figure);
    resize.observe(map);
    resize.observe(viewport);

    function highlight(id) {
      if (id === current) return;
      current = id;
      onPhoto(id);
    }

    function show(selected) {
      point = selected;
      current = undefined;
      figure.hidden = !point;
      strip.replaceChildren();
      if (!point) return;
      caption.textContent = point.name;
      const photos = point.photos.map((id, index) => {
        const button = document.createElement("button");
        button.type = "button";
        const image = new Image();
        const details = window.FIREWORK_PHOTO_DETAILS.byId[id];
        if (details?.width && details.height) image.style.aspectRatio = details.width + " / " + details.height;
        image.alt = "Fireworks from " + point.name + ", photograph " + (index + 1);
        image.loading = index < 3 ? "eager" : "lazy";
        image.src = "assets/original-photos/" + id + ".jpg";
        button.append(image);
        button.addEventListener("pointerenter", () => highlight(id));
        button.addEventListener("focus", () => highlight(id));
        button.addEventListener("click", () => highlight(id));
        return button;
      });
      strip.append(...photos);
      strip.scrollLeft = 0;
      position();
      highlight(point.photos[0]);
    }

    strip.addEventListener("keydown", event => {
      const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!step) return;
      event.preventDefault();
      const buttons = Array.from(strip.children);
      const index = buttons.indexOf(event.target);
      buttons[(index + step + buttons.length) % buttons.length].focus();
    });

    return { show, focus() { strip.firstElementChild?.focus({ preventScroll: true }); } };
  };
})();
