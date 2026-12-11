'use strict';

// v0.3.0 (D-12) stage S2: shooter hunters that fire a projectile (items 9 to 11). Firing is item 9,
// the projectile in flight is item 10, and cancelling against the player's shots is item 11.
// Fixtures are hand-built levels; a shooter is given a huge `wait` wherever it must stand still.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const R = api.RULES;
const STILL = 1000000;

function room(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  return rows;
}

function build(rows, x, y, skill) {
  const state = api.newGame(1, skill);
  state.level = { number: 1, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: x, y: y } };
  state.player.x = x;
  state.player.y = y;
  state.player.facing = 2;
  state.player.moveWait = 0;
  return state;
}

const shooter = (x, y, over) => Object.assign({ x: x, y: y, mood: 'chase', dir: 2, scared: 0, kind: 'shooter', id: 5, cool: 0, wait: STILL }, over || {});
const plain = (x, y) => ({ x: x, y: y, mood: 'calm', dir: 2, scared: 0, wait: STILL });
const hive = (x, y) => ({ x: x, y: y, hp: 3, wait: STILL });
const shot = (x, y, facing) => ({ x: x, y: y, facing: facing });
const bolt = (x, y, facing, by) => ({ x: x, y: y, facing: facing, acc: 0, by: by === undefined ? 5 : by });
const facingOf = (dx, dy) => api.DIRS.findIndex((d) => d.dx === dx && d.dy === dy);

// The tick with the shooter's own cooldown taken off: what the state shows after one step.
function run(s, input) {
  api.step(s, input || {});
  return s;
}

// A player in the middle of an open room and a shooter n cells away in direction (dx, dy) from the player.
function line(dx, dy, n, over) {
  const s = build(room(81, 61), 40, 30);
  const hu = shooter(40 + dx * n, 30 + dy * n, over);
  s.hunters.push(hu);
  return { s, hu };
}

// ---- item 9: firing ----

test('item 9: fires when hunting with the player on a clear line: in each of the eight directions the projectile list is exactly one entry on the adjacent cell on the line, with acc 0 and the shooter\'s id; shots untouched', () => {
  for (const [i, { dx, dy }] of api.DIRS.entries()) {
    const { s, hu } = line(dx, dy, 7);
    run(s);
    const toward = facingOf(-dx, -dy);
    assert.deepEqual(s.bolts, [bolt(hu.x - dx, hu.y - dy, toward, 5)], 'direction ' + i);
    assert.deepEqual(s.shots, [], 'the player\'s shots are untouched, direction ' + i);
    assert.ok(s.events.includes('shooterFire'), 'direction ' + i);
    assert.equal(hu.cool, R.shooterCooldown - 1, 'the cooldown is set and the firing tick counts');
    assert.equal(s.contacts, 0);
  }
});

test('item 9: a fire changes only the cooldown, the projectile list, the wait countdown and the events', () => {
  const { s, hu } = line(1, 0, 6);
  const before = JSON.parse(JSON.stringify(s));
  run(s);
  const after = JSON.parse(JSON.stringify(s));
  delete before.tick;
  delete after.tick;
  delete before.events;
  delete after.events;
  assert.deepEqual(after.hunters[0], Object.assign({}, before.hunters[0], { cool: R.shooterCooldown - 1, wait: STILL - 1 }));
  assert.deepEqual(after.bolts, [bolt(hu.x - 1, hu.y, facingOf(-1, 0), 5)]);
  assert.deepEqual(after.rng, before.rng, 'no draw');
  assert.equal(JSON.stringify(after.shots), JSON.stringify(before.shots));
});

test('item 9: not while calm, not while scared, not without a mood', () => {
  for (const mood of ['calm', 'scared', undefined]) {
    const { s } = line(1, 0, 6, { mood: mood });
    if (mood === undefined) delete s.hunters[0].mood;
    run(s);
    assert.deepEqual(s.bolts, [], String(mood));
    assert.ok(!s.events.includes('shooterFire'), String(mood));
  }
});

test('item 9: not while the hunters gloat', () => {
  const s = line(1, 0, 6).s;
  s.gloat = 3;
  run(s);
  run(s);
  assert.equal(s.gloat, 1);
  assert.deepEqual(s.bolts, [], 'two ticks into a gloat of three');
  assert.ok(!s.events.includes('shooterFire'));
  run(s);
  assert.equal(s.gloat, 0);
  assert.equal(s.bolts.length, 1, 'fires in the tick the gloat reaches 0');
});

