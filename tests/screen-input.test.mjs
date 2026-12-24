import test from 'node:test';
import assert from 'node:assert/strict';
import { attachScreenInput, directionAtScreenX } from '../dist/screen-input.js';

class Surface {
  listeners = new Map();
  addEventListener(type, handler) {
    if (!this.listeners.has(type)) this.listeners.set(type, new Set());
    this.listeners.get(type).add(handler);
  }
  removeEventListener(type, handler) { this.listeners.get(type)?.delete(handler); }
  emit(type, props = {}) {
    const event = { type, button: 0, pointerId: 1, clientX: 120, pointerType: 'touch', buttons: 1, cancelable: true,
      prevented: false, preventDefault() { this.prevented = true; }, ...props };
    for (const listener of [...(this.listeners.get(type) || [])]) listener(event);
    return event;
  }
}
function fixture({ captureFails = false, ...options } = {}) {
  const win = new Surface(), doc = new Surface(), element = new Surface(), values = [], captures = new Set();
  const styles = new Map([['touch-action', 'pan-y']]), priority = new Map([['touch-action', 'important']]);
  doc.defaultView = win; element.ownerDocument = doc;
  element.style = {
    getPropertyValue: key => styles.get(key) || '', getPropertyPriority: key => priority.get(key) || '',
    setProperty: (key, value, rank = '') => { styles.set(key, value); priority.set(key, rank); },
    removeProperty: key => { styles.delete(key); priority.delete(key); }
  };
  element.getBoundingClientRect = () => ({ left: 100, width: 400 });
  element.contains = node => !!node;
  element.setPointerCapture = id => { if (captureFails) throw new Error('Capture unavailable'); captures.add(id); };
  element.hasPointerCapture = id => captures.has(id);
  element.releasePointerCapture = id => { captures.delete(id); element.emit('lostpointercapture', { pointerId: id }); };
  const cleanup = attachScreenInput({ element, ...options, onDirection: direction => values.push(direction) });
  return { win, doc, element, values, captures, cleanup };
}

test('halves use the current surface bounds and reject invalid geometry', () => {
  assert.equal(directionAtScreenX(299.9, { left: 100, width: 400 }), -1);
  assert.equal(directionAtScreenX(300, { left: 100, width: 400 }), 1);
  assert.equal(directionAtScreenX(-20, { left: 100, width: 400 }), -1);
  assert.equal(directionAtScreenX(120, { left: 100, width: 0 }), 0);
  assert.equal(directionAtScreenX(NaN, { left: 100, width: 400 }), 0);
});

test('hold, cross the middle, then release outside the surface', () => {
  const f = fixture();
  assert.equal(f.element.emit('pointerdown').prevented, true);
  assert.equal(f.captures.has(1), true);
  f.win.emit('pointermove', { clientX: 440 });
  f.win.emit('pointermove', { clientX: 450 });
  f.win.emit('pointerup', { clientX: 900 });
  assert.deepEqual(f.values, [-1, 1, 0]);
  assert.equal(f.captures.size, 0);
  f.cleanup();
});

test('the newest held finger wins and releasing it resumes the older one', () => {
  const f = fixture();
  f.element.emit('pointerdown', { pointerId: 1, clientX: 120 });
  f.element.emit('pointerdown', { pointerId: 2, clientX: 440, isPrimary: false });
  f.win.emit('pointermove', { pointerId: 1, clientX: 140 });
  assert.deepEqual(f.values, [-1, 1]);
  f.win.emit('pointerup', { pointerId: 2 });
  f.win.emit('pointercancel', { pointerId: 1 });
  assert.deepEqual(f.values, [-1, 1, -1, 0]);
  f.cleanup();
});

test('second thumb jumps immediately in the held direction without taking over or swiping', () => {
  const jumps = [];
  const f = fixture({ twoHands: true, onJump: d => jumps.push(d) });
  f.element.emit('pointerdown', { clientX: 440, clientY: 210 });
  const tap = { pointerId: 2, clientX: 120, clientY: 250, isPrimary: false };
  assert.equal(f.element.emit('pointerdown', tap).prevented, true);
  assert.deepEqual(jumps, [1]);
  assert.deepEqual(f.values, [1]);
  f.win.emit('pointermove', { ...tap, clientY: 150 });
  f.win.emit('pointerup', { ...tap, clientY: 90 });
  assert.deepEqual(jumps, [1]);
  assert.deepEqual([...f.captures], [1]);
  f.win.emit('pointermove', { clientX: 120, clientY: 210 });
  f.element.emit('pointerdown', { ...tap, clientX: 450 });
  f.win.emit('pointercancel', tap);
  assert.deepEqual(jumps, [1, -1]);
  f.win.emit('pointermove', { clientX: 120, clientY: 150 });
  f.win.emit('pointerup', { clientX: 120, clientY: 150 });
  assert.deepEqual(jumps, [1, -1, -1]);
  assert.deepEqual(f.values, [1, -1, 0]);
  f.cleanup();
});

