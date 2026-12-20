'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const surface = require('./touch.test.js');

function drag(options) {
  const p = surface(options);
  p.key('Enter');
  const g = p.flow.game;
  const { x, y } = g.player;
  for (let i = -2; i <= 3; i++) {
    const row = g.level.rows[y + i];
    g.level.rows[y + i] = row.slice(0, x - 2) + "......" + row.slice(x + 4);
  }
  p.send('touchstart', 0, [1, 100, 100]);
  function move(dx, dy) { p.send('touchmove', 10, [1, 100 + dx, 100 + dy]); }
  function after(n, dx, dy) {
    for (let i = 0; i < n; i++) p.tick();
    assert.deepEqual([g.player.x - x, g.player.y - y], [dx, dy]);
  }
  return { p, g, move, after };
}

test('16: a stationary hold repeats through cooldown and stops on lift', () => {
  const { p, move, after } = drag();
  move(0, 12); after(1, 0, 1); after(2, 0, 1); after(3, 0, 2);
  after(1, 0, 3);
  p.send('touchend', 250, [1, 160, 100]); after(6, 0, 3);
});

test('16: turns use the original anchor, recenter stops and clears angular memory', () => {
  const { move, after, p } = drag();
  move(36, 0); move(36, -12); move(12, -12); after(1, 1, -1);
  move(-12, 0); after(3, 0, -1);
  move(0, 0); after(4, 0, -1);
  move(-20, 12); after(1, -1, 0);
  p.send('touchcancel', 60, [1, 80, 112]); after(5, -1, 0);
});

test('16: radius is in CSS pixels across views and DPR', () => {
  for (const devicePixelRatio of [1, 2, 3]) {
    const { move, after } = drag({ innerWidth: 1280, innerHeight: 800, devicePixelRatio });
    move(11.99, 0); after(1, 0, 0);
    move(12, 0); after(1, 1, 0);
    move(11.99, 0); after(3, 1, 0);
  }
});

const vectors = [[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
function checkAngle(start, angle, expected) {
  const { move, after } = drag();
  function aim(a) {
    const radians = a * Math.PI / 180;
    move(40 * Math.cos(radians), 40 * Math.sin(radians));
  }
  if (start !== null) aim(start);
  aim(angle);
  after(1, ...vectors[(expected + 8) % 8]);
}

test('16: 60 degree cardinals own ties, 30 degree diagonals own interiors', () => {
  for (let i = 0; i < 8; i += 2) for (const sign of [-1, 1]) {
    for (const delta of [-0.01, 0, 0.01]) {
      checkAngle(null, i * 45 + sign * (30 + delta), delta > 0 ? i + sign : i);
    }
  }
});

test('16: hysteresis holds through five degrees on either side of every sector', () => {
  for (let i = 0; i < 8; i++) for (const sign of [-1, 1]) {
    for (const delta of [-0.01, 0, 0.01]) {
      checkAngle(i * 45, i * 45 + sign * ((i % 2 ? 20 : 35) + delta), delta > 0 ? i + sign : i);
    }
  }
});

test('16: blocked hold retries only while down, blocked flick is spent', () => {
  for (const hold of [false, true]) {
    const { p, g, move, after } = drag();
    const { x, y } = g.player, row = g.level.rows[y];
    g.level.rows[y] = row.slice(0, x + 1) + '#' + row.slice(x + 2);
    move(48, 0);
    if (!hold) p.send('touchend', 15, [1, 148, 100]);
    after(1, 0, 0);
    g.level.rows[y] = row;
    after(1, Number(hold), 0);
    if (hold) p.send('touchcancel', 20, [1, 148, 100]);
    after(5, Number(hold), 0);
  }
});
