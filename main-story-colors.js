(() => {
  "use strict";

  const families = [
    ["deep_red", "Red"],
    ["brilliant_orange", "Orange"],
    ["yellow", "Yellow"],
    ["bright_green", "Green"],
    ["blue", "Blue"],
    ["lavender", "Lavender"],
    ["silvery_white", "White/gray"],
  ];

  window.createMainStoryColorLayout = (axis, circles, circlesByCity, measurements) => {
    const rowByFamily = new Map(families.map(([family], row) => [family, row]));
    rowByFamily.set("monochrome", rowByFamily.get("silvery_white"));
    const columns = new Map((measurements?.families ?? []).map((family, column) => [family, column]));
    const pulls = circles.map(({ id, family }) => {
      const pixels = measurements?.byId[id];
      if (!pixels) return 0;
      const row = rowByFamily.get(family);
      const before = pixels[columns.get(families[row - 1]?.[0])] ?? 0;
      const after = pixels[columns.get(families[row + 1]?.[0])] ?? 0;
      const localTotal = pixels[columns.get(family)] + before + after;
      return localTotal > 0 ? (after - before) / localTotal : 0;
    });
    const bandsByCity = circlesByCity.map(indices => {
      const bands = families.map(() => []);
      for (const index of indices) bands[rowByFamily.get(circles[index].family)].push(index);
      for (const members of bands) members.sort((a, b) => circles[a].y - circles[b].y || a - b);
      return bands;
    });
    const largestRadius = Math.max(...circles.map(({ radius }) => radius));
    axis.setAttribute("aria-label", "Fireworks by dominant color, from red to white and grayscale. Nearby color proportions shift each photograph toward adjacent colors.");

    function axisElement(tag, attrs) {
      const element = document.createElementNS(axis.namespaceURI, tag);
      for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
      axis.append(element);
      return element;
    }

    function axisGutter(meter, { fontSize, labelOffset, tickLength }) {
      const { fontFamily, fontWeight } = getComputedStyle(axis);
      meter.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
      const textWidth = Math.max(...families.map(([, label]) => meter.measureText(label).width));
      return Math.max(6, tickLength) + Math.max(labelOffset, tickLength + 3) + textWidth + 4;
    }

    function fit(frame, { height, axisHeight, field, axisMetrics }) {
      const { fontSize, tickLength, labelOffset, strokeWidth } = axisMetrics;
      const availableHeight = Math.max(1, height - axisHeight);
      const inset = availableHeight * .05;
      const plotTop = axisHeight + inset;
      const plotHeight = availableHeight - 2 * inset;
      const pitch = plotHeight * .86 / families.length;
      const yFor = row => plotTop + plotHeight * .07 + (row + .5) * pitch;
      const padding = Math.min(plotHeight / 4, largestRadius * field.scale + 6);
      const top = plotTop + padding;
      const bottom = plotTop + plotHeight - padding;
      const axisX = field.right + Math.max(6, tickLength);

      axis.replaceChildren();
      axis.style.fontSize = fontSize + "px";
      axisElement("line", { class: "axis-domain", x1: axisX, x2: axisX, y1: yFor(0),
        y2: yFor(families.length - 1), "stroke-width": strokeWidth });
      families.forEach(([, label], row) => {
        const y = yFor(row);
        axisElement("line", { class: "axis-tick", x1: axisX, x2: axisX + tickLength,
          y1: y, y2: y, "stroke-width": strokeWidth });
        axisElement("text", { x: axisX + Math.max(labelOffset, tickLength + 3), y,
          "dominant-baseline": "central" }).textContent = label;
      });

      circlesByCity.forEach((indices, city) => {
        const center = field.margin + (city + .5) * field.columnWidth;
        const extent = Math.max(1, ...indices.map(index => Math.abs(frame[index * 6] - center)));
        const radius = Math.max(0, ...indices.map(index => frame[index * 6 + 2] / 2));
        const spread = Math.min(1, Math.max(0, field.columnWidth / 2 - radius - 2) / extent);
        const bands = bandsByCity[city];
        bands.forEach((members, row) => {
          if (!members.length) return;
          const y = yFor(row);
          // Retain a loose cloud around each measured position so adjacent colors mingle.
          const reach = neighbor => pitch * (.56 + .17 * Math.sqrt(members.length / (members.length + neighbor)));
          const upperSpread = reach(bands[row - 1]?.length ?? 0);
          const lowerSpread = reach(bands[row + 1]?.length ?? 0);
          members.forEach((index, rank) => {
            const k = index * 6;
            const anchor = y + pulls[index] * pitch;
            const offset = 2 * (rank + .5) / members.length - 1;
            const taper = .62 + .38 * Math.abs(offset);
            const above = Math.min(anchor - top, upperSpread);
            const below = Math.min(bottom - anchor, lowerSpread);
            frame[k] = center + (frame[k] - center) * spread;
            frame[k + 1] = anchor + offset * taper * (offset < 0 ? above : below);
          });
        });
      });
    }

    return { fit, axisGutter };
  };
})();
