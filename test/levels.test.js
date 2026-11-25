'use strict';

// S6 levels: LVL-3 difficulty(level) and its use by step and placeHives (S6-DF1..DF7).
// Level completion and the next-level transition are added in a later group.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const R = api.RULES;

function room(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  }
  return rows;
}

function build(rows, x, y, number) {
  const state = api.newGame(1);
  state.level = { number: number === undefined ? 1 : number, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: x, y: y } };
  state.player.x = x;
  state.player.y = y;
  state.player.facing = 2;
  state.player.moveWait = 0;
  return state;
}

function quietSeed(n) {
  for (let seed = 0; seed < 100000; seed++) {
    const r = api.createRng(seed);
    let ok = true;
    for (let i = 0; i < n; i++) if (api.rngInt(r, 100) < 10) ok = false;
    if (ok) return seed;
  }
  throw new Error('no quiet seed');
}

function need() {
  assert.equal(typeof api.difficulty, 'function', 'difficulty must be exported by src/game.js');
}

const TABLE = [
  [1, 3, 120, 12, 6],
  [2, 3, 110, 13, 6],
  [3, 4, 100, 14, 6],
  [4, 4, 90, 15, 5],
  [5, 5, 80, 16, 5],
  [6, 5, 70, 17, 5],
  [7, 6, 60, 18, 4],
  [8, 6, 60, 18, 4],
];

test('S6-DF1, LVL-3: difficulty(1) equals the D-7 base values', () => {
  need();
  assert.deepEqual(api.difficulty(1), { hiveCount: R.hiveCount, spawnEvery: R.spawnEvery, hunterCap: R.hunterCap, hunterMoveEvery: R.hunterMoveEvery });
  assert.deepEqual(Object.keys(api.difficulty(1)).sort(), ['hiveCount', 'hunterCap', 'hunterMoveEvery', 'spawnEvery']);
});

test('S6-DF2, LVL-3: the table for levels 1 to 8 is exact', () => {
  need();
  for (const [n, hives, every, cap, beat] of TABLE) {
    assert.deepEqual(api.difficulty(n), { hiveCount: hives, spawnEvery: every, hunterCap: cap, hunterMoveEvery: beat }, 'level ' + n);
  }
});

test('S6-DF3, LVL-3: every level to 7 is harder in some parameter and easier in none; 7 and up is a plateau within bounds', () => {
  need();
  for (let n = 1; n < 7; n++) {
    const a = api.difficulty(n);
    const b = api.difficulty(n + 1);
    assert.ok(b.hiveCount >= a.hiveCount && b.hunterCap >= a.hunterCap && b.spawnEvery <= a.spawnEvery && b.hunterMoveEvery <= a.hunterMoveEvery, 'level ' + n + ' to ' + (n + 1) + ' no parameter eases');
    assert.ok(b.hiveCount > a.hiveCount || b.hunterCap > a.hunterCap || b.spawnEvery < a.spawnEvery || b.hunterMoveEvery < a.hunterMoveEvery, 'level ' + (n + 1) + ' is harder');
  }
  for (const n of [7, 8, 9, 50, 1000, 1000000]) {
    assert.deepEqual(api.difficulty(n), api.difficulty(7), 'level ' + n);
    const d = api.difficulty(n);
    assert.ok(d.hiveCount <= R.hiveCountMax && d.spawnEvery >= R.spawnEveryMin && d.hunterCap <= R.hunterCapMax && d.hunterMoveEvery >= R.hunterMoveEveryMin);
  }
  assert.ok(api.difficulty(7).hunterMoveEvery < R.hunterMoveEvery);
  assert.ok(api.difficulty(7).hunterMoveEvery > 0);
});

test('S6-DF4: difficulty returns a fresh plain object and rejects a bad level', () => {
  need();
  const a = api.difficulty(3);
  a.hiveCount = 99;
  assert.equal(api.difficulty(3).hiveCount, 4);
  assert.notEqual(api.difficulty(3), api.difficulty(3));
  for (const bad of [0, -1, 1.5, '2', NaN, undefined, null, Infinity]) {
    assert.throws(() => api.difficulty(bad), RangeError, String(bad));
  }
});

test('S6-DF5, LVL-3: hunters take their beat from the level number', () => {
  need();
  for (const [level, every] of [[1, 6], [4, 5], [7, 4]]) {
    const s = build(room(40, 3), 1, 1, level);
    s.rng = api.createRng(quietSeed(40));
    s.hunters.push({ x: 30, y: 1 });
    const xs = [];
    for (let t = 0; t < 24; t++) {
      api.step(s, {});
      xs.push(s.hunters[0].x);
    }
    const moves = [];
    for (let t = 0; t < 24; t++) {
      if (xs[t] !== (t === 0 ? 30 : xs[t - 1])) moves.push(t);
    }
    const expected = [];
    for (let t = 0; t < 24; t++) if ((t + 1) % every === 0) expected.push(t);
    assert.deepEqual(moves, expected, 'level ' + level);
  }
});

test('S6-DF6, LVL-3: the hunter cap and the spawn timer come from the level number', () => {
  need();
  for (const [level, cap, every] of [[1, 12, 120], [4, 15, 90], [7, 18, 60], [20, 18, 60]]) {
    for (const [count, spawns] of [[cap - 1, true], [cap, false]]) {
      const s = build(room(40, 7), 20, 3, level);
      s.hives.push({ x: 20, y: 3, hp: 3, wait: 0 });
      s.player.x = 2;
      s.player.y = 3;
      for (let i = 0; i < count; i++) s.hunters.push({ x: 4 + (i % 30), y: i < 30 ? 5 : 1 });
      const r = { s: s.rng.s };
      api.rngInt(r, 8);
      const wait = every - 1 + api.rngInt(r, R.spawnJitter + 1);
      api.step(s, {});
      assert.equal(s.hunters.length, spawns ? count + 1 : count, 'level ' + level + ' with ' + count);
      if (spawns) assert.equal(s.hives[0].wait, wait, 'level ' + level + ' timer');
    }
  }
});

test('S6-DF7, LVL-3: placeHives starts the spawn timer from the level number', () => {
  need();
  const waits = { 1: [], 7: [] };
  for (let seed = 1; seed <= 30; seed++) {
    for (const level of [1, 7]) {
      const s = api.newGame(seed);
      s.level.number = level;
      assert.equal(api.placeHives(s, 1), 1);
      waits[level].push(s.hives[0].wait);
    }
  }
  for (const w of waits[1]) assert.ok(w >= 119 && w <= 179, 'level 1 wait ' + w);
  for (const w of waits[7]) assert.ok(w >= 59 && w <= 119, 'level 7 wait ' + w);
  assert.ok(Math.max.apply(null, waits[7]) < Math.max.apply(null, waits[1]));
});
