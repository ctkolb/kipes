'use strict';

// FID-2: every tunable in RULES is documented with the owner-approved value
// (docs/fidelity.md, "Numeric values") and recorded in docs/decisions.md (D-5, D-6, D-7, D-8).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const api = require('../src/game.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

// The initial values the owner approved (D-5), then the S4 shot values (D-6),
// then the S5 hive and hunter values (D-7), then the S6 score, life and difficulty values (D-8).
const D5_VALUES = {
  playfieldW: 79,
  playfieldH: 23,
  playfieldX: 0,
  playfieldY: 1,
  tickHz: 30,
  playerMoveEvery: 3,
  playerStartX: 39,
  playerStartY: 11,
  initialFacing: 2,
  mazeBraidPercent: 50,
  mazeRoomCount: 6,
  mazeRoomMinSize: 3,
  mazeRoomMaxSize: 5,
};
const D6_VALUES = { shotCap: 3, shotSpeed: 1 };
const D7_VALUES = {
  hiveCount: 3,
  hiveHits: 3,
  hiveMinStartDist: 20,
  hiveMinSpacing: 8,
  spawnEvery: 120,
  spawnJitter: 60,
  hunterCap: 12,
  hunterMoveEvery: 6,
  hunterWanderPercent: 10,
};
const D8_VALUES = {
  startLives: 5,
  scoreHunter: 10,
  scoreHive: 100,
  respawnClearRadius: 6,
  hiveCountEvery: 2,
  hiveCountMax: 6,
  spawnEveryStep: 10,
  spawnEveryMin: 60,
  hunterCapStep: 1,
  hunterCapMax: 18,
  hunterMoveEveryLevels: 3,
  hunterMoveEveryMin: 4,
};
const APPROVED = Object.assign({}, D5_VALUES, D6_VALUES, D7_VALUES, D8_VALUES);

function need() {
  assert.equal(typeof api.RULES, 'object', 'RULES must be exported by src/game.js');
  assert.notEqual(api.RULES, null);
}

function numericSection() {
  const doc = read('docs/fidelity.md');
  const start = doc.indexOf('\n## Numeric values');
  assert.ok(start >= 0, 'docs/fidelity.md has a "Numeric values" section');
  const rest = doc.slice(start + 1);
  const next = rest.indexOf('\n## ', 3);
  return next >= 0 ? rest.slice(0, next) : rest;
}

test('FID-2: RULES is frozen and holds exactly the approved keys with the approved values', () => {
  need();
  assert.ok(Object.isFrozen(api.RULES));
  assert.deepEqual(Object.assign({}, api.RULES), APPROVED);
});

test('FID-2: every RULES value is a finite integer', () => {
  need();
  for (const key of Object.keys(api.RULES)) {
    assert.ok(Number.isInteger(api.RULES[key]), key + ' is an integer');
  }
});

test('FID-2: every RULES key appears as a whole word in docs/fidelity.md', () => {
  need();
  const doc = read('docs/fidelity.md');
  for (const key of Object.keys(api.RULES)) {
    assert.match(doc, new RegExp('\\b' + key + '\\b'), key);
  }
});

test('FID-2: the Numeric values table lists each RULES key once with the value in code, and nothing else', () => {
  need();
  const section = numericSection();
  const rows = {};
  for (const line of section.split('\n')) {
    const m = /^\|\s*`(\w+)`\s*\|\s*(-?\d+)\s*\|/.exec(line);
    if (!m) continue;
    assert.equal(rows[m[1]], undefined, m[1] + ' listed twice');
    rows[m[1]] = Number(m[2]);
  }
  assert.deepEqual(rows, Object.assign({}, api.RULES));
});

