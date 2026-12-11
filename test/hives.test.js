'use strict';

// S5 hives: SPN-1 placement (S5-P1..P7, placeHives), SPN-2..SPN-5 spawning (S5-S1..S8, spawnHunters), SHT-8.
// Hand-built levels use the same room helpers as the S4 collision tests.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const R = api.RULES;
// The placement bounds (D-9 values), read from RULES so the hand-built levels scale with them.
const D = R.hiveMinStartDist;
const SP = R.hiveMinSpacing;

// A hunter as a hive makes it: calm, heading away from the hive at (hx, hy).
function born(x, y, hx, hy) {
  const dir = api.DIRS.findIndex((d) => d.dx === x - hx && d.dy === y - hy);
  return { x: x, y: y, mood: 'calm', dir: dir, scared: 0 };
}

function room(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  }
  return rows;
}

// A single free row, x 1..n, start at its left end.
function corridor(n) {
  return room(n + 2, 3);
}

function build(rows, x, y, seed) {
  const state = api.newGame(seed === undefined ? 1 : seed);
  state.level = { number: 1, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: x, y: y } };
  state.player.x = x;
  state.player.y = y;
  state.player.facing = 2;
  state.player.moveWait = 0;
  return state;
}

function need() {
  assert.equal(typeof api.placeHives, 'function', 'placeHives must be exported by src/game.js');
}

function cheb(ax, ay, bx, by) {
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by));
}

// Free cells (not hives) that cannot be reached from the level start under the player's step rule.
function unreachable(s) {
  const lv = s.level;
  const blocked = new Set(s.hives.map((h) => h.x + ',' + h.y));
  const seen = new Set([lv.start.x + ',' + lv.start.y]);
  const queue = [[lv.start.x, lv.start.y]];
  while (queue.length > 0) {
    const cell = queue.shift();
    for (const d of api.DIRS) {
      const k = (cell[0] + d.dx) + ',' + (cell[1] + d.dy);
      if (seen.has(k) || blocked.has(k) || !api.canStep(lv, cell[0], cell[1], d.dx, d.dy)) continue;
      seen.add(k);
      queue.push([cell[0] + d.dx, cell[1] + d.dy]);
    }
  }
  const missing = [];
  for (let y = 0; y < lv.h; y++) {
    for (let x = 0; x < lv.w; x++) {
      const k = x + ',' + y;
      if (api.isFree(lv, x, y) && !blocked.has(k) && !seen.has(k)) missing.push(k);
    }
  }
  return missing;
}

test('S5-P1, Q-3: newGame stays hive-free and hunter-free; placeHives is exported and returns how many it placed', () => {
  need();
  const s = api.newGame(5);
  assert.deepEqual(s.hives, []);
  assert.deepEqual(s.hunters, []);
  assert.equal(api.placeHives(s, 3), 3);
  assert.equal(s.hives.length, 3);
});

test('S5-P1: a count of 0 changes nothing and draws nothing; a bad count throws before anything changes', () => {
  need();
  const s = api.newGame(9);
  const before = JSON.stringify(s);
  assert.equal(api.placeHives(s, 0), 0);
  assert.equal(JSON.stringify(s), before);
  for (const bad of [-1, 1.5, '2', NaN, Infinity, null, undefined, {}]) {
    assert.throws(() => api.placeHives(s, bad), RangeError, String(bad));
    assert.equal(JSON.stringify(s), before, 'state and RNG unchanged after ' + String(bad));
  }
});

test('S5-P5, SHT-8, SPN-2: a placed hive is { x, y, hp, wait } with hp = hiveHits and wait in range', () => {
  need();
  assert.ok(R.hiveHits >= 1 && R.spawnEvery >= 1 && R.spawnJitter >= 0);
  const waits = new Set();
  for (let seed = 1; seed <= 20; seed++) {
    const s = api.newGame(seed);
    assert.equal(api.placeHives(s, 3), 3, 'seed ' + seed);
    for (const h of s.hives) {
      assert.deepEqual(Object.keys(h).sort(), ['hp', 'wait', 'x', 'y']);
      assert.equal(h.hp, R.hiveHits);
      assert.ok(Number.isInteger(h.wait));
      assert.ok(h.wait >= R.spawnEvery - 1 && h.wait <= R.spawnEvery - 1 + R.spawnJitter, 'wait ' + h.wait);
      waits.add(h.wait);
    }
    assert.deepEqual(JSON.parse(JSON.stringify(s.hives)), s.hives);
  }
  assert.ok(waits.size > 10, 'the wait draw varies: ' + waits.size + ' distinct values');
});

