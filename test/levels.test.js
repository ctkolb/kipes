'use strict';

// S6 levels: LVL-3 difficulty(level) and its use by step and placeHives (S6-DF1..DF7); values and the level bonus per D-9.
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

// The literal expectations are ordered EASY, NORMAL, HARD, for levels 1 to 12.
const TABLE = [
  {
    hives: [3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 7, 7],
    spawn: [180, 168, 156, 144, 132, 120, 108, 96, 84, 72, 67, 67],
    cap: [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
    down: [9, 9, 9, 8, 8, 8, 7, 7, 7, 7, 7, 7],
  },
  {
    hives: [4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 8, 8],
    spawn: [120, 112, 104, 96, 88, 80, 72, 64, 56, 48, 45, 45],
    cap: [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27],
    down: [7, 7, 7, 6, 6, 6, 5, 5, 5, 5, 5, 5],
  },
  {
    hives: [5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 9, 9],
    spawn: [84, 78, 72, 67, 61, 56, 50, 44, 39, 33, 31, 31],
    cap: [20, 22, 24, 26, 28, 30, 32, 34, 34, 34, 34, 34],
    down: [5, 5, 5, 4, 4, 4, 4, 4, 4, 4, 4, 4],
  },
];
// The first level on which all four numbers sit at their limits.
const TOP = 15;
// Item 7: the shooter share in percent, levels 1 to 12, EASY, NORMAL, HARD.
const SHARE = [
  [5, 6, 7, 8, 10, 10, 10, 10, 10, 10, 10, 10],
  [10, 12, 15, 17, 20, 20, 20, 20, 20, 20, 20, 20],
  [20, 25, 30, 35, 40, 40, 40, 40, 40, 40, 40, 40],
];

test('S6-DF1, LVL-3: difficulty(1) equals the RULES base values, and NORMAL is the skill when none is given', () => {
  need();
  assert.deepEqual(api.difficulty(1), { hiveCount: R.hiveCount, spawnEvery: R.spawnEvery, hunterCap: R.hunterCap, hunterMoveEvery: R.hunterMoveEvery, shooterPercent: 10 });
  assert.deepEqual(Object.keys(api.difficulty(1)).sort(), ['hiveCount', 'hunterCap', 'hunterMoveEvery', 'shooterPercent', 'spawnEvery']);
  for (let n = 1; n <= 12; n++) assert.deepEqual(api.difficulty(n), api.difficulty(n, 1), 'level ' + n);
});

test('S6-DF2, LVL-3, items 5 and 6: difficulty for levels 1 to 12 on each skill is exact', () => {
  need();
  for (const [skill, expected] of TABLE.entries()) {
    for (let i = 0; i < 12; i++) {
      assert.deepEqual(api.difficulty(i + 1, skill), {
        hiveCount: expected.hives[i],
        spawnEvery: expected.spawn[i],
        hunterCap: expected.cap[i],
        hunterMoveEvery: expected.down[i],
        shooterPercent: SHARE[skill][i],
      }, api.SKILLS[skill].name + ', level ' + (i + 1));
    }
  }
});

test('item 5: the starting NORMAL hive count and cap, spawn step and limits, and skill spawn percentages and cap deltas stay', () => {
  assert.equal(R.hiveCount, 4);
  assert.equal(R.hunterCap, 16);
  assert.equal(R.spawnEveryStep, 8);
  assert.equal(R.spawnEveryMin, 45);
  assert.equal(R.hunterCapMax, 30);
  assert.deepEqual(api.SKILLS.map((skill) => [skill.spawnPercent, skill.capDelta]), [[150, -4], [100, 0], [70, 4]]);
});

test('S6-DF3, LVL-3: every level to the top one is harder in some parameter and easier in none; from there it is a plateau within bounds', () => {
  need();
  for (let n = 1; n < TOP; n++) {
    const a = api.difficulty(n);
    const b = api.difficulty(n + 1);
    assert.ok(b.hiveCount >= a.hiveCount && b.hunterCap >= a.hunterCap && b.spawnEvery <= a.spawnEvery && b.hunterMoveEvery <= a.hunterMoveEvery, 'level ' + n + ' to ' + (n + 1) + ' no parameter eases');
    assert.ok(b.hiveCount > a.hiveCount || b.hunterCap > a.hunterCap || b.spawnEvery < a.spawnEvery || b.hunterMoveEvery < a.hunterMoveEvery, 'level ' + (n + 1) + ' is harder');
  }
  for (const n of [TOP, TOP + 1, 50, 1000, 1000000]) {
    assert.deepEqual(api.difficulty(n), api.difficulty(TOP), 'level ' + n);
    const d = api.difficulty(n);
    assert.ok(d.hiveCount <= R.hiveCountMax && d.spawnEvery >= R.spawnEveryMin && d.hunterCap <= R.hunterCapMax && d.hunterMoveEvery >= R.hunterMoveEveryMin);
  }
  assert.deepEqual(api.difficulty(TOP), { hiveCount: R.hiveCountMax, spawnEvery: R.spawnEveryMin, hunterCap: R.hunterCapMax, hunterMoveEvery: R.hunterMoveEveryMin, shooterPercent: 20 });
  assert.ok(api.difficulty(TOP).hunterMoveEvery < R.hunterMoveEvery);
  assert.ok(api.difficulty(TOP).hunterMoveEvery > 0);
});

test('item 7: the shooter share table, levels 1 to 8 on each skill', () => {
  need();
  assert.deepEqual(api.SKILLS.map((skill) => skill.shooterPercent), [5, 10, 20]);
  for (let skill = 0; skill < 3; skill++) {
    for (let level = 1; level <= 8; level++) {
      assert.equal(api.difficulty(level, skill).shooterPercent, SHARE[skill][level - 1], api.SKILLS[skill].name + ', level ' + level);
    }
  }
  assert.deepEqual([1, 2, 3, 4, 5].map((l) => api.difficulty(l, 0).shooterPercent), [5, 6, 7, 8, 10]);
  assert.deepEqual([1, 2, 3, 4, 5].map((l) => api.difficulty(l, 1).shooterPercent), [10, 12, 15, 17, 20]);
  assert.deepEqual([1, 2, 3, 4, 5].map((l) => api.difficulty(l, 2).shooterPercent), [20, 25, 30, 35, 40]);
  for (const level of [6, 7, 50, 1000000]) assert.deepEqual([0, 1, 2].map((k) => api.difficulty(level, k).shooterPercent), [10, 20, 40]);
});

test('S6-DF4: difficulty returns a fresh plain object and rejects a bad level', () => {
  need();
  const a = api.difficulty(3);
  a.hiveCount = 99;
  assert.equal(api.difficulty(3).hiveCount, 5);
  assert.notEqual(api.difficulty(3), api.difficulty(3));
  for (const bad of [0, -1, 1.5, '2', NaN, undefined, null, Infinity]) {
    assert.throws(() => api.difficulty(bad), RangeError, String(bad));
  }
});

test('S6-DF5, LVL-3: hunters take their first beat and later across cadence from the level number', () => {
  need();
  for (const [level, down, across] of [[1, 7, 5], [4, 6, 4], [7, 5, 3]]) {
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
    for (let t = down - 1; t < 24; t += across) expected.push(t);
    assert.deepEqual(moves, expected, 'level ' + level);
  }
});

test('S6-DF6, LVL-3: the hunter cap and the spawn timer come from the level number', () => {
  need();
  for (const [level, cap, every] of [[1, 16, 120], [4, 19, 96], [7, 22, 72], [20, 30, 45]]) {
    for (const [count, spawns] of [[cap - 1, true], [cap, false]]) {
      const s = build(room(40, 7), 20, 3, level);
      s.hives.push({ x: 20, y: 3, hp: 3, wait: 0 });
      s.player.x = 2;
      s.player.y = 3;
      for (let i = 0; i < count; i++) s.hunters.push({ x: 4 + (i % 30), y: i < 30 ? 5 : 1 });
      const r = { s: s.rng.s };
      api.rngInt(r, 8);
      if (spawns) api.rngInt(r, 100);
      const wait = every - 1 + api.rngInt(r, R.spawnJitter + 1);
      api.step(s, {});
      assert.equal(s.hunters.length, spawns ? count + 1 : count, 'level ' + level + ' with ' + count);
      if (spawns) assert.equal(s.hives[0].wait, wait, 'level ' + level + ' timer');
    }
  }
});

test('S6-DF7, LVL-3: placeHives starts the spawn timer from the level number', () => {
  need();
  const waits = { 1: [], 11: [] };
  for (let seed = 1; seed <= 30; seed++) {
    for (const level of [1, 11]) {
      const s = api.newGame(seed);
      s.level.number = level;
      assert.equal(api.placeHives(s, 1), 1);
      waits[level].push(s.hives[0].wait);
    }
  }
  for (const w of waits[1]) assert.ok(w >= R.spawnEvery - 1 && w <= R.spawnEvery - 1 + R.spawnJitter, 'level 1 wait ' + w);
  for (const w of waits[11]) assert.ok(w >= R.spawnEveryMin - 1 && w <= R.spawnEveryMin - 1 + R.spawnJitter, 'level 11 wait ' + w);
  assert.ok(Math.max.apply(null, waits[11]) < Math.max.apply(null, waits[1]));
});

// ---- level completion and the next-level transition (S6-LV1..LV9) ----

const hive = (x, y, hp) => ({ x: x, y: y, hp: hp, wait: 50 });
const shot = (x, y, facing) => ({ x: x, y: y, facing: facing });

function needNext() {
  assert.equal(typeof api.nextLevel, 'function', 'nextLevel must be exported by src/game.js');
  assert.equal(typeof api.beginLevel, 'function', 'beginLevel must be exported by src/game.js');
}

// A real game in the 'clear' state, with sentinel carry-over values.
function cleared(seed, number) {
  const s = api.newGame(seed);
  s.level.number = number === undefined ? 1 : number;
  s.status = 'clear';
  s.score = 777;
  s.lives = 2;
  s.contacts = 5;
  s.tick = 123;
  s.hunters.push({ x: 2, y: 2 }, { x: 9, y: 3 });
  s.shots.push(shot(4, 4, 2));
  s.player.facing = 6;
  s.player.moveWait = 3;
  return s;
}

const json = (s) => JSON.stringify(s);
const copy = (s) => JSON.parse(JSON.stringify(s));

test('S6-LV1, LVL-2: destroying the last hive sets status clear in that same tick', () => {
  const s = build(room(9, 3), 1, 1);
  s.hives.push(hive(4, 1, 1));
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hives, []);
  assert.equal(s.status, 'clear');
  assert.equal(s.tick, 1);
  assert.equal(s.score, R.scoreHive + R.scoreLevel, 'the hive and the level bonus (D-9)');
});

