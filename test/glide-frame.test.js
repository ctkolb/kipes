'use strict';

// v0.2.1 (SCL-2, SCL-4): the picture of one gliding frame. glideFrame draws the maze displaced by
// whole device pixels and keeps the HUD row, the new-level banner and the player's face where v0.2.0
// draws them. At offset 0 it is exactly the v0.2.0 picture: rasterize of playingScreen.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const TOP = api.RULES.playfieldY;
const px = (frame) => new Uint32Array(frame.data.buffer, frame.data.byteOffset, frame.data.length >> 2);
const same = (a, b) => a.width === b.width && a.height === b.height && Buffer.compare(Buffer.from(a.data.buffer, a.data.byteOffset, a.data.length), Buffer.from(b.data.buffer, b.data.byteOffset, b.data.length)) === 0;
const copyOf = (frame) => ({ width: frame.width, height: frame.height, data: new Uint8ClampedArray(frame.data) });

// A game that has run for a while: hives, hunters, shots, a moved player.
function played(seed, skill, ticks) {
  const g = api.newGame(seed, skill);
  api.beginLevel(g);
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (let i = 0; i < ticks; i++) {
    const d = dirs[Math.floor(i / 9) % dirs.length];
    api.step(g, { dx: d[0], dy: d[1], fire: i % 4 === 0 });
    if (g.status !== 'play') break;
  }
  return g;
}

const optsFor = (cols, rows) => ({ cols: cols, rows: rows, hi: 1234 });
const reference = (g, opts, scale) => api.rasterize(api.playingScreen(g, opts), scale);

test('items 4 and 15: power-ups and wave glyphs glide with the maze including the margin', () => {
  const g = played(5, 1, 0);
  g.tick = 80;
  const opts = optsFor(80, 25);
  const cam = api.cameraFor(g.level, g.player, opts.cols, opts.rows - TOP);
  g.hives = [];
  g.powerUps = [{ x: cam.x + 10, y: cam.y + 5, left: 600 }];
  g.shots = [{ x: cam.x - 1, y: cam.y + 6, facing: 2, wave: 78, part: 0 },
    { x: cam.x + 12, y: cam.y + 6, facing: 2, wave: 78, part: 1 }];
  const scale = 2;
  const cache = api.createGlideCache();
  const off = { x: api.CELL_W * scale, y: 0 };
  const frame = api.glideFrame(cache, g, opts, scale, off, null);
  assert.deepEqual(api.get(cache.worldCells, 0, 7), { code: 0x07, attr: api.attr(11, 0) });
  assert.deepEqual(api.get(frame.buffer, 12, 7), { code: 0x09, attr: api.attr(11, 0) });
  assert.deepEqual(api.get(frame.buffer, 10, 6), { code: 0x0f, attr: api.attr(11, 0) });
  assert.ok(same(frame.frame, expectedFrame(g, opts, scale, 1, 0, off.x, 0)));
  assert.ok(same(api.glideFrame(cache, g, opts, scale, { x: 0, y: 0 }, null).frame, reference(g, opts, scale)));
});

test('items 4 and 15: when a wave is under the banner or face, the fixed cells stay put during glide', () => {
  const g = played(5, 1, 0);
  const opts = optsFor(80, 25);
  const cam = api.cameraFor(g.level, g.player, opts.cols, opts.rows - TOP);
  g.shots = [{ x: g.player.x, y: g.player.y, facing: 2, wave: 0, part: 0 },
    { x: cam.x + 40, y: cam.y + 1, facing: 2, wave: 0, part: 1 }];
  const scale = 2;
  const cache = api.createGlideCache();
  const rest = reference(g, opts, scale);
  const frame = api.glideFrame(cache, g, opts, scale, { x: 7, y: -9 }, null);
  const cw = api.CELL_W * scale;
  const ch = api.CELL_H * scale;
  const face = [g.player.x - cam.x, g.player.y - cam.y + TOP];
  for (const [x, y, code] of [[...face, 0x07], [40, 2, 0x09]]) {
    assert.equal(api.get(cache.worldCells, x + 1, y).code, code);
    assert.notEqual(api.get(frame.buffer, x, y).code, code);
    for (let row = y * ch; row < (y + 1) * ch; row++) {
      const at = row * frame.frame.width + x * cw;
      assert.deepEqual(px(frame.frame).slice(at, at + cw), px(rest).slice(at, at + cw));
    }
  }
});

