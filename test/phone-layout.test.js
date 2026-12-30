'use strict';

const assert = require('node:assert/strict');
const api = require('../src/game.js');
const surface = require('./touch.test.js');
const display = require('./phone-dirty.test.js');
const test = require('node:test');

const chrome = { maxTouchPoints: 1, userAgent: 'Chrome/140' };
function phone(options) { return surface({ navigator: chrome, ...options }); }

// Compare every device pixel in a run against the original font at double scale.
function label(p, x, y, str, at, scale = 1) {
  const b = api.createBuffer(str.length, 1);
  api.text(b, 0, 0, str, at);
  const ref = api.rasterize(b, scale * 2);
  for (let row = 0; row < ref.height; row++) {
    const pos = ((y * ref.height + row) * p.canvas.width + x * 16 * scale) * 4;
    const bytes = ref.width * 4;
    assert.ok(Buffer.from(p.canvas.data.subarray(pos, pos + bytes)).equals(
      Buffer.from(ref.data.subarray(row * bytes, (row + 1) * bytes))), str + ' row ' + row);
  }
}

function title(p, notice = false) {
  const b = api.createBuffer(40, 12);
  function centre(y, s, at) { api.text(b, Math.floor((40 - s.length) / 2), y, s, at); }
  centre(0, 'K I P E S', 14);
  api.text(b, 32, 0, 'V0.6.0', 8); // v0.6.0 item 10
  centre(1, 'DESTROY THE HIVES - OUTRUN THE HUNTERS', 10);
  api.put(b, 8, 2 + p.flow.cursor, 16, 14);
  ['START GAME', 'DIFFICULTY', 'SETTINGS', 'HIGH SCORES', 'ABOUT'].forEach((s, i) =>
    api.text(b, 10, 2 + i, s, i === p.flow.cursor ? 15 : 7));
  api.text(b, 24, 3, 'NORMAL', 7);
  centre(7, notice ? 'UNTESTED BROWSER - USE CHROME' : 'DRAG TO MOVE   TAP TO FIRE', notice ? 14 : 7);
  centre(8, notice ? 'TAP OR PRESS ANY KEY' : 'TAP HUD TO PAUSE', notice ? 15 : 7);
  api.text(b, 22, 11, 'GITHUB.COM/CTKOLB', 11);
  const expected = api.rasterize(api.createBuffer(), 1);
  expected.data.set(api.rasterize(b, 2).data);
  assert.ok(Buffer.from(p.canvas.data).equals(Buffer.from(expected.data)), 'whole doubled title and black strip');
}
module.exports = title;

