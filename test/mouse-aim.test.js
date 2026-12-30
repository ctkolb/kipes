'use strict';

// v0.5.0 items 1-3 and 6 (D-15): the direction the pointer picks, aimed fire and held fire.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');

const NAMES = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const COLS = 80;
const ROWS = 25;

// A game on an open floor inside a wall, the player far from every edge.
function arena(facing = 2) {
  const g = api.newGame(1);
  const w = 101, h = 61;
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  g.level = { number: 1, w, h, rows, start: { x: 50, y: 30 } };
  g.player = { x: 50, y: 30, facing, moveWait: 0 };
  return g;
}

// Frame pixels (font scale 1) of the centre of the player's cell in the 80 by 25 view.
function centre(g) {
  const cam = api.cameraFor(g.level, g.player, COLS, ROWS - 1);
  return { x: (g.player.x - cam.x) * 8 + 4, y: (1 + g.player.y - cam.y) * 16 + 8 };
}

function aim(g, dx, dy) {
  assert.equal(typeof api.aimAt, 'function', 'aimAt is exported');
  const c = centre(g);
  return api.aimAt(g, COLS, ROWS, c.x + dx, c.y + dy);
}

test('1: the angle on screen picks each of the eight directions, 45 degrees each', () => {
  const g = arena();
  for (let i = 0; i < 8; i++) {
    for (const off of [-22, 0, 22]) {
      const a = (i * 45 + off) * Math.PI / 180;
      assert.equal(aim(g, 100 * Math.sin(a), -100 * Math.cos(a)), i, NAMES[i] + ' at ' + off);
    }
  }
});

test('1: a pointer on any cell of a line of fire picks that line, next to the player or far', () => {
  const g = arena();
  for (let i = 0; i < 8; i++) {
    for (let n = 1; n <= 10; n++) {
      assert.equal(aim(g, n * api.DIRS[i].dx * 8, n * api.DIRS[i].dy * 16), i, NAMES[i] + ' ' + n);
    }
  }
});

test('1, 3: the angle is taken from the player where the view clamps at a level edge; the own cell picks nothing', () => {
  const g = arena();
  g.player.x = 3;
  g.player.y = 2;
  assert.equal(aim(g, 40, 0), 2);
  assert.equal(aim(g, 0, 48), 4);
  for (const [dx, dy] of [[0, 0], [-4, -8], [3.9, 7.9]]) assert.equal(aim(g, dx, dy), null, dx + ',' + dy);
  assert.equal(aim(g, 4.1, 0), 2);
});

test('1, 6: an aimed fire starts a shot that way in all eight directions and leaves the player facing as before', () => {
  for (let i = 0; i < 8; i++) {
    const g = arena((i + 3) % 8);
    api.step(g, { fire: true, aim: i });
    const d = api.DIRS[i];
    assert.deepEqual(g.shots, [{ x: 50 + d.dx, y: 30 + d.dy, facing: i }], NAMES[i]);
    assert.equal(g.player.facing, (i + 3) % 8, NAMES[i] + ' facing');
    assert.deepEqual([g.player.x, g.player.y], [50, 30]);
    api.step(g);
    const speed = d.dy === 0 ? 2 : 1;
    assert.deepEqual(g.shots, [{ x: 50 + (1 + speed) * d.dx, y: 30 + (1 + speed) * d.dy, facing: i }], NAMES[i] + ' flight');
  }
});

test('1: movement and aim are independent in one tick', () => {
  const g = arena(2);
  api.step(g, { dx: -1, dy: 0, fire: true, aim: 4 });
  assert.equal(g.player.facing, 6, 'the move turns the player, the aim does not');
  assert.deepEqual([g.player.x, g.player.y], [49, 30]);
  assert.deepEqual(g.shots.map((s) => [s.x, s.facing]), [[49, 4]]);
});

test('6: aimed fire keeps the three shot slots, and the wave gun takes one slot in the aimed direction', () => {
  const g = arena(2);
  for (let i = 0; i < 6; i++) api.step(g, { fire: true, aim: 0 });
  assert.equal(g.shots.length, api.RULES.shotCap);
  const w = arena(2);
  w.gun = 100;
  api.step(w, { fire: true, aim: 0 });
  assert.deepEqual(w.shots.map((s) => [s.x, s.y, s.facing, s.part]).sort((a, b) => a[0] - b[0]),
    [[49, 29, 0, -1], [50, 29, 0, 0], [51, 29, 0, 1]]);
  assert.equal(w.player.facing, 2);
});

