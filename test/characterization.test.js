'use strict';

// Item 18: run 2,000 game ticks for each seed, skill and scenario. Fold the
// mode, game state and flow RNG after each flow step into a SHA-256 chain,
// with a checkpoint every 250 game ticks. The separate input pin detects
// changes to the scripted input even when the game has not used it yet.
// S3 (item 18): with both shares 0 the game reproduces EXPECTED_S1; with
// only the drop share 0 it reproduces EXPECTED_S2 with shooters in play.

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

const api = require('../src/game.js');

const STEPS = 2000;
const CHECK = 250;
const SEEDS = [1, 20261127, 4242];
const SKILLS = [0, 1, 2];

function scripted(seed) {
  let s = (seed * 2654435761 + 12345) >>> 0;
  const next = (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s >>> 8) % n;
  };
  let hold = 0;
  let dir = { dx: 0, dy: 0 };
  return (i) => {
    if (hold <= 0) {
      hold = 4 + next(24);
      const d = next(10);
      dir = d < 8 ? [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }, { dx: 1, dy: 1 }, { dx: -1, dy: 1 }, { dx: 1, dy: -1 }, { dx: -1, dy: -1 }][d] : { dx: 0, dy: 0 };
    }
    hold -= 1;
    return { dx: dir.dx, dy: dir.dy, fire: i % 3 !== 2 && next(4) !== 0 };
  };
}

// The hive run: right after the game starts, one hive is left, a straight corridor of free cells is
// cut to its west side, and the player stands there facing east and fires until the hive is gone and
// the next level begins. The set-up touches only plain data that v0.2.0 has too.
function hiveSetup(flow) {
  const g = flow.game;
  const hv = g.hives[0];
  g.hives = [hv];
  g.hunters = [];
  const rows = g.level.rows.slice();
  const y = hv.y;
  let row = rows[y];
  for (let x = hv.x - 4; x < hv.x; x++) row = row.slice(0, x) + '.' + row.slice(x + 1);
  rows[y] = row;
  g.level = Object.assign({}, g.level, { rows: rows });
  g.player.x = hv.x - 3;
  g.player.y = y;
  g.player.facing = 2;
}

// The shooter run (S2): right after the game starts the hives and hunters are removed, a straight row of
// free cells is cut through the start, and one shooter that hunts stands 12 cells east of the player, who
// waits there facing east. The player fires on game ticks 0 and 90 (each shot meets the projectile that the
// shooter has just fired) and never again, so the later projectiles hit. The script depends on the game
// tick only, and has its own pin.
function shooterInput(tick) {
  return { dx: 0, dy: 0, fire: tick === 0 || tick === 90 };
}

function shooterSetup(flow) {
  const g = flow.game;
  const start = g.level.start;
  g.hives = [];
  const rows = g.level.rows.slice();
  let row = rows[start.y];
  for (let x = start.x - 2; x <= start.x + 16; x++) row = row.slice(0, x) + '.' + row.slice(x + 1);
  rows[start.y] = row;
  g.level = Object.assign({}, g.level, { rows: rows });
  g.player.x = start.x;
  g.player.y = start.y;
  g.player.facing = 2;
  g.hunters = [{ x: start.x + 12, y: start.y, mood: 'chase', dir: 6, scared: 0, kind: 'shooter', id: 1, cool: 0 }];
}

// Each seed gives a successful first drop roll on its own skill, using the
// RNG left by startGame. Open a short room and put one hunter in front of
// the player. Fire, then step onto the actual drop while firing again.
function powerUpInput(tick) {
  return { dx: tick === 1 ? 1 : 0, dy: 0, fire: tick === 0 || tick === 1 };
}

function powerUpSetup(flow) {
  const g = flow.game;
  const { x, y } = g.level.start;
  const rows = g.level.rows.slice();
  for (let j = y - 2; j <= y + 2; j++) rows[j] = rows[j].slice(0, x - 2) + '.'.repeat(13) + rows[j].slice(x + 11);
  g.level = { ...g.level, rows };
  g.hives = [];
  g.hunters = [{ x: x + 1, y, wait: 1000 }];
  g.player = { x, y, facing: 2, moveWait: 0 };
}

function powerUpScenarioSetup(flow, scenario) {
  powerUpSetup(flow);
  const g = flow.game;
  const { x, y } = g.player;
  switch (scenario) {
    case 'waveHunter':
      g.hunters.push({ x: x + 4, y, wait: 1000 });
      break;
    case 'waveHive':
    case 'clearWithGun':
      g.hives.push({ x: x + 4, y, hp: scenario === 'waveHive' ? 2 : 1 });
      break;
    case 'waveProjectile':
      g.hunters.push({ x: x + 10, y, wait: 2000, mood: 'chase', kind: 'shooter', id: 1, cool: 0 });
      break;
    case 'gunLostWithLife':
      g.hunters.push({ x: x + 1, y: y + 1, wait: 1000 });
      break;
    case 'secondPickup':
      g.hunters.push({ x: x + 3, y, wait: 1000 });
      break;
  }
}

function powerUpScenarioInput(scenario, tick) {
  return {
    dx: Number((tick === 1 && scenario !== 'dropExpired') || (scenario === 'secondPickup' && (tick === 3 || tick === 5))),
    dy: Number((scenario === 'gunLostWithLife' && tick === 3) || (scenario === 'waveProjectile' && tick === 5)),
    fire: tick === 0 || (tick === 1 && scenario !== 'dropExpired' && scenario !== 'gunLostWithLife'),
  };
}

// What the S1 file hashed is the game without the keys a later stage added. A key removed here is
// first checked: it must be absent or hold the value the comparison names. Every other key keeps its place.
function projected(game, drop) {
  const out = {};
  for (const key of Object.keys(game)) {
    if (!drop.includes(key)) out[key] = game[key];
  }
  return out;
}

const REPRODUCE_S1 = { tuning: { shooterPercent: 0, dropPercent: 0 }, drop: ['bolts', 'powerUps', 'gun', 'tuning'] };
const REPRODUCE_S2 = { tuning: { dropPercent: 0 }, drop: ['powerUps', 'gun', 'tuning'] };

