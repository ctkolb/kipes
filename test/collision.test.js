'use strict';

// S4 collision: COL-1, COL-2, COL-4, COL-5, COL-6, SHT-7, SHT-8.
// Shot hits on hunters and hives, same-tick order, simultaneous hits, hive solidity.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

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

function withoutTick(state) {
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.tick;
  return JSON.stringify(copy);
}

const hunter = (x, y) => ({ x: x, y: y });
const hive = (x, y, hp) => ({ x: x, y: y, hp: hp });
const shot = (x, y, facing) => ({ x: x, y: y, facing: facing });

test('S4-H1, COL-1: a shot entering a hunter\'s cell destroys the hunter and is spent', () => {
  const s = build(room(13, 3), 1, 1, 2);
  s.hunters.push(hunter(7, 1));
  api.step(s, { fire: true });
  for (let t = 0; t < 2; t++) {
    api.step(s, {});
    assert.equal(s.hunters.length, 1, 'the hunter lives while the shot is still on its way');
  }
  api.step(s, {});
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.shots, []);
});

test('S4-F5, COL-1: a hunter on the start cell is hit in the firing tick', () => {
  const s = build(room(9, 3), 1, 1, 2);
  s.hunters.push(hunter(2, 1), hunter(6, 1));
  api.step(s, { fire: true });
  assert.deepEqual(s.hunters, [hunter(6, 1)]);
  assert.deepEqual(s.shots, [], 'the shot never exists after the tick');
});

test('S4-H2, S4-F5, COL-2, SHT-8: a shot on a hive costs one hit point and is spent; at zero the hive goes', () => {
  for (const hp of [1, 2, 3]) {
    const s = build(room(9, 3), 1, 1, 2);
    s.hives.push(hive(2, 1, hp));
    api.step(s, { fire: true });
    assert.deepEqual(s.shots, [], 'hp ' + hp + ': shot spent');
    if (hp === 1) assert.deepEqual(s.hives, [], 'hp 1: removed');
    else assert.deepEqual(s.hives, [hive(2, 1, hp - 1)], 'hp ' + hp + ': one point lost');
  }
});

test('S4-H2: successive hits wear a hive down and then remove it', () => {
  const s = build(room(13, 3), 1, 1, 2);
  s.hives.push(hive(6, 1, 2));
  api.step(s, { fire: true });
  api.step(s, { fire: true });
  for (let t = 0; t < 12; t++) api.step(s, {});
  assert.deepEqual(s.hives, [], 'two hits removed a hive with two hit points');
  assert.deepEqual(s.shots, []);
});

test('S4-H2, COL-2: a hive at hp 2 survives one hit and keeps its position', () => {
  const s = build(room(13, 3), 1, 1, 2);
  s.hives.push(hive(5, 1, 2));
  s.shots.push(shot(4, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hives, [hive(5, 1, 1)]);
  assert.deepEqual(s.shots, []);
});

test('S4-H1: a hunter in front of a hive shields it; the shot is spent on the hunter', () => {
  const s = build(room(13, 3), 1, 1, 2);
  s.hunters.push(hunter(4, 1));
  s.hives.push(hive(7, 1, 2));
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.shots, []);
  assert.deepEqual(s.hives, [hive(7, 1, 2)]);
});

test('S4-H3, COL-5: two shots hit two different hunters in one tick', () => {
  const s = build(room(9, 5), 1, 1, 2);
  s.hunters.push(hunter(4, 1), hunter(4, 3), hunter(6, 2));
  s.shots.push(shot(3, 1, 2), shot(3, 3, 2));
  api.step(s, {});
  assert.deepEqual(s.hunters, [hunter(6, 2)]);
  assert.deepEqual(s.shots, []);
});

test('S4-H3, Q-4: two shots entering one hunter cell together are both spent and the hunter dies once', () => {
  for (const order of [0, 1]) {
    const s = build(room(9, 9), 1, 1, 2);
    s.hunters.push(hunter(4, 4), hunter(6, 6));
    const a = shot(3, 4, 2);
    const b = shot(4, 3, 4);
    if (order === 0) s.shots.push(a, b);
    else s.shots.push(b, a);
    api.step(s, {});
    assert.deepEqual(s.hunters, [hunter(6, 6)], 'array order ' + order);
    assert.deepEqual(s.shots, [], 'array order ' + order + ': both shots spent');
  }
});

