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
  state.lives = R.startLives;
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

// F1 of review r12: the cooldown counts in every mood, so the next shot comes 90 ticks after the last.
test('item 9 (F1): the cooldown counts down while the shooter is scared or calm, and it fires again on tick 90 once hunting', () => {
  for (const between of ['scared', 'calm']) {
    const { s, hu } = line(1, 0, 15);
    run(s);
    assert.equal(hu.cool, R.shooterCooldown - 1, between + ': fired on tick 0');
    // 40 ticks in the other mood; the mood is checked each tick so the loop does exercise it
    Object.assign(hu, { mood: between, scared: between === 'scared' ? 1000 : 0 });
    for (let t = 1; t <= 40; t++) {
      s.bolts = [];
      run(s);
      assert.equal(hu.mood, between, between + ' at tick ' + t);
    }
    assert.equal(hu.cool, R.shooterCooldown - 1 - 40, between + ': the cooldown ran in this mood');
    assert.ok(!s.events.includes('shooterFire'));
    // hunting again from tick 41; the next shot is on tick 90 and not before
    Object.assign(hu, { mood: 'chase', scared: 0 });
    const fired = [];
    for (let t = 41; t <= 95; t++) {
      s.bolts = [];
      run(s);
      if (s.events.includes('shooterFire')) fired.push(t);
    }
    assert.deepEqual(fired, [R.shooterCooldown], between + ': the second shot on tick 90 only');
  }
});

