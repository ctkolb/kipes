'use strict';

// Item 18: run 2,000 game ticks for each seed, skill and scenario. Fold the
// mode, game state and flow RNG after each flow step into a SHA-256 chain,
// with a checkpoint every 250 game ticks. The separate input pin detects
// changes to the scripted input even when the game has not used it yet.
// S2 (item 18): with the shooter share 0 (state.tuning, set on every game the flow makes)
// the game reproduces EXPECTED_S1 exactly; with the real share it equals EXPECTED_S2.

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

// What the S1 file hashed is the game without the keys a later stage added. A key removed here is
// first checked: it must be absent or hold the value the comparison names. Every other key keeps its place.
function projected(game, drop) {
  const out = {};
  for (const key of Object.keys(game)) {
    if (!drop.includes(key)) out[key] = game[key];
  }
  return out;
}

// The reproduce run of S2: share 0 through the tuning seam; bolts empty or absent; no shooter ever exists.
const REPRODUCE_S1 = { tuning: { shooterPercent: 0 }, drop: ['bolts', 'tuning'] };

function assertReproducible(flow, reproduce, where) {
  const g = flow.game;
  assert.deepEqual(g.tuning, reproduce.tuning, where + ': tuning holds the override on every game');
  assert.ok(g.bolts === undefined || (Array.isArray(g.bolts) && g.bolts.length === 0), where + ': bolts stay empty');
  for (const h of g.hunters) {
    for (const key of ['kind', 'id', 'cool']) assert.ok(!Object.hasOwn(h, key), where + ': no hunter has a ' + key);
  }
  assert.ok(!flow.events.includes('shooterFire'), where + ': no shooterFire event');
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
  let setUp = scenario !== 'hive';
  let maxLevel = 1;
  const reach = { shooterFire: 0, hit: 0, cancel: 0 };
  let before = null;
  for (let i = 0; ticks < tickLimit && i < STEPS * 3; i++) {
    let step;
    if (flow.mode === 'title') step = { enter: true };
    else if (flow.mode === 'entry') step = i % 2 === 0 ? { typed: ['A', 'B'] } : { enter: true };
    else if (flow.mode === 'gameover') step = { enter: true };
    else if (!setUp) {
      hiveSetup(flow);
      setUp = true;
      step = { dx: 0, dy: 0, fire: true };
    } else if (scenario === 'hive' && ticks < 60) step = { dx: 0, dy: 0, fire: true };
    else step = input(i);
    const playing = flow.mode === 'playing';
    before = playing && flow.game !== null ? { bolts: Array.isArray(flow.game.bolts) ? flow.game.bolts.length : 0, shots: flow.game.shots.length, lives: flow.game.lives } : null;
    game.flowStep(flow, step);
    if (reproduce && flow.game !== null && !tuned.has(flow.game)) {
      flow.game.tuning = Object.assign({}, reproduce.tuning);
      tuned.add(flow.game);
    }
    for (const e of flow.events) seen[e] = (seen[e] || 0) + 1;
    if (flow.game !== null) maxLevel = Math.max(maxLevel, flow.game.level.number);
    if (reproduce && flow.game !== null) assertReproducible(flow, reproduce, 'step ' + i);
    if (before !== null && flow.game !== null) {
      const g = flow.game;
      const bolts = Array.isArray(g.bolts) ? g.bolts.length : 0;
      if (flow.events.includes('shooterFire')) reach.shooterFire += 1;
      if (flow.events.includes('lifeLost') && g.contacts > 0 && before.bolts > 0 && bolts < before.bolts && !flow.events.includes('kill')) reach.hit += 1;
      if (before.bolts > 0 && bolts < before.bolts && g.shots.length < before.shots && !flow.events.includes('lifeLost') && !flow.events.includes('kill') && !flow.events.includes('hiveHit') && !flow.events.includes('hiveDown')) reach.cancel += 1;
    }
    const json = JSON.stringify([flow.mode, flow.game !== null && reproduce ? projected(flow.game, reproduce.drop) : flow.game, flow.rng]);
    chain = crypto.createHash('sha256').update(chain + json).digest('hex');
    if (playing) {
      ticks += 1;
      if (ticks % CHECK === 0) marks.push(chain.slice(0, 16));
    }
  }
  return { marks: marks, ticks: ticks, events: seen, level: maxLevel, reach: reach };
}

const RUNS = [];
for (const seed of SEEDS) for (const skill of SKILLS) RUNS.push({ key: seed + '/' + skill, seed: seed, skill: skill, scenario: 'plain' });
for (const skill of SKILLS) RUNS.push({ key: 'hive:7/' + skill, seed: 7, skill: skill, scenario: 'hive' });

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

function checkedDigests(run, { inputScript = scripted, tickLimit = STEPS, reproduce = null, reach = null } = {}) {
  const { key, seed, skill, scenario } = run;
  const scriptSeed = seed * 7 + skill;
  const input = inputScript(scriptSeed);
  const samples = Array.from({ length: 6000 }, (_, i) => input(i));
  const pin = crypto.createHash('sha256').update(JSON.stringify(samples)).digest('hex');
  assert.equal(pin, INPUT_PIN[key], key + ': the scripted input matches its pin');

  const got = digests(api, run, inputScript(scriptSeed), tickLimit, reproduce);
  if (reach !== null) for (const key of Object.keys(got.reach)) reach[key] += got.reach[key];
  assert.equal(got.ticks, 2000, key + ': exactly 2,000 game ticks ran');
  if (scenario === 'hive') {
    const { hiveHit, hiveDown, levelClear } = got.events;
    assert.ok(hiveHit > 0 && hiveDown > 0 && levelClear > 0 && got.level >= 2,
      key + ': the hive run hits and destroys a hive and clears a level: ' + JSON.stringify(got.events));
  }
  return got.marks;
}

function recordDigests(options) {
  const recorded = {};
  for (const run of RUNS) recorded[run.key] = checkedDigests(run, options);
  const marks = Object.values(recorded).map((list) => list.join());
  assert.equal(new Set(marks).size, RUNS.length, 'the twelve runs have distinct digests');
  return recorded;
}

if (process.env.KIPES_RECORD) {
  // KIPES_RECORD=1 prints this stage's own marks (the real shares); KIPES_RECORD=reproduce prints the
  // marks of the run that reproduces S1 (share 0), which must equal EXPECTED_S1. Both run every assertion first.
  console.log(JSON.stringify(recordDigests(process.env.KIPES_RECORD === 'reproduce' ? { reproduce: REPRODUCE_S1 } : undefined), null, 2));
} else {
  for (const run of RUNS) {
    const scenario = run.scenario === 'hive' ? 'hive run, ' : '';
    const skill = api.SKILLS[run.skill].name;
    test('item 18 (S2 reproduces S1): ' + scenario + 'seed ' + run.seed + ', skill ' + skill + ' with the shooter share 0 equals the state recorded at the end of S1', () => {
      const expected = EXPECTED_S1[run.key];
      assert.ok(Array.isArray(expected) && expected.length === STEPS / CHECK, 'eight checkpoints recorded at S1');
      assert.deepEqual(checkedDigests(run, { reproduce: REPRODUCE_S1 }), expected);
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

  test('item 6: the digests tell seeds, skills and scripts apart', () => {
    recordDigests();
  });

  test('item 18: repeating a seed, skill and script gives the same digests', () => {
    const run = RUNS[0];
    assert.deepEqual(checkedDigests(run), checkedDigests(run));
  });
}
