'use strict';

// v0.2.0 (D-9): the skill levels, the hunters' moods (calm, chase, scared, the gloat)
// and the per-tick event list that drives the sounds.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const R = api.RULES;

function room(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  return rows;
}

// A single free row, x 1..n.
const corridor = (n) => room(n + 2, 3);

function build(rows, x, y, skill) {
  const state = api.newGame(1, skill);
  state.level = { number: 1, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: x, y: y } };
  state.player = { x: x, y: y, facing: 2, moveWait: 0 };
  return state;
}

const moody = (x, y, mood, dir, scared) => ({ x: x, y: y, mood: mood, dir: dir === undefined ? 2 : dir, scared: scared === undefined ? 0 : scared });
const hive = (x, y, hp, wait) => ({ x: x, y: y, hp: hp, wait: wait === undefined ? 100000 : wait });
const shot = (x, y, facing) => ({ x: x, y: y, facing: facing });

// First seed whose first n rolls from 0 to 99 are all at least `floor`.
function seedAbove(floor, n) {
  for (let seed = 0; seed < 200000; seed++) {
    const r = api.createRng(seed);
    let ok = true;
    for (let i = 0; i < n && ok; i++) if (api.rngInt(r, 100) < floor) ok = false;
    if (ok) return seed;
  }
  throw new Error('no seed');
}

// ---- skills ----

test('D-9 skills: three frozen skill levels, EASY, NORMAL and HARD, and NORMAL changes nothing', () => {
  assert.deepEqual(api.SKILLS.map((s) => s.name), ['EASY', 'NORMAL', 'HARD']);
  assert.ok(Object.isFrozen(api.SKILLS) && api.SKILLS.every((s) => Object.isFrozen(s)));
  assert.deepEqual(api.skillRules(1), { name: 'NORMAL', lives: R.startLives, hiveHits: R.hiveHits, noticeDist: R.noticeDist, loseDist: R.loseDist, scorePercent: 100, compass: true });
  assert.deepEqual(api.skillRules(), api.skillRules(1), 'NORMAL when no skill is given');
  assert.notEqual(api.skillRules(1), api.skillRules(1), 'a fresh object each call');
});

test('D-9 skills: EASY is easier and HARD is harder in every number, and the score pays for it', () => {
  const [easy, normal, hard] = [0, 1, 2].map((s) => api.skillRules(s));
  assert.deepEqual([easy.lives, normal.lives, hard.lives], [7, 5, 3]);
  assert.deepEqual([easy.hiveHits, normal.hiveHits, hard.hiveHits], [2, 3, 4]);
  assert.deepEqual([easy.noticeDist, normal.noticeDist, hard.noticeDist], [14, 24, 36]);
  assert.deepEqual([easy.loseDist, normal.loseDist, hard.loseDist], [24, 40, 60]);
  assert.deepEqual([easy.scorePercent, normal.scorePercent, hard.scorePercent], [50, 100, 200]);
  assert.deepEqual([easy.compass, normal.compass, hard.compass], [true, true, false], 'HARD has no hive compass');
  for (const s of [easy, normal, hard]) assert.ok(s.loseDist > s.noticeDist, 'a hunter loses the player farther off than it notices it');
  for (const level of [1, 2, 5, 9, 30]) {
    const [e, n, h] = [0, 1, 2].map((s) => api.difficulty(level, s));
    assert.ok(e.hiveCount < n.hiveCount && n.hiveCount < h.hiveCount, 'hives, level ' + level);
    assert.ok(e.spawnEvery > n.spawnEvery && n.spawnEvery > h.spawnEvery, 'spawn interval, level ' + level);
    assert.ok(e.hunterCap < n.hunterCap && n.hunterCap < h.hunterCap, 'hunter cap, level ' + level);
    assert.ok(e.hunterMoveEvery > n.hunterMoveEvery && n.hunterMoveEvery >= h.hunterMoveEvery, 'hunter beat, level ' + level);
    for (const d of [e, n, h]) {
      for (const key of Object.keys(d)) assert.ok(Number.isInteger(d[key]) && d[key] >= 1, key + ' level ' + level);
    }
  }
  assert.deepEqual(api.difficulty(1, 0), { hiveCount: 3, spawnEvery: 180, hunterCap: 12, hunterMoveEvery: 9, shooterPercent: 5 });
  assert.deepEqual(api.difficulty(1, 2), { hiveCount: 5, spawnEvery: 84, hunterCap: 20, hunterMoveEvery: 5, shooterPercent: 20 });
  assert.equal(api.difficulty(50, 2).hunterMoveEvery, 4, 'HARD keeps its four-tick floor');
});

