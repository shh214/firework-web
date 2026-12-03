(() => {
  'use strict';

  const scriptUrl = document.currentScript?.src || location.href;
  const assetBase = new URL('assets/city-places/', scriptUrl);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const clamp = value => Math.max(0, Math.min(1, value));
  const segment = (value, start, end) => clamp((value - start) / (end - start));
  const normalize = value => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  let instanceCount = 0;

  window.createCityPlaces = ({ root, reducedMotion = false, requestDraw = () => {}, readingTime = 500, onDialogChange = () => {} } = {}) => {
    if (!root) throw new TypeError('createCityPlaces requires a root element.');
    const data = window.FIREWORK_CITY_PLACES;
    if (!data?.places || !window.CITY_SKYLINES) throw new Error('City place assets must load before createCityPlaces.');
    const reduced = () => typeof reducedMotion === 'function' ? reducedMotion() : Boolean(reducedMotion?.matches ?? reducedMotion);
    const hold = Number.isFinite(Number(readingTime)) ? Math.max(500, Number(readingTime)) : 500;
    const suffix = ++instanceCount === 1 ? '' : `-${instanceCount}`;
    const motion = { progress: 0, photos: 0 };
    let revealDuration = 2.8, skylineStart = 0, cardStart = .75, photoTween = null;
    let cityId = null, places = [], buttons = [], paths = [], pathWeights = [], leaders = [];
    let tween = null, loading = false, pending = false, operation = 0, loadVersion = 0;
    let loaded = Promise.resolve(), settledAt = Infinity, destroyed = false, resizeFrame = 0;
    let returnFocus = null, announcedDialog = false, suppressFocus = false, interactionSuspended = false;

    function element(tag, className, text) {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text != null) node.textContent = text;
      return node;
    }
    const stage = element('div', 'city-places-stage');
    const skyline = element('div', 'city-places-skyline');
    skyline.setAttribute('aria-hidden', 'true');
    const connectors = document.createElementNS(SVG_NS, 'svg');
    connectors.classList.add('city-places-leaders');
    connectors.setAttribute('aria-hidden', 'true');
    connectors.setAttribute('focusable', 'false');
    const cards = element('div', 'city-places-cards');
    cards.setAttribute('role', 'group');
    cards.setAttribute('aria-label', 'Explore city places');
    stage.append(skyline, connectors, cards);

    const dialog = element('dialog', 'city-place-detail');
    dialog.id = `city-place-detail${suffix}`;
    const closeButton = element('button', 'city-place-detail-close', 'Close place details');
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', 'Close place details');
    const content = element('div', 'city-place-detail-content');
    const figure = element('figure', 'city-place-detail-figure');
    const detailImage = element('img', 'city-place-detail-image');
    detailImage.decoding = 'async';
    const caption = element('figcaption', 'city-place-detail-caption');
    const titleRow = element('div', 'city-place-detail-title-row');
    const title = element('h2', 'city-place-detail-title');
    title.id = `city-place-detail-title${suffix}`;
    dialog.setAttribute('aria-labelledby', title.id);
    const date = element('time', 'city-place-detail-date');
    titleRow.append(title);
    const address = element('a', 'city-place-detail-address');
    address.dataset.link = 'map'; address.target = '_blank'; address.rel = 'noopener noreferrer';
    const credit = element('p', 'city-place-detail-credit');
    const author = element('span', 'city-place-detail-author');
    const license = element('a', 'city-place-detail-license');
    license.dataset.link = 'license'; license.target = '_blank'; license.rel = 'noopener noreferrer';
    credit.append(author, document.createTextNode(' · '), license);
    const sourceDetails = element('details', 'city-place-detail-sources');
    sourceDetails.append(element('summary', '', 'Credits and sources'));
    const fullCredit = element('p', 'city-place-detail-full-credit');
    const links = element('div', 'city-place-detail-links');
    const linkNodes = {};
    for (const kind of ['official', 'source']) {
      const link = element('a');
      link.dataset.link = kind; link.target = '_blank'; link.rel = 'noopener noreferrer';
      links.append(link); linkNodes[kind] = link;
    }
    const summary = element('p', 'city-place-detail-summary');
    const significance = element('p', 'city-place-detail-significance');
    const note = element('p', 'city-place-detail-note');
    const changes = element('p', 'city-place-detail-changes');
    sourceDetails.append(fullCredit, date, links, significance, note, changes);
    caption.append(titleRow, address, summary, credit, sourceDetails);
    figure.append(detailImage, caption); content.append(figure); dialog.append(closeButton, content);
    root.replaceChildren(stage, dialog);
    root.classList.add('city-places');
    root.hidden = true; root.inert = true;
    root.setAttribute('aria-hidden', 'true');
    root.setAttribute('aria-label', 'City places and skyline');
    root.dataset.state = 'hidden'; root.dataset.progress = '0';

    const imageUrl = image => new URL(image.src, assetBase).href;
    function setState(state) { root.dataset.state = state; }
    function makeVisible() {
      root.hidden = false;
      root.setAttribute('aria-hidden', 'false');
    }
    function paint(notify = true) {
      const p = clamp(motion.progress);
      root.dataset.progress = p.toFixed(4);
      const drawn = segment(p, skylineStart, Math.max(skylineStart + .01, cardStart - .05));
      skyline.style.opacity = drawn > 0 ? '1' : '0';
      paths.forEach((path, index) => {
        const { start, end } = pathWeights[index];
        const amount = segment(drawn, start, end);
        path.style.strokeDasharray = amount === 1 ? 'none' : '1';
        path.style.strokeDashoffset = String(1 - amount);
      });
      buttons.forEach((button, index) => {
        const stagger = Math.min(.035, (1 - cardStart) / Math.max(1, buttons.length * 3));
        const amount = Math.min(motion.photos, segment(p, cardStart + index * stagger, 1 - (buttons.length - 1 - index) * stagger));
        button.style.opacity = String(amount);
        button._cityPlaceRise = 10 * (1 - amount);
        button.style.transform = `translateY(${button._cityPlaceRise}px)`;
        button.style.visibility = amount > 0 ? 'visible' : 'hidden';
        button.disabled = interactionSuspended || amount < 1 || loading || pending || Boolean(tween) || Boolean(photoTween);
      });
      leaders.forEach(({ path, dot, index }) => {
        const amount = Math.min(motion.photos, segment(p, cardStart - .05 + index * .02, cardStart + .12 + index * .02));
        path.style.strokeDasharray = amount === 1 ? 'none' : '1';
        path.style.strokeDashoffset = String(1 - amount);
        path.style.opacity = String(amount);
        if (dot) dot.style.opacity = String(amount);
      });
      root.inert = interactionSuspended || p < 1 || loading || pending || Boolean(tween) || Boolean(photoTween);
      if (notify) requestDraw();
    }
    function validAnchor(place, svg) {
      const anchor = place.skylineAnchor;
      if (!anchor || !Number.isFinite(anchor.x) || !Number.isFinite(anchor.y) || !anchor.landmarkId) return null;
      const box = svg.viewBox.baseVal;
      if (anchor.x < box.x || anchor.x > box.x + box.width || anchor.y < box.y || anchor.y > box.y + box.height) return null;
      // A continuous path may include several landmarks. Keep its original geometry
      // and attach only curated points, without inventing a separate building per photo.
      const path = [...svg.querySelectorAll('path')].find(node => node.id === anchor.pathId);
      return path ? anchor : null;
    }
    function layoutCards(bounds, svg, matrix) {
      const mobile = bounds.width < 650;
      const gap = mobile ? 12 : 28;
      const width = Math.min(mobile ? 118 : 195, Math.max(84, (bounds.width - gap * (Math.min(places.length, 3) - 1)) / Math.min(places.length, 3)));
      buttons.forEach(button => { button.style.width = `${width}px`; });
      const rows = places.map((place, index) => {
        const anchor = validAnchor(place, svg);
        const point = anchor ? new DOMPoint(anchor.x, anchor.y).matrixTransform(matrix) : null;
        const position = place.cardPosition;
        const preferredX = Number.isFinite(position?.x) ? bounds.width * position.x / 100 : point ? point.x - bounds.left : bounds.width * (index + 1) / (places.length + 1);
        const defaultY = mobile ? (places.length === 4 && index > 1 ? 28 : 0) : [8, 0, 10, 3][index];
        const preferredY = bounds.height * (Number.isFinite(position?.y) ? position.y : defaultY) / 100;
        const height = buttons[index].offsetHeight;
        const leaderSpace = mobile ? 34 : 44;
        return { index, anchor, point, width, height, x: Math.max(width / 2, Math.min(bounds.width - width / 2, preferredX)), y: Math.max(0, Math.min(bounds.height - height - leaderSpace, preferredY)) };
      });
      // Resolve only overlapping photos; supplied positions and landmark alignment remain the preference.
      for (let pass = 0; pass < 4; pass += 1) {
        const ordered = [...rows].sort((a, b) => a.x - b.x);
        for (let n = 1; n < ordered.length; n += 1) {
          const left = ordered[n - 1], right = ordered[n];
          if (left.y + left.height + gap <= right.y || right.y + right.height + gap <= left.y) continue;
          const overlap = (left.width + right.width) / 2 + gap - (right.x - left.x);
          if (overlap <= 0) continue;
          const shiftLeft = Math.min(overlap / 2, left.x - left.width / 2);
          left.x -= shiftLeft;
          right.x = Math.min(bounds.width - right.width / 2, right.x + overlap - shiftLeft);
          left.x = Math.max(left.width / 2, Math.min(left.x, right.x - (left.width + right.width) / 2 - gap));
        }
      }
      rows.forEach(row => {
        const button = buttons[row.index];
        button.style.left = `${row.x - row.width / 2}px`; button.style.top = `${row.y}px`;
        button.dataset.connection = row.anchor ? 'landmark' : 'context';
        if (row.anchor) button.dataset.landmarkId = row.anchor.landmarkId;
        else delete button.dataset.landmarkId;
      });
      return rows;
    }
    function drawLeaders() {
      resizeFrame = 0;
      if (destroyed || root.hidden) return;
      const svg = skyline.querySelector('svg');
      const matrix = svg?.getScreenCTM();
      const bounds = stage.getBoundingClientRect();
      if (!svg || !matrix || !bounds.width || !bounds.height) return;
      const rows = layoutCards(bounds, svg, matrix);
      connectors.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
      const outlineSegments = [];
      if (rows.some(row => !row.anchor)) {
        for (const outline of paths) {
          const transform = outline.getScreenCTM(), length = outline.getTotalLength();
          if (!transform || !length) continue;
          const scale = Math.max(Math.hypot(transform.a, transform.b), Math.hypot(transform.c, transform.d));
          const count = Math.max(2, Math.min(4096, Math.ceil(length * scale / 3)));
          const project = point => ({ x: transform.a * point.x + transform.c * point.y + transform.e - bounds.left,
            y: transform.b * point.x + transform.d * point.y + transform.f - bounds.top });
          let previous = outline.getPointAtLength(0);
          for (let sample = 1; sample <= count; sample += 1) {
            const current = outline.getPointAtLength(length * sample / count);
            // A move between SVG subpaths is not a visible outline segment.
            if (Math.hypot(current.x - previous.x, current.y - previous.y) <= length / count * 1.05 + .1) {
              outlineSegments.push([project(previous), project(current)]);
            }
            previous = current;
          }
        }
      }
      function contextEndpoint(x, minimumY) {
        let intersection = null, nearest = null;
        const consider = point => {
          if (point.y < minimumY) return;
          if (!nearest || Math.abs(point.x - x) < Math.abs(nearest.x - x) - .01
            || Math.abs(point.x - x) <= Math.abs(nearest.x - x) + .01 && point.y < nearest.y) nearest = point;
        };
        for (const [a, b] of outlineSegments) {
          consider(a); consider(b);
          const dx = b.x - a.x, dy = b.y - a.y;
          if (Math.abs(dy) > .001) {
            const t = (minimumY - a.y) / dy;
            if (t >= 0 && t <= 1) consider({ x: a.x + dx * t, y: minimumY });
          }
          if (Math.abs(dx) < .001) {
            if (Math.abs(x - a.x) < .5 && Math.max(a.y, b.y) >= minimumY) {
              const point = { x, y: Math.max(minimumY, Math.min(a.y, b.y)) };
              if (!intersection || point.y < intersection.y) intersection = point;
            }
            continue;
          }
          const t = (x - a.x) / dx;
          if (t < 0 || t > 1) continue;
          const y = a.y + dy * t;
          if (y >= minimumY && (!intersection || y < intersection.y)) intersection = { x, y };
        }
        return intersection || nearest;
      }
      const newLeaders = rows.map(({ x, y: top, height, anchor, point, index }) => {
        const y = top + height + 7;
        const path = document.createElementNS(SVG_NS, 'path');
        path.setAttribute('pathLength', '1');
        path.dataset.placeId = places[index].id;
        path.dataset.connection = anchor ? 'landmark' : 'context';
        if (!anchor) {
          // Contact the existing panorama without identifying a particular building.
          const end = contextEndpoint(x, y + 16) || { x, y: Math.min(bounds.height - 6, y + 24) };
          const stem = Math.min(y + 12, end.y);
          path.setAttribute('d', `M${x.toFixed(2)},${y.toFixed(2)} V${stem.toFixed(2)} H${end.x.toFixed(2)} V${end.y.toFixed(2)}`);
          return { path, dot: null, index };
        }
        const ax = point.x - bounds.left, ay = point.y - bounds.top;
        path.setAttribute('d', `M${ax.toFixed(2)},${ay.toFixed(2)} V${(y + 14).toFixed(2)} H${x.toFixed(2)} V${y.toFixed(2)}`);
        path.dataset.landmarkId = anchor.landmarkId;
        path.dataset.pathId = anchor.pathId;
        path.dataset.anchorX = anchor.x; path.dataset.anchorY = anchor.y;
        const dot = document.createElementNS(SVG_NS, 'circle');
        dot.setAttribute('cx', ax); dot.setAttribute('cy', ay); dot.setAttribute('r', '1.7');
        dot.dataset.landmarkId = anchor.landmarkId;
        dot.dataset.connection = 'landmark';
        return { path, dot, index };
      });
      leaders = newLeaders;
      connectors.replaceChildren(...leaders.flatMap(item => item.dot ? [item.path, item.dot] : [item.path]));
      paint();
    }
    function scheduleLeaders() {
      if (!resizeFrame && !destroyed) resizeFrame = requestAnimationFrame(drawLeaders);
    }
    const resizeObserver = new ResizeObserver(scheduleLeaders);
    resizeObserver.observe(stage); resizeObserver.observe(cards);

    function finishClose() {
      if (!announcedDialog) return;
      announcedDialog = false;
      onDialogChange(false);
      if (!suppressFocus && !root.hidden && !root.inert && returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
      returnFocus = null; suppressFocus = false;
    }
    function closeDialog(restore = true) {
      suppressFocus = !restore;
      if (dialog.open) dialog.close();
      finishClose();
    }
    function conciseDescription(place) {
      const text = place.shortDescription || place.description || place.summary || '';
      if (place.shortDescription || place.description) return text;
      if (typeof Intl.Segmenter === 'function') return [...new Intl.Segmenter('en', { granularity: 'sentence' }).segment(text)][0]?.segment.trim() || text;
      return text.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim() || text;
    }
    function openDialog(place, button) {
      if (root.inert || motion.progress < 1 || destroyed) return;
      const image = place.image;
      figure.style.setProperty('--city-place-photo-aspect', image.width > 0 && image.height > 0 ? image.width / image.height : 1.5);
      detailImage.onload = () => {
        if (detailImage.naturalWidth && detailImage.naturalHeight) figure.style.setProperty('--city-place-photo-aspect', detailImage.naturalWidth / detailImage.naturalHeight);
      };
      detailImage.src = imageUrl(image); detailImage.alt = image.alt || place.name;
      title.textContent = place.shortName || place.name;
      const dateText = (image.dateLabel || image.dateTaken || '').replace(/\s*\(EXIF\)$/, '');
      date.textContent = dateText; date.hidden = !dateText;
      if (/^\d{4}-\d{2}-\d{2}/.test(dateText)) date.dateTime = dateText.slice(0, 10);
      else date.removeAttribute('datetime');
      address.textContent = place.address || ''; address.hidden = !place.address;
      if (place.mapUrl) address.href = place.mapUrl; else address.removeAttribute('href');
      author.textContent = image.artist || image.attributionText || 'Photographer unlisted';
      license.textContent = image.license || 'Photo source';
      license.href = image.licenseUrl || image.sourcePage;
      fullCredit.textContent = [image.attributionText || image.artist, image.title ? `“${image.title}”` : null, image.creditLine, image.camera ? `Camera: ${image.camera}` : null, place.addressNote].filter(Boolean).join(' · ');
      summary.textContent = conciseDescription(place);
      significance.textContent = place.significance || '';
      note.textContent = place.visitNote || ''; note.hidden = !place.visitNote;
      changes.textContent = image.changes || ''; changes.hidden = !image.changes;
      const values = { official: [place.websiteUrl, 'Official website'], source: [image.sourcePage, 'Photo source'] };
      for (const [kind, [url, label]] of Object.entries(values)) {
        const link = linkNodes[kind]; link.textContent = label || kind; link.hidden = !url;
        if (url) link.href = url; else link.removeAttribute('href');
      }
      sourceDetails.open = false;
      returnFocus = button; suppressFocus = false;
      if (!dialog.open) {
        announcedDialog = true;
        onDialogChange(true);
        dialog.showModal();
      }
      dialog.scrollTop = 0; closeButton.focus({ preventScroll: true });
    }
    closeButton.addEventListener('click', () => closeDialog());
    dialog.addEventListener('close', finishClose);
    dialog.addEventListener('cancel', event => { event.preventDefault(); event.stopPropagation(); closeDialog(); });
    dialog.addEventListener('click', event => {
      if (!event.target.closest('.city-place-detail-image, .city-place-detail-caption') && !window.getSelection()?.toString()) closeDialog();
    });
    for (const type of ['wheel', 'touchmove', 'touchstart', 'touchend']) dialog.addEventListener(type, event => event.stopPropagation(), { passive: true });
    for (const type of ['keydown', 'keyup']) dialog.addEventListener(type, event => { if (event.key !== 'Escape') event.stopPropagation(); });

    function killTween() {
      if (tween) tween.kill();
      tween = null;
      if (photoTween) photoTween.kill();
      photoTween = null;
    }
    function reset() {
      interactionSuspended = false;
      operation += 1; pending = false; killTween(); closeDialog(false);
      motion.progress = 0; motion.photos = loading ? 0 : 1; settledAt = Infinity;
      root.hidden = true; root.inert = true; root.setAttribute('aria-hidden', 'true');
      setState('hidden'); paint();
    }
    function preloadImage(img) {
      return new Promise(resolve => {
        let finished = false;
        const done = async () => {
          if (finished) return; finished = true;
          clearTimeout(timeout);
          img.removeEventListener('load', done); img.removeEventListener('error', done);
          if (img.naturalWidth && img.decode) { try { await img.decode(); } catch {} }
          if (!img.naturalWidth) img.parentElement.dataset.imageError = 'true';
          resolve();
        };
        const timeout = setTimeout(done, 15000);
        img.addEventListener('load', done); img.addEventListener('error', done);
        if (img.complete) done();
      });
    }
    function setCity(cityName) {
      const key = normalize(cityName);
      const aliases = { newyork: 'new-york-city', nyc: 'new-york-city', washington: 'washington-dc', dc: 'washington-dc', saintlouis: 'st-louis' };
      const found = data.places.find(place => normalize(place.city) === key || normalize(place.cityId) === key || place.cityId === aliases[key]);
      if (!found) throw new RangeError(`Unknown city for city places: ${cityName}`);
      if (found.cityId === cityId) return loaded;
      reset();
      cityId = found.cityId; places = data.places.filter(place => place.cityId === cityId).slice(0, 4);
      root.dataset.city = cityId;
      root.dataset.cardCount = places.length;
      cards.setAttribute('aria-label', `Explore ${places.length} city places`);
      root.setAttribute('aria-label', `${found.city}: places and skyline`);
      skyline.innerHTML = window.CITY_SKYLINES[cityId] || '';
      skyline.querySelectorAll('text').forEach(node => node.remove());
      const svg = skyline.querySelector('svg');
      if (svg) { svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false'); svg.setAttribute('preserveAspectRatio', 'xMidYMax meet'); }
      paths = [...skyline.querySelectorAll('path')];
      const lengths = paths.map(path => { path.setAttribute('pathLength', '1'); path.style.strokeDasharray = '1'; return Math.max(1, path.getTotalLength()); });
      const total = lengths.reduce((sum, length) => sum + length, 0) || 1;
      let offset = 0;
      pathWeights = lengths.map(length => { const start = offset; offset += length / total; return { start, end: offset }; });
      buttons = places.map(place => {
        const button = element('button', 'city-place-card'); button.type = 'button'; button.dataset.placeId = place.id;
        button.setAttribute('aria-label', `Explore ${place.name}${place.displayCategory ? `, ${place.displayCategory}` : ''}`); button.setAttribute('aria-haspopup', 'dialog');
        const frame = element('span', 'city-place-card-photo');
        const img = new Image(); img.alt = place.image.alt || place.name; img.decoding = 'async'; img.src = imageUrl(place.image);
        if (place.image.width < place.image.height) img.classList.add('city-place-portrait');
        frame.append(img);
        const label = element('span', 'city-place-card-name', place.shortName || place.name);
        const category = element('span', 'city-place-card-type', place.displayCategory || '');
        category.hidden = !place.displayCategory;
        button.append(frame, label, category); button.addEventListener('click', () => openDialog(place, button));
        return button;
      });
      cards.replaceChildren(...buttons); connectors.replaceChildren(); leaders = [];
      const version = ++loadVersion; loading = true; motion.photos = 0;
      paint();
      loaded = Promise.all(buttons.map(button => preloadImage(button.querySelector('img')))).then(() => {
        if (version !== loadVersion || destroyed) return;
        loading = false;
        if (!root.hidden && motion.progress >= cardStart && !reduced()) {
          photoTween = window.gsap.to(motion, { photos: 1, duration: .32, ease: 'power1.out', onUpdate: paint, onComplete: () => { photoTween = null; settleIfReady(); paint(); } });
        } else { motion.photos = 1; settleIfReady(); }
        paint(); scheduleLeaders();
      });
      return loaded;
    }
    function settleIfReady() {
      if (motion.progress === 1 && !root.hidden && !tween && !photoTween && !loading && !pending) {
        if (!Number.isFinite(settledAt)) settledAt = performance.now();
        setState('visible');
      }
    }
    function complete(target) {
      tween = null; pending = false; motion.progress = target;
      if (target === 1) { setState(loading || photoTween ? 'loading' : 'visible'); settleIfReady(); }
      else { root.hidden = true; root.setAttribute('aria-hidden', 'true'); settledAt = Infinity; setState('hidden'); }
      paint();
    }
    function animateTo(target) {
      killTween();
      const distance = Math.abs(target - motion.progress);
      if (reduced() || distance < .0001) { complete(target); return; }
      setState(target ? 'revealing' : 'concealing');
      tween = window.gsap.to(motion, {
        progress: target, duration: (target ? revealDuration : .7) * distance, ease: 'none', overwrite: true,
        onUpdate: paint, onComplete: () => complete(target)
      });
      paint();
    }
    function reveal(options = {}) {
      if (!cityId) return;
      revealDuration = Number.isFinite(options.duration) ? Math.max(.1, options.duration) : 2.8;
      cardStart = Number.isFinite(options.cardStart) ? Math.max(.2, Math.min(.9, options.cardStart)) : .75;
      skylineStart = Number.isFinite(options.skylineStart) ? Math.max(0, Math.min(cardStart - .1, options.skylineStart)) : 0;
      operation += 1; killTween(); pending = false; settledAt = Infinity;
      if (!loading) motion.photos = 1;
      makeVisible(); setState('revealing'); animateTo(1); scheduleLeaders();
      return loaded;
    }
    function conceal() {
      operation += 1; pending = false; closeDialog(false); settledAt = Infinity;
      animateTo(0);
    }
    function showSettled() {
      if (!cityId) return;
      operation += 1; pending = false; killTween(); makeVisible();
      motion.progress = 1; motion.photos = loading ? 0 : 1; settledAt = Infinity; setState(loading ? 'loading' : 'visible'); settleIfReady();
      paint(); scheduleLeaders();
    }
    function ready(direction = 'down') {
      if (interactionSuspended || destroyed || root.hidden || loading || pending || tween || photoTween || dialog.open || motion.progress !== 1) return false;
      return direction === 'up' || direction === -1 || performance.now() - settledAt >= hold;
    }
    function destroy() {
      reset(); destroyed = true; loadVersion += 1;
      resizeObserver.disconnect(); cancelAnimationFrame(resizeFrame); root.replaceChildren();
    }
    // Do not request a host draw during construction: story state may still be initializing.
    paint(false);
    return {
      setCity, reveal, conceal, reset, showSettled, ready, destroy,
      setSuspended(value) { interactionSuspended = Boolean(value); paint(); },
      get progress() { return motion.progress; },
      get fireworkOpacity() {
        const outlineEnd = Math.max(skylineStart + .01, cardStart - .05);
        return 1 - segment(motion.progress, outlineEnd, Math.min(1, outlineEnd + .5 / revealDuration));
      },
      get busy() { return loading || pending || Boolean(tween) || Boolean(photoTween); },
      get visible() { return !root.hidden; },
      get dialogOpen() { return dialog.open; }
    };
  };
})();
