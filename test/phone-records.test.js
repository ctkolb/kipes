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
  assert.match(readme, /Hold to keep moving/);
  assert.match(readme, /flick.*one cell/i);
  assert.match(readme, /second finger/);
  assert.doesNotMatch(readme, /three rows|steps still waiting/);
});

test('12, 15–17: revision 4 has an independent pin and records touch limits', () => {
  const section = read('docs/decisions.md').split('### D-14 addition — 2026-12-19 — brief revision 4')[1];
  assert.ok(section, 'revision 4 addition');
  const brief = section.match(/^```text\n([\s\S]*?)^```$/m);
  assert.ok(brief);
  assert.equal(createHash('sha256').update(brief[1]).digest('hex'),
    '70d1964bb8b71e84f4eb597cffa83ec0a829c0b913ca5d8114c1c06fa2a34c04');
  const fidelity = read('docs/fidelity.md');
  for (const record of [section, fidelity]) {
    assert.match(record, /row 10 above.*row 8 below/);
    assert.match(record, /5°/);
    assert.match(record, /first eligible movement tick/);
  }
  assert.match(fidelity, /phone-dirty/);
  const limit = read('docs/accepted-limits.md').split('**AL-6')[1].split('\n\n')[0];
  assert.match(limit, /touchscreen laptop or desktop.*doubled text.*two-row HUD.*one fewer visible maze row/);
});
