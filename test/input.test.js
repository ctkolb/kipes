'use strict';

// S7 input: CTL-1, CTL-2, CTL-4, CTL-5, CTL-6, CTL-8 (S7-IN1..IN7); CTL-7 is replaced by D-9 (pause, escape, mute, zoom, typed initials).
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

// A sample with nothing pressed, and one with some fields set.
const QUIET = { enter: false, dx: 0, dy: 0, fire: false, pause: false, escape: false, mute: false, menuX: 0, menuY: 0, zoom: 0, typed: [] };
const sample = (extra) => Object.assign({}, QUIET, extra || {});
// The held-key part of a sample.
const held = (s) => ({ dx: s.dx, dy: s.dy, fire: s.fire });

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
  assert.deepEqual(api.sampleInput(api.createKeys()), QUIET);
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
  assert.deepEqual(api.sampleInput(m), sample({ dx: -1, fire: true, menuX: -1 }), 'the arrow press is also a menu press');
  assert.deepEqual(api.sampleInput(m), sample({ dx: -1, fire: true }), 'held on: still a direction, no new menu press');
});

test('S7-IN3: sampling does not change held keys, and OS auto-repeat keydowns change nothing', () => {
  need();
  const k = holding('ArrowRight', ' ');
  const a = api.sampleInput(k);
  for (let i = 0; i < 5; i++) api.pressKey(k, ev(' ', { repeat: true }));
  for (let i = 0; i < 5; i++) api.pressKey(k, ev('ArrowRight', { repeat: true }));
  const b = api.sampleInput(k);
  assert.deepEqual(held(a), { dx: 1, dy: 0, fire: true });
  assert.deepEqual(held(b), held(a));
  api.releaseKey(k, ev('ArrowRight'));
  assert.deepEqual(held(api.sampleInput(k)), { dx: 0, dy: 0, fire: true });
});

