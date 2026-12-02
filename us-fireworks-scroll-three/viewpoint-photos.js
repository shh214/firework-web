(() => {
  "use strict";

  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  const overlap = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
    Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const svgNS = "http://www.w3.org/2000/svg";

  window.createViewpointPhotos = viewport => {
    const layer = viewport.querySelector(".viewpoint-photos");
    const connectors = document.createElementNS(svgNS, "svg");
    const title = viewport.querySelector(".viewpoint-title");
    let current, frame, items = [], pending;

    function scheduleLayout() {
      if (!pending) pending = requestAnimationFrame(layout);
    }

    function layout() {
      pending = undefined;
      if (!items.length) return;
      const { width, height, mapX, mapY, scale } = frame;
      const origin = viewport.getBoundingClientRect();
      const cap = viewport.querySelector(".viewpoint-caption");
      const protectedBoxes = [cap, title, document.getElementById("axis"),
        viewport.querySelector(".boston-river-map-credits"), viewport.querySelector(".viewpoint-mark[data-active]")]
        .filter(Boolean).map(el => {
          const rect = el.getBoundingClientRect();
          return { x: rect.x - origin.x - 5, y: rect.y - origin.y - 4, w: rect.width + 10, h: rect.height + 8 };
        });
      const anchors = items.map(({ node }) => {
        const r = Math.max(2, node.r * scale);
        return { x: mapX + node.x * scale, y: mapY + node.y * scale, r };
      });
      const dots = anchors.map(({ x, y, r }) => ({ x: x-r-2, y: y-r-2, w: 2*r+4, h: 2*r+4 }));
      const size = Math.min(120, width * .23, Math.sqrt(width * height / (items.length * 7)));
      const placed = [];
      items.forEach(({ image, line }, i) => {
        const a = anchors[i];
        const ratio = image.naturalWidth ? image.naturalWidth / image.naturalHeight : 1.5;
        const w = Math.min(size, size * .78 * ratio), h = w / ratio;
        let best, score = Infinity;
        function tryPosition(left, top) {
          const box = { x: clamp(left, 5, width - w - 5), y: clamp(top, 5, height - h - 5), w, h };
          const dx = clamp(a.x, box.x, box.x + w) - a.x, dy = clamp(a.y, box.y, box.y + h) - a.y;
          const distance = Math.hypot(dx, dy);
          let cost = distance + .1 * Math.hypot(a.x-box.x-w/2, a.y-box.y-h/2);
          for (const rect of protectedBoxes) cost += 1000 * overlap(box, rect);
          for (const rect of placed) cost += 100 * overlap(box, rect);
          for (const dot of dots) cost += 20 * overlap(box, dot);
          if (cost < score) { score = cost; best = box; }
        }
        const gap = a.r + 5;
        for (const alignment of [.5, .15, .85]) {
          tryPosition(a.x + gap, a.y - h * alignment);
          tryPosition(a.x - gap - w, a.y - h * alignment);
          tryPosition(a.x - w * alignment, a.y - gap - h);
          tryPosition(a.x - w * alignment, a.y + gap);
        }
        // Search outward only when neighbors or the place label occupy the adjacent positions.
        if (score > gap + size * .15) {
          for (let y = 5; y < height; y += h + 6) {
            for (let x = 5; x < width; x += w + 6) tryPosition(x, y);
          }
        }
        placed.push({ x: best.x-2, y: best.y-2, w: w+4, h: h+4 });
        Object.assign(image.style, { left: best.x+"px", top: best.y+"px", width: w+"px", height: h+"px" });
        const endX = clamp(a.x, best.x, best.x+w), endY = clamp(a.y, best.y, best.y+h);
        const d = Math.hypot(endX-a.x, endY-a.y);
        line.style.display = d > gap + 4 && image.naturalWidth ? "" : "none";
        if (d > gap + 4) {
          line.setAttribute("x1", a.x + (endX-a.x) * (a.r+1) / d);
          line.setAttribute("y1", a.y + (endY-a.y) * (a.r+1) / d);
          line.setAttribute("x2", endX);
          line.setAttribute("y2", endY);
        }
        image.hidden = !image.naturalWidth;
      });
    }

    function clear() {
      if (!current) return;
      current = undefined;
      items = [];
      cancelAnimationFrame(pending);
      pending = undefined;
      layer.replaceChildren();
      connectors.replaceChildren();
    }

    function show(ids, byId, view) {
      if (ids === current && view === frame) return;
      frame = view;
      if (ids !== current) {
        clear();
        current = ids;
        for (const id of ids) {
          const node = byId.get(id);
          if (!node) continue;
          const image = new Image();
          const line = document.createElementNS(svgNS, "line");
          image.alt = "Fireworks photographed at this viewpoint";
          image.hidden = true;
          image.addEventListener("load", scheduleLayout, { once: true });
          image.src = "assets/original-photos/" + id + ".jpg";
          connectors.append(line);
          items.push({ node, image, line });
        }
        if (items.length) layer.append(connectors, ...items.map(item => item.image));
      }
      if (items.length) scheduleLayout();
    }
    return { show, clear };
  };
})();