function assertReproducible(flow, reproduce, where) {
  const g = flow.game;
  assert.deepEqual(g.tuning, reproduce.tuning, where + ': tuning holds the override on every game');
  assert.ok(g.powerUps === undefined || (Array.isArray(g.powerUps) && g.powerUps.length === 0), where + ': powerUps stay empty');
  assert.ok(g.gun === undefined || g.gun === 0, where + ': gun stays at zero');
  for (const shot of g.shots) {
    for (const key of ['wave', 'part']) assert.ok(!Object.hasOwn(shot, key), where + ': no shot has a ' + key);
  }
  for (const event of ['powerUp', 'powerUpTaken', 'powerUpEnd']) {
    assert.ok(!flow.events.includes(event), where + ': no ' + event + ' event');
  }
  if (reproduce.tuning.shooterPercent === 0) {
    assert.ok(g.bolts === undefined || (Array.isArray(g.bolts) && g.bolts.length === 0), where + ': bolts stay empty');
    for (const h of g.hunters) {
      for (const key of ['kind', 'id', 'cool']) assert.ok(!Object.hasOwn(h, key), where + ': no hunter has a ' + key);
    }
    assert.ok(!flow.events.includes('shooterFire'), where + ': no shooterFire event');
  }
}

// What the projectiles did in the tick the flow just took, from the game's own step and events, never from the
// digests. `start` is a copy of the state the tick began from. The same input is stepped on two more copies, each
// changed in one way, so the game's own rules decide each answer.
// A hit: a projectile entered the player's cell. A projectile and a hunter are the only two sources of a lost life, so
// the copy without hunters loses a life exactly when a projectile hit. A hunter contact that clears a distant
// projectile on respawn loses a life in the real tick, but not in that copy.
// A cancellation: a shot and a projectile were removed together. In the copy without the shots in flight (and
// without a new one) the projectile is still there. A projectile that left the level on a wall, or was cleared by a
// respawn or by the end of a level, is gone from that copy too (a level end is excluded by its event).
function reachOf(game, start, step, before, flow) {
  const g = flow.game;
  const found = { hit: false, cancel: false };
  if (g !== before.game || g.tick !== before.tick + 1) return found;
  const input = { dx: step.dx, dy: step.dy, fire: step.fire };
  const hunterless = structuredClone(start);
  hunterless.hunters = [];
  game.step(hunterless, input);
  found.hit = flow.events.includes('lifeLost') && hunterless.events.includes('lifeLost');
  const shotless = structuredClone(start);
  shotless.shots = [];
  game.step(shotless, { dx: step.dx, dy: step.dy, fire: false });
  const left = (Array.isArray(g.bolts) ? g.bolts.length : 0);
  found.cancel = shotless.bolts.length > left && !flow.events.includes('levelClear');
  return found;
}

// A fresh lane or drop can disappear before flowStep returns. Observe actual
// insertions and pickups during the tick without changing the saved state.
function stepObservingPowerUps(game, flow, input) {
  const g = flow.game;
  const { tick, shots, powerUps } = g;
  const knownDrops = new Set(powerUps);
  const expiring = powerUps.filter((drop) => drop.left === 1);
  const lanes = shots.filter((shot) => shot.wave !== undefined);
  const fresh = [];
  let ordinaryFired = false;
  let drop = 0;
  let pickup = 0;
  const observedDrops = new Proxy(powerUps, {
    set(list, key, value) {
      if (g.tick === tick && value?.left === api.RULES.powerUpTicks && !knownDrops.has(value)) {
        knownDrops.add(value);
        drop += 1;
      }
      return Reflect.set(list, key, value);
    },
  });
  Object.defineProperty(powerUps, 'splice', { configurable: true, value(index, count) {
    const removed = Array.prototype.splice.call(this, index, count);
    if (g.tick === tick && removed.some((p) => p.x === g.player.x && p.y === g.player.y)) pickup += 1;
    return removed;
  } });
  Object.defineProperty(shots, 'push', { configurable: true, value(...added) {
    if (g.tick === tick) {
      fresh.push(...added.filter((shot) => shot.wave === tick));
      ordinaryFired ||= added.some((shot) => shot.wave === undefined);
    }
    return Array.prototype.push.apply(this, added);
  } });
  g.powerUps = observedDrops;
  try {
    game.flowStep(flow, input);
  } finally {
    if (g.powerUps === observedDrops) g.powerUps = powerUps;
    delete powerUps.splice;
    delete shots.push;
  }
  return { drop, pickup, fresh, lanes, ordinaryFired, expired: expiring.filter((p) => p.left === 0).length };
}

function emptyScenarioReach() {
  return { waveHunter: 0, waveHive: 0, waveProjectile: 0, dropExpired: 0, gunLostWithLife: 0, secondPickup: 0, clearWithGun: 0 };
}

function countScenarioReach(counts, observed, before, g, cancelled) {
  const active = observed.pickup ? api.RULES.gunTicks : before.gun;
  counts.dropExpired += observed.expired;
  if (before.gun > 0 && g.gun === api.RULES.gunTicks - 1) counts.secondPickup += observed.pickup;
  if (active > 0 && g.gun === 0 && g.lives < before.lives) counts.gunLostWithLife += 1;
  if (active > 1 && g.level.number > before.level && g.gun === active - 1) counts.clearWithGun += 1;

  // These target scripts spend the ordinary shot on the first drop. Compare
  // actual targets only on ticks where the sole shots in play were wave lanes.
  const spent = observed.lanes.concat(observed.fresh).some((lane) => !g.shots.includes(lane));
  if (!before.onlyWaves || observed.ordinaryFired || !spent || g.lives < before.lives) return;
  if (g.events.includes('kill') && before.hunters.some((hunter) => !g.hunters.includes(hunter))) counts.waveHunter += 1;
  if (before.hives.some(([hive, hp]) => hive.hp < hp)) counts.waveHive += 1;
  if (cancelled) counts.waveProjectile += 1;
}