test('S4-H3, Q-4: each simultaneous shot costs a hive one hit point, whatever the array order', () => {
  for (const order of [0, 1]) {
    for (const hp of [2, 3]) {
      const s = build(room(9, 9), 1, 1, 2);
      s.hives.push(hive(4, 4, hp));
      const a = shot(3, 4, 2);
      const b = shot(4, 3, 4);
      if (order === 0) s.shots.push(a, b);
      else s.shots.push(b, a);
      api.step(s, {});
      assert.deepEqual(s.shots, [], 'hp ' + hp + ' order ' + order + ': both spent');
      if (hp === 2) assert.deepEqual(s.hives, [], 'hp 2: removed once');
      else assert.deepEqual(s.hives, [hive(4, 4, 1)], 'hp 3: two points lost');
    }
  }
});

test('S4-C2, COL-6: no tunnelling; each cell of a faster shot is tested', () => {
  assert.equal(typeof api.advanceShots, 'function');
  assert.equal(typeof api.resolveShotHits, 'function');
  const s = build(room(13, 3), 1, 1, 2);
  s.hunters.push(hunter(4, 1), hunter(7, 1));
  s.shots.push(shot(3, 1, 2));
  api.advanceShots(s, 2);
  assert.deepEqual(s.hunters, [hunter(7, 1)], 'the hunter on the first cell of the path died');
  assert.deepEqual(s.shots, [], 'the shot was spent there');
});

test('S4-C2, COL-6: a hunter that steps onto a shot\'s cell is hit when the resolver runs again', () => {
  const s = build(room(13, 3), 1, 1, 2);
  s.hunters.push(hunter(8, 1));
  s.shots.push(shot(5, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hunters, [hunter(8, 1)]);
  assert.deepEqual(s.shots, [shot(7, 1, 2)]);
  s.hunters[0].x = 7;
  const counts = api.resolveShotHits(s);
  assert.deepEqual(counts, { hunters: 1, hives: 0 });
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.shots, []);
});

test('item 2: a target one cell away and a target two cells away are both hit', () => {
  for (const [dx, facing] of [[1, 2], [-1, 6]]) {
    for (const distance of [1, 2]) {
      const x = 6 + dx * distance;
      const h = build(room(13, 5), 6, 2);
      h.hunters.push(hunter(x, 1));
      h.shots.push(shot(6, 1, facing));
      api.step(h, {});
      assert.deepEqual(h.hunters, [], 'hunter at ' + x);
      assert.deepEqual(h.shots, []);
      assert.equal(h.score, api.RULES.scoreHunter);
      assert.deepEqual(h.events, ['kill']);

      const v = build(room(13, 5), 6, 2);
      v.hives.push(hive(x, 1, 2));
      v.shots.push(shot(6, 1, facing));
      api.step(v, {});
      assert.equal(v.hives[0].hp, 1, 'hive at ' + x);
      assert.deepEqual(v.shots, []);
      assert.equal(v.score, 0);
      assert.deepEqual(v.events, ['hiveHit']);
    }
  }
});

test('item 2: a wall on the first cell stops an across shot before the target on the second cell', () => {
  for (const [dx, facing] of [[1, 2], [-1, 6]]) {
    const rows = ['#########', '#...#...#', '#.......#', '#########'];
    const s = build(rows, 4, 2);
    s.shots.push(shot(4 - dx, 1, facing));
    s.hunters.push(hunter(4 + dx, 1));
    api.step(s, {});
    assert.deepEqual(s.shots, []);
    assert.deepEqual(s.hunters, [hunter(4 + dx, 1)]);
    assert.equal(s.score, 0);
    assert.deepEqual(s.level.rows, rows);
  }
});

test('item 2: a hit in flight and a hit after the hunters act are two phases', () => {
  for (const due of [false, true]) {
    const s = build(room(14, 3), 1, 1);
    s.tick = due ? 6 : 5;
    s.rng = api.createRng(seedWithFirstRoll(50));
    s.hunters.push(hunter(4, 1), hunter(10, 1));
    s.shots.push(shot(3, 1, 2), shot(7, 1, 2));
    api.step(s, {});
    assert.deepEqual(s.hunters, due ? [] : [hunter(10, 1)]);
    assert.deepEqual(s.shots, due ? [] : [shot(9, 1, 2)]);
    assert.equal(s.score, due ? 20 : 10);
    assert.deepEqual(s.events, ['kill']);
    assert.equal(s.contacts, 0);
  }
});

