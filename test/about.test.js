'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');

// v0.6.0 item 1: the player of these tests has seen the instructions.
const returning = (h) => { h.flow.firstPlay = null; return h; };

test('Title keeps the first four rows, their actions and the saved best score', () => {
  const labels = ['START GAME', 'DIFFICULTY', 'SETTINGS', 'HIGH SCORES'];
  for (const [i, label] of labels.entries()) {
    const f = api.createFlow(7);
    f.scores = [{ name: 'ABC', score: 123, skill: 1, level: 1 }];
    for (let j = 0; j < i; j++) api.flowStep(f, { menuY: 1 });
    const b = api.screenFor(f);
    const at = (x, y, n) => String.fromCharCode(...b.codes.slice(y * 80 + x, y * 80 + x + n));
    assert.equal(at(31, 11 + i, label.length), label);
    assert.equal(api.get(b, 29, 11 + i).code, 0x10);
    assert.equal(at(3, 22, 14), 'TOP 000123 ABC');
    api.flowStep(f, { enter: true });
    assert.equal(f.mode, ['playing', 'title', 'settings', 'scores'][i]);
    if (i === 1) assert.equal(f.settings.skill, 2);
    if (i === 3) {
      api.flowStep(f, { escape: true });
      assert.equal(f.mode, 'title');
      assert.equal(f.cursor, 3);
      assert.deepEqual(api.screenFor(f), b);
    }
  }
});

test('Desktop clicks outside the HUD leave input alone and the pause hint toggles play', () => {
  const events = {};
  const canvas = {
    style: {}, getContext: () => ({ putImageData() {} }),
    addEventListener(type, fn) { events[type] = fn; },
  };
  const win = {
    innerWidth: 640, innerHeight: 400, ImageData: class {},
    document: { body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas },
    addEventListener() {}, open() { assert.fail('unexpected navigation'); },
  };
  const { flow, keys } = returning(api.boot(win, { seed: 7 }));
  const click = (offsetX, offsetY) => events.click({ offsetX, offsetY });
  const before = JSON.stringify({ flow, keys });
  click(1, 1);
  click(320, 240);
  assert.equal(JSON.stringify({ flow, keys }), before);
  api.flowStep(flow, { enter: true });
  const hint = api.hudLayout(flow.game, { cols: 80, rows: 25 }).find((h) => h.key === 'pause');
  for (const mode of ['paused', 'playing']) {
    const state = JSON.stringify({ flow, keys });
    click(hint.x * 8, 16);
    assert.equal(JSON.stringify({ flow, keys }), state);
    click(hint.x * 8, 0);
    api.flowStep(flow, api.sampleInput(keys));
    assert.equal(flow.mode, mode);
  }
});