// Runs the flow up to the tick limit, counting only steps taken while playing.
// Returns a digest checkpoint every CHECK game ticks.
function digests(game, { seed, skill, scenario }, input, tickLimit, reproduce) {
  const flow = game.createFlow(seed);
  flow.settings.skill = skill;
  let chain = '';
  const marks = [];
  const seen = {};
  const tuned = new WeakSet();
  let ticks = 0;
  let setUp = scenario === 'plain';
  let maxLevel = 1;
  const reach = { shooterFire: 0, hit: 0, cancel: 0 };
  const powerUpReach = { drop: 0, pickup: 0, wave: 0 };
  const scenarioReach = emptyScenarioReach();
  const powerUpScenario = Object.hasOwn(scenarioReach, scenario);
  for (let i = 0; ticks < tickLimit && i < STEPS * 3; i++) {
    let step;
    if (flow.mode === 'title') step = { enter: true };
    else if (flow.mode === 'entry') step = i % 2 === 0 ? { typed: ['A', 'B'] } : { enter: true };
    else if (flow.mode === 'gameover') step = { enter: true };
    else if (!setUp) {
      if (scenario === 'hive') hiveSetup(flow);
      else if (scenario === 'shooter') shooterSetup(flow);
      else if (powerUpScenario) powerUpScenarioSetup(flow, scenario);
      else powerUpSetup(flow);
      setUp = true;
      if (scenario === 'hive') step = { dx: 0, dy: 0, fire: true };
      else if (scenario === 'shooter') step = shooterInput(0);
      else if (powerUpScenario) step = powerUpScenarioInput(scenario, 0);
      else step = powerUpInput(0);
    } else if (scenario === 'hive' && ticks < 60) step = { dx: 0, dy: 0, fire: true };
    else if (scenario === 'shooter') step = shooterInput(ticks);
    else if (scenario === 'power-up') step = powerUpInput(ticks);
    else if (powerUpScenario) step = powerUpScenarioInput(scenario, ticks);
    else step = input(i);
    const playing = flow.mode === 'playing';
    const g = flow.game;
    const before = playing && g !== null ? { game: g, tick: g.tick, gun: g.gun } : null;
    if (before !== null && powerUpScenario) Object.assign(before, {
      lives: g.lives, level: g.level.number, onlyWaves: g.shots.every((shot) => shot.wave !== undefined),
      hunters: g.hunters.slice(), hives: g.hives.map((hive) => [hive, hive.hp]),
    });
    // A tick that starts with a projectile in flight is replayed on copies (see reachOf).
    const start = before !== null && Array.isArray(flow.game.bolts) && flow.game.bolts.length > 0 ? structuredClone(flow.game) : null;
    let observed = null;
    if (before !== null && !reproduce && Array.isArray(g.powerUps)) observed = stepObservingPowerUps(game, flow, step);
    else game.flowStep(flow, step);
    if (reproduce && flow.game !== null && !tuned.has(flow.game)) {
      flow.game.tuning = Object.assign({}, reproduce.tuning);
      tuned.add(flow.game);
    }
    for (const e of flow.events) seen[e] = (seen[e] || 0) + 1;
    if (flow.game !== null) maxLevel = Math.max(maxLevel, flow.game.level.number);
    if (reproduce && flow.game !== null) assertReproducible(flow, reproduce, 'step ' + i);
    let cancelled = false;
    if (before !== null && flow.game !== null) {
      if (flow.events.includes('shooterFire')) reach.shooterFire += 1;
      if (start !== null) {
        const found = reachOf(game, start, step, before, flow);
        if (found.hit) reach.hit += 1;
        if (found.cancel) reach.cancel += 1;
        cancelled = found.cancel;
      }
    }
    if (observed !== null && flow.game === before.game && g.tick === before.tick + 1) {
      powerUpReach.drop += observed.drop;
      powerUpReach.pickup += observed.pickup;
      if (flow.events.includes('fire') && (before.gun > 0 || observed.pickup > 0) && observed.fresh.length > 0) powerUpReach.wave += 1;
      if (powerUpScenario) countScenarioReach(scenarioReach, observed, before, g, cancelled);
    }
    const json = JSON.stringify([flow.mode, flow.game !== null && reproduce ? projected(flow.game, reproduce.drop) : flow.game, flow.rng]);
    chain = crypto.createHash('sha256').update(chain + json).digest('hex');
    if (playing) {
      ticks += 1;
      if (ticks % CHECK === 0) marks.push(chain.slice(0, 16));
    }
  }
  return { marks: marks, ticks: ticks, events: seen, level: maxLevel, reach: reach, powerUpReach: powerUpReach, scenarioReach: scenarioReach };
}

const RUNS = [];
for (const seed of SEEDS) for (const skill of SKILLS) RUNS.push({ key: seed + '/' + skill, seed: seed, skill: skill, scenario: 'plain' });
for (const skill of SKILLS) RUNS.push({ key: 'hive:7/' + skill, seed: 7, skill: skill, scenario: 'hive' });
// The runs S2 adds. They have shooters, so they are included for S2 and S3.
const SCENARIO_RUNS = SKILLS.map((skill) => ({ key: 'shooter:11/' + skill, seed: 11, skill: skill, scenario: 'shooter' }));
const POWER_UP_RUNS = [2, 59, 8].map((seed, skill) => ({ key: 'power-up:' + seed + '/' + skill, seed, skill, scenario: 'power-up' }));
// Seed 2 rolls a drop on the first hunter. Seed 3 also rolls a drop on the
// second hunter, so both pickups use the unmodified EASY drop share.
const POWER_UP_SCENARIOS = Object.keys(emptyScenarioReach()).map((scenario) => {
  const seed = scenario === 'secondPickup' ? 3 : 2;
  return { key: scenario + ':' + seed + '/0', seed, skill: 0, scenario };
});

const INPUT_PIN = {
  "1/0": "6803b8b290d6ea34defc350bb55026e4d84ec44c104c43bab584956842b54870",
  "1/1": "1e810ca70c8b8e567d13f673c89384c6b71c0dead67c89227b78fadabf82c036",
  "1/2": "88eadda81da47226f58613c8da27bf9be4987c5933d3075f59f43147f80e14e1",
  "20261127/0": "2522455be28918bdd8c26562770dca59c7a7b3002bc967276ab97d6576f8ddde",
  "20261127/1": "23ff5f2947a7345557378991a279c0d4722d4039c72239e7e736a2503cebeacc",
  "20261127/2": "fd24b41d49f6dd16bfe332b1110b8b9e05b492c0d38cd42df877002c0244b2f9",
  "4242/0": "0fbd55f894d4c3feef6307653dc883c743af87124d1e39a75921fba807da3aa4",
  "4242/1": "ac9c7b6c7e63f0a89473521b4a3ff7cb0f31bb954d0f60145068098fb687735f",
  "4242/2": "a4437dd7a4fb81b36a8e973fa3f636e8c2cbbd09aa219cd6b7d432ffe3021565",
  "hive:7/0": "c893472be63ab6f2597644df1fe6d3715e4fdc1fd2955a3628e2a5fd54d20876",
  "hive:7/1": "8bef4a9f71590a760c4c0572f7d2f528d1c267c5eb4761f30461e144e1973d00",
  "hive:7/2": "952d44d7689eaf9bef765fb86f4e4afb093f002c03537ee5111888e79176df2d"
};

