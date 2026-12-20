'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const surface = require('./touch.test.js');

for (const moved of [false, true]) {
  test('16–17: lift between samples retains only a flick, move event ' + moved, () => {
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
      assert.equal(g.player.x, x + Number(moved));
      assert.ok(!g.events.includes('fire'));
    }
  });
}

test('16–17: cancellation discards only the current drag, a tap can fire during cooldown', () => {
  const p = surface();
  p.key('Enter');
  const g = p.flow.game, { x, y } = g.player;
  p.send('touchstart', 35, [1, 100, 100]);
  p.send('touchmove', 40, [1, 124, 100]);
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
  assert.deepEqual([g.player.x, g.player.y], [x + 1, y]);
});

for (const transition of ['life', 'level']) {
  test('16–17: clear released steps on change of ' + transition, () => {
    const p = surface();
    p.key('Enter');
    const g = p.flow.game, { x, y } = g.player;
    p.send('touchstart', 35, [1, 100, 100]);
    p.send('touchmove', 40, [1, 148, 100]);
    p.send('touchend', 45, [1, 148, 100]);
    p.tick();
    assert.equal(g.player.x, x + 1);
    flick(p, 36, 0);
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

function flick(p, dx, dy) {
  p.send('touchstart', 70, [1, 100, 100]);
  p.send('touchmove', 75, [1, 100 + dx, 100 + dy]);
  p.send('touchend', 80, [1, 100 + dx, 100 + dy]);
}

test('16–17: opposite lift jitter cannot undo a flick or extend a sampled hold', () => {
  for (const sampled of [false, true]) {
    const p = surface();
    p.key('Enter');
    const g = p.flow.game, { x, y } = g.player;
    p.send('touchstart', 35, [1, 100, 100]);
    p.send('touchmove', 40, [1, 112, 100]);
    if (sampled) p.tick();
    p.send('touchend', 69, [1, 64, 100]);
    p.events.frame(240);
    assert.deepEqual([g.player.x, g.player.y, g.shots.length], [x + 1, y, 0]);
  }
});

test('16–17: latest flick wins during cooldown, active hold takes priority', () => {
  for (const hold of [false, true]) {
    const p = surface();
    p.key('Enter');
    const g = p.flow.game, { x, y } = g.player;
    g.player.moveWait = 1;
    flick(p, 0, 12);
    flick(p, 12, 0);
    p.tick();
    assert.deepEqual([g.player.x, g.player.y], [x, y]);
    if (hold) {
      p.send('touchstart', 110, [1, 100, 100]);
      p.send('touchmove', 115, [1, 100, 112]);
    }
    p.tick();
    if (hold) p.send('touchend', 150, [1, 100, 112]);
    for (let i = 0; i < 6; i++) p.tick();
    assert.deepEqual([g.player.x, g.player.y], hold ? [x, y + 1] : [x + 1, y]);
  }
});
