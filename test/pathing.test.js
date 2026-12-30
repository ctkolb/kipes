'use strict';

// S5 hunter movement: PTH-1..PTH-5, COL-6 (S5-M1..M8). moveHunters(state, wanderPercent) is called
// directly with 0 (never wander) or 100 (always wander) wherever the exact path matters.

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

function build(rows, x, y, facing) {
  const state = api.newGame(1);
  state.level = { number: 1, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: x, y: y } };
  state.player.x = x;
  state.player.y = y;
  state.player.facing = facing === undefined ? 2 : facing;
  state.player.moveWait = 0;
  return state;
}

const hunter = (x, y) => ({ x: x, y: y });
const hive = (x, y, hp) => ({ x: x, y: y, hp: hp, wait: 50 });
const shot = (x, y, facing) => ({ x: x, y: y, facing: facing });
const cells = (list) => list.map((h) => [h.x, h.y]);

function need() {
  assert.equal(typeof api.moveHunters, 'function', 'moveHunters must be exported by src/game.js');
}

// A seed whose first rngInt(100) draw is exactly `roll`.
function seedWithFirstRoll(roll) {
  for (let seed = 0; seed < 100000; seed++) {
    if (api.rngInt(api.createRng(seed), 100) === roll) return seed;
  }
  throw new Error('no seed gives a first roll of ' + roll);
}

// Independent breadth-first distance between two cells under the player's step rule, hives solid.
function shortest(level, from, to, hives) {
  const solid = new Set((hives || []).map((h) => h.x + ',' + h.y));
  const seen = new Set([from[0] + ',' + from[1]]);
  let frontier = [from];
  for (let d = 0; frontier.length > 0; d++) {
    if (frontier.some((c) => c[0] === to[0] && c[1] === to[1])) return d;
    const next = [];
    for (const c of frontier) {
      for (const dir of api.DIRS) {
        const k = (c[0] + dir.dx) + ',' + (c[1] + dir.dy);
        if (seen.has(k) || solid.has(k) || !api.canStep(level, c[0], c[1], dir.dx, dir.dy)) continue;
        seen.add(k);
        next.push([c[0] + dir.dx, c[1] + dir.dy]);
      }
    }
    frontier = next;
  }
  return -1;
}

test('S5-M1, PTH-4, TIM-4: a hunter moves on its own act ticks, at most one cell at a time', () => {
  need();
  assert.equal(R.hunterMoveEvery, 7);
  const s = build(room(15, 3), 1, 1, 2);
  s.hunters.push(hunter(12, 1));
  let last = 12;
  const moved = [];
  for (let t = 0; t < 18; t++) {
    api.step(s, {});
    assert.deepEqual(Object.keys(s.hunters[0]).sort(), t < 6 ? ['x', 'y'] : ['wait', 'x', 'y']);
    moved.push(s.hunters[0].x !== last);
    assert.ok(Math.abs(s.hunters[0].x - last) <= 1);
    last = s.hunters[0].x;
  }
  assert.deepEqual(moved, moved.map((_, t) => [6, 11, 16].includes(t)), 'first act on tick 7, then every 5 ticks across');
  assert.equal(s.hunters[0].y, 1);
});

// A calm hunter far enough away to keep its heading. Choose a seed whose
// first two acts neither turn nor rest.
function calmActor(heading, skill, level, firstBeat) {
  const s = build(room(86, 19), 1, 9);
  s.skill = skill;
  s.level.number = level;
  s.tick = firstBeat - 1;
  for (let seed = 0; ; seed++) {
    const twin = api.createRng(seed);
    const keepHeading = R.calmRestPercent + R.calmTurnPercent;
    if (api.rngInt(twin, 100) >= keepHeading && api.rngInt(twin, 100) >= keepHeading) {
      s.rng = api.createRng(seed);
      break;
    }
  }
  const actor = { ...hunter(60, 9), mood: 'calm', dir: heading, scared: 0 };
  s.hunters.push(actor);
  return { s, actor };
}