test('D-9 skills: a bad skill throws a RangeError everywhere, before anything is made', () => {
  for (const bad of [-1, 3, 1.5, '1', NaN, null]) {
    assert.throws(() => api.skillRules(bad), RangeError, String(bad));
    assert.throws(() => api.difficulty(1, bad), RangeError, String(bad));
    assert.throws(() => api.newGame(5, bad), RangeError, String(bad));
  }
});

test('D-9 skills: newGame records the skill and starts with its lives; the maze does not depend on the skill', () => {
  const games = [0, 1, 2].map((s) => api.newGame(42, s));
  assert.deepEqual(games.map((g) => g.skill), [0, 1, 2]);
  assert.deepEqual(games.map((g) => g.lives), [7, 5, 3]);
  assert.equal(JSON.stringify(games[0].level), JSON.stringify(games[2].level));
  assert.equal(api.newGame(42).skill, 1);
  games.forEach((g, s) => {
    assert.equal(api.beginLevel(g), api.difficulty(1, s).hiveCount);
    assert.ok(g.hives.every((h) => h.hp === api.skillRules(s).hiveHits));
    const every = api.difficulty(1, s).spawnEvery;
    assert.ok(g.hives.every((h) => h.wait >= every - 1 && h.wait <= every - 1 + R.spawnJitter), 'first spawn waits follow the skill');
  });
});

test('D-9 skills: every score is scaled by the skill and stays a whole number', () => {
  for (const [skill, percent] of [[0, 50], [1, 100], [2, 200]]) {
    const kill = build(corridor(12), 1, 1, skill);
    kill.hunters.push({ x: 4, y: 1 });
    kill.hives.push(hive(11, 1, 9));
    kill.shots.push(shot(3, 1, 2));
    api.step(kill, {});
    assert.equal(kill.score, (R.scoreHunter * percent) / 100, 'hunter, skill ' + skill);

    const down = build(corridor(12), 1, 1, skill);
    down.level.number = 4;
    down.hives.push(hive(4, 1, 1));
    down.shots.push(shot(3, 1, 2));
    api.step(down, {});
    assert.equal(down.status, 'clear');
    assert.equal(down.score, ((R.scoreHive + R.scoreLevel * 4) * percent) / 100, 'hive and level bonus, skill ' + skill);
    assert.ok(Number.isInteger(kill.score) && Number.isInteger(down.score));
  }
});

test('D-9 skills: the hunter beat, the hunter cap and the senses in step come from the skill', () => {
  const beats = [0, 1, 2].map((skill) => {
    const s = build(corridor(40), 1, 1, skill);
    s.rng = api.createRng(seedAbove(R.hunterWanderPercent, 40));
    s.hunters.push({ x: 35, y: 1 });
    const moves = [];
    for (let t = 0; t < 24; t++) {
      const x = s.hunters[0].x;
      api.step(s, {});
      if (s.hunters[0].x !== x) moves.push(t + 1);
    }
    return moves;
  });
  assert.deepEqual(beats, [[9, 15, 21], [7, 12, 17, 22], [5, 8, 11, 14, 17, 20, 23]]);

  const noticed = [0, 1, 2].map((skill) => {
    const s = build(corridor(60), 1, 1, skill);
    s.hunters.push(moody(31, 1, 'calm'));
    for (let t = 0; t < api.difficulty(1, skill).hunterMoveEvery; t++) api.step(s, {});
    return s.hunters[0].mood;
  });
  assert.deepEqual(noticed, ['calm', 'calm', 'chase'], 'at 30 steps only a HARD hunter (36) notices; NORMAL (24) and EASY (14) do not');
});

