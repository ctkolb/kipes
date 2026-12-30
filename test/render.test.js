'use strict';

// DSP-4 rasterizer (no smoothing, integer scale, palette-only pixels); painter and boot with fakes.

const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../src/game.js');

// v0.6.0 item 1: the player of these tests has seen the instructions.
const returning = (h) => { h.flow.firstPlay = null; return h; };

function lcg(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0);
}

function randomBuffer(seed) {
  const next = lcg(seed);
  const codes = Object.keys(game.GLYPHS).map(Number);
  const b = game.createBuffer();
  for (let y = 0; y < 25; y++) {
    for (let x = 0; x < 80; x++) game.put(b, x, y, codes[next() % codes.length], next() & 255);
  }
  return b;
}

// Independent per-pixel model: which palette index should pixel (px,py) have?
function expectedRGBA(b, px, py, scale) {
  const sx = Math.floor(px / scale);
  const sy = Math.floor(py / scale);
  const cell = game.get(b, Math.floor(sx / 8), Math.floor(sy / 16));
  const g = game.GLYPHS[cell.code] || new Array(16).fill(0);
  const on = (g[sy % 16] >> (7 - (sx % 8))) & 1;
  const rgb = game.PALETTE[on ? cell.attr & 15 : cell.attr >> 4];
  return [rgb[0], rgb[1], rgb[2], 255];
}

function assertFrameMatchesModel(b, scale) {
  const f = game.rasterize(b, scale);
  assert.equal(f.width, 640 * scale);
  assert.equal(f.height, 400 * scale);
  assert.equal(f.data.length, f.width * f.height * 4);
  for (let py = 0; py < f.height; py++) {
    for (let px = 0; px < f.width; px++) {
      const i = (py * f.width + px) * 4;
      const want = expectedRGBA(b, px, py, scale);
      if (f.data[i] !== want[0] || f.data[i + 1] !== want[1] || f.data[i + 2] !== want[2] || f.data[i + 3] !== 255) {
        assert.fail('scale ' + scale + ' pixel (' + px + ',' + py + ') = ' + Array.from(f.data.slice(i, i + 4)) + ', want ' + want);
      }
    }
  }
}

test('rasterize at scale 1 returns a 640x400 opaque RGBA frame', () => {
  const f = game.rasterize(game.createBuffer(), 1);
  assert.equal(f.width, 640);
  assert.equal(f.height, 400);
  assert.ok(f.data instanceof Uint8ClampedArray);
  assert.equal(f.data.length, 640 * 400 * 4);
  assert.deepEqual(Array.from(f.data.slice(0, 4)), [0, 0, 0, 255], 'blank cell is black background');
});

test('every pixel of a random frame matches the glyph/palette model at scale 1', () => {
  assertFrameMatchesModel(randomBuffer(1), 1);
});

test('every pixel of a random frame matches the model at scale 2 and scale 3 (integer blocks)', () => {
  assertFrameMatchesModel(randomBuffer(2), 2);
  assertFrameMatchesModel(randomBuffer(3), 3);
});

test('no smoothing: every pixel is exactly a palette colour, alpha 255', () => {
  const palette = new Set(game.PALETTE.map((c) => c[0] + ',' + c[1] + ',' + c[2]));
  const f = game.rasterize(randomBuffer(4), 2);
  const seen = new Set();
  for (let i = 0; i < f.data.length; i += 4) {
    const key = f.data[i] + ',' + f.data[i + 1] + ',' + f.data[i + 2];
    assert.ok(palette.has(key), 'off-palette pixel ' + key);
    assert.equal(f.data[i + 3], 255);
    seen.add(key);
  }
  assert.ok(seen.size > 8, 'random frame exercises many colours');
});

test('cell edges are integer aligned at scale 2: last cell starts at 1264,768', () => {
  const b = game.createBuffer();
  game.put(b, 79, 24, 0xdb, game.attr(15, 0));
  const f = game.rasterize(b, 2);
  const px = (x, y) => Array.from(f.data.slice((y * f.width + x) * 4, (y * f.width + x) * 4 + 4));
  assert.deepEqual(px(1264, 768), [255, 255, 255, 255]);
  assert.deepEqual(px(1279, 799), [255, 255, 255, 255]);
  assert.deepEqual(px(1263, 768), [0, 0, 0, 255]);
  assert.deepEqual(px(1264, 767), [0, 0, 0, 255]);
});

