(() => {
  "use strict";

  window.createCityViewpoints = (viewport, mapWidth, mapHeight, redraw) => {
    const layer = viewport.querySelector(".viewpoint-marks");
    const title = viewport.querySelector(".viewpoint-title");
    const pictures = viewport.querySelector(".viewpoint-photos");
    const svgNS = "http://www.w3.org/2000/svg";
    const lines = document.createElementNS(svgNS, "svg");
    lines.setAttribute("viewBox", `0 0 ${mapWidth} ${mapHeight}`);
    lines.setAttribute("aria-hidden", "true");
    lines.classList.add("viewpoint-lines");
    let points = [], buttons = [], active, pinned, currentPhoto, photoIds = new Set();
    let linesDirty = true;
    const photos = window.createViewpointPhotos(pictures, layer, id => {
      currentPhoto = id;
      linesDirty = true;
      redraw();
    });

    function select(index) {
      if (index === active) return;
      buttons[active]?.removeAttribute("data-active");
      active = index;
      const point = points[index];
      photoIds = new Set(point?.photos);
      linesDirty = true;
      buttons[index]?.setAttribute("data-active", "");
      photos.show(point);
      if (!point) redraw();
    }

    function dismiss() {
      if (active === undefined) return;
      buttons[active].focus({ preventScroll: true });
      pinned = undefined;
      select(undefined);
    }

    function drawLines(byId) {
      if (!linesDirty) return;
      linesDirty = false;
      const fragment = document.createDocumentFragment();
      function connect(point, id, highlighted) {
        const node = byId.get(id);
        if (!node) return;
        const line = document.createElementNS(svgNS, "line");
        line.setAttribute("x1", point.x * mapWidth / 100);
        line.setAttribute("y1", point.y * mapHeight / 100);
        line.setAttribute("x2", node.x);
        line.setAttribute("y2", node.y);
        line.classList.toggle("current", highlighted);
        fragment.append(line);
      }
      if (active === undefined) {
        // The archive is ordered geographically. Sample a few places across the frame.
        const samples = Math.min(3, points.length);
        for (let i = 0; i < samples; i++) {
          const point = points[Math.floor((i + .5) * points.length / samples)];
          connect(point, point.photos[0], false);
        }
      } else {
        const point = points[active];
        // Large sets can contain dozens of exposures from one coordinate.
        for (const id of point.photos.filter(id => id !== currentPhoto).slice(0, 3)) connect(point, id, false);
        connect(point, currentPhoto, true);
      }
      lines.replaceChildren(fragment);
    }

    function nearest(event) {
      const box = layer.getBoundingClientRect();
      let closest, distance = event.pointerType === "touch" ? 20 : 12;
      points.forEach((p, index) => {
        const d = Math.hypot(event.clientX - box.left - box.width * p.x / 100,
          event.clientY - box.top - box.height * p.y / 100);
        if (d < distance) { closest = index; distance = d; }
      });
      return closest;
    }

    layer.addEventListener("pointermove", event => {
      if (pinned !== undefined || event.pointerType === "touch") return;
      const index = nearest(event);
      if (index !== undefined) select(index);
    });
    layer.addEventListener("click", event => {
      const index = event.detail ? nearest(event) : buttons.indexOf(event.target);
      pinned = index >= 0 ? index : undefined;
      select(pinned);
      if (!event.detail && pinned !== undefined) photos.focus();
    });
    viewport.addEventListener("pointerdown", event => {
      if (!pictures.contains(event.target) && !layer.contains(event.target)) {
        pinned = undefined;
        select(undefined);
      }
    });
    viewport.addEventListener("keydown", event => {
      if (active !== undefined && event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
    });

    function setCity(name) {
      pinned = undefined;
      select(undefined);
      linesDirty = true;
      lines.replaceChildren();
      points = window.FIREWORK_VIEWPOINTS[name] || [];
      buttons = points.map((point, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "viewpoint-mark";
        button.style.left = point.x + "%";
        button.style.top = point.y + "%";
        button.setAttribute("aria-label", point.name);
        button.addEventListener("focus", () => select(index));
        return button;
      });
      layer.replaceChildren(lines, ...buttons);
    }

    function show(amount, interactive) {
      layer.hidden = title.hidden = amount <= 0;
      layer.style.opacity = title.style.opacity = amount;
      layer.inert = !interactive;
      if (!interactive) {
        pinned = undefined;
        select(undefined);
      }
    }
    return { setCity, show, drawLines, get photoIds() { return photoIds; } };
  };
})();
