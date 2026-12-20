'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const surface = require('./touch.test.js');

for (const attempt of ['moved', 'blocked', 'before first tick']) {
  test('16–17: crossing the dead zone again preserves flick eligibility — ' + attempt, () => {
    const p = surface();
    p.key('Enter');
    const g = p.flow.game, { x, y } = g.player;
    const row = g.level.rows[y];
    const path = cells => row.slice(0, x + 1) + cells + row.slice(x + 4);
    g.level.rows[y] = path(attempt === 'blocked' ? '#..' : '...');
    p.send('touchstart', 35, [1, 100, 100]);
    p.send('touchmove', 40, [1, 130, 100]);
    if (attempt !== 'before first tick') p.tick();
    assert.equal(g.player.x, x + Number(attempt === 'moved'));

    // Leave the route open so an extra attempt is visible even after a wall.
    g.level.rows[y] = path('...');
    p.send('touchmove', 70, [1, 111, 100]);
    p.send('touchmove', 75, [1, 113, 100]);
    p.send('touchend', 80, [1, 113, 100]);
    const expected = attempt === 'blocked' ? x : x + 1;
    for (let i = 0; i < 6; i++) {
      p.tick();
      assert.deepEqual([g.player.x, g.player.y, g.shots.length], [expected, y, 0]);
    }
  });
}
