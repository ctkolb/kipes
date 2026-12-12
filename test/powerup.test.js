'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');

function room(skill = 1, seed = 5) {
  const s = api.newGame(1, skill);
  const rows = ['#################', '#...............#', '#...............#', '#...............#', '#...............#', '#...............#', '#################'];
  s.level = { number: 1, w: 17, h: 7, rows, start: { x: 2, y: 3 } };
  s.player = { x: 2, y: 3, facing: 2, moveWait: 0 };
  s.rng = api.createRng(seed);
  return s;
}

const hunter = (x, y, extra) => ({ x, y, wait: 1000, ...extra });
const shot = (x, y, facing = 2) => ({ x, y, facing });
const bolt = (x, y, facing = 2) => ({ x, y, facing, acc: 0, by: 1 });

test('item 12: EASY, NORMAL and HARD roll below 8, 4 and 2 percent respectively', () => {
  assert.deepEqual(api.SKILLS.map((skill) => skill.dropPercent), [8, 4, 2]);
  for (const [skill, below, equal] of [[0, 19, 49], [1, 294, 9], [2, 6, 71]]) {
    for (const [seed, expected] of [[below, [{ x: 3, y: 3, left: 600 }]], [equal, []]]) {
      const s = room(skill, seed);
      s.hunters.push(hunter(3, 3));
      const rng = structuredClone(s.rng);
      api.rngInt(rng, 100);
      api.step(s, { fire: true });
      assert.deepEqual(s.powerUps, expected);
      assert.deepEqual(s.rng, rng, 'one roll for the kill');
      assert.deepEqual(s.events, expected.length ? ['fire', 'kill', 'powerUp'] : ['fire', 'kill']);
    }
  }
});

test('item 12: the rolls follow the hunters that died in array order, after their acts and before spawning', () => {
  const s = room();
  s.tuning = { shooterPercent: 0, dropPercent: 50 };
  s.hunters.push(hunter(9, 2), hunter(4, 4, { kind: 'shooter', id: 9 }), hunter(10, 5, { mood: 'calm', dir: 6, wait: 0 }));
  // Shot order is opposite to hunter order. The third hunter chases the player before the two rolls.
  s.shots.push(shot(3, 4), shot(8, 2));
  s.hives.push({ x: 14, y: 2, hp: 3, wait: 0 });
  const rng = structuredClone(s.rng);
  assert.equal(api.rngInt(rng, 100), 84, 'hunter wander decision');
  assert.equal(api.rngInt(rng, 100), 87, 'first hunter fails the drop chance');
  assert.equal(api.rngInt(rng, 100), 42, 'second hunter drops');
  assert.equal(api.rngInt(rng, 8), 5, 'spawn cell');
  const wait = api.difficulty(1, 1).spawnEvery - 1 + api.rngInt(rng, 61);
  api.step(s);
  assert.deepEqual(s.powerUps, [{ x: 4, y: 4, left: 600 }]);
  assert.deepEqual(s.rng, rng);
  assert.deepEqual([s.hives[0].wait, s.hunters.at(-1).x, s.hunters.at(-1).y], [wait, 13, 3]);
  assert.deepEqual(s.events, ['alert', 'kill', 'powerUp', 'spawn']);
  assert.equal(s.score, 35, 'one ordinary hunter and one shooter');
});

test('item 12: zero drop share draws nothing, including on a real kill', () => {
  const s = room(0, 6);
  s.tuning = { dropPercent: 0 };
  s.hunters.push(hunter(3, 3));
  const rng = JSON.stringify(s.rng);
  api.step(s, { fire: true });
  assert.deepEqual(s.events, ['fire', 'kill']);
  assert.deepEqual(s.powerUps, []);
  assert.equal(JSON.stringify(s.rng), rng);
});

test('item 12: a hunter stepping onto a shot drops on the kill cell and replaces the drop there', () => {
  const s = room();
  s.tuning = { dropPercent: 100 };
  s.level.rows[2] = s.level.rows[4] = '#..#............#';
  s.hunters.push(hunter(4, 3, { wait: 0 }));
  s.powerUps = [{ x: 3, y: 3, left: 41 }, { x: 7, y: 1, left: 91 }];
  api.step(s, { fire: true });
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.powerUps, [{ x: 3, y: 3, left: 600 }, { x: 7, y: 1, left: 90 }]);
  assert.deepEqual(s.events, ['fire', 'kill', 'powerUp']);
});