test('a held jump finger stays inert after steering ends, capture fails or the app resets', () => {
  for (const type of ['pointerup', 'pointercancel', 'blur']) {
    const jumps = [];
    const f = fixture({ twoHands: true, captureFails: true, onJump: d => jumps.push(d) });
    f.element.emit('pointerdown', { clientY: 240 });
    f.element.emit('pointerdown', { pointerId: 2, clientX: 440, clientY: 240 });
    f.win.emit(type, { clientY: 240 });
    f.win.emit('pointermove', { pointerId: 2, clientX: 440, clientY: 110 });
    assert.deepEqual(f.values, [-1, 0]);
    f.element.emit('pointerdown', { pointerId: 3, clientX: 440, isPrimary: false });
    f.win.emit('pointerup', { pointerId: 2, clientX: 120, clientY: 110 });
    f.win.emit('pointerup', { pointerId: 3 });
    assert.deepEqual(f.values, [-1, 0, 1, 0]);
    assert.deepEqual(jumps, [-1]);
    f.cleanup();
  }
});

test('scene interaction takes priority over steering and jumping but leaves controls alone', () => {
  const taps = [], jumps = [];
  const f = fixture({ twoHands: true, onJump: d => jumps.push(d), onInteract(x, y) {
    taps.push([x, y]);
    return x === 120 && y === 240;
  } });
  const door = { clientX: 120, clientY: 240 };
  f.element.emit('pointerdown', { ...door, pointerType: 'mouse' });
  f.win.emit('pointerup', { ...door, pointerType: 'mouse', clientY: 100 });
  assert.deepEqual(f.values, []);
  f.element.emit('pointerdown', { clientX: 440, clientY: 220 });
  f.element.emit('pointerdown', { ...door, pointerId: 2 });
  f.win.emit('pointerup', { ...door, pointerId: 2, clientY: 100 });
  const control = { ...door, pointerId: 3, composedPath: () => [{ matches: () => true }, f.element] };
  assert.equal(f.element.emit('pointerdown', control).prevented, false);
  f.element.emit('pointerdown', { ...door, pointerId: 4, button: 2, pointerType: 'mouse' });
  assert.deepEqual(taps, [[120, 240], [440, 220], [120, 240]]);
  assert.deepEqual(jumps, []);
  assert.deepEqual(f.values, [1]);
  f.element.emit('pointerdown', { pointerId: 5, clientX: 120, clientY: 80 });
  assert.deepEqual(jumps, [1]);
  f.cleanup();
  assert.deepEqual(f.values, [1, 0]);
});

test('nested interactive controls keep their default gesture', () => {
  const f = fixture(), icon = { matches: () => false }, button = { matches: () => true };
  const event = f.element.emit('pointerdown', { composedPath: () => [icon, button, f.element, f.doc, f.win] });
  assert.equal(event.prevented, false);
  assert.equal(f.captures.size, 0);
  assert.deepEqual(f.values, []);
  f.cleanup();
});

test('pointer cancellation or lost capture never leaves input held', () => {
  for (const type of ['pointercancel', 'lostpointercapture']) {
    const f = fixture();
    f.element.emit('pointerdown');
    (type === 'lostpointercapture' ? f.element : f.win).emit(type);
    assert.deepEqual(f.values, [-1, 0]);
    assert.equal(f.captures.size, 0);
    f.cleanup();
  }
});

test('blur, page changes and layout changes clear every held pointer', () => {
  for (const [target, type] of [['win', 'blur'], ['win', 'pagehide'], ['win', 'resize'], ['doc', 'visibilitychange'], ['doc', 'fullscreenchange']]) {
    const f = fixture();
    f.element.emit('pointerdown', { pointerId: 1 });
    f.element.emit('pointerdown', { pointerId: 2, clientX: 440 });
    f[target].emit(type);
    assert.deepEqual(f.values, [-1, 1, 0]);
    assert.equal(f.captures.size, 0);
    f.win.emit('pointermove', { pointerId: 1, clientX: 120 });
    assert.equal(f.values.length, 3);
    f.cleanup();
  }
});