test('S6-LV1: a hive left standing, or a hive only damaged, does not clear the level', () => {
  const a = build(room(9, 3), 1, 1);
  a.hives.push(hive(4, 1, 1), hive(7, 1, 3));
  a.shots.push(shot(3, 1, 2));
  api.step(a, {});
  assert.equal(a.hives.length, 1);
  assert.equal(a.status, 'play');
  const b = build(room(9, 3), 1, 1);
  b.hives.push(hive(4, 1, 3));
  b.shots.push(shot(3, 1, 2));
  api.step(b, {});
  assert.equal(b.hives[0].hp, 2);
  assert.equal(b.status, 'play');
});

test('S6-LV1: the clear is edge-triggered: the tick the second of two hives goes, and not before', () => {
  const s = build(room(12, 3), 1, 1);
  s.hives.push(hive(4, 1, 1), hive(9, 1, 1));
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.equal(s.status, 'play');
  assert.equal(s.score, R.scoreHive, 'no bonus while a hive stands');
  s.shots.push(shot(8, 1, 2));
  api.step(s, {});
  assert.equal(s.status, 'clear');
  assert.equal(s.score, 2 * R.scoreHive + R.scoreLevel);
});

test('S6-LV1: two hives destroyed in one tick clear the level once', () => {
  const s = build(room(9, 5), 1, 2);
  s.hives.push(hive(4, 1, 1), hive(4, 3, 1));
  s.shots.push(shot(3, 1, 2), shot(3, 3, 2));
  api.step(s, {});
  assert.equal(s.status, 'clear');
  assert.equal(s.score, 2 * R.scoreHive + R.scoreLevel, 'the bonus is added once');
});

