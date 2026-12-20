'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createHash } = require('node:crypto');

test('12, 15–17: D-14 revision 5 pins the owner playtest and sizing deferral', () => {
  const doc = readFileSync(require.resolve('../docs/decisions.md'), 'utf8');
  const section = doc.split('### D-14 addition — 2026-12-20 — brief revision 5')[1];
  assert.ok(section);
  const brief = section.match(/^```text\n([\s\S]*?)^```$/m);
  assert.ok(brief);
  assert.equal(createHash('sha256').update(brief[1]).digest('hex'),
    'b36575e91a2d26e607998a7a767b4bee5796a6096d4f1745000fd3630b4699eb');
});
