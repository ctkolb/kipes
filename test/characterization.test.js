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

const EXPECTED_S1 = {
  '1/0': ['6c18db33cbf2aa9a', 'cf2446661e532fd0', '93b6c3e9604190af', 'c75da7c6e6d0a52d', '8eee0cd5e093345d', '52ae746f7e226064', '687246a08a46d310', '7a8b0018749be538'],
  '1/1': ['543c70159cd830b6', '75fb8d9d5b8be96e', '037f12b8e41e74ec', 'de11699087fb35d1', '2a1abf2cfb4eb257', '41e4b5301d4b9302', '4f72211b4b7a69b1', '6dbf27c17159675b'],
  '1/2': ['211256f2cd8314c5', '77fb8f53ad9c691d', '2000ee81a001c457', '0f9595dc4c601a09', '5aafceefef75a9c4', '3976fde5b76ae6a7', '99c28db15758ba80', 'de96a9ed7e4925a2'],
  '20261127/0': ['e48002f53559ebd3', 'f7a93f0b73d5cc66', 'd51cd262da29d598', 'd731bb801f881d10', '94f24d98485fe089', '003669aeb6740691', '4d3ae8f5dc9915b4', '0138d4638e0ecddb'],
  '20261127/1': ['4bc20c0934f30193', 'cd4fbfe9f54d857a', '54f09ddd48b04adc', 'f17c03c478851f58', '0c129edf46ec53c3', '147e12ab998ce053', '07c388edb91e24db', 'b1a0dc5cdb905fe8'],
  '20261127/2': ['9b123fbe3f0bcafd', 'bd4f31ae61ed9fad', 'dd5e1f01d9c328a2', '3870058f5c74e7fc', '9bb27f8fd0ad0227', '3450e9729772a2e0', '14b8e8617772d45f', 'a3f61aed2446cf6c'],
  '4242/0': ['60a779d7aeacfe20', '93da1ad7009a550a', 'a7e4ab6da4bbfb0a', '5ccc4d61f8f32783', '5bd3f43edb2f6ed8', 'f4460bbc347de762', 'f753803499866b68', '8001bbc8e37ee913'],
  '4242/1': ['a568a83abe5c2df8', 'dec27e6ca74c2182', '062f81852f845465', '16fe4a9ebfffd39a', '0055d606b801b046', '132e992f1042125d', '72e8e022cf3a5c18', 'fe820470363ecdf4'],
  '4242/2': ['5cbab7c31acd774a', 'fd358b16a24ea90d', '05c39f1073246fa0', '99e298bbb7abc169', '52f90e7773279bca', '70ba36047910f060', 'a8acfaa76f488faa', '5dfc47bd5873080b'],
  'hive:7/0': ['f4b36b794b187b6b', 'f45a059a9fae7926', 'fe2d78fe73befe25', 'e0e5e82d57810e10', '445f5d08792e4ed1', 'ac77ba05d350bf21', '2e8b79ec88762458', '0730208e3d3d1ee7'],
  'hive:7/1': ['5bace648e966c748', '9d00b0d786067e1b', 'd2f0058f955e549c', 'b8ebe12c60fb5a13', '670cbdc67dc0823c', '9d9d4b768686eeb6', '82ebc15174432ea1', 'ccafe58ac0b68e0a'],
  'hive:7/2': ['587aece257f9646b', '95fe6565fad18cac', '0166486fed65e888', '053b89f83dc4d191', '13406e8dd9b98efd', 'af8bfa2a595cd4bc', 'd2b0557d93c22afb', '2689952af42abbba'],
};

