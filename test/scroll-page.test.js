'use strict';

// v0.2.1 (SCL-1 to SCL-5, SCL-8): the page with a stand-in canvas and an injected clock. The
// stand-in keeps the pixels that putImageData was given (only the rectangle it was told to put), so
// what these tests compare is what a canvas would show.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

// v0.6.0 item 1: the player of these tests has seen the instructions.
const returning = (h) => { h.flow.firstPlay = null; return h; };

const R = api.RULES;
const TOP = R.playfieldY;
const FRAME_MS = 1000 / 60;
const ACROSS_MS = 2000 / 30;

function page(w, h, saved, dpr) {
  const frames = [];
  const listeners = {};
  const shown = { w: 0, h: 0, data: null, puts: 0, rects: [], sizeSets: 0 };
  const canvas = {
    style: {}, width: 0, height: 0,
    getContext: () => ({
      imageSmoothingEnabled: true,
      putImageData: (img, x, y, dx, dy, dw, dh) => {
        if (shown.w !== canvas.width || shown.h !== canvas.height) {
          shown.w = canvas.width;
          shown.h = canvas.height;
          shown.data = new Uint8ClampedArray(shown.w * shown.h * 4);
        }
        assert.equal(img.width, shown.w);
        assert.equal(img.height, shown.h);
        shown.puts++;
        shown.rects.push(dx === undefined ? 'whole' : [dx, dy, dw, dh]);
        const rx = dx === undefined ? 0 : dx;
        const ry = dy === undefined ? 0 : dy;
        const rw = dx === undefined ? shown.w : dw;
        const rh = dx === undefined ? shown.h : dh;
        for (let yy = ry; yy < ry + rh; yy++) {
          const a = (yy * shown.w + rx) * 4;
          shown.data.set(img.data.subarray(a, a + rw * 4), a);
        }
      },
    }),
    addEventListener() {},
  };
  // Count every assignment of the canvas size: assigning it clears a real canvas.
  let cw0 = 0;
  let ch0 = 0;
  Object.defineProperty(canvas, 'width', { get: () => cw0, set: (v) => { cw0 = v; shown.sizeSets++; } });
  Object.defineProperty(canvas, 'height', { get: () => ch0, set: (v) => { ch0 = v; shown.sizeSets++; } });
  const box = new Map(Object.entries(saved || {}).map(([k, v]) => ['mazearcade_' + k, v]));
  const win = {
    innerWidth: w, innerHeight: h, devicePixelRatio: dpr === undefined ? 1 : dpr,
    ImageData: class { constructor(d, wd, ht) { this.data = d; this.width = wd; this.height = ht; } },
    document: { body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas },
    localStorage: { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, v) },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
  };
  let clock = 1000;
  const p = { win, canvas, listeners, box, shown };
  p.frame = (n) => {
    for (let i = 0; i < (n === undefined ? 1 : n); i++) {
      clock += FRAME_MS;
      frames.shift()(clock);
    }
  };
  p.advance = (ms) => {
    clock += ms;
    frames.shift()(clock);
  };
  p.down = (name) => listeners.keydown({ key: name, preventDefault() {} });
  p.up = (name) => listeners.keyup({ key: name });
  p.press = (name) => { p.down(name); p.up(name); p.frame(2); };
  return p;
}

// A game on an open level with a vertical wall far to the right, no hives and no hunters, so that
// nothing but the player's own steps changes the picture.
function openLevel(w, h, wallX, wallY) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) row += y === 0 || y === h - 1 || x === 0 || x === w - 1 || x === wallX || y === wallY ? '#' : '.';
    rows.push(row);
  }
  return { number: 1, w: w, h: h, rows: rows, start: { x: Math.floor(w / 2), y: Math.floor(h / 2) } };
}

function start(p, opts) {
  const o = opts || {};
  const h = returning(api.boot(p.win, { seed: 2 }));
  // v0.5.0 item 10: lighting is on by default; these tests compare the glide with the unlit picture.
  h.flow.settings.lighting = false;
  if (o.settings) Object.assign(h.flow.settings, o.settings);
  p.frame(2);
  p.press('Enter');
  const g = h.flow.game;
  g.level = openLevel(241, 71, o.wallX === undefined ? 150 : o.wallX, o.wallY);
  g.player.x = o.x === undefined ? 125 : o.x;
  g.player.y = o.y === undefined ? 37 : o.y;
  g.hives = [];
  g.hunters = [];
  g.shots = [];
  g.tick = 3000;
  g.since = 0;
  p.frame(8);
  return h;
}