test('window release remains safe when pointer capture is unavailable', () => {
  const f = fixture({ captureFails: true });
  f.element.emit('pointerdown');
  f.win.emit('pointermove', { clientX: 450 });
  f.win.emit('pointerup');
  assert.deepEqual(f.values, [-1, 1, 0]);
  f.cleanup();
});

test('secondary mouse buttons are ignored and a missing up event is recovered', () => {
  const f = fixture();
  assert.equal(f.element.emit('pointerdown', { button: 2, pointerType: 'mouse' }).prevented, false);
  f.element.emit('pointerdown', { pointerType: 'mouse' });
  f.win.emit('pointermove', { pointerType: 'mouse', buttons: 0 });
  assert.deepEqual(f.values, [-1, 0]);
  f.cleanup();
});

test('cleanup releases movement, restores styles and detaches all listeners', () => {
  const f = fixture();
  assert.equal(f.element.style.getPropertyValue('touch-action'), 'none');
  f.element.emit('pointerdown');
  f.cleanup(); f.cleanup();
  assert.deepEqual(f.values, [-1, 0]);
  assert.equal(f.element.style.getPropertyValue('touch-action'), 'pan-y');
  assert.equal(f.element.style.getPropertyPriority('touch-action'), 'important');
  f.element.emit('pointerdown'); f.win.emit('pointermove', { clientX: 440 });
  assert.deepEqual(f.values, [-1, 0]);
  for (const target of [f.element, f.doc, f.win]) for (const listeners of target.listeners.values()) assert.equal(listeners.size, 0);
});

test('swiping up from a held direction triggers once and can be rearmed',()=>{
  const jumps=[];
  const {element,win,values}=fixture({onJump:d=>jumps.push(d)});
  element.emit('pointerdown',{clientY:240});
  for(const clientY of [227,225,222])win.emit('pointermove',{clientY});
  assert.deepEqual(jumps,[]);
  for(const clientY of [207,190,130,104])win.emit('pointermove',{clientY});
  assert.deepEqual(jumps,[-1]);
  win.emit('pointermove',{clientY:241});
  win.emit('pointermove',{clientY:160});
  win.emit('pointerup',{clientY:160});
  assert.deepEqual(jumps,[-1,-1]);
  assert.deepEqual(values,[-1,0]);
});

test('a short swipe can finish on up but never on cancel, controls, or horizontal drag',()=>{
  const jumps=[];
  const {element,win}=fixture({onJump:d=>jumps.push(d)});
  element.emit('pointerdown',{clientX:440,clientY:220});
  win.emit('pointercancel',{clientX:440,clientY:110});
  element.emit('pointerdown',{clientX:440,clientY:220,composedPath:()=>[{matches:()=>true},element]});
  win.emit('pointerup',{clientX:440,clientY:110});
  element.emit('pointerdown',{clientX:440,clientY:220});
  win.emit('pointermove',{clientX:120,clientY:150});
  win.emit('pointerup',{clientX:120,clientY:150});
  assert.deepEqual(jumps,[]);
  element.emit('pointerdown',{clientX:440,clientY:220});
  win.emit('pointerup',{clientX:442,clientY:170});
  assert.deepEqual(jumps,[1]);
});

function gestures(options) {
  const actions=[];
  return {actions, ...fixture({twoHands:true,
    onSlide:d=>actions.push(['slide',d]), onJump:d=>actions.push(['jump',d]), ...options})};
}

test('a downward swipe slides as soon as it crosses the threshold and a return does not jump',()=>{
  const {element,win,actions,values}=gestures();
  element.emit('pointerdown',{clientY:190});
  for(const clientY of [201,214,221])win.emit('pointermove',{clientY});
  assert.deepEqual(actions,[]);
  win.emit('pointermove',{clientY:222});
  assert.deepEqual(actions,[['slide',-1]]);
  for(const clientY of [252,289,234,216,237,192,181,190])win.emit('pointermove',{clientY});
  assert.deepEqual(actions,[['slide',-1]]);
  assert.deepEqual(values,[-1]);
  for(const clientY of [225,190,154,127,194])win.emit('pointermove',{clientY});
  win.emit('pointerup',{clientY:231});
  assert.deepEqual(actions,[['slide',-1],['slide',-1],['jump',-1],['slide',-1]]);
  assert.deepEqual(values,[-1,0]);
});

