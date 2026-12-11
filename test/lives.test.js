'use strict';

// S6 lives: LIV-1..LIV-5, COL-3 (S6-LF1..LF12). One hunter contact costs one life; the
// player respawns at the level start with nearby hunters removed; at zero lives the game is over.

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

// A hand-built level whose start cell is (sx, sy) and whose player stands on (x, y).
function build(rows, x, y, sx, sy) {
  const state = api.newGame(1);
  state.level = { number: 1, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: sx === undefined ? x : sx, y: sy === undefined ? y : sy } };
  state.player.x = x;
  state.player.y = y;
  state.player.facing = 2;
  state.player.moveWait = 0;
  return state;
}

const hunter = (x, y) => ({ x: x, y: y });
const shot = (x, y, facing) => ({ x: x, y: y, facing: facing });

function quietSeed(n) {
  for (let seed = 0; seed < 100000; seed++) {
    const r = api.createRng(seed);
    let ok = true;
    for (let i = 0; i < n; i++) if (api.rngInt(r, 100) < 10) ok = false;
    if (ok) return seed;
  }
  throw new Error('no quiet seed');
}

// The state without its tick and its per-tick event list.
function withoutTick(state) {
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.tick;
  delete copy.events;
  return JSON.stringify(copy);
}

test('S6-LF1, LIV-1: a new game starts with startLives whole lives', () => {
  assert.equal(R.startLives, 5);
  for (const seed of [0, 7, 4294967295]) {
    const s = api.newGame(seed);
    assert.equal(s.lives, R.startLives);
    assert.ok(Number.isInteger(s.lives));
  }
});

test('S6-LF2, COL-3, LIV-2: a hunter that steps onto the player costs one life once and the player respawns', () => {
  const s = build(room(9, 3), 5, 1, 1, 1);
  s.rng = api.createRng(quietSeed(1));
  s.tick = 6;
  s.player.facing = 6;
  s.player.moveWait = 2;
  s.hunters.push(hunter(6, 1));
  api.step(s, {});
  assert.equal(s.lives, 4);
  assert.equal(s.contacts, 1);
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.player, { x: 1, y: 1, facing: 2, moveWait: 0 });
  assert.equal(s.status, 'play');
  for (let t = 0; t < 30; t++) api.step(s, {});
  assert.equal(s.lives, 4, 'no further loss');
  assert.equal(s.contacts, 1);
});

test('S6-LF2: a player that walks onto a hunter, and a contact on tick 0, each cost one life', () => {
  const s = build(room(9, 3), 4, 1, 1, 1);
  s.hunters.push(hunter(5, 1));
  api.step(s, { dx: 1, dy: 0 });
  assert.equal(s.tick, 1);
  assert.equal(s.lives, 4);
  assert.deepEqual([s.player.x, s.player.y], [1, 1]);
  const t0 = build(room(9, 3), 5, 1, 1, 1);
  t0.hunters.push(hunter(5, 1));
  api.step(t0, {});
  assert.equal(t0.lives, 4);
  assert.deepEqual([t0.player.x, t0.player.y], [1, 1]);
});

test('S6-LF3, LIV-2, LIV-5: lives equal startLives minus contacts, never negative and never rising, over seeded games', () => {
  let contacts = 0;
  let overs = 0;
  for (let seed = 1; seed <= 12; seed++) {
    // A small arena, so the random walk meets the hunters its three hives make.
    const s = build(room(40, 12), 5, 5);
    s.rng = api.createRng(seed);
    s.hives.push({ x: 30, y: 3, hp: 3, wait: 10 }, { x: 30, y: 8, hp: 3, wait: 20 }, { x: 20, y: 10, hp: 3, wait: 30 });
    const pick = api.createRng(seed + 50);
    let last = s.lives;
    for (let t = 0; t < 2500; t++) {
      api.step(s, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: api.rngInt(pick, 3) === 0 });
      assert.equal(s.lives, Math.max(0, R.startLives - s.contacts), 'seed ' + seed + ' tick ' + t);
      assert.ok(s.lives <= last, 'lives never rise');
      assert.equal(s.status === 'over', s.lives === 0, 'over exactly at zero lives');
      last = s.lives;
    }
    contacts += s.contacts;
    if (s.status === 'over') overs++;
  }
  assert.ok(contacts >= 12, 'the runs do meet hunters');
  assert.ok(overs >= 1, 'at least one run ends the game');
});

