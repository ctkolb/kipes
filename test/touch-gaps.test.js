'use strict';

// Proposed by the reviewer (kipes-S2-R-CODE-r9, finding F4): two rules that the suite at 0e0b857 does not pin.
const test = require('node:test');
const assert = require('node:assert/strict');
const surface = require('./touch.test.js');

test('6, 8: blur outside play discards a touch in progress without activation', () => {
  const p = surface();
  p.send('touchstart', 0, [1, 31.5 * 8, 11.5 * 16]);
  p.events.blur();
  p.send('touchend', 50, [1, 31.5 * 8, 11.5 * 16]);
  p.tick();
  assert.equal(p.flow.mode, 'title');
  p.cell(31, 15);
  assert.equal(p.flow.mode, 'about');
  p.send('touchstart', 0, [1, 55.5 * 8, 13.5 * 16]);
  p.events.blur();
  p.send('touchend', 50, [1, 55.5 * 8, 13.5 * 16]);
  assert.deepEqual(p.opens, []);
});

test('8, 10: a key press sampled on the same tick as a menu tap keeps its own effect and the tap waits one tick', () => {
  const p = surface();
  const skill = p.flow.settings.skill;
  p.events.keydown({ key: 'ArrowDown' }); p.events.keyup({ key: 'ArrowDown' });
  p.tap(31.5 * 8, 11.5 * 16);
  p.tick();
  assert.equal(p.flow.mode, 'title');
  assert.equal(p.flow.cursor, 1);
  assert.equal(p.flow.settings.skill, skill);
  p.tick();
  assert.equal(p.flow.mode, 'playing');
  p.flow.game.score = 50;
  p.cell(79, 0); p.cell(50, 14);
  assert.equal(p.flow.mode, 'entry');
  for (let i = 0; i < 15; i++) p.tick();
  p.events.keydown({ key: 'z' }); p.events.keyup({ key: 'z' });
  p.send('touchstart', 0, [1, 28.5 * 8, 21.5 * 16]); p.send('touchend', 50, [1, 28.5 * 8, 21.5 * 16]);
  p.tick();
  assert.equal(p.flow.entry, 'Z');
});
