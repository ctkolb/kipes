'use strict';

// v0.6.0, brief amendment 1: the SETTINGS rows in their new order, and the SOUND EFFECTS screen, on the
// desktop and touch layouts.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');
const page = require('./touch-baseline.test.js');
const touchPage = require('./touch.test.js');

const HOW = 0, DIFFICULTY = 1, EFFECTS = 5, BACK = 8;
const SWITCHES = api.SFX.length;
const VIEW = { cols: 80, rows: 25 };
const EFFECT_LABELS = ['SHOT FIRED', 'HUNTER DESTROYED', 'HIVE HIT', 'HIVE DESTROYED', 'HUNTER SPAWNS',
  'HUNTER ALERT', 'LIFE LOST', 'LEVEL CLEAR', 'GAME OVER', 'HIGH SCORE', 'MENU AND PAUSE', 'HUNTER FIRES',
  'POWER-UP'];
const PHONE = { navigator: { maxTouchPoints: 1, userAgent: 'Chrome/140' } };

const json = (v) => JSON.stringify(v);
const rowText = (b, y) => String.fromCharCode(...b.codes.slice(y * b.cols, (y + 1) * b.cols));
// What a row shows between the sides of the frame.
const inside = (b, y) => rowText(b, y).slice(2, 78).trim();
const FOOTER = 'W/S OR UP/DOWN SELECT   A/D OR LEFT/RIGHT CHANGE   ESC GOES BACK';

function settingsFlow(via) {
  const f = api.createFlow(5);
  const press = (input, times) => { for (let i = 0; i < (times === undefined ? 1 : times); i++) api.flowStep(f, input); return f; };
  if (via === 'paused') {
    press({ enter: true });
    press({ pause: true });
    press({ menuY: 1 });
  } else {
    press({ menuY: 1 }, 2);
  }
  press({ enter: true });
  assert.equal(f.mode, 'settings', via);
  return { f, press };
}

test('A1: SETTINGS has its rows on the brief’s lines, from the title and from pause, with the cursor on HOW TO PLAY', () => {
  for (const via of ['title', 'paused']) {
    const { f } = settingsFlow(via);
    assert.equal(f.cursor, HOW, via);
    const b = api.screenFor(f, VIEW);
    assert.match(rowText(b, 2), /S E T T I N G S/);
    const rows = { 4: 'HOW TO PLAY', 6: 'DIFFICULTY', 7: 'FONT SIZE', 8: 'SOUND', 9: 'VOLUME', 10: 'SOUND EFFECTS', 11: 'SCROLL', 12: 'LIGHTING', 14: 'BACK' };
    for (let y = 3; y <= 22; y++) {
      if (rows[y] === undefined) assert.equal(inside(b, y), '', via + ' row ' + y + ' is empty');
      else assert.equal(rowText(b, y).indexOf(rows[y]), 22, via + ' row ' + y);
    }
    assert.equal(inside(b, 4), '► HOW TO PLAY'.replace('►', String.fromCharCode(0x10)));
    assert.equal(inside(b, 10), 'SOUND EFFECTS', 'no value and no side heading');
    assert.equal(rowText(b, 6).indexOf('FROM THE NEXT GAME'), via === 'paused' ? 58 : -1);
    assert.equal(rowText(b, 7).indexOf('VIEW 80 BY 25'), 58);
    assert.equal(inside(b, 24), FOOTER);
    assert.equal(api.get(b, 22, 4).attr, api.attr(15, 0));
  }
});

test('A1: the cursor walks the rows in the order they are drawn and wraps; BACK and Esc leave', () => {
  const { f, press } = settingsFlow('title');
  const lines = [4, 6, 7, 8, 9, 10, 11, 12, 14];
  for (const [row, y] of lines.entries()) {
    assert.equal(f.cursor, row);
    assert.equal(api.get(api.screenFor(f, VIEW), 20, y).code, 0x10, 'row ' + row);
    press({ menuY: 1 });
  }
  assert.equal(f.cursor, HOW, 'down from BACK wraps');
  press({ menuY: -1 });
  assert.equal(f.cursor, BACK);
  press({ enter: true });
  assert.deepEqual([f.mode, f.cursor], ['title', 2]);
});

test('A2: Enter on SOUND EFFECTS opens its screen; left and right on that row do nothing', () => {
  const { f, press } = settingsFlow('title');
  press({ menuY: 1 }, EFFECTS);
  const before = json(f.settings);
  press({ menuX: 1 });
  press({ menuX: -1 });
  assert.deepEqual([f.mode, f.cursor, json(f.settings), f.events], ['settings', EFFECTS, before, []]);
  press({ enter: true });
  assert.deepEqual([f.mode, f.cursor, f.events], ['effects', 0, ['menu']]);
  assert.equal(json(f.settings), before);

  const b = api.screenFor(f, VIEW);
  assert.match(rowText(b, 2), /S O U N D {3}E F F E C T S/);
  assert.equal(rowText(b, 2).indexOf('S O U N D'), Math.floor((80 - 'S O U N D   E F F E C T S'.length) / 2));
  assert.equal(api.get(b, rowText(b, 2).indexOf('S O U N D'), 2).attr, api.attr(14, 0));
  EFFECT_LABELS.forEach((label, i) => {
    assert.equal(rowText(b, 4 + i).indexOf(label), 22, label);
    assert.equal(rowText(b, 4 + i).indexOf('ON', 44), 46, label);
  });
  assert.equal(rowText(b, 18).indexOf('BACK'), 22);
  for (const y of [3, 17, 19, 20, 21, 22]) assert.equal(inside(b, y), '', 'row ' + y);
  assert.equal(inside(b, 24), FOOTER);
  assert.equal(api.get(b, 20, 4).code, 0x10, 'the cursor starts on the first switch');
  assert.equal(api.get(b, 44, 4).code, 0x11);
});

