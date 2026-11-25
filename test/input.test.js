'use strict';

// S7 input: CTL-1, CTL-2, CTL-4, CTL-5, CTL-6, CTL-7, CTL-8 (S7-IN1..IN7).
// Keys become simulation intent: held keys are sampled once per tick, and Enter is a press edge.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

function need() {
  for (const name of ['createKeys', 'pressKey', 'releaseKey', 'releaseAll', 'sampleInput', 'keyName']) {
    assert.equal(typeof api[name], 'function', name + ' must be exported by src/game.js');
  }
}

const ev = (key, extra) => Object.assign({ key: key, prevented: false, preventDefault() { this.prevented = true; } }, extra || {});

function holding(...keys) {
  const k = api.createKeys();
  for (const key of keys) api.pressKey(k, ev(key));
  return k;
}

const dir = (k) => {
  const s = api.sampleInput(k);
  return [s.dx, s.dy];
};

test('S7-IN1: each arrow key gives its orthogonal direction (CTL-1, CTL-2)', () => {
  need();
  assert.deepEqual(dir(holding('ArrowUp')), [0, -1]);
  assert.deepEqual(dir(holding('ArrowDown')), [0, 1]);
  assert.deepEqual(dir(holding('ArrowLeft')), [-1, 0]);
  assert.deepEqual(dir(holding('ArrowRight')), [1, 0]);
});

test('S7-IN1: the diagonal keys Home/PageUp/End/PageDown and q/e/z/c give the four diagonals', () => {
  need();
  const table = [
    [['Home', 'q', 'Q'], [-1, -1]],
    [['PageUp', 'e', 'E'], [1, -1]],
    [['End', 'z', 'Z'], [-1, 1]],
    [['PageDown', 'c', 'C'], [1, 1]],
  ];
  for (const [keys, want] of table) {
    for (const key of keys) assert.deepEqual(dir(holding(key)), want, key);
  }
});

test('S7-IN1: two arrows held give a diagonal, opposite arrows cancel, a diagonal key plus an arrow stays clamped', () => {
  need();
  assert.deepEqual(dir(holding('ArrowUp', 'ArrowRight')), [1, -1]);
  assert.deepEqual(dir(holding('ArrowDown', 'ArrowLeft')), [-1, 1]);
  assert.deepEqual(dir(holding('ArrowLeft', 'ArrowRight')), [0, 0]);
  assert.deepEqual(dir(holding('ArrowUp', 'ArrowDown')), [0, 0]);
  assert.deepEqual(dir(holding('ArrowLeft', 'ArrowRight', 'ArrowUp')), [0, -1]);
  assert.deepEqual(dir(holding('c', 'ArrowRight')), [1, 1], 'clamped, never 2');
  assert.deepEqual(dir(holding('q', 'e')), [0, -1], 'two diagonals sum to (0, -2) and clamp');
});

test('S7-IN1: no key held gives no direction and no fire', () => {
  need();
  assert.deepEqual(api.sampleInput(api.createKeys()), { enter: false, dx: 0, dy: 0, fire: false });
});

test('S7-IN2: Space held means fire, and Space released stops it; the legacy Spacebar name works', () => {
  need();
  const k = holding(' ');
  assert.equal(api.sampleInput(k).fire, true);
  assert.equal(api.sampleInput(k).fire, true, 'a held key stays fire at every sample');
  api.releaseKey(k, ev(' '));
  assert.equal(api.sampleInput(k).fire, false);
  assert.equal(api.sampleInput(holding('Spacebar')).fire, true);
  const m = holding(' ', 'ArrowLeft');
  assert.deepEqual(api.sampleInput(m), { enter: false, dx: -1, dy: 0, fire: true });
});

