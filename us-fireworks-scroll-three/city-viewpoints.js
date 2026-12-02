(() => {
  "use strict";

  window.createCityViewpoints = (layer, title, redraw) => {
    const caption = document.createElement("span");
    caption.className = "viewpoint-caption";
    caption.hidden = true;
    let points = [], buttons = [], active, photoIds = new Set();

    function select(index) {
      if (active === index) return;
      buttons[active]?.removeAttribute("data-active");
      active = index;
      const point = points[index];
      photoIds = new Set(point?.photos);
      caption.hidden = !point;
      if (point) {
        buttons[index].setAttribute("data-active", "");
        caption.textContent = point.name;
        caption.style.left = point.x + "%";
        caption.style.top = `clamp(${caption.offsetHeight / 2}px, ${point.y}%, calc(100% - ${caption.offsetHeight / 2}px))`;
        const roomOnRight = layer.clientWidth * (1 - point.x / 100);
        caption.classList.toggle("to-left", caption.offsetWidth + 16 > roomOnRight);
      }
      redraw();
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
      if (event.pointerType !== "touch") select(nearest(event));
    });
    layer.addEventListener("pointerleave", event => {
      if (event.pointerType !== "touch") select(undefined);
    });
    layer.addEventListener("pointerup", event => select(nearest(event)));
    layer.addEventListener("focusout", () => select(undefined));
    layer.closest(".boston-river-viewport").addEventListener("pointerdown", event => {
      if (!layer.contains(event.target)) select(undefined);
    });

    function setCity(name) {
      active = undefined;
      photoIds.clear();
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
      caption.hidden = true;
      layer.replaceChildren(...buttons, caption);
    }

    function show(amount, interactive) {
      layer.hidden = title.hidden = amount <= 0;
      layer.style.opacity = title.style.opacity = amount;
      layer.inert = !interactive;
      if (!interactive) select(undefined);
    }
    return { setCity, show, get photoIds() { return photoIds; } };
  };
})();
