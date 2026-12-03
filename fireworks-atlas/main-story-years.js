(() => {
  "use strict";

  window.createMainStoryYearLayout = (axis, circles, circlesByCity, photos, captions) => {
    const years = photos.map(({ id }) => {
      const year = captions?.[id]?.[1];
      return Number.isInteger(year) ? year : null;
    });
    const dated = years.filter(year => year !== null);
    if (!dated.length) return null;

    const earliest = Math.min(...dated);
    const latest = Math.max(...dated);
    const hasUndated = dated.length !== years.length;
    const lastRow = latest - earliest + Number(hasUndated);
    const rowFor = year => year === null ? lastRow : latest - year;
    axis.setAttribute("aria-label", `Photo capture year, ${earliest} to ${latest}, increasing upward${
      hasUndated ? ", with undated photographs below" : ""}`);

    const groupsByCity = circlesByCity.map(indices => {
      const byYear = new Map();
      for (const index of indices) {
        const year = years[index];
        if (!byYear.has(year)) byYear.set(year, []);
        byYear.get(year).push(index);
      }
      return Array.from(byYear, ([year, members]) => ({
        row: rowFor(year),
        members,
        meanY: members.reduce((sum, index) => sum + circles[index].y, 0) / members.length,
      }));
    });
    const largestRadius = Math.max(...circles.map(({ radius }) => radius));

    function axisElement(tag, attrs) {
      const element = document.createElementNS(axis.namespaceURI, tag);
      for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value);
      axis.append(element);
      return element;
    }

    return (positions, { width, height, axisHeight, field, axisMetrics }) => {
      const { fontSize, tickLength, labelOffset, strokeWidth } = axisMetrics;
      const plotHeight = Math.max(1, height - axisHeight);
      const padding = Math.min(plotHeight / 4, Math.max(plotHeight * .04, largestRadius * field.scale + 6));
      const originalTop = axisHeight + (lastRow === 0 ? plotHeight / 2 : padding);
      const originalBottom = Math.max(originalTop, height - padding);
      const inset = (originalBottom - originalTop) * .1;
      const top = originalTop + inset;
      const bottom = originalBottom - inset;
      const pitch = (bottom - top) / Math.max(1, lastRow);
      const yFor = row => top + row * pitch;
      const axisX = Math.min(field.right + Math.max(6, tickLength), width - labelOffset - fontSize * 2.5 - 6);

      axis.replaceChildren();
      axis.style.fontSize = fontSize + "px";
      axisElement("line", { class: "axis-domain", x1: axisX, x2: axisX, y1: top, y2: yFor(lastRow),
        "stroke-width": strokeWidth });
      for (const year of [2026, 2004]) {
        if (year < earliest || year > latest) continue;
        const y = yFor(rowFor(year));
        axisElement("line", { class: "axis-tick", x1: axisX, x2: axisX + tickLength,
          y1: y, y2: y, "stroke-width": strokeWidth });
        axisElement("text", { x: axisX + labelOffset, y, "dominant-baseline": "central" }).textContent = year;
      }

      circlesByCity.forEach((indices, city) => {
        const center = field.margin + (city + .5) * field.columnWidth;
        const extent = Math.max(1, ...indices.map(index => Math.abs(positions[index * 2] - center)));
        const radius = Math.max(0, ...indices.map(index => circles[index].radius)) * field.scale;
        const spread = Math.min(1, Math.max(0, field.columnWidth / 2 - radius - 2) / extent);
        for (const { row, members, meanY } of groupsByCity[city]) {
          const y = yFor(row);
          for (const index of members) {
            const xy = index * 2;
            // Let the clusters approach the neighboring years without crossing their midpoints.
            positions[xy] = center + (positions[xy] - center) * spread;
            positions[xy + 1] = y + Math.tanh((circles[index].y - meanY) / 36) * pitch * .48;
          }
        }
      });
    };
  };
})();
