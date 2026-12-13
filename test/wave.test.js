'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');

const DIRECTIONS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

function room(facing = 2, skill = 1) {
  const s = api.newGame(1, skill);
  const w = 25;
  const h = 21;
  const rows = Array.from({ length: h }, (_, y) => y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  s.level = { number: 1, w, h, rows, start: { x: 8, y: 8 } };
  s.player = { x: 8, y: 8, facing, moveWait: 0 };
  s.tick = 80;
  s.gun = 450;
  s.tuning = { dropPercent: 0 };
  return s;
}

function wall(s, x, y) {
  const row = s.level.rows[y];
  s.level.rows[y] = row.slice(0, x) + '#' + row.slice(x + 1);
}

const shot = (x, y, facing = 2) => ({ x, y, facing });
const lane = (x, y, facing, wave, part) => ({ x, y, facing, wave, part });
const hive = (x, y, hp = 3) => ({ x, y, hp });
const hunter = (x, y) => ({ x, y, wait: 1000 });
const bolt = (x, y, facing, acc = 0) => ({ x, y, facing, acc, by: 7 });
const waveCells = (s) => s.shots.filter((s) => Object.hasOwn(s, 'wave'));
const positions = (s) => waveCells(s).map(({ x, y, part }) => [x, y, part]);

test('item 14: a fresh front has exact positions in all eight directions and advances by the normal speed', () => {
  const starts = [
    [[7, 7], [8, 7], [9, 7]], [[8, 6], [9, 7], [10, 8]],
    [[9, 7], [9, 8], [9, 9]], [[10, 8], [9, 9], [8, 10]],
    [[9, 9], [8, 9], [7, 9]], [[8, 10], [7, 9], [6, 8]],
    [[7, 9], [7, 8], [7, 7]], [[6, 8], [7, 7], [8, 6]],
  ];
  for (const [facing, [dx, dy]] of DIRECTIONS.entries()) {
    const s = room(facing);
    const tick = s.tick;
    api.step(s, { fire: true });
    assert.deepEqual(s.shots, starts[facing].map(([x, y], i) => lane(x, y, facing, tick, i - 1)), 'launch ' + facing);
    assert.deepEqual(s.events, ['fire']);
    const speed = dy === 0 ? 2 : 1;
    api.step(s);
    assert.deepEqual(s.shots, starts[facing].map(([x, y], i) => lane(x + dx * speed, y + dy * speed, facing, tick, i - 1)), 'flight ' + facing);
    assert.deepEqual(s.events, []);
  }
});

test('item 14: wall and hive side origins clip their lanes even with a free cell ahead', () => {
  for (const obstacle of ['wall', 'hive']) {
    const s = room();
    if (obstacle === 'wall') wall(s, 8, 7);
    else s.hives.push(hive(8, 7));
    api.step(s, { fire: true });
    assert.deepEqual(positions(s), [[9, 8, 0], [9, 9, 1]], obstacle);
    api.step(s);
    assert.deepEqual(positions(s), [[11, 8, 0], [11, 9, 1]], obstacle);
    if (obstacle === 'hive') assert.equal(s.hives[0].hp, 3);
  }
});

test('item 14: a passage admits the centre and a wall cuts just the lane it stops', () => {
  const narrow = room();
  for (let x = 9; x <= 14; x++) for (const y of [7, 9]) wall(narrow, x, y);
  api.step(narrow, { fire: true });
  assert.deepEqual(positions(narrow), [[9, 8, 0]]);
  api.step(narrow);
  assert.deepEqual(positions(narrow), [[11, 8, 0]]);
  const along = room();
  wall(along, 10, 7);
  api.step(along, { fire: true });
  assert.deepEqual(positions(along), [[9, 7, -1], [9, 8, 0], [9, 9, 1]]);
  api.step(along);
  assert.deepEqual(positions(along), [[11, 8, 0], [11, 9, 1]]);
});

test('item 14: the level edge and wall corners clip only the affected lanes', () => {
  const edge = room();
  edge.player.y = 0;
  edge.level.rows[0] = '.'.repeat(edge.level.w);
  api.step(edge, { fire: true });
  assert.deepEqual(positions(edge), [[9, 0, 0], [9, 1, 1]]);
  const diagonal = room(3);
  wall(diagonal, 10, 7);
  api.step(diagonal, { fire: true });
  assert.deepEqual(positions(diagonal), [[9, 9, 0], [8, 10, 1]]);
  wall(diagonal, 10, 9);
  api.step(diagonal);
  assert.deepEqual(positions(diagonal), [[9, 11, 1]]);
});

test('item 14: a diagonal cannot cut a hive corner at launch or in flight, even in the centre', () => {
  for (const [flight, at, parts] of [
    [false, [9, 8], [1]], [false, [10, 7], [0, 1]],
    [true, [10, 9], [1]], [true, [11, 8], [0, 1]],
  ]) {
    const s = room(3);
    if (flight) api.step(s, { fire: true });
    s.hives.push(hive(...at));
    api.step(s, { fire: !flight });
    assert.deepEqual(waveCells(s).map((entry) => entry.part), parts, JSON.stringify([flight, at]));
    assert.deepEqual(s.hives, [hive(...at)]);
    assert.equal(s.score, 0);
  }
  for (const flight of [false, true]) {
    const s = room(3);
    s.gun = 0;
    if (flight) api.step(s, { fire: true });
    s.hives.push(flight ? hive(10, 9) : hive(9, 8));
    api.step(s, { fire: !flight });
    assert.deepEqual(s.shots, flight ? [shot(10, 10, 3)] : [shot(9, 9, 3)], 'ordinary shot still uses the wall-only rule');
  }
});

test('item 14: an open diagonal destination hive is hit at launch or in flight and loses one point per wave', () => {
  for (const flight of [false, true]) {
    const s = room(3);
    if (flight) api.step(s, { fire: true });
    const [x, y] = flight ? [10, 10] : [9, 9];
    s.hives.push(hive(x, y));
    api.step(s, { fire: !flight });
    assert.deepEqual(s.hives, [hive(x, y, 2)]);
    assert.deepEqual(waveCells(s).map((entry) => entry.part), [-1, 1]);
    assert.ok(s.events.includes('hiveHit'));
    api.step(s);
    assert.deepEqual(s.hives, [hive(x, y, 2)]);
  }
});

test('items 11 and 14: the fresh front resolves a hunter, a hive and a projectile on three start cells', () => {
  const s = room();
  s.hunters.push(hunter(9, 7));
  s.hives.push(hive(9, 8));
  s.bolts.push(bolt(9, 9, 6));
  api.step(s, { fire: true });
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.hives, [hive(9, 8, 2)]);
  assert.deepEqual(s.shots, []);
  assert.deepEqual(s.bolts, []);
  assert.deepEqual(s.events, ['fire', 'kill', 'hiveHit']);
  assert.equal(s.score, 10);
});

