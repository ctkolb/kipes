'use strict';

// v0.6.0 item 7: the game-over and initials screens ignore a touch that starts in the first half second
// after they were first drawn, however many ticks ran in that time. Frames and touch events are driven
// by the test with their own times; no real phone or browser is used.

const test = require('node:test');
const assert = require('node:assert/strict');

const surface = require('./touch.test.js');

const HALF_MS = 500;
const STEP = 1000 / 30;
const PHONE = { navigator: { maxTouchPoints: 1, userAgent: 'Chrome/140' } };

// A game that ends on the first of the five ticks of one late frame. Returns the page, the time that
// frame first drew the end screen, and frames(until), which draws a frame every tick up to a time.
function endedInLateFrame(score) {
  const p = surface(PHONE);
  p.key('Enter');
  p.flow.game.score = score;
  // By touch: the status bar pauses, and the tap on END GAME waits for the late frame.
  p.cell(5, 0, 2);
  assert.equal(p.flow.mode, 'paused');
  p.tap(14.5 * 16, 7.5 * 32);
  let now = 2 * STEP + 200;
  p.events.frame(now);
  const drawn = now;
  const frames = (until) => {
    while (now + STEP < until) p.events.frame(now += STEP);
  };
  return { p, drawn, frames };
}

// A tap of a tenth of a second on doubled cell (x, y), starting at time `at`.
function tapAt(game, x, y, at) {
  const { p, frames } = game;
  const point = [1, (x + 0.5) * 16, (y + 0.5) * 32];
  frames(at);
  p.send('touchstart', at, point);
  p.send('touchend', at + 100, point);
  p.events.frame(at + 100);
  // The frames that follow take the tap on their next tick.
  p.events.frame(at + 140);
}

test('7: a late frame does not shorten the wait on the game-over screen', () => {
  for (const early of [100, 400, HALF_MS - 1]) {
    const game = endedInLateFrame(0);
    assert.equal(game.p.flow.mode, 'gameover');
    tapAt(game, 5, 5, game.drawn + early);
    assert.equal(game.p.flow.mode, 'gameover', 'a tap ' + early + ' ms after the screen appeared');
  }
  const game = endedInLateFrame(0);
  tapAt(game, 5, 5, game.drawn + HALF_MS);
  assert.equal(game.p.flow.mode, 'title');
});

test('7: nor on the initials screen, and a finger that went down too soon stays ignored', () => {
  const early = endedInLateFrame(50);
  assert.equal(early.p.flow.mode, 'entry');
  tapAt(early, 3, 9, early.drawn + 400);
  assert.equal(early.p.flow.entry, '');
  const held = endedInLateFrame(50);
  const point = [1, 3.5 * 16, 9.5 * 32];
  held.frames(held.drawn + 450);
  held.p.send('touchstart', held.drawn + 450, point);
  held.frames(held.drawn + 600);
  held.p.send('touchend', held.drawn + 600, point);
  held.p.events.frame(held.drawn + 640);
  assert.equal(held.p.flow.entry, '');
  const late = endedInLateFrame(50);
  tapAt(late, 3, 9, late.drawn + HALF_MS);
  assert.equal(late.p.flow.entry, 'A');
});

test('7: the game-over screen that follows the initials has its own wait from when it appears', () => {
  const game = endedInLateFrame(50);
  const { p } = game;
  tapAt(game, 3, 9, game.drawn + HALF_MS);
  // OK saves the initial; the next screen appears on the tick after the tap.
  let at = game.drawn + HALF_MS + 200;
  game.frames(at);
  p.send('touchstart', at, [1, 25.5 * 16, 9.5 * 32]);
  p.send('touchend', at + 50, [1, 25.5 * 16, 9.5 * 32]);
  const drawn = at + 250;
  p.events.frame(drawn);
  assert.equal(p.flow.mode, 'gameover');
  const next = { p, frames: (until) => { for (let now = drawn; now + STEP < until;) p.events.frame(now += STEP); } };
  p.send('touchstart', drawn + 400, [1, 80, 160]);
  p.send('touchend', drawn + 450, [1, 80, 160]);
  p.events.frame(drawn + 480);
  assert.equal(p.flow.mode, 'gameover');
  next.frames(drawn + HALF_MS);
  p.send('touchstart', drawn + HALF_MS, [1, 80, 160]);
  p.send('touchend', drawn + HALF_MS + 50, [1, 80, 160]);
  p.events.frame(drawn + HALF_MS + 100);
  assert.equal(p.flow.mode, 'title');
});