function viewOf(p, h) {
  return api.playView(p.win.innerWidth, p.win.innerHeight, p.win.devicePixelRatio, h.flow.settings.zoom);
}

function referenceNow(p, h) {
  const view = viewOf(p, h);
  const inPlay = h.flow.mode === 'playing' || h.flow.mode === 'paused';
  const scale = inPlay ? view.scale : api.fitScale(p.win.innerWidth, p.win.innerHeight, p.win.devicePixelRatio);
  const buf = api.screenFor(h.flow, view);
  return api.rasterize(buf, scale);
}

const same = (p, ref) => p.shown.w === ref.width && p.shown.h === ref.height && Buffer.compare(Buffer.from(p.shown.data.buffer), Buffer.from(ref.data.buffer)) === 0;

// The pixel column of the first lit pixel in a canvas row: where the wall bar is.
function rowBar(data, w, y) {
  const row = new Uint32Array(data.buffer, data.byteOffset + y * w * 4, w);
  for (let x = 0; x < w; x++) if (row[x] !== 0xff000000) return x;
  return -1;
}

// The pixel row of the first lit pixel in a canvas column: where a horizontal wall bar is.
function colBar(data, w, h, x) {
  const px = new Uint32Array(data.buffer, data.byteOffset, w * h);
  for (let y = 2 * api.CELL_H * 2; y < h; y++) if (px[y * w + x] !== 0xff000000) return y;
  return -1;
}

const barX = (p, y) => rowBar(p.shown.data, p.shown.w, y);

// ---- SMOOTH: the glide on the page ----

test('SCL-1 page: while the player walks the maze slides across in steps of at most half a cell, never back, at a steady speed', () => {
  for (const zoom of [1, 2, 3]) {
    const p = page(1280, 800);
    const h = start(p, { settings: { zoom: zoom } });
    const scale = viewOf(p, h).scale;
    const cw = api.CELL_W * scale;
    const y = (TOP + 3) * api.CELL_H * scale + 2;
    const before = barX(p, y);
    assert.ok(before > 0, 'the wall bar is on the canvas');
    p.down('ArrowRight');
    const xs = [before];
    const px0 = h.flow.game.player.x;
    for (let i = 0; i < 90; i++) {
      p.frame();
      xs.push(barX(p, y));
    }
    assert.ok(h.flow.game.player.x - px0 >= 14, 'the player walked: ' + (h.flow.game.player.x - px0) + ' cells');
    const steps = [];
    for (let i = 1; i < xs.length; i++) steps.push(xs[i - 1] - xs[i]);
    assert.ok(steps.every((d) => d >= 0), 'the maze never moves back, scale ' + scale + ': ' + steps.join());
    assert.ok(steps.every((d) => d <= cw / 2), 'no frame moves more than half a cell, scale ' + scale + ': ' + steps.join());
    const ideal = cw / 4;
    const mid = steps.slice(20);
    assert.ok(mid.every((d) => Math.abs(d - ideal) <= 1.0001), 'a steady ' + ideal + ' pixels a frame, scale ' + scale + ': ' + mid.join());
    assert.ok(mid.filter((d) => d > 0).length === mid.length, 'it never stands still in mid-walk');
  }
});

test('SCL-1 page: a step glides for one player step time, then the picture is exactly the v0.2.0 picture', () => {
  const p = page(1280, 800);
  const h = start(p);
  p.down('ArrowRight');
  p.frame(1);
  p.up('ArrowRight');
  assert.equal(h.flow.game.player.x, 126);
  let gliding = 0;
  for (let i = 0; i < 12; i++) {
    p.frame();
    if (!same(p, referenceNow(p, h))) gliding++;
  }
  assert.ok(gliding === 3 || gliding === 4, 'the two-tick glide took ' + gliding + ' displaced frames of 1/60 s');
  assert.ok(same(p, referenceNow(p, h)), 'at rest the canvas is the reference picture');
});