test('item 14: the wave spends only the lanes that hit and can kill three hunters on one front', () => {
  const s = room();
  s.hunters.push(hunter(11, 8));
  api.step(s, { fire: true });
  api.step(s);
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(positions(s), [[11, 7, -1], [11, 9, 1]]);
  assert.equal(s.score, 10);
  const three = room();
  for (const y of [7, 8, 9]) three.hunters.push(hunter(10, y));
  api.step(three, { fire: true });
  api.step(three);
  assert.deepEqual(three.hunters, []);
  assert.deepEqual(three.shots, []);
  assert.deepEqual(three.events, ['kill']);
  assert.equal(three.score, 30);
});

test('items 11 and 14: a wave lane cancels on same-cell and head-on encounters, with the others continuing', () => {
  for (const skill of [0, 1, 2]) {
    for (const [facing, opposite, dx, dy] of [[2, 6, 1, 0], [4, 0, 0, 1]]) {
      for (const crossing of ['intoFresh', 'headOn']) {
        const s = room(facing, skill);
        if (crossing === 'headOn') api.step(s, { fire: true });
        const x = s.player.x + dx;
        const y = s.player.y + dy;
        s.bolts.push(bolt(x + dx, y + dy, opposite, 11));
        const before = s.score;
        api.step(s, { fire: crossing === 'intoFresh' });
        assert.deepEqual(s.bolts, [], JSON.stringify([skill, facing, crossing]));
        assert.deepEqual(waveCells(s).map((entry) => entry.part), [-1, 1]);
        assert.equal(s.score, before);
        assert.deepEqual(s.events, crossing === 'intoFresh' ? ['fire'] : []);
      }
    }
  }
  const s = room();
  s.bolts.push(bolt(9, 8, 6));
  s.hunters.push(hunter(9, 8));
  api.step(s, { fire: true });
  assert.deepEqual([s.bolts.length, s.hunters.length, s.score], [0, 1, 0], 'cancellation comes before the hunter hit');
  assert.deepEqual(positions(s), [[9, 7, -1], [9, 9, 1]]);
});