// Added in S2 for the shooter run; INPUT_PIN above is as S1 recorded it.
const SCENARIO_INPUT_PIN = {
  'shooter:11/0': '39da28d24f07b475ce655115bffbdc350290e7599ab16c95556d352c4bcbe31b',
  'shooter:11/1': '39da28d24f07b475ce655115bffbdc350290e7599ab16c95556d352c4bcbe31b',
  'shooter:11/2': '39da28d24f07b475ce655115bffbdc350290e7599ab16c95556d352c4bcbe31b'
};

const POWER_UP_INPUT_PIN = '9f67ff9dba6b762f9ffcf9c4677123455e348ae5499327354fd347761ff18539';

const POWER_UP_SCENARIO_INPUT_PIN = {
  'waveHunter:2/0': '9f67ff9dba6b762f9ffcf9c4677123455e348ae5499327354fd347761ff18539',
  'waveHive:2/0': '9f67ff9dba6b762f9ffcf9c4677123455e348ae5499327354fd347761ff18539',
  'waveProjectile:2/0': '05faf8907644e73282a286c591db92c10e8172764f9868e23fd54e41093730b1',
  'dropExpired:2/0': '88252c84a03aedc71032d7209c0af4f7eab641f432f35cf4de236c5e35515295',
  'gunLostWithLife:2/0': '96b11d347dba2efd0295fdd8e009daabbd7e07c05281e4de469afa3bf9d90f27',
  'secondPickup:3/0': '3b701f3120e8381241714fd9504ec03eb04d54edf6cc69b3bdd205a240ba372c',
  'clearWithGun:2/0': '9f67ff9dba6b762f9ffcf9c4677123455e348ae5499327354fd347761ff18539',
};

// Re-recorded for v0.5.0 item 19 (D-16), wall sliding, the only change to the simulation: in the plain and hive runs
// of EXPECTED_S1, S2 and S3 (12 of each) a refused diagonal now slides, first before tick 250, so every checkpoint
// differs. The shooter and power-up runs never slide and keep their marks. With the two slide lines of
// playerStepFor removed, the marks recorded before this change are reproduced.
const EXPECTED_S1 = {
  '1/0': ['5bc6ca875501eb8e', '32fba43f4af0050f', '205d13034cb9f46b', '05bfb912438a56a2', '4718d7387de22bac', '586b2e639849e36b', 'ca4c1070b6473a32', 'cdf33d070fd01cce'],
  '1/1': ['4f9444700cc92e62', '00a9a27b76be9d34', 'ae9fa67b015fe525', '67b665e34e1c13fa', '063c63dbaf2d3464', '1c589b95a1117441', '5a1e7916dd203b1e', '2646c41689359293'],
  '1/2': ['713501d096fcf925', '3aead5bc9020a6a6', '16329ad389a4ce65', '97c25a4b40676ea7', '4319ff90d545032a', 'ad28f1f698841316', '019dfc7e71384378', 'c90da598b1759a7d'],
  '20261127/0': ['e812e651d3f7e79b', '0b6e50f4bbda3817', 'e8b5852e57dd9dbd', '3296ee87b1d81f4a', '91c43c1ccc3f96d0', '4813c33e082d7bbf', 'f9fa2d54574135bc', '07dcbcf12e56e557'],
  '20261127/1': ['984c88b7ae15ad8f', '2fa161c0253b5bb9', 'd9b3ef4e177a4176', '402ba85aa1c3dda7', 'e0de417805915f5d', 'd7978291d96c762d', 'fb163a5fc52037e3', 'c756fc4659221101'],
  '20261127/2': ['321b3f11dffd4004', '5b84cbfae1210b39', '20b9084514757ac2', '3ee47a9ad9b1530c', '276f09097bd51950', 'aa51c6300f1344a1', '3e50a6a51ca44c4d', '46d91d318467e92f'],
  '4242/0': ['cd7f758a394a8a13', 'b6d3131b6bdac292', '445dc37741edf537', 'a9dc6ac2b682885e', '5b7349a09e4aae96', '7edb7f95a6b0ff93', '807422d47daa006c', 'a8659f076b9c6d59'],
  '4242/1': ['6c58b703f385bf03', '4d1a18e07571096b', '5da876ec9719ca0e', '5a7084f312230914', 'af0dbd996aea5b08', '80f81438c6e51c56', 'c26b4c3aed8f3540', '1b9d69cd1709722f'],
  '4242/2': ['f6547aeecf707c06', '70813fb16d71d582', 'ac2c2b4a23a171ce', '6efa36f8d18e63db', 'c51959ffb970e138', '03b6d54f27d168dd', '534f94014e77228f', '4408aafcf603e903'],
  'hive:7/0': ['4edbdf8d882a4815', '3ed230f7f91261bc', '32fef25517572140', 'c357537f8e97f254', '9b9b0214e0a2b7e3', 'a597e9f8fe533fec', '03fc78a8f4cee5a4', '0b29a950a6e1abf0'],
  'hive:7/1': ['002ea67873debf09', '57ef42b5ab5a4814', '0d44522ffdb08802', '439bbc2973378aea', '0bb2afb4f253da32', '2f13d4c0da711187', '6ab343757a74b369', '7d37b5cc197621e8'],
  'hive:7/2': ['7060f37a956eaa0d', '11b588ee3f397ddc', 'a89884c62a1ccbb6', '033a361515b0519f', '49bcd9e38fcc0131', 'b16340c186c38844', 'e9ad0c9ce42ba1a7', '9330564225710ea7'],
};

