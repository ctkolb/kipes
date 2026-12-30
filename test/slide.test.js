'use strict';

// v0.5.0 item 19 (D-16): a diagonal step that is refused slides along the part that is free.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const page = require('./touch-baseline.test.js');

const DIAGONALS = [[1, -1], [1, 1], [-1, 1], [-1, -1]];

// A 5 by 5 open floor, the player in the middle facing north, no hunters or hives.
function arena(walls = [], hives = []) {
  const g = api.newGame(1);
  const grid = Array.from({ length: 5 }, () => Array(5).fill('.'));
  for (const [x, y] of walls) grid[y][x] = '#';
  g.level = { number: 1, w: 5, h: 5, rows: grid.map((r) => r.join('')), start: { x: 2, y: 2 } };
  g.player = { x: 2, y: 2, facing: 0, moveWait: 0 };
  g.hives = hives.map(([x, y]) => ({ x, y, hp: 3, wait: 100000 }));
  g.hunters = [];
  return g;
}

const facingOf = (dx, dy) => api.DIRS.findIndex((d) => d.dx === dx && d.dy === dy);
const ticksFor = (dy) => (dy === 0 ? api.RULES.playerMoveEveryAcross : api.RULES.playerMoveEvery);

// The blocked cells around the player for a diagonal (dx, dy), and the step it takes ([0, 0] = stop).
function cases(dx, dy) {
  const side = [2 + dx, 2];
  const upright = [2, 2 + dy];
  const corner = [2 + dx, 2 + dy];
  return [
    ['nothing', [], [dx, dy]],
    ['the side cell', [side], [0, dy]],
    ['the side and corner cells', [side, corner], [0, dy]],
    ['the upright cell', [upright], [dx, 0]],
    ['the upright and corner cells', [upright, corner], [dx, 0]],
    ['the corner cell only: sideways', [corner], [dx, 0]],
    ['both sides', [side, upright], [0, 0]],
    ['all three', [side, upright, corner], [0, 0]],
  ];
}

test('19: each diagonal slides along the free part, sideways first, and stops when both sides are blocked', () => {
  for (const [dx, dy] of DIAGONALS) {
    for (const solid of ['wall', 'hive']) {
      for (const [name, blocked, [mx, my]] of cases(dx, dy)) {
        const where = `${dx},${dy} ${solid} on ${name}`;
        const g = solid === 'wall' ? arena(blocked) : arena([], blocked);
        api.step(g, { dx, dy });
        assert.deepEqual([g.player.x, g.player.y], [2 + mx, 2 + my], where);
        const moved = mx !== 0 || my !== 0;
        assert.equal(g.player.facing, moved ? facingOf(mx, my) : 0, where + ': facing');
        assert.equal(g.player.moveWait, moved ? ticksFor(my) - 1 : 0, where + ': step time');
      }
    }
  }
});

test('19: a straight step into a wall still stops', () => {
  for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const g = arena([[2 + dx, 2 + dy]]);
    api.step(g, { dx, dy });
    assert.deepEqual([g.player.x, g.player.y, g.player.facing, g.player.moveWait], [2, 2, 0, 0], dx + ',' + dy);
  }
});

test('19: fire goes the way the player moved, on the sliding tick and after it', () => {
  for (const [walls, facing] of [[[[2, 1]], 2], [[[3, 2]], 0]]) {
    const g = arena(walls);
    api.step(g, { dx: 1, dy: -1, fire: true });
    const d = api.DIRS[facing];
    assert.deepEqual(g.shots, [{ x: g.player.x + d.dx, y: g.player.y + d.dy, facing }]);
    g.shots = [];
    api.step(g, { fire: true });
    assert.equal(g.shots[0].facing, facing);
  }
});

test('19: a drop on the cell slid to is taken', () => {
  const g = arena([[2, 1]]);
  g.powerUps = [{ x: 3, y: 2, left: 100 }];
  api.step(g, { dx: 1, dy: -1 });
  assert.deepEqual(g.powerUps, []);
  assert.ok(g.events.includes('powerUpTaken'));
});

test('19: a touch hold and a flick slide as the keys do', () => {
  const dir = api.DIRS[1];
  for (const touch of [{ stick: { dir }, flick: null }, { stick: null, flick: dir }]) {
    const flow = api.createFlow(1);
    api.flowStep(flow, { enter: true });
    flow.game = arena([[2, 1]]);
    api.flowStep(flow, api.sampleInput(api.createKeys(), touch, true));
    assert.deepEqual([flow.game.player.x, flow.game.player.y], [3, 2]);
  }
});

// A page in play on a large open floor with one straight wall.
function walled(wall) {
  const p = page();
  p.key('Enter');
  const g = p.flow.game;
  const rows = [];
  for (let y = 0; y < 61; y++) {
    let row = '';
    for (let x = 0; x < 101; x++) row += x === 0 || y === 0 || x === 100 || y === 60 || wall(x, y) ? '#' : '.';
    rows.push(row);
  }
  g.level = { number: 1, w: 101, h: 61, rows, start: { x: 50, y: 30 } };
  g.player = { x: 50, y: 30, facing: 2, moveWait: 0 };
  g.hives = [{ x: 60, y: 36, hp: 3, wait: 100000 }];
  g.hunters = [];
  g.since = -1000;
  p.tick();
  return p;
}

test('19: a sliding step has the step time and the view glide of the direction moved', () => {
  const ways = [
    ['east along a north wall', (x, y) => y === 29, ['ArrowUp', 'ArrowRight'], ['ArrowRight']],
    ['south along an east wall', (x) => x === 51, ['ArrowDown', 'ArrowRight'], ['ArrowDown']],
  ];
  for (const [name, wall, diagonal, straight] of ways) {
    const slid = walled(wall);
    const plain = walled(wall);
    for (const key of diagonal) slid.events.keydown({ key });
    for (const key of straight) plain.events.keydown({ key });
    let now = Math.ceil(2 * 1000 / 30);
    let gliding = 0;
    for (let i = 0; i < 60; i++) {
      slid.events.frame(now += 8);
      plain.events.frame(now);
      assert.ok(Buffer.from(slid.canvas.data).equals(Buffer.from(plain.canvas.data)), name + ': frame ' + i);
      const settled = api.screenFor(plain.flow, { cols: 80, rows: 25 });
      if (!Buffer.from(plain.canvas.data).equals(Buffer.from(api.rasterize(settled, 1).data))) gliding++;
    }
    assert.ok(gliding > 0, name + ': some frames were mid-glide');
    assert.deepEqual(slid.flow.game.player, plain.flow.game.player, name);
    assert.notDeepEqual([slid.flow.game.player.x, slid.flow.game.player.y], [50, 30], name + ': moved');
  }
});