// ---- moods ----

test('D-9 moods: a calm hunter strolls on its heading and does not come for a player it has not noticed', () => {
  const s = build(corridor(60), 1, 1);
  s.rng = api.createRng(seedAbove(R.calmRestPercent + R.calmTurnPercent, 12));
  s.hunters.push(moody(40, 1, 'calm', 2));
  for (let beat = 1; beat <= 10; beat++) {
    assert.equal(api.moveHunters(s, 0, { notice: 5, lose: 10 }), 1);
    assert.deepEqual(s.hunters[0], moody(40 + beat, 1, 'calm', 2), 'beat ' + beat + ': one step east, away from the player');
  }
});

test('D-9 moods: a calm hunter rests on a low roll, and turns when its heading is blocked', () => {
  const rest = build(corridor(20), 1, 1);
  rest.hunters.push(moody(15, 1, 'calm', 2));
  let seed = 0;
  for (; seed < 5000; seed++) if (api.rngInt(api.createRng(seed), 100) < R.calmRestPercent) break;
  rest.rng = api.createRng(seed);
  assert.equal(api.moveHunters(rest, 0, { notice: 0, lose: 0 }), 0);
  assert.deepEqual(rest.hunters[0], moody(15, 1, 'calm', 2), 'it stands still and keeps its heading');

  const wall = build(corridor(20), 1, 1);
  wall.hunters.push(moody(20, 1, 'calm', 2));
  wall.rng = api.createRng(seedAbove(R.calmRestPercent + R.calmTurnPercent, 1));
  assert.equal(api.moveHunters(wall, 0, { notice: 0, lose: 0 }), 1);
  assert.deepEqual(wall.hunters[0], moody(19, 1, 'calm', 6), 'the only way on is west, and that is its new heading');
});

test('D-9 moods: a calm hunter turns to the chase when its path to the player is noticeDist steps or shorter, with an alert', () => {
  for (const [gap, mood] of [[9, 'calm'], [8, 'chase'], [3, 'chase']]) {
    const s = build(corridor(40), 1, 1);
    s.rng = api.createRng(seedAbove(20, 4));
    s.events = [];
    s.hunters.push(moody(1 + gap, 1, 'calm', 2));
    api.moveHunters(s, 0, { notice: 8, lose: 20 });
    assert.equal(s.hunters[0].mood, mood, 'path of ' + gap + ' steps');
    assert.deepEqual(s.events, mood === 'chase' ? ['alert'] : []);
    if (mood === 'chase') assert.equal(s.hunters[0].x, gap, 'and it steps toward the player on the same beat');
  }
});

test('D-9 moods: the path counts, not the straight line: a hunter behind a wall stays calm', () => {
  // The hunter is two cells below the player, but the way round is long.
  const rows = ['#' .repeat(32), '#' + '.'.repeat(30) + '#', '#' + '#'.repeat(29) + '.#', '#' + '.'.repeat(30) + '#', '#'.repeat(32)];
  const s = build(rows, 2, 1);
  s.rng = api.createRng(seedAbove(20, 4));
  s.events = [];
  s.hunters.push(moody(2, 3, 'calm', 2));
  api.moveHunters(s, 0, { notice: 10, lose: 20 });
  assert.equal(s.hunters[0].mood, 'calm');
  assert.deepEqual(s.events, []);
});

test('D-9 moods: a chasing hunter gives up when the path grows past loseDist, and not before', () => {
  for (const [gap, mood] of [[20, 'chase'], [21, 'calm']]) {
    const s = build(corridor(40), 1, 1);
    s.rng = api.createRng(seedAbove(20, 4));
    s.hunters.push(moody(1 + gap, 1, 'chase', 6));
    api.moveHunters(s, 0, { notice: 8, lose: 20 });
    assert.equal(s.hunters[0].mood, mood, 'path of ' + gap + ' steps');
  }
});

