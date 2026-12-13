'use strict';

// S6 scoring: SCR-1..SCR-5 (S6-SC1..SC7). Points are awarded only inside step(),
// once for each hunter or hive destroyed by a shot (D-8, D-6), plus the level bonus of D-9.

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

function build(rows, x, y) {
  const state = api.newGame(1);
  state.level = { number: 1, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: x, y: y } };
  state.player.x = x;
  state.player.y = y;
  state.player.facing = 2;
  state.player.moveWait = 0;
  return state;
}

const hunter = (x, y) => ({ x: x, y: y });
const hive = (x, y, hp) => ({ x: x, y: y, hp: hp });
const shot = (x, y, facing) => ({ x: x, y: y, facing: facing });
// A hive out of the way that outlives the test, so the level is not cleared
// and the level bonus (D-9) stays out of the sums.
const spare = (x, y) => ({ x: x, y: y, hp: 99 });

// First seed whose first n wander rolls are all 10 or more, so hunters chase.
function quietSeed(n) {
  for (let seed = 0; seed < 100000; seed++) {
    const r = api.createRng(seed);
    let ok = true;
    for (let i = 0; i < n; i++) if (api.rngInt(r, 100) < 10) ok = false;
    if (ok) return seed;
  }
  throw new Error('no quiet seed');
}

test('S6-SC1, SCR-1, LIV-1: a new game has score 0, startLives lives and status play', () => {
  assert.equal(api.RULES.scoreHunter, 10);
  assert.equal(api.RULES.scoreHive, 100);
  for (const seed of [0, 1, 4294967295]) {
    const s = api.newGame(seed);
    assert.equal(s.score, 0, 'seed ' + seed);
    assert.equal(s.lives, api.RULES.startLives);
    assert.equal(s.status, 'play');
  }
});

test('S6-SC2, SCR-2: a shot that destroys a hunter awards scoreHunter once', () => {
  const s = build(room(9, 3), 1, 1);
  s.hunters.push(hunter(5, 1));
  const seen = [];
  api.step(s, { fire: true });
  seen.push(s.score);
  api.step(s, {});
  seen.push(s.score);
  api.step(s, {});
  seen.push(s.score);
  assert.deepEqual(seen, [0, 0, 10]);
  assert.deepEqual(s.hunters, []);
  assert.equal(s.lives, api.RULES.startLives, 'a shot-killed hunter costs no life');
  assert.equal(s.contacts, 0);
  for (let t = 0; t < 20; t++) api.step(s, {});
  assert.equal(s.score, 10, 'no further award');
});

test('S6-SC2: boundaries: kill on tick 1, kill in the firing tick, hunter beside a wall', () => {
  const a = build(room(9, 3), 1, 1);
  a.hunters.push(hunter(3, 1));
  api.step(a, { fire: true });
  assert.equal(a.score, 0);
  api.step(a, {});
  assert.equal(a.score, 10);
  const b = build(room(9, 3), 1, 1);
  b.hunters.push(hunter(2, 1));
  api.step(b, { fire: true });
  assert.equal(b.score, 10, 'a hunter on the start cell is hit in the firing tick');
  const c = build(room(9, 3), 5, 1);
  c.hunters.push(hunter(7, 1));
  api.step(c, { fire: true });
  api.step(c, {});
  assert.equal(c.score, 10);
});

test('S6-SC2: two shots entering one hunter in the same sub-step award once', () => {
  const s = build(room(9, 3), 1, 1);
  s.hunters.push(hunter(4, 1));
  s.shots.push(shot(3, 1, 2), shot(3, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hunters, []);
  assert.equal(s.score, 10);
});

test('S6-SC3, SCR-3: a hive hit but not destroyed scores nothing; the destroying shot awards scoreHive', () => {
  const s = build(room(9, 3), 1, 1);
  s.hives.push(hive(4, 1, 3), spare(7, 1));
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.equal(s.hives[0].hp, 2);
  assert.equal(s.score, 0);
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.equal(s.hives[0].hp, 1);
  assert.equal(s.score, 0);
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hives, [spare(7, 1)]);
  assert.equal(s.score, 100);
});

test('S6-SC3: several shots on a hive with fewer hit points award once', () => {
  for (const [hp, shots] of [[1, 2], [2, 2], [1, 3]]) {
    const s = build(room(9, 3), 1, 1);
    s.hives.push(hive(4, 1, hp), spare(7, 1));
    for (let i = 0; i < shots; i++) s.shots.push(shot(3, 1, 2));
    api.step(s, {});
    assert.deepEqual(s.hives, [spare(7, 1)], 'hp ' + hp + ' shots ' + shots);
    assert.equal(s.score, 100, 'hp ' + hp + ' shots ' + shots);
  }
});