test('S6-LV1: a state that never destroyed a hive does not clear, however long it runs with no hive', () => {
  const s = build(room(9, 3), 1, 1);
  for (let t = 0; t < 300; t++) api.step(s, { fire: t % 3 === 0 });
  assert.deepEqual(s.hives, []);
  assert.equal(s.status, 'play');
  const g = api.newGame(5);
  for (let t = 0; t < 300; t++) api.step(g, {});
  assert.equal(g.status, 'play');
});

test('S6-LV1: a clear state keeps simulating and stays clear', () => {
  const s = build(room(12, 3), 1, 1);
  s.hives.push(hive(4, 1, 1));
  s.hunters.push({ x: 10, y: 1 });
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.equal(s.status, 'clear');
  for (let t = 0; t < 100; t++) api.step(s, {});
  assert.equal(s.status, 'clear');
  assert.equal(s.contacts, 1, 'the world kept running: the hunter reached the player');
  assert.equal(s.tick, 101);
});

test('S6-LV2, LVL-2, LIV-4: the last hive and the last life in one tick is game over; the hive points stay', () => {
  const s = build(room(9, 3), 1, 1);
  s.lives = 1;
  s.hives.push(hive(6, 1, 1));
  s.hunters.push({ x: 2, y: 1 });
  s.shots.push(shot(5, 1, 2));
  api.step(s, { dx: 1, dy: 0 });
  assert.equal(s.contacts, 1);
  assert.equal(s.lives, 0);
  assert.deepEqual(s.hives, []);
  assert.equal(s.status, 'over');
  assert.equal(s.score, R.scoreHive);
});

