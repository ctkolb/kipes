'use strict';

// v0.2.1 item 6 (CHARACTERIZATION): the game does not change. For the same seed, skill and scripted
// input, the state after every tick equals v0.2.0's. The digests below were recorded from a
// `git archive` export of tag v0.2.0 by running this same file with KIPES_RECORD=1; the file passes
// unmodified on that export and must pass unmodified after the v0.2.1 change.
//
// Each run drives the flow (title, play, entry, game over, title, ...) with a scripted input made by
// its own small generator, never the game's RNG, until 2,000 game ticks have run. After every flow step the mode,
// the whole game state and the flow RNG are serialised and folded into a chain of SHA-256 digests; a checkpoint
// is kept every CHECK game ticks, so a failure names the window of ticks where the state first differs. The saved
// settings are left out on purpose: the setting that v0.2.1 adds lives there, not in the game.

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

const EXPECTED = {
  '1/0': ['48a0bf64616099f6', 'edfa6e16cde87ff6', '1a18c39a55cf8448', '86295d162b86fe2a', '409c358a10123b23', 'fdbf72e719834d74', 'dadc9b767b61794a', 'c8a99091be32d249'],
  '1/1': ['0e629508fc84a64a', 'b1065689f880f87d', '2655a7fcf33b79b8', '65ce12e2e32b8889', 'd4f2716ff616e33b', 'ccba3ac98e78a219', 'eda74812569195a3', 'b7ac27bf279767de'],
  '1/2': ['c23e723e831583d5', '2b26d785b4ed69af', 'aec859bb4b50c448', '70addc0a28f5b9c6', '978aff4356634ec6', '6258b76866e92b0f', '517aded7e51f05bd', 'bf01dd2693fec76b'],
  '20261127/0': ['01a3dbc05d131a83', '097d0924a561e9d4', '3bbf5a5e4538f273', '81f8af82f7e2aa40', '8f73c4d823b2340d', '16206dd00c666022', 'a61d29dcc67d1aaa', '89b04b4235e7fb2f'],
  '20261127/1': ['e153c74b2a5b5631', 'f99010f14a6f4724', '978437f360a80e32', '77e65b117bca3d58', 'e8209fcc3f8016b6', '628704f5ec4ee32b', 'b0fe4b081e6bfc14', 'fc81af9c57d19677'],
  '20261127/2': ['a0faf71ee10396c9', '82d91f483d2cfcd8', 'dc33f134b340ba3e', '50b0659aa2f2cf60', 'a6aba678c13b4e63', '7e829e68a609dd30', 'd7329b1e33983042', '7abfcdb31649e60d'],
  '4242/0': ['791ac4099178a193', '9dbff14b7597e346', 'e2b0b34236f8f75b', 'ae2ae051c931d951', '4ea84aaadd7d20ff', '807bd2f641597dc6', 'df461bf01d6dcd95', '103e198f114f3849'],
  '4242/1': ['b5a94a10f8df13a6', 'f67521434eb5dec3', '4293cf1956e7a8b2', '506694cdb5e7b23c', '55e436b6f4cabddb', '6743a9bf69a8610a', '11521f1a360edf80', 'd9e739fe070a4361'],
  '4242/2': ['4fd1bace4c3c0ba6', '5b556792658cb39a', 'd22afb698b1022fe', '255d19ce9f1bfa8f', '85e7eb4496a1d841', '355c04444568de8d', '7b121f76a4a45cb6', '799bdc8112d4e461'],
  'hive:7/0': ['2d4d34e2855b06a7', '99cdee2cdf22b6ba', 'c036a956d941d992', 'b557aadcd29fd071', '3832c1d85f647d56', '8ffab887510e0812', 'cb2f26e7412e46cc', '5498185d82d972bb'],
  'hive:7/1': ['f585061acd01eceb', '310aad9ea2b37b63', '40d5603bed3dd03e', 'd02b7f4dafc1c176', 'e7d9f4a1797f7395', 'f1a54c2e9c9ebb63', 'bd9555c060a50dc5', '35687d0245d1bea3'],
  'hive:7/2': ['25e8725ac9ae37df', 'fce1619223261305', 'c9352c60b7b0df0e', 'd2baf6106d96ade2', 'd9d657bbdea59d4c', '4a7e7ddf77d39ae7', 'b49b4b6133d42d3f', '5d2193ea5c31ae1c'],
};

if (process.env.KIPES_RECORD) {
  const out = {};
  for (const r of RUNS) out[r.key] = digests(api, r.seed, r.skill, r.scenario).marks;
  console.log(JSON.stringify(out, null, 2));
} else {
  for (const r of RUNS) {
    test('item 6: ' + (r.scenario === 'hive' ? 'hive run, ' : '') + 'seed ' + r.seed + ', skill ' + api.SKILLS[r.skill].name + ': the game state after every one of 2,000 game ticks equals v0.2.0\'s', () => {
      const want = EXPECTED[r.key];
      assert.ok(Array.isArray(want) && want.length === STEPS / CHECK, 'digests recorded from the v0.2.0 export');
      const got = digests(api, r.seed, r.skill, r.scenario);
      assert.equal(got.ticks, STEPS, 'exactly 2,000 game ticks ran');
      if (r.scenario === 'hive') {
        assert.ok(got.events.hiveHit > 0 && got.events.hiveDown > 0 && got.events.levelClear > 0 && got.level >= 2, 'the hive run hits and destroys a hive and clears a level: ' + JSON.stringify(got.events));
      }
      assert.deepEqual(got.marks, want);
    });
  }

  test('item 6: the digests tell seeds, skills and scripts apart', () => {
    const all = Object.values(EXPECTED).map((m) => m.join());
    assert.equal(new Set(all).size, RUNS.length);
  });
}