test('item 14: two volleys fit even when the first wave still has all three lanes', () => {
  const s = room();
  api.step(s, { fire: true });
  api.step(s, { fire: true });
  assert.deepEqual(s.shots.map((entry) => [entry.x, entry.wave]), [[11, 80], [11, 80], [11, 80], [9, 81], [9, 81], [9, 81]]);
  assert.deepEqual(s.events, ['fire']);
});

test('item 14: a capped or fully blocked fire is byte-identical to no request and flight continues', () => {
  for (const reason of ['cap', 'no lane']) {
    const s = room();
    if (reason === 'cap') api.step(s, { fire: true });
    else for (const y of [7, 8, 9]) wall(s, 9, y);
    s.shots.push(shot(4, 12), shot(5, 13));
    const twin = structuredClone(s);
    api.step(s, { fire: true });
    api.step(twin);
    assert.equal(JSON.stringify(s), JSON.stringify(twin), reason);
    assert.deepEqual(s.shots.slice(-2), [shot(6, 12), shot(7, 13)]);
    assert.deepEqual(positions(s), reason === 'cap' ? [[11, 7, -1], [11, 8, 0], [11, 9, 1]] : []);
  }
});

test('item 14: a wave occupies its cap slot until its final lane is gone', () => {
  const s = room();
  s.shots.push(lane(21, 9, 2, 76, 0), lane(21, 10, 2, 76, 1), shot(4, 12), shot(4, 13));
  wall(s, 22, 9);
  api.step(s, { fire: true });
  assert.deepEqual(positions(s), [[23, 10, 1]]);
  assert.deepEqual(s.events, []);
  api.step(s, { fire: true });
  assert.deepEqual(positions(s), []);
  assert.deepEqual(s.events, []);
  api.step(s, { fire: true });
  assert.deepEqual(positions(s), [[9, 7, -1], [9, 8, 0], [9, 9, 1]]);
  assert.deepEqual(s.events, ['fire']);
});

test('item 14: only the live wave lanes are removed on the level clear tick and projectiles and drops go too', () => {
  const s = room();
  s.shots.push(shot(6, 12), lane(6, 14, 2, 79, 0));
  s.hives.push(hive(9, 8, 1));
  s.bolts.push(bolt(14, 13, 6));
  s.powerUps.push({ x: 14, y: 15, left: 20 });
  api.step(s, { fire: true });
  assert.equal(s.status, 'clear');
  assert.deepEqual(s.shots, [shot(8, 12)]);
  assert.deepEqual(s.bolts, []);
  assert.deepEqual(s.powerUps, []);
  assert.equal(s.gun, 449);
});

test('items 10, 12 and 14: an empty level clears transient objects when it clears at entry', () => {
  const s = room();
  s.shots.push(shot(6, 12), lane(6, 14, 2, 79, 0));
  s.bolts.push(bolt(14, 13, 6));
  s.powerUps.push({ x: 14, y: 15, left: 20 });
  assert.equal(api.beginLevel(s), 0);
  assert.equal(s.status, 'clear');
  assert.deepEqual(s.shots, [shot(6, 12)]);
  assert.deepEqual(s.bolts, []);
  assert.deepEqual(s.powerUps, []);
  assert.equal(s.gun, 450);
});

