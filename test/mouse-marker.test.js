'use strict';

// v0.5.0 item 4 (D-15): the aim marker, a dark grey middle dot beside the player on empty floor.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const page = require('./touch-baseline.test.js');

const DOT = 0xfa;
const GREY = api.attr(8, 0);

function playing(options) {
  const p = page(options);
  p.key('Enter');
  const g = p.flow.game;
  const w = 101, h = 61;
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  g.level = { number: 1, w, h, rows, start: { x: 50, y: 30 } };
  g.player = { x: 50, y: 30, facing: 2, moveWait: 0 };
  g.hives = [{ x: 90, y: 50, hp: 3, wait: 100000 }];
  g.hunters = [];
  g.since = -1000;
  p.tick();
  // Canvas point `dx, dy` pixels from the centre of the player's cell, and the cell beside the player.
  const where = () => {
    const cam = api.cameraFor(g.level, g.player, 80, 24);
    return { sx: g.player.x - cam.x, sy: 1 + g.player.y - cam.y };
  };
  const at = (dx, dy) => { const { sx, sy } = where(); return [sx * 8 + 4 + dx, sy * 16 + 8 + dy]; };
  const send = (type, x, y, extra) => p.events[type] && p.events[type]({ type, offsetX: x, offsetY: y, pointerType: 'mouse', pointerId: 1, button: 0, buttons: 0, ...extra });
  const move = (dx, dy, extra) => send('pointermove', ...at(dx, dy), extra);
  // The page's picture must be the plain playing screen, plus the dot in direction d when d is given.
  const shows = (d, note) => {
    const b = api.screenFor(p.flow, { cols: 80, rows: 25 });
    if (d !== undefined) {
      // A missing glyph rasterizes blank, which would let a missing marker pass.
      assert.ok(api.hasGlyph(DOT), 'the dot glyph exists');
      const { sx, sy } = where();
      api.put(b, sx + api.DIRS[d].dx, sy + api.DIRS[d].dy, DOT, GREY);
    }
    try { p.picture(b); } catch (e) { assert.fail('picture: ' + note); }
  };
  return { ...p, at, send, move, shows, where };
}

test('4: the marker glyph is a small dot in the cell centre, apart from the shot dot', () => {
  assert.ok(api.hasGlyph(DOT));
  const lit = api.GLYPHS[DOT].map((row, y) => [y, row]).filter(([, row]) => row !== 0);
  assert.deepEqual(lit, [[7, 0x18]]);
});

test('4: no marker until the mouse moves; then one dot next to the player in the chosen direction', () => {
  const p = playing();
  p.shows(undefined, 'before any move');
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    p.move(Math.round(90 * Math.sin(a)), Math.round(-90 * Math.cos(a)));
    p.tick();
    p.shows(i, 'direction ' + i);
  }
  p.move(0, 0);
  p.tick();
  p.shows(7, 'own cell keeps the last aimed');
  assert.equal(p.flow.game.player.facing, 2);
});

test('4: a movement key or Space hides it until the mouse moves again; other keys and key repeat do not', () => {
  const p = playing();
  const up = () => { p.move(0, -90); p.tick(); };
  let step = 0;
  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'q', 'e', 'z', 'c', 'Home', 'PageUp', 'End', 'PageDown', 'w', 'a', 's', 'd', ' ']) {
    p.move(step++ % 2, -90);
    p.tick();
    p.shows(0, 'shown before ' + key);
    p.key(key);
    p.tick();
    p.shows(undefined, key + ' hides');
    p.move(step % 2, -90);
    p.events.keydown({ key: 'm' });
    p.events.keyup({ key: 'm' });
    p.tick();
    p.shows(0, 'back after ' + key);
  }
  // Mute, both font size keys (back to 1X), an unmapped key and a browser shortcut.
  for (const key of ['m', '+', '-', 'x']) p.key(key);
  p.events.keydown({ key: 'ArrowRight', ctrlKey: true });
  p.tick();
  assert.equal(p.flow.settings.zoom, 1);
  p.shows(0, 'keys the game does not move or fire with');
  // A held key repeats; a mouse move during the hold shows the marker and it stays.
  p.events.keydown({ key: 'ArrowRight' });
  up();
  p.events.keydown({ key: 'ArrowRight', repeat: true });
  p.tick();
  p.shows(0, 'repeat');
  p.events.keyup({ key: 'ArrowRight' });
  p.events.keydown({ key: ' ' });
  p.tick();
  p.shows(undefined, 'Space, still held');
});

test('4: a click or a report of an unmoved pointer does not bring the marker back', () => {
  const p = playing();
  p.send('pointerdown', ...p.at(0, -90), { buttons: 1 });
  p.send('pointerup', ...p.at(0, -90));
  p.tick();
  p.shows(undefined, 'click before any move');
  const [x, y] = p.at(0, -90);
  p.send('pointermove', x + 1, y);
  p.key(' ');
  p.send('pointermove', x + 1, y);
  p.tick();
  p.shows(undefined, 'same place');
});

