'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const page = require('./touch-baseline.test.js');

function surface(options, storage) {
  const p = page(options, storage);
  function send(type, timeStamp, ...points) {
    const changedTouches = points.map(([identifier, x, y]) => ({ identifier, clientX: x + 17, clientY: y + 23 }));
    let prevented = 0;
    p.events[type]({ type, changedTouches, timeStamp, cancelable: true, preventDefault() { prevented++; } });
    assert.equal(prevented, 1);
  }
  // v0.6.0 item 7: a tap carries the frame clock's time, as a browser's does.
  function tap(x, y, id = 1, duration = 100) {
    const at = p.now();
    send('touchstart', at, [id, x, y]);
    send('touchend', at + duration, [id, x, y]);
  }
  function cell(x, y, scale = 1) {
    tap((x + 0.5) * 8 * scale, (y + 0.5) * 16 * scale);
    p.tick();
  }
  return { ...p, send, tap, cell };
}
module.exports = surface;

function playing(options) {
  const p = surface(options);
  p.key('Enter');
  return p;
}

if (require.main === module) {
  test('5–6, 10: held directions and second-finger shots match held keys at each tick', () => {
    const p = playing(), k = playing();
    function compare(dx, dy, key) {
      p.send('touchstart', 0, [8, 100, 100]);
      p.send('touchmove', 1, [8, 100 + dx, 100 + dy]);
      if (key) k.events.keydown({ key });
      for (let i = 0; i < 4; i++) {
        p.tick(); k.tick();
        assert.deepEqual(p.flow.game, k.flow.game);
      }
      if (key) k.events.keyup({ key });
      p.send('touchcancel', 2, [8, 100 + dx, 100 + dy]);
    }
    compare(11.99, 0);
    compare(12, 0, 'ArrowRight');
    compare(15, 8.65, 'ArrowRight');
    compare(15, 8.67, 'PageDown');
    compare(0, 15, 'ArrowDown');
    compare(-12, 12, 'End');
    compare(-12, 0, 'ArrowLeft');
    compare(-12, -12, 'Home');
    compare(0, -12, 'ArrowUp');
    compare(12, -12, 'PageUp');
    compare(0, 0);
    p.send('touchstart', 9, [8, 100, 100]);
    p.send('touchmove', 10, [8, 115, 100]);
    p.tap(200, 120); p.tap(200, 120);
    for (const key of ['ArrowRight', ' ']) k.events.keydown({ key });
    for (let i = 0; i < 2; i++) {
      p.tick(); k.tick(); assert.deepEqual(p.flow.game, k.flow.game);
    }
    k.events.keyup({ key: ' ' });
    p.send('touchstart', 15, [2, 90, 80], [3, 90, 80]);
    p.send('touchmove', 16, [2, 60, 80], [8, 115, 100]);
    p.send('touchend', 17, [3, 90, 80], [8, 115, 100]);
    k.events.keyup({ key: 'ArrowRight' });
    p.send('touchmove', 18, [2, 50, 80]);
    p.tick(); k.tick(); assert.deepEqual(p.flow.game, k.flow.game);
    p.send('touchstart', 20, [4, 50, 80]);
    p.send('touchmove', 21, [4, -50, 80]);
    p.events.keydown({ key: 'ArrowRight' });
    p.tick(); k.tick(); assert.deepEqual(p.flow.game, k.flow.game);
    p.send('touchcancel', 22, [4, -50, 80]);
    k.events.keydown({ key: 'ArrowRight' });
    p.tick(); k.tick(); assert.deepEqual(p.flow.game, k.flow.game);
  });

  test('6: tap duration, release, excursion and cancellation boundaries', () => {
    const p = playing(), k = playing();
    const before = p.bytes();
    p.tap(80, 80, 1, 251);
    for (const end of [[1, NaN, 80], [1, 80, Infinity], [1, 80, 15], [1, -1, 80]]) {
      p.send('touchstart', 0, [1, end[1] === -1 ? 1 : 80, end[2] === 15 ? 17 : 80]);
      p.send('touchend', 20, end);
    }
    p.send('touchstart', 0, [1, 80, 80]);
    p.send('touchmove', 1, [1, 80, 92]);
    p.send('touchmove', 1.5, [1, 80, 80]);
    p.send('touchend', 2, [1, 80, 80]);
    p.send('touchstart', 0, [1, 80, 80]);
    p.send('touchcancel', 1, [1, 80, 80]);
    p.send('touchend', 2, [1, 80, 80]);
    p.tick(); k.tick(); assert.deepEqual(p.flow, k.flow);
    assert.equal(p.bytes(), before);
    p.send('touchstart', 0, [1, 80, 80]);
    p.send('touchend', 20, [1, 92, 80]);
    p.tick(); k.tick(); assert.deepEqual(p.flow, k.flow);
    assert.ok(!p.flow.events.includes('fire'));
    assert.equal(p.bytes(), before);
    p.send('touchstart', 0, [1, 80, 80]);
    p.send('touchend', 250, [1, 91.9, 80]);
    k.events.keydown({ key: ' ' });
    p.tick(); k.tick(); assert.deepEqual(p.flow, k.flow);
    assert.ok(p.flow.events.includes('fire'));
    k.events.keyup({ key: ' ' });
    p.tick(); k.tick(); assert.deepEqual(p.flow, k.flow);
  });

  test('7, 10: full HUD pauses even without hint, resume and resets discard stale input', () => {
    for (const [innerWidth, innerHeight, row] of [[640, 400, 12], [320, 192, 5]]) {
      const p = playing({ innerWidth, innerHeight });
      const k = playing({ innerWidth, innerHeight });
      p.send('touchstart', 0, [5, 100, 100]);
      p.send('touchmove', 1, [5, 120, 100]);
      p.tap(4, 5); p.tick(); k.key('p');
      assert.deepEqual(p.flow, k.flow);
      p.send('touchend', 3, [5, 100, 100]);
      p.cell(20 + (innerWidth === 640 ? 20 : 0), row); k.key('Enter');
      assert.deepEqual(p.flow, k.flow);
      for (const reset of ['resize', 'blur']) {
        p.send('touchstart', 0, [5, 100, 100]);
        p.send('touchmove', 1, [5, 120, 100]);
        p.tap(80, 80);
        p.events[reset](); k.events[reset]();
        if (reset === 'blur') { p.key('Enter'); k.key('Enter'); }
        p.tick(); k.tick(); assert.deepEqual(p.flow, k.flow);
      }
    }
  });

  test('10–11: nonpassive surface listeners and touch context menus only', () => {
    const p = playing();
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      assert.equal(p.listeners[type].passive, false);
      p.events[type]({ type, changedTouches: [], cancelable: false });
    }
    let count = 0;
    const preventDefault = () => count++;
    p.events.contextmenu({ pointerType: 'touch', preventDefault });
    p.send('touchstart', 0, [1, 80, 80]);
    p.events.contextmenu({ preventDefault });
    p.events.contextmenu({ pointerType: 'mouse', preventDefault });
    p.send('touchend', 1, [1, 80, 80]);
    p.events.contextmenu({ preventDefault });
    assert.equal(count, 2);
  });
}