test('D-9 moods: a chasing hunter with a mood walks the same shortest path as a hunter without one', () => {
  const a = build(room(30, 9), 3, 4);
  const b = build(room(30, 9), 3, 4);
  a.hunters.push(moody(25, 2, 'chase', 0), moody(20, 7, 'chase', 0));
  b.hunters.push({ x: 25, y: 2 }, { x: 20, y: 7 });
  for (let beat = 0; beat < 15; beat++) {
    api.moveHunters(a, R.hunterWanderPercent, { notice: 50, lose: 60 });
    api.moveHunters(b, R.hunterWanderPercent);
    assert.deepEqual(a.hunters.map((h) => [h.x, h.y]), b.hunters.map((h) => [h.x, h.y]), 'beat ' + beat);
  }
  assert.equal(a.rng.s, b.rng.s, 'and draws the same rolls');
});

test('D-9 moods: a scared hunter runs from the player for its beats, then hunts again', () => {
  const s = build(corridor(40), 1, 1);
  s.hunters.push(moody(10, 1, 'scared', 6, 3));
  const rng = s.rng.s;
  const seen = [];
  for (let beat = 0; beat < 3; beat++) {
    api.moveHunters(s, 0, { notice: 30, lose: 40 });
    seen.push([s.hunters[0].x, s.hunters[0].mood, s.hunters[0].scared]);
  }
  assert.deepEqual(seen, [[11, 'scared', 2], [12, 'scared', 1], [13, 'chase', 0]]);
  assert.equal(s.rng.s, rng, 'fleeing draws nothing');
  api.moveHunters(s, 0, { notice: 30, lose: 40 });
  assert.equal(s.hunters[0].x, 12, 'the next beat it comes back');
});

test('D-9 moods: a scared hunter with nowhere farther to go stands still', () => {
  const s = build(corridor(10), 1, 1);
  s.hunters.push(moody(10, 1, 'scared', 6, 2));
  assert.equal(api.moveHunters(s, 0, { notice: 30, lose: 40 }), 0);
  assert.equal(s.hunters[0].x, 10);
  assert.equal(s.hunters[0].scared, 1);
});

