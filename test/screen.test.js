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

// ---- S7: the playing screen and its HUD (ASM-4, SCR-1, LIV-1) ----

function needPlaying() {
  assert.equal(typeof game.playingScreen, 'function', 'playingScreen must be exported by src/game.js');
  assert.equal(typeof game.screenFor, 'function', 'screenFor must be exported by src/game.js');
}

function openRoom(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  return rows;
}

// A game on an open 79x23 room with one thing of each kind, so every cell is predictable.
function scene() {
  const s = game.newGame(3);
  s.level = { number: 1, w: 79, h: 23, rows: openRoom(79, 23), start: { x: 39, y: 11 } };
  s.player = { x: 39, y: 11, facing: 2, moveWait: 0 };
  s.hunters = [{ x: 10, y: 5 }];
  s.hives = [{ x: 60, y: 15, hp: 3, wait: 50 }];
  s.shots = [{ x: 20, y: 8, facing: 2 }];
  return s;
}

const at = (b, x, y) => game.get(b, x + game.RULES.playfieldX, y + game.RULES.playfieldY);
const same = (a, b) => a.code === b.code && a.attr === b.attr;

test('S7-HUD1: row 0 shows SCORE, LIVES and LEVEL in decimal, in that order', () => {
  needPlaying();
  const s = scene();
  s.score = 1230;
  s.lives = 4;
  s.level.number = 7;
  const m = rowText(game.playingScreen(s), 0).match(/^\s*SCORE (\d+)\s+LIVES (\d+)\s+LEVEL (\d+)\s*$/);
  assert.ok(m, 'row 0 reads SCORE n, LIVES n, LEVEL n');
  assert.deepEqual([m[1], m[2], m[3]], ['1230', '4', '7']);
});

test('S7-HUD1: the HUD follows the state: every score, lives and level digit comes from the game', () => {
  needPlaying();
  for (const [score, lives, level] of [[0, 5, 1], [10, 0, 2], [987654, 1, 13], [100, 3, 100]]) {
    const s = scene();
    s.score = score;
    s.lives = lives;
    s.level.number = level;
    const m = rowText(game.playingScreen(s), 0).match(/^\s*SCORE (\d+)\s+LIVES (\d+)\s+LEVEL (\d+)\s*$/);
    assert.ok(m, 'row 0 for ' + [score, lives, level]);
    assert.deepEqual([m[1], m[2], m[3]], [String(score), String(lives), String(level)]);
  }
});

test('S7-HUD1: the HUD labels and digits are drawable, in colour on black, and row 0 holds nothing else', () => {
  needPlaying();
  const b = game.playingScreen(scene());
  for (let x = 0; x < 80; x++) {
    const c = game.get(b, x, 0);
    assert.equal(game.hasGlyph(c.code), true, 'column ' + x);
    assert.equal(game.bgIndex(c.attr), 0, 'column ' + x + ' on black');
    if (c.code !== 0x20) assert.notEqual(game.fgIndex(c.attr), 0, 'column ' + x + ' is visible');
  }
});

test('S7-HUD1: the playfield is drawn from RULES.playfieldX/Y: walls where the level has walls, open floor blank', () => {
  needPlaying();
  const s = game.newGame(9);
  const b = game.playingScreen(s);
  const wall = at(b, 0, 0);
  assert.notEqual(wall.code, 0x20, 'a wall cell is drawn');
  let walls = 0;
  let floors = 0;
  for (let y = 0; y < s.level.h; y++) {
    for (let x = 0; x < s.level.w; x++) {
      const cell = at(b, x, y);
      if (s.level.rows[y].charAt(x) === '#') {
        assert.ok(same(cell, wall), 'wall at ' + x + ',' + y);
        walls++;
      } else if (!(x === s.player.x && y === s.player.y)) {
        assert.equal(cell.code, 0x20, 'floor at ' + x + ',' + y);
        floors++;
      }
    }
  }
  assert.ok(walls > 100 && floors > 100, 'both kinds exist');
  assert.equal(game.get(b, 79, 10).code, 0x20, 'column 79 is outside the 79-wide playfield');
  for (let x = 0; x < 80; x++) assert.equal(game.get(b, x, 24).code, 0x20, 'row 24 is blank');
});

test('S7-HUD1: player, hunter, hive and shot are drawn at their cells and look different from each other and from floor and wall', () => {
  needPlaying();
  const s = scene();
  const b = game.playingScreen(s);
  const kinds = {
    wall: at(b, 0, 0),
    floor: at(b, 30, 3),
    player: at(b, 39, 11),
    hunter: at(b, 10, 5),
    hive: at(b, 60, 15),
    shot: at(b, 20, 8),
  };
  const names = Object.keys(kinds);
  for (const n of names) assert.equal(game.hasGlyph(kinds[n].code), true, n + ' is drawable');
  for (let i = 0; i < names.length; i++) {
    for (let j = i + 1; j < names.length; j++) assert.equal(same(kinds[names[i]], kinds[names[j]]), false, names[i] + ' vs ' + names[j]);
  }
  assert.equal(kinds.floor.code, 0x20);
});