test('item 3: step time across is two thirds of the step time down, for every value', () => {
  for (const [skill, level, down, across] of [[0, 1, 9, 6], [0, 4, 8, 5], [1, 1, 7, 5], [1, 4, 6, 4], [1, 7, 5, 3], [2, 4, 4, 3]]) {
    for (const [heading, dx] of [[2, 1], [6, -1]]) {
      const { s, actor } = calmActor(heading, skill, level, down);
      api.step(s, {});
      assert.equal(actor.x, 60 + dx);
      assert.equal(actor.wait, across - 1, 'down ' + down);
      for (let t = 1; t < across; t++) {
        api.step(s, {});
        assert.equal(actor.x, 60 + dx, 'still waiting at ' + t);
      }
      api.step(s, {});
      assert.equal(actor.x, 60 + 2 * dx, 'acts again after ' + across);
    }
  }
});

test('item 3: the next act tick after a step in each of the eight directions', () => {
  const timings = [7, 7, 5, 7, 7, 7, 5, 7];
  for (const [heading, { dx, dy }] of api.DIRS.entries()) {
    const { s, actor } = calmActor(heading, 1, 1, 7);
    const seen = [];
    for (let t = 7; t <= 7 + timings[heading]; t++) {
      const before = [actor.x, actor.y];
      api.step(s, {});
      if (actor.x !== before[0] || actor.y !== before[1]) seen.push([t, actor.x, actor.y]);
    }
    assert.deepEqual(seen, [[7, 60 + dx, 9 + dy], [7 + timings[heading], 60 + 2 * dx, 9 + 2 * dy]], 'heading ' + heading);
  }
});

test('item 3: an act without a step is followed by the next act exactly D ticks later', () => {
  const { s: rest, actor: resting } = calmActor(2, 1, 1, 7);
  rest.rng = api.createRng(seedWithFirstRoll(0));
  const rows = ['###########', '#.......#.#', '###########'];
  for (const [kind, s, actor] of [
    ['rest', rest, resting],
    ['blocked', build(rows, 1, 1), { ...hunter(9, 1), mood: 'calm', dir: 2, scared: 0 }],
    ['no path', build(rows, 1, 1), hunter(9, 1)],
    ['contact', build(rows, 1, 1), hunter(1, 1)],
  ]) {
    s.tick = 6;
    s.hunters = [actor];
    const position = [actor.x, actor.y];
    api.step(s, {});
    assert.deepEqual([actor.x, actor.y], position, kind);
    assert.equal(actor.wait, 6, kind);
    if (kind === 'contact') {
      assert.equal(s.contacts, 1);
      continue;
    }
    const rng = JSON.stringify(s.rng);
    for (let elapsed = 1; elapsed < 7; elapsed++) {
      api.step(s, {});
      assert.equal(actor.wait, 6 - elapsed, kind);
      assert.deepEqual([actor.x, actor.y], position, kind);
      assert.equal(JSON.stringify(s.rng), rng);
    }
    api.step(s, {});
    assert.ok(actor.wait === 6 || (kind === 'rest' && actor.wait === 4), kind + ' acts at the next due tick');
    if (kind !== 'no path') assert.notEqual(JSON.stringify(s.rng), rng, kind + ' rolls only when due');
  }
});

test('item 3: a mixed walk across, down, across and idle acts on the exact ticks', () => {
  const { s, actor } = calmActor(2, 1, 1, 7);
  const keep = seedWithFirstRoll(50);
  for (const [tick, direction, expected, wait] of [
    [7, 2, [61, 9], 4], [12, 4, [61, 10], 6], [19, 6, [60, 10], 4],
    [24, 6, [60, 10], 6], [31, 2, [61, 10], 4],
  ]) {
    const before = [actor.x, actor.y];
    const rng = JSON.stringify(s.rng);
    while (s.tick + 1 < tick) {
      api.step(s, {});
      assert.deepEqual([actor.x, actor.y], before);
      assert.equal(JSON.stringify(s.rng), rng);
    }
    actor.dir = direction;
    s.rng = api.createRng(tick === 24 ? seedWithFirstRoll(0) : keep);
    api.step(s, {});
    assert.deepEqual([actor.x, actor.y], expected, 'tick ' + tick);
    assert.equal(actor.wait, wait);
  }
});