test('1: a bad aim throws before anything changes; a flow step passes the aim on', () => {
  for (const bad of [-1, 8, 1.5, null, '2']) {
    const g = arena();
    const before = JSON.stringify(g);
    assert.throws(() => api.step(g, { fire: true, aim: bad }), RangeError, String(bad));
    assert.equal(JSON.stringify(g), before);
  }
  const f = api.createFlow(3);
  api.flowStep(f, { enter: true });
  f.game = arena(2);
  api.flowStep(f, { fire: true, aim: 6 });
  assert.deepEqual(f.game.shots.map((s) => s.facing), [6]);
});

function mouse() {
  assert.equal(typeof api.createMouse, 'function', 'createMouse is exported');
  return api.createMouse();
}

function sample(m, keys) {
  return api.sampleMouse(m, api.sampleInput(keys), keys);
}

test('1: a held button fires every tick as a held Space does, and a short click fires once', () => {
  const m = mouse(), keys = api.createKeys();
  m.aim = 5;
  m.held = true;
  m.click = true;
  for (let i = 0; i < 3; i++) assert.deepEqual([sample(m, keys).fire, sample(m, keys).aim], [true, 5]);
  m.held = false;
  assert.equal(sample(m, keys).fire, false);
  m.click = true;
  assert.equal(sample(m, keys).fire, true);
  const after = sample(m, keys);
  assert.equal(after.fire, false);
  assert.equal('aim' in after, false);
});

test('2, 3: Space carries no aim, with or without the button; a mouse shot with no aimed direction carries none', () => {
  const m = mouse(), keys = api.createKeys();
  m.aim = 5;
  api.pressKey(keys, { key: ' ' });
  for (const held of [false, true]) {
    m.held = held;
    const input = sample(m, keys);
    assert.equal(input.fire, true);
    assert.equal('aim' in input, false);
  }
  api.releaseKey(keys, { key: ' ' });
  m.aim = null;
  const input = sample(m, keys);
  assert.equal(input.fire, true);
  assert.equal('aim' in input, false);
});

// ---- the page (items 1, 3, 5, 12) ----

const page = require('./touch-baseline.test.js');

// The shared page at font scale 1. A listener the page did not add is skipped, so a missing one shows as
// missing play, not as a crash.
function surface(options, storage) {
  const p = page(options, storage);
  function send(type, x, y, extra) {
    let prevented = 0;
    if (p.events[type]) p.events[type]({ type, offsetX: x, offsetY: y, pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, preventDefault() { prevented++; }, ...extra });
    return prevented;
  }
  const move = (x, y, extra) => send('pointermove', x, y, { button: -1, buttons: 0, ...extra });
  const down = (x, y, extra) => send('pointerdown', x, y, extra);
  const up = (x, y, extra) => send('pointerup', x, y, { buttons: 0, ...extra });
  // Press, release and the click the browser then reports.
  const press = (x, y, extra) => { down(x, y, extra); up(x, y, extra); p.click(0, 0, { offsetX: x, offsetY: y, pointerType: 'mouse', ...extra }); };
  return { ...p, send, move, down, up, press };
}

// A playing page with the arena as its game; `at(dx, dy)` is the canvas point that many pixels from the player.
function playing(options) {
  const p = surface(options);
  p.key('Enter');
  Object.assign(p.flow.game, arena());
  p.flow.game.hives = [{ x: 90, y: 50, hp: 3, wait: 100000 }];
  p.flow.game.hunters = [];
  p.tick();
  const at = (dx, dy) => { const c = centre(p.flow.game); return [c.x + dx, c.y + dy]; };
  const fired = () => { const out = p.flow.game.shots.map((s) => s.facing); p.flow.game.shots = []; return out; };
  return { ...p, at, fired };
}

test('1: a click fires once toward the pointer, even when pressed and released between two ticks', () => {
  const p = playing();
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    p.press(...p.at(Math.round(90 * Math.sin(a)), Math.round(-90 * Math.cos(a))));
    p.tick();
    assert.deepEqual(p.fired(), [i], NAMES[i]);
    p.tick();
    assert.deepEqual(p.fired(), [], NAMES[i] + ' once');
  }
  assert.equal(p.flow.game.player.facing, 2);
});