test('item 12: a contact and respawn removal have no drop roll or cue and existing drops stay', () => {
  const s = room();
  s.tuning = { dropPercent: 100 };
  s.player.x = 8;
  s.hunters.push(hunter(8, 3), hunter(3, 2));
  s.powerUps = [{ x: 2, y: 3, left: 70 }];
  const rng = JSON.stringify(s.rng);
  api.step(s);
  assert.deepEqual(s.events, ['lifeLost']);
  assert.equal(s.contacts, 1);
  assert.equal(s.player.x, 2);
  assert.deepEqual(s.hunters, []);
  assert.equal(JSON.stringify(s.rng), rng);
  assert.deepEqual(s.powerUps, [{ x: 2, y: 3, left: 69 }]);
});

test('item 12: a drop is present for 600 states, starting with the kill tick', () => {
  const s = room(1, 6);
  s.hunters.push(hunter(3, 3));
  api.step(s, { fire: true });
  for (let left = 600; left > 0; left--) {
    assert.deepEqual(s.powerUps, [{ x: 3, y: 3, left }]);
    api.step(s);
  }
  assert.deepEqual(s.powerUps, []);
  assert.deepEqual(s.events, []);
});

test('item 12: hunters, shots and projectiles can traverse a drop', () => {
  const s = room();
  s.hunters.push(hunter(4, 3, { wait: 0 }));
  s.shots.push(shot(4, 5));
  s.bolts.push(bolt(4, 1));
  s.powerUps = [{ x: 3, y: 4, left: 7 }, { x: 5, y: 5, left: 7 }, { x: 5, y: 1, left: 7 }];
  api.step(s);
  assert.deepEqual([s.hunters[0].x, s.hunters[0].y], [3, 4]);
  assert.deepEqual(s.shots, [shot(6, 5)]);
  api.step(s);
  assert.deepEqual([s.bolts[0].x, s.bolts[0].y], [5, 1]);
  assert.deepEqual(s.powerUps.map((p) => p.left), [5, 5, 5]);
});

test('item 12: a hive can spawn on a drop', () => {
  const s = room();
  s.hives.push({ x: 10, y: 3, hp: 3, wait: 0 });
  const d = api.DIRS[api.rngInt(structuredClone(s.rng), 8)];
  s.powerUps = [{ x: 10 + d.dx, y: 3 + d.dy, left: 7 }];
  api.step(s);
  assert.deepEqual([s.hunters[0].x, s.hunters[0].y], [10 + d.dx, 3 + d.dy]);
  assert.deepEqual(s.powerUps, [{ x: 10 + d.dx, y: 3 + d.dy, left: 6 }]);
  assert.deepEqual(s.events, ['spawn']);
});

test('item 12: old and new drops are removed on the clear tick and on a level transition', () => {
  const s = room();
  s.tuning = { dropPercent: 100 };
  s.powerUps = [{ x: 6, y: 5, left: 90 }];
  s.hives.push({ x: 3, y: 3, hp: 1 });
  s.hunters.push(hunter(7, 2));
  s.shots.push(shot(6, 2));
  api.step(s, { fire: true });
  assert.deepEqual(s.events, ['fire', 'kill', 'powerUp', 'hiveDown', 'levelClear']);
  assert.equal(s.status, 'clear');
  assert.deepEqual(s.powerUps, []);
  s.powerUps = [{ x: 6, y: 5, left: 90 }];
  api.nextLevel(s);
  assert.equal(s.level.number, 2);
  assert.deepEqual(s.powerUps, []);
});

test('item 12: the flow chooses the drop cue over a kill unless POWER-UP is off', () => {
  for (const [powerUp, kill, name] of [[true, true, 'powerUp'], [false, true, 'kill'], [true, false, 'powerUp'], [false, false, 'fire']]) {
    const f = api.createFlow(3);
    api.flowStep(f, { enter: true });
    f.game = room(1, 6);
    f.game.hunters.push(hunter(3, 3));
    Object.assign(f.settings.sfx, { powerUp, kill });
    api.flowStep(f, { fire: true });
    assert.deepEqual(f.events, ['fire', 'kill', 'powerUp']);
    assert.equal(api.soundFor(f.events, f.settings), name);
  }
});
