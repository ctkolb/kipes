'use strict';

// Item 18: run 2,000 game ticks for each seed, skill and scenario. Fold the
// mode, game state and flow RNG after each flow step into a SHA-256 chain,
// with a checkpoint every 250 game ticks. The separate input pin detects
// changes to the scripted input even when the game has not used it yet.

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

// Runs the flow until STEPS game ticks have run (a game tick is a step taken while playing; the title,
// entry and game-over steps are not). Returns a digest checkpoint every CHECK game ticks.
function digests(game, seed, skill, scenario) {
  const flow = game.createFlow(seed);
  flow.settings.skill = skill;
  const input = scripted(seed * 7 + skill);
  let chain = '';
  const marks = [];
  const seen = {};
  let ticks = 0;
  let setUp = scenario !== 'hive';
  let maxLevel = 1;
  for (let i = 0; ticks < STEPS && i < STEPS * 3; i++) {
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
    game.flowStep(flow, step);
    for (const e of flow.events) seen[e] = (seen[e] || 0) + 1;
    if (flow.game !== null) maxLevel = Math.max(maxLevel, flow.game.level.number);
    const json = JSON.stringify([flow.mode, flow.game, flow.rng]);
    chain = crypto.createHash('sha256').update(chain + json).digest('hex');
    if (playing) {
      ticks += 1;
      if (ticks % CHECK === 0) marks.push(chain.slice(0, 16));
    }
  }
  return { marks: marks, ticks: ticks, events: seen, level: maxLevel };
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

function checkedDigests(run) {
  const { key, seed, skill, scenario } = run;
  const input = scripted(seed * 7 + skill);
  const samples = Array.from({ length: 6000 }, (_, i) => input(i));
  const pin = crypto.createHash('sha256').update(JSON.stringify(samples)).digest('hex');
  assert.equal(pin, INPUT_PIN[key], key + ': the scripted input matches its pin');

  const got = digests(api, seed, skill, scenario);
  assert.equal(got.ticks, 2000, key + ': exactly 2,000 game ticks ran');
  if (scenario === 'hive') {
    const { hiveHit, hiveDown, levelClear } = got.events;
    assert.ok(hiveHit > 0 && hiveDown > 0 && levelClear > 0 && got.level >= 2,
      key + ': the hive run hits and destroys a hive and clears a level: ' + JSON.stringify(got.events));
  }
  return got.marks;
}

function recordDigests() {
  const recorded = {};
  for (const run of RUNS) recorded[run.key] = checkedDigests(run);
  const marks = Object.values(recorded).map((list) => list.join());
  assert.equal(new Set(marks).size, RUNS.length, 'the twelve runs have distinct digests');
  return recorded;
}

if (process.env.KIPES_RECORD) {
  console.log(JSON.stringify(recordDigests(), null, 2));
} else {
  test('item 6: the digests tell seeds, skills and scripts apart', () => {
    recordDigests();
  });

  test('item 18: repeating a seed, skill and script gives the same digests', () => {
    const run = RUNS[0];
    assert.deepEqual(checkedDigests(run), checkedDigests(run));
  });
}
