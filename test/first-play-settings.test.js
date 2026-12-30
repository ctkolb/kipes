'use strict';

// v0.6.0 items 3 and 4 (D-18): the HOW TO PLAY row of SETTINGS, from the main menu and from the pause
// menu, on the desktop and touch layouts.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');
const page = require('./touch-baseline.test.js');
const touchPage = require('./touch.test.js');

const HALF = api.RULES.tickHz / 2;
const HOW_ROW = 6 + api.SFX.length;
const BACK_ROW = HOW_ROW + 1;

const rowText = (b, y) => String.fromCharCode(...b.codes.slice(y * b.cols, (y + 1) * b.cols));
const json = (v) => JSON.stringify(v);

function settingsFlow(via) {
  const f = api.createFlow(5);
  f.firstPlay = { reminder: true };
  const press = (input, times) => { for (let i = 0; i < (times || 1); i++) api.flowStep(f, input); return f; };
  if (via === 'paused') {
    f.settings.seen = true;
    press({ enter: true });
    press({ pause: true });
    press({ menuY: 1 });
    f.settings.seen = false;
  } else {
    press({ menuY: 1 }, 2);
  }
  press({ enter: true });
  assert.equal(f.mode, 'settings');
  return { f, press };
}

test('3: HOW TO PLAY is on row 22 and BACK on row 23, both selectable, after the sound effects', () => {
  const b = api.settingsScreen(api.defaultSettings(), HOW_ROW);
  assert.match(rowText(b, 21), /POWER-UP/);
  assert.equal(rowText(b, 22).indexOf('HOW TO PLAY'), 22);
  assert.equal(api.get(b, 20, 22).code, 0x10);
  assert.equal(api.get(b, 22, 22).attr, api.attr(15, 0));
  assert.equal(rowText(b, 23).indexOf('BACK'), 22);
  const back = api.settingsScreen(api.defaultSettings(), BACK_ROW);
  assert.equal(api.get(back, 20, 23).code, 0x10);
  assert.equal(api.get(back, 22, 22).attr, api.attr(7, 0));
});

test('3: from the main menu and from pause, the row opens the instructions and leaving returns to it', () => {
  for (const via of ['title', 'paused']) {
    const { f, press } = settingsFlow(via);
    press({ menuY: 1 }, HOW_ROW);
    const settings = json(f.settings);
    press({ menuX: 1 });
    press({ menuX: -1 });
    assert.deepEqual([f.mode, f.cursor, json(f.settings)], ['settings', HOW_ROW, settings], 'left and right do nothing');
    const game = json([f.game, f.rng]);
    press({ enter: true });
    assert.equal(f.mode, 'howto', via);
    assert.deepEqual(f.events, ['menu']);
    press({ dx: 1, fire: true, escape: true, pause: true, menuY: 1 });
    assert.equal(f.mode, 'howto', 'only going on leaves');
    press({ enter: true });
    assert.deepEqual([f.mode, f.cursor, f.back, f.settings.seen], ['settings', HOW_ROW, via, true], 'no reminder');
    assert.deepEqual(f.events, ['menu']);
    assert.equal(json([f.game, f.rng]), game, 'the game did not move');
    press({ escape: true });
    assert.equal(f.mode, via);
    assert.equal(f.cursor, via === 'title' ? 2 : 1);
  }
});

test('4: a new player who read them from SETTINGS is not shown them again', () => {
  const { f, press } = settingsFlow('title');
  press({ menuY: 1 }, HOW_ROW);
  press({ enter: true }, 2);
  press({ escape: true });
  press({ menuY: -1 }, 2);
  press({ enter: true });
  assert.equal(f.mode, 'playing');
});

// ---- desktop page ----

const shows = (p, mode) => p.picture(api.screenFor(p.flow, { cols: 80, rows: 25 }), 1) || assert.equal(p.flow.mode, mode);

