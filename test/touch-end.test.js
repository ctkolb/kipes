'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const surface = require('./touch.test.js');

function idle(p, ticks) {
  for (let i = 0; i < ticks; i++) p.tick();
}

function lastShot(score) {
  const p = surface();
  p.cell(31, 11);
  const g = p.flow.game;
  g.lives = 1;
  g.score = score;
  g.hunters.push({ x: g.player.x, y: g.player.y });
  p.cell(65, 21);
  assert.ok(g.events.includes('fire'));
  assert.ok(g.events.includes('lifeLost'));
  assert.equal(g.lives, 0);
  assert.equal(p.flow.mode, score ? 'entry' : 'gameover');
  return p;
}

for (const score of [50, 0]) {
  const mode = score ? 'entry' : 'gameover';
  test('6, 8: a fire tap after 200 ms cannot dismiss ' + mode, () => {
    const p = lastShot(score);
    const before = p.bytes();
    idle(p, 6);
    p.cell(65, 21);
    assert.equal(p.flow.mode, mode);
    idle(p, 7);
    // Begins on tick 14 and ends after tick 15. It must never be queued.
    p.send('touchstart', p.now(), [1, 524, 344]); // v0.6.0 item 7
    idle(p, 2);
    p.send('touchend', p.now(), [1, 524, 344]);
    p.tick();
    assert.equal(p.flow.mode, mode);
    assert.equal(p.bytes(), before);
    p.cell(65, 21);
    if (score) {
      assert.equal(p.flow.mode, 'gameover');
      p.cell(65, 21);
      assert.equal(p.flow.mode, 'gameover');
      idle(p, 14);
      p.cell(65, 21);
    }
    assert.equal(p.flow.mode, 'title');
    assert.equal(p.bytes(), before);
  });
}

test('8: quitting to entry protects slots and OK, then saving protects game over', () => {
  const p = surface({}, { mazearcade_settings: api.encodeSettings({ ...api.defaultSettings(), name: 'X' }) });
  p.cell(31, 11);
  p.flow.game.score = 50;
  p.cell(79, 0); p.cell(50, 14);
  assert.equal(p.flow.mode, 'entry');
  const before = p.bytes();
  p.cell(18, 21);
  assert.equal(p.flow.entry, 'X');
  p.cell(52, 21);
  idle(p, 13);
  assert.equal(p.flow.mode, 'entry');
  assert.equal(p.bytes(), before);
  p.cell(52, 21);
  assert.equal(p.flow.mode, 'gameover');
  assert.equal(p.flow.scores[0].name, 'X');
  const saved = p.bytes();
  p.cell(52, 21);
  assert.equal(p.flow.mode, 'gameover');
  assert.equal(p.bytes(), saved);
});

test('8, 10: keyboard entry, save and return work immediately', () => {
  const p = lastShot(50);
  p.key('z');
  assert.equal(p.flow.entry, 'Z');
  p.key('Enter');
  assert.equal(p.flow.mode, 'gameover');
  assert.equal(p.flow.scores[0].name, 'Z');
  p.key('Enter');
  assert.equal(p.flow.mode, 'title');
});
