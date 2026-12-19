'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const surface = require('./touch.test.js');

function drag(options) {
  const p = surface(options);
  p.key('Enter');
  const g = p.flow.game;
  const { x, y } = g.player;
  for (let i = 1; i <= 5; i++) {
    const row = g.level.rows[y + i];
    g.level.rows[y + i] = row.slice(0, x) + "." + row.slice(x + 1);
  }
  p.send('touchstart', 0, [1, 100, 100]);
  function move(dx, dy) { p.send('touchmove', 10, [1, 100 + dx, 100 + dy]); }
  function after(n, dx, dy) {
    for (let i = 0; i < n; i++) p.tick();
    assert.deepEqual([g.player.x - x, g.player.y - y], [dx, dy]);
  }
  return { p, g, move, after };
}

test('16: a straight drag earns exactly three rows even through cooldown and a hold', () => {
  const { move, after } = drag();
  move(0, 12); after(1, 0, 1);
  move(0, 36); after(2, 0, 1);
  after(3, 0, 2); after(5, 0, 3);
  move(0, 24); after(5, 0, 2);
});

test('16: a turn uses residual distance and a reverse cancels a waiting stride', () => {
  const { move, after } = drag();
  move(24, 0); move(12, 0); move(18, 11);
  after(1, 1, 0); after(2, 2, 1); after(4, 2, 1);
});

test('16: displayed cell width above the floor is frozen at contact', () => {
  const { move, after } = drag({ innerWidth: 1280, innerHeight: 800 });
  move(15.99, 0); after(1, 0, 0);
  move(16, 0); after(5, 1, 0);
});

test('16: a blocked attempt is spent and a cancelled contact drops remaining steps', () => {
  const { p, g, move, after } = drag();
  const { x, y } = g.player, row = g.level.rows[y];
  g.level.rows[y] = row.slice(0, x + 1) + '#' + row.slice(x + 2);
  move(12, 0); after(1, 0, 0);
  g.level.rows[y] = row;
  after(1, 0, 0);
  move(48, 0); after(1, 1, 0);
  p.send('touchcancel', 15, [1, 148, 100]); after(5, 1, 0);
});
