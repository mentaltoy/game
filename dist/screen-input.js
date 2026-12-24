const INTERACTIVE = [
  'button', 'a[href]', 'input', 'select', 'textarea', 'option', 'label', 'summary',
  'audio[controls]', 'video[controls]', '[contenteditable]:not([contenteditable="false"])',
  '[role="button"]', '[role="link"]', '[role="textbox"]', '[role="checkbox"]',
  '[role="radio"]', '[role="switch"]', '[role="slider"]', '[role="combobox"]',
  '[role="menuitem"]', '[role="tab"]', '[data-screen-input-ignore]',
  '[tabindex]:not(canvas):not([tabindex="-1"])'
].join(',');

export function directionAtScreenX(clientX, bounds) {
  if (!Number.isFinite(clientX) || !Number.isFinite(bounds?.left) || !Number.isFinite(bounds?.width) || bounds.width <= 0) return 0;
  return clientX < bounds.left + bounds.width / 2 ? -1 : 1;
}

function isControl(event, element) {
  const path = event.composedPath?.();
  if (path?.length) {
    for (const node of path) {
      if (node === element) break;
      if (node.matches?.(INTERACTIVE)) return true;
    }
    return false;
  }
  const control = event.target?.closest?.(INTERACTIVE);
  return !!control && control !== element && element.contains(control);
}

/**
 * Hold either half of the supplied game surface. By default the newest finger
 * steers. In twoHands mode the first finger steers and another tap jumps.
 * When sliding is enabled either finger can swipe down to slide or up to jump.
 * A scene interaction can consume a press before either gesture starts.
 * Keyboard and accessible button inputs remain independent of this channel.
 * Returns a cleanup function that releases captures and emits neutral input.
 */