test('SCL-1 page: a diagonal step glides on both axes together', () => {
  const p = page(1280, 800);
  const h = start(p, { x: 100, y: 30, wallX: 130, wallY: 40 });
  const yRow = (TOP + 3) * 32 + 2; // a row that crosses the vertical wall only
  const xCol = 5 * 16 + 4; // a column that crosses the horizontal wall only
  p.down('ArrowRight');
  p.down('ArrowDown');
  const fractions = [];
  for (let i = 0; i < 5; i++) {
    p.frame();
    const ref = referenceNow(p, h);
    const dx = barX(p, yRow) - rowBar(ref.data, ref.width, yRow);
    const dy = colBar(p.shown.data, p.shown.w, p.shown.h, xCol) - colBar(ref.data, ref.width, ref.height, xCol);
    fractions.push([dx / 16, dy / 32]);
  }
  p.up('ArrowRight');
  p.up('ArrowDown');
  assert.ok(h.flow.game.player.y > 30 && h.flow.game.player.x > 100, 'a diagonal step was made');
  const gliding = fractions.filter(([a, b]) => a > 0 && b > 0);
  assert.ok(gliding.length >= 3, 'both axes are displaced together: ' + JSON.stringify(fractions));
  for (const [a, b] of gliding) assert.ok(Math.abs(a - b) <= 0.1, 'the two axes are at the same point of the glide: ' + a + ' and ' + b);
});

test('SCL-1 page: on a display with two device pixels to a CSS pixel the glide is still in whole device pixels and ends at the v0.2.0 picture', () => {
  const p = page(640, 400, undefined, 2);
  const h = start(p, { settings: { zoom: 1 } });
  const scale = viewOf(p, h).scale;
  assert.equal(scale, 1);
  const y = (TOP + 3) * api.CELL_H * scale + 2;
  p.down('ArrowRight');
  const xs = [barX(p, y)];
  for (let i = 0; i < 40; i++) {
    p.frame();
    xs.push(barX(p, y));
  }
  const steps = [];
  for (let i = 1; i < xs.length; i++) steps.push(xs[i - 1] - xs[i]);
  assert.ok(steps.every((d) => d >= 0 && d <= api.CELL_W * scale / 2), 'half a cell at most, never back: ' + steps.join());
  assert.ok(steps.some((d) => d > 0));
  p.up('ArrowRight');
  p.frame(20);
  assert.ok(same(p, referenceNow(p, h)));
  assert.equal(p.canvas.style.width, p.shown.w / 2 + 'px');
});

// ---- SCL-2: what moves and what stays ----

test('SCL-2 page: during a glide the HUD row and the player\'s face are those of the v0.2.0 picture, and only the maze is displaced', () => {
  const p = page(1280, 800);
  const h = start(p);
  const scale = 2;
  const cw = api.CELL_W * scale;
  const ch = api.CELL_H * scale;
  const view = viewOf(p, h);
  p.down('ArrowRight');
  let displaced = 0;
  for (let i = 0; i < 40; i++) {
    p.frame();
    const ref = referenceNow(p, h);
    const buf = api.playingScreen(h.flow.game, { cols: view.cols, rows: view.rows, hi: 0 });
    const cam = api.cameraFor(h.flow.game.level, h.flow.game.player, view.cols, view.rows - TOP);
    const cells = [];
    for (let x = 0; x < view.cols; x++) cells.push([x, 0]);
    cells.push([h.flow.game.player.x - cam.x, h.flow.game.player.y - cam.y + TOP]);
    for (const [cx, cy] of cells) {
      for (let yy = cy * ch; yy < (cy + 1) * ch; yy++) {
        const a = Array.from(new Uint32Array(p.shown.data.buffer, (yy * p.shown.w + cx * cw) * 4, cw));
        const b = Array.from(new Uint32Array(ref.data.buffer, (yy * ref.width + cx * cw) * 4, cw));
        assert.deepEqual(a, b, 'cell ' + cx + ',' + cy + ' frame ' + i);
      }
    }
    assert.ok(buf.cols === view.cols);
    if (!same(p, ref)) displaced++;
  }
  assert.ok(displaced > 20, 'the maze was displaced in ' + displaced + ' frames');
});

