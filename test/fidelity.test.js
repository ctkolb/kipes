'use strict';

// FID-2: every tunable in RULES is documented with the owner-approved value
// (docs/fidelity.md, "Numeric values") and recorded in docs/decisions.md D-5.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const api = require('../src/game.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

// The initial values the owner approved (D-5). Later-stage values stay out.
const APPROVED = {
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

test('FID-2: docs/decisions.md D-5 records the approved values and keeps D-1 to D-4', () => {
  const doc = read('docs/decisions.md');
  const headings = doc.split('\n').filter((l) => /^## D-\d+ /.test(l)).map((l) => l.slice(0, 7));
  assert.deepEqual(headings, ['## D-1 ', '## D-2 ', '## D-3 ', '## D-4 ', '## D-5 ']);
  assert.match(doc, /^## D-5 — \d{4}-\d{2}-\d{2} — S3 simulation initial numeric values$/m);
  const start = doc.indexOf('## D-5 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  for (const key of Object.keys(APPROVED)) {
    assert.ok(entry.includes(key + '=' + APPROVED[key]), 'D-5 lists ' + key + '=' + APPROVED[key]);
  }
  assert.match(entry, /no[- ]corner[- ]cutting/i);
  assert.match(entry, /3x3 or 5x5/);
});