test('item 3: hunters due on one tick act in array order against live cells', () => {
  for (const frontFirst of [true, false]) {
    const s = build(room(14, 3), 1, 1);
    const front = { ...hunter(5, 1), wait: 0 };
    const back = { ...hunter(6, 1), wait: 0 };
    s.hunters = frontFirst ? [front, back] : [back, front];
    const { s: quiet } = calmActor(2, 1, 1, 7);
    s.rng = quiet.rng;
    api.step(s, {});
    assert.equal(front.x, 4);
    assert.equal(back.x, frontFirst ? 5 : 6);
    assert.equal(back.wait, frontFirst ? 4 : 6);
    assert.equal(new Set(s.hunters.map((hu) => hu.x)).size, 2);
    assert.deepEqual(s.hunters, frontFirst ? [front, back] : [back, front]);
  }
});

test('item 3: a hunter that never steps across keeps the v0.2.1 beat', () => {
  const s = build(room(3, 24), 1, 1);
  const actor = hunter(1, 18);
  s.hunters.push(actor);
  const moves = [];
  for (let t = 1; t <= 29; t++) {
    const y = actor.y;
    s.rng = api.createRng(seedWithFirstRoll(50));
    api.step(s, {});
    if (actor.y !== y) moves.push([t, actor.y]);
    if (t < 7) assert.equal(Object.hasOwn(actor, 'wait'), false, 'before its first old beat');
  }
  assert.deepEqual(moves, [[7, 17], [14, 16], [21, 15], [28, 14]]);
});

test('item 3: a due hunter follows the player position of this tick', () => {
  const s = build(room(14, 3), 1, 1);
  const actor = { ...hunter(6, 1), wait: 0 };
  s.hunters.push(actor);
  s.rng = api.createRng(seedWithFirstRoll(50));
  api.step(s, {});
  assert.equal(actor.x, 5);
  s.player.x = 9;
  for (let i = 0; i < 4; i++) api.step(s, {});
  assert.equal(actor.x, 5);
  s.rng = api.createRng(seedWithFirstRoll(50));
  api.step(s, {});
  assert.equal(actor.x, 6, 'the route now leads east');
});

test('item 3: the direct moveHunters call ignores and preserves wait', () => {
  const s = build(room(13, 3), 1, 1);
  s.hunters.push({ ...hunter(8, 1), wait: 5 }, hunter(10, 1));
  assert.equal(api.moveHunters(s, 0), 2);
  assert.deepEqual(s.hunters, [{ ...hunter(7, 1), wait: 5 }, hunter(9, 1)]);
});

test('S5-M2, PTH-1, PTH-2: with no wander a hunter reaches the player in exactly the shortest-path number of steps', () => {
  need();
  for (let seed = 1; seed <= 8; seed++) {
    const s = api.newGame(seed);
    const pick = api.createRng(seed + 700);
    const free = [];
    for (let y = 0; y < s.level.h; y++) {
      for (let x = 0; x < s.level.w; x++) {
        if (api.isFree(s.level, x, y) && (x !== s.level.start.x || y !== s.level.start.y)) free.push([x, y]);
      }
    }
    const at = free[api.rngInt(pick, free.length)];
    const from = free[api.rngInt(pick, free.length)];
    if (at[0] === from[0] && at[1] === from[1]) continue;
    s.player.x = at[0];
    s.player.y = at[1];
    s.hunters.push(hunter(from[0], from[1]));
    const want = shortest(s.level, from, at);
    assert.ok(want > 0);
    let calls = 0;
    while ((s.hunters[0].x !== at[0] || s.hunters[0].y !== at[1]) && calls < 3000) {
      api.moveHunters(s, 0);
      calls++;
    }
    assert.equal(calls, want, 'seed ' + seed + ': shortest path to the player\'s current cell, not to the start');
  }
});

test('S5-M2, S5-M3, PTH-3: a hive is solid to hunters, so the chase goes round it', () => {
  need();
  const ring = ['#######', '#.....#', '#.###.#', '#.###.#', '#.....#', '#######'];
  const s = build(ring, 1, 1, 2);
  s.hives.push(hive(3, 1, 3));
  s.hunters.push(hunter(5, 1));
  api.moveHunters(s, 0);
  assert.deepEqual(cells(s.hunters), [[5, 2]], 'the short way is shut by the hive, so it goes down');
  let calls = 1;
  while ((s.hunters[0].x !== 1 || s.hunters[0].y !== 1) && calls < 50) {
    api.moveHunters(s, 0);
    calls++;
    assert.ok(s.hunters[0].x !== 3 || s.hunters[0].y !== 1, 'never inside the hive');
  }
  assert.equal(calls, 10, 'round the ring the long way');
});

