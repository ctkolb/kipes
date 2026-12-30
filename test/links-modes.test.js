'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');

// v0.6.0 item 1: the player of these tests has seen the instructions.
const returning = (h) => { h.flow.firstPlay = null; return h; };

test('Clicks on the link cells of every other screen open nothing', () => {
  const events = {};
  const opens = [];
  const listen = (name, fn) => { events[name] = fn; };
  const canvas = { style: {}, addEventListener: listen, getContext: () => ({ putImageData() {} }) };
  const win = {
    innerWidth: 640, innerHeight: 400, devicePixelRatio: 1,
    document: { body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas },
    ImageData: class {}, addEventListener: listen,
    open(...args) { opens.push(args); return null; },
  };
  const { flow, keys } = returning(api.boot(win, { seed: 42 }));
  const steps = {
    settings: [{ menuY: 1 }, { menuY: 1 }, { enter: true }],
    scores: [{ escape: true }, { menuY: 1 }, { enter: true }],
    playing: [{ escape: true }, { menuY: 1 }, { menuY: 1 }, { enter: true }],
    paused: [{ pause: true }],
    'paused settings': [{ menuY: 1 }, { enter: true }],
    gameover: [{ escape: true }, { menuY: 1 }, { enter: true }],
  };
  const modes = { 'paused settings': 'settings' };
  for (const [name, inputs] of Object.entries(steps)) {
    for (const input of inputs) api.flowStep(flow, input);
    assert.equal(flow.mode, modes[name] || name);
    if (name === 'gameover') {
      // The same screen while the initials are typed.
      for (const mode of ['entry', 'gameover']) {
        flow.mode = mode;
        events.resize();
        for (const [x, y, n] of [[60, 22, 17], [53, 13, 6]]) {
          for (let i = 0; i < n; i++) events.click({ offsetX: (x + i) * 8 + 4, offsetY: y * 16 + 8 });
        }
      }
    } else {
      events.resize();
      for (const [x, y, n] of [[60, 22, 17], [53, 13, 6]]) {
        for (let i = 0; i < n; i++) events.click({ offsetX: (x + i) * 8 + 4, offsetY: y * 16 + 8 });
      }
    }
    assert.deepEqual(opens, [], name);
    keys.pressed.length = 0;
  }
});