test('item 2: a due hunter on the second across cell is hit before it can step away', () => {
  for (const [dx, facing] of [[1, 2], [-1, 6]]) {
    // The player stands behind the shot, so the hunter's chase step leads off the shot's second cell.
    const s = build(room(15, 3), 7 - 4 * dx, 1);
    s.rng = api.createRng(seedWithFirstRoll(50));
    s.hunters.push({ ...hunter(7 + 2 * dx, 1), wait: 0 });
    s.shots.push(shot(7, 1, facing));
    api.step(s, {});
    assert.deepEqual(s.hunters, [], 'the hunter two cells ahead is destroyed, facing ' + facing);
    assert.deepEqual(s.shots, [], 'the shot is spent');
    assert.equal(s.score, api.RULES.scoreHunter);
    assert.deepEqual(s.events, ['kill']);
  }
});

test('S4-A3: the resolver reports how many hunters and hives it destroyed', () => {
  const s = build(room(13, 5), 1, 1, 2);
  s.hunters.push(hunter(4, 1), hunter(9, 3));
  s.hives.push(hive(4, 2, 1), hive(4, 3, 2));
  s.shots.push(shot(4, 1, 2), shot(4, 2, 2), shot(4, 3, 2), shot(6, 1, 2));
  const counts = api.resolveShotHits(s);
  assert.deepEqual(counts, { hunters: 1, hives: 1 });
  assert.deepEqual(s.hunters, [hunter(9, 3)]);
  assert.deepEqual(s.hives, [hive(4, 3, 1)]);
  assert.deepEqual(s.shots, [shot(6, 1, 2)], 'a shot with no target stays');
  assert.deepEqual(api.resolveShotHits(s), { hunters: 0, hives: 0 });
});

test('S4-H4, SHT-7: shots pass through the player\'s cell and do not hurt or move the player', () => {
  const s = build(room(13, 3), 5, 1, 2);
  s.shots.push(shot(3, 1, 2));
  const player = JSON.stringify(s.player);
  api.step(s, {});
  assert.deepEqual(s.shots, [shot(5, 1, 2)], 'the shot sits on the player\'s cell');
  api.step(s, {});
  assert.deepEqual(s.shots, [shot(7, 1, 2)]);
  assert.equal(JSON.stringify(s.player), player);
});

test('S4-H4: shots pass through each other, meeting or swapping cells', () => {
  const s = build(room(13, 5), 1, 3, 2);
  s.shots.push(shot(4, 1, 2), shot(6, 1, 6), shot(3, 2, 2), shot(4, 2, 6));
  api.step(s, {});
  assert.deepEqual(s.shots, [shot(6, 1, 2), shot(4, 1, 6), shot(5, 2, 2), shot(2, 2, 6)]);
});

// Changed by v0.5.0 item 19 (D-16): a diagonal onto a hive with its sides free now slides sideways, so the refused
// diagonal here has a hive on both sides.
test('S4-C3, COL-4, MOV-2: a hive is solid to the player; a refused step changes nothing but the tick', () => {
  const cases = [[1, 0, [[1, 0]]], [1, 1, [[1, 0], [0, 1]]], [0, 1, [[0, 1]]]];
  for (const [dx, dy, hives] of cases) {
    const s = build(room(9, 9), 3, 3, 6);
    for (const [x, y] of hives) s.hives.push(hive(3 + x, 3 + y, 2));
    const before = withoutTick(s);
    api.step(s, { dx: dx, dy: dy });
    assert.equal(withoutTick(s), before, 'step ' + dx + ',' + dy);
    assert.equal(s.player.moveWait, 0, 'no move timer started');
  }
  const slid = build(room(9, 9), 3, 3, 6);
  slid.hives.push(hive(4, 4, 2));
  api.step(slid, { dx: 1, dy: 1 });
  assert.deepEqual([slid.player.x, slid.player.y], [4, 3], 'never onto the hive');
});

test('S4-C3: a free neighbouring cell still works, and a destroyed hive stops blocking', () => {
  const s = build(room(9, 9), 3, 3, 2);
  s.hives.push(hive(4, 3, 1));
  api.step(s, { dx: 0, dy: 1 });
  assert.deepEqual([s.player.x, s.player.y], [3, 4]);
  const t = build(room(9, 9), 3, 3, 2);
  t.hives.push(hive(4, 3, 1));
  api.step(t, { fire: true });
  assert.deepEqual(t.hives, []);
  api.step(t, { dx: 1, dy: 0 });
  assert.deepEqual([t.player.x, t.player.y], [4, 3]);
});