test('S6-LF4, S6-LF5, LIV-3: respawn clears hunters within respawnClearRadius (Chebyshev) of the level start and nothing else', () => {
  const r = R.respawnClearRadius;
  assert.ok(r >= 3, 'the rows of this arena are within the radius');
  const sx = r + 3;
  const px = sx + r + 14;
  const s = build(room(px + 10, 9), px, 4, sx, 4);
  s.hunters.push(hunter(px, 4), hunter(sx + r + 1, 4), hunter(sx + r, 4), hunter(sx, 4), hunter(sx - r - 1, 4), hunter(sx - r, 1),
    hunter(sx + r + 1, 7), hunter(sx + r, 7), hunter(sx + r - 2, 7));
  s.shots.push(shot(px + 5, 5, 6));
  s.hives.push({ x: px + 5, y: 6, hp: 2, wait: 50 });
  s.player.facing = 0;
  s.player.moveWait = 2;
  s.tick = 3;
  const rng = JSON.stringify(s.rng);
  api.step(s, {});
  assert.deepEqual(s.hunters, [hunter(sx + r + 1, 4), hunter(sx - r - 1, 4), hunter(sx + r + 1, 7)], 'the radius goes, one more stays, order kept');
  assert.deepEqual(s.player, { x: sx, y: 4, facing: 2, moveWait: 0 });
  assert.equal(s.lives, 4);
  assert.equal(s.contacts, 1);
  assert.equal(s.score, 0, 'removed hunters are not kills');
  assert.deepEqual(s.shots, [shot(px + 3, 5, 6)], 'shots stay and fly on');
  assert.deepEqual(s.hives, [{ x: px + 5, y: 6, hp: 2, wait: 49 }], 'hives and their timers stay');
  assert.equal(JSON.stringify(s.rng), rng, 'respawn draws nothing');
  assert.equal(s.tick, 4);
});

test('S6-LF6, COL-5, COL-6: a hunter killed by a shot costs no life; a contact in the same tick costs one', () => {
  const s = build(room(9, 3), 2, 1, 1, 1);
  s.hunters.push(hunter(3, 1), hunter(2, 1));
  s.shots.push(shot(2, 1, 2));
  api.step(s, {});
  assert.equal(s.score, 10);
  assert.equal(s.lives, 4);
  assert.equal(s.contacts, 1);
  assert.deepEqual(s.hunters, []);
  const only = build(room(9, 3), 1, 1);
  only.hunters.push(hunter(3, 1));
  only.shots.push(shot(2, 1, 2));
  api.step(only, {});
  assert.equal(only.score, 10);
  assert.equal(only.lives, 5);
  assert.equal(only.contacts, 0);
});

test('S6-LF7, COL-3, LIV-2: several contacts in one tick cost a life each and respawn once', () => {
  const s = build(room(9, 3), 5, 1, 1, 1);
  s.hunters.push(hunter(5, 1), hunter(5, 1));
  api.step(s, {});
  assert.equal(s.lives, 3);
  assert.equal(s.contacts, 2);
  assert.deepEqual([s.player.x, s.player.y], [1, 1]);
  assert.equal(s.status, 'play');
  const low = build(room(9, 3), 5, 1, 1, 1);
  low.lives = 3;
  low.hunters.push(hunter(5, 1), hunter(5, 1));
  api.step(low, {});
  assert.equal(low.lives, 1);
  assert.equal(low.status, 'play');
  const dead = build(room(9, 3), 5, 1, 1, 1);
  dead.lives = 2;
  dead.hunters.push(hunter(5, 1), hunter(5, 1));
  api.step(dead, {});
  assert.equal(dead.lives, 0);
  assert.equal(dead.status, 'over');
  assert.deepEqual([dead.player.x, dead.player.y], [5, 1], 'no respawn at zero lives');
});