export function attachScreenInput({ element, onDirection, onJump, onSlide, twoHands = false, onInteract }) {
  if (!element?.addEventListener || typeof onDirection !== 'function') {
    throw new TypeError('A game surface and an onDirection callback are required.');
  }
  const doc = element.ownerDocument, win = doc?.defaultView;
  if (!doc || !win) throw new TypeError('The game surface must belong to a document.');
  const pointers = new Map(), removers = [];
  let sequence = 0, direction = 0, disposed = false, action = null;
  const previousTouchAction = element.style.getPropertyValue('touch-action');
  const previousTouchPriority = element.style.getPropertyPriority('touch-action');
  // Set before the gesture starts: preventDefault alone cannot stop native
  // scrolling after the browser has already claimed a touch sequence.
  element.style.setProperty('touch-action', 'none');

  function listen(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    removers.push(() => target.removeEventListener(type, handler, options));
  }
  function publish() {
    let newest = null;
    for (const pointer of pointers.values()) if (!newest || pointer.order > newest.order) newest = pointer;
    const next = newest ? directionAtScreenX(newest.x, element.getBoundingClientRect()) : 0;
    if (next === direction) return;
    direction = next;
    onDirection(next);
  }
  function releaseCapture(pointerId) {
    try {
      if (element.hasPointerCapture?.(pointerId)) element.releasePointerCapture(pointerId);
    } catch { /* Capture may already have been cancelled by the browser. */ }
  }
  function clearAction() {
    if (!action) return;
    const id = action.id;
    action = null;
    releaseCapture(id);
  }
  function reset() {
    clearAction();
    const ids = [...pointers.keys()];
    pointers.clear();
    for (const id of ids) releaseCapture(id);
    publish();
  }
  function pointerDown(event) {
    if (disposed || event.button !== 0 || isControl(event, element)) return;
    if (!directionAtScreenX(event.clientX, element.getBoundingClientRect())) return;
    if (event.cancelable) event.preventDefault();
    if (onInteract?.(event.clientX, event.clientY)) return;
    const touch = event.pointerType === 'touch';
    const owner = twoHands && touch && [...pointers.values()].find(pointer => pointer.touch);
    const pointer = { touch, x: event.clientX, originX: event.clientX, originY: event.clientY, stroke: 0 };
    if (owner && (onJump || onSlide)) {
      if (!onSlide) return onJump(direction);
      if (action) return;
      // The other thumb never owns direction. A tap jumps on release so
      // even a slow downward swipe cannot accidentally launch a jump.
      action = { ...pointer, owner, id: event.pointerId, tap: true };
    } else {
      pointers.set(event.pointerId, { ...pointer, order: ++sequence });
    }
    try { element.setPointerCapture(event.pointerId); } catch { /* Window listeners retain release safety. */ }
    publish();
  }
  function pointerMove(event) {
    if (action && action.id === event.pointerId) {
      if (event.cancelable) event.preventDefault();
      swipe(action, event);
      return;
    }
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    // Recover if a mouse button was released outside the browser and no up
    // event reached this document. Touch/pen sequences use their own cancel.
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
      pointerEnd(event);
      return;
    }
    if (event.cancelable) event.preventDefault();
    pointer.x = event.clientX;
    publish();
    swipe(pointer, event);
  }
  function swipe(pointer, event) {
    if ((!onJump && !onSlide) || !Number.isFinite(event.clientY)) return;
    if (pointer !== action) {
      for (const other of pointers.values()) if (other.order > pointer.order) return;
    }
    // In the jump-only versions, moving down simply resets the origin.
    if (!onSlide && event.clientY > pointer.originY) {
      pointer.originX = event.clientX;
      pointer.originY = event.clientY;
    }
    const dy = event.clientY - pointer.originY;
    const dx = Math.abs(pointer.originX - event.clientX);
    if (pointer === action && Math.max(dx, Math.abs(dy)) > 14) pointer.tap = false;
    if (!pointer.stroke && Math.abs(dy) >= 32 && Math.abs(dy) > dx * .85) {
      pointer.stroke = Math.sign(dy);
      if (pointer === action) clearAction();
      if (dy > 0) onSlide(direction);
      else onJump?.(direction);
    } else if (pointer !== action && dx > 48 && Math.abs(dy) < 20) {
      pointer.originX = event.clientX;
      pointer.originY = event.clientY;
    } else if (pointer.stroke && pointer.stroke * dy <= 7) {
      // Re-arm at rest. If a single event overshoots the start, releasing
      // there must not trigger the opposite action.
      pointer.stroke = 0;
      if (onSlide && Math.abs(dy) >= 32) pointer.originY = event.clientY;
    }
  }
  function pointerEnd(event) {
    if (action && action.id === event.pointerId) {
      if (event.type === 'pointerup') {
        swipe(action, event);
        if (action?.tap) onJump?.(direction);
      }
      clearAction();
      return;
    }
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    if (action?.owner === pointer) clearAction();
    if (event.type === 'pointerup') swipe(pointer, event);
    pointers.delete(event.pointerId);
    releaseCapture(event.pointerId);
    publish();
  }
  function contextMenu(event) {
    if (isControl(event, element)) return;
    if (event.cancelable) event.preventDefault();
    reset();
  }

  listen(element, 'pointerdown', pointerDown, { passive: false });
  // Captured events bubble here. These also cover browsers that reject
  // capture, so a release outside the element cannot leave movement stuck.
  listen(win, 'pointermove', pointerMove, { passive: false });
  listen(win, 'pointerup', pointerEnd);
  listen(win, 'pointercancel', pointerEnd);
  listen(element, 'lostpointercapture', pointerEnd);
  listen(element, 'contextmenu', contextMenu);
  listen(win, 'blur', reset);
  listen(win, 'pagehide', reset);
  listen(win, 'resize', reset);
  listen(doc, 'visibilitychange', reset);
  listen(doc, 'fullscreenchange', reset);

  return function cleanup() {
    if (disposed) return;
    disposed = true;
    reset();
    for (const remove of removers) remove();
    if (element.style.getPropertyValue('touch-action') === 'none') {
      if (previousTouchAction) element.style.setProperty('touch-action', previousTouchAction, previousTouchPriority);
      else element.style.removeProperty('touch-action');
    }
  };
}