// Recorded at the end of S2 (KIPES_RECORD=1 node test/characterization.test.js), the real shooter shares.
const EXPECTED_S2 = {
  '1/0': ['71fb332015004798', '8105fcd89256093c', '275e445ceb48f3b1', '3666757ae18e6786', '1a101b648229c7ee', 'e66bbe3fe42fb3eb', '6898696efcb1abe2', '504ef83cd9c6b155'],
  '1/1': ['ae179c6fe0abbcda', '5eb06a2124e5c8b5', '3c8c5c33437373b4', '96bcefc74f507915', 'c88d40b55ece9184', '4e805bd71481ebed', '4c0cbcaa7fca07db', 'd423e93d3d32c835'],
  '1/2': ['ba717b9572a4f2b7', 'f856a2ed5b40f2ee', '8b43bc17ecf76007', '268d244befc7792f', '262e96de2dd86472', '29e25511326508f1', '3f9662ed098f76ca', 'b6df3692d14f6166'],
  '20261127/0': ['cf581e78c7989654', '0935ad1a7299391b', '5906abe14fee5c47', '0c15ffd22712cabd', '11bfa1547d59ecae', 'ba6e017d767a8fa8', '4f04e56ed70efbcc', 'f835ffa6e8fde65f'],
  '20261127/1': ['fba9e47bd491a568', '0b8111c89a9e0f58', 'f1bc13add274466b', '63fa4129e349163c', 'ff0e45fb48b47a0d', '0b7d0185763f67eb', '61c4b4b1c7e70cbf', '5fda3caaffc41999'],
  '20261127/2': ['f311d600d46c91eb', '992c72c8e96e9932', '5354d33c1a5f9258', 'c19b86a70b9ab668', 'e29fc49c17812970', '5461b04f40efbc1b', 'c0cf06d375beb955', '32276160952477f0'],
  '4242/0': ['cff5f8f18c82fa09', 'eb9f4c9d00248f07', '4e3451cbde773097', 'fa205fc70f086a2a', 'a083e79273bdece4', '612c39da1bd5bf4b', 'c31e340adcd9f1ff', 'ce84b0c21c6a228e'],
  '4242/1': ['8b2512693b377c11', '4f4f3afe3ba187a6', '06954d1c15d654ea', '907462217777f6a2', 'a6ba2bc543d08a3d', 'fbb6d55b5ba76351', 'ac1c3dfa5601b1d6', 'fc9d70e4f0f00c50'],
  '4242/2': ['a439a56caeaa4d88', '7e28c2053fb41cce', '53aab352cb9bc9b1', 'c8d02aa26cc38a33', 'a1dda713383b03cf', '093f8565ec78ba17', 'd3e9358b2faa5aec', '5b58d45a212ed644'],
  'hive:7/0': ['ce4f9c88987a2a81', 'e8efe07ff8dfad38', 'db32b98830fd2808', '75b0c7aca7144dbf', 'a6f9543776de3072', '6b7828a7ba7b5871', '7d6242de0ae83429', 'd93d5a248dc244ed'],
  'hive:7/1': ['9e07d8496f2868d4', '75f3823e3778ca76', 'adf38b1e72cf1b57', 'f6368df8aef8f7d4', '2491deb37ab9863e', '69b5f04984f50b8a', '111e93159a8195fb', '8b498a5e474f16c6'],
  'hive:7/2': ['a0ca8e509581100f', '67940247c3ab2885', '29d1448928c8750f', '0152a1f0e5efc24f', '51c6255adb2b4ad5', 'cdd4c9922a584cb6', 'f1392682945df785', 'a8a54c8f410f64a6'],
  'shooter:11/0': ['eb95555dfba6ee4d', 'c8462ec77feece3f', '9c8b3c6957d29b5d', 'a851216a764f3c34', 'c88fa407e6e7ee4c', '42b48590a553075e', 'b9fe5d9e5e3dac58', '1a0cffe854ad3c4f'],
  'shooter:11/1': ['7e8f22a8470a7844', '1e7a7617d8b64478', '5bcb637ca3adb537', 'a5d1b73676899903', '62556c35222fbaa5', '56797f1a7e392d16', '06148ac5311606b1', 'c272a5da95976646'],
  'shooter:11/2': ['b2ec0e19d0e5857d', '3ca32d905cc3e524', 'cdfa347315444e77', '779a8fa64107d084', 'a4b84d0e25c52b3d', '60e163ced30aeb79', '98d49c6508c3fcd3', 'd361b9b031adea4f']
};

