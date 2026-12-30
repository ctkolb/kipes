'use strict';

// v0.5.0 item 15, stage S1 (D-15): the confirmed brief and the mouse aim records.

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const read = (path) => readFileSync(require.resolve('../' + path), 'utf8');

test('15: D-15 holds the confirmed brief verbatim and records the intake answers', () => {
  const entry = read('docs/decisions.md').split(/^## D-15 — 2026-12-29 — .*$/m)[1];
  assert.ok(entry, 'dated D-15');
  const brief = entry.match(/^```text\n([\s\S]*?)^```$/m);
  assert.ok(brief, 'verbatim brief');
  assert.equal(createHash('sha256').update(brief[1]).digest('hex'),
    '06ca3172d3fa4718919078610c01d03178337dbdcdd7b3d0a9b2e3e57369fac2');
  assert.match(entry, /confirmed all the recommended intake answers/);
});

test('15: the stale v0.4.0 line is gone from Pending', () => {
  const pending = read('docs/decisions.md').split(/^## Pending$/m)[1];
  assert.ok(pending);
  assert.doesNotMatch(pending, /v0\.4\.0/);
});

test('15: fidelity starts the v0.5.0 rules and reconciliation with mouse aim, and README describes it', () => {
  const doc = read('docs/fidelity.md');
  const rules = doc.indexOf('\n## v0.5.0 rules (D-15)\n');
  const rec = doc.indexOf('\n## v0.5.0 reconciliation (D-15)\n');
  assert.ok(rules >= 0 && rec > rules);
  // v0.5.0 item 4 (D-16) replaced the dot with light grey characters.
  for (const phrase of ['eight directions', 'Space', '`\\|`', '`-`', '`/`', '`\\`', 'light grey', 'P=PAUSE', 'wave', 'finger', 'mouse-aim', 'mouse-marker']) {
    assert.ok(doc.slice(rules, rec).includes(phrase), 'rules cover ' + phrase);
  }
  assert.match(doc.slice(rec), /NOT_CHECKED[\s\S]*owner playtest/);
  assert.match(doc.split('\n').find((l) => l.startsWith('| CTL-4 | ')), /Annotation \(D-15\):/);
  const readme = read('README.md').split('### Aim with the mouse')[1];
  assert.ok(readme, 'README section');
  const section = readme.split('\n### ')[0];
  for (const phrase of ['Click', 'Hold', 'eight directions', 'Space', 'light grey', '`/`', 'P=PAUSE', 'touch']) assert.ok(section.includes(phrase), 'README explains ' + phrase);
});

test('15: D-16 holds brief revision 2 verbatim, the parts of D-15 it replaces and the two later owner decisions', () => {
  const doc = read('docs/decisions.md');
  const entry = doc.split(/^## D-16 — 2026-12-29 — .*$/m)[1];
  assert.ok(entry, 'dated D-16');
  const brief = entry.match(/^```text\n([\s\S]*?)^```$/m);
  assert.ok(brief, 'verbatim brief');
  assert.equal(createHash('sha256').update(brief[1]).digest('hex'), '2956ebf0518cc88f1205ebf13a063ee2cdf68a25557654baf42ab2b20b15e247');
  for (const phrase of [/supersedes/i, /D-15/, /items? 2, 4, 12 and 13/, /the mouse choices stay as built/i, /version number.*S2/]) assert.match(entry, phrase);
  assert.ok(doc.indexOf('\n## D-16 ') < doc.indexOf('\n## Pending'));
});

test('15: fidelity and README describe W A S D and wall sliding, and MOV-3 is annotated', () => {
  const doc = read('docs/fidelity.md');
  const rules = doc.slice(doc.indexOf('\n## v0.5.0 rules'), doc.indexOf('\n## v0.5.0 reconciliation'));
  for (const phrase of ['`W` `A` `S` `D`', 'sideways', 'Touch', 'slide.test', 'wasd.test']) assert.ok(rules.includes(phrase), 'rules cover ' + phrase);
  assert.match(doc.split('\n').find((l) => l.startsWith('| MOV-3 | ')), /Annotation \(D-16\):.*slides/);
  const readme = read('README.md');
  const keys = readme.split('\n').find((l) => l.startsWith('| `W` `A` `S` `D`'));
  assert.ok(keys && /arrow keys/i.test(keys), 'the key table leads with WASD and names the arrows');
  assert.match(readme, /slides? along/);
});