test('1: a held button fires every tick, follows the pointer, and stops on release, cancel, blur or a lost release', () => {
  const stops = {
    release: (p) => p.up(...p.at(0, -90)),
    cancel: (p) => p.send('pointercancel', ...p.at(0, -90)),
    blur: (p) => { p.events.blur(); p.key('Enter'); },
    'release the page never saw': (p) => p.move(...p.at(2, -90)),
  };
  for (const [name, stop] of Object.entries(stops)) {
    const p = playing();
    p.down(...p.at(90, 0));
    for (let i = 0; i < 3; i++) { p.tick(); assert.deepEqual(p.fired(), [2], name); }
    p.move(...p.at(0, -90), { buttons: 1 });
    p.tick();
    assert.deepEqual(p.fired(), [0], name + ' follows');
    stop(p);
    p.fired();
    p.tick();
    p.tick();
    assert.deepEqual(p.fired(), [], name);
  }
});

test('1: the held button follows the angle from the player after the player walks past the pointer', () => {
  const p = playing();
  p.flow.game.player.x = 5;
  p.tick();
  // The view is clamped at the west edge, so the player walks across a still pointer.
  const [x, y] = p.at(40, 0);
  p.down(x, y);
  p.tick();
  assert.deepEqual(p.fired(), [2]);
  p.events.keydown({ key: 'ArrowRight' });
  for (let i = 0; i < 24; i++) p.tick();
  p.events.keyup({ key: 'ArrowRight' });
  p.fired();
  p.tick();
  assert.deepEqual(p.fired(), [6]);
});

test('2: Space fires the way last moved while the mouse aims elsewhere', () => {
  const p = playing();
  p.press(...p.at(0, -90));
  p.tick();
  p.fired();
  p.events.keydown({ key: ' ' });
  p.tick();
  assert.deepEqual(p.fired(), [2]);
  p.down(...p.at(0, -90));
  p.tick();
  assert.deepEqual(p.fired(), [2], 'with the button too');
  p.events.keyup({ key: ' ' });
  p.tick();
  assert.deepEqual(p.fired(), [0]);
});

test('3: on the own cell the last aimed direction is used, else the facing one; a new game starts with none', () => {
  const p = playing();
  p.press(...p.at(0, 0));
  p.tick();
  assert.deepEqual(p.fired(), [2], 'facing');
  p.move(...p.at(-90, 90));
  p.press(...p.at(1, 1));
  p.tick();
  assert.deepEqual(p.fired(), [5], 'last aimed, without a shot');
  // It lasts across a lost life.
  p.flow.game.hunters = [{ x: p.flow.game.player.x, y: p.flow.game.player.y }];
  p.tick();
  assert.ok(p.flow.events.includes('lifeLost'));
  p.flow.game.gloat = 0;
  p.press(...p.at(0, 0));
  p.tick();
  assert.deepEqual(p.fired(), [5], 'after a lost life');
  p.key('p'); p.key('ArrowUp'); p.key('Enter');
  assert.notEqual(p.flow.mode, 'playing');
  p.key('Escape'); p.key('Enter'); p.key('Enter');
  assert.equal(p.flow.mode, 'playing');
  Object.assign(p.flow.game, arena());
  p.tick();
  p.press(...p.at(0, 0));
  p.tick();
  assert.deepEqual(p.fired(), [2], 'new game');
});

test('5: a press anywhere on the playing screen fires, the HUD and banner included; only the primary button', () => {
  const p = playing();
  for (const [x, y] of [[0, 0], [300, 4], [639, 399], [320, 40], [0, 399]]) {
    p.press(x, y);
    p.tick();
    assert.equal(p.fired().length, 1, x + ',' + y);
    assert.equal(p.flow.mode, 'playing');
  }
  for (const button of [1, 2]) {
    p.down(...p.at(90, 0), { button, buttons: button === 1 ? 4 : 2 });
    p.tick();
    assert.deepEqual(p.fired(), [], 'button ' + button);
    p.up(...p.at(90, 0), { button });
  }
});