test('S5-P2, SPN-1: placed hives stand on free cells, far from the start and from each other', () => {
  need();
  assert.ok(D >= 1 && SP >= 1);
  for (let seed = 1; seed <= 30; seed++) {
    const s = api.newGame(seed);
    const placed = api.placeHives(s, 8);
    assert.equal(placed, s.hives.length, 'seed ' + seed);
    assert.ok(placed >= 3, 'seed ' + seed + ' placed ' + placed);
    s.hives.forEach((a, i) => {
      assert.ok(api.isFree(s.level, a.x, a.y), 'free cell');
      assert.ok(a.x !== s.player.x || a.y !== s.player.y, 'never on the player');
      assert.ok(cheb(a.x, a.y, s.level.start.x, s.level.start.y) >= R.hiveMinStartDist, 'start distance, seed ' + seed);
      s.hives.forEach((b, j) => {
        if (i !== j) assert.ok(cheb(a.x, a.y, b.x, b.y) >= R.hiveMinSpacing, 'spacing, seed ' + seed);
      });
    });
  }
});

test('S5-P2: the start distance bound is inclusive: exactly hiveMinStartDist cells away is allowed, one less is not', () => {
  need();
  const at = build(corridor(D + 1), 1, 1, 3);
  assert.equal(api.placeHives(at, 1), 1);
  assert.deepEqual(at.hives.map((h) => [h.x, h.y]), [[D + 1, 1]]);
  const short = build(corridor(D), 1, 1, 3);
  const before = JSON.stringify(short);
  assert.equal(api.placeHives(short, 1), 0);
  assert.equal(JSON.stringify(short), before, 'no candidate: nothing changes and nothing is drawn');
});

test('S5-P2: the spacing bound is inclusive: exactly hiveMinSpacing cells from an existing hive is allowed, one less is not', () => {
  need();
  for (let seed = 1; seed <= 15; seed++) {
    const s = build(room(D + SP + 3, 7), 1, 1, seed);
    s.hives.push({ x: D + 1, y: 3, hp: 3, wait: 50 });
    assert.equal(api.placeHives(s, 1), 1, 'seed ' + seed);
    const h = s.hives[1];
    assert.equal(h.x, D + 1 + SP, 'seed ' + seed + ': only the last column is far enough from the hive and from the start');
    assert.equal(cheb(h.x, h.y, D + 1, 3), SP);
  }
});

test('S5-P2: a hive never lands on the cell of an existing hive', () => {
  need();
  for (let seed = 1; seed <= 30; seed++) {
    const s = build(room(D + SP + 3, 7), 1, 1, seed);
    s.hives.push({ x: D + 1 + SP, y: 3, hp: 3, wait: 50 });
    assert.equal(api.placeHives(s, 1), 1);
    const h = s.hives[1];
    assert.ok(h.x !== D + 1 + SP || h.y !== 3, 'seed ' + seed + ': not on the existing hive');
    assert.equal(h.x, D + 1, 'seed ' + seed);
  }
});

test('S5-P2: a hive never lands on the player, a hunter or a shot', () => {
  need();
  for (let seed = 1; seed <= 40; seed++) {
    const s = build(room(D + 11, 5), 1, 1, seed);
    s.player.x = D + 9;
    s.player.y = 2;
    s.hunters.push({ x: D + 1, y: 1 }, { x: D + 1, y: 2 }, { x: D + 1, y: 3 });
    s.shots.push({ x: D + 2, y: 1, facing: 2 }, { x: D + 2, y: 2, facing: 2 }, { x: D + 2, y: 3, facing: 2 });
    assert.equal(api.placeHives(s, 1), 1);
    const h = s.hives[0];
    const key = h.x + ',' + h.y;
    const taken = [[D + 9, 2], [D + 1, 1], [D + 1, 2], [D + 1, 3], [D + 2, 1], [D + 2, 2], [D + 2, 3]].map((c) => c.join(','));
    assert.ok(!taken.includes(key), 'seed ' + seed + ' placed on ' + key);
  }
});