test('SCL-2 page: the new-level banner stays put while the maze glides under it', () => {
  const p = page(1280, 800);
  const h = start(p);
  const g = h.flow.game;
  g.tick = 3000;
  g.since = g.tick - 5;
  g.hives = [{ x: 140, y: 37, hp: 3, wait: 50 }];
  const view = viewOf(p, h);
  const ch = 32;
  const cw = 16;
  p.down('ArrowRight');
  let seenBanner = 0;
  for (let i = 0; i < 24; i++) {
    p.frame();
    if (g.tick - g.since >= R.bannerTicks) break;
    const ref = referenceNow(p, h);
    const buf = api.playingScreen(g, { cols: view.cols, rows: view.rows, hi: 0 });
    for (let x = 0; x < view.cols; x++) {
      if (api.get(buf, x, 2).attr !== api.attr(15, 1)) continue;
      seenBanner++;
      for (let yy = 2 * ch; yy < 3 * ch; yy++) {
        const a = Array.from(new Uint32Array(p.shown.data.buffer, (yy * p.shown.w + x * cw) * 4, cw));
        const b = Array.from(new Uint32Array(ref.data.buffer, (yy * ref.width + x * cw) * 4, cw));
        assert.deepEqual(a, b, 'banner cell ' + x + ' frame ' + i);
      }
    }
  }
  assert.ok(seenBanner > 100, 'banner cells checked: ' + seenBanner);
});

// ---- SCL-4: at rest ----