test('4: drawn only on empty floor', () => {
  const things = {
    wall: (g, x, y) => { const rows = g.level.rows.slice(); rows[y] = rows[y].slice(0, x) + '#' + rows[y].slice(x + 1); g.level = { ...g.level, rows }; },
    hive: (g, x, y) => { g.hives.push({ x, y, hp: 3, wait: 100000 }); },
    hunter: (g, x, y) => { g.hunters.push({ x, y, mood: 'calm', dir: 0, scared: 0, wait: 100000 }); },
    shot: (g, x, y) => { g.shots.push({ x, y, facing: 0 }); },
    projectile: (g, x, y) => { g.bolts.push({ x, y, facing: 0, acc: 0, by: 1 }); },
    drop: (g, x, y) => { g.powerUps.push({ x, y, left: 500 }); },
  };
  for (const [name, put] of Object.entries(things)) {
    const g = api.newGame(1);
    const rows = [];
    for (let y = 0; y < 61; y++) rows.push(y === 0 || y === 60 ? '#'.repeat(101) : '#' + '.'.repeat(99) + '#');
    Object.assign(g, { level: { number: 1, w: 101, h: 61, rows, start: { x: 50, y: 30 } }, since: -1000 });
    g.player = { x: 50, y: 30, facing: 2, moveWait: 0 };
    const view = { cols: 80, rows: 25 };
    const open = api.playingScreen(g, { ...view, aim: 2 });
    const cell = 80 * 13 + 41;
    assert.deepEqual([open.codes[cell], open.attrs[cell]], [DOT, GREY], 'open floor');
    put(g, 51, 30);
    assert.deepEqual(api.playingScreen(g, { ...view, aim: 2 }), api.playingScreen(g, view), name);
  }
});

test('4: no marker while paused or in the touch layout', () => {
  const p = playing();
  p.move(0, -90);
  p.tick();
  p.key('p');
  p.shows(undefined, 'paused');
  p.key('p');
  p.shows(0, 'resumed');
  const phone = playing({ navigator: { maxTouchPoints: 5, userAgent: 'Chrome/1' } });
  phone.move(0, -90);
  phone.tick();
  const b = api.playingScreen(phone.flow.game, { cols: 80, rows: 25, phone: true });
  assert.ok(!b.codes.includes(DOT));
});

test('4: the marker stays beside the player while the maze glides', () => {
  const p = playing();
  // Something in view that the glide visibly moves.
  p.flow.game.hives = [{ x: 60, y: 34, hp: 3, wait: 100000 }];
  p.move(0, -90);
  p.tick();
  p.events.keydown({ key: 'ArrowRight' });
  p.tick();
  p.move(1, -90);
  assert.ok(api.hasGlyph(DOT), 'the dot glyph exists');
  const dot = api.createBuffer(1, 1);
  api.put(dot, 0, 0, DOT, GREY);
  const want = Buffer.from(api.rasterize(dot, 1).data);
  const { sx, sy } = p.where();
  let now = Math.ceil(4 * 1000 / 30);
  let gliding = 0;
  for (let i = 0; i < 6; i++) {
    p.events.frame(now += 8);
    const got = Buffer.alloc(want.length);
    for (let y = 0; y < 16; y++) {
      const from = (((sy - 1) * 16 + y) * 640 + sx * 8) * 4;
      Buffer.from(p.canvas.data).copy(got, y * 32, from, from + 32);
    }
    assert.ok(got.equals(want), 'the dot in frame ' + i);
    const settled = api.screenFor(p.flow, { cols: 80, rows: 25, aim: 0 });
    if (!Buffer.from(p.canvas.data).equals(Buffer.from(api.rasterize(settled, 1).data))) gliding++;
  }
  assert.ok(gliding > 0, 'at least one sampled frame was mid-glide');
});

// Fix round 1 (kipes-S1-R-CODE-r2 F3).

test('4: during a glide the marker gives way to a wall in its spot and returns on empty floor', () => {
  const p = playing();
  const control = playing();
  for (const page of [p, control]) {
    const g = page.flow.game;
    const x = g.player.x - 1;
    const y = g.player.y;
    g.level.rows[y] = g.level.rows[y].slice(0, x) + '#' + g.level.rows[y].slice(x + 1);
    page.tick();
    page.events.keydown({ key: 'ArrowRight' });
  }
  p.move(-90, 0);
  for (const page of [p, control]) {
    page.tick();
    page.events.keyup({ key: 'ArrowRight' });
  }
  const { sx, sy } = p.where();
  function markerCell(page) {
    const pixels = Buffer.from(page.canvas.data);
    return Buffer.concat(Array.from({ length: 16 }, (_, y) => {
      const start = ((sy * 16 + y) * 640 + (sx - 1) * 8) * 4;
      return pixels.subarray(start, start + 8 * 4);
    }));
  }
  const blank = Buffer.from(api.rasterize(api.createBuffer(1, 1), 1).data);
  assert.notDeepEqual(markerCell(control), blank, 'the wall crosses the marker cell');
  assert.deepEqual(markerCell(p), markerCell(control), 'preserve every wall pixel in the marker cell');
  for (let i = 0; i < 3; i++) p.tick();
  const dot = api.createBuffer(1, 1);
  api.put(dot, 0, 0, DOT, GREY);
  assert.deepEqual(markerCell(p), Buffer.from(api.rasterize(dot, 1).data), 'the dot is back on empty floor');
});