test('S4-C3: a hive stays solid after a hit that does not destroy it, and a shot can still hit it', () => {
  const s = build(room(9, 9), 3, 3, 2);
  s.hives.push(hive(4, 3, 3));
  api.step(s, { dx: 1, dy: 0, fire: true });
  assert.deepEqual(s.hives, [hive(4, 3, 2)]);
  assert.deepEqual([s.player.x, s.player.y], [3, 3]);
});

test('S4-A2, ARC-4: a game with hunters, hives and shots in flight survives a JSON round trip', () => {
  const s = build(room(13, 5), 1, 1, 2);
  s.hunters.push(hunter(9, 3));
  s.hives.push(hive(11, 1, 2));
  api.step(s, { fire: true });
  api.step(s, {});
  assert.equal(s.shots.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
});

test('S4-H, SHT-6: random play over hand-placed hunters and hives keeps every collision invariant', () => {
  let destroyed = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const s = api.newGame(seed);
    const pick = api.createRng(seed + 500);
    const free = [];
    for (let y = 0; y < s.level.h; y++) {
      for (let x = 0; x < s.level.w; x++) {
        if (api.isFree(s.level, x, y) && (x !== s.player.x || y !== s.player.y)) free.push([x, y]);
      }
    }
    const used = {};
    for (let i = 0; i < 40; i++) {
      const cell = free[api.rngInt(pick, free.length)];
      const key = cell[0] + ',' + cell[1];
      if (used[key]) continue;
      used[key] = true;
      if (i % 4 === 0) s.hives.push(hive(cell[0], cell[1], 1 + (i % 3)));
      else s.hunters.push(hunter(cell[0], cell[1]));
    }
    const start = s.hunters.length + s.hives.length;
    for (let t = 0; t < 400; t++) {
      api.step(s, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: true });
      const targets = s.hunters.concat(s.hives);
      for (const sh of s.shots) {
        for (const o of targets) assert.ok(sh.x !== o.x || sh.y !== o.y, 'no shot rests on a target, seed ' + seed);
      }
      for (const h of s.hives) assert.ok(h.hp >= 1 && h.hp <= 3, 'hive hp stays in range');
      assert.ok(s.shots.length <= api.RULES.shotCap);
      for (const h of s.hives) assert.ok(h.x !== s.player.x || h.y !== s.player.y, 'player never inside a hive');
    }
    destroyed += start - (s.hunters.length + s.hives.length);
  }
  assert.ok(destroyed > 0, 'shots destroyed some targets');
});

test('S4-H3, SHT-8: more simultaneous shots than hit points still remove the hive once and leave no negative hp', () => {
  const s = build(room(9, 9), 1, 1, 2);
  s.hives.push(hive(4, 4, 1), hive(7, 7, 3));
  s.shots.push(shot(3, 4, 2), shot(4, 3, 4));
  api.step(s, {});
  assert.deepEqual(s.hives, [hive(7, 7, 3)], 'the hp 1 hive took two hits and is gone');
  assert.deepEqual(s.shots, []);
  const counts = api.resolveShotHits(s);
  assert.deepEqual(counts, { hunters: 0, hives: 0 });
});

// ---- S5 contact: COL-3, COL-5 (step 6), COL-6, S5-C1..C6 ----

function needContact() {
  assert.equal(typeof api.resolveContact, 'function', 'resolveContact must be exported by src/game.js');
}

function seedWithFirstRoll(roll) {
  for (let seed = 0; seed < 100000; seed++) {
    if (api.rngInt(api.createRng(seed), 100) === roll) return seed;
  }
  throw new Error('no seed gives a first roll of ' + roll);
}

test('S5-C1, S5-C2, COL-3: a hunter that steps onto the player is removed and counted once', () => {
  needContact();
  const s = build(room(4, 3), 1, 1, 2);
  s.hunters.push(hunter(2, 1));
  s.tick = 6;
  const player = JSON.stringify(s.player);
  api.step(s, {});
  assert.deepEqual(s.hunters, []);
  assert.equal(s.contacts, 1);
  assert.equal(JSON.stringify(s.player), player, 'position, facing and move timer are untouched');
  for (let t = 0; t < 14; t++) api.step(s, {});
  assert.equal(s.contacts, 1, 'a contact is counted once');
});

