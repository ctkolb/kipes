'use strict';

// v0.5.0 item 18 (D-16): W A S D move and navigate menus as the arrow keys do.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const page = require('./touch-baseline.test.js');

const PAIRS = [['w', 'ArrowUp', 0, -1], ['a', 'ArrowLeft', -1, 0], ['s', 'ArrowDown', 0, 1], ['d', 'ArrowRight', 1, 0]];

function holding(...names) {
  const keys = api.createKeys();
  for (const key of names) api.pressKey(keys, { key });
  return keys;
}

function vector(...names) {
  const { dx, dy } = api.sampleInput(holding(...names));
  return [dx, dy];
}

test('18: each letter, in either case, is its arrow: held direction and menu press', () => {
  for (const [letter, arrow, dx, dy] of PAIRS) {
    for (const key of [letter, letter.toUpperCase()]) {
      assert.equal(api.keyName({ key }), letter);
      const keys = api.createKeys();
      assert.equal(api.pressKey(keys, { key }), true, key + ' is mapped');
      const got = api.sampleInput(keys);
      const same = api.sampleInput(holding(arrow));
      // The typed letter is kept for the initials; all else is as the arrow.
      assert.deepEqual({ ...got, typed: [] }, same, key);
      assert.deepEqual(got.typed, [letter.toUpperCase()]);
      assert.deepEqual([got.dx, got.dy], [dx, dy]);
      api.releaseKey(keys, { key: letter.toUpperCase() });
      assert.deepEqual([api.sampleInput(keys).dx, api.sampleInput(keys).dy], [0, 0], key + ' released');
    }
  }
});

test('18: two held give a diagonal, opposites cancel, and a key held with its arrow counts once', () => {
  assert.deepEqual(vector('w', 'a'), [-1, -1]);
  assert.deepEqual(vector('w', 'd'), [1, -1]);
  assert.deepEqual(vector('s', 'a'), [-1, 1]);
  assert.deepEqual(vector('s', 'd'), [1, 1]);
  assert.deepEqual(vector('w', 's'), [0, 0]);
  assert.deepEqual(vector('a', 'ArrowRight'), [0, 0]);
  for (const [letter, arrow, dx, dy] of PAIRS) assert.deepEqual(vector(letter, arrow), [dx, dy]);
  assert.deepEqual(vector('w', 'ArrowUp', 'd', 'ArrowRight', 'e', 'PageUp'), [1, -1]);
});

test('18: arrows and letters held together move one cell per step', () => {
  const a = api.newGame(5);
  const b = api.newGame(5);
  const both = holding('d', 'ArrowRight', 's', 'ArrowDown');
  const one = holding('ArrowRight', 'ArrowDown');
  let moved = 0;
  for (let i = 0; i < 30; i++) {
    const before = [a.player.x, a.player.y];
    api.step(a, api.sampleInput(both));
    api.step(b, api.sampleInput(one));
    assert.ok(Math.abs(a.player.x - before[0]) <= 1 && Math.abs(a.player.y - before[1]) <= 1);
    if (a.player.x !== before[0] || a.player.y !== before[1]) moved++;
    assert.deepEqual(a.player, b.player);
  }
  assert.ok(moved > 0);
});

function tap(flow, key) {
  const keys = api.createKeys();
  api.pressKey(keys, { key });
  api.releaseKey(keys, { key });
  api.flowStep(flow, api.sampleInput(keys));
}

test('18: the letters work the title, settings and pause menus', () => {
  const flow = api.createFlow(1);
  tap(flow, 's');
  assert.equal(flow.cursor, 1);
  const skill = flow.settings.skill;
  tap(flow, 'd');
  assert.notEqual(flow.settings.skill, skill);
  tap(flow, 'A');
  assert.equal(flow.settings.skill, skill);
  tap(flow, 's');
  tap(flow, 'Enter');
  assert.equal(flow.mode, 'settings');
  tap(flow, 's');
  tap(flow, 's');
  tap(flow, 's'); // v0.6.0 amendment 1: SOUND is the fourth row
  assert.equal(flow.cursor, 3);
  tap(flow, 'd');
  assert.equal(flow.settings.sound, false);
  tap(flow, 'w');
  assert.equal(flow.cursor, 2);
  tap(flow, 'Escape');
  tap(flow, 'w');
  tap(flow, 'w');
  assert.equal(flow.cursor, 0);
  tap(flow, 'Enter');
  tap(flow, 'p');
  tap(flow, 's');
  assert.deepEqual([flow.mode, flow.cursor], ['paused', 1]);
  tap(flow, 'w');
  assert.equal(flow.cursor, 0);
});

test('18: a held letter repeats in a menu as a held arrow does, until Enter', () => {
  const keys = api.createKeys();
  api.pressKey(keys, { key: 's' });
  assert.equal(api.sampleInput(keys).menuY, 1);
  api.pressKey(keys, { key: 's', repeat: true });
  assert.equal(api.sampleInput(keys).menuY, 1, 'repeat');
  api.pressKey(keys, { key: 'Enter' });
  api.sampleInput(keys);
  api.pressKey(keys, { key: 's', repeat: true });
  assert.equal(api.sampleInput(keys).menuY, 0, 'no repeat into the next screen');
});

