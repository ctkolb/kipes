'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');

// v0.6.0 item 1: the player of these tests has seen the instructions.
const returning = (h) => { h.flow.firstPlay = null; return h; };

// Instrument the glyph loop without adding a counter to the shipping script.
function display(cols = 80, rows = 25, source = readFileSync(require.resolve('../src/game.js'), 'utf8')) {
  const stats = { cells: 0, puts: [] };
  const marker = 'const glyph = hasGlyph(b.codes[i])';
  assert.ok(source.includes(marker));
  const mod = { exports: {} };
  new Function('module', 'stats', source.replace(marker, 'stats.cells++; ' + marker))(mod, stats);
  const events = {};
  const listen = (name, fn) => { events[name] = fn; };
  const canvas = { style: {}, addEventListener: listen, getContext: () => ctx };
  const ctx = {
    putImageData(img, dx, dy, x = 0, y = 0, w = canvas.width, h = canvas.height) {
      assert.equal(dx, 0); assert.equal(dy, 0);
      stats.puts.push({ x, y, w, h });
      if (canvas.data?.length !== img.data.length) canvas.data = Buffer.alloc(img.data.length);
      for (let row = y; row < y + h; row++) {
        const start = (row * canvas.width + x) * 4;
        canvas.data.set(img.data.subarray(start, start + w * 4), start);
      }
    },
  };
  const win = {
    innerWidth: cols * 8, innerHeight: rows * 16, devicePixelRatio: 1,
    navigator: { maxTouchPoints: 1, userAgent: 'Chrome/140' },
    document: { body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas, cookie: '' },
    ImageData: class { constructor(data) { this.data = data; } },
    addEventListener: listen, requestAnimationFrame(fn) { events.frame = fn; },
  };
  const { flow } = returning(mod.exports.boot(win, { seed: 42 }));
  function frame(ms) {
    stats.cells = 0;
    stats.puts = [];
    events.frame(ms);
  }
  function key(key, ms) {
    events.keydown({ key }); frame(ms); events.keyup({ key });
  }
  frame(0); key('Enter', 34);
  assert.ok(stats.cells > 0 && stats.puts.length > 0);
  return { flow, canvas, events, stats, frame, key, win };
}
module.exports = display;

if (require.main === module) {
  test('15, 17: an unchanged touch tick neither rasters nor puts pixels', () => {
    const p = display();
    p.frame(67);
    assert.equal(p.flow.game.tick, 1);
    assert.deepEqual(p.stats, { cells: 0, puts: [] });
  });

  test('15, 17: isolated maze change paints only the affected neighbourhood', () => {
    const p = display();
    const g = p.flow.game;
    g.since = -100;
    p.frame(67);
    g.level.rows[g.player.y] = g.level.rows[g.player.y].slice(0, g.player.x + 1) +
      '#' + g.level.rows[g.player.y].slice(g.player.x + 2);
    p.frame(100);
    assert.ok(p.stats.cells > 0 && p.stats.cells <= 5);
    assert.ok(p.stats.puts.length > 0);
    for (const r of p.stats.puts) assert.ok(r.y >= 32 && r.w <= 24 && r.h <= 48);
  });

  test('15, 17: incremental pixels match fresh drawings through overlays, glides and resize', () => {
    const p = display(81, 25), ref = display(81, 25);
    function compare(action) {
      action(p); action(ref);
      ref.events.resize();
      assert.ok(p.canvas.data.equals(ref.canvas.data), p.flow.mode + ' tick ' + p.flow.game.tick);
    }
    compare(q => { q.flow.game.score = 123; q.frame(67); });
    compare(q => { q.flow.game.hives.pop(); q.frame(100); });
    compare(q => q.key('ArrowRight', 134));
    compare(q => q.frame(151));
    assert.ok(p.stats.puts.length && p.stats.puts.every(r => r.y >= 32));
    compare(q => q.key('p', 167));
    compare(q => q.key('ArrowDown', 200));
    compare(q => q.key('p', 234));
    compare(q => { q.flow.game.since = -100; q.key('ArrowLeft', 267); });
    for (const ms of [285, 300, 332, 334, 367]) compare(q => q.frame(ms));
    compare(q => { q.win.innerWidth = 656; q.win.innerHeight = 384; q.events.resize(); });
    compare(q => q.frame(400));
  });
}