test('S5-C3, COL-3: a player that walks onto a stationary hunter costs the same tick, beat or not', () => {
  needContact();
  const far = 3 + api.RULES.respawnClearRadius;
  const s = build(room(far + 3, 3), 1, 1, 2);
  s.hunters.push(hunter(2, 1), hunter(far, 1));
  api.step(s, { dx: 1, dy: 0 });
  assert.equal(s.tick, 1, 'tick 0 is not a beat tick');
  assert.deepEqual(s.hunters, [hunter(far, 1)], 'a hunter beyond the respawn clear radius stays');
  assert.equal(s.contacts, 1);
  assert.deepEqual([s.player.x, s.player.y], [1, 1], 'the player respawns on the start cell (S6)');
});

test('S5-C2: resolveContact removes the touching hunters, returns how many, and a second call returns 0', () => {
  needContact();
  const s = build(room(9, 3), 3, 1, 2);
  s.hunters.push(hunter(3, 1), hunter(4, 1), hunter(7, 1));
  assert.equal(api.resolveContact(s), 1);
  assert.deepEqual(s.hunters, [hunter(4, 1), hunter(7, 1)], 'the adjacent hunter is not a contact');
  assert.equal(s.contacts, 1);
  assert.equal(api.resolveContact(s), 0);
  assert.equal(s.contacts, 1);
  s.hunters.push(hunter(3, 1), hunter(3, 1));
  assert.equal(api.resolveContact(s), 2, 'every hunter on the player\'s cell is one contact');
  assert.equal(s.contacts, 3);
});

test('S5-C5, SHT-7, COL-4: an adjacent hunter, a hive and a shot beside the player change nothing', () => {
  needContact();
  const s = build(room(9, 5), 4, 2, 2);
  s.hunters.push(hunter(5, 2), hunter(3, 3));
  s.hives.push(hive(4, 1, 2));
  s.shots.push(shot(4, 2, 2), shot(5, 3, 2));
  const before = JSON.stringify(s);
  assert.equal(api.resolveContact(s), 0);
  assert.equal(JSON.stringify(s), before, 'no state changes, RNG and shots included');
});

test('S5-C5: a contact leaves the player, the shots and the RNG alone', () => {
  needContact();
  const s = build(room(9, 3), 3, 1, 4);
  s.player.moveWait = 2;
  s.hunters.push(hunter(3, 1));
  s.shots.push(shot(6, 1, 2));
  const kept = JSON.stringify({ p: s.player, shots: s.shots, rng: s.rng, level: s.level, hives: s.hives, tick: s.tick });
  assert.equal(api.resolveContact(s), 1);
  assert.equal(JSON.stringify({ p: s.player, shots: s.shots, rng: s.rng, level: s.level, hives: s.hives, tick: s.tick }), kept);
});

test('S5-C4, COL-5, COL-6: a hunter killed by a shot in the same tick never makes contact, and the shot is spent', () => {
  needContact();
  const s = build(room(4, 4), 1, 1, 2);
  s.hunters.push(hunter(2, 1));
  s.shots.push(shot(1, 2, 0));
  s.rng = api.createRng(seedWithFirstRoll(50));
  s.tick = 6;
  api.step(s, {});
  assert.deepEqual(s.hunters, [], 'the shot, resting on the player\'s cell, killed the hunter that arrived there');
  assert.deepEqual(s.shots, []);
  assert.equal(s.contacts, 0, 'no contact: the shot resolved first');
});

test('item 8: a shooter\'s contact costs a life like any hunter\'s', () => {
  for (const kind of ['plain', 'shooter']) {
    const s = build(room(9, 3), 1, 1, 2);
    s.hunters.push(kind === 'shooter' ? { x: 1, y: 1, mood: 'chase', dir: 2, scared: 0, kind: 'shooter', id: 3, cool: 0 } : { x: 1, y: 1, mood: 'chase', dir: 2, scared: 0 });
    s.hunters.push({ x: 7, y: 1, mood: 'calm', dir: 2, scared: 0 });
    api.step(s, {});
    assert.equal(s.contacts, 1, kind);
    assert.equal(s.lives, api.RULES.startLives - 1, kind);
    assert.deepEqual(s.events.includes('lifeLost'), true, kind);
    assert.equal(s.gloat, api.RULES.gloatTicks, kind);
    assert.equal(s.score, 0, 'a contact is not a kill');
    assert.equal(s.hunters.length >= 0, true);
  }
});