if (require.main === module) {
  test('15: title and About use doubled glyphs and distinct link and menu bounds', () => {
    const p = phone();
    title(p);
    p.cell(4, 2, 2); p.cell(35, 2, 2);
    p.cell(21, 10, 2); p.cell(39, 11, 2);
    assert.deepEqual(p.opens, []);
    p.cell(22, 10, 2); p.click(76, 22);
    assert.equal(p.opens.length, 2);
    p.cell(5, 3, 2);
    assert.equal(p.flow.settings.skill, 2);
    p.cell(34, 4, 2);
    assert.equal(p.flow.cursor, 2);
    p.cell(34, 6, 2);
    label(p, 16, 7, 'ACODER', 11);
    p.cell(21, 8, 2);
    assert.deepEqual(p.opens[2], ['https://github.com/ctkolb/acoder/', '_blank', 'noopener']);
    p.cell(22, 7, 2);
    assert.equal(p.flow.mode, 'title');
    p.cell(5, 5, 2);
    label(p, 14, 0, 'HIGH SCORES', 14);
    label(p, 3, 10, '---', 8);
    p.cell(39, 11, 2);
    assert.equal(p.flow.mode, 'title');
  });

  test('15: hybrid keyboard settings scroll to BACK without enabling touch changes', () => {
    const p = phone();
    p.key('ArrowDown'); p.key('ArrowDown'); p.key('Enter');
    label(p, 2, 1, 'HOW TO PLAY', 15); // v0.6.0 amendment 1
    const before = p.bytes();
    p.cell(10, 4, 2);
    assert.equal(p.bytes(), before);
    p.key('ArrowUp');
    label(p, 2, 8, 'BACK', 15);
    // The sound switches are the list that scrolls.
    for (let i = 0; i < 2; i++) p.key('ArrowUp');
    p.key('Enter');
    p.key('ArrowUp');
    label(p, 2, 10, 'BACK', 15);
    p.key('Escape');
    p.key('Escape');
    assert.equal(p.flow.mode, 'title');
  });

  test('15: HUD, glide, pause and resize use two physical cell rows, including odd widths', () => {
    const p = phone();
    p.cell(5, 2, 2);
    label(p, 0, 0, 'SCORE 000000', 14);
    label(p, 35, 0, 'PAUSE', 7);
    p.events.keydown({ key: 'ArrowRight' });
    p.tick(); p.events.keyup({ key: 'ArrowRight' });
    p.events.frame(85);
    label(p, 35, 0, 'PAUSE', 7);
    p.tick(); p.tick();
    label(p, 35, 0, 'PAUSE', 7);
    p.click(70, 1); p.tick();
    label(p, 17, 4, 'PAUSED', 30);
    p.cell(11, 5, 2);
    assert.equal(p.flow.mode, 'playing');
    p.win.innerWidth = 328; p.win.innerHeight = 192; p.events.resize();
    label(p, 0, 0, 'S000000', 14);
    p.tap(327, 31); p.tick();
    label(p, 7, 1, 'PAUSED', 30);
    p.cell(0, 2, 2); p.cell(19, 2, 2);
    assert.equal(p.flow.mode, 'paused');
    p.cell(18, 3, 2);
    assert.equal(p.flow.cursor, 1);
    p.cell(1, 2, 2);
    assert.equal(p.flow.mode, 'playing');
  });

  for (const skip of [true, false]) test('15: entry, table and game over, skip=' + skip, () => {
    const p = phone();
    p.cell(5, 2, 2);
    assert.equal(p.flow.mode, 'playing');
    p.flow.game.score = 123;
    p.cell(0, 0, 2); p.cell(11, 7, 2);
    for (let n = 0; n < 15; n++) p.tick();
    label(p, 22, 9, '   OK   ', 31);
    label(p, 31, 9, '  SKIP  ', 31);
    const before = p.bytes();
    p.cell(7, 8, 2); p.cell(30, 9, 2); p.cell(29, 10, 2);
    assert.equal(p.bytes(), before);
    p.cell(1, 8, 2); p.cell(20, 10, 2);
    label(p, 3, 4, 'AA_', 31);
    p.cell(skip ? 38 : 22, 10, 2);
    assert.equal(p.flow.mode, 'gameover');
    if (skip) assert.equal(p.bytes(), before);
    else assert.equal(p.flow.scores[0].name, 'AA');
    label(p, 3, 1, skip ? '---' : 'AA ', skip ? 8 : 31);
    for (let n = 0; n < 15; n++) p.tick();
    p.tap(30, 399); p.tick();
    assert.equal(p.flow.mode, 'title');
  });

  test('15: orientation changes recompute menu scale before any gesture', () => {
    const p = phone({ innerWidth: 440, innerHeight: 900, devicePixelRatio: 3 });
    label(p, 10, 2, 'START GAME', 15, 2);
    p.win.innerWidth = 900; p.win.innerHeight = 440;
    p.events.resize();
    label(p, 10, 2, 'START GAME', 15, 3);
  });

  for (const rows of [24, 25]) {
    test('15: two HUD rows leave the complete maze below at height ' + rows, () => {
      const p = display(80, rows), g = p.flow.game;
      g.since = -100;
      p.frame(67);
      const actual = api.playingScreen(g, { cols: 80, rows, phone: true });
      const ordinary = api.playingScreen(g, { cols: 80, rows: rows - 1 });
      for (const field of ['codes', 'attrs']) {
        assert.deepEqual(actual[field].slice(160), ordinary[field].slice(80));
        assert.ok(actual[field].slice(0, 160).every(v => v === (field === 'codes' ? 32 : 7)));
      }
      label(p, 0, 0, 'SCORE 000000', 14);
      const expected = api.rasterize(ordinary, 1).data.subarray(640 * 16 * 4);
      assert.ok(p.canvas.data.subarray(640 * 32 * 4).equals(Buffer.from(expected)));
    });

    test('15, 17: score update stays inside both HUD rows at height ' + rows, () => {
      const p = display(80, rows);
      const before = Buffer.from(p.canvas.data);
      p.flow.game.score = 1;
      p.frame(67);
      label(p, 0, 0, 'SCORE 000001', 14);
      assert.ok(p.canvas.data.subarray(640 * 32 * 4).equals(before.subarray(640 * 32 * 4)));
      assert.ok(p.stats.puts.length > 0);
      for (const r of p.stats.puts) assert.ok(r.y + r.h <= 32 && r.w <= 16);
      assert.equal(p.stats.cells, 1);
    });
  }
}
