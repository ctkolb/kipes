'use strict';

// v0.2.1 (item 10): the version and the records. The scrolling rules are in docs/fidelity.md (WLD-3 and
// WLD-4 annotated, SCL rules added, a reconciliation that says what was not checked), the brief and its
// first values are decision D-11, and README.md describes the SCROLL setting.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const api = require('../src/game.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

test('item 20: VERSION is 0.3.0, on the title screen and in the README', () => {
  assert.equal(api.VERSION, '0.3.0');
  const b = api.titleScreen();
  let line = '';
  for (let x = 0; x < b.cols; x++) line += String.fromCharCode(b.codes[22 * b.cols + x]);
  assert.match(line, /V0\.3\.0/);
  assert.match(read('README.md'), /^Version 0\.3\.0\b/m);
});

test('item 20: the README describes the changed play, both new sound switches and the gun HUD', () => {
  const doc = read('README.md');
  for (const phrase of [
    'east or west step takes two ticks', 'shots move two cells per tick across',
    'about every five seconds', 'nine ticks on EASY, seven on NORMAL and five on HARD',
    'helmeted hunter', 'red diamond projectile', 'a shooter 25',
    '8% on EASY, 4% on NORMAL and 2% on HARD', '20 seconds', 'last three seconds',
    '15 seconds of wave fire', 'three cells wide', 'remaining seconds appear after HIVES',
    '**HUNTER FIRES**', '**POWER-UP**', 'thirteen sound effects', 'AL-1 through AL-4',
  ]) assert.ok(doc.includes(phrase), 'README explains ' + phrase);
});

test('item 10: README.md describes the SCROLL setting and its two values', () => {
  const doc = read('README.md');
  assert.match(doc, /\*\*Scroll\*\*/);
  const at = doc.indexOf('**Scroll**');
  const para = doc.slice(at, doc.indexOf('\n', at));
  assert.ok(para.includes('SMOOTH') && para.includes('STEP'), 'it names both values');
  assert.match(para, /default/i);
});

test('item 10: docs/fidelity.md has the scrolling rules, WLD-3 and WLD-4 annotated, and a v0.2.1 reconciliation', () => {
  const doc = read('docs/fidelity.md');
  const row = (id) => doc.split('\n').find((l) => l.startsWith('| ' + id + ' | ') && /\| (ACCEPT|OPEN) \|/.test(l));
  for (const id of ['WLD-3', 'WLD-4']) {
    assert.ok(row(id), id + ' row');
    assert.ok(row(id).includes('Annotation (D-11):'), id + ' carries an annotation');
  }
  assert.ok(row('WLD-3').includes('| The screen scrolls. '), 'WLD-3 keeps its accepted text');
  assert.ok(row('WLD-4').includes('The view follows the player, who stays in the middle; it stops at the level edges.'), 'WLD-4 keeps its accepted text');
  const start = doc.indexOf('\n## v0.2.1 rules (D-11)');
  assert.ok(start >= 0, 'a v0.2.1 rules section');
  const section = doc.slice(start, doc.indexOf('\n## ', start + 5));
  for (let i = 1; i <= 9; i++) {
    const line = section.split('\n').find((l) => l.startsWith('| SCL-' + i + ' | '));
    assert.ok(line, 'SCL-' + i + ' has a row');
    assert.ok(line.includes('| OWNER (D-11) | ACCEPT |') !== line.includes('| ASSUMED | ACCEPT |'), 'SCL-' + i + ' is an owner rule or a builder choice the owner accepted (D-13)');
  }
  for (const word of ['glideOffset', 'noteScroll', 'glideFrame', 'playingScreen', 'STEP', 'first value']) assert.ok(section.includes(word), 'the notes mention ' + word);
  const rec = doc.slice(doc.indexOf('\n## v0.2.1 reconciliation (D-11)'));
  assert.ok(rec.length > 300, 'a v0.2.1 reconciliation section');
  assert.ok(rec.includes('NOT_CHECKED'), 'it names what was not checked');
  assert.match(rec, /owner has not (yet )?(seen|observed)|no person has (seen|observed)/i);
  const count = /(\d+) tests, (\d+) pass, 0 fail/.exec(rec);
  assert.ok(count && count[1] === count[2] && Number(count[1]) > 535, 'it records a full passing run');
  assert.match(rec, /on the tree committed as `[0-9a-f]{7,}`/);
  for (const id of ['SCL-1', 'SCL-2', 'SCL-3', 'SCL-4', 'SCL-5', 'SCL-6', 'SCL-7', 'SCL-8']) assert.ok(rec.includes(id), 'the reconciliation covers ' + id);
});

test('item 10: docs/decisions.md D-11 records the brief and marks the first values as first values', () => {
  const doc = read('docs/decisions.md');
  assert.match(doc, /^## D-11 — 2026-11-28 — v0\.2\.1 smooth scrolling: confirmed brief and first values$/m);
  const at = doc.indexOf('## D-11');
  const end = doc.indexOf('\n## ', at + 5);
  const entry = doc.slice(at, end >= 0 ? end : undefined);
  assert.ok(doc.indexOf('## D-10') < at, 'D-11 follows D-10');
  assert.ok(entry.includes('First values'));
  for (const word of ['playerMoveEvery', '100 ms', 'linear', 'SMOOTH', 'STEP', 'whole pixel', 'v1', 'Definition of done']) assert.ok(entry.includes(word), 'D-11 mentions ' + word);
  assert.ok(doc.includes('## D-10 — 2026-11-28'), 'D-10 stays');
});
