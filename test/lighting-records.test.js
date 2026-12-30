'use strict';

// v0.5.0 item 15, stage S2: brief revisions 3 and 4, lighting, menu mouse and the version.

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const api = require('../src/game.js');
const read = (path) => readFileSync(require.resolve('../' + path), 'utf8');

test('15: D-17 holds brief revisions 3 and 4 verbatim and the later S1 decisions', () => {
  const doc = read('docs/decisions.md');
  // v0.6.0 item 10: the entry ends where the next decision begins.
  const entry = doc.split(/^## D-17 — 2026-12-29 — .*$/m)[1].split(/^## D-\d+ /m)[0];
  assert.ok(entry, 'dated D-17');
  const hashes = [...entry.matchAll(/^```text\n([\s\S]*?)^```$/gm)].map((m) => createHash('sha256').update(m[1]).digest('hex'));
  assert.deepEqual(hashes, [
    '2c6bc517553b8463d2fb5ee43c6329fd4eaa428af87054e1af6837f0876f148f',
    'b6853b4173f5713a1a70e6bd62e352958b5d6f68d5ace9d62dd0e6f8865e8689',
  ]);
  for (const phrase of [/supersedes/i, /item 5/, /item 7/, /F4/, /help-row/, /Firefox/, /EASY and NORMAL/, /64de662/]) assert.match(entry, phrase);
  assert.ok(doc.indexOf('\n## D-17 ') > doc.indexOf('\n## D-16 ') && doc.indexOf('\n## D-17 ') < doc.indexOf('\n## Pending'));
});

test('15: fidelity completes the v0.5.0 rules and reconciliation with lighting and items 20 and 21', () => {
  const doc = read('docs/fidelity.md');
  const rules = doc.slice(doc.indexOf('\n## v0.5.0 rules'), doc.indexOf('\n## v0.5.0 reconciliation'));
  for (const item of [7, 8, 9, 10, 20, 21]) assert.ok(rules.split('\n').some((l) => l.startsWith('| ' + item + ' | ')), 'a rule row for item ' + item);
  for (const phrase of ['D-17', '3 columns', 'dark grey', 'LIGHTING', 'half second', 'lighting.test', 'menu-mouse', 'initials-held']) {
    assert.ok(rules.includes(phrase), 'rules cover ' + phrase);
  }
  assert.doesNotMatch(rules, /Menu clicks and links are as in v0\.4\.0/);
  const rec = doc.slice(doc.indexOf('\n## v0.5.0 reconciliation'));
  assert.match(rec, /\*\*S2, [\s\S]*NOT_CHECKED[\s\S]*phone/);
});

test('15: README describes lighting and the menu mouse, and VERSION is 0.6.0', () => {
  assert.equal(api.VERSION, '0.6.0'); // v0.6.0 item 10
  const readme = read('README.md');
  const lighting = readme.split('### Lighting')[1];
  assert.ok(lighting, 'a Lighting section');
  for (const phrase of ['3 columns', '3 rows', 'dark grey', 'LIGHTING', 'Sound is unchanged']) assert.ok(lighting.split('\n### ')[0].includes(phrase), 'lighting: ' + phrase);
  const menus = readme.split('### The mouse in menus')[1];
  assert.ok(menus, 'a menu mouse section');
  for (const phrase of ['highlight', 'click', 'half second', 'wraps']) assert.ok(menus.split('\n### ')[0].includes(phrase), 'menus: ' + phrase);
  assert.match(readme, /\*\*Lighting\*\*/);
});
