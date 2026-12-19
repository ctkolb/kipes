'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const surface = require('./touch.test.js');

for (const moved of [false, true]) {
  test('16–17: lift between samples retains three strides, move event ' + moved, () => {
    const p = surface();
    p.key('Enter');
    const g = p.flow.game, x = g.player.x;
    p.send('touchstart', 35, [1, 100, 100]);
    if (moved) p.send('touchmove', 40, [1, 136, 100]);
    p.send('touchend', 45, [1, 136, 100]);
    p.events.frame(66);
    assert.equal(g.player.x, x);
    for (let i = 1; i <= 7; i++) {
      p.tick();
      assert.equal(g.player.x, x + Math.min(3, Math.ceil(i / 2)));
      assert.ok(!g.events.includes('fire'));
    }
  });
}

test('16–17: cancellation discards only the current drag, a tap can fire during cooldown', () => {
  const p = surface();
  p.key('Enter');
  const g = p.flow.game, { x, y } = g.player;
  p.send('touchstart', 35, [1, 100, 100]);
  p.send('touchend', 45, [1, 124, 100]);
  p.send('touchstart', 46, [1, 100, 100]);
  p.send('touchmove', 48, [1, 100, 124]);
  p.send('touchcancel', 50, [1, 100, 124]);
  p.tick();
  assert.equal(g.player.x, x + 1);
  p.tap(200, 150);
  p.tick();
  assert.ok(g.events.includes('fire'));
  assert.equal(g.player.x, x + 1);
  for (let i = 0; i < 5; i++) p.tick();
  assert.deepEqual([g.player.x, g.player.y], [x + 2, y]);
});

for (const transition of ['life', 'level']) {
  test('16–17: clear released steps on change of ' + transition, () => {
    const p = surface();
    p.key('Enter');
    const g = p.flow.game, { x, y } = g.player;
    p.send('touchstart', 35, [1, 100, 100]);
    p.send('touchend', 45, [1, 148, 100]);
    p.tick();
    assert.equal(g.player.x, x + 1);
    if (transition === 'life') g.hunters.push({ x: x + 1, y });
    else {
      g.hives = [{ x: x + 3, y, hp: 1, wait: 50 }];
      g.shots.push({ x: x + 2, y, facing: 2 });
    }
    p.tick();
    if (transition === 'life') assert.ok(g.events.includes('lifeLost'));
    else assert.equal(g.level.number, 2);
    const start = [g.player.x, g.player.y];
    for (let i = 0; i < 6; i++) p.tick();
    assert.deepEqual([g.player.x, g.player.y], start);
  });
}