test('5: P=PAUSE only pauses, and a press that fired does not pause where it is released', () => {
  const p = playing();
  const hint = api.hudLayout(p.flow.game, { cols: COLS, rows: ROWS }).find((s) => s.key === 'pause');
  for (const x of [hint.x * 8, (hint.x + hint.str.length) * 8 - 1]) {
    p.press(x, 8);
    p.tick();
    assert.equal(p.flow.mode, 'paused');
    assert.deepEqual(p.fired(), []);
    p.press(x, 8);
    p.tick();
    assert.equal(p.flow.mode, 'playing', 'a click on it still resumes');
    assert.deepEqual(p.fired(), []);
  }
  p.down(hint.x * 8 - 1, 8);
  p.move(hint.x * 8 + 8, 8, { buttons: 1 });
  p.up(hint.x * 8 + 8, 8);
  p.click(0, 0, { offsetX: hint.x * 8 + 8, offsetY: 8 });
  p.tick();
  assert.equal(p.flow.mode, 'playing');
  assert.equal(p.fired().length, 1);
  p.press(hint.x * 8, 8);
  p.tick();
  assert.equal(p.flow.mode, 'paused', 'the next press on it pauses again');
});

test('5: menus and links behave as before, and a press made outside play fires nothing later', () => {
  const p = surface();
  const before = p.bytes();
  // v0.5.0 item 20: a click on a menu row now acts (menu-mouse.test), so this one is above the rows.
  p.press(31 * 8, 9 * 16);
  p.tick();
  assert.equal(p.flow.mode, 'title');
  p.press(60 * 8, 22 * 16);
  assert.deepEqual(p.opens, [['https://github.com/ctkolb', '_blank', 'noopener']]);
  p.down(300, 200);
  assert.equal(p.bytes(), before);
  p.key('Enter');
  p.tick();
  assert.deepEqual(p.flow.game.shots, []);
  // A click that was waiting when the game paused is gone when it resumes.
  p.down(300, 200);
  p.up(300, 200);
  p.key('p');
  p.press(400, 250);
  p.key('p');
  p.tick();
  assert.equal(p.flow.mode, 'playing');
  assert.deepEqual(p.flow.game.shots, []);
});

test('12: a finger or a pen never aims, and the touch layout ignores the mouse', () => {
  for (const pointerType of ['touch', 'pen']) {
    const p = playing();
    p.move(...p.at(0, -90), { pointerType });
    p.down(...p.at(0, -90), { pointerType });
    p.tick();
    assert.deepEqual(p.fired(), [], pointerType);
    p.up(...p.at(0, -90), { pointerType });
    p.down(...p.at(90, 0));
    p.move(...p.at(0, -90), { pointerType, buttons: 0 });
    p.tick();
    assert.deepEqual(p.fired(), [2], 'a ' + pointerType + ' neither moves the aim nor releases the button');
  }
  const phone = surface({ navigator: { maxTouchPoints: 5, userAgent: 'Chrome/1' } });
  phone.key('Enter');
  phone.move(300, 40);
  phone.down(300, 40);
  phone.tick();
  assert.deepEqual(phone.flow.game.shots, []);
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) assert.equal(phone.events[type], undefined, type);
});

test('5: the primary button pressed while another is held still fires, and releasing it stops', () => {
  const p = playing();
  p.down(...p.at(90, 0), { button: 2, buttons: 2 });
  p.move(...p.at(90, 0), { button: 0, buttons: 3 });
  p.tick();
  assert.deepEqual(p.fired(), [2]);
  p.tick();
  assert.deepEqual(p.fired(), [2], 'held');
  p.move(...p.at(90, 0), { button: 0, buttons: 2 });
  p.tick();
  assert.deepEqual(p.fired(), []);
});

// Fix round 1 (kipes-S1-R-CODE-r2 F1 and F2).

test('1, 5: a completed click keeps its direction after the pointer moves before the tick', () => {
  const p = playing();
  p.press(...p.at(0, -90));
  p.move(...p.at(-90, 0));
  p.tick();
  assert.deepEqual(p.fired(), [0]);
  p.tick();
  assert.deepEqual(p.fired(), []);
});

test('1, 5: completed clicks between ticks fire once each, in order, one per tick', () => {
  const p = playing();
  p.press(...p.at(0, -90));
  p.press(...p.at(90, 0));
  p.press(...p.at(0, 90));
  for (const want of [[0], [2], [4], []]) {
    p.tick();
    assert.deepEqual(p.fired(), want);
  }
});

test('1, 5: a button held after a completed click fires after it and then follows the pointer', () => {
  const p = playing();
  p.press(...p.at(0, -90));
  p.down(...p.at(90, 0));
  p.tick();
  assert.deepEqual(p.fired(), [0]);
  p.move(...p.at(0, 90), { buttons: 1 });
  p.tick();
  assert.deepEqual(p.fired(), [4]);
  p.tick();
  assert.deepEqual(p.fired(), [4], 'held');
  p.up(...p.at(0, 90));
  p.tick();
  assert.deepEqual(p.fired(), []);
});

