'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');
const read = path => readFileSync(require.resolve('../' + path), 'utf8');

test('12, 15–17: D-14 revision 3 has its own exact pin and phone evidence', () => {
  const doc = read('docs/decisions.md');
  const section = doc.split('### D-14 addition — 2026-12-19 — brief revision 3')[1];
  assert.ok(section, 'revision 3 addition');
  const brief = section.match(/^```text\n([\s\S]*?)^```$/m);
  assert.ok(brief);
  assert.equal(createHash('sha256').update(brief[1]).digest('hex'),
    'f52aeeecd40a709f247647e43a1a23ffb5858978cc5fb571f69bae714ea44ecb');
  const rules = read('docs/fidelity.md');
  for (const phrase of ['phone-layout', 'touch-ladder', 'touch-release', 'touch-timing', '33.33 ms']) {
    assert.ok(rules.includes(phrase), phrase);
  }
  const readme = read('README.md').split('### Play by touch')[1];
  assert.match(readme, /twice/);
  assert.match(readme, /12 CSS pixels/);
  assert.match(readme, /three rows/);
  assert.doesNotMatch(readme, /Hold to keep moving/);
});