test('S5-P3, LVL-1, COL-4: a candidate that would cut the level is never chosen (single corridor)', () => {
  need();
  for (let seed = 1; seed <= 20; seed++) {
    const s = build(corridor(D + 8), 1, 1, seed);
    assert.equal(api.placeHives(s, 1), 1);
    assert.deepEqual(s.hives.map((h) => [h.x, h.y]), [[D + 8, 1]], 'seed ' + seed + ': only the dead end cannot cut the corridor');
    assert.deepEqual(unreachable(s), []);
  }
});

// Two blocks joined by a top and a bottom corridor: a ring. Wide enough that
// both corridors and the right block hold cells a second hive may take.
const RING_W = D + SP + 14;

function ringLevel() {
  const rows = [];
  for (let y = 0; y < 13; y++) rows.push('#'.repeat(RING_W).split(''));
  const open = (x0, x1, y0, y1) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) rows[y][x] = '.';
  };
  open(1, 5, 1, 11);
  open(6, RING_W - 6, 1, 1);
  open(6, RING_W - 6, 11, 11);
  open(RING_W - 5, RING_W - 2, 1, 11);
  return rows.map((r) => r.join(''));
}

test('S5-P3: two hives that would cut the level together are not both placed', () => {
  need();
  for (let seed = 1; seed <= 30; seed++) {
    const s = build(ringLevel(), 1, 1, seed);
    s.hives.push({ x: D + 2, y: 1, hp: 3, wait: 50 });
    assert.deepEqual(unreachable(s), [], 'the first hive alone cuts nothing');
    assert.equal(api.placeHives(s, 1), 1, 'seed ' + seed);
    assert.deepEqual(unreachable(s), [], 'seed ' + seed + ' placed ' + JSON.stringify(s.hives[1]));
  }
});

test('S5-P3, S5-P4, SHT-8: over 40 seeds every free cell stays reachable and every hive has a free orthogonal neighbour', () => {
  need();
  for (let seed = 1; seed <= 40; seed++) {
    const s = api.newGame(seed);
    api.placeHives(s, 8);
    assert.deepEqual(unreachable(s), [], 'seed ' + seed);
    const taken = new Set(s.hives.map((h) => h.x + ',' + h.y));
    for (const h of s.hives) {
      const open = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter((d) => api.isFree(s.level, h.x + d[0], h.y + d[1]) && !taken.has((h.x + d[0]) + ',' + (h.y + d[1])));
      assert.ok(open.length >= 1, 'seed ' + seed + ' hive ' + h.x + ',' + h.y + ' can be hit from a neighbour');
    }
  }
});

test('S5-P6, ASM-2: placement draws one pick, then one wait draw, and nothing else', () => {
  need();
  for (const seed of [1, 2, 3]) {
    const s = build(room(D + 11, 7), 1, 1, seed);
    const r = { s: s.rng.s };
    const cells = [];
    for (let y = 1; y <= 5; y++) {
      for (let x = 1; x <= D + 9; x++) if (cheb(x, y, 1, 1) >= R.hiveMinStartDist) cells.push([x, y]);
    }
    assert.equal(cells.length, 45);
    const pick = cells[api.rngInt(r, cells.length)];
    const wait = R.spawnEvery - 1 + api.rngInt(r, R.spawnJitter + 1);
    assert.equal(api.placeHives(s, 1), 1);
    assert.deepEqual(s.hives, [{ x: pick[0], y: pick[1], hp: R.hiveHits, wait: wait }]);
    assert.equal(s.rng.s, r.s, 'no other draw');
  }
});

test('S5-P6: a rejected candidate is spent with one draw and is not drawn again', () => {
  need();
  for (const seed of [4, 5, 6]) {
    const s = build(corridor(D + 8), 1, 1, seed);
    const r = { s: s.rng.s };
    const left = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => D + i);
    let x = -1;
    while (x !== D + 8) x = left.splice(api.rngInt(r, left.length), 1)[0];
    const wait = R.spawnEvery - 1 + api.rngInt(r, R.spawnJitter + 1);
    assert.equal(api.placeHives(s, 1), 1);
    assert.deepEqual(s.hives, [{ x: D + 8, y: 1, hp: R.hiveHits, wait: wait }]);
    assert.equal(s.rng.s, r.s);
  }
});

test('S5-P6, ASM-2: the same seed gives the same hives and RNG state, other seeds give other placements', () => {
  need();
  const runs = [];
  for (const seed of [1, 2, 3, 4, 5]) {
    const a = api.newGame(seed);
    const b = api.newGame(seed);
    api.placeHives(a, 3);
    api.placeHives(b, 3);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
    runs.push(JSON.stringify(a.hives));
  }
  assert.equal(new Set(runs).size, 5);
});

