'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const read = path => readFileSync(require.resolve('../' + path), 'utf8');

test('8, 12: D-14 revision 2 has its own pin and records the desktop result', () => {
  const doc = read('docs/decisions.md');
  const addition = doc.split('### D-14 addition — 2026-12-18 — brief revision 2')[1];
  assert.ok(addition);
  const revision = addition.match(/^```text\n([\s\S]*?)^```$/m);
  assert.equal(createHash('sha256').update(revision[1]).digest('hex'),
    'cf69c694fa5f5c3d96b40c9a5311d04113b285442ae3e734b486e3f49ae581cb');
  assert.ok(addition.includes('Desktop, Firefox, EASY, passed.'));
});

test('5–12: phone controls, detection limits and outstanding playtest are recorded', () => {
  const readme = read('README.md');
  for (const phrase of ['second finger', 'RESUME', 'SKIP', 'Chrome on Android and iOS', 'Tablet review']) {
    assert.ok(readme.includes(phrase), phrase);
  }
  const limits = read('docs/accepted-limits.md');
  assert.match(limits, /AL-5 .*Samsung Internet/);
  assert.match(limits, /AL-6 .*touchscreen laptop/);
  const [rules, evidence] = read('docs/fidelity.md').split('## v0.4.0 rules (D-14)')[1].split('## v0.4.0 reconciliation (D-14)');
  assert.match(rules, /8 revision 2 .*SKIP/);
  assert.match(evidence, /NOT_CHECKED.*owner playtest/);
});