test('S5-M5, PTH-3: a hunter with no path stays and draws nothing, wandering or not', () => {
  need();
  const blocked = build(room(9, 3), 1, 1, 2);
  blocked.hives.push(hive(4, 1, 3));
  blocked.hunters.push(hunter(6, 1));
  const pocket = build(['#####', '#.#.#', '#####'], 1, 1, 2);
  pocket.hunters.push(hunter(3, 1));
  for (const s of [blocked, pocket]) {
    for (const percent of [0, 100]) {
      const before = JSON.stringify(s);
      api.moveHunters(s, percent);
      assert.equal(JSON.stringify(s), before, 'no path, percent ' + percent + ': nothing changes, not even the RNG');
    }
  }
});

test('S5-M3, MOV-3, D-5: hunters obey the strict corner rule', () => {
  need();
  const s = build(['#####', '#.#.#', '#...#', '#####'], 1, 1, 2);
  s.hunters.push(hunter(3, 1));
  const path = [];
  for (let i = 0; i < 4; i++) {
    api.moveHunters(s, 0);
    path.push([s.hunters[0].x, s.hunters[0].y]);
  }
  assert.deepEqual(path, [[3, 2], [2, 2], [1, 2], [1, 1]], 'no step cuts the wall corner at (2, 1)');
});

test('S5-M2: ties go to the first direction in N, NE, E, SE, S, SW, W, NW order', () => {
  need();
  const s = build(room(9, 7), 3, 3, 2);
  s.hunters.push(hunter(5, 3));
  api.moveHunters(s, 0);
  assert.deepEqual(cells(s.hunters), [[4, 4]], 'SW (4, 4) beats W (4, 3) and NW (4, 2)');
});

test('S5-M2, S5-M6: a hunter whose first choice is taken takes the next, and reuses a cell vacated earlier in the beat', () => {
  need();
  const a = build(room(9, 7), 3, 3, 2);
  a.hunters.push(hunter(5, 3), hunter(4, 4));
  api.moveHunters(a, 0);
  assert.deepEqual(cells(a.hunters), [[4, 3], [3, 3]], 'the first hunter finds SW taken and goes W; the second steps onto the player');
  const b = build(room(9, 7), 3, 3, 2);
  b.hunters.push(hunter(4, 4), hunter(5, 3));
  api.moveHunters(b, 0);
  assert.deepEqual(cells(b.hunters), [[3, 3], [4, 4]], 'the cell the first hunter left is free for the second');
});

test('S5-M6: a train of hunters in a corridor moves as one block, in array order', () => {
  need();
  const s = build(room(12, 3), 1, 1, 2);
  s.hunters.push(hunter(3, 1), hunter(4, 1), hunter(5, 1));
  api.moveHunters(s, 0);
  assert.deepEqual(cells(s.hunters), [[2, 1], [3, 1], [4, 1]]);
  api.moveHunters(s, 0);
  assert.deepEqual(cells(s.hunters), [[1, 1], [2, 1], [3, 1]]);
});

test('S5-M6, S5-M8: a hunter on the player\'s cell holds still and draws nothing; one queued behind it waits', () => {
  need();
  for (const percent of [0, 100]) {
    const s = build(room(9, 3), 1, 1, 2);
    s.hunters.push(hunter(1, 1), hunter(2, 1));
    const r = { s: s.rng.s };
    api.rngInt(r, 100);
    if (percent === 100) api.rngInt(r, 1);
    api.moveHunters(s, percent);
    assert.deepEqual(cells(s.hunters), percent === 0 ? [[1, 1], [2, 1]] : [[1, 1], [3, 1]], 'percent ' + percent);
    assert.equal(s.rng.s, r.s, 'only the queued hunter drew: a roll, plus a pick when it wandered');
  }
});

