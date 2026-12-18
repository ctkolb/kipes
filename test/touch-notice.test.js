'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const surface = require('./touch.test.js');

const phone = { navigator: { maxTouchPoints: 5, userAgent: 'Mobile Safari' } };

function notice(p) {
  const b = api.titleScreen();
  for (const row of [16, 17]) api.text(b, 2, row, ' '.repeat(76), 7);
  api.text(b, 25, 16, 'UNTESTED BROWSER - USE CHROME', 14);
  api.text(b, 30, 17, 'TAP OR PRESS ANY KEY', 15);
  p.picture(b);
}

test('9: touch capability and literal Chrome tokens decide the first title picture', () => {
  for (const options of [phone, { ontouchstart: null }, { navigator: { maxTouchPoints: 1 } },
    { ontouchstart: true, navigator: { maxTouchPoints: 0, userAgent: 'Chrome' } }]) notice(surface(options));
  for (const options of [{}, { navigator: {} }, { navigator: { maxTouchPoints: 0, userAgent: 'Safari' } },
    ...['Chrome/130', 'Mobile CriOS/140', 'Chrome/100 EdgA', 'SamsungBrowser Chrome/135'].map(
      userAgent => ({ navigator: { maxTouchPoints: 1, userAgent } }))]) {
    const p = surface(options);
    p.picture(api.titleScreen());
    p.cell(31, 11);
    assert.equal(p.flow.mode, 'playing');
  }
});

test('9: one dismissal consumes a tap or click, including on links, and never persists', () => {
  for (const dismiss of [p => p.cell(31, 11), p => p.cell(60, 22), p => p.click(60, 22)]) {
    const p = surface(phone);
    const before = p.bytes();
    p.tap(240, 180, 1, 251); p.tick(); notice(p);
    dismiss(p);
    p.picture(api.titleScreen());
    assert.deepEqual(p.opens, []);
    assert.equal(p.bytes(), before);
    p.cell(31, 15);
    assert.equal(p.flow.mode, 'about');
    p.cell(30, 10);
    p.picture(api.screenFor(p.flow));
    assert.equal(p.bytes(), before);
    notice(surface(phone, p.storage));
  }
});

test('9: dismissal swallows repeats until keyup and clears a pending tap', () => {
  for (const key of ['Enter', 'm', 'ArrowDown', 'F2']) {
    const p = surface(phone);
    const before = p.bytes();
    p.send('touchstart', 0, [3, 480, 352]);
    let count = 0;
    for (const repeat of [false, true]) {
      p.events.keydown({ key, repeat, preventDefault() { count++; } });
      p.tick();
    }
    assert.equal(count, 2);
    p.send('touchend', 60, [3, 480, 352]);
    assert.deepEqual(p.opens, []);
    p.picture(api.titleScreen());
    assert.equal(p.bytes(), before);
    p.events.keyup({ key });
    p.key('Enter');
    assert.equal(p.flow.mode, 'playing');
  }
});
