'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const api = require('../src/game.js');

// v0.6.0 item 1: the player of these tests has seen the instructions.
const returning = (h) => { h.flow.firstPlay = null; return h; };

function checkText(b, x, y, str, colour) {
  for (const [i, ch] of [...str].entries()) {
    assert.deepEqual(api.get(b, x + i, y), { code: ch.charCodeAt(0), attr: colour }, ch + ' at ' + (x + i) + ',' + y);
  }
}

test('Kipes title, five selections and profile footer fit with or without TOP', () => {
  assert.match(fs.readFileSync(require.resolve('../index.html'), 'utf8'), /<title>Kipes<\/title>/);
  const labels = ['START GAME', 'DIFFICULTY', 'SETTINGS', 'HIGH SCORES', 'ABOUT'];
  const f = api.createFlow(1);
  for (let cursor = 0; cursor < labels.length; cursor++) {
    if (cursor === 1) f.scores.push({ name: 'ABC', score: 500, level: 1, skill: 1 });
    const b = api.screenFor(f);
    checkText(b, 35, 3, 'K I P E S', 14);
    for (const [i, label] of labels.entries()) {
      checkText(b, 31, 11 + i, label, i === cursor ? 15 : 7);
      checkText(b, 29, 11 + i, i === cursor ? '\x10' : ' ', i === cursor ? 14 : 7);
    }
    if (cursor) checkText(b, 3, 22, 'TOP 000500 ABC', 11);
    else checkText(b, 3, 22, '   ', 7);
    checkText(b, 52, 22, 'V' + api.VERSION, 8);
    checkText(b, 58, 22, '  ', 7);
    checkText(b, 60, 22, 'GITHUB.COM/CTKOLB', 11);
    checkText(b, 77, 22, ' ', 7);
    api.flowStep(f, { menuY: 1 });
  }
});

test('About has exactly the approved text, colours and drawable cells', () => {
  const b = api.aboutScreen();
  for (const code of new Set(b.codes)) assert.ok(api.hasGlyph(code));
  const expected = api.createBuffer();
  api.fill(expected, 32, 7);
  api.box(expected, 1, 1, 78, 23, 11);
  api.text(expected, 35, 3, 'A B O U T', 14);
  api.text(expected, 23, 9, 'KIPES IS INSPIRED OUT OF NOSTALGIA', 7);
  api.text(expected, 22, 10, 'FOR A 1982 GAME WITH A SIMILAR NAME.', 7);
  api.text(expected, 20, 13, 'IT STARTED AS A TEST PROJECT FOR ', 7);
  api.text(expected, 53, 13, 'ACODER', 11);
  api.text(expected, 59, 13, '.', 7);
  api.text(expected, 29, 20, 'PRESS ENTER TO RETURN', 15);
  assert.deepEqual(b, expected);
});

test('About idles and returns to the title on Enter or Escape without changing the selection or saves', () => {
  for (const key of ['enter', 'escape']) {
    const f = api.createFlow(8);
    f.scores.push({ name: 'ABC', score: 500, level: 1, skill: 1 });
    api.flowStep(f, { menuY: -1 });
    const title = JSON.stringify(f);
    api.flowStep(f, { enter: true });
    assert.equal(f.mode, 'about');
    assert.deepEqual(f.events, ['menu']);
    api.flowStep(f, {});
    assert.deepEqual(f.events, []);
    const clone = JSON.parse(JSON.stringify(f));
    api.flowStep(f, { menuY: 1, menuX: 1, fire: true, pause: true });
    assert.deepEqual(f, clone);
    for (const flow of [f, clone]) api.flowStep(flow, { [key]: true });
    assert.deepEqual(f, clone);
    assert.equal(JSON.stringify(f), title);
  }
});

test('Only clicks inside the visible link open its exact destination once at each scale', () => {
  const events = {};
  const opens = [];
  const storage = {};
  const listen = (name, fn) => { events[name] = fn; };
  const canvas = {
    style: {}, addEventListener: listen, getContext: () => ({ putImageData() {} }),
  };
  const win = {
    innerWidth: 640, innerHeight: 400, devicePixelRatio: 1,
    document: { body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas, cookie: '' },
    localStorage: { getItem: (k) => storage[k] ?? null, setItem: (k, v) => { storage[k] = v; } },
    ImageData: class {}, addEventListener: listen,
    requestAnimationFrame(fn) { events.frame = fn; },
    open(...args) { opens.push(args); return null; },
  };
  const { flow, keys } = returning(api.boot(win, { seed: 42 }));
  const snapshot = () => JSON.stringify([flow, keys, storage, win.document.cookie]);
  let now = 0;
  events.frame(now);
  function key(key) {
    events.keydown({ key });
    events.keyup({ key });
    events.frame(now += 34);
  }
  function click(event, url) {
    const before = snapshot();
    events.click(event);
    assert.equal(snapshot(), before);
    assert.deepEqual(opens.splice(0), url ? [[url, '_blank', 'noopener']] : []);
  }
  for (const [scale, dpr] of [[1, 1], [2, 1], [3, 1.5]]) {
    win.devicePixelRatio = dpr;
    win.innerWidth = 640 * scale / dpr;
    win.innerHeight = 400 * scale / dpr;
    events.resize();
    assert.equal(canvas.width, 640 * scale);
    const pixel = (x, y, url) => click({ offsetX: x / dpr, offsetY: y / dpr }, url);
    function region(x, y, length, url) {
      const left = x * 8 * scale;
      const right = (x + length) * 8 * scale;
      const top = y * 16 * scale;
      const bottom = (y + 1) * 16 * scale;
      pixel(left, top, url);
      pixel(right - 1, bottom - 1, url);
      pixel(left - 1, top);
      pixel(right, top);
      pixel(left, top - 1);
      pixel(left, bottom);
      for (const bad of [undefined, NaN, Infinity, -Infinity, '0']) {
        click({ offsetX: bad, offsetY: top / dpr });
        click({ offsetX: left / dpr, offsetY: bad });
      }
      click(null);
    }
    assert.equal(flow.mode, 'title');
    region(60, 22, 17, 'https://github.com/ctkolb');
    pixel(53 * 8 * scale, 13 * 16 * scale);
    if (flow.cursor === 0) key('ArrowUp');
    key('Enter');
    assert.equal(flow.mode, 'about');
    events.blur();
    region(53, 13, 6, 'https://github.com/ctkolb/acoder/');
    pixel(60 * 8 * scale, 22 * 16 * scale);
    key('Escape');
  }
  key('ArrowDown');
  key('Enter');
  assert.equal(flow.mode, 'playing');
  click({ offsetX: 960, offsetY: 704 });
  click({ offsetX: 848, offsetY: 416 });
  assert.deepEqual(opens, []);
});