// Recorded after S3 simulation was complete, with both shares at their game values.
const EXPECTED_S3 = {
  '1/0': ['5ec592b8ff10730d', '94cadae4dabaf9fd', 'b11cc793f8731db2', '996faa94bbc52ed0', '462a7cd58485f149', '9f5e5f0b32483eab', '605b7e13a545d8d1', '0fdd9e506d62f585'],
  '1/1': ['a38e0ba845b8273b', '73f7b51d85854002', '0e0a2a7e3b9a2acc', '27ae32353634319c', '6aabaf1140073298', '491defcb78b0501a', 'dae955e4164112ad', '50a4777a4efbfa21'],
  '1/2': ['098d14a5deede8d3', '7736bd67173bb376', '518f6583d2ac10a6', '346d625a232eb1d3', '74cc521dd1fcfae3', 'ee42771d564ab32f', '7adb69b42491813d', '4073584198d9f3ef'],
  '20261127/0': ['3b90f0b3805e64a6', '12aec9347bc04618', 'af8f5e576363e830', '8884d1391b11a2a9', '8b13876c889ff3d3', '418d6748c66387cb', '2c45b4de5b41a022', 'addf6562f215ef49'],
  '20261127/1': ['f5cd3b70b8cd800d', '1678d044aba1b0b4', '7b694b045efa78df', '0ede9e06ee0057a1', '84d3369dab6d2992', 'fcba082395c3882e', '380dfba55de28c0f', 'efeb965b38adee04'],
  '20261127/2': ['0132e0bcd37a771d', 'db575ce7a7a9673e', '8949e3201e40840b', '78126760e942f8da', '26c204046a095b08', '29487375085a13f8', '3622ba1422bb28c2', '3202b42596a6165a'],
  '4242/0': ['3cb1455e42ab8bff', 'c43709892268356d', '409cc71d2704774e', 'dc78190e61028254', '53ec08f0e3e9007f', 'bd7a41fd12e012fc', 'f1361d96d636b792', '73e58b0b7551b00c'],
  '4242/1': ['e572823bee0b30b6', 'f6f796920d563e71', '6453ca1f8d0555f1', '4cd3ed13abf9c00f', '116223dea4b85dac', 'bb8ff49b11660f21', '009dc6898ead074f', '15f1a72e5ccd8855'],
  '4242/2': ['95d6ec0845b4e863', 'bdf5b145ce83e195', 'f514ff740834057b', '5f2458fb9872cdca', 'b5394cfdd818505b', '0ae4d66ffc971d09', '0147201a9d9750fd', 'e01646b3df343012'],
  'hive:7/0': ['8bdd5e0b30fb734b', '9161533e07932be1', '572db4c8b00e05b2', 'eb798d07acd53c98', '6448dd03f424dd94', '28d73f0aece4a0b0', '944307eb03b8b39c', '6345b68bc831bc68'],
  'hive:7/1': ['0a67c6c397bcebc6', 'b3aa76f28e7abe92', '3ec70590b46c5c01', 'd7456e3cfb31f284', 'cd7243b1be69fee0', 'b77ddb4b4467041b', '6e66ef4e7d3f8a98', 'ce09e6bc5d3ac865'],
  'hive:7/2': ['7fda3f5843f98290', '018d9c416d1cd7e2', 'e696aa1624361de8', '923bfcbc563550de', 'f0f14edbf1a239cc', '96e008d05637f95d', '3c109ec3876f2a67', '5ab2f3fb592a1352'],
  'shooter:11/0': ['61b331da306e33d2', 'e99098ca936ff3fa', '48d924ea941f8efa', '0f1e80f7743e477b', 'e35acf05f2d8f517', 'b5b69d9929ea3973', '99d7cc5477c73d9e', '9de8d4545fd1483b'],
  'shooter:11/1': ['544ec04938be728b', 'd0ca60bf7f052bdb', '90524a85490a8ea7', 'c66a32a88712bac4', 'd8e981d4bdb676f2', 'e6e8e7b884a7b77b', '03f11fb8273b1d91', 'f7f3d5dce40b87a2'],
  'shooter:11/2': ['21d15390350921fb', 'b041f691e95d8b68', 'db4340ba6dd10025', 'ee988204c6da32c5', 'b09e36910246e3cc', '34bfa174b5327a1f', '578aa75e8020f497', 'db73125d7016f8b3'],
  'power-up:2/0': ['a9b6c6bb24078d4c', '08f2d7a92be906b7', '8dd78a7accbe090e', 'fec3a1f65e571647', 'ed1ad97c5b684354', '3e2092bc001612f1', '0c2428b56ba41e62', 'd47281817c2959fd'],
  'power-up:59/1': ['120bba392857e09b', 'f16a05ec12d64e2d', '016e20fe13de0aa4', '25a58512b3f521c4', '6c948b364de0de1e', '0c6bb83b29858545', '11e75c6bfb583d51', '92b1c59aeb9937b5'],
  'power-up:8/2': ['bad13832cb0be3bb', '6620bd7fc273cc39', '28605c84c2742818', '115dbc55dde12341', 'c33e7bee6f79df72', 'df533e2607fd5aeb', '8222fb20bd6b08b8', '691a6f2857952d40'],
  'waveHunter:2/0': ['0eb982e3c8471ff4', '52cd8f9743028350', '0d8c27d9ab2fba77', '52a4daf0cd4c6079', 'ca26e794b5d83561', 'adedff44cd12c45e', '75f9e3bd2c07c9eb', 'f6cb966e50fb6a78'],
  'waveHive:2/0': ['5d0abbd9fcb58aa6', 'b6945451c7a53771', 'ccef83713c22fa87', 'f771db0b2c2feb51', '3c88946fadefc24e', 'b1c6c5cfe011eb63', '4bce0dbceba505b4', '211714f9a0c1a416'],
  'waveProjectile:2/0': ['3dad4d69abbab939', '2fba1102c2cf1f23', 'bce4cef3fcc4ae28', '354beb520edee688', 'c6677c60b597a142', 'e9676284fd56db22', 'ae31621b37ded8e5', '09b2087a63c53fae'],
  'dropExpired:2/0': ['ac2e1991c8873842', '052b1a0deedd9ce9', 'a51810272e3ca980', 'b2fc0613666d6623', '044627d6581168e9', '31330600a141b70f', 'c27906766a0bf04c', '64a4f08755e9d6d0'],
  'gunLostWithLife:2/0': ['e839f75077d80ab6', '827808b5c5d8cfbd', 'ed1ad146f22dfe45', 'e7472e6110cef16d', '03492c5f49b2f869', 'd38dfc81be0dde3b', '0cf7bb0a0bccc0f5', '7e1b0bf0f367ad20'],
  'secondPickup:3/0': ['19c327d1e82536c0', '457f45dbb7a904a2', '8d17aae61423464a', 'ed08b6ac00f3d964', 'b1a4b6cf8a811c0a', 'bd68447900738f15', '1a298eb729f0d649', '7258be4518b5ef4b'],
  'clearWithGun:2/0': ['6208ddb47c240419', 'cfb97eb2bb20a528', '071b0c88ff5d8609', '05ccb52be01a7798', '53e6d6dbaa5b9cbb', 'c20cdc1f433a04d7', '78a5d6b3123d5b75', '2ef07764a988939e'],
};

function checkedDigests(run, { inputScript = scripted, tickLimit = STEPS, reproduce = null, reach = null, powerUpReach = null } = {}) {
  const { key, seed, skill, scenario } = run;
  const scriptSeed = seed * 7 + skill;
  const input = inputScript(scriptSeed);
  const scenarioRun = Object.hasOwn(POWER_UP_SCENARIO_INPUT_PIN, key);
  let samples;
  let expectedPin;
  if (scenario === 'shooter') {
    samples = Array.from({ length: STEPS }, (_, i) => shooterInput(i));
    expectedPin = SCENARIO_INPUT_PIN[key];
  } else if (scenario === 'power-up') {
    samples = Array.from({ length: STEPS }, (_, i) => powerUpInput(i));
    expectedPin = POWER_UP_INPUT_PIN;
  } else if (scenarioRun) {
    samples = Array.from({ length: STEPS }, (_, i) => powerUpScenarioInput(scenario, i));
    expectedPin = POWER_UP_SCENARIO_INPUT_PIN[key];
  } else {
    samples = Array.from({ length: 6000 }, (_, i) => input(i));
    expectedPin = INPUT_PIN[key];
  }
  const pin = crypto.createHash('sha256').update(JSON.stringify(samples)).digest('hex');
  assert.equal(pin, expectedPin, key + ': the scripted input matches its pin');

  const got = digests(api, run, inputScript(scriptSeed), tickLimit, reproduce);
  if (reach !== null) for (const key of Object.keys(got.reach)) reach[key] += got.reach[key];
  if (powerUpReach !== null) for (const key of Object.keys(got.powerUpReach)) powerUpReach[key] += got.powerUpReach[key];
  assert.equal(got.ticks, 2000, key + ': exactly 2,000 game ticks ran');
  if (scenario === 'hive') {
    const { hiveHit, hiveDown, levelClear } = got.events;
    assert.ok(hiveHit > 0 && hiveDown > 0 && levelClear > 0 && got.level >= 2,
      key + ': the hive run hits and destroys a hive and clears a level: ' + JSON.stringify(got.events));
  }
  if (scenario === 'shooter') {
    assert.ok(got.reach.shooterFire > 0 && got.reach.hit > 0 && got.reach.cancel > 0, key + ': the shooter run fires, cancels and hits: ' + JSON.stringify(got.reach));
  }
  if (scenario === 'power-up') {
    assert.deepEqual(got.powerUpReach, { drop: 1, pickup: 1, wave: 1 }, key + ': the first shot creates a drop and the next step takes it and fires a wave');
  }
  if (scenarioRun) {
    const expected = { ...emptyScenarioReach(), [scenario]: 1 };
    if (scenario === 'clearWithGun') expected.waveHive = 1;
    if (scenario === 'secondPickup') expected.waveHunter = 1;
    assert.deepEqual(got.scenarioReach, expected, key + ': real power-up scenario reach');
    assert.deepEqual(got.powerUpReach, {
      drop: scenario === 'secondPickup' ? 2 : 1,
      pickup: scenario === 'secondPickup' ? 2 : Number(scenario !== 'dropExpired'),
      wave: Number(scenario !== 'dropExpired' && scenario !== 'gunLostWithLife'),
    }, key + ': drops, pickups and launches');
  }
  return got.marks;
}