test('S7-IN3: sampling does not change held keys, and OS auto-repeat keydowns change nothing', () => {
  need();
  const k = holding('ArrowRight', ' ');
  const a = api.sampleInput(k);
  for (let i = 0; i < 5; i++) api.pressKey(k, ev('ArrowRight', { repeat: true }));
  const b = api.sampleInput(k);
  assert.deepEqual(a, b);
  api.releaseKey(k, ev('ArrowRight'));
  assert.deepEqual(api.sampleInput(k), { enter: false, dx: 0, dy: 0, fire: true });
});

test('S7-IN3: a press and release that happen between two samples is seen as no direction (held-key sampling)', () => {
  need();
  const k = api.createKeys();
  api.pressKey(k, ev('ArrowUp'));
  api.releaseKey(k, ev('ArrowUp'));
  assert.deepEqual(api.sampleInput(k), { enter: false, dx: 0, dy: 0, fire: false });
});

test('S7-IN4: Enter is a press edge: one true sample per press', () => {
  need();
  const k = api.createKeys();
  assert.equal(api.sampleInput(k).enter, false);
  api.pressKey(k, ev('Enter'));
  assert.equal(api.sampleInput(k).enter, true);
  assert.equal(api.sampleInput(k).enter, false, 'still held, no second edge');
  assert.equal(api.sampleInput(k).enter, false);
});

test('S7-IN4: OS auto-repeat of a held Enter makes no new edge, a release and press does', () => {
  need();
  const k = api.createKeys();
  api.pressKey(k, ev('Enter'));
  assert.equal(api.sampleInput(k).enter, true);
  for (let i = 0; i < 4; i++) api.pressKey(k, ev('Enter', { repeat: true }));
  assert.equal(api.sampleInput(k).enter, false);
  api.releaseKey(k, ev('Enter'));
  assert.equal(api.sampleInput(k).enter, false);
  api.pressKey(k, ev('Enter'));
  assert.equal(api.sampleInput(k).enter, true);
});

test('S7-IN4: a press and release between two samples is not lost', () => {
  need();
  const k = api.createKeys();
  api.pressKey(k, ev('Enter'));
  api.releaseKey(k, ev('Enter'));
  assert.equal(api.sampleInput(k).enter, true);
  assert.equal(api.sampleInput(k).enter, false);
});

test('S7-IN4: two presses before one sample still make one edge', () => {
  need();
  const k = api.createKeys();
  api.pressKey(k, ev('Enter'));
  api.releaseKey(k, ev('Enter'));
  api.pressKey(k, ev('Enter'));
  assert.equal(api.sampleInput(k).enter, true);
  assert.equal(api.sampleInput(k).enter, false);
});

test('S7-IN4: a held Enter cannot skip the game-over screen or restart from the title (flow, CTL-6)', () => {
  need();
  const flow = api.createFlow(5);
  const k = api.createKeys();
  api.pressKey(k, ev('Enter'));
  api.flowStep(flow, api.sampleInput(k));
  assert.equal(flow.mode, 'playing', 'the press starts the game');
  flow.game.lives = 1;
  flow.game.hunters.push({ x: flow.game.player.x, y: flow.game.player.y });
  for (let i = 0; i < 40 && flow.mode === 'playing'; i++) api.flowStep(flow, api.sampleInput(k));
  assert.equal(flow.mode, 'gameover');
  for (let i = 0; i < 100; i++) api.flowStep(flow, api.sampleInput(k));
  assert.equal(flow.mode, 'gameover', 'Enter is still held, so the game-over screen stays');
  api.releaseKey(k, ev('Enter'));
  api.flowStep(flow, api.sampleInput(k));
  assert.equal(flow.mode, 'gameover');
  api.pressKey(k, ev('Enter'));
  api.flowStep(flow, api.sampleInput(k));
  assert.equal(flow.mode, 'title', 'a fresh press leaves game over');
  for (let i = 0; i < 20; i++) api.flowStep(flow, api.sampleInput(k));
  assert.equal(flow.mode, 'title', 'the same held press does not start a new game');
  api.releaseKey(k, ev('Enter'));
  api.pressKey(k, ev('Enter'));
  api.flowStep(flow, api.sampleInput(k));
  assert.equal(flow.mode, 'playing');
});