test('A2: each switch changes with Enter, left and right and plays its sample when switched on', () => {
  const { f, press } = settingsFlow('title');
  press({ menuY: 1 }, EFFECTS);
  press({ enter: true });
  api.SFX.forEach((name, i) => {
    assert.equal(f.cursor, i);
    for (const input of [{ enter: true }, { menuX: 1 }, { menuX: -1 }]) {
      const was = f.settings.sfx[name];
      press(input);
      assert.equal(f.settings.sfx[name], !was, name + ' ' + json(input));
      assert.deepEqual(f.events, was ? [] : [name]);
    }
    assert.equal(f.settings.sfx[name], false);
    assert.equal(rowText(api.screenFor(f, VIEW), 4 + i).indexOf('OFF', 44), 46);
    press({ menuY: 1 });
  });
  assert.equal(f.cursor, SWITCHES, 'BACK follows the switches');
  const settings = json(f.settings);
  press({ menuX: 1 });
  press({ menuX: -1 });
  assert.deepEqual([f.mode, json(f.settings)], ['effects', settings], 'left and right do nothing on BACK');
  assert.equal(api.get(api.screenFor(f, VIEW), 20, 18).code, 0x10);
  press({ menuY: 1 });
  assert.equal(f.cursor, 0, 'the cursor wraps');
  press({ menuY: -1 });
  assert.equal(f.cursor, SWITCHES);
  // Saved settings keep their text format.
  assert.deepEqual(api.decodeSettings(api.encodeSettings(f.settings)).sfx, f.settings.sfx);
  assert.equal(api.encodeSettings(f.settings), 'v1.1.0.1.3.0..x3');
});

test('A2: BACK and Esc return to the SOUND EFFECTS row, and a paused game stays paused', () => {
  for (const via of ['title', 'paused']) {
    const { f, press } = settingsFlow(via);
    press({ menuY: 1 }, EFFECTS);
    const game = json([f.game, f.rng]);
    for (const leave of [() => press({ escape: true }), () => { press({ menuY: -1 }); press({ enter: true }); }]) {
      press({ enter: true });
      assert.equal(f.mode, 'effects');
      press({ dx: 1, fire: true, pause: true, zoom: 1 });
      assert.equal(f.mode, 'effects', 'only BACK and Esc leave');
      leave();
      assert.deepEqual([f.mode, f.cursor, f.back], ['settings', EFFECTS, via]);
      assert.deepEqual(f.events, ['menu']);
    }
    assert.equal(json([f.game, f.rng]), game, 'the game did not move');
    press({ escape: true });
    assert.deepEqual([f.mode, f.cursor], via === 'title' ? ['title', 2] : ['paused', 1]);
  }
});

// ---- desktop page ----

test('A1, A2: the mouse works the drawn rows of both screens and no empty line', () => {
  const p = page();
  const click = (x, y) => { p.click(x, y); p.tick(); };
  const point = (x, y) => { p.events.pointermove({ pointerType: 'mouse', offsetX: x * 8 + 1, offsetY: y * 16 + 1, buttons: 0 }); p.tick(); };
  const shows = (mode) => { assert.equal(p.flow.mode, mode); p.picture(api.screenFor(p.flow, VIEW), 1); };
  click(31, 13);
  shows('settings');
  for (const [row, y] of [4, 6, 7, 8, 9, 10, 11, 12, 14].entries()) {
    point(30, y);
    assert.equal(p.flow.cursor, row, 'line ' + y);
  }
  point(30, 6);
  for (const y of [3, 5, 13, 15, 22, 23]) {
    point(30, y);
    assert.equal(p.flow.cursor, DIFFICULTY, 'line ' + y);
    click(30, y);
    assert.deepEqual([p.flow.mode, p.flow.settings.skill], ['settings', 1], 'line ' + y);
  }
  click(30, 10);
  shows('effects');
  point(30, 16);
  assert.equal(p.flow.cursor, SWITCHES - 1);
  click(30, 4);
  assert.equal(p.flow.settings.sfx.fire, false);
  assert.equal(p.storage.mazearcade_settings, 'v1.1.0.1.3.2046.');
  shows('effects');
  click(30, 17);
  click(30, 3);
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['effects', 0]);
  click(30, 18);
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', EFFECTS]);
  shows('settings');
});

