// Continuous wheel input can move through adjacent scenes as each becomes ready.
window.bindSceneGestures = function (getAction) {
  let lastWheel = -Infinity, lastDirection = 0, distance = 0, continuingReturn = false;
  window.addEventListener("wheel", event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey ||
        !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const direction = Math.sign(event.deltaY);
    const now = performance.now();
    if (now - lastWheel > 220 || direction !== lastDirection) {
      distance = 0;
      continuingReturn = false;
    }
    lastWheel = now;
    lastDirection = direction;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1;
    const pixels = Math.abs(event.deltaY) * unit;
    const action = getAction(direction, pixels, continuingReturn);
    if (!action) return;
    event.preventDefault();
    if (!action.ready) {
      distance = 0;
      return;
    }
    // Cap each reverse event so a single wheel spike cannot take the reader back.
    distance += direction < 0 ? Math.min(pixels, 80) : pixels;
    if (distance < (direction < 0 ? 440 : action.threshold)) return;
    distance = 0;
    continuingReturn = direction < 0;
    action.advance(direction);
  }, { passive: false });

  let touch;
  window.addEventListener("touchstart", event => {
    const finger = event.touches[0];
    touch = event.touches.length === 1 ? { x: finger.clientX, y: finger.clientY, used: false } : null;
  }, { passive: true });
  window.addEventListener("touchmove", event => {
    if (!touch || event.touches.length !== 1 || !event.cancelable) return;
    const finger = event.touches[0];
    const dy = touch.y - finger.clientY;
    if (!dy || Math.abs(dy) <= Math.abs(touch.x - finger.clientX)) return;
    const direction = Math.sign(dy);
    const action = getAction(direction, Math.abs(dy));
    if (!action) return;
    event.preventDefault();
    if (touch.used || Math.abs(dy) < 48) return;
    touch.used = true;
    if (action.ready) action.advance(direction);
  }, { passive: false });

  window.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const control = event.target.closest?.("button, a, input, textarea, select, [contenteditable]");
    if (control && (event.key === " " || !control.matches(".city-axis-city, .city-year-button, .color-slot, .city-finale-city, .viewpoint-mark, .city-place-card"))) return;
    const direction = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[event.key]
      ?? (event.key === " " ? (event.shiftKey ? -1 : 1) : 0);
    if (!direction) return;
    const action = getAction(direction, event.key.startsWith("Arrow") ? 40 : innerHeight);
    if (!action) return;
    event.preventDefault();
    if (!event.repeat && action.ready) action.advance(direction);
  });
  return {
    reset() {
      lastWheel = -Infinity;
      lastDirection = distance = 0;
      continuingReturn = false;
      touch = null;
    },
  };
};