test('S5-P7, SPN-1: a request with too little room places fewer, returns the number placed and ends', () => {
  need();
  for (let seed = 1; seed <= 10; seed++) {
    const s = build(room(D + SP + 3, 7), 1, 1, seed);
    const placed = api.placeHives(s, 6);
    assert.equal(placed, s.hives.length, 'seed ' + seed);
    assert.ok(placed >= 1 && placed <= 2, 'seed ' + seed + ' placed ' + placed);
    if (placed === 2) assert.ok(cheb(s.hives[0].x, s.hives[0].y, s.hives[1].x, s.hives[1].y) >= R.hiveMinSpacing);
  }
  const bare = build(corridor(D), 1, 1, 2);
  assert.equal(api.placeHives(bare, 6), 0);
  assert.deepEqual(bare.hives, []);
});

test('SHT-8, S5-P5: a placed hive takes exactly hiveHits hits to destroy, end to end', () => {
  need();
  const s = build(corridor(D + 8), 1, 1, 7);
  assert.equal(api.placeHives(s, 1), 1);
  assert.equal(s.hives[0].hp, R.hiveHits);
  assert.equal(R.hiveHits, 3, 'this test fires two shots, then a third');
  s.player.x = D - 12;
  api.step(s, { fire: true });
  api.step(s, { fire: true });
  for (let t = 0; t < 40; t++) api.step(s, {});
  assert.equal(s.hives.length, 1, 'two hits do not destroy it');
  assert.equal(s.hives[0].hp, R.hiveHits - 2);
  api.step(s, { fire: true });
  for (let t = 0; t < 40; t++) api.step(s, {});
  assert.deepEqual(s.hives, [], 'the hiveHits-th hit destroys it');
  assert.deepEqual(s.shots, []);
});

// ---- spawning: spawnHunters(state, { cap, every, jitter }) and step 7 ----

function needSpawn() {
  assert.equal(typeof api.spawnHunters, 'function', 'spawnHunters must be exported by src/game.js');
}

const mk = (x, y, wait) => ({ x: x, y: y, hp: 3, wait: wait });
const LIM = { cap: 50, every: 10, jitter: 6 };

test('S5-S1, SPN-2: a hive counts its wait down, attempts on the call after it reaches 0, then again every `every` calls', () => {
  needSpawn();
  const s = build(room(21, 7), 1, 1, 2);
  s.hives.push(mk(10, 3, 3));
  const attempts = [];
  for (let call = 1; call <= 16; call++) {
    const before = s.hunters.length;
    api.spawnHunters(s, { cap: 50, every: 5, jitter: 0 });
    if (s.hunters.length > before) attempts.push(call);
  }
  assert.deepEqual(attempts, [4, 9, 14]);
});

test('S5-S2, S5-S6, SPN-3: an attempt picks among the free neighbours in direction order, then draws the next wait', () => {
  needSpawn();
  for (let seed = 1; seed <= 6; seed++) {
    const s = build(room(21, 7), 1, 1, seed);
    s.hives.push(mk(10, 3, 0));
    const r = { s: s.rng.s };
    const d = api.DIRS[api.rngInt(r, 8)];
    const wait = LIM.every - 1 + api.rngInt(r, LIM.jitter + 1);
    assert.equal(api.spawnHunters(s, LIM), 1);
    assert.deepEqual(s.hunters, [born(10 + d.dx, 3 + d.dy, 10, 3)], 'seed ' + seed);
    assert.equal(s.hives[0].wait, wait);
    assert.equal(s.rng.s, r.s, 'no other draw');
  }
});

test('S5-S1, S5-S6: with the real values the next wait is spawnEvery - 1 plus a seeded draw that spreads over the jitter', () => {
  needSpawn();
  const s = build(room(21, 7), 1, 1, 8);
  s.hives.push(mk(10, 3, 0));
  const waits = new Set();
  for (let i = 0; i < 60; i++) {
    s.hives[0].wait = 0;
    s.hunters.length = 0;
    api.spawnHunters(s, { cap: R.hunterCap, every: R.spawnEvery, jitter: R.spawnJitter });
    const w = s.hives[0].wait;
    assert.ok(w >= R.spawnEvery - 1 && w <= R.spawnEvery - 1 + R.spawnJitter, 'wait ' + w);
    waits.add(w);
  }
  assert.ok(waits.size > 20, 'the draw spreads: ' + waits.size + ' distinct waits in 60 attempts');
});