function recordDigests(options) {
  const recorded = {};
  const reach = { shooterFire: 0, hit: 0, cancel: 0 };
  const powerUpReach = { drop: 0, pickup: 0, wave: 0 };
  const noShooters = options?.reproduce === REPRODUCE_S1;
  const runs = [...RUNS];
  if (!noShooters) runs.push(...SCENARIO_RUNS);
  if (!options?.reproduce) runs.push(...POWER_UP_RUNS, ...POWER_UP_SCENARIOS);
  for (const run of runs) recorded[run.key] = checkedDigests(run, { ...options, reach, powerUpReach });
  if (!noShooters) {
    // Keep the S2 features alive in both comparisons that include shooters.
    assert.ok(reach.shooterFire > 0, 'a shooter fired in some run: ' + JSON.stringify(reach));
    assert.ok(reach.hit > 0, 'a projectile hit the player in some run: ' + JSON.stringify(reach));
    assert.ok(reach.cancel > 0, 'a shot cancelled a projectile in some run: ' + JSON.stringify(reach));
  }
  if (!options?.reproduce) {
    for (const key of Object.keys(powerUpReach)) assert.ok(powerUpReach[key] > 0, 'reached ' + key + ' in some run: ' + JSON.stringify(powerUpReach));
  }
  const marks = Object.values(recorded).map((list) => list.join());
  assert.equal(new Set(marks).size, runs.length, 'the runs have distinct digests');
  return recorded;
}