test('S5-M4, S5-M8: the wander roll is below the percent, drawn first for every moving hunter, and the percent is the argument', () => {
  need();
  const cases = [[0, 0, false], [0, 5, false], [10, 9, true], [10, 10, false], [100, 50, true], [100, 99, true]];
  for (const c of cases) {
    const s = build(room(9, 7), 1, 3, 2);
    s.hunters.push(hunter(6, 3));
    s.rng = api.createRng(seedWithFirstRoll(c[1]));
    const r = { s: s.rng.s };
    api.rngInt(r, 100);
    let want = [5, 4];
    if (c[2]) {
      const d = api.DIRS[api.rngInt(r, 8)];
      want = [6 + d.dx, 3 + d.dy];
    }
    api.moveHunters(s, c[0]);
    assert.deepEqual(cells(s.hunters), [want], 'percent ' + c[0] + ' roll ' + c[1]);
    assert.equal(s.rng.s, r.s, 'percent ' + c[0] + ' roll ' + c[1] + ': draws as expected');
  }
});

test('S5-M4: a wander step is legal: never into a hive or onto another hunter, and the player\'s cell is legal', () => {
  need();
  const s = build(room(9, 3), 7, 1, 2);
  s.hives.push(hive(2, 1, 3));
  s.hunters.push(hunter(3, 1), hunter(4, 1));
  const r = { s: s.rng.s };
  api.rngInt(r, 100);
  api.rngInt(r, 100);
  api.rngInt(r, 1);
  api.moveHunters(s, 100);
  assert.deepEqual(cells(s.hunters), [[3, 1], [5, 1]], 'the first has no legal cell and stays; the second has one');
  assert.equal(s.rng.s, r.s, 'no pick is drawn for a hunter with no legal cell');
  const t = build(room(4, 3), 1, 1, 2);
  t.hunters.push(hunter(2, 1));
  api.moveHunters(t, 100);
  assert.deepEqual(cells(t.hunters), [[1, 1]], 'the player\'s cell is a legal wander cell');
});

test('S5-M7, COL-6: a hunter that steps onto a shot is destroyed and the shot is spent in the same tick', () => {
  need();
  const s = build(room(9, 3), 1, 1, 2);
  s.hunters.push(hunter(6, 1));
  s.shots.push(shot(3, 1, 2));
  s.rng = api.createRng(seedWithFirstRoll(50));
  s.tick = 6;
  api.step(s, {});
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.shots, []);
  assert.equal(s.contacts, 0);
});

test('S5-M7: a waiting hunter and a shot one cell short of it remain even on a global beat tick', () => {
  need();
  const s = build(room(9, 3), 1, 1, 2);
  s.tick = 6;
  s.hunters.push({ ...hunter(6, 1), wait: 1 });
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hunters, [{ ...hunter(6, 1), wait: 0 }]);
  assert.deepEqual(s.shots, [shot(5, 1, 2)]);
});

test('S5-M3, S5-M6, PTH-3, PTH-5: over random play hunters stay on free cells, off hives and off each other', () => {
  need();
  for (let seed = 1; seed <= 12; seed++) {
    const s = api.newGame(seed);
    const pick = api.createRng(seed + 900);
    assert.equal(api.placeHives(s, 3), 3);
    const used = new Set(s.hives.map((h) => h.x + ',' + h.y));
    used.add(s.player.x + ',' + s.player.y);
    while (s.hunters.length < 20) {
      const x = api.rngInt(pick, s.level.w);
      const y = api.rngInt(pick, s.level.h);
      if (!api.isFree(s.level, x, y) || used.has(x + ',' + y)) continue;
      used.add(x + ',' + y);
      s.hunters.push(hunter(x, y));
    }
    let moves = 0;
    for (let t = 0; t < 1200; t++) {
      const before = JSON.stringify(cells(s.hunters));
      api.step(s, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: api.rngInt(pick, 4) === 0 });
      if (JSON.stringify(cells(s.hunters)) !== before) moves++;
      const seen = new Set();
      for (const h of s.hunters) {
        assert.ok(api.isFree(s.level, h.x, h.y), 'a hunter on a free cell, seed ' + seed);
        assert.ok(!s.hives.some((v) => v.x === h.x && v.y === h.y), 'never inside a hive, seed ' + seed);
        const k = h.x + ',' + h.y;
        assert.ok(!seen.has(k), 'no shared cell, seed ' + seed);
        seen.add(k);
      }
      for (const v of s.hives) assert.ok(v.x !== s.player.x || v.y !== s.player.y, 'the player is never inside a hive');
    }
    assert.ok(moves > 50, 'hunters did move, seed ' + seed);
  }
});