test('18: initials entry types the letters, and the page keeps them from the browser', () => {
  const p = page();
  p.key('Enter');
  p.flow.game.score = 50;
  p.key('p');
  p.key('s');
  p.key('s');
  p.key('Enter');
  assert.equal(p.flow.mode, 'entry');
  for (const key of ['w', 'a', 'S']) p.key(key);
  assert.equal(p.flow.entry, 'WAS');
  p.key('Backspace');
  p.key('d');
  for (let i = 0; i < 6; i++) p.tick();
  p.key('Enter');
  assert.deepEqual([p.flow.mode, p.flow.scores[0].name], ['gameover', 'WAD']);
  for (const key of ['w', 'a', 's', 'd', 'W']) {
    let prevented = 0;
    p.events.keydown({ key, preventDefault: () => prevented++ });
    p.events.keyup({ key });
    p.events.keydown({ key, ctrlKey: true, preventDefault: () => prevented++ });
    p.events.keydown({ key, metaKey: true, preventDefault: () => prevented++ });
    assert.equal(prevented, 1, key);
  }
});

function line(b, y) {
  return String.fromCharCode(...b.codes.slice(y * b.cols, (y + 1) * b.cols));
}

test('18: the in-game help leads with WASD and names the arrows', () => {
  const title = api.screenFor(api.createFlow(1));
  assert.ok(line(title, 16).includes('  WASD OR ARROWS MOVE   SPACE FIRES   P PAUSES   M MUTES  '), line(title, 16));
  const flow = api.createFlow(1);
  flow.mode = 'settings';
  const settings = api.screenFor(flow);
  assert.ok(line(settings, 24).includes(' W/S OR UP/DOWN SELECT   A/D OR LEFT/RIGHT CHANGE   ESC GOES BACK '), line(settings, 24));
  for (const b of [title, settings]) for (const c of b.codes) assert.ok(api.hasGlyph(c), 'glyph ' + c);
});

test('18: a letter held with its own arrow adds nothing against the opposite arrow', () => {
  const opposite = { w: 'ArrowDown', a: 'ArrowRight', s: 'ArrowUp', d: 'ArrowLeft' };
  for (const [letter, arrow] of PAIRS) {
    for (const key of [letter, letter.toUpperCase()]) {
      assert.deepEqual(vector(arrow, opposite[letter], key), [0, 0], key + ' with both arrows');
    }
  }
});

// A game one tick from losing its last life, with `key` held since play.
function lastLife(key, score = 50) {
  const p = page();
  p.key('Enter');
  p.events.keydown({ key, repeat: false });
  p.tick();
  const g = p.flow.game;
  Object.assign(g, { score, lives: 1, bolts: [{ x: g.player.x, y: g.player.y, facing: 2, wait: 0 }] });
  g.player.moveWait = 1;
  p.tick();
  assert.equal(p.flow.mode, score > 0 ? 'entry' : 'gameover');
  return p;
}

function send(p, type, key, repeat) {
  p.events[type]({ key, repeat });
  p.tick();
}

test('18: a letter held on the final hit types nothing until released and pressed again', () => {
  for (const key of ['w', 'a', 's', 'd', 'W']) {
    const p = lastLife(key);
    for (let i = 0; i < 3; i++) send(p, 'keydown', key, true);
    assert.equal(p.flow.entry, '', key + ' still held');
    send(p, 'keyup', key);
    send(p, 'keydown', key, false);
    send(p, 'keydown', key, true);
    assert.equal(p.flow.entry, key.toUpperCase().repeat(2), key + ' pressed again, then repeating');
  }
});

test('18: losing focus does not let the held letter type, and a release missed meanwhile is no bar', () => {
  const p = lastLife('w');
  p.events.blur();
  send(p, 'keydown', 'w', true);
  send(p, 'keydown', 'W', true);
  assert.equal(p.flow.entry, '', 'still held after focus returns');
  p.events.blur();
  send(p, 'keydown', 'w', false);
  assert.equal(p.flow.entry, 'W', 'released unseen, then pressed again');
});

test('18: only the letter held is silent, and it stays silent into a later game', () => {
  const p = lastLife('a');
  send(p, 'keydown', 'd', false);
  assert.equal(p.flow.entry, 'D', 'another letter types');
  send(p, 'keydown', 'a', true);
  assert.equal(p.flow.entry, 'D');

  const q = lastLife('s', 0);
  for (let i = 0; i < 20; i++) q.tick();
  q.key('Enter');
  q.key('Enter');
  q.flow.game.score = 50;
  q.key('p');
  q.key('ArrowUp');
  q.key('Enter');
  assert.equal(q.flow.mode, 'entry');
  const name = q.flow.entry;
  send(q, 'keydown', 's', true);
  assert.equal(q.flow.entry, name, 'held since the first game');
});
