'use strict';

// S4 shooting: CTL-4, CTL-5, SHT-1, SHT-2, SHT-3, SHT-5, SHT-6, TIM-1, ASM-1..3.
// The fire input, shots in flight, travel, removal at walls, the shot cap.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

// A walled rectangle w x h cells, everything inside free.
function room(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  }
  return rows;
}

// A hand-built level inside a real game state, player placed at (x, y).
function build(rows, x, y, facing) {
  const state = api.newGame(1);
  state.level = { number: 1, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: x, y: y } };
  state.player.x = x;
  state.player.y = y;
  state.player.facing = facing === undefined ? 2 : facing;
  state.player.moveWait = 0;
  return state;
}

function need(state) {
  assert.ok(Array.isArray(state.shots), 'state.shots is an array (S4-F3)');
}

function withoutTick(state) {
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.tick;
  return JSON.stringify(copy);
}

const V = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

function randomInputs(seed, n) {
  const pick = api.createRng(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    out.push({ dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: api.rngInt(pick, 3) === 0 });
  }
  return out;
}

test('S4-A1: a new game has empty shots, hunters and hives', () => {
  const s = api.newGame(3);
  need(s);
  assert.deepEqual(s.shots, []);
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.hives, []);
});

test('FID-2, SHT-6, TIM-4: the approved shot values are in RULES (D-6)', () => {
  assert.equal(api.RULES.shotCap, 3);
  assert.equal(api.RULES.shotSpeed, 1);
});

test('S4-F2, S4-F3, SHT-2: fire makes one plain-data shot next to the player and does not move it that tick', () => {
  const s = build(room(13, 13), 5, 5, 2);
  need(s);
  api.step(s, { fire: true });
  assert.deepEqual(s.shots, [{ x: 6, y: 5, facing: 2 }]);
  assert.deepEqual(Object.keys(s.shots[0]).sort(), ['facing', 'x', 'y']);
  assert.deepEqual(s.player, { x: 5, y: 5, facing: 2, moveWait: 0 });
  assert.equal(s.tick, 1);
});

test('S4-T1, SHT-3, TIM-4: an across shot advances shotSpeedAcross cells every tick and keeps flying', () => {
  const s = build(room(15, 13), 2, 5, 2);
  need(s);
  assert.equal(api.RULES.shotSpeedAcross, 2);
  api.step(s, { fire: true });
  assert.equal(s.shots[0].x, 3);
  for (let k = 1; k <= 5; k++) {
    api.step(s, {});
    assert.deepEqual(s.shots, [{ x: 3 + 2 * k, y: 5, facing: 2 }], 'after ' + k + ' ticks');
  }
});

test('SHT-1, OQ-4: a shot flies along each of the eight directions', () => {
  for (let f = 0; f < 8; f++) {
    const s = build(room(13, 13), 6, 6, f);
    need(s);
    const dx = V[f][0];
    const dy = V[f][1];
    api.step(s, { fire: true });
    assert.deepEqual(s.shots, [{ x: 6 + dx, y: 6 + dy, facing: f }], 'start, facing ' + f);
    api.step(s, {});
    api.step(s, {});
    const cells = dy === 0 ? 5 : 3;
    assert.deepEqual(s.shots, [{ x: 6 + cells * dx, y: 6 + cells * dy, facing: f }], 'two ticks later, facing ' + f);
    assert.deepEqual(s.player, { x: 6, y: 6, facing: f, moveWait: 0 }, 'player stays, facing ' + f);
  }
});

test('item 2: cells per tick in each direction', () => {
  const s = build(room(17, 17), 8, 8);
  s.shots = V.map(([dx, dy], facing) => ({ x: 8 + dx, y: 8 + dy, facing }));
  const rng = JSON.stringify(s.rng);
  api.step(s, {});
  assert.deepEqual(s.shots, V.map(([dx, dy], facing) => ({
    x: 8 + (dy === 0 ? 3 : 2) * dx, y: 8 + 2 * dy, facing,
  })));
  assert.equal(JSON.stringify(s.rng), rng);
});

test('S4-T1: the exported advanceShots moves every shot the number of cells it is given', () => {
  const s = build(room(13, 13), 2, 5, 2);
  need(s);
  assert.equal(typeof api.advanceShots, 'function');
  s.shots.push({ x: 3, y: 5, facing: 2 }, { x: 8, y: 1, facing: 4 });
  api.advanceShots(s, 3);
  assert.deepEqual(s.shots, [{ x: 6, y: 5, facing: 2 }, { x: 8, y: 4, facing: 4 }]);
  assert.equal(s.tick, 0, 'advanceShots does not tick');
});