test('SCL-4 page: whenever nothing glides the canvas is the v0.2.0 picture, at font sizes 1, 2 and AUTO', () => {
  for (const zoom of [1, 2, 0]) {
    const p = page(1280, 800);
    const h = start(p, { settings: { zoom: zoom } });
    assert.ok(same(p, referenceNow(p, h)), 'rest at the start, zoom ' + zoom);
    let rest = 0;
    let glide = 0;
    const walk = ['ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
    for (const key of walk) {
      p.down(key);
      for (let i = 0; i < 20; i++) {
        p.frame();
        if (same(p, referenceNow(p, h))) rest++; else glide++;
      }
      p.up(key);
      for (let i = 0; i < 12; i++) p.frame();
      assert.ok(same(p, referenceNow(p, h)), 'at rest after ' + key + ', zoom ' + zoom);
    }
    assert.ok(glide > 20, 'there were gliding frames, zoom ' + zoom + ': ' + glide);
  }
});

// ---- SCL-8: cost at rest ----

test('SCL-8 page: at rest with nothing changed a frame paints nothing; a tick at rest paints only what changed', () => {
  const p = page(1280, 800);
  const h = start(p);
  p.frame(40);
  const n = p.shown.puts;
  p.frame(60);
  assert.equal(p.shown.puts, n, 'sixty idle frames put nothing on the canvas');
  assert.equal(h.flow.mode, 'playing');
});

// ---- SCL-5: STEP is v0.2.0 ----

test('SCL-5 page: with SCROLL on STEP every painted frame is the v0.2.0 frame and a frame without a tick paints nothing', () => {
  const p = page(1280, 800);
  const h = start(p, { settings: { scroll: 1 } });
  p.down('ArrowRight');
  let painted = 0;
  let idleFramesPainted = 0;
  for (let i = 0; i < 90; i++) {
    const ticks = h.flow.game.tick;
    const puts = p.shown.puts;
    p.frame();
    if (p.shown.puts !== puts) {
      painted++;
      assert.ok(same(p, referenceNow(p, h)), 'frame ' + i + ' equals the v0.2.0 frame');
    }
    if (h.flow.game.tick === ticks && p.shown.puts !== puts) idleFramesPainted++;
    assert.ok(same(p, referenceNow(p, h)), 'the canvas is always the v0.2.0 picture, frame ' + i);
  }
  assert.ok(painted >= 12, 'painted ' + painted);
  assert.equal(idleFramesPainted, 0);
  assert.ok(h.flow.game.player.x >= 138);
});

// ---- SCL-3: snap cases ----

test('SCL-3 page: at a level edge the view does not move and the player steps from cell to cell as in v0.2.0', () => {
  const p = page(1280, 800);
  const h = start(p, { x: 30, y: 37 });
  p.down('ArrowLeft');
  const g = h.flow.game;
  let moved = 0;
  for (let i = 0; i < 40; i++) {
    const x = g.player.x;
    p.frame();
    if (g.player.x !== x) moved++;
    assert.ok(same(p, referenceNow(p, h)), 'frame ' + i + ' at the level edge');
  }
  assert.ok(moved >= 5 && g.player.x < 30);
  assert.equal(api.cameraFor(g.level, g.player, 80, 24).x, 0);
});

test('SCL-3 page: a font size change shows the new view at once, and the next step glides again', () => {
  const p = page(1280, 800);
  const h = start(p);
  p.down('ArrowRight');
  p.frame(4);
  p.press('+');
  const zoom = h.flow.settings.zoom;
  assert.ok(zoom > 0);
  assert.ok(same(p, referenceNow(p, h)), 'the frame after the change is the new view at rest');
  p.frame(1);
  p.up('ArrowRight');
  p.frame(30);
  assert.ok(same(p, referenceNow(p, h)));
});

test('SCL-3 page: a window resize shows the new view at once', () => {
  const p = page(1280, 800);
  const h = start(p);
  p.down('ArrowRight');
  p.frame(6);
  p.win.innerWidth = 1600;
  p.win.innerHeight = 900;
  p.listeners.resize();
  assert.ok(same(p, referenceNow(p, h)), 'right after the resize');
  p.frame(1);
  p.up('ArrowRight');
  p.frame(30);
  assert.ok(same(p, referenceNow(p, h)));
});

test('SCL-3 page: a respawn after a lost life shows the view at once, even one cell from where the player fell', () => {
  const p = page(1280, 800);
  const h = start(p);
  const g = h.flow.game;
  g.lives = 3;
  g.level.start = { x: 126, y: 37 };
  g.player.x = 125;
  g.player.y = 37;
  g.tick = 1000;
  g.hunters = [{ x: 125, y: 37, mood: 'hunt', dir: 0, scared: 0 }];
  g.hives = [{ x: 200, y: 50, hp: 3, wait: 900 }];
  p.frame(1);
  assert.equal(g.lives, 2, 'a life was lost');
  assert.equal(g.player.x, 126, 'back on the start cell, one cell away');
  assert.ok(same(p, referenceNow(p, h)), 'the frame after the respawn is the v0.2.0 picture');
  p.frame(1);
  assert.ok(same(p, referenceNow(p, h)), 'and the next');
});

test('SCL-3 page: a new level shows its view at once', () => {
  const p = page(1280, 800);
  const h = start(p);
  const g = h.flow.game;
  p.down('ArrowRight');
  p.frame(8);
  p.up('ArrowRight');
  g.status = 'clear';
  p.frame(2);
  assert.equal(h.flow.game.level.number, 2);
  assert.ok(same(p, referenceNow(p, h)), 'the new level at its start, at rest');
  p.frame(1);
  assert.ok(same(p, referenceNow(p, h)));
});

test('SCL-3 page: a jump of more than one cell is shown at once', () => {
  const p = page(1280, 800);
  const h = start(p);
  h.flow.game.player.x += 5;
  p.frame(1);
  assert.ok(same(p, referenceNow(p, h)));
});

test('SCL-3 page: pausing in the middle of a glide finishes it at once, and the pause menu is not displaced', () => {
  const p = page(1280, 800);
  const h = start(p);
  p.down('ArrowRight');
  p.frame(3);
  p.up('ArrowRight');
  assert.ok(!same(p, referenceNow(p, h)), 'a glide is in progress');
  p.down('p');
  p.up('p');
  p.frame(2);
  assert.equal(h.flow.mode, 'paused');
  assert.ok(same(p, referenceNow(p, h)), 'the paused picture is the reference');
  p.down('p');
  p.up('p');
  p.frame(2);
  assert.equal(h.flow.mode, 'playing');
  assert.ok(same(p, referenceNow(p, h)), 'the first frames after resuming is at rest: the glide that was cut short does not start again');
  p.frame(10);
  assert.ok(same(p, referenceNow(p, h)), 'resumed at rest');
});

test('SCL-3 page: the game ending in the middle of a glide finishes it at once', () => {
  const p = page(1280, 800);
  const h = start(p);
  const g = h.flow.game;
  g.lives = 1;
  g.tick = 1000;
  p.down('ArrowRight');
  p.frame(3);
  p.up('ArrowRight');
  assert.ok(!same(p, referenceNow(p, h)), 'a glide is in progress before the final contact');
  g.hunters = [{ x: g.player.x, y: g.player.y, mood: 'hunt', dir: 0, scared: 0 }];
  p.frame(2);
  assert.ok(['entry', 'gameover'].includes(h.flow.mode), h.flow.mode);
  assert.ok(same(p, referenceNow(p, h)));
});

test('SCL-3 page: pausing by losing window focus mid-glide finishes it at once', () => {
  const p = page(1280, 800);
  const h = start(p);
  p.down('ArrowRight');
  p.frame(3);
  p.listeners.blur();
  assert.equal(h.flow.mode, 'paused');
  assert.ok(same(p, referenceNow(p, h)));
});

// ---- R1 and R2 (review kipes-S1-R-CODE-r2): the reviewer's tests, adopted unchanged ----

// R1. The tracker keeps the camera it last saw in SMOOTH. One step taken in STEP and a switch back to SMOOTH
// must not start a glide: the player has not moved since the pause.
test('SCL-3, SCL-5 page: switching SCROLL from STEP back to SMOOTH after one step does not start a glide', () => {
  const p = page(1280, 800);
  const h = start(p);
  const setScroll = (want) => {
    p.press('p');
    assert.equal(h.flow.mode, 'paused');
    p.press('ArrowDown');
    p.press('Enter');
    assert.equal(h.flow.mode, 'settings');
    for (let i = 0; i < 6; i++) p.press('ArrowDown'); // v0.6.0 amendment 1
    p.press('ArrowRight');
    assert.equal(h.flow.settings.scroll, want);
    p.press('Escape');
    p.press('p');
    assert.equal(h.flow.mode, 'playing');
  };
  setScroll(1);
  const x = h.flow.game.player.x;
  p.down('ArrowRight');
  p.frame(2);
  p.up('ArrowRight');
  p.frame(8);
  assert.equal(h.flow.game.player.x, x + 1, 'one step in STEP');
  assert.ok(same(p, referenceNow(p, h)), 'STEP shows the step at once');
  setScroll(0);
  assert.equal(h.flow.game.player.x, x + 1, 'the player has not moved since');
  assert.ok(same(p, referenceNow(p, h)), 'resumed in SMOOTH at rest: no step, no glide');
  for (let i = 0; i < 8; i++) {
    p.frame(1);
    assert.ok(same(p, referenceNow(p, h)), 'frame ' + i + ' after the resume is the v0.2.0 picture');
  }
});

// R2. A pause by loss of focus runs no tick. If the resume is the first thing the next tick sees, the glide
// that the pause cut short must not run again.
test('SCL-3 page: a glide cut short by losing window focus does not start again on the resume', () => {
  const p = page(1280, 800);
  const h = start(p);
  p.down('ArrowRight');
  p.frame(3);
  assert.ok(!same(p, referenceNow(p, h)), 'a glide is in progress');
  p.listeners.blur();
  assert.equal(h.flow.mode, 'paused');
  assert.ok(same(p, referenceNow(p, h)), 'the paused picture is the reference');
  p.down('p');
  p.up('p');
  for (let i = 0; i < 8; i++) {
    p.frame(1);
    if (h.flow.mode === 'playing') assert.ok(same(p, referenceNow(p, h)), 'frame ' + i + ' after the resume is at rest');
  }
  assert.equal(h.flow.mode, 'playing');
});

// ---- F5 (review kipes-S1-R-CODE-r2, owner decision b): the first tick after a glide ----

// Walks one step and brings the clock, in steps of 1 ms, to `ms` after the step (the step is the
// tick that moved the player). Returns the page, the handle and the time reached.
function walkOneStepTo(ms) {
  const p = page(1280, 800);
  const h = start(p);
  const g = h.flow.game;
  const x0 = g.player.x;
  p.down('ArrowRight');
  let guard = 0;
  while (g.player.x === x0 && guard++ < 200) p.advance(1);
  assert.equal(g.player.x, x0 + 1, 'the step was made');
  p.up('ArrowRight');
  const stepTick = g.tick;
  const elapsed = () => (g.tick - stepTick) * 1000 / R.tickHz + h.loop.acc / R.tickHz;
  while (elapsed() < ms && guard++ < 400) p.advance(1);
  assert.ok(elapsed() >= ms && elapsed() < ms + 40, 'the clock is ' + elapsed() + ' ms after the step');
  return { p, h, g, elapsed };
}

test('SCL-8 page (F5): when the last gliding frame already shows the rest picture the next frame paints nothing new and does not touch the canvas size', () => {
  // At scale 2 a 16-pixel offset rounds to zero past 64.58 ms of this 66.67 ms glide.
  const { p, h, g, elapsed } = walkOneStepTo(65);
  assert.ok(elapsed() < ACROSS_MS, 'still inside the glide');
  assert.ok(same(p, referenceNow(p, h)), 'the last gliding frame shows the at-rest picture');
  let guard = 0;
  while (elapsed() < 66.25 && guard++ < 100) p.advance(0.1); // the last gliding frames, offset 0, still paint
  assert.ok(same(p, referenceNow(p, h)));
  const sizeSets = p.shown.sizeSets;
  const rects = p.shown.rects.length;
  while (elapsed() < ACROSS_MS + 0.05 && guard++ < 400) p.advance(0.1); // across the end of the glide
  const puts = p.shown.puts;
  while (elapsed() < 100 && guard++ < 400) {
    p.advance(1);
    assert.ok(same(p, referenceNow(p, h)), 'the canvas is the v0.2.0 picture at ' + elapsed() + ' ms');
  }
  assert.equal(p.shown.sizeSets, sizeSets, 'the canvas size was not assigned again');
  assert.ok(p.shown.rects.slice(rects).every((r) => Array.isArray(r)), 'no whole-canvas paint');
  assert.equal(p.shown.puts, puts, 'after the glide nothing was put on the canvas: it already showed the picture');
  // A tick that changes something now paints only what changed, as in v0.2.0.
  // Two changes far apart: the rectangle that covers both holds unchanged cells too, and their
  // pixels must be those of the picture on the canvas (the reference frame was kept in step).
  g.score += 10;
  g.hunters.push({ x: g.player.x + 30, y: g.player.y + 4, mood: 'calm', dir: 0, scared: 0 }); // beyond the wall bar
  p.advance(40);
  assert.ok(p.shown.puts > puts);
  const last = p.shown.rects[p.shown.rects.length - 1];
  assert.ok(Array.isArray(last), 'a dirty rectangle, not the whole canvas: ' + last);
  assert.ok(last[3] < 800, 'smaller than the canvas');
  assert.equal(p.shown.sizeSets, sizeSets);
  assert.ok(same(p, referenceNow(p, h)));
});

test('SCL-4 page (F5): when the last gliding frame still had an offset the first rest frame is a whole paint of the v0.2.0 picture', () => {
  const { p, h, elapsed } = walkOneStepTo(56);
  assert.ok(!same(p, referenceNow(p, h)), 'the last gliding frame is displaced');
  const puts = p.shown.puts;
  const rects = p.shown.rects.length;
  p.advance(Math.ceil(ACROSS_MS + 1 - elapsed())); // one frame from the displaced picture to the end of the glide
  assert.ok(elapsed() >= ACROSS_MS);
  assert.ok(same(p, referenceNow(p, h)), 'the canvas is the v0.2.0 picture');
  assert.ok(p.shown.puts > puts, 'something was painted');
  const after = p.shown.rects.slice(rects);
  assert.ok(after.some((r) => r === 'whole'), 'a whole paint ended the glide');
});

// Hold keys until the tick that moves the player, then release them. The
// injected clock measures elapsed time from that tick, across later ticks.
function takeTimedStep(p, h, keys, dx, dy) {
  const g = h.flow.game;
  const { x, y } = g.player;
  for (const key of keys) p.down(key);
  for (let i = 0; i < 150 && g.player.x === x && g.player.y === y; i++) p.advance(1);
  for (const key of keys) p.up(key);
  assert.deepEqual([g.player.x, g.player.y], [x + dx, y + dy], 'exactly the requested step was made');
  const movedAt = g.tick;
  const elapsed = () => ((g.tick - movedAt) * 1000 + h.loop.acc) / R.tickHz;
  return (ms) => {
    for (let i = 0; i < 150 && elapsed() < ms; i++) p.advance(1);
    assert.ok(elapsed() >= ms && elapsed() < ms + 1.001, 'clock reached ' + elapsed() + ' ms');
    assert.deepEqual([g.player.x, g.player.y], [x + dx, y + dy], 'the player took only one step');
  };
}

test('item 4 page: a diagonal step with the camera held at the top glides across for three ticks', () => {
  const p = page(1280, 800);
  const h = start(p, { x: 100, y: 6, wallX: 130 });
  const view = viewOf(p, h);
  const g = h.flow.game;
  const before = api.cameraFor(g.level, g.player, view.cols, view.rows - TOP);
  const advanceTo = takeTimedStep(p, h, ['ArrowRight', 'ArrowDown'], 1, 1);
  const after = api.cameraFor(g.level, g.player, view.cols, view.rows - TOP);
  assert.deepEqual(after, { x: before.x + 1, y: 0 });
  assert.equal(before.y, 0);
  const row = (TOP + 3) * api.CELL_H * view.scale + 2;
  advanceTo(70);
  const rest = referenceNow(p, h);
  assert.ok(barX(p, row) > rowBar(rest.data, rest.width, row), 'the vertical wall still witnesses the across glide');
  advanceTo(100);
  assert.ok(same(p, referenceNow(p, h)), 'the maze reaches its rest picture by 100 ms');
});

test('item 4 page: a step down still displaces a horizontal wall at 70 and 90 ms and is at rest at 100 ms', () => {
  const p = page(1280, 800);
  const h = start(p, { wallX: 200, wallY: 46 });
  const advanceTo = takeTimedStep(p, h, ['ArrowDown'], 0, 1);
  const column = 5 * api.CELL_W * viewOf(p, h).scale + 4;
  for (const ms of [70, 90]) {
    advanceTo(ms);
    const rest = referenceNow(p, h);
    const wall = colBar(rest.data, rest.width, rest.height, column);
    assert.ok(wall > 0, 'the horizontal wall is visible at rest');
    assert.ok(colBar(p.shown.data, p.shown.w, p.shown.h, column) > wall, 'the wall is displaced at ' + ms + ' ms');
  }
  advanceTo(100);
  assert.ok(same(p, referenceNow(p, h)), 'the canvas is the reference at 100 ms');
});

test('item 4 page: one step down glides for five or six frames before reaching the rest picture', () => {
  const p = page(1280, 800);
  const h = start(p, { wallX: 200, wallY: 46 });
  takeTimedStep(p, h, ['ArrowDown'], 0, 1);
  let displaced = 0;
  for (let i = 0; i < 8; i++) {
    if (!same(p, referenceNow(p, h))) displaced++;
    p.frame();
  }
  assert.ok(displaced === 5 || displaced === 6, 'displaced frames: ' + displaced);
  assert.ok(same(p, referenceNow(p, h)), 'the final picture is exactly the reference');
});

test('item 4 page: one step right or left is displaced at 60 ms and at rest at 70 ms', () => {
  for (const [key, dx] of [['ArrowRight', 1], ['ArrowLeft', -1]]) {
    const p = page(1280, 800);
    const h = start(p);
    const advanceTo = takeTimedStep(p, h, [key], dx, 0);
    const row = (TOP + 3) * api.CELL_H * viewOf(p, h).scale + 2;
    advanceTo(60);
    const rest = referenceNow(p, h);
    const wall = rowBar(rest.data, rest.width, row);
    assert.ok(wall > 0, 'the wall is visible in the rest picture');
    assert.ok(dx * (barX(p, row) - wall) > 0, 'the wall is still displaced at 60 ms');
    advanceTo(70);
    assert.ok(same(p, referenceNow(p, h)), 'the canvas is the reference at 70 ms');
  }
});