test('S6-SC4, SCR-4: wall hits, misses, refused fire, moves, spawns and contact award nothing', () => {
  const wall = build(room(9, 3), 1, 1);
  wall.shots.push(shot(7, 1, 2));
  api.step(wall, {});
  assert.deepEqual(wall.shots, []);
  assert.equal(wall.score, 0, 'wall hit');

  const miss = build(room(9, 4), 1, 1);
  miss.hunters.push(hunter(5, 2));
  miss.shots.push(shot(3, 1, 2));
  for (let t = 0; t < 3; t++) api.step(miss, {});
  assert.equal(miss.score, 0, 'miss');

  const capped = build(room(15, 3), 1, 1);
  capped.shots.push(shot(5, 1, 2), shot(6, 1, 2), shot(7, 1, 2));
  api.step(capped, { fire: true });
  assert.equal(capped.shots.length, 3);
  assert.equal(capped.score, 0, 'refused fire');

  const walk = build(room(15, 3), 1, 1);
  for (let t = 0; t < 20; t++) api.step(walk, { dx: 1, dy: 0 });
  assert.equal(walk.score, 0, 'movement');

  const spawn = build(room(9, 3), 1, 1);
  spawn.hives.push({ x: 6, y: 1, hp: 3, wait: 0 });
  api.step(spawn, {});
  assert.equal(spawn.hunters.length, 1);
  assert.equal(spawn.score, 0, 'spawn');

  const touch = build(room(5, 3), 1, 1);
  touch.rng = api.createRng(quietSeed(1));
  touch.hunters.push(hunter(2, 1));
  touch.tick = 6;
  api.step(touch, {});
  assert.equal(touch.contacts, 1);
  assert.equal(touch.score, 0, 'contact');
});

test('S6-SC5, SCR-2, SCR-3: kills add up inside one tick', () => {
  const one = build(room(9, 5), 1, 1);
  one.hunters.push(hunter(4, 1));
  one.hives.push(hive(4, 2, 1), spare(7, 3));
  one.shots.push(shot(3, 1, 2), shot(3, 2, 2));
  api.step(one, {});
  assert.equal(one.score, 110);

  const two = build(room(9, 5), 1, 1);
  two.hives.push(hive(4, 2, 1), hive(4, 3, 1), spare(7, 1));
  two.shots.push(shot(3, 2, 2), shot(3, 3, 2));
  api.step(two, {});
  assert.equal(two.score, 200);

  const three = build(room(9, 5), 1, 1);
  three.hunters.push(hunter(4, 1));
  three.hives.push(hive(4, 2, 1), hive(4, 3, 1), spare(7, 1));
  three.shots.push(shot(3, 1, 2), shot(3, 2, 2), shot(3, 3, 2));
  api.step(three, {});
  assert.equal(three.score, 210);
});

test('SCR-5 (D-9): the shot that clears the level adds scoreLevel times the level number, once', () => {
  assert.equal(api.RULES.scoreLevel, 250);
  for (const number of [1, 2, 7]) {
    const s = build(room(9, 3), 1, 1);
    s.level.number = number;
    s.hives.push(hive(4, 1, 1));
    s.shots.push(shot(3, 1, 2));
    api.step(s, {});
    assert.equal(s.status, 'clear');
    assert.equal(s.score, api.RULES.scoreHive + api.RULES.scoreLevel * number, 'level ' + number);
    assert.ok(s.events.includes('levelClear'));
    for (let t = 0; t < 20; t++) api.step(s, {});
    assert.equal(s.score, api.RULES.scoreHive + api.RULES.scoreLevel * number, 'the bonus is not added again');
  }
});

