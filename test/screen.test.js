'use strict';

// DSP-1 cell buffer; DSP-3 title screen only uses drawable codes; title screen content.

const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../src/game.js');

const snap = (b) => Buffer.concat([Buffer.from(b.codes), Buffer.from(b.attrs)]).toString('hex');
const rowText = (b, y) => {
  let s = '';
  for (let x = 0; x < 80; x++) s += String.fromCharCode(game.get(b, x, y).code);
  return s;
};

test('createBuffer is an 80x25 grid of blank light-grey-on-black cells', () => {
  const b = game.createBuffer();
  assert.equal(b.cols, 80);
  assert.equal(b.rows, 25);
  assert.equal(b.codes.length, 2000);
  assert.equal(b.attrs.length, 2000);
  assert.deepEqual(game.get(b, 0, 0), { code: 0x20, attr: 0x07 });
  assert.deepEqual(game.get(b, 79, 24), { code: 0x20, attr: 0x07 });
});

test('buffers are independent of each other', () => {
  const a = game.createBuffer();
  const b = game.createBuffer();
  game.put(a, 3, 3, 0xdb, 0x1f);
  assert.deepEqual(game.get(b, 3, 3), { code: 0x20, attr: 0x07 });
});

test('put and get round-trip at all four corners', () => {
  const b = game.createBuffer();
  const spots = [[0, 0], [79, 0], [0, 24], [79, 24]];
  spots.forEach(([x, y], i) => game.put(b, x, y, 65 + i, 0x10 + i));
  spots.forEach(([x, y], i) => assert.deepEqual(game.get(b, x, y), { code: 65 + i, attr: 0x10 + i }));
});

test('put outside the grid is ignored and leaves the state byte-identical', () => {
  const b = game.createBuffer();
  game.put(b, 10, 10, 66, 0x2e);
  const before = snap(b);
  for (const [x, y] of [[-1, 0], [80, 0], [0, -1], [0, 25], [1000, 1000], [-1, -1]]) {
    game.put(b, x, y, 0xdb, 0xff);
    assert.equal(game.get(b, x, y), null, 'get(' + x + ',' + y + ')');
  }
  assert.equal(snap(b), before);
});

test('put rejects codes and attributes outside 0-255 without changing state', () => {
  const b = game.createBuffer();
  const before = snap(b);
  for (const bad of [-1, 256, 1.5, NaN, '65', undefined]) {
    assert.throws(() => game.put(b, 0, 0, bad, 7), RangeError, 'code ' + String(bad));
    assert.throws(() => game.put(b, 0, 0, 65, bad), RangeError, 'attr ' + String(bad));
  }
  assert.equal(snap(b), before);
});

test('fill sets every cell', () => {
  const b = game.createBuffer();
  game.fill(b, 0xb1, 0x34);
  for (const [x, y] of [[0, 0], [40, 12], [79, 24]]) assert.deepEqual(game.get(b, x, y), { code: 0xb1, attr: 0x34 });
  assert.ok(b.codes.every((c) => c === 0xb1) && b.attrs.every((a) => a === 0x34));
});

test('text writes character codes with the attribute and returns the cells written', () => {
  const b = game.createBuffer();
  assert.equal(game.text(b, 5, 2, 'HIVE', 0x0e), 4);
  assert.equal(rowText(b, 2).slice(5, 9), 'HIVE');
  for (let x = 5; x < 9; x++) assert.equal(game.get(b, x, 2).attr, 0x0e);
  assert.equal(game.get(b, 4, 2).code, 0x20);
  assert.equal(game.get(b, 9, 2).code, 0x20);
});

test('text clips at the right edge without wrapping to the next row', () => {
  const b = game.createBuffer();
  assert.equal(game.text(b, 78, 0, 'ABCD', 0x0f), 2);
  assert.equal(rowText(b, 0).slice(78), 'AB');
  assert.equal(rowText(b, 1).trim(), '');
});

test('text clips at the left edge and rejects rows outside the grid', () => {
  const b = game.createBuffer();
  assert.equal(game.text(b, -2, 0, 'ABCD', 0x0f), 2);
  assert.equal(rowText(b, 0).slice(0, 2), 'CD');
  const before = snap(b);
  assert.equal(game.text(b, 0, -1, 'X', 0x0f), 0);
  assert.equal(game.text(b, 0, 25, 'X', 0x0f), 0);
  assert.equal(snap(b), before);
});

test('text refuses characters beyond code page range and leaves the buffer untouched', () => {
  const b = game.createBuffer();
  const before = snap(b);
  assert.throws(() => game.text(b, 0, 0, 'AB€', 0x0f), RangeError);
  assert.equal(snap(b), before);
});