test('S4-T2, SHT-5, OQ-6: a shot is removed at the first wall, never bounces, and walls do not change', () => {
  const rows = room(8, 3);
  const s = build(rows, 1, 1, 2);
  need(s);
  api.step(s, { fire: true });
  const seen = [];
  for (let t = 0; t < 12; t++) {
    for (const sh of s.shots) seen.push(sh.x);
    api.step(s, {});
  }
  assert.deepEqual(seen, [2, 4, 6], 'last seen in the cell before the wall');
  assert.deepEqual(s.shots, []);
  assert.deepEqual(s.level.rows, rows, 'walls are unchanged');
});

test('S4-T2: a diagonal shot is removed when it meets a wall or would cut a corner', () => {
  const s = build(room(9, 9), 3, 3, 3);
  need(s);
  api.step(s, { fire: true });
  assert.deepEqual(s.shots, [{ x: 4, y: 4, facing: 3 }]);
  for (let t = 0; t < 10; t++) api.step(s, {});
  assert.deepEqual(s.shots, []);
  const corner = ['#####', '#.#.#', '#...#', '#...#', '#####'];
  const c = build(corner, 1, 1, 3);
  c.shots.push({ x: 1, y: 2, facing: 5 });
  api.step(c, {});
  assert.deepEqual(c.shots, [], 'a shot on (1,2) facing SW meets the wall column and goes');
  const d = build(['#####', '#...#', '#.#.#', '#...#', '#####'], 1, 1, 3);
  d.shots.push({ x: 1, y: 1, facing: 3 });
  api.step(d, {});
  assert.deepEqual(d.shots, [], 'a shot facing SE with the wall on (2,2) is removed');
  const e = build(['#####', '#.#.#', '#...#', '#...#', '#####'], 1, 1, 3);
  e.shots.push({ x: 1, y: 1, facing: 3 });
  api.step(e, {});
  assert.deepEqual(e.shots, [], 'a free destination with one wall beside the path is a cut corner');
});

test('S4-F4, SHT-2, MOV-2: a fire whose start cell cannot be entered changes nothing but the tick', () => {
  const cases = [
    ['orthogonal wall', room(5, 5), 1, 2, 6],
    ['border, north', room(5, 5), 1, 1, 0],
    ['diagonal into a wall', room(5, 5), 1, 1, 7],
    ['diagonal, one orthogonal wall', ['#####', '#.#.#', '#...#', '#...#', '#####'], 1, 1, 3],
    ['diagonal, both orthogonals walls', ['#####', '#.#.#', '##..#', '#...#', '#####'], 1, 1, 3],
  ];
  for (const [name, rows, x, y, f] of cases) {
    const s = build(rows, x, y, f);
    need(s);
    const before = withoutTick(s);
    api.step(s, { fire: true });
    assert.equal(withoutTick(s), before, name);
    assert.deepEqual(s.shots, [], name + ': no shot');
    assert.equal(s.tick, 1, name + ': tick counts');
  }
});

test('S4-F4, SHT-6, D-6: at most shotCap shots in flight; a refused fire uses nothing', () => {
  const s = build(room(40, 3), 1, 1, 2);
  need(s);
  for (let k = 1; k <= api.RULES.shotCap; k++) {
    api.step(s, { fire: true });
    assert.equal(s.shots.length, k, 'shot ' + k);
  }
  assert.deepEqual(s.shots.map((sh) => sh.x), [6, 4, 2], 'oldest first, two cells apart');
  const twin = JSON.parse(JSON.stringify(s));
  api.step(s, { fire: true });
  api.step(twin, {});
  assert.equal(JSON.stringify(s), JSON.stringify(twin), 'a capped fire is the same as no fire');
  assert.equal(s.shots.length, api.RULES.shotCap);
});

test('S4-C1: the cap counts shots as they stand before this tick\'s removals, then a slot frees up', () => {
  const s = build(room(11, 3), 1, 1, 2);
  need(s);
  s.shots.push({ x: 9, y: 1, facing: 2 }, { x: 4, y: 1, facing: 2 }, { x: 3, y: 1, facing: 2 });
  api.step(s, { fire: true });
  assert.deepEqual(s.shots.map((sh) => sh.x), [6, 5], 'the wall took one and the fire was refused');
  api.step(s, { fire: true });
  assert.deepEqual(s.shots.map((sh) => sh.x), [8, 7, 2], 'the next tick the fire works');
});

test('S4-C1, S4-F5: a new shot stands in its start cell and is not advanced in its firing tick', () => {
  const s = build(room(13, 3), 1, 1, 2);
  need(s);
  api.step(s, { fire: true });
  assert.equal(s.shots[0].x, 2);
  api.step(s, { fire: true });
  assert.deepEqual(s.shots.map((sh) => sh.x), [4, 2]);
});

