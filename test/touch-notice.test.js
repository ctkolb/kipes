'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const surface = require('./touch.test.js');

const phone = { navigator: { maxTouchPoints: 5, userAgent: 'Mobile Safari' } };

const title = require('./phone-layout.test.js');
function notice(p) { title(p, true); }

test('9: touch capability and literal Chrome tokens decide the first title picture', () => {
  for (const options of [phone, { ontouchstart: null }, { navigator: { maxTouchPoints: 1 } },
    { ontouchstart: true, navigator: { maxTouchPoints: 0, userAgent: 'Chrome' } }]) notice(surface(options));
  for (const options of [{}, { navigator: {} }, { navigator: { maxTouchPoints: 0, userAgent: 'Safari' } },
    ...['Chrome/130', 'Mobile CriOS/140', 'Chrome/100 EdgA', 'SamsungBrowser Chrome/135'].map(
      userAgent => ({ navigator: { maxTouchPoints: 1, userAgent } }))]) {
    const p = surface(options);
    if (options.navigator && options.navigator.maxTouchPoints) {
      title(p);
      p.cell(10, 2, 2);
    } else {
      p.picture(api.titleScreen());
      p.cell(31, 11);
    }
    assert.equal(p.flow.mode, 'playing');
  }
});

test('9: one dismissal consumes a tap or click, including on links, and never persists', () => {
  for (const dismiss of [p => p.cell(10, 2, 2), p => p.cell(22, 11, 2), p => p.click(44, 22)]) {
    const p = surface(phone);
    const before = p.bytes();
    p.tap(240, 180, 1, 251); p.tick(); notice(p);
    dismiss(p);
    title(p);
    assert.deepEqual(p.opens, []);
    assert.equal(p.bytes(), before);
    p.cell(10, 6, 2);
    assert.equal(p.flow.mode, 'about');
    p.cell(30, 10);
    title(p);
    assert.equal(p.bytes(), before);
    notice(surface(phone, p.storage));
  }
});

test('9: dismissal swallows repeats until keyup and clears a pending tap', () => {
  for (const key of ['Enter', 'm', 'ArrowDown', 'F2']) {
    const p = surface(phone);
    const before = p.bytes();
    p.send('touchstart', 0, [3, 448, 352]);
    let count = 0;
    for (const repeat of [false, true]) {
      p.events.keydown({ key, repeat, preventDefault() { count++; } });
      p.tick();
    }
    assert.equal(count, 2);
    p.send('touchend', 60, [3, 448, 352]);
    assert.deepEqual(p.opens, []);
    title(p);
    assert.equal(p.bytes(), before);
    p.events.keyup({ key });
    p.key('Enter');
    assert.equal(p.flow.mode, 'playing');
  }
});