test('S5-S1: a hive without a numeric wait is inert: no hunter, no draw, no change', () => {
  needSpawn();
  const s = build(room(21, 7), 1, 1, 2);
  s.hives.push({ x: 10, y: 3, hp: 3 });
  const before = JSON.stringify(s);
  for (let i = 0; i < 40; i++) api.spawnHunters(s, LIM);
  assert.equal(JSON.stringify(s), before);
  for (let i = 0; i < 300; i++) api.step(s, {});
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.hives, [{ x: 10, y: 3, hp: 3 }]);
});

test('S5-S2, SPN-3: the new hunter is never on the player, and a lone free neighbour is always the one used', () => {
  needSpawn();
  for (let seed = 1; seed <= 20; seed++) {
    const s = build(room(11, 3), 6, 1, seed);
    s.hives.push(mk(5, 1, 0));
    assert.equal(api.spawnHunters(s, LIM), 1);
    assert.deepEqual(s.hunters, [born(4, 1, 5, 1)], 'seed ' + seed + ': (6, 1) is the player');
  }
});

test('S5-S4, S5-S2: no free neighbour (a shot, a hunter, walls) means no hunter, no pick draw, and the timer resets', () => {
  needSpawn();
  const setups = [
    (s) => s.shots.push({ x: 4, y: 1, facing: 2 }),
    (s) => s.hunters.push({ x: 4, y: 1 }),
  ];
  for (const setup of setups) {
    const s = build(room(11, 3), 6, 1, 3);
    s.hives.push(mk(5, 1, 0));
    setup(s);
    const shots = JSON.stringify(s.shots);
    const hunters = JSON.stringify(s.hunters);
    const r = { s: s.rng.s };
    const wait = LIM.every - 1 + api.rngInt(r, LIM.jitter + 1);
    assert.equal(api.spawnHunters(s, LIM), 0);
    assert.equal(JSON.stringify(s.shots), shots);
    assert.equal(JSON.stringify(s.hunters), hunters);
    assert.equal(s.hives[0].wait, wait);
    assert.equal(s.rng.s, r.s, 'only the wait was drawn');
  }
  const dead = build(['#####', '#.#.#', '#####'], 1, 1, 3);
  dead.hives.push(mk(3, 1, 0));
  assert.equal(api.spawnHunters(dead, LIM), 0);
  assert.deepEqual(dead.hunters, []);
  assert.ok(dead.hives[0].wait >= LIM.every - 1);
});

test('S5-S2, MOV-3: the new hunter obeys the corner rule, so a cut corner is never a spawn cell', () => {
  needSpawn();
  for (let seed = 1; seed <= 30; seed++) {
    const s = build(['#####', '#.#.#', '#...#', '#####'], 3, 1, seed);
    s.hives.push(mk(2, 2, 0));
    const r = { s: s.rng.s };
    const open = [[3, 2], [1, 2]];
    const want = open[api.rngInt(r, open.length)];
    api.spawnHunters(s, LIM);
    assert.deepEqual(s.hunters, [born(want[0], want[1], 2, 2)], 'seed ' + seed);
  }
});

test('S5-S3, SPN-4: at the cap no hunter is made, no pick is drawn, and the timer still resets', () => {
  needSpawn();
  const s = build(room(21, 7), 1, 1, 5);
  s.hives.push(mk(10, 3, 0));
  s.hunters.push({ x: 18, y: 5 });
  const r = { s: s.rng.s };
  const wait = LIM.every - 1 + api.rngInt(r, LIM.jitter + 1);
  assert.equal(api.spawnHunters(s, { cap: 1, every: LIM.every, jitter: LIM.jitter }), 0);
  assert.deepEqual(s.hunters, [{ x: 18, y: 5 }]);
  assert.equal(s.hives[0].wait, wait);
  assert.equal(s.rng.s, r.s);
  s.hives[0].wait = 0;
  assert.equal(api.spawnHunters(s, { cap: 2, every: LIM.every, jitter: LIM.jitter }), 1, 'one below the cap still spawns');
  assert.equal(s.hunters.length, 2);
});