test('3, 2: a mouse click opens the instructions from row 22; after half a second a click returns there', () => {
  const p = page({ firstPlay: true });
  const rest = (n) => { for (let i = 0; i < n; i++) p.tick(); };
  const click = (x, y) => { p.click(x, y); p.tick(); };
  click(31, 13);
  assert.equal(p.flow.mode, 'settings');
  click(25, 22);
  assert.equal(p.flow.mode, 'howto');
  const help = api.createFlow(1);
  help.mode = 'intro';
  p.picture(api.screenFor(help), 1);
  click(25, 22);
  assert.equal(p.flow.mode, 'howto', 'a double click does not skip it');
  rest(HALF);
  click(40, 12);
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', HOW_ROW]);
  shows(p, 'settings');
  assert.equal(p.storage.mazearcade_settings, 'v1.1.0.1.3.2047..H1');
  click(25, 23);
  assert.equal(p.flow.mode, 'title', 'BACK is on row 23');
});

test('3: a key held or pressed on the instructions from SETTINGS does nothing on the settings screen', () => {
  const p = page({ firstPlay: true });
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter']) p.key(key);
  assert.equal(p.flow.mode, 'howto');
  for (let i = 0; i < HALF; i++) p.tick();
  p.events.keydown({ key: 'ArrowUp', preventDefault() {} });
  p.tick();
  p.events.keydown({ key: 'ArrowUp', repeat: true, preventDefault() {} });
  p.tick();
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', HOW_ROW]);
  p.events.keyup({ key: 'ArrowUp' });
  p.key('ArrowUp');
  assert.equal(p.flow.cursor, HOW_ROW - 1);
});

// ---- touch page ----

test('3: on the touch SETTINGS screen the row sits just above BACK and opens the touch instructions', () => {
  const p = touchPage({ firstPlay: true, navigator: { maxTouchPoints: 1, userAgent: 'Chrome/140' } });
  let n = 0;
  const tick = () => { p.events.frame(Math.ceil(++n * 1000 / 30)); };
  const key = (name) => {
    p.events.keydown({ key: name, preventDefault() {} });
    p.events.keyup({ key: name });
    tick();
  };
  // The 40 by 12 menu at double size over a black strip.
  const picture = (b) => {
    const want = api.rasterize(api.createBuffer(), 1);
    want.data.set(api.rasterize(b, 2).data);
    return want.data;
  };
  const rowShows = (y, str, fg) => {
    const want = picture((() => { const b = api.createBuffer(40, 12); api.text(b, 2, y, str, fg); return b; })());
    const from = y * 32 * 640 * 4;
    const left = 2 * 16 * 4;
    for (let line = 0; line < 32; line++) {
      const at = from + line * 640 * 4 + left;
      assert.ok(Buffer.from(p.canvas.data.subarray(at, at + str.length * 16 * 4)).equals(
        Buffer.from(want.subarray(at, at + str.length * 16 * 4))), str + ' line ' + line);
    }
  };
  for (const name of ['ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp', 'ArrowUp']) key(name);
  assert.equal(p.flow.cursor, HOW_ROW);
  rowShows(9, 'HOW TO PLAY', 15);
  rowShows(10, 'BACK', 7);
  key('ArrowDown');
  rowShows(9, 'HOW TO PLAY', 7);
  rowShows(10, 'BACK', 15);
  key('ArrowUp');
  key('Enter');
  assert.equal(p.flow.mode, 'howto');
  const help = api.createFlow(1);
  help.mode = 'intro';
  const shown = Buffer.from(p.canvas.data);
  for (let i = 0; i < HALF; i++) tick();
  const now = Math.ceil(n * 1000 / 30);
  p.send('touchstart', now, [1, 300, 200]);
  p.send('touchend', now + 100, [1, 300, 200]);
  tick();
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', HOW_ROW]);
  rowShows(9, 'HOW TO PLAY', 15);
  // The same picture a new player's first START GAME draws.
  const q = touchPage({ firstPlay: true, navigator: { maxTouchPoints: 1, userAgent: 'Chrome/140' } });
  q.key('Enter');
  assert.equal(q.flow.mode, 'intro');
  assert.ok(shown.equals(Buffer.from(q.canvas.data)));
});