test('SCL-4 at rest: offset 0 is the v0.2.0 picture, byte for byte, over played games, views and font sizes', () => {
  let checked = 0;
  for (const [seed, skill, ticks] of [[3, 1, 0], [3, 1, 40], [8, 0, 300], [11, 2, 600], [20261127, 1, 900]]) {
    const g = played(seed, skill, ticks);
    for (const [cols, rows, scale] of [[40, 12, 1], [80, 25, 1], [80, 25, 2], [120, 33, 2], [53, 16, 3], [41, 13, 8]]) {
      const opts = optsFor(cols, rows);
      const cache = api.createGlideCache();
      const out = api.glideFrame(cache, g, opts, scale, { x: 0, y: 0 }, null);
      assert.ok(same(out.frame, reference(g, opts, scale)), 'seed ' + seed + ' tick ' + g.tick + ' view ' + cols + 'x' + rows + ' scale ' + scale);
      checked++;
    }
  }
  assert.equal(checked, 30);
});

test('SCL-4 at rest: the banner is part of the picture at offset 0', () => {
  const g = played(5, 1, 20);
  assert.ok(g.tick - g.since < api.RULES.bannerTicks, 'the banner is up');
  const opts = optsFor(80, 25);
  const out = api.glideFrame(api.createGlideCache(), g, opts, 2, { x: 0, y: 0 }, null);
  assert.ok(same(out.frame, reference(g, opts, 2)));
});

// The oracle: the maze shifted by (ox, oy) is the at-rest picture shifted, with the strip it reveals
// taken from the at-rest picture of the other camera, one cell back. The HUD row and the player's
// cell stay as the at-rest picture has them.
function expectedFrame(g, opts, scale, dx, dy, ox, oy) {
  const cam = api.cameraFor(g.level, g.player, opts.cols, opts.rows - TOP);
  const fcx = g.player.x - cam.x;
  const fcy = g.player.y - cam.y + TOP;
  // The at-rest pictures of the maze alone: the player's face is part of the screen, so the cell it
  // stands on is blanked (it is bare floor in this scene) before the picture is cut and shifted.
  const make = (a, b) => {
    const moved = Object.assign({}, g, { player: Object.assign({}, g.player, { x: g.player.x - a * dx, y: g.player.y - b * dy }) });
    const buf = api.playingScreen(moved, opts);
    assert.deepEqual(api.get(buf, fcx, fcy), { code: api.FACE.player, attr: api.attr(15, 0) });
    api.put(buf, fcx, fcy, 0x20, api.attr(7, 0));
    return api.rasterize(buf, scale);
  };
  const whole = reference(g, opts, scale);
  const img = [[make(0, 0), make(0, 1)], [make(1, 0), make(1, 1)]];
  const cw = api.CELL_W * scale;
  const ch = api.CELL_H * scale;
  const W = img[0][0].width;
  const H = img[0][0].height;
  const out = copyOf(whole);
  const o = px(out);
  const top = TOP * ch;
  const fx0 = fcx * cw;
  const fy0 = fcy * ch;
  for (let y = top; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x >= fx0 && x < fx0 + cw && y >= fy0 && y < fy0 + ch) continue;
      let sx = x - ox;
      let sy = y - top - oy;
      let a = 0;
      let b = 0;
      if (sx < 0) { a = 1; sx += cw; } else if (sx >= W) { a = 1; sx -= cw; }
      if (sy < 0) { b = 1; sy += ch; } else if (sy >= H - top) { b = 1; sy -= ch; }
      o[y * W + x] = px(img[a][b])[(sy + top) * W + sx];
    }
  }
  return out;
}

test('SCL-1, SCL-2 glide frame: the maze is the at-rest picture shifted by the offset, in all eight directions and at several font sizes', () => {
  const g = played(8, 1, 0);
  g.tick = 4000; // no banner
  for (const [scale, cols, rows] of [[1, 80, 25], [2, 80, 25], [3, 53, 16], [8, 41, 13]]) {
    const opts = optsFor(cols, rows);
    const cw = api.CELL_W * scale;
    const ch = api.CELL_H * scale;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      for (const f of [1, 0.75, 0.5, 1 / 3, 1 / cw]) {
        const ox = dx * Math.round(cw * f);
        const oy = dy * Math.round(ch * f);
        const cache = api.createGlideCache();
        const out = api.glideFrame(cache, g, opts, scale, { x: ox, y: oy }, null);
        const want = expectedFrame(g, opts, scale, dx, dy, ox, oy);
        assert.ok(same(out.frame, want), 'scale ' + scale + ' direction ' + dx + ',' + dy + ' fraction ' + f);
      }
    }
  }
});

