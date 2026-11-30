(() => {
  "use strict";

  window.createCityFinale = (grid, names, selectCity, mapWidth, mapHeight, redraw) => {
    const viewport = grid.parentElement;
    const order = names.map((_, index) => index);
    const center = Math.floor(order.length / 2);
    const boston = names.indexOf("Boston");
    [order[center], order[boston]] = [order[boston], order[center]];
    const buttons = [];
    let highlighted = -1, pointer, interactive = false, committed = false;

    for (const index of order) {
      const button = document.createElement("button");
      const preview = document.createElement("span");
      const map = document.createElement("span");
      const label = document.createElement("span");
      const image = new Image();
      button.type = "button";
      button.className = "city-finale-city";
      preview.className = "city-finale-preview";
      map.className = "city-finale-map";
      map.setAttribute("aria-hidden", "true");
      image.alt = "";
      image.decoding = "async";
      label.className = "city-finale-name";
      label.textContent = names[index];
      map.append(image);
      preview.append(map, label);
      button.append(preview);
      grid.append(button);
      buttons[index] = { button, map, image };
      button.addEventListener("click", () => {
        if (!interactive) return;
        committed = true;
        if (setInteractive(false)) redraw();
        selectCity(index);
      });
    }

    function syncHighlight(focus = document.activeElement) {
      const hovered = interactive && pointer && document.elementFromPoint(pointer.x, pointer.y)?.closest(".city-finale-city");
      const target = focus?.matches(":focus-visible") && grid.contains(focus) ? focus : hovered;
      const next = interactive ? buttons.findIndex(({ button }) => button === target) : -1;
      if (next === highlighted) return false;
      buttons[highlighted]?.button.removeAttribute("data-highlighted");
      highlighted = next;
      buttons[highlighted]?.button.setAttribute("data-highlighted", "");
      return true;
    }

    function setPointer(point) {
      pointer = point;
      return syncHighlight(point ? null : document.activeElement);
    }

    function setInteractive(enabled) {
      interactive = enabled;
      grid.inert = !interactive;
      return syncHighlight();
    }

    function show(progress, settled, point) {
      pointer = point;
      grid.hidden = progress === 0;
      if (grid.hidden) committed = false;
      setInteractive(settled && !committed);
    }

    grid.addEventListener("focusin", event => {
      if (syncHighlight(event.target)) redraw();
    });
    grid.addEventListener("focusout", event => {
      if (!grid.contains(event.relatedTarget) && syncHighlight(null)) redraw();
    });

    function setMaps(getProfile) {
      for (let index = 0; index < buttons.length; index++) {
        const { image } = buttons[index];
        if (image.hasAttribute("src")) continue;
        const profile = getProfile(index);
        const { x, y, width } = profile.overviewFrame;
        const stretch = mapWidth / width;
        const [scaleX, scaleY] = profile.nearScale;
        image.style.left = -100 * x / width + "%";
        image.style.top = -100 * y * stretch / mapHeight + "%";
        image.style.width = 100 * stretch + "%";
        image.style.height = 100 * stretch * scaleY / scaleX + "%";
        image.style.filter = names[index] === "Boston" ? "brightness(.32)" : "";
        image.src = profile.overviewSrc;
      }
    }

    function frames() {
      const bounds = viewport.getBoundingClientRect();
      return buttons.map(({ map }) => {
        const box = map.getBoundingClientRect();
        return { x: box.left - bounds.left, y: box.top - bounds.top, scale: box.width / mapWidth };
      });
    }

    function focusCity(index) {
      buttons[index].button.focus({ preventScroll: true });
    }

    return { show, setPointer, setMaps, frames, focusCity, get highlighted() { return highlighted; } };
  };
})();
