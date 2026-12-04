(() => {
  "use strict";

  const mapWidth = 1486;
  const mapHeight = 858;
  const sceneDurations = [1100, 1500, 850, 2100, 520, 1100];
  const localCirclesScene = 2;
  const circleHoldMs = 350;
  const overviewScene = 4;
  const viewpointScene = overviewScene + 1;
  const viewpointBaseOpacity = .13;
  const finaleScene = sceneDurations.length;
  const radiusScale = 1.4;
  const { createArea, reachTargets, place, keepByDensity } = window.FireworkWaterCircles;
  const fallDuration = .82;
  const localEnds = [
    { x: 400, y: 550, dx: 1, dy: .31, length: 172 },
    { x: 1115, y: 121, dx: -.5, dy: 1, length: 171 },
  ];
  const clamp = value => Math.min(1, Math.max(0, value));
  const mix = (from, to, amount) => from + (to - from) * amount;
  const smooth = value => value * value * (3 - 2 * value);
  const phase = (progress, start, end) => smooth(clamp((progress - start) / (end - start)));

  function showInRiver(id, x, y) {
    // Measure each end along the local direction of the river.
    const density = Math.min(...localEnds.map(end => phase((x - end.x) * end.dx + (y - end.y) * end.dy, 0, end.length)));
    return keepByDensity(id, density);
  }

  const rings = window.BOSTON_WATER;
  const overview = window.BOSTON_RIVER_OVERVIEW;
  const overviewFit = mapWidth / overview.frame.width;
  // Bounds of the two end caps in the main ring's SVG coordinates.
  const eastCapStart = 127;
  const eastCapEnd = 143;
  const westCap = rings[0].length - 1;

  const water = createArea(rings, i => i === westCap || (i >= eastCapStart && i < eastCapEnd), 24);
  const overviewWater = createArea(overview.rings);

  function sampleWater(count, area, wide) {
    const { eastBank, northBank, southBank, distanceToBank } = area;
    // Use staggered rows to cover narrow bends as well as the main basin.
    function grid(spacing) {
      const points = [];
      let row = 0;
      for (let y = wide ? northBank : 8; y < southBank; y += spacing * Math.sqrt(3) / 2) {
        let column = 0;
        for (let x = 8 + (row % 2) * spacing / 2; x < eastBank; x += spacing) {
          const phase = row * 2.399 + column++ * 4.147;
          const px = x + Math.sin(phase) * spacing * .24;
          const py = y + Math.cos(phase * 1.17) * spacing * .24;
          const clearance = distanceToBank(px, py);
          if (clearance >= (wide ? 1 : 4)) points.push({ x: px, y: py, clearance });
        }
        row++;
      }
      return points;
    }
    if (wide) {
      const candidates = grid(3.5);
      return { targets: reachTargets(candidates, count), candidates };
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

  function layoutRiver(records, palette, area = water) {
    const wide = area === overviewWater;
    const byHorizontalPosition = (a, b) => a.x - b.x || a.y - b.y;
    const sources = records.map(([id, , x, y, radius, family], drawOrder) => (
      { id, x, y, radius, family, drawOrder }
    )).sort(byHorizontalPosition);
    const { targets, candidates } = sampleWater(sources.length, area, wide);
    if (wide) {
      sources.sort((a, b) => a.radius - b.radius);
      targets.sort((a, b) => a.reachClearance - b.reachClearance || a.clearance - b.clearance);
    } else {
      targets.sort(byHorizontalPosition);
    }
    const scale = radiusScale * (wide ? overview.nearScale[0] * overviewFit : 1);
    const nodes = place(sources, targets, candidates, scale, wide ? .45 : 1);
    if (!nodes) throw new Error("No river target can fit a Boston circle.");
    for (const node of nodes) {
      node.color = palette[node.source.family];
      node.visible = wide || showInRiver(node.source.id, node.x, node.y);
    }
    return nodes.sort((a, b) => a.source.drawOrder - b.source.drawOrder);
  }

  const bostonProfile = {
    localSrc: "assets/boston-charles-river-black-white.svg?v=boston-river-fit",
    overviewSrc: "assets/boston-overview.svg?v=boston-river-fit",
    localAlt: "The Charles River between Boston and Cambridge.",
    overviewAlt: "The Charles River through Cambridge and Boston toward Boston Harbor.",
    localFrame: [0, 0, mapWidth, mapHeight], overviewFrame: overview.frame,
    nearOrigin: overview.nearOrigin, nearScale: overview.nearScale,
    localMask: water.mask, overviewMask: overviewWater.mask,
    localLayout: layoutRiver,
    overviewLayout: (records, palette) => layoutRiver(records, palette, overviewWater),
  };

  window.createCityWaterStory = (section, palette, getFireworkDot, opacity, reducedMotion, requestDraw, readingTime,
    { names, getCity, selectCity }) => {
    const viewport = section.querySelector(".boston-river-viewport");
    const labels = viewport.querySelector(".boston-year-labels");
    const yearSummary = document.getElementById("city-year-summary");
    const mapFrame = viewport.querySelector(".boston-river-map");
    const mapDetails = mapFrame.querySelector(".boston-river-map-details");
    const credits = viewport.querySelector(".boston-river-map-credits");
    const mapCamera = mapDetails.querySelector(".boston-river-map-camera");
    const localMap = mapCamera.querySelector(".boston-river-map-local");
    const localImage = localMap.querySelector("img");
    const overviewMap = mapCamera.querySelector(".boston-river-overview");
    const canvas = viewport.querySelector(".boston-river-circles");
    const photo = window.createCityPhotoPreview(viewport, "boston-river-photo");
    const context = canvas.getContext("2d");
    const riverOpacity = opacity * .77;
    let city, profile, records, localRecords, years;
    let nodes, wideLayout, view, pointer, hoveredId, focusedYear;
    const viewpoints = window.createCityViewpoints(viewport, mapWidth, mapHeight, () => {
        if (view && position === viewpointScene) renderCircles();
      });
    let finaleLayouts;
    const overviewLayouts = new Map();
    const profileFor = city => city.profile ?? bostonProfile;
    const finale = window.createCityFinale(viewport.querySelector(".city-finale"),
      names, selectCity, mapWidth, mapHeight, redrawFinale);

    function overviewLayoutFor(city) {
      if (!overviewLayouts.has(city.name)) {
        const { overviewLayout, overviewMask } = profileFor(city);
        const points = overviewLayout(city.localRecords, palette);
        overviewLayouts.set(city.name, {
          points, mask: overviewMask, byId: new Map(points.map(node => [node.source.id, node])),
        });
      }
      return overviewLayouts.get(city.name);
    }

    function prepareLocal() {
      if (nodes) return;
      nodes = profile.localLayout(localRecords, palette);
      const ordered = [...nodes].sort((a, b) => a.y + .16 * a.x - b.y - .16 * b.x);
      ordered.forEach((node, i) => { node.arrival = mix(fallDuration, 1, i / Math.max(1, nodes.length - 1)); });
    }

    function configureMaps() {
      const [nearX, nearY] = profile.nearOrigin;
      const [nearScaleX, nearScaleY] = profile.nearScale;
      const [left, top, width, height] = profile.localFrame;
      Object.assign(localImage.style, {
        left: `${-100 * left / width}%`, top: `${-100 * top / height}%`,
        width: `${100 * mapWidth / width}%`, height: `${100 * mapHeight / height}%`,
      });
      Object.assign(overviewMap.style, {
        left: `${-100 * nearX / nearScaleX / mapWidth}%`, top: `${-100 * nearY / nearScaleY / mapHeight}%`,
        width: `${100 / nearScaleX}%`, height: `${100 / nearScaleY}%`,
      });
      if (localImage.getAttribute("src") !== profile.localSrc) localImage.src = profile.localSrc;
      if (overviewMap.getAttribute("src") !== profile.overviewSrc) overviewMap.src = profile.overviewSrc;
      localImage.alt = profile.localAlt;
      overviewMap.alt = profile.overviewAlt;
      mapFrame.toggleAttribute("data-dim-map", profile === bostonProfile);
    }

    function prepareRiver() {
      if (section.hidden) return;
      prepareLocal();
      if (!wideLayout) {
        if (window.requestIdleCallback) window.requestIdleCallback(prepareOverview);
        else setTimeout(prepareOverview, 0);
      }
    }

    function prepareOverview() {
      if (section.hidden || wideLayout) return;
      wideLayout = overviewLayoutFor(city);
    }
    let position = 0, destination = 0, animation, readyAt = 0;
    let circleProgress = 0, mapProgress = 0, mapRevealTimer;
    let lastPosition, lastWidth, lastHeight, lastRatio, lastReduced, lastAxisHeight;

    const getFinaleProgress = () => smooth(clamp(position - viewpointScene));
    function ready(direction, continuingReturn) {
      if (direction < 0) return !continuingReturn || !animation;
      if (destination === finaleScene) return false;
      const nextMap = destination === localCirclesScene ? localImage : destination === 3 ? overviewMap : null;
      return !animation && performance.now() >= readyAt
        && (!nextMap || nextMap.complete && nextMap.naturalWidth > 0);
    }

    function cancelMapReveal() {
      clearTimeout(mapRevealTimer);
      mapRevealTimer = undefined;
    }

    function revealLocalMap() {
      if (mapRevealTimer === undefined) return;
      const remaining = readyAt - performance.now();
      clearTimeout(mapRevealTimer);
      if (remaining > 0) mapRevealTimer = setTimeout(revealLocalMap, Math.ceil(remaining));
      else advance(1);
    }
    localImage.addEventListener("load", revealLocalMap);

    function advance(direction) {
      if (!ready(direction)) return;
      const returnToYears = direction < 0 && destination === localCirclesScene + 1;
      const next = returnToYears ? localCirclesScene - 1 : Math.max(0, Math.min(finaleScene, destination + direction));
      if (next === destination) return;
      cancelMapReveal();
      if (next === finaleScene) {
        finale.setMaps(index => profileFor(getCity(index)));
        finaleLayouts ??= names.map((_, index) => overviewLayoutFor(getCity(index)));
      }
      animation = {
        from: position, circlesFrom: circleProgress, mapFrom: mapProgress,
        start: performance.now(), duration: sceneDurations[Math.min(destination, next)],
      };
      destination = next;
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

    function setVisible(visible, selected, openViewpoints = false) {
      cancelMapReveal();
      section.hidden = !visible;
      lastPosition = undefined;
      animation = null;
      position = destination = readyAt = 0;
      circleProgress = mapProgress = openViewpoints && visible ? 1 : 0;
      years?.select(undefined);
      pointer = view = hoveredId = focusedYear = undefined;
      photo.hide();
      finale.show(0, false);
      viewpoints.show(0, false);
      if (!visible) return;
      if (openViewpoints) position = destination = viewpointScene;
      viewpoints.setCity(selected.name);
      city = selected;
      profile = profileFor(city);
      ({ records, localRecords } = city);
      nodes = wideLayout = undefined;
      labels.replaceChildren();
      labels.hidden = true;
      labels.setAttribute("aria-label", selected.name + " fireworks photographs by capture year");
      years = window.createFireworkYearLayout(labels, localRecords, getFireworkDot);
      configureMaps();
      if (window.requestIdleCallback) window.requestIdleCallback(prepareRiver);
      else setTimeout(prepareRiver, 0);
    }

    function draw(axisHeight) {
      if (section.hidden) return;
      const height = viewport.clientHeight;
      const width = viewport.clientWidth;
      if (!height || !width) return;
      if (animation) {
        const now = performance.now();
        const t = reducedMotion.matches ? 1 : clamp((now - animation.start) / animation.duration);
        position = mix(animation.from, destination, t);
        // On the direct return, move the circles and fade the basemap on the same frames.
        circleProgress = mix(animation.circlesFrom, clamp(destination - 1), t);
        mapProgress = mix(animation.mapFrom, clamp(destination - localCirclesScene), t);
        if (t === 1) {
          readyAt = now + (destination === localCirclesScene ? circleHoldMs : readingTime);
          if (destination === localCirclesScene) {
            mapRevealTimer = setTimeout(revealLocalMap, circleHoldMs);
          }
          animation = null;
        } else requestDraw();
      }
      const yearProgress = clamp(position);
      const time = circleProgress;
      const split = smooth(yearProgress);
      const ratio = Math.min(devicePixelRatio || 1, 2);
      const reduced = reducedMotion.matches;
      if (position === lastPosition && width === lastWidth && height === lastHeight &&
          ratio === lastRatio && reduced === lastReduced && axisHeight === lastAxisHeight) return;
      if (width !== lastWidth || height !== lastHeight || ratio !== lastRatio) resizeCanvas(width, height, ratio);
      // Every visit creates a fresh year layout, even when the viewport is unchanged.
      if (lastPosition === undefined || width !== lastWidth || height !== lastHeight || axisHeight !== lastAxisHeight) {
        years.resize(width, height, axisHeight);
      }
      lastPosition = position;
      lastWidth = width;
      lastHeight = height;
      lastRatio = ratio;
      lastReduced = reduced;
      lastAxisHeight = axisHeight;

      const finaleProgress = getFinaleProgress();
      const viewpointAmount = smooth(clamp(position - overviewScene)) * (1 - finaleProgress);
      viewpoints.show(viewpointAmount, position === viewpointScene && !animation);
      finale.show(finaleProgress, destination === finaleScene && !animation, pointer);
      const mapOpacity = smooth(mapProgress) * (1 - finaleProgress);
      mapDetails.style.opacity = mapOpacity * mix(1, .30, viewpointAmount);
      mapDetails.setAttribute("aria-hidden", String(mapOpacity === 0));
      updateCredits(mapOpacity);
      const overviewProgress = clamp(position - 3);
      const zoom = phase(overviewProgress, 0, .55);
      const spread = phase(overviewProgress, .55, 1);
      const [nearX, nearY] = profile.nearOrigin;
      const [nearScaleX, nearScaleY] = profile.nearScale;
      const fit = mapWidth / profile.overviewFrame.width;
      const camera = {
        x: (nearX - profile.overviewFrame.x) * fit * zoom,
        y: (nearY - profile.overviewFrame.y) * fit * zoom,
        sx: mix(1, nearScaleX * fit, zoom), sy: mix(1, nearScaleY * fit, zoom),
      };
      mapCamera.style.transform = `translate(${100 * camera.x / mapWidth}%, ${100 * camera.y / mapHeight}%) scale(${camera.sx}, ${camera.sy})`;
      const localOpacity = 1 - phase(zoom, .20, .85);
      localMap.style.opacity = localOpacity;
      localMap.setAttribute("aria-hidden", String(localOpacity === 0));
      overviewMap.setAttribute("aria-hidden", String(localOpacity !== 0));

      years.showLabels(phase(yearProgress, .23, 1) * (1 - phase(time, .02, .30)), position === 1 && !animation);
      if (position <= 1) {
        view = { width, height, axisHeight, split };
        updateHover();
        renderYears(width, height, split);
        return;
      }

      prepareLocal();
      const mapBounds = mapFrame.getBoundingClientRect();
      const viewportBounds = viewport.getBoundingClientRect();
      const mapX = mapBounds.left - viewportBounds.left;
      const mapY = mapBounds.top - viewportBounds.top;
      const scale = mapBounds.width / mapWidth;
      if (spread > 0) prepareOverview();
      view = { width, height, axisHeight, mapX, mapY, scale, time, zoom, spread, camera, finaleProgress,
        finaleFrames: finaleProgress > 0 ? finale.frames() : null };
      updateHover();
      renderCircles();
    }

    function renderYears(width, height, split) {
      clearCanvas(width, height);
      for (const [id, , , , , family] of records) {
        const color = palette[family];
        const target = years.position(id);
        if (split === 1) {
          if (!target) continue;
          const selected = years.selectedYear;
          const inYear = selected === window.FIREWORK_PHOTO_CAPTIONS[id]?.[1];
          const alpha = selected === undefined ? opacity : inYear ? 1 : opacity * .25;
          paintDot(id, color, ...target, alpha, 1);
        } else {
          const [x, y, radius] = getFireworkDot(id);
          const [targetX, targetY, targetRadius] = target ?? [x, y, 0];
          paint(color, mix(x, targetX, split), mix(y, targetY, split), mix(radius, targetRadius, split), opacity);
        }
      }
    }

    function renderCircles() {
      const { width, height, mapX, mapY, scale, time } = view;
      clearCanvas(width, height);
      if (view.finaleProgress > 0) {
        renderFinale();
        return;
      }
      if (view.zoom > 0) {
        renderOverview();
        return;
      }
      context.save();
      context.translate(mapX, mapY);
      context.scale(scale, scale);
      if (profile.localMask) context.clip(profile.localMask, "evenodd");
      for (const node of nodes) {
        if (node.visible && time >= node.arrival) paintDot(node.source.id, node.color, node.x, node.y, node.r, riverOpacity, scale);
      }
      context.restore();

      for (const node of nodes) {
        if (time >= node.arrival) continue;
        const targetX = mapX + node.x * scale;
        const targetY = mapY + node.y * scale;
        const [sourceX, sourceY, sourceRadius] = years.position(node.source.id) ?? [targetX, targetY, 0];
        const travel = phase(time, node.arrival - fallDuration, node.arrival);
        // An overview-only dot has no destination on the local map.
        const x = node.overviewOnly ? sourceX : mix(sourceX, targetX, travel);
        const y = node.overviewOnly ? sourceY : mix(sourceY, targetY, travel);
        // Circles trimmed by the local taper shrink during travel and expand in the overview.
        const radius = mix(sourceRadius, node.visible ? node.r * scale : 0, travel);
        if (radius > 0) paint(node.color, x, y, radius, mix(opacity, riverOpacity, travel));
      }
    }

    function paintDot(id, color, x, y, radius, alpha, scale) {
      const highlighted = id === hoveredId;
      paint(color, x, y, radius, highlighted ? 1 : alpha);
      if (highlighted) {
        context.lineWidth = 1.25 / scale;
        context.strokeStyle = "#fff";
        context.stroke();
      }
    }

    function renderOverview() {
      const { mapX, mapY, scale, camera, spread } = view;
      context.save();
      context.translate(mapX, mapY);
      context.scale(scale, scale);
      context.beginPath();
      context.rect(0, 0, mapWidth, mapHeight);
      context.clip();
      if (spread === 0) {
        context.translate(camera.x, camera.y);
        context.scale(camera.sx, camera.sy);
        if (profile.localMask) context.clip(profile.localMask, "evenodd");
        for (const node of nodes) {
          if (node.visible) paint(node.color, node.x, node.y, node.r, riverOpacity);
        }
      } else if (spread === 1) {
        if (profile.overviewMask) context.clip(profile.overviewMask, "evenodd");
        const amount = smooth(clamp(position - overviewScene));
        const selected = viewpoints.photoIds;
        if (position === viewpointScene && !animation) viewpoints.drawLines(wideLayout.byId);
        for (const node of wideLayout.points) {
          if (amount > 0) {
            const alpha = selected.has(node.source.id) ? 1 : viewpointBaseOpacity;
            paint(node.color, node.x, node.y, node.r, mix(riverOpacity, alpha, amount));
          } else paintDot(node.source.id, node.color, node.x, node.y, node.r, riverOpacity, scale);
        }
      } else {
        for (const node of nodes) {
          const target = wideLayout.byId.get(node.source.id);
          const x = mix(camera.x + node.x * camera.sx, target.x, spread);
          const y = mix(camera.y + node.y * camera.sy, target.y, spread);
          const radius = mix(node.visible ? node.r * camera.sx : 0, target.r, spread);
          paint(node.color, x, y, radius, riverOpacity);
        }
      }
      context.restore();
    }

    function renderFinale() {
      const { finaleProgress: travel, finaleFrames, mapX, mapY, scale } = view;
      const current = names.indexOf(city.name);
      const dimmed = opacity * .45;

      function drawCity(index, frame, alpha) {
        const { points, mask } = finaleLayouts[index];
        context.save();
        context.translate(frame.x, frame.y);
        context.scale(frame.scale, frame.scale);
        context.beginPath();
        context.rect(0, 0, mapWidth, mapHeight);
        context.clip();
        if (mask) context.clip(mask, "evenodd");
        for (const node of points) paint(node.color, node.x, node.y, node.r, alpha);
        context.restore();
      }

      finaleFrames.forEach((frame, index) => {
        if (index !== current) drawCity(index, frame, index === finale.highlighted ? opacity : dimmed * travel);
      });
      const target = finaleFrames[current];
      drawCity(current, {
        x: mix(mapX, target.x, travel),
        y: mix(mapY, target.y, travel),
        scale: mix(scale, target.scale, travel),
      }, mix(viewpointBaseOpacity, current === finale.highlighted ? opacity : dimmed, travel));
    }

    function updateCredits(mapOpacity) {
      const creditOpacity = finale.highlighted >= 0 ? 1 : mapOpacity;
      credits.hidden = creditOpacity === 0;
      credits.style.opacity = creditOpacity;
    }

    function redrawFinale() {
      if (!view?.finaleProgress) return;
      updateCredits(1 - view.finaleProgress);
      renderCircles();
    }

    function dotUnderPointer() {
      if (!pointer || !view || position > overviewScene) return;
      const bounds = viewport.getBoundingClientRect();
      const x = pointer.x - bounds.left, y = pointer.y - bounds.top;
      if (position === 1) {
        const record = records.findLast(([id]) => {
          const target = years.position(id);
          return target && Math.hypot(target[0] - x, target[1] - y) <= target[2];
        });
        if (record) return [record[0], ...years.position(record[0])];
      } else if (position > 1) {
        const { mapX, mapY, scale, spread, zoom, time } = view;
        const contains = node => Math.hypot(mapX + node.x * scale - x, mapY + node.y * scale - y) <= node.r * scale;
        const node = spread === 1 ? wideLayout.points.findLast(contains)
          : zoom === 0 ? nodes.findLast(dot => dot.visible && dot.arrival <= time && contains(dot)) : undefined;
        if (node) return [node.source.id, mapX + node.x * scale, mapY + node.y * scale, node.r * scale];
      }
    }

    function updateHover() {
      const hit = dotUnderPointer();
      if (hit && !animation) photo.show(...hit, view.axisHeight);
      else photo.hide();
      const id = hit?.[0];
      let year;
      if (position === 1 && !animation) {
        const target = pointer && document.elementFromPoint(pointer.x, pointer.y);
        const control = target?.closest(".city-year-button");
        if (yearSummary.contains(target ?? null)) year = years.selectedYear;
        else if (id) year = window.FIREWORK_PHOTO_CAPTIONS[id]?.[1];
        else if (control) year = Number(control.dataset.year);
        else if (pointer && yearSummary.querySelector("a") &&
            pointer.y >= labels.lastElementChild.getBoundingClientRect().bottom &&
            pointer.y <= yearSummary.getBoundingClientRect().top) year = years.selectedYear;
        else year = focusedYear;
      } else focusedYear = undefined;
      const yearChanged = years.select(year, city.name);
      if (hoveredId === id) return yearChanged;
      hoveredId = id;
      return true;
    }

    function redrawHover() {
      if (position > overviewScene) {
        if (finale.setPointer(pointer)) redrawFinale();
        return;
      }
      if (!updateHover()) return;
      if (position <= 1) renderYears(view.width, view.height, view.split);
      else renderCircles();
    }

    function selectControl(event) {
      const button = event.target.closest(".city-year-button");
      pointer = undefined;
      focusedYear = button ? Number(button.dataset.year) : undefined;
      redrawHover();
    }

    labels.addEventListener("focusin", selectControl);
    // Put the author next in keyboard order for the currently selected year.
    labels.addEventListener("keydown", event => {
      if (event.key !== "Tab" || event.shiftKey || Number(event.target.dataset.year) !== years.selectedYear) return;
      const author = yearSummary.querySelector("a");
      if (author) {
        event.preventDefault();
        author.focus();
      }
    });
    yearSummary.addEventListener("keydown", event => {
      if (event.key !== "Tab") return;
      const current = labels.querySelector("[data-highlighted]");
      const next = event.shiftKey ? current : current?.parentElement.nextElementSibling?.querySelector("button");
      if (next) {
        event.preventDefault();
        next.focus();
      }
    });
    yearSummary.addEventListener("focusin", () => {
      pointer = undefined;
      focusedYear = years.selectedYear;
    });
    function leaveYearControl(event) {
      if (yearSummary.contains(event.relatedTarget)) return;
      focusedYear = undefined;
      redrawHover();
    }
    labels.addEventListener("focusout", leaveYearControl);
    yearSummary.addEventListener("focusout", leaveYearControl);
    viewport.addEventListener("click", event => {
      if (position !== 1 || animation || yearSummary.contains(event.target)) return;
      if (event.pointerType === "mouse") {
        focusedYear = undefined;
        pointer = { x: event.clientX, y: event.clientY };
        redrawHover();
      } else selectControl(event);
    });
    viewport.addEventListener("pointermove", event => {
      if (event.pointerType === "touch") return;
      focusedYear = undefined;
      pointer = { x: event.clientX, y: event.clientY };
      redrawHover();
    });
    function leaveRiver(event) {
      if (event.pointerType === "touch" || yearSummary.contains(event.relatedTarget)) return;
      pointer = undefined;
      redrawHover();
    }
    yearSummary.addEventListener("pointerleave", leaveRiver);
    viewport.addEventListener("pointerleave", leaveRiver);
    viewport.addEventListener("pointercancel", leaveRiver);

    return {
      draw, setVisible, advance, ready,
      mapWidth, mapHeight,
      endingDots() {
        const bounds = viewport.getBoundingClientRect();
        const dots = [];
        // Use the same layouts, clipping and opacity as the visible finale.
        context.save();
        context.resetTransform();
        finale.frames().forEach((frame, index) => {
          const { points, mask } = finaleLayouts[index];
          for (const node of points) {
            if (node.x < 0 || node.x > mapWidth || node.y < 0 || node.y > mapHeight
                || mask && !context.isPointInPath(mask, node.x, node.y, "evenodd")) continue;
            dots.push({ x: bounds.left + frame.x + node.x * frame.scale,
              y: bounds.top + frame.y + node.y * frame.scale, radius: node.r * frame.scale,
              color: node.color, alpha: opacity * (index === finale.highlighted ? 1 : .45) });
          }
        });
        context.restore();
        return dots;
      },
      get readyForEnding() { return destination === finaleScene && !animation && performance.now() >= readyAt; },
      overviewFor(index) {
        const city = getCity(index);
        return { profile: profileFor(city), ...overviewLayoutFor(city) };
      },
      get atStart() { return destination === 0 && !animation; },
      get targetScene() { return destination; },
      get atFinale() { return destination === finaleScene && !animation; },
      get finaleProgress() { return getFinaleProgress(); },
    };
  };
})();