test('S7-IN5: unmapped keys do nothing and are not handled (no pause, no escape; CTL-7)', () => {
  need();
  for (const key of ['Escape', 'p', 'P', 'Tab', 'a', 'F5', 'Shift', 'Backspace', 'Delete', 'x', 'constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const k = api.createKeys();
    const e = ev(key);
    assert.equal(api.pressKey(k, e), false, key);
    assert.equal(e.prevented, false, key + ' is not prevented');
    assert.deepEqual(api.sampleInput(k), { enter: false, dx: 0, dy: 0, fire: false }, key);
    assert.equal(api.releaseKey(k, ev(key)), false, key + ' release');
  }
});

test('S7-IN5: a key with ctrl, meta or alt held is ignored and left to the browser', () => {
  need();
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
    for (const key of ['c', 'ArrowLeft', ' ', 'Enter', 'q']) {
      const k = api.createKeys();
      const e = ev(key, { [mod]: true });
      assert.equal(api.pressKey(k, e), false, mod + ' ' + key);
      assert.equal(e.prevented, false, mod + ' ' + key + ' not prevented');
      assert.deepEqual(api.sampleInput(k), { enter: false, dx: 0, dy: 0, fire: false }, mod + ' ' + key);
    }
  }
});

test('S7-IN6: mapped keys are handled so the page does not scroll (CTL-8); the result says handled', () => {
  need();
  const mapped = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Spacebar', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', 'q', 'E', 'z', 'C'];
  for (const key of mapped) {
    const k = api.createKeys();
    assert.equal(api.pressKey(k, ev(key)), true, key + ' press handled');
    assert.equal(api.releaseKey(k, ev(key)), true, key + ' release handled');
  }
});

test('S7-IN7: releaseAll clears every held key and the pending Enter edge', () => {
  need();
  const k = holding('ArrowLeft', 'ArrowUp', ' ', 'Enter');
  api.releaseAll(k);
  assert.deepEqual(api.sampleInput(k), { enter: false, dx: 0, dy: 0, fire: false });
  api.pressKey(k, ev('Enter'));
  assert.equal(api.sampleInput(k).enter, true, 'a later press is a fresh edge');
});

test('S7-IN1: a mis-cased or odd key value is rejected without throwing; keyName names mapped keys only', () => {
  need();
  assert.equal(api.keyName(ev('ArrowUp')), 'ArrowUp');
  assert.equal(api.keyName(ev('Q')), 'q');
  assert.equal(api.keyName(ev(' ')), 'Space');
  assert.equal(api.keyName(ev('Spacebar')), 'Space');
  assert.equal(api.keyName(ev('Enter')), 'Enter');
  for (const bad of [undefined, null, 5, '', 'Escape', 'ArrowUpp', 'qq']) {
    assert.equal(api.keyName(ev(bad)), null, String(bad));
  }
  assert.equal(api.keyName({}), null);
  assert.equal(api.keyName(null), null);
  assert.equal(api.keyName('Enter'), null, 'a bare string is not an event');
  for (const inherited of ['constructor', 'toString', '__proto__']) assert.equal(api.keyName(ev(inherited)), null, inherited);
  assert.equal(api.keyName(undefined), null);
});

test('S7-IN1: sampleInput gives exactly the flow input shape, all values valid for flowStep', () => {
  need();
  const s = api.sampleInput(holding('ArrowUp', 'ArrowLeft', ' ', 'Enter'));
  assert.deepEqual(Object.keys(s).sort(), ['dx', 'dy', 'enter', 'fire']);
  assert.deepEqual(s, { enter: true, dx: -1, dy: -1, fire: true });
  const flow = api.createFlow(3);
  api.flowStep(flow, s);
  assert.equal(flow.mode, 'playing');
});