// Recorded at the end of S2 (KIPES_RECORD=1 node test/characterization.test.js), the real shooter shares.
const EXPECTED_S2 = {
  '1/0': ['42b19d8746d290e1', 'ea1cdec14adcb302', '1e09bfd969b89a92', 'f49df0a655cead35', '1e7d1d2d4c48f549', '9e02b96ae329729a', '8246411ab9103ba5', '3a81707105e9d190'],
  '1/1': ['43f18d19867cb677', '294733ea2a29069a', '89bf0e224dce80d6', '1c1afc98babddebc', '261b1391a3703620', '12f792508808c8d2', '3da9024e5a9a3b06', '31580c3c6f217cee'],
  '1/2': ['0c0212f6931b98f0', '688ce7b57ef763e3', '0e64d97247c03e36', '7b2e0a7ea72e9b59', '942781fe2d766a84', 'e62b5b45601184fd', 'a4b0842b2be9930f', 'df77859df09b2613'],
  '20261127/0': ['bec1ae7b4ed1a5ae', 'a22a0b1038aab948', '0932a49e4e064a3d', '0f12e189d0c6834a', '347bdb7387f737a1', 'de8a1bda3a6a9218', '692d69e14383c6aa', '06267f37e0e71b81'],
  '20261127/1': ['b547441ebd105383', '1f09984aed1063f2', '64d392fa4b20b2d2', 'c59cf786fe8abc76', '852135ffccef368d', 'eb4e447d671f46c5', 'c190bb797b237911', '65d77543bfc1102a'],
  '20261127/2': ['ee7832a2d7bbeab3', '555038f6a27c7401', 'f821a22a7ced3859', 'ad8d040dedb5e0e1', 'af2851400faff8aa', 'e4c42d2000b9ac99', '0572c935b30a1459', 'ec672c507e701931'],
  '4242/0': ['e14a6f76b672e1b4', 'ef87f09fef179925', '7264e3505b2def31', '6d49c6c2cfb557ea', '9978dad5171e984e', 'a9f02fd19dd907e3', '343e390a3005ae50', '24d9c541e6d6a1dd'],
  '4242/1': ['0faf7a4f2c6a61d3', 'f7f215848bf05ed7', '14537316762014a2', '279193cc8259aa73', '5f35cf65bc4acf10', 'cde692b86181139c', 'f21d5c123225caf3', '68fb735c756f1ad0'],
  '4242/2': ['5114547fe8c44c5a', 'c5f4ad98d5bc46e6', '29ead58cc0114275', '9010a31bf62831f8', '3628a14a8fb37a3a', 'd502c9e847afa7e3', 'dbd850178a8795f3', 'ccd0ea6b95c34301'],
  'hive:7/0': ['fce4f8e792d31686', '12e806c069ce9834', 'b7af377432dfb960', '6620aadc8bcca53c', 'ebcae3d3a742fdd5', '58599f1354e36899', '1da7a7f0df6b2a5b', 'dc6d6570e3d50cb0'],
  'hive:7/1': ['ddf03bc3887b9f4d', '13d8473c8c90aff9', '543ae75d47dd0a7a', '805a505754f754e6', 'a6b2824588310afe', 'fb7494e9a7c3b3b0', '694613db875b4bab', 'df42710b3180ce37'],
  'hive:7/2': ['c1f41ab3c9f268d6', 'b28da492009323d3', '1fa468e526a74e0c', 'af0d73d3cc0ac194', 'fe7b9823ee4f2575', '2302ddee8e3e8f81', '5d11b25fe9761fef', 'afd775e73de7b0e3'],
  'shooter:11/0': ['eb95555dfba6ee4d', 'c8462ec77feece3f', '9c8b3c6957d29b5d', 'a851216a764f3c34', 'c88fa407e6e7ee4c', '42b48590a553075e', 'b9fe5d9e5e3dac58', '1a0cffe854ad3c4f'],
  'shooter:11/1': ['7e8f22a8470a7844', '1e7a7617d8b64478', '5bcb637ca3adb537', 'a5d1b73676899903', '62556c35222fbaa5', '56797f1a7e392d16', '06148ac5311606b1', 'c272a5da95976646'],
  'shooter:11/2': ['b2ec0e19d0e5857d', '3ca32d905cc3e524', 'cdfa347315444e77', '779a8fa64107d084', 'a4b84d0e25c52b3d', '60e163ced30aeb79', '98d49c6508c3fcd3', 'd361b9b031adea4f']
};

// Recorded after S3 simulation was complete, with both shares at their game values.
const EXPECTED_S3 = {
  '1/0': ['64c98aab2406d274', '480a7f4292b749e1', '1d976be62125e8e8', 'e4c18976ef032eb9', 'ba55ce3f59cdf0db', 'cb639e7b330bb3e1', 'fd029c279e4217a7', 'da592f67ff2db251'],
  '1/1': ['37f61bee97332ea2', 'd3a66175b941d84b', 'fca012d62569e9ec', '696998d781e09089', 'bdbc9c36306898ef', '4c73d48914b7d9bf', '2fba5a67d6a4a135', 'e2d4a02aaae15d0d'],
  '1/2': ['5edf9b5341746670', 'af92d5fdcf736462', '718a553a31a4fd88', '289e1698ed5c3c89', '22a58021933b33ec', '689c80af3e6d34a3', '1550923579d1498a', '786abcffc70afdf5'],
  '20261127/0': ['864229f754fa5a0d', '08018beccc25dd65', '9e7245dea8975f00', 'bcb4c14607d3327b', '16a5a937adb0b569', '1a39caa94bb46dac', '578d4fd9a00aaa20', 'b638a03a20d7dfb6'],
  '20261127/1': ['e8c3587802a881e0', '26109368ecc7999d', '13b44397f64a2cc9', '3d8217707bbacd9c', 'e6083bb26780e6c1', '04617a96942ffe1f', 'd5a07dabd46c0f32', '35c72eceeffb6b14'],
  '20261127/2': ['1613475b84ae7050', 'eb56bd586779492e', 'befd4f555836eaa2', 'b932d1e3be422669', '6a978b60724c1842', '5aac44e4d8190972', 'bd8eedadc99148d5', '9768eca0f6836dc9'],
  '4242/0': ['0999fd1c24d2da6b', '24da8a161e138022', '2af6b527278de671', '9dd7483e916b8a07', 'e6ed5c69ecf5f682', 'a036c8b34d0213c2', 'b4e91747a14ade0b', 'f027ad8a158b1135'],
  '4242/1': ['43fba16a91cde056', '1dcb3c5991ee0bed', '9bdd5014bb49c483', '53b7d5044426c638', 'a9e3512a938303f7', '2b8873f14af9c0d3', 'eb03bf5366e4abf9', '2e0673549760423c'],
  '4242/2': ['6c70a48e28ee8870', '6c9e48baca2ed5b8', '8a3bee88e253a7b1', 'c78ff9062a7b5c95', 'c6c493acd6cb9501', 'b243b62c232ee04c', '37032abab123784e', 'e50fb4293a97349b'],
  'hive:7/0': ['8fafe9d178ad6ac7', '19437eeac7f5e968', 'a5a1711037d8890c', 'afcdbdb83e8de6c8', '18fb686d61f86389', '9c210cecec6531f3', '9e609a5f4484087b', 'aafb4e786ac684ce'],
  'hive:7/1': ['35cc24e681963874', 'adab12a174565d28', '8c550d860234409e', '8730ab32458f9777', 'a9f8cbbefbb52573', '96e835589ea0cf22', '8bb249b1700a6ce3', '5fb2bfa1f4d2698e'],
  'hive:7/2': ['efbf241445298399', 'e516cbbb01171981', 'fee29376b3d3c201', '1f10fb9ed65e7315', '79d526998a0a56dd', 'd8a27518b4ef96e2', '1d6aecb92a8770a7', '64a9b7301506fffa'],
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