test('the second thumb can slide, tap to jump, or swipe up without taking over',()=>{
  for(const dir of [-1,1]) {
    const {element,win,actions,values,captures}=gestures();
    const steer={clientX:dir===1?440:120,clientY:180};
    const other={pointerId:2,clientX:dir===1?120:440,clientY:125,isPrimary:false};
    element.emit('pointerdown',steer);
    element.emit('pointerdown',other);
    win.emit('pointermove',{...other,clientY:147});
    assert.deepEqual(actions,[]);
    win.emit('pointermove',{...other,clientY:180});
    assert.deepEqual(actions,[['slide',dir]]);
    win.emit('pointermove',{...other,clientY:196});
    win.emit('pointerup',{...other,clientY:90});
    assert.deepEqual(actions,[['slide',dir]]);
    element.emit('pointerdown',other);
    win.emit('pointerup',{...other,clientY:131});
    assert.deepEqual(actions,[['slide',dir],['jump',dir]]);
    element.emit('pointerdown',other);
    win.emit('pointerup',{...other,clientY:60});
    element.emit('pointerdown',other);
    win.emit('pointerup',{...other,clientY:191});
    assert.deepEqual(actions,[['slide',dir],['jump',dir],['jump',dir],['slide',dir]]);
    assert.deepEqual(values,[dir]);
    assert.deepEqual([...captures],[1]);
    win.emit('pointerup',steer);
    assert.deepEqual(values,[dir,0]);
  }
});

test('a fast return across the starting point cannot trigger another action at release',()=>{
  const {element,win,actions}=gestures();
  for(const sign of [-1,1]) {
    element.emit('pointerdown',{clientY:180});
    win.emit('pointermove',{clientY:180+sign*56});
    win.emit('pointermove',{clientY:180-sign*40});
    win.emit('pointerup',{clientY:180-sign*40});
  }
  assert.deepEqual(actions,[['jump',-1],['slide',-1]]);
});

test('a partial swipe, horizontal drag, control, or door selection does not turn into a tap',()=>{
  const {element,win,actions,values}=gestures({onInteract:(x,y)=>x===136 && y===180});
  element.emit('pointerdown',{clientX:440,clientY:165});
  const other={pointerId:2,clientX:136,clientY:120};
  element.emit('pointerdown',other);
  win.emit('pointermove',{...other,clientY:148});
  win.emit('pointerup',other);
  element.emit('pointerdown',other);
  win.emit('pointerup',{...other,clientX:235,clientY:160});
  element.emit('pointerdown',{...other,clientY:180});
  win.emit('pointerup',{...other,clientY:230});
  element.emit('pointerdown',{...other,composedPath:()=>[{matches:()=>true},element]});
  win.emit('pointerup',{...other,clientY:230});
  assert.deepEqual(actions,[]);
  assert.deepEqual(values,[1]);
});

test('action capture loss and cancellation discard the tap without stopping steering',()=>{
  for(const type of ['pointercancel','lostpointercapture']) {
    const {element,win,actions,values,captures}=gestures();
    const other={pointerId:2,clientX:410,clientY:140};
    element.emit('pointerdown',{clientY:170});
    element.emit('pointerdown',other);
    (type==='pointercancel'?win:element).emit(type,{...other,clientY:185});
    win.emit('pointerup',other);
    assert.deepEqual(actions,[]);
    assert.deepEqual(values,[-1]);
    assert.deepEqual([...captures],[1]);
    win.emit('pointerup',{clientY:215});
    assert.deepEqual(actions,[['slide',-1]]);
    assert.deepEqual(values,[-1,0]);
  }
});

test('ending steering or resetting clears pending second-thumb gestures',()=>{
  for(const type of ['pointerup','pointercancel','blur','resize','visibilitychange','cleanup']) {
    const {element,win,doc,actions,values,captures,cleanup}=gestures();
    const other={pointerId:2,clientX:410,clientY:140};
    element.emit('pointerdown',{clientY:170});
    element.emit('pointerdown',other);
    if(type==='cleanup')cleanup();
    else (type==='visibilitychange'?doc:win).emit(type,{clientY:170});
    win.emit('pointermove',{...other,clientY:194});
    win.emit('pointerup',other);
    assert.deepEqual(actions,[]);
    assert.deepEqual(values,[-1,0]);
    assert.equal(captures.size,0);
    cleanup();
  }
});