// F-1 (r29): a solid hive on an orthogonal support cell closes a diagonal corner, exactly as a wall does.
// Setup everywhere: open 3x3 interior (a 5x5 room), mover on (1,1), diagonal destination (2,2).

// Changed by v0.5.0 item 19 (D-16): the player still does not cross the corner, and now slides along the free side.
test('F-1, D-5, D-6, MOV-3: the player cannot step diagonally past a hive on either orthogonal support cell', () => {
  for (const [support, slid, facing] of [[[2, 1], [1, 2], 4], [[1, 2], [2, 1], 2]]) {
    const s = build(room(5, 5), 1, 1, 2);
    s.hives.push(hive(support[0], support[1], 3));
    api.step(s, { dx: 1, dy: 1 });
    assert.deepEqual([s.player.x, s.player.y], slid, 'slid, not diagonal: hive on support cell ' + support);
    assert.equal(s.player.facing, facing, 'facing is the way moved');
  }
  const shut = build(room(5, 5), 1, 1, 2);
  shut.hives.push(hive(2, 1, 3), hive(1, 2, 3));
  api.step(shut, { dx: 1, dy: 1 });
  assert.deepEqual([shut.player.x, shut.player.y], [1, 1], 'refused: hives on both support cells');
  assert.equal(shut.player.moveWait, 0, 'a refused move does not start the move timer');
  assert.equal(shut.player.facing, 2, 'a refused move does not turn the player');
  const free = build(room(5, 5), 1, 1, 2);
  api.step(free, { dx: 1, dy: 1 });
  assert.deepEqual([free.player.x, free.player.y], [2, 2], 'control: with no hive the same diagonal step is legal');
});

test('F-1, D-7, PTH-2: a hunter does not step diagonally past a hive; it takes the open orthogonal route', () => {
  need();
  for (const support of [[2, 1], [1, 2]]) {
    const s = build(room(5, 5), 2, 2, 2);
    s.hives.push(hive(support[0], support[1], 3));
    s.hunters.push(hunter(1, 1));
    assert.equal(api.moveHunters(s, 0), 1);
    const open = support[0] === 2 ? [1, 2] : [2, 1];
    assert.deepEqual(cells(s.hunters), [open], 'moves round the hive, not across its corner (hive ' + support + ')');
    api.moveHunters(s, 0);
    assert.deepEqual(cells(s.hunters), [[2, 2]], 'reaches the player in two steps, the corner-respecting shortest');
  }
});

test('F-1, PTH-1: a corner closed by hives is no path: the hunter stays and draws nothing', () => {
  need();
  const s = build(room(5, 5), 2, 2, 2);
  s.hives.push(hive(2, 1, 3), hive(1, 2, 3));
  s.hunters.push(hunter(1, 1));
  const before = s.rng.s;
  assert.equal(api.moveHunters(s, 0), 0);
  assert.deepEqual(cells(s.hunters), [[1, 1]]);
  assert.equal(s.rng.s, before, 'no path draws nothing');
});

test('F-1, S5-M4: a wander step never crosses a hive corner', () => {
  need();
  for (let seed = 1; seed <= 40; seed++) {
    const s = build(room(5, 5), 3, 3, 2);
    s.rng = api.createRng(seed);
    s.hives.push(hive(2, 1, 3));
    s.hunters.push(hunter(1, 1));
    api.moveHunters(s, 100);
    assert.notDeepEqual(cells(s.hunters), [[2, 2]], 'seed ' + seed + ': (1,1) to (2,2) past the hive on (2,1) is closed');
  }
});

test('item 3: direct moveHunters returns zero on an empty list without using the level', () => {
  const s = { hunters: [] };
  assert.equal(api.moveHunters(s, 0), 0);
  assert.deepEqual(s, { hunters: [] });
});