// F2 of review r12: every step of a diagonal line follows the corner rule, the first one off the
// shooter's cell and the last one onto the player's cell as well.
test('item 9 (F2): a wall or a hive beside any one step of a diagonal line, the first and the last included, blocks the shot', () => {
  const length = 6;
  for (const [dx, dy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    for (let step = 0; step < length; step++) {
      // The step runs from the cell (40 + dx * (length - step), 30 + dy * (length - step)) towards the player;
      // step 0 leaves the shooter's cell and step length - 1 enters the player's cell.
      const fromX = 40 + dx * (length - step);
      const fromY = 30 + dy * (length - step);
      const sides = [[fromX - dx, fromY], [fromX, fromY - dy]];
      for (const [cx, cy] of sides) {
        const walled = line(dx, dy, length).s;
        const rows = walled.level.rows.slice();
        rows[cy] = rows[cy].slice(0, cx) + '#' + rows[cy].slice(cx + 1);
        walled.level = Object.assign({}, walled.level, { rows: rows });
        run(walled);
        assert.deepEqual(walled.bolts, [], 'wall at ' + [cx, cy] + ' beside step ' + step + ' of ' + [dx, dy]);
        assert.ok(!walled.events.includes('shooterFire'), 'wall beside step ' + step + ' of ' + [dx, dy]);

        const hived = line(dx, dy, length).s;
        hived.hives.push(hive(cx, cy));
        run(hived);
        assert.deepEqual(hived.bolts, [], 'hive at ' + [cx, cy] + ' beside step ' + step + ' of ' + [dx, dy]);
        assert.ok(!hived.events.includes('shooterFire'), 'hive beside step ' + step + ' of ' + [dx, dy]);
      }
    }
    const open = line(dx, dy, length).s;
    run(open);
    assert.equal(open.bolts.length, 1, 'the same line with nothing beside it fires: ' + [dx, dy]);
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

// ---- item 10: the projectile ----

// A big open room with the player far from the action.
function arena(skill) {
  const s = build(room(81, 61), 3, 3, skill);
  return s;
}

const PER_TICK = [
  // [skill, across?, cells in each of the first six ticks]
  [0, false, [0, 0, 1, 0, 0, 1]], [1, false, [0, 1, 0, 1, 0, 1]], [2, false, [1, 1, 1, 1, 1, 1]],
  [0, true, [0, 1, 0, 1, 0, 1]], [1, true, [0, 1, 1, 1, 0, 1]], [2, true, [1, 2, 1, 2, 1, 2]],
];

test('item 10: cells per 12 ticks, down and across, on each skill; the carry makes the cells of each tick exact', () => {
  assert.equal(R.boltPer, 12);
  assert.deepEqual(api.SKILLS.map((k) => [k.boltDown, k.boltAcross]), [[4, 6], [6, 9], [12, 18]]);
  for (let skill = 0; skill < 3; skill++) {
    for (const [i, d] of api.DIRS.entries()) {
      const s = arena(skill);
      s.bolts.push(bolt(40, 30, i, 9));
      const want = d.dy === 0 ? api.SKILLS[skill].boltAcross : api.SKILLS[skill].boltDown;
      for (let t = 0; t < 12; t++) run(s);
      assert.equal(s.bolts.length, 1, 'skill ' + skill + ' direction ' + i);
      assert.deepEqual([s.bolts[0].x - 40, s.bolts[0].y - 30], [d.dx * want, d.dy * want], 'skill ' + skill + ' direction ' + i + ': ' + want + ' cells in 12 ticks');
      assert.equal(s.bolts[0].acc, 0, 'the carry is back to 0 after 12 ticks');
    }
  }
  for (const [skill, across, cells] of PER_TICK) {
    const s = arena(skill);
    s.bolts.push(bolt(40, 30, across ? 2 : 4, 9));
    const seen = [];
    for (let t = 0; t < 6; t++) {
      const was = across ? s.bolts[0].x : s.bolts[0].y;
      run(s);
      seen.push((across ? s.bolts[0].x : s.bolts[0].y) - was);
    }
    assert.deepEqual(seen, cells, 'skill ' + skill + (across ? ' across' : ' down'));
  }
});

test('item 10: a projectile made this tick does not move in it, and adds its speed from the next tick', () => {
  const { s } = line(1, 0, 9, { id: 8 });
  s.skill = 2;
  run(s);
  assert.deepEqual(s.bolts, [bolt(48, 30, facingOf(-1, 0), 8)], 'made on its cell, acc 0');
  s.hunters[0].cool = 1000;
  run(s);
  assert.deepEqual(s.bolts, [bolt(47, 30, facingOf(-1, 0), 8)].map((b) => Object.assign(b, { acc: 6 })), 'HARD across: 18 makes one cell, carry 6');
});

test('item 10: one cell at a time: a player one cell and two cells ahead is hit, and nothing is skipped', () => {
  for (const ahead of [1, 2]) {
    const s = build(room(41, 5), 12 + ahead, 2, 2);
    s.bolts.push(Object.assign(bolt(12, 2, 2, 9), { acc: 6 }));
    run(s);
    assert.equal(s.lives, R.startLives - 1, 'ahead ' + ahead);
    assert.ok(s.events.includes('lifeLost'));
    assert.deepEqual(s.bolts, [], 'the projectile is spent');
  }
  const s = build(room(61, 5), 50, 2, 2);
  s.level.start = { x: 3, y: 2 };
  s.bolts.push(Object.assign(bolt(48, 2, 2, 9), { acc: 6 }));
  s.hunters.push({ x: 49, y: 2, mood: 'calm', dir: 2, scared: 0, wait: STILL });
  run(s);
  assert.equal(s.lives, R.startLives - 1, 'a hunter in between does not stop it');
  assert.equal(s.hunters.length, 1, 'and is not hurt by it');
});

test('item 10: vanishes at a wall, at a wall corner, at a hive and at a hive corner, and costs nothing', () => {
  const closed = (rows, x, y) => { rows[y] = rows[y].slice(0, x) + '#' + rows[y].slice(x + 1); return rows; };
  const cases = [
    ['wall', (s) => { s.level.rows = closed(s.level.rows.slice(), 22, 5); }, 2, 21, 5],
    ['wall corner', (s) => { s.level.rows = closed(s.level.rows.slice(), 22, 6); }, 1, 21, 6],
    ['hive', (s) => { s.hives.push(hive(22, 5)); }, 2, 21, 5],
    ['hive corner', (s) => { s.hives.push(hive(22, 6)); }, 1, 21, 6],
  ];
  for (const [label, edit, facing, x, y] of cases) {
    const s = build(room(41, 12), 3, 9, 2);
    s.player.x = 3;
    edit(s);
    s.bolts.push(Object.assign(bolt(x, y, facing, 9), { acc: 6 }));
    for (let t = 0; t < 3; t++) run(s);
    assert.deepEqual(s.bolts, [], label);
    assert.equal(s.lives, R.startLives, label + ' costs nothing');
    assert.equal(s.hives.length, label.startsWith('hive') ? 1 : 0);
    if (s.hives.length > 0) assert.equal(s.hives[0].hp, 3, 'a hive is not hurt by a projectile');
  }
  const edge = build(room(41, 12), 3, 9, 2);
  edge.bolts.push(Object.assign(bolt(39, 5, 2, 9), { acc: 6 }));
  run(edge);
  assert.deepEqual(edge.bolts, [], 'the level edge');
});

test('item 10: passes through hunters and flies on', () => {
  const s = build(room(41, 5), 3, 1, 2);
  s.hunters.push({ x: 12, y: 2, mood: 'calm', dir: 2, scared: 0, wait: STILL });
  s.bolts.push(Object.assign(bolt(11, 2, 2, 9), { acc: 6 }));
  run(s);
  assert.deepEqual(s.hunters.length, 1);
  assert.equal(s.hunters[0].mood, 'calm');
  assert.equal(s.bolts.length, 1);
  assert.deepEqual([s.bolts[0].x, s.bolts[0].y], [13, 2], 'it went over the hunter on 12 and on');
  assert.equal(s.score, 0);
});

test('item 10: costs one life, respawn and gloat as a contact does; game over at zero; every projectile goes with the respawn', () => {
  const s = build(room(41, 5), 20, 2, 2);
  s.player.x = 20;
  s.level.start = { x: 3, y: 2 };
  s.bolts.push(Object.assign(bolt(19, 2, 2, 9), { acc: 6 }), bolt(30, 1, 2, 9));
  s.hunters.push({ x: 35, y: 2, mood: 'calm', dir: 2, scared: 0, wait: STILL });
  run(s);
  assert.equal(s.lives, R.startLives - 1);
  assert.equal(s.contacts, 1);
  assert.ok(s.events.includes('lifeLost'));
  assert.deepEqual([s.player.x, s.player.y], [3, 2], 'back on the start cell');
  assert.equal(s.gloat, R.gloatTicks);
  assert.deepEqual(s.bolts, [], 'every projectile in flight is removed');
  assert.equal(s.status, 'play');
  const last = build(room(41, 5), 20, 2, 2);
  last.lives = 1;
  last.bolts.push(Object.assign(bolt(19, 2, 2, 9), { acc: 6 }), bolt(30, 1, 2, 9));
  run(last);
  assert.equal(last.lives, 0);
  assert.equal(last.status, 'over');
  assert.deepEqual([last.player.x, last.player.y], [20, 2], 'no respawn at zero lives');
  assert.equal(last.bolts.length, 1, 'the other projectile stays in the state of a finished game, as shots do');
});

test('item 10: the player stepping onto a projectile is hit, also when the projectile is due to move away that tick', () => {
  const s = build(room(41, 5), 10, 2, 2);
  s.level.start = { x: 3, y: 2 };
  s.bolts.push(Object.assign(bolt(11, 2, 2, 9), { acc: 6 }));
  run(s, { dx: 1 });
  assert.equal(s.lives, R.startLives - 1);
  assert.deepEqual(s.bolts, []);
  assert.deepEqual([s.player.x, s.player.y], [3, 2]);
});

test('item 10: a projectile entering the player\'s cell on sub-step 0, and one entering on sub-step 1, both hit', () => {
  for (const [gap, acc] of [[1, 6], [2, 6], [1, 0]]) {
    const hard = build(room(41, 5), 20, 2, 2);
    hard.bolts.push(Object.assign(bolt(20 - gap, 2, 2, 9), { acc: acc }));
    run(hard);
    assert.equal(hard.lives, R.startLives - 1, 'gap ' + gap + ' carry ' + acc);
  }
  const normal = build(room(41, 5), 20, 2, 1);
  normal.bolts.push(Object.assign(bolt(19, 2, 2, 9), { acc: 3 }));
  run(normal);
  assert.equal(normal.lives, R.startLives - 1, 'NORMAL across, one cell');
  const still = build(room(41, 5), 20, 2, 1);
  still.bolts.push(Object.assign(bolt(19, 2, 2, 9), { acc: 0 }));
  run(still);
  assert.equal(still.lives, R.startLives, 'NORMAL across with a carry of 0 does not move this tick');
  assert.equal(still.bolts.length, 1);
});

test('item 10: a projectile made on the player\'s cell (range 1) hits in the firing tick', () => {
  const s = build(room(41, 5), 20, 2, 2);
  s.level.start = { x: 3, y: 2 };
  s.hunters.push(shooter(21, 2));
  run(s);
  assert.equal(s.lives, R.startLives - 1);
  assert.deepEqual(s.events, ['shooterFire', 'lifeLost']);
  assert.deepEqual(s.bolts, []);
  assert.equal(s.hunters[0].cool, R.shooterCooldown - 1);
});

test('item 10: the player stepping away from a cell a projectile then enters is not hit', () => {
  const s = build(room(41, 5), 20, 3, 2);
  s.bolts.push(Object.assign(bolt(21, 3, 6, 9), { acc: 6 }));
  run(s, { dx: 0, dy: -1 });
  assert.equal(s.lives, R.startLives);
  assert.deepEqual([s.player.x, s.player.y], [20, 2]);
  assert.equal(s.bolts.length, 1);
});

test('item 10: the player steps onto a projectile and fires in that tick: the hit is counted and the shot is made, with lives to spare and on the last life', () => {
  const spare = build(room(41, 5), 10, 2, 2);
  spare.level.start = { x: 3, y: 2 };
  spare.bolts.push(Object.assign(bolt(11, 2, 2, 9), { acc: 6 }));
  run(spare, { dx: 1, fire: true });
  assert.equal(spare.lives, R.startLives - 1);
  assert.ok(spare.events.includes('fire') && spare.events.includes('lifeLost'));
  assert.equal(spare.shots.length, 1, 'the shot just made is still flying after the respawn');
  assert.deepEqual([spare.player.x, spare.player.y], [3, 2]);
  const last = build(room(41, 5), 10, 2, 2);
  last.lives = 1;
  last.bolts.push(Object.assign(bolt(11, 2, 2, 9), { acc: 6 }));
  run(last, { dx: 1, fire: true });
  assert.equal(last.status, 'over');
  assert.equal(last.lives, 0);
  assert.equal(last.shots.length, 1, 'and stays in the state at game over');
});

test('item 10: two hits in one tick, and a hit with a hunter contact, cost a life each', () => {
  const two = build(room(41, 5), 20, 2, 2);
  two.bolts.push(Object.assign(bolt(19, 2, 2, 9), { acc: 6 }), Object.assign(bolt(18, 2, 2, 8), { acc: 6 }));
  run(two);
  assert.equal(two.lives, R.startLives - 2, 'one arrives on sub-step 0 and one on sub-step 1');
  assert.equal(two.contacts, 2);
  const both = build(room(41, 5), 20, 2, 2);
  both.bolts.push(Object.assign(bolt(19, 2, 2, 9), { acc: 6 }), Object.assign(bolt(21, 2, 6, 8), { acc: 6 }));
  run(both);
  assert.equal(both.lives, R.startLives - 2);
  assert.equal(both.contacts, 2);
  assert.equal(both.events.filter((e) => e === 'lifeLost').length, 1, 'one life-lost event for the tick');
  const mixed = build(room(41, 5), 20, 2, 2);
  mixed.hunters.push({ x: 20, y: 2, mood: 'calm', dir: 2, scared: 0, wait: STILL });
  mixed.bolts.push(Object.assign(bolt(19, 2, 2, 9), { acc: 6 }));
  run(mixed);
  assert.equal(mixed.lives, R.startLives - 2);
  assert.equal(mixed.contacts, 2);
  assert.deepEqual(mixed.hunters, []);
});

test('item 10: more hits in one tick than lives left end at 0 lives, never below', () => {
  for (const lives of [1, 2]) {
    const s = build(room(41, 5), 20, 2, 2);
    s.lives = lives;
    s.bolts.push(Object.assign(bolt(19, 2, 2, 9), { acc: 6 }), Object.assign(bolt(21, 2, 6, 8), { acc: 6 }), Object.assign(bolt(20, 1, 4, 7), { acc: 6 }));
    run(s);
    assert.equal(s.lives, 0, 'lives ' + lives);
    assert.equal(s.status, 'over');
    assert.equal(s.contacts, 3);
  }
});

test('item 10: a respawn and a new level remove every projectile, and neither adds the key to a state that lacks it', () => {
  const s = build(room(41, 5), 20, 2, 2);
  s.hunters.push({ x: 20, y: 2, mood: 'calm', dir: 2, scared: 0, wait: STILL });
  s.bolts.push(bolt(30, 1, 2, 9), bolt(5, 3, 0, 9));
  run(s);
  assert.deepEqual(s.bolts, []);
  const next = api.newGame(4);
  next.status = 'clear';
  next.bolts.push(bolt(5, 5, 2, 1));
  api.nextLevel(next);
  assert.deepEqual(next.bolts, []);
  const bare = api.newGame(4);
  delete bare.bolts;
  bare.status = 'clear';
  api.nextLevel(bare);
  assert.equal(Object.hasOwn(bare, 'bolts'), false);
  const bareRespawn = build(room(41, 5), 20, 2, 2);
  delete bareRespawn.bolts;
  bareRespawn.hunters.push({ x: 20, y: 2, mood: 'calm', dir: 2, scared: 0, wait: STILL });
  run(bareRespawn);
  assert.equal(Object.hasOwn(bareRespawn, 'bolts'), false);
  assert.equal(bareRespawn.lives, R.startLives - 1);
});

test('item 10: a fire with a shooter in a long corridor: the projectile reaches the player at the speed of the skill', () => {
  for (const [skill, hitAt] of [[0, 38], [1, 26], [2, 13]]) {
    const s = build(room(41, 3), 5, 1, skill);
    s.level.start = { x: 30, y: 1 };
    s.hunters.push(shooter(25, 1));
    let found = -1;
    for (let t = 0; t < 60 && found < 0; t++) {
      run(s);
      if (s.events.includes('lifeLost')) found = t;
    }
    assert.equal(found, hitAt, api.SKILLS[skill].name + ': made on tick 0 at 24, 19 cells to go');
  }
});

// ---- item 11: cancelling ----

// A player shot facing `facing` and a projectile heading back at it with `gap` free cells between them.
function headOn(facing, skill, gap, acc) {
  const s = build(room(81, 61), 3, 3, skill);
  const d = api.DIRS[facing];
  const at = (n) => [40 + d.dx * n, 30 + d.dy * n];
  const sx = at(0);
  const bx = at(gap + 1);
  s.shots.push(shot(sx[0], sx[1], facing));
  s.bolts.push(Object.assign(bolt(bx[0], bx[1], (facing + 4) % 8, 9), { acc: acc }));
  return { s, d };
}

test('item 11: a shot and a projectile on one cell are both removed, with no score and no event', () => {
  const s = build(room(41, 5), 3, 2, 1);
  s.bolts.push(Object.assign(bolt(20, 2, 6, 9), { acc: 0 }));
  s.shots.push(shot(18, 2, 2));
  run(s);
  assert.deepEqual([s.shots, s.bolts], [[], []], 'the shot reached the projectile in sub-step 1 while it stood still');
  assert.equal(s.score, 0);
  assert.deepEqual(s.events, []);
  assert.equal(s.lives, R.startLives);
});

test('item 11: head-on with an odd and an even gap, at every pair of speeds, in all eight directions: they never pass each other', () => {
  let cancelled = 0;
  for (let skill = 0; skill < 3; skill++) {
    for (let facing = 0; facing < 8; facing++) {
      for (let gap = 0; gap <= 9; gap++) {
        for (const acc of [0, 3, 6, 11]) {
          const { s, d } = headOn(facing, skill, gap, acc);
          const along = (o) => o.x * d.dx + o.y * d.dy;
          let t = 0;
          for (; t < 14 && (s.shots.length > 0 || s.bolts.length > 0); t++) {
            run(s);
            if (s.shots.length > 0 && s.bolts.length > 0) assert.ok(along(s.shots[0]) < along(s.bolts[0]), 'passed: skill ' + skill + ' facing ' + facing + ' gap ' + gap + ' acc ' + acc);
          }
          assert.deepEqual([s.shots.length, s.bolts.length], [0, 0], 'skill ' + skill + ' facing ' + facing + ' gap ' + gap + ' acc ' + acc);
          assert.equal(s.lives, R.startLives);
          assert.equal(s.score, 0);
          cancelled++;
        }
      }
    }
  }
  assert.equal(cancelled, 3 * 8 * 10 * 4);
});

test('item 11: the shot arrives in sub-step 1 on a projectile that does not move this tick', () => {
  const s = build(room(41, 5), 3, 2, 1);
  s.bolts.push(Object.assign(bolt(14, 2, 6, 9), { acc: 0 }));
  s.shots.push(shot(12, 2, 2));
  run(s);
  assert.deepEqual([s.shots.length, s.bolts.length], [0, 0]);
});

test('item 11: the projectile\'s second cell of a tick lands on a shot', () => {
  const s = build(room(41, 5), 10, 2, 2);
  s.level.start = { x: 3, y: 2 };
  s.bolts.push(Object.assign(bolt(13, 2, 6, 9), { acc: 6 }));
  run(s, { fire: true });
  assert.ok(s.events.includes('fire'));
  assert.deepEqual([s.shots.length, s.bolts.length], [0, 0], 'it moved to 12 in sub-step 0 and onto the fresh shot on 11 in sub-step 1');
  assert.equal(s.lives, R.startLives);
});

test('item 11: a shot fired onto a projectile\'s cell cancels in the firing tick, before the projectile can move onto the player', () => {
  for (const [skill, acc] of [[1, 0], [2, 6], [2, 0]]) {
    const s = build(room(41, 5), 10, 2, skill);
    s.level.start = { x: 3, y: 2 };
    s.bolts.push(Object.assign(bolt(11, 2, 6, 9), { acc: acc }));
    run(s, { fire: true });
    assert.deepEqual([s.shots.length, s.bolts.length], [0, 0], 'skill ' + skill + ' carry ' + acc);
    assert.equal(s.lives, R.startLives, 'no hit');
    assert.deepEqual(s.events, ['fire']);
  }
});

test('item 11: a projectile fired onto a shot\'s cell cancels in that tick', () => {
  const s = build(room(61, 3), 12, 1, 1);
  s.hunters.push(shooter(30, 1));
  s.shots.push(shot(27, 1, 2));
  run(s);
  assert.deepEqual([s.shots.length, s.bolts.length], [0, 0], 'the shot ends the tick on 29 and the projectile is made there');
  assert.ok(s.events.includes('shooterFire'), 'the shooter did fire');
  assert.equal(s.hunters.length, 1, 'the shot did not reach the shooter');
  assert.equal(s.score, 0);
});

test('item 11: two diagonals that cross without a shared cell do not cancel', () => {
  const s = build(room(41, 21), 3, 3, 2);
  s.shots.push(shot(10, 10, 1));
  s.bolts.push(Object.assign(bolt(11, 10, 7, 9), { acc: 0 }));
  run(s);
  assert.deepEqual(s.shots.map((o) => [o.x, o.y]), [[11, 9]]);
  assert.deepEqual(s.bolts.map((o) => [o.x, o.y]), [[10, 9]]);
});

test('item 11: several shots and projectiles on one cell all go together', () => {
  const s = build(room(41, 5), 3, 2, 1);
  s.shots.push(shot(10, 2, 2), shot(10, 2, 2));
  s.bolts.push(Object.assign(bolt(11, 2, 6, 9), { acc: 0 }));
  run(s);
  assert.deepEqual([s.shots, s.bolts], [[], []], 'two shots and one projectile');
  const t = build(room(41, 5), 3, 2, 1);
  t.shots.push(shot(10, 2, 2));
  t.bolts.push(Object.assign(bolt(11, 2, 6, 9), { acc: 0 }), Object.assign(bolt(11, 2, 0, 8), { acc: 0 }));
  run(t);
  assert.deepEqual([t.shots, t.bolts], [[], []], 'one shot and two projectiles');
  const u = build(room(41, 5), 3, 2, 1);
  u.shots.push(shot(10, 2, 2), shot(20, 2, 2));
  u.bolts.push(Object.assign(bolt(11, 2, 6, 9), { acc: 0 }));
  run(u);
  assert.deepEqual(u.shots.map((o) => o.x), [22], 'a shot elsewhere flies on');
  assert.deepEqual(u.bolts, []);
});

test('item 11: on a cell with a hunter and a projectile the cancel comes first: the shot is gone and the hunter is not hit', () => {
  const s = build(room(41, 5), 3, 2, 1);
  s.hunters.push({ x: 11, y: 2, mood: 'calm', dir: 2, scared: 0, wait: STILL });
  s.shots.push(shot(10, 2, 2));
  s.bolts.push(Object.assign(bolt(11, 2, 6, 9), { acc: 0 }));
  run(s);
  assert.deepEqual([s.shots, s.bolts], [[], []]);
  assert.equal(s.hunters.length, 1, 'the hunter stands');
  assert.equal(s.score, 0);
  assert.ok(!s.events.includes('kill'));
  const t = build(room(41, 5), 3, 2, 1);
  t.hunters.push({ x: 11, y: 2, mood: 'calm', dir: 2, scared: 0, wait: STILL });
  t.shots.push(shot(10, 2, 2));
  run(t);
  assert.equal(t.hunters.length, 0, 'without the projectile the same shot destroys it');
});

test('item 11: a cancelled shot hits nothing else, and a hive behind the cell is not hurt', () => {
  const s = build(room(41, 5), 3, 2, 1);
  s.hives.push(hive(12, 2));
  s.shots.push(shot(10, 2, 2));
  s.bolts.push(Object.assign(bolt(11, 2, 6, 9), { acc: 0 }));
  run(s);
  assert.equal(s.hives[0].hp, 3);
  assert.deepEqual([s.shots, s.bolts], [[], []]);
});

test('item 11: a shooter\'s fire is one projectile and never a wave: the whole list is one entry whatever the player\'s state', () => {
  const s = build(room(61, 3), 12, 1, 1);
  s.gun = 450;
  s.hunters.push(shooter(30, 1));
  run(s);
  assert.deepEqual(s.bolts, [bolt(29, 1, facingOf(-1, 0), 5)]);
  assert.deepEqual(s.shots, []);
});

test('F1, item 10: the tick that clears the level leaves no projectile in flight, and later ticks cost no life', () => {
  const s = build(room(13, 5), 4, 2, 1);
  s.hives.push({ x: 6, y: 2, hp: 1, wait: STILL });
  s.shots.push(shot(5, 2, 2));
  s.bolts.push(bolt(2, 2, 2));
  const lives = s.lives;
  run(s);
  assert.equal(s.status, 'clear');
  assert.ok(s.events.includes('levelClear'));
  assert.deepEqual(s.bolts, []);
  for (let i = 0; i < 3; i++) run(s);
  assert.equal(s.lives, lives);
  assert.equal(s.contacts, 0);
});
