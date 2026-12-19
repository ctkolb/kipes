'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const surface = require('./touch.test.js');

test('17: input at frame boundaries moves before fire, and catch-up drains shots on ticks', () => {
  const p = surface(), k = surface();
  p.key('Enter'); k.key('Enter');
  const g = p.flow.game, y = g.player.y;
  function frame(ms) {
    p.events.frame(ms); k.events.frame(ms);
    assert.deepEqual(g, k.flow.game);
  }
  frame(66);
  p.send('touchstart', 65, [7, 100, 100]);
  p.send('touchmove', 66, [7, 100, 112]);
  p.tap(220, 160, 2, 10);
  k.events.keydown({ key: 'ArrowDown' });
  k.events.keydown({ key: ' ' });
  assert.equal(g.tick, 0);
  frame(67);
  assert.equal(g.player.y, y + 1);
  assert.ok(g.events.includes('fire'));
  p.send('touchend', 68, [7, 100, 112]);
  k.events.keyup({ key: 'ArrowDown' });
  p.tap(220, 160, 2, 10);
  p.tap(220, 160, 2, 10);
  frame(99);
  assert.equal(g.tick, 1);
  frame(134);
  assert.equal(g.tick, 3);
  k.events.keyup({ key: ' ' });
  frame(167);
  assert.equal(g.tick, 4);
  assert.ok(!g.events.includes('fire'));
});
