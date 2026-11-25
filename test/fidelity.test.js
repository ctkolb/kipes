'use strict';

// FID-2: every tunable in RULES is documented with the owner-approved value
// (docs/fidelity.md, "Numeric values") and recorded in docs/decisions.md D-5.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const api = require('../src/game.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

// The initial values the owner approved (D-5), then the S4 shot values (D-6).
// Later-stage values stay out.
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
const APPROVED = Object.assign({}, D5_VALUES, D6_VALUES);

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

test('FID-2: docs/decisions.md D-5 records the approved values and D-1 to D-6 are all kept', () => {
  const doc = read('docs/decisions.md');
  const headings = doc.split('\n').filter((l) => /^## D-\d+ /.test(l)).map((l) => l.slice(0, 7));
  assert.deepEqual(headings, ['## D-1 ', '## D-2 ', '## D-3 ', '## D-4 ', '## D-5 ', '## D-6 ']);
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

test('FID-2: the hive hit-point value stays TBD and out of RULES in S4', () => {
  need();
  for (const key of Object.keys(api.RULES)) assert.doesNotMatch(key, /hive/i, key);
  assert.match(read('docs/fidelity.md'), /SHT-8[^\n]*`TBD`/);
});