test('S6-LF8, LIV-4: the last contact ends the game: no respawn, no spawn that tick, score kept', () => {
  const s = build(room(30, 3), 5, 1, 1, 1);
  s.lives = 1;
  s.score = 40;
  s.player.facing = 6;
  s.player.moveWait = 2;
  s.hunters.push(hunter(5, 1), hunter(3, 1), hunter(25, 1));
  s.hives.push({ x: 20, y: 1, hp: 3, wait: 0 });
  const rng = JSON.stringify(s.rng);
  api.step(s, {});
  assert.equal(s.lives, 0);
  assert.equal(s.status, 'over');
  assert.deepEqual(s.player, { x: 5, y: 1, facing: 6, moveWait: 1 }, 'the player stays where it was');
  assert.deepEqual(s.hunters, [hunter(3, 1), hunter(25, 1)], 'only the touching hunter is gone');
  assert.equal(s.hives[0].wait, 0, 'no spawn attempt on the final tick');
  assert.equal(JSON.stringify(s.rng), rng);
  assert.equal(s.score, 40);
  assert.equal(s.contacts, 1);
  assert.equal(s.tick, 1);
});

test('S6-LF9, LIV-4: stepping a finished game changes only the tick; its input is ignored but still checked', () => {
  const s = build(room(30, 3), 5, 1, 1, 1);
  s.lives = 1;
  s.hunters.push(hunter(5, 1), hunter(9, 1));
  s.hives.push({ x: 20, y: 1, hp: 3, wait: 0 });
  s.shots.push(shot(10, 1, 2));
  s.tick = 5;
  api.step(s, {});
  assert.equal(s.status, 'over');
  assert.deepEqual(s.events, ['lifeLost'], 'the lethal tick names its event');
  const before = withoutTick(s);
  const tick = s.tick;
  for (let t = 1; t <= 100; t++) {
    api.step(s, t % 2 === 0 ? { dx: 1, dy: 0, fire: true } : undefined);
    assert.equal(s.tick, tick + t);
    assert.equal(withoutTick(s), before, 'step ' + t);
    assert.deepEqual(s.events, [], 'a finished game has no events');
  }
  const frozen = JSON.stringify(s);
  for (const bad of [{ dx: 2 }, { fire: 1 }, 5, null]) {
    assert.throws(() => api.step(s, bad), RangeError);
    assert.equal(JSON.stringify(s), frozen, 'a bad input changes nothing');
  }
  const flagged = build(room(9, 3), 1, 1);
  flagged.status = 'over';
  flagged.hunters.push(hunter(2, 1));
  api.step(flagged, { dx: 1, fire: true });
  assert.equal(flagged.tick, 1);
  assert.deepEqual(flagged.hunters, [hunter(2, 1)]);
  assert.deepEqual(flagged.shots, []);
  assert.equal(flagged.player.x, 1);
});

test('S6-LF10, LIV-4: lives never go below zero with more contacts than lives', () => {
  for (const lives of [1, 2]) {
    const s = build(room(9, 3), 5, 1, 1, 1);
    s.lives = lives;
    s.hunters.push(hunter(5, 1), hunter(5, 1), hunter(5, 1));
    api.step(s, {});
    assert.equal(s.lives, 0, 'lives ' + lives);
    assert.equal(s.contacts, 3);
    assert.equal(s.status, 'over');
  }
});

test('S6-LF11, LIV-5: a large score gives no extra life', () => {
  for (const score of [999990, 4294967296]) {
    const s = build(room(9, 3), 1, 1);
    s.score = score;
    s.hunters.push(hunter(3, 1));
    s.shots.push(shot(2, 1, 2));
    api.step(s, {});
    assert.equal(s.score, score + 10);
    assert.equal(s.lives, R.startLives);
  }
});