test('A2: the keyboard reaches the SOUND EFFECTS screen and Esc comes back', () => {
  const p = page();
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter']) p.key(key);
  for (let i = 0; i < EFFECTS; i++) p.key('ArrowDown');
  p.key('Enter');
  assert.equal(p.flow.mode, 'effects');
  p.picture(api.screenFor(p.flow, VIEW), 1);
  p.key('Escape');
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', EFFECTS]);
});

// ---- touch page ----

// The 40 by 12 menu at double size over a black strip.
function phoneShows(p, lines, cursor, title) {
  const b = api.createBuffer(40, 12);
  api.text(b, Math.floor((40 - title.length) / 2), 0, title, 14);
  lines.forEach(([label, value], i) => {
    const y = i + 1;
    const on = i === cursor;
    if (on) api.put(b, 0, y, 0x10, 14);
    api.text(b, 2, y, label, on ? 15 : 7);
    if (value === undefined) return;
    if (on) {
      api.put(b, 22, y, 0x11, 14);
      api.put(b, 25 + value.length, y, 0x10, 14);
    }
    api.text(b, 24, y, value, on ? 15 : value === 'OFF' ? 8 : 10);
  });
  const hint = 'UP DOWN SELECT  LEFT RIGHT CHANGE  ESC';
  api.text(b, Math.floor((40 - hint.length) / 2), 11, hint, 8);
  const want = api.rasterize(api.createBuffer(), 1);
  want.data.set(api.rasterize(b, 2).data);
  assert.ok(Buffer.from(p.canvas.data).equals(Buffer.from(want.data)), title + ' cursor ' + cursor);
}

test('A3: the touch SETTINGS screen has the same order without empty rows, and its own effects screen', () => {
  const p = touchPage(PHONE);
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter']) p.key(key);
  const rows = [['HOW TO PLAY'], ['DIFFICULTY', 'NORMAL'], ['FONT SIZE', 'AUTO'], ['SOUND', 'ON'], ['VOLUME', '3'], ['SOUND EFFECTS'], ['SCROLL', 'SMOOTH'], ['BACK']];
  assert.equal(p.flow.cursor, HOW);
  phoneShows(p, rows, 0, 'SETTINGS');
  for (let i = 0; i < EFFECTS; i++) p.key('ArrowDown');
  assert.equal(p.flow.cursor, EFFECTS);
  phoneShows(p, rows, 5, 'SETTINGS');
  p.key('ArrowDown');
  p.key('ArrowDown');
  assert.equal(p.flow.cursor, BACK, 'LIGHTING is stepped over');
  phoneShows(p, rows, 7, 'SETTINGS');
  p.key('ArrowUp');
  p.key('ArrowUp');
  p.key('Enter');
  assert.equal(p.flow.mode, 'effects');
  const effects = EFFECT_LABELS.map((label) => [label, 'ON']).concat([['BACK']]);
  phoneShows(p, effects.slice(0, 10), 0, 'SOUND EFFECTS');
  p.key('ArrowUp');
  phoneShows(p, effects.slice(-10), 9, 'SOUND EFFECTS');
  p.key('Enter');
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', EFFECTS]);
  phoneShows(p, rows, 5, 'SETTINGS');
});

// ---- review fix: kipes-S2-R-CODE-r8 F3 ----

// A desktop page on SETTINGS with the SOUND EFFECTS row highlighted.
function onEffectsRow() {
  const p = page();
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter']) p.key(key);
  for (let i = 0; i < EFFECTS; i++) p.key('ArrowDown');
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', EFFECTS]);
  return p;
}

test('A2: the Enter that opens SOUND EFFECTS, held across blur, changes no switch until pressed again', () => {
  for (const code of ['Enter', 'NumpadEnter', undefined]) {
    const p = onEffectsRow();
    const enter = { key: 'Enter', code };
    p.events.keydown(enter);
    p.tick();
    assert.equal(p.flow.mode, 'effects', String(code));
    const before = p.bytes();
    p.events.blur();
    p.events.keydown({ ...enter, repeat: true });
    p.tick();
    assert.equal(p.flow.settings.sfx.fire, true, String(code));
    assert.equal(p.bytes(), before, String(code));
    p.events.keyup(enter);
    p.events.keydown(enter);
    p.tick();
    assert.equal(p.flow.settings.sfx.fire, false, String(code) + ': a new press changes it');
  }
});

test('A2: a click begun in SETTINGS and released on SOUND EFFECTS changes no switch', () => {
  const p = onEffectsRow();
  p.events.mousedown({ button: 0 });
  p.key('Enter');
  assert.equal(p.flow.mode, 'effects');
  const before = p.bytes();
  p.click(30, 4, { pointerType: 'mouse' }); // SHOT FIRED
  p.tick();
  assert.equal(p.flow.settings.sfx.fire, true);
  assert.equal(p.bytes(), before);
  // The next press and release are an ordinary menu click.
  p.events.mousedown({ button: 0 });
  p.click(30, 4, { pointerType: 'mouse' });
  p.tick();
  assert.equal(p.flow.settings.sfx.fire, false);
});