test('D-9 moods: destroying a hunter scares the hunters within scareRadius of it, and only those with a mood', () => {
  const far = 4 + R.scareRadius + 1;
  const s = build(room(far + 10, 5), 1, 1);
  s.hives.push(hive(far + 7, 3, 9));
  s.hunters.push(moody(4, 1, 'chase'), { ...moody(4 + R.scareRadius, 1, 'chase'), wait: 4 }, moody(far, 1, 'calm'), moody(6, 3, 'calm'), { x: 8, y: 3 });
  s.shots.push(shot(3, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.events, ['kill']);
  assert.equal(s.hunters.length, 4);
  assert.deepEqual(s.hunters[0], { ...moody(4 + R.scareRadius, 1, 'scared', 2, R.scareBeats), wait: 3 }, 'at the radius: scared on the kill tick, with the wait still counting down');
  assert.deepEqual(s.hunters[1], moody(far, 1, 'calm'), 'one cell beyond: untouched');
  assert.deepEqual(s.hunters[2], moody(6, 3, 'scared', 2, R.scareBeats), 'a calm one nearby is scared too');
  assert.deepEqual(s.hunters[3], { x: 8, y: 3 }, 'a hunter without a mood has none to change');
});

test("item 3: a hunter's own mood changes, alerts and RNG draws happen only on its act ticks", () => {
  const s = build(corridor(75), 1, 1);
  const actor = { ...moody(8, 1, 'calm'), wait: 1 };
  s.hunters.push(actor);
  const seed = seedAbove(20, 3);
  s.rng = api.createRng(seed);
  const rng = api.createRng(seed);
  api.step(s, {});
  assert.deepEqual(actor, { ...moody(8, 1, 'calm'), wait: 0 });
  assert.deepEqual(s.events, []);
  assert.deepEqual(s.rng, rng);

  api.step(s, {});
  api.rngInt(rng, 100);
  assert.deepEqual(actor, { ...moody(7, 1, 'chase', 6), wait: 4 });
  assert.deepEqual(s.events, ['alert']);
  assert.deepEqual(s.rng, rng);

  s.player.x = 72;
  for (let wait = 3; wait >= 0; wait--) {
    api.step(s, {});
    assert.deepEqual(actor, { ...moody(7, 1, 'chase', 6), wait });
    assert.deepEqual(s.events, []);
    assert.deepEqual(s.rng, rng);
  }
  api.step(s, {});
  api.rngInt(rng, 100);
  assert.deepEqual(actor, { ...moody(6, 1, 'calm', 6), wait: 4 });
  assert.deepEqual(s.events, []);
  assert.deepEqual(s.rng, rng);
});

function scareTrace(axis, when) {
  const across = axis === 'across';
  const coords = (n) => across ? [n, 1] : [1, n];
  const along = (actor) => across ? actor.x : actor.y;
  const toward = across ? 6 : 0;
  const away = across ? 2 : 4;
  const spacing = across ? 5 : 7;
  const s = build(across ? room(35, 3) : room(3, 35), 1, 1);
  s.rng = api.createRng(seedAbove(20, 3));
  const actor = { ...moody(...coords(14), 'chase', toward), wait: when === 'before' ? 1 : 0 };
  s.hunters.push(actor);
  if (when === 'after') api.step(s, {});

  s.hunters.push(moody(...coords(10), 'calm', away));
  s.shots.push(shot(...coords(9), away));
  api.step(s, {});
  const position = when === 'before' ? 14 : 13;
  const first = when === 'before' ? 1 : (when === 'after' ? spacing - 1 : spacing);
  assert.deepEqual(s.events, ['kill']);
  assert.equal(s.score, R.scoreHunter);
  assert.equal(along(actor), position, 'the kill tick includes any already due chase step');
  assert.equal(actor.mood, 'scared');
  assert.equal(actor.scared, 8);
  assert.equal(actor.wait, first - 1, 'the kill leaves the due tick alone');
  assert.deepEqual(s.hunters, [actor]);
  const rng = JSON.stringify(s.rng);
  const eighth = first + 7 * spacing;
  for (let t = 1; t <= eighth; t++) {
    api.step(s, {});
    const acts = t < first ? 0 : 1 + Math.floor((t - first) / spacing);
    assert.equal(along(actor), position + acts, 'flee cell at tick ' + t);
    assert.equal(actor.scared, 8 - acts, 'remaining acts at tick ' + t);
    assert.equal(actor.mood, t === eighth ? 'chase' : 'scared');
    if (acts > 0) assert.equal(actor.dir, away);
    assert.equal(JSON.stringify(s.rng), rng, 'waiting and fleeing draw nothing');
  }
  for (let t = 1; t < spacing; t++) {
    api.step(s, {});
    assert.equal(along(actor), position + 8);
  }
  api.step(s, {});
  assert.equal(along(actor), position + 7, 'the next act hunts again');
  assert.equal(actor.dir, toward);
}

test("item 3: a kill between a neighbour's acts scares it in that tick and leaves its wait alone", () => {
  scareTrace('across', 'before');
});

test('item 3: the kill-tick act is a chase; eight later acts flee before hunting again', () => {
  for (const axis of ['across', 'down']) scareTrace(axis, 'same');
});

test("item 3: a kill one tick after the neighbour's act gives r = T - 1 before its first flee", () => {
  for (const axis of ['across', 'down']) scareTrace(axis, 'after');
});

test("item 3: a kill one tick before the neighbour's act gives r = 1 before its first flee", () => {
  scareTrace('down', 'before');
});

test('D-9 moods: moveHunters checks its senses and throws a RangeError before anything changes', () => {
  const s = build(corridor(20), 1, 1);
  s.hunters.push(moody(10, 1, 'calm'));
  const before = JSON.stringify(s);
  for (const bad of [null, 5, {}, { notice: 5 }, { notice: -1, lose: 5 }, { notice: 5, lose: 1.5 }, { notice: '5', lose: 9 }]) {
    assert.throws(() => api.moveHunters(s, 0, bad), RangeError, JSON.stringify(bad));
    assert.equal(JSON.stringify(s), before);
  }
});

test('D-9 moods: the hunters gloat for gloatTicks ticks after a hit that leaves lives, and not when the game ends', () => {
  const s = build(room(40, 5), 30, 2);
  s.level.start = { x: 2, y: 2 };
  s.hunters.push({ x: 30, y: 2 });
  api.step(s, {});
  assert.equal(s.lives, R.startLives - 1);
  assert.equal(s.gloat, R.gloatTicks);
  for (let t = 1; t <= R.gloatTicks; t++) {
    api.step(s, {});
    assert.equal(s.gloat, R.gloatTicks - t);
  }
  api.step(s, {});
  assert.equal(s.gloat, 0, 'it stops at 0');

  const last = build(room(40, 5), 30, 2);
  last.lives = 1;
  last.hunters.push({ x: 30, y: 2 });
  api.step(last, {});
  assert.equal(last.status, 'over');
  assert.equal(last.gloat, 0);
});

// ---- events ----

test('D-9 events: each tick lists what happened in it, and a quiet tick lists nothing', () => {
  const quiet = build(room(20, 5), 2, 2);
  quiet.hives.push(hive(15, 2, 3));
  api.step(quiet, { dx: 1 });
  assert.deepEqual(quiet.events, []);

  const fire = build(room(20, 5), 2, 2);
  fire.hives.push(hive(15, 2, 3));
  api.step(fire, { fire: true });
  assert.deepEqual(fire.events, ['fire']);
  api.step(fire, {});
  assert.deepEqual(fire.events, [], 'the list is replaced every tick');

  const hit = build(room(20, 5), 2, 2);
  hit.hives.push(hive(15, 2, 3));
  hit.shots.push(shot(14, 2, 2));
  api.step(hit, {});
  assert.deepEqual(hit.events, ['hiveHit']);

  const down = build(room(20, 5), 2, 2);
  down.hives.push(hive(15, 2, 1), hive(17, 3, 3));
  down.shots.push(shot(14, 2, 2));
  api.step(down, {});
  assert.deepEqual(down.events, ['hiveDown'], 'a destroyed hive is not also a hit');

  const clear = build(room(20, 5), 2, 2);
  clear.hives.push(hive(15, 2, 1));
  clear.shots.push(shot(14, 2, 2));
  api.step(clear, { fire: true });
  assert.deepEqual(clear.events, ['fire', 'hiveDown', 'levelClear']);

  const spawn = build(room(20, 5), 2, 2);
  spawn.hives.push(hive(15, 2, 3, 0));
  api.step(spawn, {});
  assert.deepEqual(spawn.events, ['spawn']);

  const lost = build(room(20, 5), 2, 2);
  lost.hives.push(hive(15, 2, 3));
  lost.hunters.push({ x: 2, y: 2 });
  api.step(lost, {});
  assert.deepEqual(lost.events, ['lifeLost']);

  const alert = build(corridor(30), 1, 1);
  alert.hives.push(hive(30, 1, 3));
  alert.hunters.push(moody(12, 1, 'calm'));
  alert.tick = api.difficulty(1).hunterMoveEvery - 1;
  api.step(alert, {});
  assert.deepEqual(alert.events, ['alert']);
  assert.equal(alert.hunters[0].mood, 'chase');
});

test('D-9 events: every event name is a switchable sound effect', () => {
  const names = ['fire', 'kill', 'hiveHit', 'hiveDown', 'alert', 'lifeLost', 'spawn', 'levelClear', 'shooterFire', 'powerUp'];
  for (const name of names) assert.ok(api.SFX.includes(name), name);
  for (const name of ['powerUpTaken', 'powerUpEnd']) assert.ok(api.SFX.includes(api.SOUNDS[name].group), name);
});

test('D-9, ARC-4: a game with moods stays plain data and replays identically from its seed', () => {
  const run = () => {
    const s = api.newGame(321, 2);
    api.beginLevel(s);
    const pick = api.createRng(9);
    for (let t = 0; t < 1200; t++) {
      api.step(s, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: api.rngInt(pick, 4) === 0 });
      if (s.status === 'clear') api.nextLevel(s);
    }
    return s;
  };
  const a = run();
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
  assert.equal(JSON.stringify(a), JSON.stringify(run()));
  assert.ok(a.hunters.length > 0, 'hives made hunters');
  assert.ok(a.hunters.every((h) => ['calm', 'chase', 'scared'].includes(h.mood)));
});

