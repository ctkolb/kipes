'use strict';

// DSP-2 palette and attribute byte; DSP-3 glyph table data.

const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../src/game.js');

const VGA = [
  [0, 0, 0], [0, 0, 170], [0, 170, 0], [0, 170, 170],
  [170, 0, 0], [170, 0, 170], [170, 85, 0], [170, 170, 170],
  [85, 85, 85], [85, 85, 255], [85, 255, 85], [85, 255, 255],
  [255, 85, 85], [255, 85, 255], [255, 255, 85], [255, 255, 255],
];

test('palette is the 16 standard DOS/VGA colours, value for value', () => {
  assert.equal(game.PALETTE.length, 16);
  game.PALETTE.forEach((rgb, i) => assert.deepEqual(Array.from(rgb), VGA[i], 'colour ' + i));
});

test('grid and cell geometry constants', () => {
  assert.equal(game.COLS, 80);
  assert.equal(game.ROWS, 25);
  assert.equal(game.CELL_W, 8);
  assert.equal(game.CELL_H, 16);
});

test('attr packs foreground in the low nibble and background in the high nibble', () => {
  assert.equal(game.attr(14, 1), 0x1e);
  assert.equal(game.attr(15, 15), 0xff);
  assert.equal(game.attr(0, 0), 0x00);
  for (let a = 0; a < 256; a++) {
    assert.equal(game.fgIndex(a), a & 15);
    assert.equal(game.bgIndex(a), a >> 4);
    assert.equal(game.attr(game.fgIndex(a), game.bgIndex(a)), a);
  }
});

test('attr rejects colour indices outside 0-15', () => {
  for (const bad of [-1, 16, 1.5, NaN, '3', undefined]) {
    assert.throws(() => game.attr(bad, 0), RangeError, 'fg ' + String(bad));
    assert.throws(() => game.attr(0, bad), RangeError, 'bg ' + String(bad));
  }
});

const code = (ch) => ch.charCodeAt(0);
const glyph = (c) => game.GLYPHS[c];
const bits = (b) => { let n = 0; for (; b; b &= b - 1) n++; return n; };
const mirror7 = (b) => { // reverse the seven pixel columns 0-6 (bits 7..1)
  let out = 0;
  for (let i = 0; i < 7; i++) if (b & (0x80 >> i)) out |= 0x80 >> (6 - i);
  return out;
};

test('every glyph is exactly 16 rows of one byte', () => {
  const codes = Object.keys(game.GLYPHS).map(Number);
  assert.ok(codes.length >= 26 + 12, 'subset has letters, lines and blocks');
  for (const c of codes) {
    const g = glyph(c);
    assert.equal(g.length, 16, 'glyph ' + c);
    for (const row of g) assert.ok(Number.isInteger(row) && row >= 0 && row <= 255, 'glyph ' + c + ' row byte');
    assert.ok(c >= 0 && c <= 255);
    assert.equal(game.hasGlyph(c), true);
  }
  assert.equal(game.hasGlyph(0x03), false);
  assert.equal(game.hasGlyph(300), false);
});

test('the used subset is present: space, A-Z, dash, period, line and block characters', () => {
  const want = [0x20, code('-'), code('.')];
  for (let c = code('A'); c <= code('Z'); c++) want.push(c);
  want.push(0xb3, 0xc4, 0xda, 0xbf, 0xc0, 0xd9, 0xdb, 0xdc, 0xdf, 0xb0, 0xb1, 0xb2);
  for (const c of want) assert.equal(game.hasGlyph(c), true, 'code ' + c);
});

test('space is blank', () => {
  assert.deepEqual(Array.from(glyph(0x20)), new Array(16).fill(0));
});

test('letters are non-blank, distinct, inside the capital-letter box (cols 0-6, rows 3-12)', () => {
  const seen = new Map();
  for (let c = code('A'); c <= code('Z'); c++) {
    const g = Array.from(glyph(c));
    const letter = String.fromCharCode(c);
    assert.ok(g.some((b) => b !== 0), letter + ' non-blank');
    for (const r of [0, 1, 2, 13, 14, 15]) assert.equal(g[r], 0, letter + ' row ' + r + ' blank');
    for (const b of g) assert.equal(b & 0x01, 0, letter + ' column 7 is the letter gap');
    const key = g.join(',');
    assert.ok(!seen.has(key), letter + ' duplicates ' + seen.get(key));
    seen.set(key, letter);
  }
});

test('symmetric letters are mirror-symmetric across the seven columns', () => {
  for (const letter of 'AHIMOTUVWXY') {
    Array.from(glyph(code(letter))).forEach((b, r) => {
      assert.equal(mirror7(b), b, letter + ' row ' + r);
    });
  }
});

test('dash and period are small marks on the right rows', () => {
  const dash = Array.from(glyph(code('-')));
  const period = Array.from(glyph(code('.')));
  assert.ok(dash.some((b) => b !== 0) && period.some((b) => b !== 0));
  const dashRows = dash.map((b, r) => (b ? r : -1)).filter((r) => r >= 0);
  assert.ok(dashRows.every((r) => r >= 5 && r <= 10), 'dash sits mid-height');
  const periodRows = period.map((b, r) => (b ? r : -1)).filter((r) => r >= 0);
  assert.ok(periodRows.every((r) => r >= 10 && r <= 13), 'period sits on the baseline');
});

test('single-line box glyphs meet cell edges so neighbouring cells connect', () => {
  const rows = (fn) => Array.from({ length: 16 }, (_, r) => fn(r));
  const between = (r, a, b) => r >= a && r <= b;
  const expected = {
    0xb3: rows(() => 0x18),
    0xc4: rows((r) => (between(r, 7, 8) ? 0xff : 0)),
    0xda: rows((r) => (between(r, 7, 8) ? 0x1f : r > 8 ? 0x18 : 0)),
    0xbf: rows((r) => (between(r, 7, 8) ? 0xf8 : r > 8 ? 0x18 : 0)),
    0xc0: rows((r) => (between(r, 7, 8) ? 0x1f : r < 7 ? 0x18 : 0)),
    0xd9: rows((r) => (between(r, 7, 8) ? 0xf8 : r < 7 ? 0x18 : 0)),
  };
  for (const c of Object.keys(expected)) {
    assert.deepEqual(Array.from(glyph(Number(c))), expected[c], 'code 0x' + Number(c).toString(16));
  }
});

test('block glyphs: full, lower half, upper half and three shade densities', () => {
  assert.deepEqual(Array.from(glyph(0xdb)), new Array(16).fill(0xff));
  assert.deepEqual(Array.from(glyph(0xdc)), [].concat(new Array(8).fill(0), new Array(8).fill(0xff)));
  assert.deepEqual(Array.from(glyph(0xdf)), [].concat(new Array(8).fill(0xff), new Array(8).fill(0)));
  const total = (c) => Array.from(glyph(c)).reduce((s, b) => s + bits(b), 0);
  assert.equal(total(0xb0), 32, '25% of 128 pixels');
  assert.equal(total(0xb1), 64, '50% of 128 pixels');
  assert.equal(total(0xb2), 96, '75% of 128 pixels');
});