test('1: a click keeps its direction when its release is only seen as a later move', () => {
  const p = playing();
  p.down(...p.at(0, -90));
  p.move(...p.at(-90, 0));
  p.tick();
  assert.deepEqual(p.fired(), [0]);
  p.tick();
  assert.deepEqual(p.fired(), []);
});

test('1, 5: clicks still waiting are dropped by a cancel, a blur, a pause, a lost life or a new level', () => {
  const ends = {
    cancel: (p) => { p.send('pointercancel', ...p.at(90, 0)); },
    blur: (p) => { p.events.blur(); p.key('Enter'); },
    pause: (p) => { p.key('p'); p.key('p'); },
    'lost life': (p) => {
      p.flow.game.hunters = [{ x: p.flow.game.player.x, y: p.flow.game.player.y }];
      p.tick();
      assert.ok(p.flow.events.includes('lifeLost'));
      p.flow.game.gloat = 0;
    },
    'new level': (p) => {
      p.flow.game.status = 'clear';
      const level = p.flow.game.level;
      p.tick();
      assert.notEqual(p.flow.game.level, level);
      // The new board has its own hunters; none of them matters here.
      p.flow.game.hunters = [];
    },
  };
  for (const [name, end] of Object.entries(ends)) {
    const p = playing();
    p.press(...p.at(0, -90));
    p.press(...p.at(90, 0));
    p.press(...p.at(0, 90));
    end(p);
    p.fired();
    assert.equal(p.flow.mode, 'playing', name);
    p.tick();
    p.tick();
    assert.deepEqual(p.fired(), [], name);
  }
});

test('2: a held Space takes the tick from waiting clicks, which do not fire afterwards', () => {
  const p = playing();
  p.press(...p.at(0, -90));
  p.press(...p.at(0, 90));
  p.events.keydown({ key: ' ' });
  p.tick();
  assert.deepEqual(p.fired(), [2]);
  p.events.keyup({ key: ' ' });
  p.tick();
  assert.deepEqual(p.fired(), []);
});

// The canvas centred in the window, as index.html lays it out.
function centred(p) {
  p.canvas.getBoundingClientRect = () => {
    const width = Number.parseFloat(p.canvas.style.width);
    const height = Number.parseFloat(p.canvas.style.height);
    return { left: (p.win.innerWidth - width) / 2, top: (p.win.innerHeight - height) / 2, width, height };
  };
}

test('1: held aim uses the stationary viewport point after the centred canvas resizes', () => {
  const p = playing();
  centred(p);
  p.down(...p.at(-174, 0));
  p.tick();
  assert.deepEqual(p.fired(), [6]);
  p.win.innerWidth = 250;
  p.events.resize();
  p.tick();
  assert.deepEqual(p.fired(), [2]);
});

test('1, 3: a resize that changes the view leaves the last aim for a pointer then on the own cell', () => {
  const p = playing();
  centred(p);
  const g = p.flow.game;
  const size = (w, h) => { p.win.innerWidth = w; p.win.innerHeight = h; p.events.resize(); p.tick(); };
  // Where the player's cell sits in a w by h window, in viewport pixels.
  const own = (w, h) => {
    const view = api.playView(w, h, 1, p.flow.settings.zoom);
    const cam = api.cameraFor(g.level, g.player, view.cols, view.rows - 1);
    return [(w - view.cols * 8 * view.scale) / 2 + (g.player.x - cam.x + 0.5) * 8 * view.scale,
      (h - view.rows * 16 * view.scale) / 2 + (1 + g.player.y - cam.y + 0.5) * 16 * view.scale, view.scale];
  };
  size(1280, 800);
  const [x, y, scale] = own(640, 400);
  assert.notEqual(scale, own(1280, 800)[2], 'the view changes size');
  // The larger canvas starts at the window's corner, so the offset is the viewport point.
  // The move shows the marker, so the redraw on a resize looks for a direction too.
  p.move(x, y);
  p.down(x, y);
  p.tick();
  const before = p.fired();
  assert.deepEqual(before, [7], 'north west of the player in the larger window');
  // In the smaller window the same still pointer is on the player's own cell.
  size(640, 400);
  assert.deepEqual(p.fired(), before);
});