test('glyph bit 7 is the leftmost pixel and row 0 is the top row', () => {
  const b = game.createBuffer();
  game.put(b, 0, 0, 'L'.charCodeAt(0), game.attr(15, 1));
  const f = game.rasterize(b, 1);
  const g = game.GLYPHS['L'.charCodeAt(0)];
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 8; c++) {
      const on = (g[r] >> (7 - c)) & 1;
      const i = (r * 640 + c) * 4;
      assert.deepEqual(Array.from(f.data.slice(i, i + 3)), on ? [255, 255, 255] : [0, 0, 170], 'row ' + r + ' col ' + c);
    }
  }
});

test('a single solid cell paints exactly 128 foreground pixels (scale 1) and 128*k*k at scale k', () => {
  const b = game.createBuffer();
  game.put(b, 5, 3, 0xdb, game.attr(14, 4));
  for (const k of [1, 2, 3]) {
    const f = game.rasterize(b, k);
    let n = 0;
    for (let i = 0; i < f.data.length; i += 4) {
      if (f.data[i] === 255 && f.data[i + 1] === 255 && f.data[i + 2] === 85) n++;
    }
    assert.equal(n, 128 * k * k, 'scale ' + k);
  }
});

test('background colours 8-15 are honoured (no blink)', () => {
  const b = game.createBuffer();
  game.put(b, 0, 0, 0x20, game.attr(0, 12));
  const f = game.rasterize(b, 1);
  assert.deepEqual(Array.from(f.data.slice(0, 4)), [255, 85, 85, 255]);
});

test('a code without a glyph draws background only', () => {
  const b = game.createBuffer();
  assert.equal(game.hasGlyph(0x03), false);
  game.put(b, 0, 0, 0x03, game.attr(15, 1));
  const f = game.rasterize(b, 1);
  for (let r = 0; r < 16; r++) {
    for (let c = 0; c < 8; c++) {
      const i = (r * 640 + c) * 4;
      assert.deepEqual(Array.from(f.data.slice(i, i + 3)), [0, 0, 170]);
    }
  }
});

test('rasterize rejects non-integer, zero, negative and non-numeric scales', () => {
  const b = game.createBuffer();
  for (const bad of [0, -1, 1.5, 2.0000001, NaN, Infinity, '2', null, undefined]) {
    assert.throws(() => game.rasterize(b, bad), RangeError, 'scale ' + String(bad));
  }
});

test('rasterize does not modify the buffer and is deterministic', () => {
  const b = randomBuffer(5);
  const before = Buffer.concat([Buffer.from(b.codes), Buffer.from(b.attrs)]);
  const f1 = game.rasterize(b, 1);
  const f2 = game.rasterize(b, 1);
  const after = Buffer.concat([Buffer.from(b.codes), Buffer.from(b.attrs)]);
  assert.equal(Buffer.compare(before, after), 0);
  assert.equal(Buffer.compare(Buffer.from(f1.data), Buffer.from(f2.data)), 0);
  assert.notEqual(f1.data, f2.data);
});

test('fitScale picks the largest integer device-pixel scale, never below 1', () => {
  assert.equal(game.fitScale(640, 400, 1), 1);
  assert.equal(game.fitScale(1280, 800, 1), 2);
  assert.equal(game.fitScale(1279, 800, 1), 1);
  assert.equal(game.fitScale(1920, 1080, 1), 2);
  assert.equal(game.fitScale(1920, 1080, 2), 5);
  assert.equal(game.fitScale(1280, 800, 1.5), 3);
  assert.equal(game.fitScale(100, 100, 1), 1);
  assert.equal(game.fitScale(1280, 800, undefined), 2);
  assert.equal(game.fitScale(1280, 800, 0), 2);
});

function fakeImageData() {
  return class FakeImageData {
    constructor(data, width, height) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
}

test('paint puts the rasterized frame on the context with putImageData only', () => {
  const calls = [];
  const ctx = { putImageData: (img, x, y) => calls.push([img, x, y]) };
  const frame = game.rasterize(game.titleScreen(), 1);
  game.paint(ctx, frame, fakeImageData());
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], 0);
  assert.equal(calls[0][2], 0);
  assert.equal(calls[0][0].width, 640);
  assert.equal(calls[0][0].height, 400);
  assert.equal(calls[0][0].data, frame.data);
});