test('S5-S3: the cap is shared by all hives: two hives due in one tick and one free slot make one hunter', () => {
  needSpawn();
  const s = build(room(21, 7), 1, 1, 6);
  s.hives.push(mk(8, 3, 0), mk(16, 3, 0));
  assert.equal(api.spawnHunters(s, { cap: 1, every: 20, jitter: 0 }), 1);
  assert.equal(s.hunters.length, 1);
  assert.ok(Math.abs(s.hunters[0].x - 8) <= 1, 'the earlier hive in the array got the slot');
  assert.deepEqual(s.hives.map((h) => h.wait), [19, 19], 'both timers reset, the capped one too');
});

test('S5-S5, SPN-5: a hive destroyed in a tick spawns nothing that tick, and never again; its hunters stay and move', () => {
  needSpawn();
  const s = build(room(9, 3), 1, 1, 4);
  s.hives.push(mk(4, 1, 0));
  s.hives[0].hp = 1;
  s.hunters.push({ x: 7, y: 1 });
  s.shots.push({ x: 3, y: 1, facing: 2 });
  s.rng = api.createRng(77);
  api.step(s, {});
  assert.deepEqual(s.hives, [], 'the shot destroyed the hive in step 4');
  assert.deepEqual(s.hunters, [{ x: 7, y: 1 }], 'step 7 never saw the hive: nothing spawned');
  for (let t = 0; t < 400; t++) api.step(s, {});
  assert.equal(s.hunters.length + s.contacts, 1, 'no hunter was ever made after the hive went');
  assert.equal(s.contacts, 1, 'the surviving hunter walked to the player');
});

test('S5-S7, COL-5: a hunter made in a tick does not move or touch the player in that tick', () => {
  needSpawn();
  for (let seed = 1; seed <= 10; seed++) {
    const s = build(room(9, 3), 1, 1, seed);
    s.hives.push(mk(3, 1, 0));
    s.tick = 5;
    const r = { s: s.rng.s };
    const list = [[4, 1], [2, 1]];
    const want = list[api.rngInt(r, 2)];
    const shooter = api.rngInt(r, 100) < 10;
    api.step(s, {});
    const expected = born(want[0], want[1], 3, 1);
    if (shooter) Object.assign(expected, { kind: 'shooter', id: 5 * 16, cool: 0 });
    assert.deepEqual(s.hunters, [expected], 'seed ' + seed + ': on its spawn cell');
    assert.equal(s.contacts, 0, 'seed ' + seed);
  }
});

test('S5-S7, COL-5: contact resolves before spawn, so a contact frees a cap slot the spawn uses in the same tick', () => {
  needSpawn();
  const cap = R.hunterCap;
  const clear = R.respawnClearRadius;
  const s = build(room(clear + cap + 20, 7), 1, 1, 3);
  s.hives.push(mk(clear + cap + 10, 3, 0));
  s.hunters.push({ x: 1, y: 1 });
  for (let i = 0; i < cap - 1; i++) s.hunters.push({ x: clear + 3 + i, y: 5 });
  assert.equal(s.hunters.length, cap);
  api.step(s, {});
  assert.equal(s.contacts, 1);
  assert.equal(s.hunters.length, cap, 'the touching hunter went first, so the spawn found a free slot');
  assert.ok(s.hives[0].wait >= R.spawnEvery - 1);
});

test('S5-S8: bad limits throw a RangeError before anything changes', () => {
  needSpawn();
  const s = build(room(21, 7), 1, 1, 2);
  s.hives.push(mk(10, 3, 0));
  const before = JSON.stringify(s);
  const bad = [undefined, null, 5, { cap: -1, every: 5, jitter: 0 }, { cap: 1, every: 0, jitter: 0 }, { cap: 1, every: 5, jitter: -1 },
    { cap: 1.5, every: 5, jitter: 0 }, { cap: 1, every: 5 }, { cap: '1', every: 5, jitter: 0 }];
  for (const limits of bad) {
    assert.throws(() => api.spawnHunters(s, limits), RangeError, JSON.stringify(limits));
    assert.equal(JSON.stringify(s), before);
  }
});