test('FID-2: docs/decisions.md D-5 records the approved values and D-1 to D-8 are all kept', () => {
  const doc = read('docs/decisions.md');
  const headings = doc.split('\n').filter((l) => /^## D-\d+ /.test(l)).map((l) => l.slice(0, 7));
  assert.deepEqual(headings, ['## D-1 ', '## D-2 ', '## D-3 ', '## D-4 ', '## D-5 ', '## D-6 ', '## D-7 ', '## D-8 ']);
  assert.match(doc, /^## D-5 — \d{4}-\d{2}-\d{2} — S3 simulation initial numeric values$/m);
  const start = doc.indexOf('## D-5 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  for (const key of Object.keys(D5_VALUES)) {
    assert.ok(entry.includes(key + '=' + D5_VALUES[key]), 'D-5 lists ' + key + '=' + D5_VALUES[key]);
  }
  assert.match(entry, /no[- ]corner[- ]cutting/i);
  assert.match(entry, /3x3 or 5x5/);
});

const D6_TEXT = 'For S4, shotCap is 3 and shotSpeed is 1 cell per tick. A diagonal shot follows the strict no-corner-cutting rule. '
  + 'When multiple shots enter one target in the same sub-step, every shot is spent; a hunter is destroyed once, while a hive takes one point of damage per shot. '
  + 'The simulation permits one shot for each fire=true tick while below the shot cap, with no additional firing cooldown. '
  + 'Hive hit points remain a S5 tuning value. Hives are solid to the player; shots disappear at walls, and walls do not change.';

test('FID-2: docs/decisions.md D-6 records the owner-approved S4 decision text exactly', () => {
  const doc = read('docs/decisions.md');
  assert.match(doc, /^## D-6 — \d{4}-\d{2}-\d{2} — S4 accepted owner decisions$/m);
  const start = doc.indexOf('## D-6 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  assert.ok(entry.includes(D6_TEXT), 'D-6 holds the approved text');
  for (const key of Object.keys(D6_VALUES)) assert.match(entry, new RegExp('\\b' + key + '\\b'), key);
});

const D7_TEXT = 'For S5, hiveCount is 3, hiveHits is 3, hiveMinStartDist is 20 cells, hiveMinSpacing is 8 cells, spawnEvery is 120 ticks, '
  + 'spawnJitter is 60 ticks, hunterCap is 12, hunterMoveEvery is 6 ticks, and hunterWanderPercent is 10 percent. '
  + 'Hives are placed explicitly through placeHives; newGame starts with no hives or hunters. '
  + 'Hunter contact removes the touching hunter and increments state.contacts once; S5 records contact, while life loss, respawn, and game over remain for S6. '
  + 'Hunters use eight-way strict-corner movement with no shared cells, in array order on a shared beat. '
  + 'A blocked or capped spawn attempt resets the hive timer. '
  + 'Hive placement enforces the approved start distance and spacing and preserves level connectivity.';

test('FID-2: docs/decisions.md D-7 records the owner-approved S5 decision text exactly, dated 2026-11-24', () => {
  const doc = read('docs/decisions.md');
  assert.match(doc, /^## D-7 — 2026-11-24 — S5 accepted owner decisions$/m);
  const start = doc.indexOf('## D-7 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  assert.ok(entry.includes(D7_TEXT), 'D-7 holds the approved text');
  for (const key of Object.keys(D7_VALUES)) assert.match(entry, new RegExp('\\b' + key + '\\b'), key);
  assert.ok(doc.indexOf('## D-6 ') < start, 'D-7 is appended after D-6');
});

test('FID-2: the nine S5 keys are in RULES with the D-7 values, and the S5 reading notes are in docs/fidelity.md', () => {
  need();
  for (const key of Object.keys(D7_VALUES)) assert.equal(api.RULES[key], D7_VALUES[key], key);
  const doc = read('docs/fidelity.md');
  assert.match(doc, /SHT-8[^\n]*`TBD`/, 'the accepted SHT-8 rule row keeps its text (D-3)');
  const start = doc.indexOf('Reading notes for S5');
  assert.ok(start >= 0, 'a Reading notes for S5 block');
  const notes = doc.slice(start);
  for (const word of ['contacts', 'placeHives', 'wait', 'beat', 'D-7']) assert.ok(notes.includes(word), 'S5 notes mention ' + word);
});

const D8_TEXT = 'For S6, startLives is 5, scoreHunter is 10 and scoreHive is 100, with no level-clear bonus and no extra lives. '
  + 'Each hunter contact costs one life; at zero lives the game ends, and if the last hive is destroyed on the same tick as the lethal contact, game over wins and the points scored that tick are kept. '
  + 'After a life loss the player respawns at the level start cell, facing east, with the move timer reset, and hunters within respawnClearRadius 6 cells (Chebyshev distance) of the start are removed; shots and hives stay. '
  + 'A cleared level starts the next one at once, with a new maze from the running seeded RNG, no life refill, score and contacts carried over, and old hunters and shots dropped. '
  + 'Difficulty by level n, with k = n - 1: hiveCount is 3 plus 1 per hiveCountEvery 2 levels up to hiveCountMax 6; spawnEvery is 120 minus spawnEveryStep 10 per level down to spawnEveryMin 60; '
  + 'hunterCap is 12 plus hunterCapStep 1 per level up to hunterCapMax 18; hunterMoveEvery is 6 minus 1 per hunterMoveEveryLevels 3 levels down to hunterMoveEveryMin 4; '
  + 'hiveHits, spawnJitter and hunterWanderPercent stay at the D-7 values; all four parameters are at their limits from level 7. '
  + 'The flow is title, playing, game over, title; Enter on game over returns to the title and another Enter starts a new game. '
  + 'Playing HUD wiring remains for S7.';

test('FID-2: docs/decisions.md D-8 records the owner-approved S6 decision text exactly, dated 2026-11-24', () => {
  const doc = read('docs/decisions.md');
  assert.match(doc, /^## D-8 — 2026-11-24 — S6 accepted owner decisions$/m);
  const start = doc.indexOf('## D-8 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  assert.ok(entry.includes(D8_TEXT), 'D-8 holds the approved text');
  for (const key of Object.keys(D8_VALUES)) assert.match(entry, new RegExp('\\b' + key + '\\b'), key);
  assert.ok(doc.indexOf('## D-7 ') < start, 'D-8 is appended after D-7');
  assert.ok(doc.indexOf('## Pending') > start, 'D-8 comes before the Pending block');
});

test('FID-2: the twelve S6 keys are in RULES with the D-8 values', () => {
  need();
  for (const key of Object.keys(D8_VALUES)) assert.equal(api.RULES[key], D8_VALUES[key], key);
  assert.equal(Object.keys(D8_VALUES).length, 12);
});

test('FID-2: docs/fidelity.md has the S6 reading notes for the level, flow and screen behavior', () => {
  const doc = read('docs/fidelity.md');
  const start = doc.indexOf('Reading notes for S6');
  assert.ok(start >= 0, 'a Reading notes for S6 block');
  const end = doc.indexOf('\n## ', start);
  const notes = end >= 0 ? doc.slice(start, end) : doc.slice(start);
  for (const word of ['D-8', 'status', 'clear', 'nextLevel', 'beginLevel', 'flowStep', 'createFlow', 'gameOverScreen', 'Enter', 'respawn', 'lives', 'score', 'CTL-6', 'SIM-11']) {
    assert.ok(notes.includes(word), 'S6 notes mention ' + word);
  }
  assert.ok(doc.indexOf('Reading notes for S5') < start, 'S6 notes follow the S5 notes');
});