function fakeWindow(opts) {
  const ctxCalls = [];
  const ctx = { putImageData: (img, x, y) => ctxCalls.push({ img, x, y }), imageSmoothingEnabled: true };
  const canvas = { style: {}, width: 0, height: 0, getContext: (kind) => (kind === '2d' ? ctx : null) };
  const appended = [];
  const container = { appendChild: (el) => appended.push(el) };
  const listeners = {};
  const win = {
    innerWidth: opts.w,
    innerHeight: opts.h,
    devicePixelRatio: opts.dpr,
    ImageData: fakeImageData(),
    document: {
      body: container,
      getElementById: (id) => (id === 'screen' && opts.withHost ? container : null),
      createElement: (tag) => {
        assert.equal(tag, 'canvas');
        return canvas;
      },
    },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  return { win, ctx, ctxCalls, canvas, appended, container, listeners };
}

test('boot sizes the canvas in whole device pixels, disables smoothing and paints the title', () => {
  const f = fakeWindow({ w: 1280, h: 800, dpr: 1, withHost: true });
  returning(game.boot(f.win));
  assert.equal(f.canvas.width, 1280);
  assert.equal(f.canvas.height, 800);
  assert.equal(f.canvas.style.width, '1280px');
  assert.equal(f.canvas.style.height, '800px');
  assert.equal(f.ctx.imageSmoothingEnabled, false);
  assert.deepEqual(f.appended, [f.canvas]);
  assert.equal(f.ctxCalls.length, 1);
  const want = game.rasterize(game.titleScreen(), 2);
  assert.equal(f.ctxCalls[0].img.width, want.width);
  assert.equal(f.ctxCalls[0].img.height, want.height);
  assert.equal(Buffer.compare(Buffer.from(f.ctxCalls[0].img.data), Buffer.from(want.data)), 0);
});

test('boot on a 2x display keeps the canvas in device pixels and CSS size at half', () => {
  const f = fakeWindow({ w: 640, h: 400, dpr: 2, withHost: false });
  returning(game.boot(f.win));
  assert.equal(f.canvas.width, 1280);
  assert.equal(f.canvas.height, 800);
  assert.equal(f.canvas.style.width, '640px');
  assert.equal(f.canvas.style.height, '400px');
  assert.deepEqual(f.appended, [f.canvas], 'falls back to document.body');
});

test('boot repaints at a new scale when the window is resized', () => {
  const f = fakeWindow({ w: 1280, h: 800, dpr: 1, withHost: true });
  returning(game.boot(f.win));
  assert.equal(typeof f.listeners.resize, 'function');
  f.win.innerWidth = 640;
  f.win.innerHeight = 400;
  f.listeners.resize();
  assert.equal(f.canvas.width, 640);
  assert.equal(f.canvas.height, 400);
  assert.equal(f.ctxCalls.length, 2);
  assert.equal(f.ctxCalls[1].img.width, 640);
  assert.equal(f.appended.length, 1, 'canvas is appended once');
});

// ---- S7: boot wires keys, the fixed-tick loop, the flow and the screens ----

function liveWindow(opts) {
  const f = fakeWindow(Object.assign({ w: 1280, h: 800, dpr: 1, withHost: true }, opts || {}));
  f.frames = [];
  f.win.requestAnimationFrame = (fn) => { f.frames.push(fn); return f.frames.length; };
  f.frame = (t) => {
    assert.ok(f.frames.length > 0, 'a frame is pending');
    f.frames.shift()(t);
  };
  const ev = (key, extra) => Object.assign({ key: key, prevented: false, preventDefault() { this.prevented = true; } }, extra || {});
  f.down = (key, extra) => { const e = ev(key, extra); f.listeners.keydown(e); return e; };
  f.up = (key) => { const e = ev(key); f.listeners.keyup(e); return e; };
  f.last = () => f.ctxCalls[f.ctxCalls.length - 1].img;
  f.lastIsScreen = (buffer, scale) => {
    const want = game.rasterize(buffer, scale || 2);
    const got = f.last();
    return got.width === want.width && Buffer.compare(Buffer.from(got.data), Buffer.from(want.data)) === 0;
  };
  // Runs frames 34 ms apart, so each frame is one tick. `clock` is the time of the last frame.
  f.clock = 0;
  f.ticks = (n) => {
    for (let i = 0; i < n; i++) {
      f.clock += 34;
      f.frame(f.clock);
    }
  };
  return f;
}

function needLive() {
  assert.equal(typeof game.playingScreen, 'function', 'playingScreen must be exported by src/game.js');
}

function openRoomRows(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  return rows;
}

// Starts a game through the page with the Enter key, then swaps in an open room so moves are predictable.
function started(seed) {
  const f = liveWindow();
  const h = returning(game.boot(f.win, { seed: seed === undefined ? 5 : seed }));
  f.frame(0);
  f.down('Enter');
  f.up('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'playing');
  h.flow.game.level = { number: 1, w: 79, h: 23, rows: openRoomRows(79, 23), start: { x: 39, y: 11 } };
  h.flow.game.player = { x: 39, y: 11, facing: 2, moveWait: 0 };
  h.flow.game.hives = [{ x: 70, y: 20, hp: 3, wait: 100000 }];
  return { f, h };
}

test('S7-INT1: boot returns the live flow, keys and loop, and listens for keydown, keyup, blur and resize', () => {
  needLive();
  const f = liveWindow();
  const h = returning(game.boot(f.win, { seed: 1 }));
  assert.equal(h.flow.mode, 'title');
  assert.equal(h.flow.game, null);
  for (const type of ['keydown', 'keyup', 'blur', 'resize']) assert.equal(typeof f.listeners[type], 'function', type);
  assert.equal(f.frames.length, 1, 'one frame is requested at boot');
  assert.equal(f.ctxCalls.length, 1, 'the title is painted once');
  assert.equal(f.lastIsScreen(game.titleScreen()), true);
  assert.deepEqual(h.keys, game.createKeys());
  assert.deepEqual(h.loop, game.createLoop());
  f.frame(0);
  assert.equal(h.loop.last, 0, 'the handle shows the loop that the page drives');
  f.down('ArrowLeft');
  assert.equal(h.keys.held.ArrowLeft, true, 'the handle shows the keys that the page fills');
});

test('S7-IN6: a key event without preventDefault is still handled and never throws', () => {
  needLive();
  const f = liveWindow();
  const h = returning(game.boot(f.win, { seed: 1 }));
  f.listeners.keydown({ key: 'Enter' });
  assert.equal(h.keys.edge, true);
});

test('S7-INT1: every frame asks for the next one, and a quiet title is not repainted', () => {
  needLive();
  const f = liveWindow();
  returning(game.boot(f.win, { seed: 1 }));
  f.frame(0);
  for (let i = 0; i < 10; i++) f.ticks(1);
  assert.equal(f.frames.length, 1, 'exactly one frame is pending after each frame');
  assert.equal(f.ctxCalls.length, 1, 'the title has not changed, so nothing was repainted');
});

test('S7-INT1: Enter on the title starts a game from the given seed and paints the playing screen with its HUD', () => {
  needLive();
  const f = liveWindow();
  const h = returning(game.boot(f.win, { seed: 7 }));
  // v0.5.0 item 10: lighting is on by default; this test compares the unlit picture.
  h.flow.settings.lighting = false;
  f.frame(0);
  f.down('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'playing');
  const want = game.createFlow(7);
  game.flowStep(want, { enter: true });
  assert.equal(h.flow.game.seed, want.game.seed, 'the flow is seeded from opts.seed');
  assert.equal(f.ctxCalls.length, 2);
  assert.equal(f.lastIsScreen(game.playingScreen(h.flow.game)), true);
  assert.equal(f.lastIsScreen(game.titleScreen()), false);
});

test('S7-INT1: without opts the page seeds itself and still starts a game', () => {
  needLive();
  const f = liveWindow();
  const h = returning(game.boot(f.win));
  f.frame(0);
  f.down('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'playing');
  assert.ok(Number.isInteger(h.flow.game.seed));
});

test('S7-HUD1: the painted HUD follows score, lives and level as the game changes', () => {
  needLive();
  const { f, h } = started();
  const first = Buffer.from(f.last().data);
  h.flow.game.score = 250;
  h.flow.game.lives = 2;
  h.flow.game.level.number = 4;
  f.ticks(1);
  assert.equal(f.lastIsScreen(game.playingScreen(h.flow.game)), true);
  assert.notEqual(Buffer.compare(first, Buffer.from(f.last().data)), 0, 'the HUD change reached the canvas');
  const row0 = (() => {
    const b = game.playingScreen(h.flow.game);
    let s = '';
    for (let x = 0; x < 80; x++) s += String.fromCharCode(b.codes[x]);
    return s;
  })();
  assert.match(row0, /SCORE 000250\s+HI 000250\s+LIVES 2\s+LEVEL 4\s+HIVES 1/);
});

test('S7-IN1, S7-INT1: held arrow keys move the player once per sampled tick at the player move rate', () => {
  needLive();
  const { f, h } = started();
  f.down('ArrowRight');
  f.ticks(1);
  assert.equal(h.flow.game.player.x, 40, 'the first tick moves');
  f.ticks(1);
  assert.equal(h.flow.game.player.x, 40, 'then the move timer holds it for one tick');
  f.ticks(1);
  assert.equal(h.flow.game.player.x, 41);
  f.up('ArrowRight');
  f.ticks(6);
  assert.equal(h.flow.game.player.x, 41, 'released: no more movement');
  assert.equal(f.lastIsScreen(game.playingScreen(h.flow.game)), true, 'the player moved on screen');
});

test('S7-IN1, S7-INT1: a held diagonal key moves diagonally, and two held arrows do the same', () => {
  needLive();
  const a = started();
  a.f.down('q');
  a.f.ticks(1);
  assert.deepEqual([a.h.flow.game.player.x, a.h.flow.game.player.y], [38, 10]);
  const b = started();
  b.f.down('ArrowDown');
  b.f.down('ArrowRight');
  b.f.ticks(1);
  assert.deepEqual([b.h.flow.game.player.x, b.h.flow.game.player.y], [40, 12]);
});

test('S7-IN2, S7-INT1: Space held fires in the facing direction, one shot per tick up to the shot cap', () => {
  needLive();
  const { f, h } = started();
  f.down(' ');
  f.ticks(1);
  assert.equal(h.flow.game.shots.length, 1);
  assert.equal(h.flow.game.shots[0].facing, 2);
  f.ticks(5);
  assert.equal(h.flow.game.shots.length, game.RULES.shotCap, 'capped');
  f.up(' ');
  const n = h.flow.game.tick;
  f.ticks(40);
  assert.ok(h.flow.game.tick > n);
  assert.equal(h.flow.game.shots.length, 0, 'no fire after release: the shots flew away');
});

test('S7-IN4, S7-INT1: a held Enter starts the game once; it cannot skip the game-over screen or restart from the title', () => {
  needLive();
  const f = liveWindow();
  const h = returning(game.boot(f.win, { seed: 3 }));
  f.frame(0);
  f.down('Enter');
  for (let i = 0; i < 5; i++) f.down('Enter', { repeat: true });
  f.ticks(1);
  assert.equal(h.flow.mode, 'playing');
  h.flow.game.lives = 1;
  h.flow.game.hunters.push({ x: h.flow.game.player.x, y: h.flow.game.player.y });
  f.ticks(2);
  assert.equal(h.flow.mode, 'gameover');
  assert.equal(f.lastIsScreen(game.gameOverScreen({ score: h.flow.game.score, level: h.flow.game.level.number })), true);
  for (let i = 0; i < 60; i++) {
    f.down('Enter', { repeat: true });
    f.ticks(1);
  }
  assert.equal(h.flow.mode, 'gameover', 'a held Enter does not leave game over');
  f.up('Enter');
  f.ticks(3);
  assert.equal(h.flow.mode, 'gameover');
  f.down('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'title', 'a fresh press returns to the title');
  assert.equal(f.lastIsScreen(game.titleScreen()), true);
  for (let i = 0; i < 30; i++) {
    f.down('Enter', { repeat: true });
    f.ticks(1);
  }
  assert.equal(h.flow.mode, 'title', 'the same held press does not start a game');
  f.up('Enter');
  f.down('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'playing', 'another press starts a new game');
});

test('S7-IN4, S7-INT1: an Enter pressed and released between two frames still starts the game', () => {
  needLive();
  const f = liveWindow();
  const h = returning(game.boot(f.win, { seed: 3 }));
  f.frame(0);
  f.down('Enter');
  f.up('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'playing');
});

test('S7-IN6: mapped keys are prevented so the page does not scroll; other keys and modified keys are left alone (CTL-8)', () => {
  needLive();
  const f = liveWindow();
  returning(game.boot(f.win, { seed: 1 }));
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', 'q', 'e', 'z', 'c',
    'Escape', 'p', 'm', '+', '-', 'w', 'a', 's', 'd']) {
    assert.equal(f.down(key).prevented, true, key + ' keydown is prevented');
  }
  // b, not a: a is a movement key since v0.5.0 item 18.
  for (const key of ['b', 'Tab', 'F5', 'F11', 'Backspace']) assert.equal(f.down(key).prevented, false, key + ' is left to the browser');
  assert.equal(f.down('ArrowLeft', { ctrlKey: true }).prevented, false);
  assert.equal(f.down('c', { metaKey: true }).prevented, false);
});

test('D-9: P and Escape pause the game through the page: no tick runs, the pause menu is painted, and P resumes', () => {
  needLive();
  for (const key of ['p', 'P', 'Escape']) {
    const { f, h } = started();
    const tick = h.flow.game.tick;
    f.down(key);
    f.up(key);
    f.ticks(1);
    assert.equal(h.flow.mode, 'paused', key);
    assert.equal(h.flow.game.tick, tick, key + ': the pausing step runs no tick');
    assert.equal(f.lastIsScreen(game.pausedScreen(h.flow.game, undefined, 0)), true, key + ': the pause menu is on the canvas');
    f.down('ArrowRight');
    f.down(' ');
    f.ticks(10);
    assert.equal(h.flow.game.tick, tick, key + ': a paused game does not tick');
    assert.equal(h.flow.game.player.x, 39, key + ': and does not move');
    f.up('ArrowRight');
    f.up(' ');
    f.down(key);
    f.up(key);
    f.ticks(1);
    assert.equal(h.flow.mode, 'playing', key + ' resumes');
    f.ticks(2);
    assert.equal(h.flow.game.tick, tick + 2, key + ': and the game ticks again');
    assert.equal(f.lastIsScreen(game.playingScreen(h.flow.game)), true);
  }
});

test('D-9: losing window focus pauses a running game at once and paints the pause menu', () => {
  needLive();
  const { f, h } = started();
  const tick = h.flow.game.tick;
  f.listeners.blur();
  assert.equal(h.flow.mode, 'paused');
  assert.equal(f.lastIsScreen(game.pausedScreen(h.flow.game, undefined, 0)), true, 'painted without waiting for a frame');
  f.ticks(5);
  assert.equal(h.flow.game.tick, tick);
  f.down('Enter');
  f.up('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'playing', 'Enter on RESUME goes on');
});

test('S7-IN7: losing window focus releases every held key', () => {
  needLive();
  const { f, h } = started();
  f.down('ArrowRight');
  f.down(' ');
  f.listeners.blur();
  assert.deepEqual(h.keys, game.createKeys(), 'nothing held, nothing waiting');
  f.down('p');
  f.up('p');
  f.ticks(3);
  assert.equal(h.flow.mode, 'playing', 'resumed');
  assert.ok(h.flow.game.tick > 0);
  assert.equal(h.flow.game.player.x, 39, 'no move after blur: the arrow is no longer held');
  assert.equal(h.flow.game.shots.length, 0, 'no shot after blur');
});

test('S7-IN7: blur discards a pending Enter edge, so the title stays and the game does not start', () => {
  needLive();
  const f = liveWindow();
  const h = returning(game.boot(f.win, { seed: 1 }));
  f.frame(0);
  f.down('Enter');
  f.listeners.blur();
  f.ticks(3);
  assert.equal(h.flow.mode, 'title', 'the pending Enter was discarded');
  assert.equal(h.flow.game, null, 'no game exists');
  assert.equal(f.lastIsScreen(game.titleScreen()), true, 'the title stays visible');
  f.down('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'playing', 'a fresh press after blur still starts the game');
});

test('S7-LP2, S7-INT1: a long stall runs at most the catch-up cap of ticks, never a burst', () => {
  needLive();
  const { f, h } = started();
  const tick = h.flow.game.tick;
  f.clock += 60000;
  f.frame(f.clock);
  assert.equal(h.flow.game.tick, tick + game.LOOP.maxCatchUp);
});

test('S7-LP1, S7-INT1: the page runs the simulation at tickHz: one second of frames is tickHz ticks', () => {
  needLive();
  const { f, h } = started();
  const tick = h.flow.game.tick;
  const base = f.clock;
  for (let t = 16; t <= 1000; t += 16) f.frame(base + t);
  f.frame(base + 1000);
  assert.equal(h.flow.game.tick - tick, game.RULES.tickHz);
});

test('S7-INT1: a resize while playing repaints the current screen at the new scale, not the title', () => {
  needLive();
  const { f, h } = started();
  f.ticks(1);
  f.win.innerWidth = 640;
  f.win.innerHeight = 400;
  f.listeners.resize();
  assert.equal(f.canvas.width, 640);
  assert.equal(f.lastIsScreen(game.playingScreen(h.flow.game), 1), true);
});

test('S7-INT1: the whole cycle title, playing, game over, title runs through the page keys only', () => {
  needLive();
  const f = liveWindow();
  const h = returning(game.boot(f.win, { seed: 11 }));
  f.frame(0);
  const modes = [h.flow.mode];
  f.down('Enter'); f.up('Enter'); f.ticks(1); modes.push(h.flow.mode);
  h.flow.game.lives = 1;
  h.flow.game.hunters.push({ x: h.flow.game.player.x, y: h.flow.game.player.y });
  f.ticks(2); modes.push(h.flow.mode);
  f.down('Enter'); f.up('Enter'); f.ticks(1); modes.push(h.flow.mode);
  f.down('Enter'); f.up('Enter'); f.ticks(1); modes.push(h.flow.mode);
  assert.deepEqual(modes, ['title', 'playing', 'gameover', 'title', 'playing']);
});

test('S7-INT1: a window without requestAnimationFrame still boots, draws the title and listens for keys', () => {
  needLive();
  const f = fakeWindow({ w: 1280, h: 800, dpr: 1, withHost: true });
  const h = returning(game.boot(f.win, { seed: 1 }));
  assert.equal(f.ctxCalls.length, 1);
  assert.equal(h.flow.mode, 'title');
  assert.equal(typeof f.listeners.keydown, 'function');
});

test('D-9: an arrow held for the game does not move the pause menu, and keys typed ahead act in order', () => {
  needLive();
  const { f, h } = started();
  f.down('ArrowDown');
  for (let i = 0; i < 3; i++) {
    f.down('ArrowDown', { repeat: true });
    f.ticks(1);
  }
  f.down('p');
  for (let i = 0; i < 12; i++) {
    f.down('ArrowDown', { repeat: true });
    f.ticks(1);
  }
  assert.equal(h.flow.mode, 'paused');
  assert.equal(h.flow.cursor, 0, 'still on RESUME: the arrow was held for the game, not for the menu');
  f.up('ArrowDown');
  f.down('ArrowDown');
  f.ticks(1);
  assert.equal(h.flow.cursor, 1, 'a fresh press moves the cursor');

  // Typed faster than the page ticks: start, pause, down, down, Enter.
  const t = liveWindow();
  const page = returning(game.boot(t.win, { seed: 3 }));
  t.frame(0);
  for (const key of ['Enter', 'Escape', 'ArrowDown', 'ArrowDown', 'Enter']) {
    t.down(key);
    t.up(key);
  }
  const modes = [];
  for (let i = 0; i < 5; i++) {
    t.ticks(1);
    modes.push(page.flow.mode + ':' + page.flow.cursor);
  }
  assert.deepEqual(modes, ['playing:0', 'paused:0', 'paused:1', 'paused:2', 'gameover:2'], 'each key acted on the screen it was typed for');
  assert.equal(page.flow.game.tick, 0);
});

test('D-9: a key pressed in the last moment of a game does not act on the game-over screen', () => {
  needLive();
  const { f, h } = started();
  h.flow.settings.name = 'OLD';
  h.flow.game.score = 500;
  h.flow.game.lives = 1;
  h.flow.game.hunters.push({ x: h.flow.game.player.x, y: h.flow.game.player.y });
  f.down('ArrowUp');
  f.up('ArrowUp');
  f.down('Enter');
  f.up('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'entry', 'the game ended on this tick');
  f.ticks(5);
  assert.equal(h.flow.mode, 'entry', 'the Enter typed during the game did not record the score under the old initials');
  assert.deepEqual(h.flow.scores, []);
  f.down('Enter');
  f.up('Enter');
  f.ticks(1);
  assert.equal(h.flow.mode, 'gameover', 'an Enter typed on the entry screen does');
  assert.equal(h.flow.scores[0].name, 'OLD');
});