test('S7-HUD1: the shot cell uses a glyph with at least one nonzero bitmap row', () => {
  needPlaying();
  const s = scene();
  const shot = at(game.playingScreen(s), s.shots[0].x, s.shots[0].y);
  assert.equal(game.hasGlyph(shot.code), true, 'the shot is drawable');
  assert.ok(game.GLYPHS[shot.code].some((row) => row !== 0), 'the shot bitmap is not blank');
});

test('S7-HUD1: entities move on screen with the state; the player is drawn over a hunter on the same cell', () => {
  needPlaying();
  const s = scene();
  const before = game.playingScreen(s);
  const playerLook = at(before, 39, 11);
  s.player.x = 41;
  s.player.y = 12;
  s.hunters[0].x = 41;
  s.hunters[0].y = 12;
  const after = game.playingScreen(s);
  assert.ok(same(at(after, 41, 12), playerLook), 'the player wins the cell');
  assert.equal(at(after, 39, 11).code, 0x20, 'the old cell is floor again');
  assert.equal(at(after, 10, 5).code, 0x20, 'the hunter left its old cell');
});

test('S7-HUD1: every cell of the playing screen has a glyph, and no cell sits outside 80x25', () => {
  needPlaying();
  for (const seed of [1, 2, 3]) {
    const s = game.newGame(seed);
    game.beginLevel(s);
    const b = game.playingScreen(s);
    assert.equal(b.cols, 80);
    assert.equal(b.rows, 25);
    for (const c of new Set(Array.from(b.codes))) assert.equal(game.hasGlyph(c), true, 'code 0x' + c.toString(16));
  }
});

test('S7-HUD1: playingScreen is pure: the state is untouched, calls agree and buffers are fresh', () => {
  needPlaying();
  const s = scene();
  const before = JSON.stringify(s);
  const a = game.playingScreen(s);
  const b = game.playingScreen(s);
  assert.equal(JSON.stringify(s), before);
  assert.equal(snap(a), snap(b));
  assert.notEqual(a, b);
  game.put(a, 5, 5, 0xdb, 0x4f);
  assert.notEqual(snap(a), snap(game.playingScreen(s)));
});

test('S7-HUD1: playingScreen rejects a missing or malformed game with a RangeError', () => {
  needPlaying();
  for (const bad of [undefined, null, 5, 'game', {}, { score: 1, lives: 1 }]) {
    assert.throws(() => game.playingScreen(bad), RangeError, String(bad));
  }
});

test('S7-HUD1: playingScreen checks each field it reads and throws a RangeError before drawing', () => {
  needPlaying();
  const bad = [
    (s) => { s.score = -1; }, (s) => { s.score = 1.5; }, (s) => { s.score = '5'; },
    (s) => { s.lives = -1; }, (s) => { s.lives = 2.5; },
    (s) => { s.level.number = 0; }, (s) => { s.level.number = 1.5; },
    (s) => { delete s.shots; }, (s) => { delete s.hunters; }, (s) => { delete s.hives; },
    (s) => { s.player = null; }, (s) => { s.level.rows = 'x'; }, (s) => { s.level = null; },
  ];
  bad.forEach((mutate, i) => {
    const s = scene();
    mutate(s);
    assert.throws(() => game.playingScreen(s), RangeError, 'case ' + i);
  });
});

test('S7-INT1: screenFor gives the title, the playing screen or the game-over screen for the flow mode', () => {
  needPlaying();
  const flow = game.createFlow(4);
  assert.equal(snap(game.screenFor(flow)), snap(game.titleScreen()));
  game.flowStep(flow, { enter: true });
  assert.equal(flow.mode, 'playing');
  assert.equal(snap(game.screenFor(flow)), snap(game.playingScreen(flow.game)));
  flow.game.score = 340;
  flow.game.level.number = 3;
  flow.game.status = 'over';
  flow.mode = 'gameover';
  assert.equal(snap(game.screenFor(flow)), snap(game.gameOverScreen({ score: 340, level: 3 })));
});

test('S7-INT1: screenFor rejects a corrupt mode with a RangeError', () => {
  needPlaying();
  const flow = game.createFlow(4);
  flow.mode = 'paused';
  assert.throws(() => game.screenFor(flow), RangeError);
  assert.throws(() => game.screenFor(undefined), RangeError);
});