test('S7-IN3: a press and release that happen between two samples is seen as no direction (held-key sampling)', () => {
  need();
  const k = api.createKeys();
  api.pressKey(k, ev('ArrowUp'));
  api.releaseKey(k, ev('ArrowUp'));
  assert.deepEqual(api.sampleInput(k), sample({ menuY: -1 }), 'no direction; the press itself is kept for the menus');
  assert.deepEqual(api.sampleInput(k), QUIET);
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

test('S7-IN5: unmapped keys do nothing and are not handled', () => {
  need();
  for (const key of ['Tab', 'F5', 'Shift', 'Delete', 'Control', '?', 'constructor', 'toString', '__proto__', 'hasOwnProperty']) {
    const k = api.createKeys();
    const e = ev(key);
    assert.equal(api.pressKey(k, e), false, key);
    assert.equal(e.prevented, false, key + ' is not prevented');
    assert.deepEqual(api.sampleInput(k), QUIET, key);
    assert.equal(api.releaseKey(k, ev(key)), false, key + ' release');
  }
});

test('D-9: letters, digits and Backspace are kept as typed characters for the initials, mapped or not', () => {
  need();
  const k = api.createKeys();
  for (const key of ['a', 'x', '7', 'Backspace', 'Q', 'p']) api.pressKey(k, ev(key));
  const s = api.sampleInput(k);
  assert.deepEqual(s.typed, ['A', 'X', '7', 'Backspace', 'Q', 'P'], 'upper case, in order');
  assert.deepEqual(api.sampleInput(k).typed, [], 'reported once');
  // v0.5.0 item 18 (D-16): a is a movement key now, so b stands for the unmapped letter.
  for (const key of ['b', 'x', '7', 'Backspace']) {
    assert.equal(api.pressKey(api.createKeys(), ev(key)), false, key + ' is typed but not a mapped key');
  }
  const many = api.createKeys();
  for (let i = 0; i < 100; i++) api.pressKey(many, ev('a'));
  assert.equal(api.sampleInput(many).typed.length, 16, 'the typed list is bounded');
});

test('D-9: P, Escape and M are press edges: one true sample per press, none from auto-repeat', () => {
  need();
  const table = [['p', 'pause'], ['P', 'pause'], ['Escape', 'escape'], ['Esc', 'escape'], ['m', 'mute'], ['M', 'mute']];
  for (const [key, field] of table) {
    const k = api.createKeys();
    assert.equal(api.pressKey(k, ev(key)), true, key);
    for (let i = 0; i < 4; i++) api.pressKey(k, ev(key, { repeat: true }));
    assert.equal(api.sampleInput(k)[field], true, key);
    assert.equal(api.sampleInput(k)[field], false, key + ' still held, no second edge');
    api.releaseKey(k, ev(key));
    api.pressKey(k, ev(key));
    assert.equal(api.sampleInput(k)[field], true, key + ' pressed again');
  }
  const quick = api.createKeys();
  api.pressKey(quick, ev('p'));
  api.releaseKey(quick, ev('p'));
  assert.equal(api.sampleInput(quick).pause, true, 'a press and release between two samples is not lost');
});

test('D-9: the menu arrows and the zoom keys are presses that also follow the keyboard repeat, without a backlog', () => {
  need();
  const k = api.createKeys();
  api.pressKey(k, ev('ArrowDown'));
  assert.equal(api.sampleInput(k).menuY, 1, 'the key-down is a press');
  assert.equal(api.sampleInput(k).menuY, 0, 'held: no press until the keyboard repeats');
  api.pressKey(k, ev('ArrowDown', { repeat: true }));
  assert.equal(api.sampleInput(k).menuY, 1, 'a repeat is a press');
  for (let i = 0; i < 100; i++) api.pressKey(k, ev('ArrowDown', { repeat: true }));
  assert.equal(api.sampleInput(k).menuY, 1);
  assert.equal(api.sampleInput(k).menuY, 0, 'a hundred repeats before one sample are one press: a held key builds no backlog');
  for (const [key, zoom] of [['+', 1], ['=', 1], ['-', -1], ['_', -1]]) {
    const z = api.createKeys();
    assert.equal(api.pressKey(z, ev(key)), true, key);
    assert.equal(api.sampleInput(z).zoom, zoom, key);
    assert.equal(api.sampleInput(z).zoom, 0, key);
  }
  const taps = api.createKeys();
  for (let i = 0; i < 100; i++) {
    api.pressKey(taps, ev('ArrowDown'));
    api.releaseKey(taps, ev('ArrowDown'));
  }
  let seen = 0;
  for (let i = 0; i < 100; i++) seen += api.sampleInput(taps).menuY;
  assert.equal(seen, 32, 'separate key-downs all wait, up to a bound');
});

test('D-9: presses of every kind reach the flow one per sample, in the order they were made', () => {
  need();
  const mixed = api.createKeys();
  for (const key of ['ArrowLeft', 'ArrowLeft', 'p', '-', 'ArrowUp', 'Enter', 'm', 'Escape']) {
    api.pressKey(mixed, ev(key));
    api.releaseKey(mixed, ev(key));
  }
  const want = [{ menuX: -1, typed: ['P', 'M'] }, { menuX: -1 }, { pause: true }, { zoom: -1 }, { menuY: -1 }, { enter: true }, { mute: true }, { escape: true }, {}];
  for (const extra of want) assert.deepEqual(api.sampleInput(mixed), sample(extra), JSON.stringify(extra));
});

test('S7-IN5: a key with ctrl, meta or alt held is ignored and left to the browser', () => {
  need();
  for (const mod of ['ctrlKey', 'metaKey', 'altKey']) {
    for (const key of ['c', 'ArrowLeft', ' ', 'Enter', 'q']) {
      const k = api.createKeys();
      const e = ev(key, { [mod]: true });
      assert.equal(api.pressKey(k, e), false, mod + ' ' + key);
      assert.equal(e.prevented, false, mod + ' ' + key + ' not prevented');
      assert.deepEqual(api.sampleInput(k), QUIET, mod + ' ' + key);
    }
  }
});

test('S7-IN6: mapped keys are handled so the page does not scroll (CTL-8); the result says handled', () => {
  need();
  const mapped = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' ', 'Spacebar', 'Home', 'End', 'PageUp', 'PageDown', 'Enter', 'q', 'E', 'z', 'C',
    'Escape', 'Esc', 'p', 'P', 'm', 'M', '+', '=', '-', '_'];
  for (const key of mapped) {
    const k = api.createKeys();
    assert.equal(api.pressKey(k, ev(key)), true, key + ' press handled');
    assert.equal(api.releaseKey(k, ev(key)), true, key + ' release handled');
  }
});

test('S7-IN7: releaseAll clears every held key and the pending Enter edge', () => {
  need();
  const k = holding('ArrowLeft', 'ArrowUp', ' ', 'Enter', 'p', 'Escape', 'm', '+', 'a');
  api.releaseAll(k);
  assert.deepEqual(api.sampleInput(k), QUIET, 'no held key, no waiting press, nothing typed');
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
  assert.equal(api.keyName(ev('Escape')), 'Escape');
  assert.equal(api.keyName(ev('Esc')), 'Escape');
  assert.equal(api.keyName(ev('P')), 'Pause');
  assert.equal(api.keyName(ev('m')), 'Mute');
  assert.equal(api.keyName(ev('+')), 'ZoomIn');
  assert.equal(api.keyName(ev('=')), 'ZoomIn');
  assert.equal(api.keyName(ev('-')), 'ZoomOut');
  for (const bad of [undefined, null, 5, '', 'escape', 'ArrowUpp', 'qq', 'b', '1']) { // b, not a: v0.5.0 item 18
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
  assert.deepEqual(Object.keys(s).sort(), ['dx', 'dy', 'enter', 'escape', 'fire', 'menuX', 'menuY', 'mute', 'pause', 'typed', 'zoom']);
  assert.deepEqual(s, sample({ dx: -1, dy: -1, fire: true, menuY: -1 }), 'held keys at once; of the menu presses the oldest');
  const flow = api.createFlow(3);
  api.flowStep(flow, api.sampleInput(holding(' ', 'Enter', 'p', 'm', '+', 'a')));
  assert.equal(flow.mode, 'playing', 'Enter on the first title row starts the game');
});

test('D-9: menu presses reach the flow one per sample in the order typed, Enter among them', () => {
  need();
  const tap = (k, key) => {
    api.pressKey(k, ev(key));
    api.releaseKey(k, ev(key));
  };
  const k = api.createKeys();
  for (const key of ['ArrowLeft', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'Enter', 'ArrowUp']) tap(k, key);
  const seen = [];
  for (let i = 0; i < 7; i++) {
    const s = api.sampleInput(k);
    seen.push(s.enter ? 'enter' : (s.menuX !== 0 ? 'x' + s.menuX : (s.menuY !== 0 ? 'y' + s.menuY : '-')));
    assert.ok([s.enter, s.menuX !== 0, s.menuY !== 0].filter(Boolean).length <= 1, 'one menu press per sample');
  }
  assert.deepEqual(seen, ['x-1', 'y1', 'y1', 'x1', 'enter', 'y-1', '-']);
  assert.equal(k.edge, false);

  // All six typed before one late frame: the settings screen still gets them row by row.
  const flow = api.createFlow(1);
  flow.mode = 'settings';
  flow.cursor = 0;
  const late = api.createKeys();
  // v0.6.0 amendment 1: VOLUME is row 4, then SOUND EFFECTS, then SCROLL.
  for (const key of ['ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'Enter']) tap(late, key);
  for (let i = 0; i < 10; i++) api.flowStep(flow, api.sampleInput(late));
  assert.equal(flow.cursor, 6);
  assert.equal(flow.settings.volume, 5, 'both rights landed on VOLUME, the row they were typed on');
  assert.equal(flow.settings.scroll, 1, 'and Enter two rows on, which is SCROLL');
  assert.equal(flow.settings.sfx.fire, true, 'the first sound effect is untouched');
  assert.equal(flow.settings.skill, 1);
  assert.equal(flow.settings.zoom, 0);
  assert.equal(flow.settings.sound, true);
});

test('D-9: a held, repeating arrow never delays Enter, P, Escape or M by more than its one waiting press', () => {
  need();
  const k = api.createKeys();
  for (let i = 0; i < 200; i++) api.pressKey(k, ev('ArrowDown', { repeat: i > 0 }));
  for (const key of ['p', 'Escape', 'm', 'Enter']) api.pressKey(k, ev(key));
  const seen = [];
  for (let i = 0; i < 6; i++) {
    const s = api.sampleInput(k);
    seen.push(['pause', 'escape', 'mute', 'enter'].filter((f) => s[f]).join('') || (s.menuY ? 'down' : '-'));
  }
  assert.deepEqual(seen, ['down', 'pause', 'escape', 'mute', 'enter', '-']);
});

test('D-9: clearPresses drops what waits and stops a held arrow from repeating, but keeps held keys held', () => {
  need();
  assert.equal(typeof api.clearPresses, 'function');
  const k = api.createKeys();
  // x, not a: since v0.5.0 item 18 a held a would move.
  for (const key of ['ArrowDown', ' ', 'Enter', 'p', 'x', '+']) api.pressKey(k, ev(key));
  api.clearPresses(k);
  assert.equal(k.edge, false);
  assert.deepEqual(api.sampleInput(k), sample({ dy: 1, fire: true }), 'still held, nothing waiting');
  for (let i = 0; i < 5; i++) {
    api.pressKey(k, ev('ArrowDown', { repeat: true }));
    api.pressKey(k, ev('+', { repeat: true }));
  }
  assert.deepEqual(api.sampleInput(k), sample({ dy: 1, fire: true }), 'a key held since before does not repeat');
  api.releaseKey(k, ev('ArrowDown'));
  api.pressKey(k, ev('ArrowDown'));
  assert.equal(api.sampleInput(k).menuY, 1, 'pressed again, it acts');
  api.pressKey(k, ev('ArrowDown', { repeat: true }));
  assert.equal(api.sampleInput(k).menuY, 1, 'and repeats');
  assert.equal(api.sampleInput(k).menuY, 0);
});

test('D-9: Enter, P or Escape going down ends the repeat of a held arrow, so it does not run through the next screen', () => {
  need();
  for (const key of ['Enter', 'p', 'Escape']) {
    const k = api.createKeys();
    api.pressKey(k, ev('ArrowDown'));
    api.sampleInput(k);
    api.pressKey(k, ev(key));
    api.sampleInput(k);
    for (let i = 0; i < 5; i++) api.pressKey(k, ev('ArrowDown', { repeat: true }));
    assert.deepEqual(api.sampleInput(k), sample({ dy: 1 }), key + ': still held as a direction, but no menu press');
    api.releaseKey(k, ev('ArrowDown'));
    api.pressKey(k, ev('ArrowDown'));
    assert.equal(api.sampleInput(k).menuY, 1, key + ': a fresh press acts');
  }
  const m = api.createKeys();
  api.pressKey(m, ev('ArrowDown'));
  api.sampleInput(m);
  api.pressKey(m, ev('m'));
  api.sampleInput(m);
  api.pressKey(m, ev('ArrowDown', { repeat: true }));
  assert.equal(api.sampleInput(m).menuY, 1, 'M changes no screen, so the arrow goes on repeating');
});