test('S4-F2, COL-5: move then fire in one tick fires from the new cell along the new facing', () => {
  const s = build(room(9, 9), 2, 2, 2);
  need(s);
  api.step(s, { dx: 0, dy: 1, fire: true });
  assert.deepEqual(s.player, { x: 2, y: 3, facing: 4, moveWait: 2 });
  assert.deepEqual(s.shots, [{ x: 2, y: 4, facing: 4 }]);
});

test('S4-F2, MOV-2: a refused move leaves the facing, so the shot goes along the old facing', () => {
  const s = build(room(9, 9), 2, 1, 2);
  need(s);
  api.step(s, { dx: 0, dy: -1, fire: true });
  assert.deepEqual(s.player, { x: 2, y: 1, facing: 2, moveWait: 0 });
  assert.deepEqual(s.shots, [{ x: 3, y: 1, facing: 2 }]);
});

test('S4-F2, CTL-5: fire still works while the move timer is running', () => {
  const s = build(room(9, 9), 2, 2, 2);
  need(s);
  s.player.moveWait = 2;
  api.step(s, { dx: 0, dy: 1, fire: true });
  assert.deepEqual(s.player, { x: 2, y: 2, facing: 2, moveWait: 1 });
  assert.deepEqual(s.shots, [{ x: 3, y: 2, facing: 2 }]);
});

test('S4-F3, SHT-3: a shot keeps its own direction while the player turns and walks', () => {
  const s = build(room(21, 9), 2, 2, 2);
  need(s);
  api.step(s, { fire: true });
  for (let t = 0; t < 6; t++) api.step(s, { dx: 0, dy: 1 });
  assert.equal(s.player.facing, 4);
  assert.deepEqual(s.shots, [{ x: 15, y: 2, facing: 2 }]);
});

test('S4-F1, CTL-5: one fire per tick; a missing or false fire shoots nothing', () => {
  const s = build(room(13, 3), 1, 1, 2);
  need(s);
  api.step(s, undefined);
  api.step(s, {});
  api.step(s, { fire: false });
  api.step(s, { dx: 0, dy: 0 });
  assert.deepEqual(s.shots, []);
  api.step(s, { fire: true });
  assert.equal(s.shots.length, 1);
});

test('S4-F1: a fire that is not a boolean throws a RangeError before anything changes', () => {
  for (const bad of [1, 0, 'yes', 'true', null, {}, [], NaN]) {
    const s = build(room(9, 9), 4, 4, 2);
    need(s);
    const before = JSON.stringify(s);
    assert.throws(() => api.step(s, { dx: 1, dy: 0, fire: bad }), RangeError, String(bad));
    assert.equal(JSON.stringify(s), before, String(bad) + ': state unchanged');
  }
});

test('S4-A2, ASM-2: firing never touches the RNG', () => {
  const s = api.newGame(5);
  need(s);
  const rng = JSON.stringify(s.rng);
  let fired = 0;
  for (const input of randomInputs(2, 300)) {
    api.step(s, input);
    if (s.shots.length > 0) fired++;
  }
  assert.ok(fired > 0, 'shots were in flight during the run');
  assert.equal(JSON.stringify(s.rng), rng);
});

test('S4-A2, ARC-2, ARC-4: shooting runs are deterministic and a mid-flight JSON clone ends identical', () => {
  const all = randomInputs(9, 600);
  const a = api.newGame(31);
  const b = api.newGame(31);
  need(a);
  for (const input of all) {
    api.step(a, input);
    api.step(b, input);
  }
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = api.newGame(31);
  let i = 0;
  while (i < 600 && c.shots.length === 0) api.step(c, all[i++]);
  assert.ok(c.shots.length > 0, 'a shot is in flight at the clone point');
  const d = JSON.parse(JSON.stringify(c));
  assert.deepEqual(d, c);
  for (; i < 600; i++) {
    api.step(c, all[i]);
    api.step(d, all[i]);
  }
  assert.equal(JSON.stringify(c), JSON.stringify(d));
});

test('S4-T2, SHT-6: over 20 seeds no shot sits in a wall or off the grid and the cap always holds', () => {
  let flights = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const s = api.newGame(seed);
    need(s);
    for (const input of randomInputs(seed + 100, 400)) {
      api.step(s, input);
      assert.ok(s.shots.length <= api.RULES.shotCap, 'cap, seed ' + seed);
      flights += s.shots.length;
      for (const sh of s.shots) {
        assert.ok(api.isFree(s.level, sh.x, sh.y), 'shot on a free cell, seed ' + seed);
        assert.ok(Number.isInteger(sh.facing) && sh.facing >= 0 && sh.facing < 8);
      }
    }
  }
  assert.ok(flights > 0, 'shots flew');
});
