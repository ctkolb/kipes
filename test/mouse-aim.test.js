'use strict';

// v0.5.0 items 1-3 and 6 (D-15): the direction the pointer picks, aimed fire and held fire.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');

const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const COLS = 80;
const ROWS = 25;

// A game on an open floor inside a wall, the player far from every edge.
function arena(facing = 2) {
  const g = api.newGame(1);
  const w = 101, h = 61;
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  g.level = { number: 1, w, h, rows, start: { x: 50, y: 30 } };
  g.player = { x: 50, y: 30, facing, moveWait: 0 };
  return g;
}

// Frame pixels (font scale 1) of the centre of the player's cell in the 80 by 25 view.
function centre(g) {
  const cam = api.cameraFor(g.level, g.player, COLS, ROWS - 1);
  return { x: (g.player.x - cam.x) * 8 + 4, y: (1 + g.player.y - cam.y) * 16 + 8 };
}

function aim(g, dx, dy) {
  assert.equal(typeof api.aimAt, 'function', 'aimAt is exported');
  const c = centre(g);
  return api.aimAt(g, COLS, ROWS, c.x + dx, c.y + dy);
}

test('1: the angle on screen picks each of the eight directions, 45 degrees each', () => {
  const g = arena();
  for (let i = 0; i < 8; i++) {
    for (const off of [-22, 0, 22]) {
      const a = (i * 45 + off) * Math.PI / 180;
      assert.equal(aim(g, 100 * Math.sin(a), -100 * Math.cos(a)), i, NAMES[i] + ' at ' + off);
    }
  }
});

test('1: a pointer on any cell of a line of fire picks that line, next to the player or far', () => {
  const g = arena();
  for (let i = 0; i < 8; i++) {
    for (let n = 1; n <= 10; n++) {
      assert.equal(aim(g, n * api.DIRS[i].dx * 8, n * api.DIRS[i].dy * 16), i, NAMES[i] + ' ' + n);
    }
  }
});

test('1, 3: the angle is taken from the player where the view clamps at a level edge; the own cell picks nothing', () => {
  const g = arena();
  g.player.x = 3;
  g.player.y = 2;
  assert.equal(aim(g, 40, 0), 2);
  assert.equal(aim(g, 0, 48), 4);
  for (const [dx, dy] of [[0, 0], [-4, -8], [3.9, 7.9]]) assert.equal(aim(g, dx, dy), null, dx + ',' + dy);
  assert.equal(aim(g, 4.1, 0), 2);
});

test('1, 6: an aimed fire starts a shot that way in all eight directions and leaves the player facing as before', () => {
  for (let i = 0; i < 8; i++) {
    const g = arena((i + 3) % 8);
    api.step(g, { fire: true, aim: i });
    const d = api.DIRS[i];
    assert.deepEqual(g.shots, [{ x: 50 + d.dx, y: 30 + d.dy, facing: i }], NAMES[i]);
    assert.equal(g.player.facing, (i + 3) % 8, NAMES[i] + ' facing');
    assert.deepEqual([g.player.x, g.player.y], [50, 30]);
    api.step(g);
    const speed = d.dy === 0 ? 2 : 1;
    assert.deepEqual(g.shots, [{ x: 50 + (1 + speed) * d.dx, y: 30 + (1 + speed) * d.dy, facing: i }], NAMES[i] + ' flight');
  }
});

test('1: movement and aim are independent in one tick', () => {
  const g = arena(2);
  api.step(g, { dx: -1, dy: 0, fire: true, aim: 4 });
  assert.equal(g.player.facing, 6, 'the move turns the player, the aim does not');
  assert.deepEqual([g.player.x, g.player.y], [49, 30]);
  assert.deepEqual(g.shots.map((s) => [s.x, s.facing]), [[49, 4]]);
});

test('6: aimed fire keeps the three shot slots, and the wave gun takes one slot in the aimed direction', () => {
  const g = arena(2);
  for (let i = 0; i < 6; i++) api.step(g, { fire: true, aim: 0 });
  assert.equal(g.shots.length, api.RULES.shotCap);
  const w = arena(2);
  w.gun = 100;
  api.step(w, { fire: true, aim: 0 });
  assert.deepEqual(w.shots.map((s) => [s.x, s.y, s.facing, s.part]).sort((a, b) => a[0] - b[0]),
    [[49, 29, 0, -1], [50, 29, 0, 0], [51, 29, 0, 1]]);
  assert.equal(w.player.facing, 2);
});

test('1: a bad aim throws before anything changes; a flow step passes the aim on', () => {
  for (const bad of [-1, 8, 1.5, null, '2']) {
    const g = arena();
    const before = JSON.stringify(g);
    assert.throws(() => api.step(g, { fire: true, aim: bad }), RangeError, String(bad));
    assert.equal(JSON.stringify(g), before);
  }
  const f = api.createFlow(3);
  api.flowStep(f, { enter: true });
  f.game = arena(2);
  api.flowStep(f, { fire: true, aim: 6 });
  assert.deepEqual(f.game.shots.map((s) => s.facing), [6]);
});

function mouse() {
  assert.equal(typeof api.createMouse, 'function', 'createMouse is exported');
  return api.createMouse();
}

function sample(m, keys) {
  return api.sampleMouse(m, api.sampleInput(keys), keys);
}

test('1: a held button fires every tick as a held Space does, and a short click fires once', () => {
  const m = mouse(), keys = api.createKeys();
  m.aim = 5;
  m.held = true;
  m.click = true;
  for (let i = 0; i < 3; i++) assert.deepEqual([sample(m, keys).fire, sample(m, keys).aim], [true, 5]);
  m.held = false;
  assert.equal(sample(m, keys).fire, false);
  m.click = true;
  assert.equal(sample(m, keys).fire, true);
  const after = sample(m, keys);
  assert.equal(after.fire, false);
  assert.equal('aim' in after, false);
});

test('2, 3: Space carries no aim, with or without the button; a mouse shot with no aimed direction carries none', () => {
  const m = mouse(), keys = api.createKeys();
  m.aim = 5;
  api.pressKey(keys, { key: ' ' });
  for (const held of [false, true]) {
    m.held = held;
    const input = sample(m, keys);
    assert.equal(input.fire, true);
    assert.equal('aim' in input, false);
  }
  api.releaseKey(keys, { key: ' ' });
  m.aim = null;
  const input = sample(m, keys);
  assert.equal(input.fire, true);
  assert.equal('aim' in input, false);
});