test('S6-LV2: the last hive with a life to spare clears and the player is respawned', () => {
  const s = build(room(9, 3), 1, 1);
  s.lives = 2;
  s.hives.push(hive(6, 1, 1));
  s.hunters.push({ x: 2, y: 1 });
  s.shots.push(shot(5, 1, 2));
  api.step(s, { dx: 1, dy: 0 });
  assert.equal(s.lives, 1);
  assert.equal(s.status, 'clear');
});

test('S6-LV3, ASM-1: nextLevel refuses a game that is not clear and leaves it byte-identical', () => {
  needNext();
  for (const status of ['play', 'over']) {
    const s = api.newGame(3);
    s.status = status;
    const before = json(s);
    assert.throws(() => api.nextLevel(s), RangeError, status);
    assert.equal(json(s), before, status);
  }
  const t = api.newGame(3);
  t.status = 'bogus';
  assert.throws(() => api.nextLevel(t), RangeError);
});

test('S6-LV4, LVL-1, LVL-4: nextLevel starts the next level and carries score, lives, contacts, tick and seed over', () => {
  needNext();
  const s = cleared(11);
  const seed = s.seed;
  const oldRows = s.level.rows.join('\n');
  api.nextLevel(s);
  assert.equal(s.level.number, 2);
  assert.notEqual(s.level.rows.join('\n'), oldRows, 'a new maze');
  assert.equal(s.status, 'play');
  assert.deepEqual(s.player, { x: s.level.start.x, y: s.level.start.y, facing: R.initialFacing, moveWait: 0 });
  assert.deepEqual(s.shots, []);
  assert.deepEqual(s.hunters, []);
  assert.equal(s.hives.length, api.difficulty(2).hiveCount);
  assert.equal(s.score, 777);
  assert.equal(s.lives, 2, 'no life refill');
  assert.equal(s.contacts, 5);
  assert.equal(s.tick, 123);
  assert.equal(s.seed, seed);
  assert.ok(api.isFree(s.level, s.level.start.x, s.level.start.y));
});

test('S6-LV4: carry-over holds over several transitions, through levels 6 to 7 and 7 to 8', () => {
  needNext();
  const s = cleared(21, 5);
  for (let n = 6; n <= 9; n++) {
    api.nextLevel(s);
    assert.equal(s.level.number, n);
    assert.equal(s.hives.length, api.difficulty(n).hiveCount, 'level ' + n);
    assert.equal(s.score, 777);
    assert.equal(s.lives, 2);
    assert.equal(s.contacts, 5);
    assert.equal(s.tick, 123);
    for (const h of s.hives) {
      assert.equal(h.hp, R.hiveHits);
      const lo = api.difficulty(n).spawnEvery - 1;
      assert.ok(h.wait >= lo && h.wait <= lo + R.spawnJitter, 'timer ' + h.wait + ' at level ' + n);
      assert.ok(api.isFree(s.level, h.x, h.y));
    }
    s.status = 'clear';
    s.hunters.push({ x: 3, y: 3 });
    s.shots.push(shot(1, 1, 2));
  }
});