// ---- item 8: a shooter has the same moods and scares its neighbours when destroyed ----

const shooterOf = (x, y, mood, dir, scared) => ({ ...moody(x, y, mood, dir, scared), kind: 'shooter', id: 11, cool: 0 });

test('item 8: a shooter has the four moods and scares its neighbours when destroyed', () => {
  // calm to chase with the alert event, on its act
  const alert = build(corridor(40), 1, 1);
  alert.hives.push(hive(40, 1, 3));
  alert.hunters.push({ ...shooterOf(12, 1, 'calm'), wait: 0 });
  api.step(alert, {});
  assert.deepEqual(alert.events.filter((e) => e !== 'shooterFire'), ['alert'], 'a shooter that notices the player on a line also fires (item 9)');
  assert.equal(alert.hunters[0].mood, 'chase');
  assert.equal(alert.hunters[0].kind, 'shooter');
  // chase back to calm when the path is longer than the lose distance
  const lose = build(corridor(80), 1, 1);
  lose.hives.push(hive(80, 1, 3));
  lose.hunters.push({ ...shooterOf(60, 1, 'chase'), wait: 0 });
  api.step(lose, {});
  assert.equal(lose.hunters[0].mood, 'calm');
  // a shooter destroyed scares an ordinary hunter and another shooter nearby, on the kill tick
  const s = build(corridor(40), 1, 1);
  s.hives.push(hive(40, 1, 3));
  s.rng = api.createRng(seedAbove(20, 3));
  s.hunters.push(shooterOf(6, 1, 'chase', 6), moody(12, 1, 'calm', 2), { ...shooterOf(14, 1, 'chase', 6), wait: 9 });
  s.shots.push(shot(5, 1, 2));
  api.step(s, {});
  assert.deepEqual(s.events.includes('kill'), true);
  assert.equal(s.hunters.length, 2);
  for (const hu of s.hunters) {
    assert.equal(hu.mood, 'scared');
    assert.equal(hu.scared, R.scareBeats);
  }
  assert.equal(s.hunters[1].wait, 8, 'the scare leaves the wait alone: it only counted down');
  assert.equal(s.score, 25, 'a shooter is worth 25 on NORMAL');
});