test('item 9: not at 21 cells, yes at 20 and at 2', () => {
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [-1, -1]]) {
    for (const [n, fires] of [[21, false], [20, true], [19, true], [2, true]]) {
      const { s } = line(dx, dy, n);
      run(s);
      assert.equal(s.bolts.length, fires ? 1 : 0, 'direction ' + dx + ',' + dy + ' at ' + n);
    }
  }
  assert.equal(R.shooterRange, 20);
});

test('item 9: not off the eight lines', () => {
  for (const [ox, oy] of [[3, 1], [5, 2], [1, 4], [7, 3], [-6, 5], [10, -9]]) {
    const s = build(room(81, 61), 40, 30);
    s.hunters.push(shooter(40 + ox, 30 + oy));
    run(s);
    assert.deepEqual(s.bolts, [], 'offset ' + ox + ',' + oy);
  }
});

test('item 9: not through a wall, and not through a hive', () => {
  for (const [dx, dy] of api.DIRS.map((d) => [d.dx, d.dy])) {
    const wall = line(dx, dy, 8).s;
    const rows = wall.level.rows.slice();
    const wx = 40 + dx * 4;
    const wy = 30 + dy * 4;
    rows[wy] = rows[wy].slice(0, wx) + '#' + rows[wy].slice(wx + 1);
    wall.level = Object.assign({}, wall.level, { rows: rows });
    run(wall);
    assert.deepEqual(wall.bolts, [], 'a wall on the line, direction ' + dx + ',' + dy);
    const solid = line(dx, dy, 8).s;
    solid.hives.push(hive(40 + dx * 4, 30 + dy * 4));
    run(solid);
    assert.deepEqual(solid.bolts, [], 'a hive on the line, direction ' + dx + ',' + dy);
  }
});

test('item 9: a diagonal line past a wall corner or a hive corner is not clear', () => {
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    for (const [sx, sy] of [[dx, 0], [0, dy]]) {
      const x = 40 + dx * 4;
      const y = 30 + dy * 4;
      // the support cell next to the cell at distance 4 along the line
      const supX = sx !== 0 ? x - dx : x;
      const supY = sy !== 0 ? y - dy : y;
      const wall = line(dx, dy, 8).s;
      const rows = wall.level.rows.slice();
      rows[supY] = rows[supY].slice(0, supX) + '#' + rows[supY].slice(supX + 1);
      wall.level = Object.assign({}, wall.level, { rows: rows });
      run(wall);
      assert.deepEqual(wall.bolts, [], 'wall corner ' + [dx, dy, sx, sy]);
      const solid = line(dx, dy, 8).s;
      solid.hives.push(hive(supX, supY));
      run(solid);
      assert.deepEqual(solid.bolts, [], 'hive corner ' + [dx, dy, sx, sy]);
      const free = line(dx, dy, 8).s;
      run(free);
      assert.equal(free.bolts.length, 1, 'the same line with nothing in the way');
    }
  }
});

test('item 9: not while its projectile is in flight, and another shooter\'s projectile does not stop it', () => {
  const own = line(1, 0, 8).s;
  own.bolts.push(bolt(10, 10, 2, 5));
  run(own);
  assert.equal(own.bolts.length, 1, 'its own projectile is still out there');
  assert.ok(!own.events.includes('shooterFire'));
  const other = line(1, 0, 8).s;
  other.bolts.push(bolt(10, 10, 2, 99));
  run(other);
  assert.equal(other.bolts.length, 2, 'a projectile of another id does not count');
  assert.deepEqual(other.bolts[1], bolt(47, 30, facingOf(-1, 0), 5));
});

test('item 9: not 89 ticks after its last shot, and again at 90', () => {
  const { s } = line(1, 0, 15);
  const fired = [];
  for (let t = 0; t < 200; t++) {
    s.bolts = [];
    run(s);
    if (s.events.includes('shooterFire')) fired.push(t);
  }
  assert.deepEqual(fired, [0, 90, 180]);
  assert.equal(R.shooterCooldown, 90);
});

test('item 9: a shooter next to a hunter destroyed this tick is scared and does not fire in that tick', () => {
  for (const kill of [true, false]) {
    const s = build(room(61, 5), 30, 2);
    s.hunters.push(plain(33, 2), shooter(38, 2));
    if (kill) s.shots.push(shot(31, 2, 2));
    run(s);
    if (kill) {
      assert.ok(s.events.includes('kill'));
      assert.equal(s.hunters[0].mood, 'scared');
      assert.deepEqual(s.bolts, []);
      assert.ok(!s.events.includes('shooterFire'));
    } else {
      assert.equal(s.bolts.length, 1, 'the same set-up without the kill fires');
    }
  }
});

