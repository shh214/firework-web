(() => {
  "use strict";

  const mapWidth = 1486;
  const radiusScale = 1.4;
  const endPadding = 24;
  const circleGap = .35;
  const fallDuration = .82;
  const clamp = value => Math.min(1, Math.max(0, value));
  const mix = (from, to, amount) => from + (to - from) * amount;
  const smooth = value => value * value * (3 - 2 * value);
  const phase = (progress, start, end) => smooth(clamp((progress - start) / (end - start)));
  const rings = window.BOSTON_WATER;
  const [mainRiver, ...islands] = rings;
  // Bounds of the two end caps in the main ring's SVG coordinates.
  const eastCapStart = 127;
  const eastCapEnd = 143;
  const westCap = mainRiver.length - 1;
  const eastBank = Math.max(...mainRiver.map(([x]) => x));
  const southBank = Math.max(...mainRiver.map(([, y]) => y));
  const edges = rings.flatMap((ring, ringIndex) => ring.map(([x, y], i) => {
    const [endX, endY] = ring[(i + 1) % ring.length];
    const dx = endX - x, dy = endY - y;
    const endCap = ringIndex === 0 && (i === westCap || (i >= eastCapStart && i < eastCapEnd));
    return { x, y, dx, dy, lengthSquared: dx * dx + dy * dy, endCap };
  }));

  function distanceToBank(x, y) {
    let inside = false;
    let nearest = Infinity;
    let nearestCap = Infinity;
    for (const edge of edges) {
      const offsetX = x - edge.x, offsetY = y - edge.y;
      if ((edge.y > y) !== (edge.y + edge.dy > y) && offsetX < edge.dx * offsetY / edge.dy) {
        inside = !inside;
      }
      const along = clamp((offsetX * edge.dx + offsetY * edge.dy) / edge.lengthSquared);
      const gapX = offsetX - along * edge.dx, gapY = offsetY - along * edge.dy;
      const squared = gapX * gapX + gapY * gapY;
      nearest = Math.min(nearest, squared);
      if (edge.endCap) nearestCap = Math.min(nearestCap, squared);
    }
    return inside ? Math.min(Math.sqrt(nearest), Math.sqrt(nearestCap) - endPadding) : -Math.sqrt(nearest);
  }

  const path = points => "M" + points.map(point => point.join(",")).join("L");
  const closedPath = ring => path(ring) + "Z";
  const water = new Path2D(rings.map(closedPath).join(" "));
  const shoreline = [
    path(mainRiver.slice(0, eastCapStart + 1)),
    path(mainRiver.slice(eastCapEnd)),
    ...islands.map(closedPath),
  ].join(" ");

  function sampleWater(count) {
    // Use staggered rows to cover narrow bends as well as the main basin.
    function grid(spacing) {
      const points = [];
      let row = 0;
      for (let y = 8; y < southBank; y += spacing * Math.sqrt(3) / 2) {
        let column = 0;
        for (let x = 8 + (row % 2) * spacing / 2; x < eastBank; x += spacing) {
          const phase = row * 2.399 + column++ * 4.147;
          const px = x + Math.sin(phase) * spacing * .24;
          const py = y + Math.cos(phase * 1.17) * spacing * .24;
          const clearance = distanceToBank(px, py);
          if (clearance >= 4) points.push({ x: px, y: py, clearance });
        }
        row++;
      }
      return points;
    }
    let low = 12, high = 24;
    let points = grid(low);
    for (let i = 0; i < 9; i++) {
      const spacing = (low + high) / 2;
      const candidates = grid(spacing);
      if (candidates.length >= count) {
        low = spacing;
        points = candidates;
      } else {
        high = spacing;
      }
    }
    const targets = Array.from({ length: count }, (_, i) => points[Math.floor((i + .5) * points.length / count)]);
    return { targets, candidates: grid(6) };
  }

  function layoutRiver(records, palette) {
    const byHorizontalPosition = (a, b) => a.x - b.x || a.y - b.y;
    const sources = records.map(([id, , x, y, radius, family], drawOrder) => (
      { id, x, y, radius, family, drawOrder }
    )).sort(byHorizontalPosition);
    const { targets, candidates } = sampleWater(sources.length);
    targets.sort(byHorizontalPosition);
    const ranked = sources.map((source, i) => ({ source, i })).sort((a, b) => b.source.radius - a.source.radius);
    const available = candidates.map(target => ({ ...target, neighbors: [] }));
    const nodes = ranked.map(({ source, i }) => {
      const r = source.radius * radiusScale;
      const preferred = targets[i];
      // Give larger circles suitably wide parts of the river first.
      let best = -1;
      let bestScore = Infinity;
      available.forEach((candidate, index) => {
        if (candidate.clearance < r + 1) return;
        if (candidate.neighbors.some(neighbor => neighbor.radius + r + circleGap > neighbor.distance)) return;
        const score = (candidate.x - preferred.x) ** 2 + (candidate.y - preferred.y) ** 2;
        if (score < bestScore) {
          best = index;
          bestScore = score;
        }
      });
      if (best < 0) throw new Error("No river target can fit a Boston circle.");
      const [target] = available.splice(best, 1);
      for (const candidate of available) {
        const distance = Math.hypot(target.x - candidate.x, target.y - candidate.y);
        if (distance < 2 * r + circleGap) candidate.neighbors.push({ radius: r, distance });
      }
      return {
        source, r, color: palette[source.family], x: target.x, y: target.y,
      };
    });
    nodes.sort((a, b) => a.y + .16 * a.x - b.y - .16 * b.x);
    nodes.forEach((node, i) => { node.arrival = mix(fallDuration, 1, i / Math.max(1, nodes.length - 1)); });
    return nodes.sort((a, b) => a.source.drawOrder - b.source.drawOrder);
  }

  window.createBostonRiver = (section, records, bostonPhotos, palette, getFireworkDot, opacity, reducedMotion, requestDraw, readingTime) => {
    const viewport = section.querySelector(".boston-river-viewport");
    const localRecords = records.filter(([id]) => bostonPhotos.has(id));
    const years = window.createBostonYearLayout(viewport.querySelector(".boston-year-labels"), localRecords, getFireworkDot);
    const mapFrame = viewport.querySelector(".boston-river-map");
    const map = mapFrame.querySelector("img");
    const banks = mapFrame.querySelector(".boston-river-banks");
    banks.querySelector("path").setAttribute("d", shoreline);
    const canvas = viewport.querySelector(".boston-river-circles");
    const caption = viewport.querySelector(".boston-river-caption");
    const context = canvas.getContext("2d");
    const riverOpacity = opacity * .77;
    let nodes, view, pointer, hovered;

    function prepareRiver() {
      if (!section.hidden) nodes ??= layoutRiver(localRecords, palette);
    }
    let position = 0, destination = 0, animation, readyAt = 0;
    let lastPosition, lastWidth, lastHeight, lastRatio, lastReduced, lastAxisHeight;

    function ready(direction, continuingReturn) {
      if (direction < 0) return !continuingReturn || !animation;
      return !animation && performance.now() >= readyAt;
    }

    function advance(direction) {
      if (!ready(direction)) return;
      const next = Math.max(0, Math.min(2, destination + direction));
      if (next === destination) return;
      destination = next;
      animation = { from: position, start: performance.now(), duration: Math.max(position, next) === 2 ? 1500 : 1100 };
      requestDraw();
    }

    function resizeCanvas(width, height, ratio) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }

    function paint(color, x, y, radius, alpha) {
      context.globalAlpha = alpha;
      context.fillStyle = color;
      context.beginPath();
      context.arc(x, y, radius, 0, 2 * Math.PI);
      context.fill();
    }

    function clearCanvas(width, height) {
      context.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      context.clearRect(0, 0, width, height);
    }

    function setVisible(visible) {
      section.hidden = !visible;
      lastPosition = undefined;
      animation = null;
      position = destination = readyAt = 0;
      if (visible && !nodes) {
        if (window.requestIdleCallback) window.requestIdleCallback(prepareRiver);
        else setTimeout(prepareRiver, 0);
      }
      if (!visible) {
        pointer = view = hovered = undefined;
      }
    }

    function draw(axisHeight) {
      if (section.hidden) return 1;
      const height = viewport.clientHeight;
      const width = viewport.clientWidth;
      if (!height || !width) return 1;
      if (animation) {
        const now = performance.now();
        const t = reducedMotion.matches ? 1 : clamp((now - animation.start) / animation.duration);
        position = mix(animation.from, destination, t);
        if (t === 1) {
          animation = null;
          readyAt = now + readingTime;
        } else requestDraw();
      }
      const yearProgress = clamp(position);
      const progress = clamp(position - 1);
      const split = smooth(yearProgress);
      const axisOpacity = 1 - .66 * split * (1 - phase(progress, 0, .23));
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const reduced = reducedMotion.matches;
      if (position === lastPosition && width === lastWidth && height === lastHeight &&
          ratio === lastRatio && reduced === lastReduced && axisHeight === lastAxisHeight) return axisOpacity;
      if (width !== lastWidth || height !== lastHeight || ratio !== lastRatio) resizeCanvas(width, height, ratio);
      if (width !== lastWidth || height !== lastHeight || axisHeight !== lastAxisHeight) {
        years.resize(width, height, axisHeight);
      }
      lastPosition = position;
      lastWidth = width;
      lastHeight = height;
      lastRatio = ratio;
      lastReduced = reduced;
      lastAxisHeight = axisHeight;

      const time = clamp(progress / .88);
      map.style.opacity = phase(time, .18, .65) * mix(1, .32, phase(time, .65, 1));
      banks.style.opacity = phase(time, .42, .90);
      const captionOpacity = phase(progress, .75, .94);
      caption.style.opacity = captionOpacity;
      caption.setAttribute("aria-hidden", String(captionOpacity === 0));

      years.showLabels(phase(yearProgress, .23, 1) * (1 - phase(time, .02, .30)));
      if (position <= 1) {
        view = hovered = undefined;
        renderYears(width, height, split, reduced);
        return axisOpacity;
      }

      nodes ??= layoutRiver(localRecords, palette);
      const mapBounds = mapFrame.getBoundingClientRect();
      const viewportBounds = viewport.getBoundingClientRect();
      const mapX = mapBounds.left - viewportBounds.left;
      const mapY = mapBounds.top - viewportBounds.top;
      const scale = mapBounds.width / mapWidth;
      view = { width, height, mapX, mapY, scale, time, reduced };
      updateHover();
      renderCircles();
      return axisOpacity;
    }

    function renderYears(width, height, split, reduced) {
      clearCanvas(width, height);
      for (const [id, , , , , family] of records) {
        const color = palette[family];
        const target = years.position(id);
        if (!target || reduced) {
          if (split < 1) paint(color, ...getFireworkDot(id), opacity * (1 - split));
          if (target && split > 0) paint(color, ...target, opacity * split);
        } else if (split === 1) {
          paint(color, ...target, opacity);
        } else {
          const [x, y, radius] = getFireworkDot(id);
          paint(color, mix(x, target[0], split), mix(y, target[1], split), mix(radius, target[2], split), opacity);
        }
      }
    }

    function renderCircles() {
      const { width, height, mapX, mapY, scale, time, reduced } = view;
      const dissolve = reduced ? phase(time, .15, .85) : 1;
      clearCanvas(width, height);
      context.save();
      context.translate(mapX, mapY);
      context.scale(scale, scale);
      context.clip(water, "evenodd");
      for (const node of nodes) {
        if (reduced ? dissolve === 0 : time < node.arrival) continue;
        paint(node.color, node.x, node.y, node.r, node === hovered ? 1 : riverOpacity * dissolve);
        if (node === hovered) {
          context.lineWidth = 1.25 / scale;
          context.strokeStyle = "#fff";
          context.stroke();
        }
      }
      context.restore();

      for (const node of nodes) {
        if (reduced ? dissolve === 1 : time >= node.arrival) continue;
        const id = node.source.id;
        const yearPosition = years.position(id);
        const [sourceX, sourceY, sourceRadius] = yearPosition ?? getFireworkDot(id);
        const travel = reduced ? 0 : phase(time, node.arrival - fallDuration, node.arrival);
        // A photo without a known year appears only once it starts moving into the river.
        const sourceOpacity = yearPosition ? opacity : opacity * travel;
        const x = mix(sourceX, mapX + node.x * scale, travel);
        const y = mix(sourceY, mapY + node.y * scale, travel);
        const radius = mix(sourceRadius, node.r * scale, travel);
        paint(node.color, x, y, radius,
          reduced ? sourceOpacity * (1 - dissolve) : mix(sourceOpacity, riverOpacity, travel));
      }
    }

    function updateHover() {
      let node;
      if (pointer && view) {
        const bounds = viewport.getBoundingClientRect();
        const x = pointer.x - bounds.left;
        const y = pointer.y - bounds.top;
        const mapX = (x - view.mapX) / view.scale;
        const mapY = (y - view.mapY) / view.scale;
        node = nodes.findLast(node => (view.reduced ? view.time >= .85 : node.arrival <= view.time) &&
          (node.x - mapX) ** 2 + (node.y - mapY) ** 2 <= node.r ** 2);
      }
      if (hovered === node) return false;
      hovered = node;
      return true;
    }

    viewport.addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      pointer = { x: event.clientX, y: event.clientY };
      if (updateHover()) renderCircles();
    });
    function leaveRiver() {
      pointer = undefined;
      if (updateHover()) renderCircles();
    }
    viewport.addEventListener("pointerleave", leaveRiver);
    viewport.addEventListener("pointercancel", leaveRiver);

    return { draw, setVisible, advance, ready, get atStart() { return destination === 0 && !animation; } };
  };
})();
