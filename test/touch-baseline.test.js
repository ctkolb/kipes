'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');

// Shared page fixture. Keep a live reference to the actual rendered pixels.
// v0.6.0 item 1: the player of these tests has seen the instructions, unless options.firstPlay asks
// for the page as a new player finds it.
function page({ firstPlay = false, ...options } = {}, storage = {}) {
  const events = {}, listeners = {}, opens = [], writes = [];
  const canvas = {
    style: {},
    getBoundingClientRect: () => ({ left: 17, top: 23 }),
    addEventListener(name, fn, opts) { listeners[name] = opts; events[name] = fn; },
    getContext: () => ({ putImageData(img) { canvas.data = img.data; } }),
  };
  const win = {
    innerWidth: 640, innerHeight: 400, devicePixelRatio: 1,
    document: { body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas, cookie: '' },
    localStorage: { getItem: k => storage[k] ?? null, setItem(k, v) { storage[k] = v; writes.push(k); } },
    ImageData: class { constructor(data) { this.data = data; } },
    addEventListener(name, fn) { events[name] = fn; },
    requestAnimationFrame(fn) { events.frame = fn; },
    open(...args) { opens.push(args); },
    ...options,
  };
  const live = api.boot(win, { seed: 42 });
  if (!firstPlay) live.flow.firstPlay = null;
  let ticks = 0;
  events.frame(0);
  function tick() { events.frame(Math.ceil(++ticks * 1000 / 30)); }
  // The time of the last tick's frame, for events that carry one.
  const now = () => Math.ceil(ticks * 1000 / 30);
  function key(key) { events.keydown({ key }); events.keyup({ key }); tick(); }
  function click(x, y, extra) { events.click({ offsetX: x * 8, offsetY: y * 16, ...extra }); }
  function bytes() { return JSON.stringify([storage, win.document.cookie, writes]); }
  function picture(buffer, scale = 1) {
    assert.ok(Buffer.from(canvas.data).equals(Buffer.from(api.rasterize(buffer, scale).data)), live.flow.mode);
  }
  return { ...live, events, listeners, opens, writes, storage, win, canvas, tick, now, key, click, bytes, picture };
}

module.exports = page;

if (require.main === module) {
  test('5–7, 10: held vectors combine before clamping and Space repeats until released', () => {
    const keys = api.createKeys();
    for (const key of ['ArrowRight', 'PageUp', 'ArrowLeft', ' ']) api.pressKey(keys, { key });
    function sample() {
      const { dx, dy, fire } = api.sampleInput(keys);
      return [dx, dy, fire];
    }
    assert.deepEqual(sample(), [1, -1, true]);
    assert.deepEqual(sample(), [1, -1, true]);
    for (const key of ['PageUp', ' ']) api.releaseKey(keys, { key });
    assert.deepEqual(sample(), [0, 0, false]);
  });

  test('7–8, 10–11: desktop menus, links, pause bounds, entry and ordinary pictures', () => {
    const { flow, click, key, tick, opens, picture, storage } = page();
    // v0.5.0 item 10: lighting is on by default; this test compares the unlit picture.
    flow.settings.lighting = false;
    const check = mode => { assert.equal(flow.mode, mode); picture(api.screenFor(flow)); };
    check('title');
    // v0.5.0 item 20: a click on a menu row now acts (menu-mouse.test), so this one is above the rows.
    click(31, 9); tick(); check('title');
    click(60, 22);
    key('ArrowUp'); key('Enter'); check('about');
    click(58, 13);
    assert.deepEqual(opens, ['ctkolb', 'ctkolb/acoder/'].map(path => ['https://github.com/' + path, '_blank', 'noopener']));
    key('Escape'); key('ArrowDown'); key('Enter'); check('playing');
    for (const x of [0, 71, 79]) { click(x, 0); tick(); check('playing'); }
    click(72, 0); tick(); check('paused');
    flow.game.score = 50;
    key('ArrowUp'); key('Enter'); check('entry');
    key('a'); key('2'); key('Backspace'); check('entry');
    key('Enter'); check('gameover');
    assert.equal(flow.scores[0].name, 'A');
    assert.deepEqual(api.decodeScores(storage.mazearcade_scores), flow.scores);
    key('Enter'); check('title');
  });
}
