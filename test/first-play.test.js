'use strict';

// v0.6.0 items 1-4 (D-18): the first-play instructions, the reminder and the saved "seen" value,
// in the headless flow and in the saved settings text.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const json = (v) => JSON.stringify(v);

// A new player on a page: without the touch layout the reminder follows the instructions.
function newPlayer(reminder, seed) {
  const f = api.createFlow(seed === undefined ? 9 : seed);
  f.firstPlay = { reminder: reminder };
  return f;
}

test('1: a new player’s first START GAME shows the instructions, then the reminder, then the game', () => {
  const f = newPlayer(true);
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'intro');
  assert.equal(f.game, null);
  assert.deepEqual(f.events, ['menu']);
  assert.equal(f.settings.seen, false, 'not seen until the player goes past them');
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'reminder');
  assert.equal(f.game, null);
  assert.equal(f.settings.seen, true);
  assert.deepEqual(f.events, ['menu']);
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'playing');
  assert.deepEqual(f.events, ['start']);

  // The screens take no draw from the seed: the game is the one a direct start makes.
  const direct = api.createFlow(9);
  api.flowStep(direct, { enter: true });
  assert.equal(json(f.game), json(direct.game));
  assert.deepEqual(f.rng, direct.rng);
});

test('4: without the reminder (touch layout) the instructions go straight to the game', () => {
  const f = newPlayer(false);
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'intro');
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'playing');
  assert.equal(f.settings.seen, true);
  assert.deepEqual(f.events, ['start']);
});

test('1: only enter goes on; movement, fire, pause, escape, typing and menu keys change nothing', () => {
  for (const mode of ['intro', 'reminder']) {
    const f = newPlayer(true);
    api.flowStep(f, { enter: true });
    if (mode === 'reminder') api.flowStep(f, { enter: true });
    const before = json([f.mode, f.cursor, f.back, f.settings, f.game, f.rng]);
    for (const input of [undefined, {}, { dx: 1, dy: 1, fire: true }, { pause: true }, { escape: true },
      { menuX: 1, menuY: 1, zoom: 1 }, { typed: ['A'] }]) {
      api.flowStep(f, input);
      assert.equal(json([f.mode, f.cursor, f.back, f.settings, f.game, f.rng]), before, mode + ' ' + json(input));
      assert.deepEqual(f.events, []);
    }
  }
});

test('1: a player who has seen them starts at once, and so does every later game', () => {
  const f = newPlayer(true);
  f.settings.seen = true;
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'playing');

  const g = newPlayer(true);
  for (let i = 0; i < 3; i++) api.flowStep(g, { enter: true });
  assert.equal(g.mode, 'playing');
  api.flowStep(g, { pause: true });
  api.flowStep(g, { menuY: -1 });
  api.flowStep(g, { enter: true });
  if (g.mode === 'entry') api.flowStep(g, { escape: true });
  api.flowStep(g, { enter: true });
  assert.equal(g.mode, 'title');
  api.flowStep(g, { enter: true });
  assert.equal(g.mode, 'playing');
});

test('1: a flow that no page has marked for first play starts at once', () => {
  const f = api.createFlow(9);
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'playing');
});

test('1: the other title rows open as before for a new player', () => {
  for (const [row, mode] of [[2, 'settings'], [3, 'scores'], [4, 'about']]) {
    const f = newPlayer(true);
    f.cursor = row;
    api.flowStep(f, { enter: true });
    assert.equal(f.mode, mode);
    assert.equal(f.settings.seen, false);
  }
});

// ---- item 4: the saved value ----

test('4: "seen" is a last .H1 part; without it the saved text is the v0.5.0 text', () => {
  assert.equal(api.defaultSettings().seen, false);
  assert.equal(api.encodeSettings(api.defaultSettings()), 'v1.1.0.1.3.2047.');
  for (const scroll of [0, 1]) {
    for (const fire of [true, false]) {
      for (const lighting of [true, false]) {
        for (const name of ['', 'CTK']) {
          const st = api.defaultSettings();
          Object.assign(st, { scroll, lighting, name });
          st.sfx.shooterFire = fire;
          const without = api.encodeSettings(st);
          st.seen = true;
          assert.equal(api.encodeSettings(st), without + '.H1');
          assert.deepEqual(api.decodeSettings(without + '.H1'), st, without);
          assert.equal(api.decodeSettings(without).seen, false, without);
        }
      }
    }
  }
});

test('4: settings saved by v0.2.0 to v0.5.0 load unchanged, not yet seen', () => {
  const old = ['v1.2.4.0.5.2047.CTK', 'v1.2.4.0.5.2047.CTK.1', 'v1.2.4.0.5.2046.CTK.x1', 'v1.2.4.0.5.2047.CTK.1.x3',
    'v1.2.4.0.5.2047.CTK.L0', 'v1.2.4.0.5.2047.CTK.1.x3.L0'];
  for (const text of old) {
    const st = api.decodeSettings(text);
    assert.deepEqual([st.skill, st.zoom, st.sound, st.volume, st.name, st.seen], [2, 4, false, 5, 'CTK', false], text);
    assert.equal(api.encodeSettings(st), text);
  }
});

test('4: a damaged ending gives the defaults', () => {
  for (const end of ['.H0', '.H2', '.H1.L0', '.H1.H1', '.h1']) {
    assert.deepEqual(api.decodeSettings('v1.2.4.0.5.2047.CTK' + end), api.defaultSettings(), end);
  }
});