test('SCL-2 glide frame: the HUD row, the banner and the player\'s face do not move with the maze', () => {
  const g = played(5, 1, 20);
  assert.ok(g.tick - g.since < api.RULES.bannerTicks, 'the banner is up');
  const scale = 2;
  const opts = optsFor(80, 25);
  const rest = reference(g, opts, scale);
  const cache = api.createGlideCache();
  const cw = api.CELL_W * scale;
  const ch = api.CELL_H * scale;
  const buf = api.playingScreen(g, opts);
  const cam = api.cameraFor(g.level, g.player, opts.cols, opts.rows - TOP);
  const cells = [];
  for (let x = 0; x < buf.cols; x++) cells.push([x, 0]);
  cells.push([g.player.x - cam.x, g.player.y - cam.y + TOP]);
  let banner = 0;
  for (let x = 0; x < buf.cols; x++) {
    if (api.get(buf, x, 2).attr === api.attr(15, 1)) { cells.push([x, 2]); banner++; }
  }
  assert.ok(banner > 20, 'banner cells found: ' + banner);
  let moved = 0;
  for (const off of [{ x: cw, y: 0 }, { x: -cw / 2, y: ch / 4 }, { x: 3, y: -ch }, { x: 0, y: 5 }, { x: 1, y: 1 }]) {
    const out = api.glideFrame(cache, g, opts, scale, off, null);
    for (const [cx, cy] of cells) {
      for (let y = cy * ch; y < (cy + 1) * ch; y++) {
        const a = px(out.frame).subarray(y * out.frame.width + cx * cw, y * out.frame.width + (cx + 1) * cw);
        const b = px(rest).subarray(y * rest.width + cx * cw, y * rest.width + (cx + 1) * cw);
        assert.deepEqual(Array.from(a), Array.from(b), 'cell ' + cx + ',' + cy + ' for offset ' + JSON.stringify(off));
      }
    }
    if (!same(out.frame, rest)) moved++;
  }
  assert.equal(moved, 5, 'the maze itself did move');
});

test('SCL-2 glide frame: only the maze rows are repainted; the HUD row too when it changed since the last picture', () => {
  const g = played(8, 1, 0);
  g.tick = 4000;
  const opts = optsFor(80, 25);
  const scale = 2;
  const prev = api.playingScreen(g, opts);
  const cache = api.createGlideCache();
  const out = api.glideFrame(cache, g, opts, scale, { x: 5, y: 0 }, prev);
  assert.deepEqual(out.dirty, { x: 0, y: TOP * api.CELL_H * scale, w: 80 * api.CELL_W * scale, h: 24 * api.CELL_H * scale });
  assert.equal(out.buffer.cols, 80);
  g.score += 100;
  const out2 = api.glideFrame(cache, g, opts, scale, { x: 5, y: 0 }, prev);
  assert.deepEqual(out2.dirty, { x: 0, y: 0, w: 80 * api.CELL_W * scale, h: 25 * api.CELL_H * scale });
  const out3 = api.glideFrame(cache, g, opts, scale, { x: 5, y: 0 }, null);
  assert.deepEqual(out3.dirty, { x: 0, y: 0, w: 80 * api.CELL_W * scale, h: 25 * api.CELL_H * scale }, 'without a previous picture everything is repainted');
});

test('SCL-1 glide frame: the cache builds the maze layer once per game state, and a new state is drawn afresh', () => {
  const g = played(8, 1, 100);
  const opts = optsFor(80, 25);
  const cache = api.createGlideCache();
  const a = api.glideFrame(cache, g, opts, 2, { x: 8, y: 0 }, null);
  const copy = copyOf(a.frame);
  const b = api.glideFrame(cache, g, opts, 2, { x: 8, y: 0 }, null);
  assert.equal(a.frame, b.frame, 'the same frame object is reused');
  assert.ok(same(copy, b.frame), 'same state, same offset, same picture');
  api.step(g, { dx: 1, dy: 0, fire: true });
  const c = api.glideFrame(cache, g, opts, 2, { x: 0, y: 0 }, null);
  assert.ok(same(c.frame, reference(g, opts, 2)), 'a game tick later the picture follows the game');
  const d = api.glideFrame(cache, g, optsFor(120, 33), 2, { x: 0, y: 0 }, null);
  assert.ok(same(d.frame, reference(g, optsFor(120, 33), 2)), 'a new view size is drawn afresh');
  assert.equal(d.frame.width, 120 * 16);
});

test('SCL-1 glide frame: bad arguments throw a RangeError before anything is drawn', () => {
  const g = played(8, 1, 0);
  const opts = optsFor(80, 25);
  const cache = api.createGlideCache();
  assert.throws(() => api.glideFrame(cache, null, opts, 2, { x: 0, y: 0 }, null), RangeError);
  assert.throws(() => api.glideFrame(cache, g, { cols: 10, rows: 5 }, 2, { x: 0, y: 0 }, null), RangeError);
  assert.throws(() => api.glideFrame(cache, g, opts, 0, { x: 0, y: 0 }, null), RangeError);
  assert.throws(() => api.glideFrame(cache, g, opts, 2, null, null), RangeError);
  assert.throws(() => api.glideFrame(cache, g, opts, 2, { x: 1.5, y: 0 }, null), RangeError);
  assert.throws(() => api.glideFrame(cache, g, opts, 2, { x: 17, y: 0 }, null), RangeError, 'more than a cell');
  assert.throws(() => api.glideFrame(cache, g, opts, 2, { x: 0, y: -33 }, null), RangeError, 'more than a cell');
});