test('S5-S3, SPN-4: over 1500 ticks three hives that hunters cannot get out of fill to the cap and never pass it', () => {
  needSpawn();
  const rows = [];
  for (let y = 0; y < 7; y++) rows.push(y === 0 || y === 6 ? '#'.repeat(22) : '#..#' + '.'.repeat(17) + '#');
  const s = build(rows, 1, 3, 4);
  s.hives.push(mk(8, 2, 10), mk(14, 4, 40), mk(18, 2, 90));
  let peak = 0;
  for (let t = 0; t < 1500; t++) {
    api.step(s, {});
    assert.ok(s.hunters.length <= R.hunterCap, 'tick ' + t);
    peak = Math.max(peak, s.hunters.length);
  }
  assert.equal(peak, R.hunterCap);
  assert.equal(s.contacts, 0);
});

test('SPN-2, SPN-3, S5-S1: in a default game placed hives make their first hunters within one interval', () => {
  needSpawn();
  const s = api.newGame(5);
  assert.equal(api.placeHives(s, R.hiveCount), R.hiveCount);
  const firsts = s.hives.map((h) => h.wait + 1);
  const first = Math.min(...firsts);
  for (let t = 0; t < first - 1; t++) api.step(s, {});
  assert.equal(s.hunters.length, 0, 'nothing before the first hive is due');
  api.step(s, {});
  assert.equal(s.hunters.length, 1, 'the due hive makes one hunter on step wait + 1');
  const h = s.hunters[0];
  const owner = s.hives.find((v) => Math.max(Math.abs(v.x - h.x), Math.abs(v.y - h.y)) === 1);
  assert.ok(owner !== undefined, 'next to a hive');
});

// ---- item 7: the shooter roll ----

const shooterFields = (h) => ['kind', 'id', 'cool'].filter((k) => Object.hasOwn(h, k));

test('item 7: one roll per hunter made, after the cell pick and before the wait draw', () => {
  needSpawn();
  for (let seed = 1; seed <= 12; seed++) {
    const s = build(room(21, 7), 1, 1, seed);
    s.hives.push(mk(10, 3, 0));
    s.tick = 9;
    const r = { s: s.rng.s };
    const d = api.DIRS[api.rngInt(r, 8)];
    const roll = api.rngInt(r, 100);
    const wait = LIM.every - 1 + api.rngInt(r, LIM.jitter + 1);
    assert.equal(api.spawnHunters(s, { cap: LIM.cap, every: LIM.every, jitter: LIM.jitter, shooterPercent: 50 }), 1);
    const expected = born(10 + d.dx, 3 + d.dy, 10, 3);
    if (roll < 50) Object.assign(expected, { kind: 'shooter', id: 9 * 16, cool: 0 });
    assert.deepEqual(s.hunters, [expected], 'seed ' + seed);
    assert.equal(s.hives[0].wait, wait, 'seed ' + seed + ': the wait comes after the roll');
    assert.deepEqual(s.rng, r, 'seed ' + seed + ': exactly three draws');
  }
});

test('item 7: a share of 0 draws nothing, and a direct call without a share makes no roll', () => {
  needSpawn();
  for (const limits of [{ cap: 50, every: 10, jitter: 6 }, { cap: 50, every: 10, jitter: 6, shooterPercent: 0 }]) {
    const s = build(room(21, 7), 1, 1, 3);
    s.hives.push(mk(10, 3, 0));
    const r = { s: s.rng.s };
    const d = api.DIRS[api.rngInt(r, 8)];
    const wait = LIM.every - 1 + api.rngInt(r, LIM.jitter + 1);
    assert.equal(api.spawnHunters(s, limits), 1);
    assert.deepEqual(s.hunters, [born(10 + d.dx, 3 + d.dy, 10, 3)]);
    assert.deepEqual(shooterFields(s.hunters[0]), []);
    assert.equal(s.hives[0].wait, wait);
    assert.deepEqual(s.rng, r);
  }
});

test('item 7: a refused spawn makes no roll', () => {
  needSpawn();
  const full = build(room(21, 7), 1, 1, 4);
  full.hives.push(mk(10, 3, 0));
  full.hunters.push({ x: 5, y: 3 });
  const r = { s: full.rng.s };
  const wait = LIM.every - 1 + api.rngInt(r, LIM.jitter + 1);
  assert.equal(api.spawnHunters(full, { cap: 1, every: LIM.every, jitter: LIM.jitter, shooterPercent: 100 }), 0, 'at the cap');
  assert.equal(full.hives[0].wait, wait, 'only the wait is drawn');
  assert.deepEqual(full.rng, r, 'exactly one draw: no roll at the cap');
  const boxed = build(room(5, 3), 1, 1, 4);
  boxed.hives.push(mk(3, 1, 0));
  boxed.player.x = 1;
  boxed.hunters.push({ x: 2, y: 1 }, { x: 4, y: 1 });
  const before = { s: boxed.rng.s };
  const w2 = LIM.every - 1 + api.rngInt(before, LIM.jitter + 1);
  assert.equal(api.spawnHunters(boxed, { cap: 50, every: LIM.every, jitter: LIM.jitter, shooterPercent: 100 }), 0, 'no free cell');
  assert.equal(boxed.hives[0].wait, w2);
  assert.deepEqual(boxed.rng, before, 'exactly one draw: no roll without a free cell');
});

