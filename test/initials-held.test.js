'use strict';

// v0.5.0 item 21 (brief revision 3): a letter or digit held when a game ends types nothing into the
// initials until it is released and pressed again.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const page = require('./touch-baseline.test.js');

function playing() {
  const p = page();
  p.key('Enter');
  p.flow.game.hunters = [];
  p.flow.game.hives = [{ x: 1, y: 1, hp: 3, wait: 100000 }];
  p.flow.game.score = 50;
  return p;
}

// A key event as a browser sends it, then one tick.
function send(p, type, key, code, repeat) {
  p.events[type]({ key, code, repeat: repeat === true, preventDefault() {} });
  p.tick();
}

const down = (p, key, code, repeat) => send(p, 'keydown', key, code, repeat);
const up = (p, key, code) => send(p, 'keyup', key, code);

const ENDS = {
  'the last life': (p) => {
    p.flow.game.lives = 1;
    p.flow.game.hunters = [{ x: p.flow.game.player.x, y: p.flow.game.player.y }];
    p.tick();
  },
  'END GAME': (p) => {
    for (const [key, code] of [['Escape', 'Escape'], ['ArrowUp', 'ArrowUp'], ['Enter', 'Enter']]) {
      down(p, key, code);
      up(p, key, code);
    }
  },
};

// Mapped and unmapped letters and a digit: key, its Shift key and the physical code.
const KEYS = [['b', 'B', 'KeyB'], ['e', 'E', 'KeyE'], ['m', 'M', 'KeyM'], ['7', '&', 'Digit7'], ['q', 'Q', 'KeyQ']];

for (const [name, end] of Object.entries(ENDS)) {
  test('21: a letter or digit held at ' + name + ' types nothing until released and pressed again', () => {
    for (const [key, shifted, code] of KEYS) {
      const p = playing();
      down(p, key, code);
      end(p);
      assert.equal(p.flow.mode, 'entry', key);
      assert.equal(p.flow.entry, '', key);
      down(p, key, code, true);
      down(p, shifted, code, true);
      assert.equal(p.flow.entry, '', key + ' still held');
      up(p, shifted, code);
      down(p, key, code);
      assert.equal(p.flow.entry, key.toUpperCase(), key + ' pressed again');
      down(p, key, code, true);
      assert.equal(p.flow.entry, (key + key).toUpperCase(), key + ' repeats as before');
    }
  });
}

test('21: only what was held is silent; keys released before the end type as before', () => {
  const p = playing();
  down(p, 'b', 'KeyB');
  down(p, 'n', 'KeyN');
  up(p, 'n', 'KeyN');
  ENDS['END GAME'](p);
  down(p, 'n', 'KeyN');
  assert.equal(p.flow.entry, 'N');
  down(p, 'b', 'KeyB', true);
  assert.equal(p.flow.entry, 'N');
  down(p, '3', 'Digit3');
  assert.equal(p.flow.entry, 'N3');
});

test('21: without a key code the character names the key, in either case', () => {
  const p = playing();
  down(p, 'b');
  ENDS['the last life'](p);
  down(p, 'B', undefined, true);
  assert.equal(p.flow.entry, '');
  up(p, 'B');
  down(p, 'b');
  assert.equal(p.flow.entry, 'B');
});

test('21: a key held through a lost focus stays silent, and a release the page never saw ends with the next press', () => {
  const p = playing();
  down(p, 'b', 'KeyB');
  p.events.blur();
  p.tick();
  assert.equal(p.flow.mode, 'paused', 'the blur paused the game');
  for (const key of ['ArrowUp', 'Enter']) {
    down(p, key, key);
    up(p, key, key);
  }
  assert.equal(p.flow.mode, 'entry');
  down(p, 'b', 'KeyB', true);
  assert.equal(p.flow.entry, '');
  p.events.blur();
  down(p, 'b', 'KeyB');
  assert.equal(p.flow.entry, 'B');
});

test('21: a key first pressed with Ctrl, Alt or Shift down is held all the same', () => {
  const cases = [
    ['b', 'KeyB', { ctrlKey: true }, 'b'],
    ['∫', 'KeyB', { altKey: true }, 'b'],
    ['&', 'Digit7', { shiftKey: true }, '7'],
  ];
  for (const [first, code, modifier, plain] of cases) {
    const p = playing();
    p.events.keydown({ key: first, code, preventDefault() {}, ...modifier });
    p.tick();
    ENDS['the last life'](p);
    assert.equal(p.flow.mode, 'entry');
    down(p, plain, code, true);
    assert.equal(p.flow.entry, '', first + ' still held');
    up(p, plain, code);
    down(p, plain, code);
    assert.equal(p.flow.entry, plain.toUpperCase());
  }
});