test('S6-SC5: a kill in each of the two hit resolutions of one tick scores both', () => {
  const s = build(room(12, 3), 1, 1);
  s.rng = api.createRng(quietSeed(1));
  s.tick = 6;
  s.hunters.push(hunter(4, 1), hunter(10, 1));
  s.shots.push(shot(3, 1, 2), shot(7, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hunters, [], 'both hunters are gone');
  assert.equal(s.contacts, 0);
  assert.equal(s.score, 20);
});

test('S6-SC5: a hunter that steps onto a shot on a beat tick scores once', () => {
  const s = build(room(10, 3), 1, 1);
  s.rng = api.createRng(quietSeed(1));
  s.tick = 6;
  s.hunters.push(hunter(8, 1));
  s.shots.push(shot(5, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.hunters, []);
  assert.equal(s.score, 10);
});

test('S6-SC6, SCR-4: resolveShotHits and advanceShots never change the score; advanceShots returns the totals', () => {
  const s = build(room(9, 4), 1, 1);
  s.hunters.push(hunter(4, 1));
  s.hives.push(hive(5, 2, 1));
  s.shots.push(shot(2, 1, 2), shot(4, 2, 2));
  const out = api.advanceShots(s, 2, null);
  assert.deepEqual(out, { hunters: 1, hives: 1 });
  assert.equal(s.score, 0);
  assert.deepEqual(api.advanceShots(s, 0, null), { hunters: 0, hives: 0 });
  s.hunters.push(hunter(6, 1));
  s.shots.push(shot(6, 1, 2));
  assert.deepEqual(api.resolveShotHits(s), { hunters: 1, hives: 0 });
  assert.equal(s.score, 0);
});

test('S6-SC7, SCR-4, item 8: over many seeded games the score is a non-negative multiple of 5 that never falls', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = api.newGame(seed);
    api.placeHives(s, 3);
    const pick = api.createRng(seed + 100);
    let last = 0;
    for (let t = 0; t < 1500; t++) {
      api.step(s, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: api.rngInt(pick, 2) === 0 });
      assert.ok(Number.isInteger(s.score) && s.score >= last && s.score % 5 === 0, 'seed ' + seed + ' tick ' + t);
      last = s.score;
    }
  }
});

// ---- item 8: a shooter scores 25, scaled by the skill and rounded down for each shooter ----

const shooter = (x, y) => ({ x: x, y: y, mood: 'calm', dir: 2, scared: 0, kind: 'shooter', id: 7, cool: 0 });

// Two hunters on separate rows, each with a shot one cell short of it: both are destroyed in the next tick.
function killTick(skill, kinds) {
  const s = build(room(9, 5), 1, 2);
  s.skill = skill;
  const rows = [1, 3];
  kinds.forEach((kind, i) => {
    s.hunters.push(kind === 'shooter' ? shooter(5, rows[i]) : hunter(5, rows[i]));
    s.shots.push(shot(4, rows[i], 2));
  });
  api.step(s, {});
  assert.deepEqual(s.hunters, [], kinds.join(' and ') + ' were both destroyed');
  return s.score;
}

test('item 8: a shooter scores exactly 12 on EASY, 25 on NORMAL, 50 on HARD; an ordinary hunter 5, 10, 20', () => {
  assert.equal(api.RULES.scoreShooter, 25);
  for (const [skill, shooterScore, plain] of [[0, 12, 5], [1, 25, 10], [2, 50, 20]]) {
    const one = build(room(9, 3), 1, 1);
    one.skill = skill;
    one.hunters.push(shooter(5, 1));
    one.shots.push(shot(4, 1, 2));
    api.step(one, {});
    assert.equal(one.score, shooterScore, api.SKILLS[skill].name + ' shooter');
    const two = build(room(9, 3), 1, 1);
    two.skill = skill;
    two.hunters.push(hunter(5, 1));
    two.shots.push(shot(4, 1, 2));
    api.step(two, {});
    assert.equal(two.score, plain, api.SKILLS[skill].name + ' ordinary hunter');
  }
});

test('item 8: two shooters destroyed in one tick on EASY score twice the single award', () => {
  assert.equal(killTick(0, ['shooter', 'shooter']), 24, 'rounded for each shooter, not for the total (25 would be the total rounded)');
  assert.equal(killTick(1, ['shooter', 'shooter']), 50);
  assert.equal(killTick(2, ['shooter', 'shooter']), 100);
});

test('item 8: a shooter and an ordinary hunter in one tick', () => {
  assert.equal(killTick(0, ['shooter', 'hunter']), 12 + 5);
  assert.equal(killTick(1, ['hunter', 'shooter']), 10 + 25);
  assert.equal(killTick(2, ['shooter', 'hunter']), 50 + 20);
});

test('item 8: the score stays a whole number and never falls, with shooters on every skill', () => {
  for (let skill = 0; skill < 3; skill++) {
    for (let seed = 1; seed <= 4; seed++) {
      const s = api.newGame(seed, skill);
      api.placeHives(s, 3);
      s.tuning = { shooterPercent: 100 };
      const pick = api.createRng(seed + 200);
      let last = 0;
      for (let t = 0; t < 900; t++) {
        api.step(s, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: api.rngInt(pick, 2) === 0 });
        assert.ok(Number.isInteger(s.score) && s.score >= last, 'skill ' + skill + ' seed ' + seed + ' tick ' + t);
        last = s.score;
      }
    }
  }
});