test('S6-LF12: a contact in a cleared world still costs a life and keeps clear; the last life makes it over', () => {
  const a = build(room(9, 3), 5, 1, 1, 1);
  a.status = 'clear';
  a.hunters.push(hunter(5, 1));
  api.step(a, {});
  assert.equal(a.lives, 4);
  assert.equal(a.status, 'clear');
  const b = build(room(9, 3), 5, 1, 1, 1);
  b.status = 'clear';
  b.lives = 1;
  b.hunters.push(hunter(5, 1));
  api.step(b, {});
  assert.equal(b.status, 'over');
});

// ---- item 10: a projectile hit is a contact ----

test('item 10: the life budget, the contact count, the zero floor and the respawn cell are as for a hunter contact', () => {
  const hit = (lives, bolts) => {
    const s = build(room(41, 5), 20, 2, 3, 2);
    s.lives = lives;
    bolts.forEach((b, i) => s.bolts.push({ x: b[0], y: b[1], facing: b[2], acc: 6, by: 90 + i }));
    api.step(s, {});
    return s;
  };
  const one = hit(5, [[19, 2, 2]]);
  assert.deepEqual([one.lives, one.contacts, one.status, one.player.x, one.player.y, one.gloat], [4, 1, 'play', 3, 2, R.gloatTicks]);
  assert.ok(one.events.includes('lifeLost'));
  const floor = hit(1, [[19, 2, 2], [21, 2, 6]]);
  assert.deepEqual([floor.lives, floor.contacts, floor.status], [0, 2, 'over']);
  assert.deepEqual([floor.player.x, floor.player.y], [20, 2], 'no respawn at zero');
  const ref = build(room(41, 5), 20, 2, 3, 2);
  ref.lives = 5;
  ref.hunters.push(hunter(20, 2));
  api.step(ref, {});
  assert.deepEqual([ref.lives, ref.contacts, ref.status, ref.player.x, ref.player.y, ref.gloat], [4, 1, 'play', 3, 2, R.gloatTicks], 'the same as a hunter contact');
});

test('item 10: after every tick lives equal max(0, start lives minus contacts), with hunter contacts and projectile hits mixed', () => {
  let hits = 0;
  for (const skill of [0, 1, 2]) {
    for (let seed = 1; seed <= 3; seed++) {
      const s = api.newGame(seed, skill);
      api.placeHives(s, 3);
      s.tuning = { shooterPercent: 100 };
      const start = s.lives;
      const pick = api.createRng(seed * 31 + skill);
      for (let t = 0; t < 1800 && s.status !== 'over'; t++) {
        const before = s.contacts;
        // a hunter more than three cells away cannot touch the player in one tick
        const near = s.hunters.some((h) => Math.max(Math.abs(h.x - s.player.x), Math.abs(h.y - s.player.y)) <= 3);
        api.step(s, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: api.rngInt(pick, 3) === 0 });
        assert.equal(s.lives, Math.max(0, start - s.contacts), 'skill ' + skill + ' seed ' + seed + ' tick ' + t);
        assert.ok(s.lives >= 0);
        if (s.contacts > before) {
          assert.ok(s.events.includes('lifeLost'));
          if (!near) hits++;
        }
        if (s.status === 'clear') api.nextLevel(s);
      }
    }
  }
  // a scripted scene: a shooter in a corridor with the player in its line, whose respawn cell is in the line too
  for (const skill of [0, 1, 2]) {
    const s = build(room(41, 3), 5, 1, 5, 1);
    s.skill = skill;
    s.lives = R.startLives;
    s.hunters.push({ x: 20, y: 1, mood: 'chase', dir: 6, scared: 0, kind: 'shooter', id: 3, cool: 0, wait: 1000000 });
    const start = s.lives;
    for (let t = 0; t < 600 && s.status !== 'over'; t++) {
      const before = s.contacts;
      api.step(s, {});
      assert.equal(s.lives, Math.max(0, start - s.contacts), 'scene, skill ' + skill + ' tick ' + t);
      if (s.contacts > before) {
        assert.ok(s.events.includes('lifeLost'));
        hits++;
      }
    }
    assert.ok(s.contacts >= 2, 'the shooter hit the player more than once, skill ' + skill);
  }
  assert.ok(hits > 0, 'at least one tick cost a life with no hunter near: a projectile hit');
});