test('item 7: the roll below the share makes a shooter, at it or above an ordinary hunter', () => {
  needSpawn();
  let below = 0;
  let above = 0;
  for (let seed = 1; seed <= 80 && (below < 3 || above < 3); seed++) {
    const probe = { s: build(room(21, 7), 1, 1, seed).rng.s };
    api.rngInt(probe, 8);
    const roll = api.rngInt(probe, 100);
    for (const share of [roll, roll + 1]) {
      if (share < 1 || share > 100) continue;
      const s = build(room(21, 7), 1, 1, seed);
      s.hives.push(mk(10, 3, 0));
      api.spawnHunters(s, { cap: 50, every: 10, jitter: 6, shooterPercent: share });
      const isShooter = s.hunters[0].kind === 'shooter';
      assert.equal(isShooter, roll < share, 'seed ' + seed + ', roll ' + roll + ', share ' + share);
      if (isShooter) below++; else above++;
    }
  }
  assert.ok(below >= 3 && above >= 3);
  const all = build(room(21, 7), 1, 1, 5);
  all.hives.push(mk(10, 3, 0), mk(10, 5, 0));
  api.spawnHunters(all, { cap: 50, every: 10, jitter: 6, shooterPercent: 100 });
  assert.deepEqual(all.hunters.map((h) => h.kind), ['shooter', 'shooter']);
  assert.notEqual(all.hunters[0].id, all.hunters[1].id, 'each shooter has its own id');
  assert.ok(all.hunters.every((h) => Number.isInteger(h.id) && h.cool === 0));
});

test('item 7: a bad share throws before anything changes', () => {
  needSpawn();
  const s = build(room(21, 7), 1, 1, 2);
  s.hives.push(mk(10, 3, 0));
  const before = JSON.stringify(s);
  for (const bad of [-1, 101, 1.5, '10', NaN, null, Infinity]) {
    assert.throws(() => api.spawnHunters(s, { cap: 50, every: 10, jitter: 6, shooterPercent: bad }), RangeError, String(bad));
    assert.equal(JSON.stringify(s), before);
  }
  assert.equal(api.spawnHunters(s, { cap: 50, every: 10, jitter: 6, shooterPercent: 0 }), 1);
  const t = build(room(21, 7), 1, 1, 2);
  t.hives.push(mk(10, 3, 0));
  assert.equal(api.spawnHunters(t, { cap: 50, every: 10, jitter: 6, shooterPercent: 100 }), 1);
});

test('item 7: through step the share is the table value of the level and skill, and tuning replaces it', () => {
  needSpawn();
  for (const [skill, level, share] of [[0, 1, 5], [1, 1, 10], [2, 1, 20], [1, 3, 15], [2, 5, 40], [0, 9, 10]]) {
    for (const tuned of [undefined, 0, 100]) {
      for (let seed = 1; seed <= 6; seed++) {
        const s = build(room(21, 7), 1, 1, seed);
        s.skill = skill;
        s.level.number = level;
        s.hives.push(mk(10, 3, 0));
        if (tuned !== undefined) s.tuning = { shooterPercent: tuned };
        const r = { s: s.rng.s };
        api.rngInt(r, 8);
        const roll = api.rngInt(r, 100);
        api.step(s, {});
        const want = tuned === undefined ? share : tuned;
        assert.equal(s.hunters[0].kind === 'shooter', roll < want, 'skill ' + skill + ', level ' + level + ', seed ' + seed + ', tuning ' + tuned);
        if (tuned === 0) assert.deepEqual(shooterFields(s.hunters[0]), []);
        if (tuned === 100) assert.equal(s.hunters[0].kind, 'shooter');
      }
    }
  }
});
