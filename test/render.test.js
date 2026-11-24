'use strict';

// DSP-4 rasterizer (no smoothing, integer scale, palette-only pixels); painter and boot with fakes.

const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../src/game.js');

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
  game.put(b, 0, 0, 0x01, game.attr(15, 1));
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
  game.boot(f.win);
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
  game.boot(f.win);
  assert.equal(f.canvas.width, 1280);
  assert.equal(f.canvas.height, 800);
  assert.equal(f.canvas.style.width, '640px');
  assert.equal(f.canvas.style.height, '400px');
  assert.deepEqual(f.appended, [f.canvas], 'falls back to document.body');
});

test('boot repaints at a new scale when the window is resized', () => {
  const f = fakeWindow({ w: 1280, h: 800, dpr: 1, withHost: true });
  game.boot(f.win);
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