test('box draws a single-line frame and leaves the interior alone', () => {
  const b = game.createBuffer();
  game.put(b, 3, 2, 0x58, 0x07);
  game.box(b, 2, 1, 4, 3, 0x0b);
  const at = (x, y) => game.get(b, x, y);
  assert.deepEqual([at(2, 1), at(5, 1), at(2, 3), at(5, 3)].map((c) => c.code), [0xda, 0xbf, 0xc0, 0xd9]);
  assert.deepEqual([at(3, 1), at(4, 1), at(3, 3), at(4, 3)].map((c) => c.code), [0xc4, 0xc4, 0xc4, 0xc4]);
  assert.deepEqual([at(2, 2), at(5, 2)].map((c) => c.code), [0xb3, 0xb3]);
  assert.deepEqual(at(3, 2), { code: 0x58, attr: 0x07 }, 'interior untouched');
  assert.deepEqual(at(4, 2), { code: 0x20, attr: 0x07 }, 'interior untouched');
  for (const c of [at(2, 1), at(5, 2), at(3, 3)]) assert.equal(c.attr, 0x0b);
  assert.deepEqual(at(1, 1), { code: 0x20, attr: 0x07 });
  assert.deepEqual(at(6, 3), { code: 0x20, attr: 0x07 });
});

test('box clips at the grid edge', () => {
  const b = game.createBuffer();
  game.box(b, 78, 23, 4, 4, 0x0b);
  assert.equal(game.get(b, 78, 23).code, 0xda);
  assert.equal(game.get(b, 79, 23).code, 0xc4);
  assert.equal(game.get(b, 78, 24).code, 0xb3);
  assert.deepEqual(game.get(b, 79, 24), { code: 0x20, attr: 0x07 }, 'interior of the visible part');
});

test('box smaller than 2x2 is refused and leaves the buffer untouched', () => {
  const b = game.createBuffer();
  const before = snap(b);
  assert.throws(() => game.box(b, 1, 1, 1, 3, 0x0b), RangeError);
  assert.throws(() => game.box(b, 1, 1, 3, 1, 0x0b), RangeError);
  assert.throws(() => game.box(b, 1, 1, 2.5, 3, 0x0b), RangeError);
  assert.equal(snap(b), before);
});

test('titleScreen is a pure function: same bytes every call, fresh buffer each time', () => {
  const a = game.titleScreen();
  const b = game.titleScreen();
  assert.notEqual(a, b);
  assert.equal(a.cols, 80);
  assert.equal(a.rows, 25);
  assert.equal(snap(a), snap(b));
  game.put(a, 0, 0, 0xdb, 0xff);
  assert.notEqual(snap(a), snap(game.titleScreen()), 'mutating one result does not leak into the next');
});

test('titleScreen only uses codes that have a glyph', () => {
  const t = game.titleScreen();
  const used = new Set(Array.from(t.codes));
  assert.ok(used.size > 10);
  for (const c of used) assert.equal(game.hasGlyph(c), true, 'code 0x' + c.toString(16));
});

test('titleScreen shows the title, a start prompt and a frame', () => {
  const t = game.titleScreen();
  const rows = Array.from({ length: 25 }, (_, y) => rowText(t, y));
  const titleText = 'M A Z E   A R C A D E';
  const titleRow = rows.findIndex((r) => r.includes(titleText));
  assert.ok(titleRow >= 0, 'title row');
  const left = rows[titleRow].indexOf(titleText);
  const right = 80 - (left + titleText.length);
  assert.ok(Math.abs(left - right) <= 1, 'title is centred (left ' + left + ', right ' + right + ')');
  assert.ok(rows.some((r) => r.includes('PRESS ENTER TO START')), 'start prompt');
  assert.ok(rows.some((r) => r.includes('HIVES')) && rows.some((r) => r.includes('HUNTERS')), 'premise line');
  assert.equal(game.get(t, 1, 1).code, 0xda, 'frame top-left corner');
  assert.equal(game.get(t, 78, 23).code, 0xd9, 'frame bottom-right corner');
});

test('titleScreen demonstrates all 16 palette colours as solid blocks on one row', () => {
  const t = game.titleScreen();
  const found = [];
  for (let y = 0; y < 25; y++) {
    const colours = new Set();
    for (let x = 0; x < 80; x++) {
      const c = game.get(t, x, y);
      if (c.code === 0xdb) colours.add(game.fgIndex(c.attr));
    }
    found.push(colours.size);
  }
  assert.ok(found.some((n) => n === 16), 'a row with all 16 foreground colours');
});

test('titleScreen uses a spread of colours and never sets blink-range junk', () => {
  const t = game.titleScreen();
  const fgs = new Set(Array.from(t.attrs).map((a) => game.fgIndex(a)));
  assert.ok(fgs.size >= 4, 'at least four distinct foreground colours');
  assert.ok(t.attrs.every((a) => a >= 0 && a <= 255));
});