test('item 3: a hunter without a numeric wait acts on its first down beat', () => {
  for (const wait of ['2', true, null, undefined]) {
    const s = build(room(15, 3), 1, 1);
    const actor = { ...hunter(12, 1), wait };
    s.hunters.push(actor);
    s.rng = api.createRng(seedWithFirstRoll(50));
    const before = JSON.stringify(s.hunters);
    for (let t = 1; t < 7; t++) {
      api.step(s, {});
      assert.equal(JSON.stringify(s.hunters), before, 'first beat has not arrived for ' + String(wait));
    }
    api.step(s, {});
    assert.deepEqual(actor, { ...hunter(11, 1), wait: 4 }, 'acts on tick 7 for ' + String(wait));
  }
});

// ---- item 8: a shooter's steps take twice the time of an ordinary hunter's ----

const makeShooter = (actor) => Object.assign(actor, { kind: 'shooter', id: 3, cool: 0 });

test('item 8: a shooter\'s step takes twice an ordinary hunter\'s, in each direction, on each skill and level', () => {
  for (const [skill, level, down] of [[0, 1, 9], [0, 4, 8], [1, 1, 7], [1, 4, 6], [1, 7, 5], [2, 4, 4]]) {
    const across = Math.round((2 * down) / 3);
    for (const [heading, { dx, dy }] of api.DIRS.entries()) {
      const { s, actor } = calmActor(heading, skill, level, down);
      makeShooter(actor);
      const ticks = dy === 0 ? 2 * across : 2 * down;
      api.step(s, {});
      assert.deepEqual([actor.x, actor.y], [60 + dx, 9 + dy], 'first act, heading ' + heading);
      assert.equal(actor.wait, ticks - 1, 'skill ' + skill + ' level ' + level + ' heading ' + heading);
      for (let t = 1; t < ticks; t++) {
        api.step(s, {});
        assert.deepEqual([actor.x, actor.y], [60 + dx, 9 + dy], 'waiting at ' + t);
      }
      api.step(s, {});
      assert.deepEqual([actor.x, actor.y], [60 + 2 * dx, 9 + 2 * dy], 'acts again exactly ' + ticks + ' ticks later');
    }
  }
});

test('item 8: the shooter\'s across time is twice the rounded across time, not the rounded double', () => {
  // D = 7: across 5 gives 10; rounding 2 * 14 / 3 would give 9.
  const { s, actor } = calmActor(2, 1, 1, 7);
  makeShooter(actor);
  api.step(s, {});
  assert.equal(actor.wait, 9);
  const { s: s2, actor: down } = calmActor(4, 1, 1, 7);
  makeShooter(down);
  api.step(s2, {});
  assert.equal(down.wait, 13);
});

test('item 8: a shooter\'s act without a step waits twice the step time down', () => {
  const rows = ['###########', '#.......#.#', '###########'];
  for (const [kind, s, actor] of [
    ['blocked', build(rows, 1, 1), { ...hunter(9, 1), mood: 'calm', dir: 2, scared: 0 }],
    ['no path', build(rows, 1, 1), hunter(9, 1)],
    ['contact', build(rows, 1, 1), hunter(1, 1)],
  ]) {
    makeShooter(actor);
    s.tick = 6;
    s.hunters = [actor];
    api.step(s, {});
    assert.equal(actor.wait, 13, kind);
    for (let elapsed = 1; elapsed < 14; elapsed++) {
      if (kind === 'contact') break;
      const rng = JSON.stringify(s.rng);
      api.step(s, {});
      assert.equal(actor.wait, 13 - elapsed, kind + ' at ' + elapsed);
      assert.equal(JSON.stringify(s.rng), rng, kind + ' draws nothing while it waits');
    }
  }
});

test('item 8: a shooter and an ordinary hunter share the first beat of the old rhythm', () => {
  const s = build(room(3, 24), 1, 1);
  const plain = hunter(1, 18);
  const shoot = makeShooter(hunter(1, 20));
  s.hunters.push(plain, shoot);
  const first = [];
  for (let t = 1; t <= 8; t++) {
    s.rng = api.createRng(seedWithFirstRoll(50));
    api.step(s, {});
    if (shoot.y !== 20 && first.length === 0) first.push(t);
  }
  assert.deepEqual(first, [7], 'a new shooter first acts on the next v0.2.1 beat tick');
  assert.equal(plain.y, 17);
});