if (process.env.KIPES_RECORD) {
  // Print only after assertions. Reproduce modes derive marks against the earlier literals.
  const mode = process.env.KIPES_RECORD;
  const reproduce = mode === 'reproduce' ? REPRODUCE_S1 : (mode === 'reproduce-s2' ? REPRODUCE_S2 : null);
  const marks = recordDigests({ reproduce });
  if (reproduce !== null) assert.deepEqual(marks, reproduce === REPRODUCE_S1 ? EXPECTED_S1 : EXPECTED_S2);
  console.log(JSON.stringify(marks, null, 2));
} else {
  for (const run of RUNS) {
    const scenario = run.scenario === 'hive' ? 'hive run, ' : '';
    const skill = api.SKILLS[run.skill].name;
    test('item 18 (S3 reproduces S1): ' + scenario + 'seed ' + run.seed + ', skill ' + skill + ' with both shares 0 equals the state recorded at the end of S1', () => {
      const expected = EXPECTED_S1[run.key];
      assert.ok(Array.isArray(expected) && expected.length === STEPS / CHECK, 'eight checkpoints recorded at S1');
      assert.deepEqual(checkedDigests(run, { reproduce: REPRODUCE_S1 }), expected);
    });
  }

  for (const run of RUNS.concat(SCENARIO_RUNS)) {
    const scenario = run.scenario === 'hive' ? 'hive run, ' : (run.scenario === 'shooter' ? 'shooter run, ' : '');
    const skill = api.SKILLS[run.skill].name;
    test('item 18 (S3 reproduces S2): ' + scenario + 'seed ' + run.seed + ', skill ' + skill + ' with the drop share 0 equals the state recorded at the end of S2', () => {
      const expected = EXPECTED_S2[run.key];
      assert.ok(Array.isArray(expected) && expected.length === STEPS / CHECK, 'eight checkpoints recorded at S2');
      assert.deepEqual(checkedDigests(run, { reproduce: REPRODUCE_S2 }), expected);
    });
  }

  test('item 18: recording rejects a changed input pin and a short run', () => {
    const extraFire = (seed) => {
      const input = scripted(seed);
      return (i) => {
        const sample = input(i);
        return i === 5999 ? { ...sample, fire: true } : sample;
      };
    };

    assert.throws(() => recordDigests({ inputScript: extraFire }), {
      code: 'ERR_ASSERTION',
      message: /^1\/0: the scripted input matches its pin/,
    });
    assert.throws(() => recordDigests({ tickLimit: 1999 }), {
      code: 'ERR_ASSERTION',
      message: /^1\/0: exactly 2,000 game ticks ran/,
    });
  });

  // A stand-in for the game API that changes what the flow leaves behind after each step.
  const tampered = (after) => Object.assign({}, api, {
    flowStep(flow, input) {
      api.flowStep(flow, input);
      if (flow.game !== null) after(flow);
      return flow;
    },
  });
  const reproduceWith = (after) => digests(tampered(after), RUNS[0], scripted(7), 40, REPRODUCE_S1);

  test('item 18: the reproduce run rejects a projectile, a shooter field and a shooterFire event', () => {
    assert.doesNotThrow(() => reproduceWith(() => {}));
    assert.throws(() => reproduceWith((flow) => { flow.game.bolts = [{ x: 1, y: 1, facing: 2, acc: 0, by: 1 }]; }), /bolts stay empty/);
    for (const key of ['kind', 'id', 'cool']) {
      assert.throws(() => reproduceWith((flow) => { flow.game.hunters = [{ x: 1, y: 1, [key]: 1 }]; }), new RegExp('no hunter has a ' + key));
    }
    assert.throws(() => reproduceWith((flow) => { flow.events.push('shooterFire'); }), /no shooterFire event/);
  });

  test('item 18: the reproduce run puts the tuning on every game the flow makes, and projects it away before hashing', () => {
    const plain = digests(api, RUNS[0], scripted(7), 300, REPRODUCE_S1).marks;
    let swapped = 0;
    const later = tampered((flow) => {
      if (flow.mode === 'playing' && swapped < 3 && flow.game.tick % 40 === 20) {
        flow.game = JSON.parse(JSON.stringify(flow.game));
        swapped += 1;
      }
    });
    const got = digests(later, RUNS[0], scripted(7), 300, REPRODUCE_S1);
    assert.ok(swapped > 0, 'a game object the harness has not seen was made');
    assert.deepEqual(got.marks, plain, 'the same digests: the tuning is not part of what is hashed');
    assert.notDeepEqual(digests(api, RUNS[0], scripted(7), 300, { ...REPRODUCE_S1, drop: ['bolts', 'powerUps', 'gun'] }).marks, plain, 'tuning left in the hashed state is a different digest');
  });

  test('item 18: both reproduce runs reject drops, an active gun, wave fields, power-up events and changed tuning', () => {
    for (const reproduce of [REPRODUCE_S1, REPRODUCE_S2]) {
      const replay = (after) => digests(tampered(after), RUNS[0], scripted(7), 40, reproduce);
      assert.throws(() => replay((f) => { f.game.powerUps = [{ x: 1, y: 1, left: 100 }]; }), /powerUps stay empty/);
      assert.throws(() => replay((f) => { f.game.gun = 1; }), /gun stays at zero/);
      for (const key of ['wave', 'part']) {
        assert.throws(() => replay((f) => { f.game.shots = [{ x: 1, y: 1, facing: 2, [key]: 0 }]; }), new RegExp('no shot has a ' + key));
      }
      for (const event of ['powerUp', 'powerUpTaken', 'powerUpEnd']) {
        assert.throws(() => replay((f) => { f.events.push(event); }), new RegExp('no ' + event + ' event'));
      }
      assert.throws(() => replay((f) => {
        if (f.game.tick === 1) f.game.tuning.dropPercent = 1;
      }), /tuning holds the override/);
    }
  });

  // F2: the reach counters, each on a one-tick fixture in a small open room (13 by 5, the player at 5,2, HARD).
  // The room is made by the stand-in's createFlow, so the tick is a real flow step of the real game.
  const idle = () => ({ dx: 0, dy: 0, fire: false });
  const fixtureDigests = (setup, input = idle, after = () => {}) => digests(Object.assign({}, tampered(after), {
    createFlow(seed) {
      const f = api.createFlow(seed);
      f.mode = 'playing';
      f.game = api.newGame(seed, 2);
      Object.assign(f.game, {
        level: { number: 1, w: 13, h: 5, rows: ['#############', '#...........#', '#...........#', '#...........#', '#############'], start: { x: 5, y: 2 } },
        player: { x: 5, y: 2, facing: 2, moveWait: 0 },
      });
      setup(f.game);
      return f;
    },
  }), { key: 'reach', seed: 1, skill: 2, scenario: 'plain' }, input, 1);
  const fixtureReach = (setup) => fixtureDigests(setup).reach;
  const aShot = (x, y, facing) => ({ x: x, y: y, facing: facing });
  const aBolt = (x, y, facing) => ({ x: x, y: y, facing: facing, by: 1, acc: 0 });
  const NONE = { shooterFire: 0, hit: 0, cancel: 0 };

  test('F2, item 18: a shot that meets a projectile counts one cancellation and no hit', () => {
    assert.deepEqual(fixtureReach((g) => { g.shots.push(aShot(7, 3, 2)); g.bolts.push(aBolt(9, 3, 6)); }), { shooterFire: 0, hit: 0, cancel: 1 });
  });

  test('F2, item 18: a shot and a projectile that both despawn on walls in one tick, on different rows, count no cancellation', () => {
    assert.deepEqual(fixtureReach((g) => { g.shots.push(aShot(11, 1, 2)); g.bolts.push(aBolt(1, 3, 6)); }), NONE);
  });

  test('F2, item 18: a projectile that enters the player\'s cell counts one hit and no cancellation', () => {
    assert.deepEqual(fixtureReach((g) => { g.bolts.push(aBolt(4, 2, 2)); }), { shooterFire: 0, hit: 1, cancel: 0 });
  });

  test('F2, item 18: a hunter contact that clears a distant projectile on respawn counts no hit and no cancellation', () => {
    const got = fixtureReach((g) => { g.hunters.push({ x: 5, y: 2, wait: 1000 }); g.bolts.push(aBolt(9, 3, 2)); });
    assert.deepEqual(got, NONE);
  });

  test('F2, item 18: a projectile that hits while a hunter touches the player in the same tick still counts one hit', () => {
    assert.deepEqual(fixtureReach((g) => { g.hunters.push({ x: 5, y: 2, wait: 1000 }); g.bolts.push(aBolt(4, 2, 2)); }), { shooterFire: 0, hit: 1, cancel: 0 });
  });

  test('item 18: a drop present, an expiring gun and an older wave do not count as a pickup or a fresh wave', () => {
    assert.deepEqual(fixtureDigests((g) => {
      g.powerUps.push({ x: 6, y: 2, left: 20 });
      g.gun = 1;
      g.shots.push({ ...aShot(6, 3, 2), wave: -1, part: 0 });
    }).powerUpReach, { drop: 0, pickup: 0, wave: 0 });
    assert.deepEqual(fixtureDigests((g) => {
      g.powerUps.push({ x: 6, y: 2, left: 1 });
    }, () => ({ dx: 1, dy: 0, fire: true })).powerUpReach, { drop: 0, pickup: 1, wave: 1 });
  });

  test('F2, item 18: a wave counts even when all three lanes spend at launch', () => {
    const got = fixtureDigests((g) => {
      g.gun = 449;
      g.hunters = [1, 2, 3].map((y) => ({ x: 6, y, wait: 1000 }));
    }, () => ({ dx: 0, dy: 0, fire: true }), (flow) => {
      assert.equal(flow.game.hunters.length, 0);
      assert.equal(flow.game.shots.length, 0);
      assert.ok(flow.events.includes('fire'));
    });
    assert.equal(got.powerUpReach.wave, 1);
  });

  test('F2, item 18: cue tags and a stray fresh marker do not count as power-up reach', () => {
    for (const gun of [0, 449]) {
      const got = fixtureDigests((g) => { g.gun = gun; }, idle, (flow) => {
        flow.events.push('powerUp', 'powerUpTaken', 'fire');
        flow.game.shots.push({ ...aShot(6, 3, 2), wave: flow.game.tick - 1, part: 0 });
      });
      assert.deepEqual(got.powerUpReach, { drop: 0, pickup: 0, wave: 0 });
    }
  });

  test('item 6: the digests tell seeds, skills and scripts apart', () => {
    assert.deepEqual(recordDigests(), EXPECTED_S3);
  });

  test('item 18: the zero-drop comparison keeps real shooters, projectile hits and cancellations', () => {
    assert.deepEqual(recordDigests({ reproduce: REPRODUCE_S2 }), EXPECTED_S2);
  });

  test('item 18: repeating a seed, skill and script gives the same digests', () => {
    const run = RUNS[0];
    assert.deepEqual(checkedDigests(run), checkedDigests(run));
  });
}
