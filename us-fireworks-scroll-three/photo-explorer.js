(() => {
  "use strict";

  window.createPhotoExplorer = function (canvas, photos, photoCities, reducedMotion, requestDraw) {
    const field = document.getElementById("photo-field");
    const captions = window.FIREWORK_PHOTO_CAPTIONS;
    const url = i => "assets/original-photos/" + photos[i].id + ".jpg";
    const nodes = new Map();
    const detail = window.createPhotoDetail(reducedMotion, () => {
      swallowWheelUntil = performance.now() + 220;
    });
    const stage = canvas.parentElement;
    const camera = { x: .5, y: .5, logZoom: 0, detail: 0 };
    let width, height, contentTop = 0, layout, selected = -1, returning = false;
    let grid, columnPitch, rowPitch;
    let pan, swallowWheelUntil = 0;
    let panX = 0, panY = 0, draggedButton = false;

    function tween(properties, seconds, onComplete) {
      // Fold dragging into the next flight's starting position.
      camera.x += panX;
      camera.y += panY;
      panX = panY = 0;
      gsap.to(camera, { ...properties, duration: reducedMotion.matches ? 0 : seconds,
        ease: "power2.inOut", overwrite: true, onUpdate: requestDraw, onComplete });
    }

    function destination(i) {
      const k = i * 6;
      const side = Math.min(190, width * .31, (height - contentTop) * .29);
      const zoom = grid ? (side + 14) / columnPitch : side / Math.max(layout[k+2], layout[k+3]);
      return { x: layout[k] / width, y: layout[k+1] / height,
        logZoom: Math.log(Math.max(1.2, zoom)), detail: 1 };
    }

    function reset() {
      gsap.killTweensOf(camera);
      Object.assign(camera, { x: .5, y: .5, logZoom: 0, detail: 0 });
      selected = -1;
      panX = panY = 0;
      returning = false;
      pan = null;
      detail.close();
      field.hidden = true;
      field.replaceChildren();
      nodes.clear();
      canvas.classList.remove("exploring");
      requestDraw();
    }

    function zoomOut() {
      if (selected < 0 || returning) return;
      pan = null;
      returning = true;
      tween({ x: .5, y: .5, logZoom: 0, detail: 0 }, .78, reset);
    }

    function select(index) {
      if (!layout || selected >= 0) return;
      selected = index;
      returning = false;
      pan = null;
      field.inert = true;
      field.hidden = false;
      canvas.classList.add("exploring");
      tween(destination(index), .85);
      requestDraw();
    }
    stage.addEventListener("wheel", e => {
      if (e.ctrlKey || e.metaKey || (!e.deltaY && !e.deltaX)) return;
      const now = performance.now();
      if (selected < 0 && now >= swallowWheelUntil) return;
      e.preventDefault();
      e.stopPropagation();
      // Keep the rest of a trackpad gesture at the level it just returned to.
      if (now < swallowWheelUntil) {
        swallowWheelUntil = now + 220;
        return;
      }
      if (returning || selected < 0 || e.deltaY > 0) {
        swallowWheelUntil = now + 220;
        zoomOut();
      }
    }, { passive: false });
    window.addEventListener("keydown", e => {
      if (detail.visible || selected < 0) return;
      if (e.key === "Escape") zoomOut();
      if (e.key === "Enter" && e.target === canvas && !returning && camera.detail === 1) {
        openDetail(selected);
      }
    });
    for (const type of ["touchstart", "touchmove"]) {
      stage.addEventListener(type, e => { if (selected >= 0) e.stopPropagation(); }, { passive: true });
    }
    stage.addEventListener("pointerdown", e => {
      if (selected < 0 || returning || e.button !== 0 || !e.isPrimary) return;
      if (e.target !== canvas && !field.contains(e.target)) return;
      const button = e.target.closest("#photo-field button");
      draggedButton = false;
      pan = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false, button };
      (button || canvas).setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", e => {
      if (!pan || pan.id !== e.pointerId) return;
      if (!pan.moved && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) < 5) return;
      pan.moved = true;
      const zoom = Math.exp(camera.logZoom);
      panX -= (e.clientX - pan.x) / (width * zoom);
      panY -= (e.clientY - pan.y) / (height * zoom);
      pan.x = e.clientX;
      pan.y = e.clientY;
      requestDraw();
    });
    for (const type of ["lostpointercapture", "pointercancel", "pointerup"]) {
      stage.addEventListener(type, e => {
        if (pan?.id !== e.pointerId) return;
        const tapped = type === "pointerup" && !pan.moved && !pan.button;
        draggedButton = Boolean(pan.button && pan.moved);
        pan = null;
        if (tapped) zoomOut();
      });
    }

    function openDetail(i) {
      const id = photos[i].id;
      const assignedCity = photoCities[i];
      detail.open(id, url(i), assignedCity === captions[id][0] ? undefined : assignedCity);
    }

    function makeFigure(i) {
      const figure = document.createElement("figure");
      const image = new Image();
      image.src = url(i);
      image.alt = "Fireworks";
      const caption = document.createElement("figcaption");
      const city = photoCities[i];
      const year = captions[photos[i].id][1];
      caption.append(city, document.createElement("br"), String(year));
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", "View photograph by " + window.FIREWORK_PHOTO_DETAILS.byId[photos[i].id].author + " in " + city);
      button.append(image);
      image.draggable = false;
      button.addEventListener("click", e => {
        if (!returning && (!draggedButton || e.detail === 0)) openDetail(i);
      });
      figure.append(button, caption);
      field.append(figure);
      nodes.set(i, figure);
      return figure;
    }

    function draw(frame, order, renderer) {
      const zoom = Math.exp(camera.logZoom);
      const centerX = (camera.x + panX) * width, centerY = (camera.y + panY) * height;
      const cellWidth = columnPitch * zoom, cellHeight = rowPitch * zoom;
      // Keep the overview visible until a grid cell can hold both caption lines.
      const captionRoom = grid ? Math.min(1, Math.max(0, (cellHeight - 42) / 20)) : 1;
      const mix = camera.detail * camera.detail * captionRoom;
      const maxSide = Math.min(width * .36, (height - contentTop) * .36, 210);
      frame.set(layout);
      for (let i = 0; i < photos.length; i++) {
        const k = i * 6;
        frame[k] = width / 2 + (layout[k] - centerX) * zoom;
        frame[k+1] = (height + contentTop * camera.detail) / 2 + (layout[k+1] - centerY) * zoom;
        const scale = Math.min(zoom, maxSide / Math.max(layout[k+2], layout[k+3]));
        frame[k+2] *= scale;
        frame[k+3] *= scale;
        frame[k+5] *= 1 - mix;
      }
      renderer.draw(frame, order);
      field.style.opacity = mix;
      field.inert = returning || camera.detail < 1;
      // Reserve space for both caption lines. Give the chosen photo first
      // pick, then use the scene's front-to-back order for crowded neighbors.
      const visible = new Set(), occupied = [];
      function show(i) {
        const k = i * 6, x = frame[k], y = frame[k+1];
        const w = grid ? cellWidth - 10 : frame[k+2];
        const h = grid ? cellHeight - 38 : frame[k+3];
        const left = x - w/2, top = y - h/2;
        const half = Math.max(w/2, photoCities[i].length * 3.2) + 4;
        const box = { l: x-half, r: x+half, t: top-3, b: top+h+36 };
        if (box.r < 0 || box.l > width || box.b < 0 || box.t > height) return;
        if (!grid && occupied.some(b => b.l < box.r && box.l < b.r && b.t < box.b && box.t < b.b)) return;
        if (!grid) occupied.push(box);
        visible.add(i);
        const figure = nodes.get(i) || makeFigure(i);
        figure.style.transform = 'translate(' + left + 'px,' + top + 'px)';
        figure.style.width = w + 'px';
        figure.style.height = h + 'px';
      }
      if (mix > .01) {
        show(selected);
        for (let n = order.length - 1; n >= 0; n--) if (order[n] !== selected) show(order[n]);
      }
      for (const [i, figure] of nodes) {
        if (visible.has(i)) continue;
        figure.remove();
        nodes.delete(i);
      }
    }

    return {
      get active() { return selected >= 0; },
      get progress() { return camera.detail; },
      setGridPitch(column, row) {
        columnPitch = column;
        rowPitch = row;
      },
      setLayout(next, isGrid) {
        if (layout !== next && selected >= 0) reset();
        layout = next;
        grid = isGrid;
      },
      resize(w, h, top = 0) {
        width = w;
        height = h;
        contentTop = top;
      },
      select, reset,
      draw,
    };
  };
})();