test('items 13 and 14: fire is a wave on every active tick including pickup and becomes ordinary at tick 450', () => {
  const s = room();
  s.gun = 0;
  s.powerUps.push({ x: 9, y: 8, left: 1 });
  const firstTick = s.tick;
  for (let age = 0; age <= 450; age++) {
    const move = age === 0 ? { dx: 1 } : {};
    const firing = structuredClone(s);
    api.step(firing, { ...move, fire: true });
    const expected = age < 450 ? [7, 8, 9].map((y, i) => lane(10, y, 2, firstTick + age, i - 1)) : [shot(10, 8)];
    assert.deepEqual(firing.shots, expected, 'fired at age ' + age);
    api.step(s, move);
  }
});

test('items 9 and 14: an active gun never gives a shooter a wave', () => {
  const s = room();
  s.hunters.push({ ...hunter(12, 8), kind: 'shooter', mood: 'chase', cool: 0, id: 7 });
  api.step(s);
  assert.deepEqual(s.bolts, [bolt(11, 8, 6)]);
  assert.deepEqual(s.shots, []);
  assert.deepEqual(s.events, ['shooterFire']);
});

test('item 14: advanceShots still accepts one held shot and applies the wave corner rule to the others', () => {
  const s = room(3);
  const held = lane(9, 9, 3, 79, 0);
  s.shots.push(lane(10, 8, 3, 79, -1), held, lane(8, 10, 3, 79, 1));
  s.hives.push(hive(11, 8));
  assert.deepEqual(api.advanceShots(s, 1, held), { hunters: 0, hives: 0 });
  assert.deepEqual(s.shots, [held, lane(9, 11, 3, 79, 1)]);
  assert.deepEqual(held, lane(9, 9, 3, 79, 0));
});

const fingerprint = (x, y) => x + ',' + y;
const isWaveGlyph = (code) => code === 0x07 || code === 0x09;

function glyphPositions(buffer, origin, top) {
  const hits = [];
  for (let y = top; y < buffer.rows; y++) {
    for (let x = 0; x < buffer.cols; x++) {
      if (isWaveGlyph(api.get(buffer, x, y).code)) hits.push(fingerprint(origin.x + x, origin.y + y - top));
    }
  }
  return hits.sort();
}

function wavePicture(s, view) {
  const cam = api.cameraFor(s.level, s.player, view.cols, view.rows - 1);
  const cache = api.createGlideCache();
  const { buffer } = api.glideFrame(cache, s, view, 1, { x: 0, y: 0 }, null);
  const screen = glyphPositions(buffer, cam, 1);
  const world = glyphPositions(cache.worldCells, { x: cam.x - 1, y: cam.y - 1 }, 0);
  return { screen, world, cam, buffer };
}

test('item 15: each live lane is drawn on its own cell on every tick in open space and through clipping', () => {
  const view = { cols: 40, rows: 25 };
  const fixtures = DIRECTIONS.map((_, facing) => room(facing));
  const along = room();
  for (let x = 10; x <= 17; x++) wall(along, x, 7);
  const passage = room();
  for (let x = 9; x <= 16; x++) for (const y of [7, 9]) wall(passage, x, y);
  fixtures.push(along, passage);
  for (const s of fixtures) {
    api.step(s, { fire: true });
    let flights = 0;
    for (let tick = 0; tick < 40; tick++) {
      const live = waveCells(s).map(({ x, y }) => fingerprint(x, y)).sort();
      const picture = wavePicture(s, view);
      assert.deepEqual(picture.world, live);
      assert.deepEqual(picture.screen, live);
      if (live.length === 0) break;
      flights++;
      const [dx, dy] = DIRECTIONS[s.player.facing];
      const steps = dy === 0 ? 2 : 1;
      const free = (x, y) => s.level.rows[y]?.[x] === '.';
      const want = new Set();
      const probes = new Set();
      for (const xy of picture.world) {
        const [x, y] = xy.split(',').map(Number);
        for (let i = 1; i <= steps; i++) {
          const toX = x + i * dx;
          const toY = y + i * dy;
          if (!free(toX, toY) || !free(toX - dx, toY) || !free(toX, toY - dy)) break;
          want.add(fingerprint(toX, toY));
        }
        for (let i = 0; i <= steps; i++) {
          for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
            const px = x + i * dx + ox;
            const py = y + i * dy + oy;
            if (free(px, py)) probes.add(fingerprint(px, py));
          }
        }
      }
      const observed = [];
      for (const xy of probes) {
        const trial = structuredClone(s);
        trial.hunters.push(hunter(...xy.split(',').map(Number)));
        api.step(trial);
        if (trial.score > s.score) {
          assert.deepEqual(trial.hunters, []);
          assert.deepEqual(trial.events, ['kill']);
          observed.push(xy);
        }
      }
      assert.deepEqual(observed.sort(), [...want].sort(), 'hit cells for facing ' + s.player.facing + ' at tick ' + s.tick);
      api.step(s);
    }
    assert.ok(flights >= 3, 'the flight includes multiple observed ticks');
    assert.deepEqual(s.shots, []);
  }
});

