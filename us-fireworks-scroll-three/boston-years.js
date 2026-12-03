(() => {
  "use strict";

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  // Place names come from the photographers' descriptions in photo-details.js.
  // Boston's 2020 event: https://www.bso.org/2020-2021-annual-report/a-tanglewood-fourth-of-july
  const notes = {
    Boston: { 2020: "The Boston Pops canceled its traditional Fourth of July celebration on the Esplanade during the pandemic." },
    Seattle: { 2013: "One photographer looked across Union Bay toward Gas Works Park." },
    "San Diego": { 2014: "Four Flickr accounts identified the show as San Diego’s Big Bay Boom in their photo descriptions." },
    "San Francisco": { 2009: "A photographer described ten of these images as views from San Francisco’s waterfront ballpark." },
  };

  function yearNote(city, group, isPeak) {
    const note = notes[city]?.[group.year];
    if (note || group.points.length < 10) return note || "";
    const accounts = new Map();
    for (const { id } of group.points) {
      const photo = window.FIREWORK_PHOTO_DETAILS?.byId[id];
      const account = photo?.source?.match(/flickr\.com\/photos\/([^/]+)/)?.[1];
      if (!account || !photo.author) return "";
      const entry = accounts.get(account) ?? { account, author: photo.author, count: 0 };
      entry.count++;
      accounts.set(account, entry);
    }
    const total = group.points.length;
    const top = [...accounts.values()].sort((a, b) => b.count - a.count)[0];
    if (top.count >= total * 2 / 3) {
      const author = document.createElement("a");
      author.href = `https://www.flickr.com/people/${top.account}/`;
      author.textContent = top.author;
      author.target = "_blank";
      author.rel = "noopener noreferrer";
      const sentence = document.createDocumentFragment();
      if (top.count === total) sentence.append(`All ${total} photographs come from `, author, ".");
      else sentence.append(author, ` contributed ${top.count} of these photographs.`);
      return sentence;
    }
    if (isPeak) return `Photographs from ${accounts.size} Flickr accounts make up this year’s collection.`;
    return "";
  }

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
      const button = document.createElement("button");
      button.type = "button";
      button.className = "city-year-button";
      button.dataset.year = year;
      button.textContent = year;
      label.append(button);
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
      return { year, label, button, points };
    });

    const targets = new Map();

    const summary = labels.parentElement.querySelector(".city-year-summary");
    let selected;

    function select(year, city) {
      const group = groups[year - years[0]];
      if (selected === group) return false;
      selected?.button.removeAttribute("data-highlighted");
      selected = group;
      group?.button.setAttribute("data-highlighted", "");
      labels.toggleAttribute("data-selected", Boolean(group));
      const count = group?.points.length;
      summary.firstElementChild.textContent = !group ? "" : count === 0 ? "No photographs in the collection for this year."
        : `${count} ${count === 1 ? "photograph" : "photographs"}`;
      summary.lastElementChild.replaceChildren(group ? yearNote(city, group, count === maxGroupSize) : "");
      return true;
    }

    function resize(width, height, axisHeight) {
      const inset = width * .05;
      const contentWidth = width - 2 * inset;
      const maxColumns = Math.max(1, Math.floor(contentWidth / 47));
      const rows = Math.max(1, Math.ceil(groups.length / maxColumns));
      const columns = Math.max(1, Math.ceil(groups.length / rows));
      const pitch = contentWidth / columns;
      const chartTop = axisHeight + (height - axisHeight) * (rows === 1 ? .14 : .045);
      const captionSpace = parseFloat(getComputedStyle(labels).getPropertyValue("--scene-caption-space")) || 0;
      const summaryGap = 16;
      const summaryHeight = width < 600 ? 72 : 50;
      const chartBottom = Math.min(height * (rows === 1 ? .76 : .94), height - captionSpace - summaryHeight - summaryGap);
      summary.style.setProperty("--summary-gap", summaryGap + "px");
      summary.style.top = (chartBottom + summaryGap) + "px";
      const rowHeight = (chartBottom - chartTop) / rows;
      const plotHeight = Math.max(1, rowHeight - 24);
      const dotRadii = new Map(records.map(([id]) => [id, getFireworkDot(id)[2]]));
      const largestRadius = Math.max(1, ...dotRadii.values());
      const sizeScale = Math.min(1.35, pitch * .16 / largestRadius, plotHeight * .13 / largestRadius);

      labels.style.setProperty("--year-cell-width", pitch + "px");
      labels.style.setProperty("--year-cell-height", rowHeight + "px");
      groups.forEach(({ label, points }, index) => {
        const rowTop = chartTop + Math.floor(index / columns) * rowHeight;
        const column = index % columns;
        const centerX = inset + (column + .5) * pitch;
        const centerY = rowTop + plotHeight * .56;
        label.style.left = centerX + "px";
        label.style.top = rowTop + "px";
        for (const { id, x, y } of points) {
          const radius = dotRadii.get(id) * sizeScale;
          targets.set(id, [centerX + x * pitch * .34, centerY + y * plotHeight * .35, radius]);
        }
      });
    }

    function showLabels(opacity, interactive) {
      labels.inert = !interactive;
      labels.hidden = opacity === 0;
      labels.style.opacity = opacity;
    }

    function position(id) {
      return targets.get(id);
    }

    return { resize, showLabels, position, select, get selectedYear() { return selected?.year; } };
  };
})();