// ---- F4 (review kipes-S1-R-CODE-r2): the reviewer's test, adopted unchanged ----

// Item 2 / SCL-2: hives, hunters and shots move with the maze. The scenes above hold none of them inside the
// view, so this one puts some inside the view, on its edge cells and one cell outside it on every side
// (the strip a glide reveals), and compares every gliding frame with the same oracle.
test('SCL-2 glide frame: hives, hunters and shots move with the maze, also on the strip a glide reveals', () => {
  const g = played(8, 1, 0);
  g.tick = 4000; // no banner
  const scale = 2;
  const opts = optsFor(80, 25);
  const vh = opts.rows - TOP;
  const cam = api.cameraFor(g.level, g.player, opts.cols, vh);
  const bare = copyOf(reference(Object.assign({}, g, { hives: [], hunters: [], shots: [] }), opts, scale));
  g.hives = [];
  g.hunters = [];
  g.shots = [];
  let k = 0;
  for (const x of [cam.x - 1, cam.x, cam.x + 9, cam.x + opts.cols - 1, cam.x + opts.cols]) {
    for (const y of [cam.y - 1, cam.y, cam.y + 5, cam.y + vh - 1, cam.y + vh]) {
      if (k % 3 === 0) g.hives.push({ x: x, y: y, hp: 1 + (k % 4), wait: 500 });
      else if (k % 3 === 1) g.hunters.push({ x: x, y: y, mood: ['calm', 'hunt', 'scared'][k % 5 % 3], dir: 0, scared: 0 });
      else g.shots.push({ x: x, y: y, facing: 2 });
      k++;
    }
  }
  assert.ok(!same(reference(g, opts, scale), bare), 'the entities are in the picture');
  const cw = api.CELL_W * scale;
  const ch = api.CELL_H * scale;
  const cache = api.createGlideCache();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    for (const f of [1, 0.75, 0.5, 1 / 3, 1 / cw]) {
      const ox = dx * Math.round(cw * f);
      const oy = dy * Math.round(ch * f);
      const out = api.glideFrame(cache, g, opts, scale, { x: ox, y: oy }, null);
      assert.ok(same(out.frame, expectedFrame(g, opts, scale, dx, dy, ox, oy)), 'direction ' + dx + ',' + dy + ' fraction ' + f);
      assert.ok(!same(out.frame, reference(g, opts, scale)), 'the frame is displaced');
    }
  }
});

test('item 4: enemy projectiles move with the maze, also on the strip a glide reveals', () => {
  const g = played(8, 1, 0);
  g.tick = 4000; // no banner
  const scale = 2;
  const opts = optsFor(80, 25);
  const vh = opts.rows - TOP;
  const cam = api.cameraFor(g.level, g.player, opts.cols, vh);
  const bare = copyOf(reference(Object.assign({}, g, { hives: [], hunters: [], shots: [], bolts: [] }), opts, scale));
  g.hives = [];
  g.hunters = [];
  g.shots = [];
  g.bolts = [];
  for (const x of [cam.x - 1, cam.x, cam.x + 9, cam.x + opts.cols - 1, cam.x + opts.cols]) {
    for (const y of [cam.y - 1, cam.y, cam.y + 5, cam.y + vh - 1, cam.y + vh]) g.bolts.push({ x: x, y: y, facing: 2, acc: 0, by: 1 });
  }
  assert.ok(!same(reference(g, opts, scale), bare), 'the projectiles are in the picture');
  const cw = api.CELL_W * scale;
  const ch = api.CELL_H * scale;
  const cache = api.createGlideCache();
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    for (const f of [1, 0.75, 0.5, 1 / 3, 1 / cw]) {
      const ox = dx * Math.round(cw * f);
      const oy = dy * Math.round(ch * f);
      const out = api.glideFrame(cache, g, opts, scale, { x: ox, y: oy }, null);
      assert.ok(same(out.frame, expectedFrame(g, opts, scale, dx, dy, ox, oy)), 'direction ' + dx + ',' + dy + ' fraction ' + f);
      assert.ok(!same(out.frame, reference(g, opts, scale)), 'the frame is displaced');
    }
  }
  const rest = api.glideFrame(api.createGlideCache(), g, opts, scale, { x: 0, y: 0 }, null);
  assert.ok(same(rest.frame, reference(g, opts, scale)), 'at rest the picture is the screen');
});