test('item 8: a shooter scared one tick after its act, and one tick before its next act, flees across at its own step time and hunts again on the exact tick', () => {
  for (const [label, wait] of [['one tick after its act', 9], ['one tick before its next act', 1]]) {
    const s = build(room(45, 3), 1, 1);
    s.hives.push(hive(40, 1, 3));
    s.rng = api.createRng(seedAbove(20, 3));
    const actor = { ...shooterOf(14, 1, 'chase', 6), wait: wait };
    s.hunters.push(actor, moody(10, 1, 'calm', 6));
    s.shots.push(shot(9, 1, 2));
    api.step(s, {});
    assert.equal(actor.mood, 'scared', label);
    assert.equal(actor.scared, R.scareBeats, label);
    assert.equal(actor.wait, wait - 1, label + ': the kill leaves the due tick alone');
    // the shooter's across time is 10 ticks at step time down 7
    const first = wait;
    let acts = 0;
    for (let t = 1; t <= first + 7 * 10; t++) {
      const x = actor.x;
      api.step(s, {});
      if (actor.x !== x) {
        acts++;
        assert.equal(actor.x, x + 1, label + ': it flees east, away from the player');
        assert.equal(actor.wait, 9, label + ': a step across waits twice the across time');
      }
      assert.equal(actor.mood, t === first + 70 ? 'chase' : 'scared', label + ' tick ' + t);
    }
    assert.equal(acts, 8, label + ': eight fleeing acts');
  }
});
