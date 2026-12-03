(() => {
  "use strict";

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  window.createFireworkYearLayout = (labels, records, getFireworkDot) => {
    const byYear = new Map();
    for (const [id] of records) {
      const year = window.FIREWORK_PHOTO_CAPTIONS?.[id]?.[1];
      if (!Number.isInteger(year)) continue;
      if (!byYear.has(year)) byYear.set(year, []);
      byYear.get(year).push(id);
    }

    const years = [...byYear.keys()].sort((a, b) => a - b);
    const yearCount = years.length ? years.at(-1) - years[0] + 1 : 0;
    const maxGroupSize = Math.max(1, ...Array.from(byYear.values(), ids => ids.length));
    const groups = Array.from({ length: yearCount }, (_, column) => {
      const year = years[0] + column;
      const ids = byYear.get(year) ?? [];
      const label = document.createElement("li");
      label.textContent = year;
      label.setAttribute("aria-label", `${year}, ${ids.length} ${ids.length === 1 ? "photograph" : "photographs"}`);
      labels.append(label);

      // A fixed seed keeps each burst's shape stable during reverse scrolling and resizing.
      let seed = year;
      function random() {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 2 ** 32;
      }
      const phase = random() * 2 * Math.PI;
      const density = .54 + .46 * Math.sqrt(ids.length / maxGroupSize);
      const points = ids.map((id, rank) => {
        const angle = phase + rank * goldenAngle + (random() - .5) * .60;
        const spread = ids.length === 1 ? 0 : Math.sqrt(random() * (.22 + .78 * random()));
        const contour = .89 + .11 * Math.sin(3 * angle + phase);
        return {
          id,
          x: Math.cos(angle) * spread * contour * density,
          y: Math.sin(angle) * spread * contour * density,
        };
      });
      return { label, points };
    });

    const targets = new Map();

    function resize(width, height, axisHeight) {
      const inset = width * .05;
      const contentWidth = width - 2 * inset;
      const maxColumns = Math.max(1, Math.floor(contentWidth / 47));
      const rows = Math.max(1, Math.ceil(groups.length / maxColumns));
      const columns = Math.max(1, Math.ceil(groups.length / rows));
      const pitch = contentWidth / columns;
      const chartTop = axisHeight + (height - axisHeight) * (rows === 1 ? .14 : .045);
      const captionSpace = parseFloat(getComputedStyle(labels).getPropertyValue("--scene-caption-space")) || 0;
      const chartBottom = Math.min(height * (rows === 1 ? .76 : .94), height - captionSpace - 8);
      const rowHeight = (chartBottom - chartTop) / rows;
      const plotHeight = Math.max(1, rowHeight - 24);
      const dotRadii = new Map(records.map(([id]) => [id, getFireworkDot(id)[2]]));
      const largestRadius = Math.max(1, ...dotRadii.values());
      const sizeScale = Math.min(1.35, pitch * .16 / largestRadius, plotHeight * .13 / largestRadius);

      groups.forEach(({ label, points }, index) => {
        const rowTop = chartTop + Math.floor(index / columns) * rowHeight;
        const column = index % columns;
        const centerX = inset + (column + .5) * pitch;
        const centerY = rowTop + plotHeight * .56;
        label.style.left = centerX + "px";
        label.style.top = (rowTop + plotHeight + 5) + "px";
        for (const { id, x, y } of points) {
          const radius = dotRadii.get(id) * sizeScale;
          targets.set(id, [centerX + x * pitch * .34, centerY + y * plotHeight * .35, radius]);
        }
      });
    }

    function showLabels(opacity) {
      labels.hidden = opacity === 0;
      labels.style.opacity = opacity;
    }

    function position(id) {
      return targets.get(id);
    }

    return { resize, showLabels, position };
  };
})();
