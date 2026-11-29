'use strict';

// v0.2.1 item 6 (CHARACTERIZATION): the game does not change. For the same seed, skill and scripted
// input, the state after every tick equals v0.2.0's. The digests below were recorded from a
// `git archive` export of tag v0.2.0 by running this same file with KIPES_RECORD=1; the file passes
// unmodified on that export and must pass unmodified after the v0.2.1 change.
//
// Each run drives the flow (title, play, entry, game over, title, ...) with a scripted input made by
// its own small generator, never the game's RNG. After every flow step the mode, the whole game state
// and the flow RNG are serialised and folded into a chain of SHA-256 digests; a checkpoint is kept
// every CHECK steps, so a failure names the window of ticks where the state first differs. The saved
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

function digests(game, seed, skill) {
  const flow = game.createFlow(seed);
  flow.settings.skill = skill;
  const input = scripted(seed * 7 + skill);
  let chain = '';
  const marks = [];
  let started = 0;
  for (let i = 0; i < STEPS; i++) {
    let step;
    if (flow.mode === 'title') step = { enter: true };
    else if (flow.mode === 'entry') step = i % 2 === 0 ? { typed: ['A', 'B'] } : { enter: true };
    else if (flow.mode === 'gameover') step = { enter: true };
    else step = input(i);
    if (flow.mode === 'playing') started += 1;
    game.flowStep(flow, step);
    const json = JSON.stringify([flow.mode, flow.game, flow.rng]);
    chain = crypto.createHash('sha256').update(chain + json).digest('hex');
    if ((i + 1) % CHECK === 0) marks.push(chain.slice(0, 16));
  }
  return { marks: marks, played: started };
}

const EXPECTED = {
  '1/0': ['8ac80e8d8c5011a4', '8808cf77bc809d87', '24b86f6d065aa16e', 'a273faef29c2f761', '4141eccc987214b7', '8de8c7442bbf8a80', 'e03ed3388cba8cf9', '788a16ce7b315cdd'],
  '1/1': ['ffa876f2e5d30726', '77bd47b8d2c32695', '9436dceadba71f54', 'f6727db2756431f1', 'bc254d53a5db8302', '3e728c6e0169cdeb', 'd7056238bedd26d5', '5f254a953c2f5e83'],
  '1/2': ['ab018c5e5b3ead31', '395c6b5324a731aa', 'fe03851c9575667c', 'ebec797de7991472', '9df1e0b059fb78fd', '4499905ed0cf8e2f', '41318002afc0b0f6', 'aeec39295445298e'],
  '20261127/0': ['afd8b97541f4ca0a', '2d3c485cf5cb14e2', '495c5d9bdffcd21e', '3c3ffffff0f595b0', '1868d4e85f805ba6', 'e663c511d2dc21aa', 'ab79d631a6bcdfac', 'd3ca167184a7fbcd'],
  '20261127/1': ['b304991d747ca0fd', 'c34322447741e07d', '4d1bba15101a0332', '103e655f2b9a5e85', 'f3c45e290a428a08', 'a3bca452bc1b0f53', '6e32b54b77d7c708', 'f9875d8ccb87ad00'],
  '20261127/2': ['cdd87c041eebcbc4', '601db8913048e122', '187ee17652e0d20e', 'db2ef80ae7924b6c', '1b761f8da34ae935', 'faf4487261a3dbe2', 'b8bb94ffd9ecf299', 'c474fa45ed8c9c77'],
  '4242/0': ['a21aa6d23e5c4b47', '8009cb8a2b294918', 'f8e1e0634e640cb5', 'be3a6c287f2d391b', '3782029c3f4d14cc', '79bcaf3edb9835c4', 'f4d8bf98ec63cc38', '53bfa8a5839ac8b1'],
  '4242/1': ['2e6ef81cd1f83761', 'a230d7691e160530', '8c3d2dbcfeb187e8', '2f09c2bb82162081', '7cfec81dc8ad0c62', '23823bb210f7ad9b', 'c30621f6f52004ea', 'f915a73f6cd9c1b1'],
  '4242/2': ['170b6e232664e846', '4e02f8eecddd9566', 'a1f1cfead0a7bbfe', '45325f95b57f82c2', '87881d894ca4b1b1', '14fe1c9115e34805', '220ae215332ec16e', 'c5a1de6f8ee32b3c'],
};

if (process.env.KIPES_RECORD) {
  const out = {};
  for (const seed of SEEDS) {
    for (const skill of SKILLS) out[seed + '/' + skill] = digests(api, seed, skill).marks;
  }
  console.log(JSON.stringify(out, null, 2));
} else {
  for (const seed of SEEDS) {
    for (const skill of SKILLS) {
      test('item 6: seed ' + seed + ', skill ' + api.SKILLS[skill].name + ': the game state after every tick of 2,000 steps equals v0.2.0\'s', () => {
        const want = EXPECTED[seed + '/' + skill];
        assert.ok(Array.isArray(want) && want.length === STEPS / CHECK, 'digests recorded from the v0.2.0 export');
        const got = digests(api, seed, skill);
        assert.ok(got.played > 1000, 'the script plays for most of the steps (' + got.played + ')');
        assert.deepEqual(got.marks, want);
      });
    }
  }

  test('item 6: the digests tell seeds and skills apart', () => {
    const all = Object.values(EXPECTED).map((m) => m.join());
    assert.equal(new Set(all).size, SEEDS.length * SKILLS.length);
  });
}