test('item 15: both glyphs ripple with tick parity, keep their phase after clipping and show above a drop and an ordinary shot', () => {
  const s = room();
  const view = { cols: 40, rows: 25 };
  assert.equal(api.hasGlyph(0x07), true);
  assert.equal(api.hasGlyph(0x09), true);
  wall(s, 10, 7);
  api.step(s, { fire: true });
  s.powerUps.push({ x: 9, y: 8, left: 100 });
  s.shots.push(shot(9, 8));
  const check = () => {
    const { cam, buffer } = wavePicture(s, view);
    for (const { x, y, part } of waveCells(s)) {
      const code = (part === 0) === (s.tick % 2 === 0) ? 0x07 : 0x09;
      assert.deepEqual(api.get(buffer, x - cam.x, y - cam.y + 1), { code, attr: api.attr(11, 0) });
    }
  };
  const trial = structuredClone(s);
  trial.hunters.push(hunter(10, 8));
  api.step(trial);
  assert.deepEqual(trial.hunters, []);
  assert.deepEqual(trial.events, ['kill']);
  assert.deepEqual(positions(trial), [[11, 9, 1]]);
  assert.equal(trial.shots.length, 1, 'the ordinary shot and middle lane were both spent');
  check();
  api.step(s);
  assert.deepEqual(positions(s), [[11, 8, 0], [11, 9, 1]]);
  check();
  api.step(s);
  check();
});

test('item 15: the banner, the player face and the view edge cover live lanes without changing their hits', () => {
  const view = { cols: 40, rows: 12 };
  for (const cover of ['banner', 'player', 'edge']) {
    const s = room();
    const cam = api.cameraFor(s.level, s.player, view.cols, view.rows - 1);
    let cell;
    let ahead;
    let next;
    if (cover === 'banner') {
      cell = [12, cam.y + 1];
      s.hives.push(hive(19, 16));
      s.since = s.tick;
      s.shots.push(lane(...cell, 4, 79, 0));
      ahead = next = [cell[0], cell[1] + 1];
    } else if (cover === 'player') {
      cell = [8, 8];
      s.player.x = 10;
      s.hunters.push(hunter(10, 8));
      s.shots.push(lane(6, 8, 2, 79, 0));
      api.step(s);
      assert.deepEqual([s.player.x, s.player.y, s.events], [8, 8, ['lifeLost']]);
      ahead = [9, 8];
      next = [10, 8];
    } else {
      cell = [12, cam.y + view.rows - 1];
      s.shots.push(lane(...cell, 0, 79, 0));
      ahead = next = [cell[0], cell[1] - 1];
    }
    const hidden = wavePicture(s, view);
    assert.deepEqual(hidden.world, [fingerprint(...cell)], cover);
    assert.deepEqual(hidden.screen, [], cover);
    if (cover === 'banner') assert.equal(api.get(hidden.buffer, cell[0] - hidden.cam.x, 2).attr, api.attr(15, 1));
    if (cover === 'player') assert.equal(api.get(hidden.buffer, cell[0] - hidden.cam.x, cell[1] - hidden.cam.y + 1).code, api.FACE.player);
    const trial = structuredClone(s);
    trial.hunters.push(hunter(...ahead));
    api.step(trial);
    assert.deepEqual(trial.hunters, [], cover);
    assert.deepEqual(trial.events, ['kill'], cover);
    assert.deepEqual(wavePicture(trial, view).world, [], 'spent lane is gone');
    api.step(s);
    assert.deepEqual(wavePicture(s, view).screen, [fingerprint(...next)], cover);
  }
});
