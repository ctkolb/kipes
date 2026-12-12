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
  let before = null;
  for (let i = 0; ticks < tickLimit && i < STEPS * 3; i++) {
    let step;
    if (flow.mode === 'title') step = { enter: true };
    else if (flow.mode === 'entry') step = i % 2 === 0 ? { typed: ['A', 'B'] } : { enter: true };
    else if (flow.mode === 'gameover') step = { enter: true };
    else if (!setUp) {
      if (scenario === 'hive') hiveSetup(flow);
      else shooterSetup(flow);
      setUp = true;
      step = scenario === 'hive' ? { dx: 0, dy: 0, fire: true } : shooterInput(0);
    } else if (scenario === 'hive' && ticks < 60) step = { dx: 0, dy: 0, fire: true };
    else if (scenario === 'shooter') step = shooterInput(ticks);
    else step = input(i);
    const playing = flow.mode === 'playing';
    before = playing && flow.game !== null ? { game: flow.game, tick: flow.game.tick } : null;
    // A tick that starts with a projectile in flight is replayed on copies (see reachOf).
    const start = before !== null && Array.isArray(flow.game.bolts) && flow.game.bolts.length > 0 ? structuredClone(flow.game) : null;
    game.flowStep(flow, step);
    if (reproduce && flow.game !== null && !tuned.has(flow.game)) {
      flow.game.tuning = Object.assign({}, reproduce.tuning);
      tuned.add(flow.game);
    }
    for (const e of flow.events) seen[e] = (seen[e] || 0) + 1;
    if (flow.game !== null) maxLevel = Math.max(maxLevel, flow.game.level.number);
    if (reproduce && flow.game !== null) assertReproducible(flow, reproduce, 'step ' + i);
    if (before !== null && flow.game !== null) {
      if (flow.events.includes('shooterFire')) reach.shooterFire += 1;
      if (start !== null) {
        const found = reachOf(game, start, step, before, flow);
        if (found.hit) reach.hit += 1;
        if (found.cancel) reach.cancel += 1;
      }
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
// The runs S2 adds. They have shooters, so they are included for S2 and S3.
const SCENARIO_RUNS = SKILLS.map((skill) => ({ key: 'shooter:11/' + skill, seed: 11, skill: skill, scenario: 'shooter' }));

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

function checkedDigests(run, { inputScript = scripted, tickLimit = STEPS, reproduce = null, reach = null } = {}) {
  const { key, seed, skill, scenario } = run;
  const scriptSeed = seed * 7 + skill;
  const input = inputScript(scriptSeed);
  const samples = scenario === 'shooter' ? Array.from({ length: STEPS }, (_, i) => shooterInput(i)) : Array.from({ length: 6000 }, (_, i) => input(i));
  const pin = crypto.createHash('sha256').update(JSON.stringify(samples)).digest('hex');
  assert.equal(pin, scenario === 'shooter' ? SCENARIO_INPUT_PIN[key] : INPUT_PIN[key], key + ': the scripted input matches its pin');

  const got = digests(api, run, inputScript(scriptSeed), tickLimit, reproduce);
  if (reach !== null) for (const key of Object.keys(got.reach)) reach[key] += got.reach[key];
  assert.equal(got.ticks, 2000, key + ': exactly 2,000 game ticks ran');
  if (scenario === 'hive') {
    const { hiveHit, hiveDown, levelClear } = got.events;
    assert.ok(hiveHit > 0 && hiveDown > 0 && levelClear > 0 && got.level >= 2,
      key + ': the hive run hits and destroys a hive and clears a level: ' + JSON.stringify(got.events));
  }
  if (scenario === 'shooter') {
    assert.ok(got.reach.shooterFire > 0 && got.reach.hit > 0 && got.reach.cancel > 0, key + ': the shooter run fires, cancels and hits: ' + JSON.stringify(got.reach));
  }
  return got.marks;
}

function recordDigests(options) {
  const recorded = {};
  const reach = { shooterFire: 0, hit: 0, cancel: 0 };
  const noShooters = options?.reproduce === REPRODUCE_S1;
  const runs = noShooters ? RUNS : RUNS.concat(SCENARIO_RUNS);
  for (const run of runs) recorded[run.key] = checkedDigests(run, Object.assign({}, options, { reach: reach }));
  if (!noShooters) {
    // Keep the S2 features alive in both comparisons that include shooters.
    assert.ok(reach.shooterFire > 0, 'a shooter fired in some run: ' + JSON.stringify(reach));
    assert.ok(reach.hit > 0, 'a projectile hit the player in some run: ' + JSON.stringify(reach));
    assert.ok(reach.cancel > 0, 'a shot cancelled a projectile in some run: ' + JSON.stringify(reach));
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
  const fixtureReach = (setup) => digests(Object.assign({}, api, {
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
  }), { key: 'reach', seed: 1, skill: 2, scenario: 'plain' }, idle, 1).reach;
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

  test('item 6: the digests tell seeds, skills and scripts apart', () => {
    recordDigests();
  });

  test('item 18: the zero-drop comparison keeps real shooters, projectile hits and cancellations', () => {
    assert.deepEqual(recordDigests({ reproduce: REPRODUCE_S2 }), EXPECTED_S2);
  });

  test('item 18: repeating a seed, skill and script gives the same digests', () => {
    const run = RUNS[0];
    assert.deepEqual(checkedDigests(run), checkedDigests(run));
  });
}
