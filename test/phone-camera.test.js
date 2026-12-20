'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const display = require('./phone-dirty.test.js');

test('15: the last upward glide ends at the centre of the 23 maze rows below the HUD', () => {
  const p = display(80, 25);
  const g = p.flow.game;
  g.since = -100;
  g.hunters.length = 0;
  g.player.y = 12;
  const x = g.player.x;
  for (let y = 10; y <= 12; y++) {
    const row = g.level.rows[y];
    g.level.rows[y] = row.slice(0, x) + '.' + row.slice(x + 1);
  }

  // Settle the camera, then sample between ticks when only a glide can repaint.
  for (const ms of [67, 101, 135, 169]) p.frame(ms);
  p.events.keydown({ key: 'ArrowUp' });
  p.frame(203);
  assert.equal(g.player.y, 11);
  p.frame(214);
  assert.ok(p.stats.puts.length > 0, 'row 12 to 11 scrolls the last cell');
  for (const ms of [237, 271, 305]) p.frame(ms);
  assert.equal(g.player.y, 10);
  p.frame(316);
  assert.deepEqual(p.stats.puts, [], 'row 11 to 10 leaves the camera at the top');
});