test('item 9: a shooter that starts hunting at its act may fire in that tick', () => {
  const s = build(room(61, 3), 30, 1);
  s.rng = api.createRng(seedAbove(10, 3));
  s.hunters.push(shooter(42, 1, { mood: 'calm', wait: 0 }));
  run(s);
  assert.deepEqual(s.events.filter((e) => e !== 'fire'), ['alert', 'shooterFire']);
  assert.equal(s.hunters[0].mood, 'chase');
  assert.equal(s.bolts.length, 1);
  assert.equal(s.bolts[0].by, 5);
});

test('item 9: firing draws nothing from the RNG', () => {
  const { s } = line(0, 1, 9);
  const rng = JSON.stringify(s.rng);
  run(s);
  assert.equal(s.bolts.length, 1);
  assert.equal(JSON.stringify(s.rng), rng);
});

test('item 9: a shooter with no id or a cooldown that is not 0 never fires; the cooldown counts down only on shooters', () => {
  const noId = line(1, 0, 6).s;
  delete noId.hunters[0].id;
  run(noId);
  assert.deepEqual(noId.bolts, []);
  const cooling = line(1, 0, 6, { cool: 3 }).s;
  run(cooling);
  assert.equal(cooling.hunters[0].cool, 2);
  assert.deepEqual(cooling.bolts, []);
  const ordinary = build(room(61, 5), 30, 2);
  ordinary.hunters.push(plain(37, 2), shooter(40, 2, { cool: 0 }));
  run(ordinary);
  assert.deepEqual(Object.keys(ordinary.hunters[0]).sort(), ['dir', 'mood', 'scared', 'wait', 'x', 'y'], 'an ordinary hunter gains no field');
});

test('item 9: a new game has an empty projectile list, and a hand-built state without one is given one only by a fire', () => {
  assert.deepEqual(api.newGame(1).bolts, []);
  const bare = build(room(61, 5), 30, 2);
  delete bare.bolts;
  bare.hunters.push(plain(37, 2));
  run(bare);
  assert.equal(Object.hasOwn(bare, 'bolts'), false, 'nothing to put in it: no key');
  bare.hunters.push(shooter(40, 2));
  run(bare);
  assert.equal(bare.bolts.length, 1);
});

test('items 9 and 16: through the flow, a hunter that notices and fires in one tick is heard firing, and a kill outranks a shooter\'s fire', () => {
  const alert = build(room(61, 3), 30, 1);
  alert.rng = api.createRng(seedAbove(10, 3));
  alert.hunters.push(shooter(42, 1, { mood: 'calm', wait: 0 }));
  const f = api.createFlow(1);
  f.mode = 'playing';
  f.game = alert;
  api.flowStep(f, {});
  assert.deepEqual(f.events.filter((e) => e !== 'fire'), ['alert', 'shooterFire']);
  assert.equal(api.soundFor(f.events, f.settings), 'shooterFire');
  f.settings.sfx.shooterFire = false;
  assert.equal(api.soundFor(f.events, f.settings), 'alert');
  const kill = build(room(61, 5), 30, 2);
  kill.hunters.push(plain(33, 2), shooter(48, 2, { id: 6 }));
  kill.shots.push(shot(31, 2, 2));
  const g = api.createFlow(1);
  g.mode = 'playing';
  g.game = kill;
  api.flowStep(g, {});
  assert.deepEqual(g.events, ['kill', 'shooterFire']);
  assert.equal(api.soundFor(g.events, g.settings), 'kill');
  g.settings.sfx.kill = false;
  assert.equal(api.soundFor(g.events, g.settings), 'shooterFire');
  const quiet = build(room(61, 5), 30, 2);
  quiet.hunters.push(plain(33, 2), shooter(48, 2, { id: 6 }));
  quiet.shots.push(shot(31, 2, 2));
  const h = api.createFlow(1);
  h.mode = 'playing';
  h.game = quiet;
  h.settings.sfx.shooterFire = false;
  api.flowStep(h, {});
  assert.equal(api.soundFor(h.events, h.settings), 'kill');
});

// A seed whose first n rolls from 0 to 99 are all at least `floor`.
function seedAbove(floor, n) {
  for (let seed = 0; seed < 200000; seed++) {
    const r = api.createRng(seed);
    let ok = true;
    for (let i = 0; i < n && ok; i++) if (api.rngInt(r, 100) < floor) ok = false;
    if (ok) return seed;
  }
  throw new Error('no seed');
}
