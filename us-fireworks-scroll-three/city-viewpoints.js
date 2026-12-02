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
    let points = [], buttons = [], active, currentPhoto, photoIds = new Set();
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
      if (!point) {
        lines.replaceChildren();
        redraw();
      }
    }

    function dismiss() {
      if (active === undefined) return;
      buttons[active].focus({ preventScroll: true });
      select(undefined);
    }

    function drawLines(byId) {
      if (!linesDirty) return;
      linesDirty = false;
      const fragment = document.createDocumentFragment();
      const point = points[active];
      if (!point) return;
      // Keep dense sets readable while including the photograph being browsed.
      const ids = point.photos.filter(id => id !== currentPhoto).slice(0, 3);
      ids.push(currentPhoto);
      for (const id of ids) {
        const node = byId.get(id);
        if (!node) continue;
        const line = document.createElementNS(svgNS, "line");
        line.setAttribute("x1", point.x * mapWidth / 100);
        line.setAttribute("y1", point.y * mapHeight / 100);
        line.setAttribute("x2", node.x);
        line.setAttribute("y2", node.y);
        fragment.append(line);
      }
      lines.replaceChildren(fragment);
    }

    function nearest(event) {
      const box = layer.getBoundingClientRect();
      const hitRadius = event.pointerType === "touch" ? 20 : 12;
      let closest, distance = Infinity;
      points.forEach((p, index) => {
        const d = Math.hypot(event.clientX - box.left - box.width * p.x / 100,
          event.clientY - box.top - box.height * p.y / 100);
        const radius = index === active ? Math.max(hitRadius, 16) : hitRadius;
        if (d < radius && d < distance) { closest = index; distance = d; }
      });
      return closest;
    }

    viewport.addEventListener("pointermove", event => {
      if (layer.inert || pictures.contains(event.target)) return;
      select(layer.contains(event.target) ? nearest(event) : undefined);
    });
    viewport.addEventListener("pointerleave", () => select(undefined));
    layer.addEventListener("click", event => {
      const index = event.detail ? nearest(event) : buttons.indexOf(event.target);
      select(index >= 0 ? index : undefined);
      if (!event.detail && active !== undefined) photos.focus();
    });
    viewport.addEventListener("focusout", event => {
      if (!layer.contains(event.relatedTarget) && !pictures.contains(event.relatedTarget)) select(undefined);
    });
    viewport.addEventListener("keydown", event => {
      if (active !== undefined && event.key === "Escape") {
        event.preventDefault();
        dismiss();
      }
    });

    function setCity(name) {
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
      if (!interactive) select(undefined);
    }
    return { setCity, show, drawLines, get photoIds() { return photoIds; } };
  };
})();