test('S6-LV5, ASM-2: the RNG continues: nextLevel equals generateLevel and placeHives on a copy of the running RNG', () => {
  needNext();
  for (const seed of [1, 2, 3, 99]) {
    const s = cleared(seed);
    const c = copy(s);
    api.nextLevel(s);
    const level = api.generateLevel(c.rng, c.level.number + 1);
    const t = copy(c);
    t.level = level;
    t.hives = [];
    t.hunters = [];
    t.shots = [];
    t.player = { x: level.start.x, y: level.start.y, facing: R.initialFacing, moveWait: 0 };
    api.placeHives(t, api.difficulty(level.number).hiveCount);
    assert.deepEqual(s.level, level, 'seed ' + seed);
    assert.deepEqual(s.hives, t.hives, 'seed ' + seed);
    assert.deepEqual(s.rng, t.rng, 'seed ' + seed);
  }
});

test('S6-LV5, ASM-2, DoD 5: two copies of a clear state agree after nextLevel and 200 ticks', () => {
  needNext();
  const a = cleared(8);
  const b = copy(a);
  api.nextLevel(a);
  api.nextLevel(b);
  for (let t = 0; t < 200; t++) {
    const input = { dx: (t % 7) - 3 > 0 ? 1 : -1, dy: t % 5 === 0 ? 1 : 0, fire: t % 4 === 0 };
    api.step(a, input);
    api.step(b, input);
  }
  assert.equal(json(a), json(b));
});

test('S6-LV6, ASM-1, ARC-4: the state is plain data at the start, when clear, after nextLevel and at game over', () => {
  needNext();
  const states = [api.newGame(4), cleared(4)];
  const n = cleared(4);
  api.nextLevel(n);
  states.push(n);
  const o = api.newGame(4);
  o.status = 'over';
  states.push(o);
  for (const s of states) assert.deepEqual(JSON.parse(json(s)), s);
});

test('S6-LV7, SPN-1, LVL-1: nextLevel places the requested hives for seeds 1 to 40 and levels 1 to 10', () => {
  needNext();
  for (let seed = 1; seed <= 40; seed++) {
    for (let number = 1; number <= 10; number++) {
      const s = cleared(seed, number);
      api.nextLevel(s);
      assert.equal(s.level.number, number + 1);
      assert.equal(s.hives.length, api.difficulty(number + 1).hiveCount, 'seed ' + seed + ' level ' + (number + 1));
      assert.equal(s.status, 'play');
    }
  }
});

test('S6-LV8, LVL-1: beginLevel places difficulty(level).hiveCount hives on a fresh level and leaves the status alone', () => {
  needNext();
  for (const number of [1, 3, 7]) {
    const s = api.newGame(6);
    s.level.number = number;
    const n = api.beginLevel(s);
    assert.equal(s.hives.length, api.difficulty(number).hiveCount);
    assert.equal(n, s.hives.length, 'returns the number placed');
    assert.equal(s.status, 'play');
  }
});

test('S6-LV8: a level with no room for any hive starts clear, so the flow cannot stall', () => {
  needNext();
  const s = build(room(5, 3), 1, 1);
  api.beginLevel(s);
  assert.deepEqual(s.hives, []);
  assert.equal(s.status, 'clear');
});

test('S6-LV9, D-7: newGame still places no hives and level 1 keeps the D-7 values', () => {
  for (const seed of [1, 2, 3]) {
    const s = api.newGame(seed);
    assert.deepEqual(s.hives, []);
    assert.equal(s.level.number, 1);
    assert.deepEqual(api.difficulty(s.level.number), { hiveCount: R.hiveCount, spawnEvery: R.spawnEvery, hunterCap: R.hunterCap, hunterMoveEvery: R.hunterMoveEvery, shooterPercent: 10 });
  }
});
