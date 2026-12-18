'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const page = require('./touch-baseline.test.js');

function device(innerWidth, innerHeight) {
  const p = page({ innerWidth, innerHeight, devicePixelRatio: 3,
    navigator: { maxTouchPoints: 5, userAgent: 'iPhone CriOS/140 Mobile' } });
  function send(type, timeStamp, ...points) {
    // TouchList supports indexed access even when it has no iterator.
    const changedTouches = { length: points.length, item(i) { return this[i] ?? null; } };
    points.forEach(([identifier, x, y], i) => {
      changedTouches[i] = { identifier, clientX: x + 17, clientY: y + 23 };
    });
    let prevented = false;
    p.events[type]({ type, timeStamp, changedTouches, cancelable: true,
      preventDefault() { prevented = true; } });
    assert.ok(prevented);
  }
  function tap(x, y) {
    const point = [0, x, y];
    send('touchstart', 10, point);
    send('touchend', 110, point);
  }
  return { ...p, send, tap };
}

test('8: indexed TouchList opens the profile on release and starts play without a click', () => {
  for (const [width, height, scale] of [[440, 900, 2], [900, 440, 3]]) {
    const p = device(width, height);
    p.tap(65 * 8 * scale / 3, 22.5 * 16 * scale / 3);
    assert.deepEqual(p.opens, [['https://github.com/ctkolb', '_blank', 'noopener']]);
    p.tap(35 * 8 * scale / 3, 11.5 * 16 * scale / 3);
    p.tick();
    assert.equal(p.flow.mode, 'playing');
  }
});

test('5–7: indexed TouchList tracks both contacts, cancellation and HUD pause', () => {
  const p = device(900, 440), k = device(900, 440);
  p.key('Enter'); k.key('Enter');
  p.send('touchstart', 0, [0, 100, 100], [1, 200, 100]);
  p.send('touchmove', 20, [0, 130, 100]);
  p.send('touchend', 50, [1, 200, 100]);
  k.events.keydown({ key: 'ArrowRight' });
  k.events.keydown({ key: ' ' });
  p.tick(); k.tick();
  assert.deepEqual(p.flow.game, k.flow.game);
  assert.ok(p.flow.events.includes('fire'));
  p.send('touchcancel', 60, [0, 130, 100]);
  k.events.keyup({ key: 'ArrowRight' });
  k.events.keyup({ key: ' ' });
  p.tick(); k.tick();
  assert.deepEqual(p.flow.game, k.flow.game);
  p.tap(100, 3);
  p.tick();
  assert.equal(p.flow.mode, 'paused');
});
