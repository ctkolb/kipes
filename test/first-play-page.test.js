'use strict';

// v0.6.0 items 1-4 (D-18): the instructions and reminder screens as drawn, and going past them with a
// click, a tap or a new key press on the desktop and touch layouts.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');
const page = require('./touch-baseline.test.js');
const touchPage = require('./touch.test.js');

const HALF = api.RULES.tickHz / 2;
const SEEN = 'v1.1.0.1.3.2047..H1';
const PHONE = { navigator: { maxTouchPoints: 1, userAgent: 'Chrome/140' }, firstPlay: true };

// The text of the brief's screens, each row at its column.
const COMPUTER = {
  cols: 80,
  rows: 25,
  lines: {
    5: [33, 'HOW TO PLAY'],
    7: [8, 'DESTROY EVERY HIVE. DO NOT LET A HUNTER OR ITS SHOTS TOUCH YOU.'],
    9: [8, 'MOVE    W A S D  OR  THE ARROW KEYS'],
    10: [16, 'TWO KEYS TOGETHER MOVE DIAGONALLY'],
    11: [8, 'AIM     POINT WITH THE MOUSE'],
    12: [8, 'FIRE    CLICK OR HOLD THE MOUSE BUTTON'],
    13: [16, 'SPACE FIRES THE WAY YOU LAST MOVED'],
    14: [8, 'PAUSE   P  OR  ESC'],
    16: [8, 'YOU SEE ONLY WHAT IS IN SIGHT. HUNTERS OUT OF SIGHT ARE HIDDEN.'],
    17: [8, 'WALLS AND HIVES YOU HAVE SEEN STAY ON SCREEN IN GREY.'],
    19: [29, 'CLICK OR PRESS A KEY'],
  },
  title: 5,
  go: 19,
  labels: { 9: 'MOVE', 11: 'AIM', 12: 'FIRE', 14: 'PAUSE' },
};
const TOUCH = {
  cols: 40,
  rows: 12,
  lines: {
    0: [15, 'HOW TO PLAY'],
    1: [2, 'DESTROY EVERY HIVE.'],
    2: [2, 'AVOID HUNTERS AND THEIR SHOTS.'],
    4: [2, 'MOVE   DRAG AND HOLD. LIFT TO STOP.'],
    5: [2, 'STEP   FLICK TO MOVE ONE CELL.'],
    6: [2, 'FIRE   TAP THE MAZE. WHILE MOVING,'],
    7: [9, 'TAP WITH A SECOND FINGER.'],
    8: [2, 'PAUSE  TAP THE STATUS BAR.'],
    10: [13, 'TAP TO CONTINUE'],
  },
  title: 0,
  go: 10,
  labels: { 4: 'MOVE', 5: 'STEP', 6: 'FIRE', 8: 'PAUSE' },
};
const REMINDER = {
  cols: 80,
  rows: 25,
  lines: {
    10: [26, 'HOW TO PLAY IS IN SETTINGS.'],
    11: [26, 'OPEN IT THERE AT ANY TIME.'],
    13: [29, 'CLICK OR PRESS A KEY'],
  },
  go: 13,
  labels: {},
};

// The buffer the brief describes: black, light grey text, a yellow title, light cyan labels and the
// continue line white on blue.
function expected(screen) {
  const b = api.createBuffer(screen.cols, screen.rows);
  for (const [row, [col, str]] of Object.entries(screen.lines)) {
    const y = Number(row);
    api.text(b, col, y, str, y === screen.go ? api.attr(15, 1) : y === screen.title ? api.attr(14, 0) : api.attr(7, 0));
    if (screen.labels[y]) api.text(b, col, y, screen.labels[y], api.attr(11, 0));
  }
  return b;
}

const cells = (b) => [b.cols, b.rows, Buffer.from(b.codes).toString('hex'), Buffer.from(b.attrs).toString('hex')];

function desktopShows(p, screen) {
  p.picture(expected(screen));
}

// The touch layout draws the 40 by 12 screen at double size over a black strip.
function phoneShows(p, screen) {
  const want = api.rasterize(api.createBuffer(), 1);
  want.data.set(api.rasterize(expected(screen), 2).data);
  assert.ok(Buffer.from(p.canvas.data).equals(Buffer.from(want.data)), p.flow.mode);
}

test('1: the screens are the brief’s text, layout and colours, with a glyph for every character', () => {
  const f = api.createFlow(1);
  for (const [mode, screen] of [['intro', COMPUTER], ['reminder', REMINDER]]) {
    f.mode = mode;
    const got = api.screenFor(f);
    assert.deepEqual(cells(got), cells(expected(screen)), mode);
    for (const c of new Set(got.codes)) assert.equal(api.hasGlyph(c), true, mode + ' code 0x' + c.toString(16));
  }
  for (const c of new Set(expected(TOUCH).codes)) assert.equal(api.hasGlyph(c), true, 'touch code 0x' + c.toString(16));
});

// ---- desktop ----

function desktop(storage, options) {
  const p = page({ firstPlay: true, ...options }, storage);
  const rest = (n) => { for (let i = 0; i < n; i++) p.tick(); };
  const down = (key, extra) => p.events.keydown({ key, preventDefault() {}, ...extra });
  const up = (key) => p.events.keyup({ key });
  return { ...p, rest, down, up };
}

// The new player at the instructions, `after` ticks past the frame that first drew them.
function atIntro(after = HALF, storage) {
  const p = desktop(storage);
  p.key('Enter');
  assert.equal(p.flow.mode, 'intro');
  p.rest(after);
  return p;
}

test('1, 2: a new player sees the instructions, then the reminder, then the game; a key goes on', () => {
  const p = desktop();
  p.key('Enter');
  assert.equal(p.flow.mode, 'intro');
  desktopShows(p, COMPUTER);
  p.rest(HALF);
  assert.deepEqual(p.writes, [], 'nothing is saved before the player goes past');
  p.key('x');
  assert.equal(p.flow.mode, 'reminder');
  desktopShows(p, REMINDER);
  assert.equal(p.storage.mazearcade_settings, SEEN);
  assert.match(p.win.document.cookie, /^mazearcade_settings=v1\.1\.0\.1\.3\.2047\.\.H1;/);
  p.rest(HALF);
  p.key('F2');
  assert.equal(p.flow.mode, 'playing');
});

test('4: a later visit starts at once, and settings saved by an earlier version see the screens once', () => {
  const first = atIntro();
  first.key('Enter');
  const next = desktop(first.storage);
  next.key('Enter');
  assert.equal(next.flow.mode, 'playing');

  for (const old of ['v1.1.0.1.3.2047.', 'v1.2.4.0.5.2047.CTK.1.x3.L0']) {
    const p = desktop({ mazearcade_settings: old });
    p.key('Enter');
    assert.equal(p.flow.mode, 'intro', old);
    p.rest(HALF);
    p.key('Enter');
    assert.equal(p.storage.mazearcade_settings, old + '.H1');
    assert.equal(p.flow.mode, 'reminder');
  }
});

test('4: when nothing can be saved, the screens show once per page load', () => {
  const blocked = () => { throw new Error('blocked'); };
  const p = desktop(undefined, { localStorage: { getItem: blocked, setItem: blocked } });
  Object.defineProperty(p.win.document, 'cookie', { get: blocked, set: blocked });
  for (const mode of ['intro', 'reminder', 'playing']) {
    p.key('Enter');
    assert.equal(p.flow.mode, mode);
    p.rest(HALF);
  }
  for (const key of ['Escape', 'ArrowUp', 'Enter', 'Enter', 'Enter']) p.key(key);
  assert.equal(p.flow.mode, 'playing', 'the next game starts at once');
});

test('2: input in the first half second of each new screen is ignored', () => {
  const p = atIntro(HALF - 1);
  p.key('Enter');
  assert.equal(p.flow.mode, 'intro', 'a key at 467 ms');
  p.key('Enter');
  assert.equal(p.flow.mode, 'reminder', 'a key at 500 ms');
  p.rest(HALF - 1);
  p.click(40, 12);
  p.tick();
  assert.equal(p.flow.mode, 'reminder', 'a click at 467 ms');
  p.click(40, 12);
  p.tick();
  assert.equal(p.flow.mode, 'playing', 'a click at 500 ms');
});

test('2: a held or repeated key does not go on, on either screen', () => {
  const p = desktop();
  p.down('Enter');
  p.tick();
  assert.equal(p.flow.mode, 'intro');
  p.rest(HALF * 2);
  p.down('Enter', { repeat: true });
  p.down('Enter');
  p.tick();
  assert.equal(p.flow.mode, 'intro', 'Enter is still held from the title');
  p.up('Enter');
  p.down(' ');
  p.tick();
  assert.equal(p.flow.mode, 'reminder');
  p.rest(HALF * 2);
  p.down(' ', { repeat: true });
  p.tick();
  assert.equal(p.flow.mode, 'reminder', 'the key that left the instructions');
  p.up(' ');

  // A key that goes down during the quiet time is not new afterwards.
  const q = atIntro(0);
  q.down('z');
  q.rest(HALF * 2);
  q.down('z', { repeat: true });
  q.tick();
  assert.equal(q.flow.mode, 'intro');
});

test('2: a key used on these screens does nothing on the next one', () => {
  const p = atIntro();
  p.key('Enter');
  p.rest(HALF);
  p.down('ArrowRight');
  p.tick();
  assert.equal(p.flow.mode, 'playing');
  const at = { ...p.flow.game.player };
  p.down('ArrowRight', { repeat: true });
  p.rest(5);
  assert.deepEqual(p.flow.game.player, at, 'the arrow that started the game does not move');
  assert.deepEqual(p.keys.held, {});
  assert.deepEqual(p.keys.pressed, []);
  p.up('ArrowRight');
  p.down('ArrowRight');
  p.tick();
  assert.notDeepEqual(p.flow.game.player, at, 'a new press moves');

  const q = atIntro();
  q.key('Enter');
  q.rest(HALF);
  q.down('Enter');
  q.tick();
  q.down('Enter', { repeat: true });
  q.tick();
  q.up('Enter');
  q.key('p');
  assert.equal(q.flow.mode, 'paused');
});

test('2: presses that waited before the screen appeared do not skip it', () => {
  const p = desktop();
  for (const key of ['Enter', 'ArrowDown', 'Enter', 'm']) {
    p.down(key);
    p.up(key);
  }
  p.events.frame(1000);
  assert.equal(p.flow.mode, 'intro');
  assert.deepEqual(p.keys.pressed, []);
  assert.equal(p.flow.settings.sound, true);
});

test('2: a key with Ctrl, Meta or Alt is left to the browser; M and Escape go on like any key', () => {
  const p = atIntro();
  let prevented = 0;
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
    p.events.keydown({ key: 'r', preventDefault() { prevented++; }, ...extra });
    p.tick();
  }
  assert.equal(prevented, 0);
  assert.equal(p.flow.mode, 'intro');
  p.key('m');
  assert.equal(p.flow.mode, 'reminder');
  assert.equal(p.flow.settings.sound, true, 'M does not mute on these screens');
  p.rest(HALF);
  p.key('Escape');
  assert.equal(p.flow.mode, 'playing');
});

test('2: a click goes on anywhere, without firing; a press from before the half second does not count', () => {
  // A browser reports a press as a pointerdown and then a mousedown.
  const press = (p, type, extra) => {
    const send = (name) => p.events[name]({ type: name, offsetX: 10, offsetY: 10, pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, preventDefault() {}, ...extra });
    send(type);
    if (type === 'pointerdown') send('mousedown');
  };
  const release = (p) => {
    press(p, 'pointerup', { buttons: 0 });
    press(p, 'click', { buttons: 0 });
    p.tick();
  };
  // Pressed on the title, released long after the instructions appeared.
  const p = desktop();
  press(p, 'pointerdown');
  p.key('Enter');
  p.rest(HALF * 2);
  release(p);
  assert.equal(p.flow.mode, 'intro');
  // Pressed inside the half second.
  const q = atIntro(3);
  press(q, 'pointerdown');
  q.rest(HALF);
  release(q);
  assert.equal(q.flow.mode, 'intro');
  press(q, 'pointerdown');
  release(q);
  assert.equal(q.flow.mode, 'reminder');
  q.rest(HALF);
  press(q, 'pointerdown');
  release(q);
  assert.equal(q.flow.mode, 'playing');
  q.rest(3);
  assert.equal(q.flow.game.shots.length, 0, 'the click that started the game did not fire');
});

test('1: a click on START GAME shows the instructions, and a double click does not skip them', () => {
  const p = desktop();
  p.click(31, 11);
  p.tick();
  assert.equal(p.flow.mode, 'intro');
  p.click(31, 11);
  p.tick();
  assert.equal(p.flow.mode, 'intro');
});

// ---- touch ----

function phone(storage, options) {
  const p = touchPage({ ...PHONE, ...options }, storage);
  let n = 0;
  const tick = () => { p.events.frame(Math.ceil(++n * 1000 / 30)); };
  const now = () => Math.ceil(n * 1000 / 30);
  const rest = (count) => { for (let i = 0; i < count; i++) tick(); };
  const tapAt = (x, y, at) => {
    p.send('touchstart', at, [1, x, y]);
    p.send('touchend', at + 100, [1, x, y]);
    tick();
  };
  const tap = (x = 300, y = 200) => tapAt(x, y, now());
  const key = (name) => {
    p.events.keydown({ key: name, preventDefault() {} });
    p.events.keyup({ key: name });
    tick();
  };
  return { ...p, tick, now, rest, tap, tapAt, key };
}
// The START GAME row of the doubled title.
const start = (p) => p.tap(168, 80);

test('1, 4: a touch device sees the touch instructions and no reminder; a tap goes on', () => {
  const p = phone();
  start(p);
  assert.equal(p.flow.mode, 'intro');
  phoneShows(p, TOUCH);
  p.rest(HALF);
  p.tap(8, 390);
  assert.equal(p.flow.mode, 'playing');
  assert.equal(p.storage.mazearcade_settings, SEEN);
  assert.equal(p.flow.game.shots.length, 0);

  const next = phone(p.storage);
  start(next);
  assert.equal(next.flow.mode, 'playing');
});

test('2: a tap that starts in the first half second is ignored, and a click or key goes on too', () => {
  const p = phone();
  start(p);
  p.rest(HALF - 1);
  p.tap();
  assert.equal(p.flow.mode, 'intro', 'a tap at 467 ms');
  p.tap();
  assert.equal(p.flow.mode, 'playing', 'a tap at 500 ms');

  const q = phone();
  start(q);
  const early = q.now();
  q.rest(HALF);
  q.send('touchstart', early, [1, 300, 200]);
  q.send('touchend', early + 100, [1, 300, 200]);
  q.tick();
  assert.equal(q.flow.mode, 'intro', 'the touch began early, whenever it is handled');
  q.key('a');
  assert.equal(q.flow.mode, 'playing');

  const r = phone();
  start(r);
  r.events.mousedown({ button: 0 });
  r.rest(HALF);
  r.click(20, 5);
  r.tick();
  assert.equal(r.flow.mode, 'intro', 'pressed early with a mouse on the touch layout');
  r.events.mousedown({ button: 0 });
  r.click(20, 5);
  r.tick();
  assert.equal(r.flow.mode, 'playing');
});

test('2: a finger down when the screen appears does not go on when it lifts', () => {
  const p = phone();
  p.send('touchstart', 0, [7, 168, 80]);
  p.send('touchend', 50, [7, 168, 80]);
  p.send('touchstart', 0, [8, 300, 200]);
  p.tick();
  assert.equal(p.flow.mode, 'intro');
  p.rest(HALF * 2);
  p.send('touchend', 100, [8, 300, 200]);
  p.tick();
  assert.equal(p.flow.mode, 'intro');
});

// ---- review fixes: kipes-S1-R-CODE-r2 F1 to F3 ----

const OLDER = 'v1.2.4.0.5.2047.CTK';

// A visit with a cookie that can be read and no longer written, beside working local storage.
function readOnlyCookie(cookie, storage, options) {
  const canvas = { style: {}, addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0 }), getContext: () => ({ putImageData() {} }) };
  const document = {
    body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas,
    get cookie() { return cookie; },
    set cookie(v) { throw new Error('read-only'); },
  };
  return desktop(storage, { document, ...options });
}

test('4: "seen" saved in local storage is not hidden by an older cookie that cannot be written', () => {
  const cookie = 'mazearcade_settings=' + OLDER + '; mazearcade_scores=CTK.9000.7.2';
  const storage = { mazearcade_settings: OLDER, mazearcade_scores: 'AB.4500.3.1' };
  const first = readOnlyCookie(cookie, storage);
  for (const mode of ['intro', 'reminder', 'playing']) {
    first.key('Enter');
    assert.equal(first.flow.mode, mode);
    first.rest(HALF);
  }
  assert.equal(storage.mazearcade_settings, OLDER + '.H1');

  const next = readOnlyCookie(cookie, storage);
  assert.deepEqual(next.flow.settings, { ...api.decodeSettings(OLDER), seen: true });
  assert.deepEqual(next.flow.scores, api.decodeScores('CTK.9000.7.2'), 'the cookie’s scores still come first');
  next.key('Enter');
  assert.equal(next.flow.mode, 'playing');

  // Only "seen" comes from local storage: every other field is the cookie's.
  const other = readOnlyCookie(cookie, { mazearcade_settings: 'v1.0.0.1.1.0.ZZ.1.L0.H1' });
  assert.deepEqual(other.flow.settings, { ...api.decodeSettings(OLDER), seen: true });
});

test('4: without a valid "seen" in local storage the older cookie is used as it is', () => {
  const cookie = 'mazearcade_settings=' + OLDER;
  const blocked = () => { throw new Error('blocked'); };
  for (const [storage, options] of [[{}], [{ mazearcade_settings: OLDER }], [{ mazearcade_settings: 'nonsense.H1' }],
    [{}, { localStorage: { getItem: blocked, setItem: blocked } }]]) {
    const p = readOnlyCookie(cookie, storage, options);
    assert.deepEqual(p.flow.settings, api.decodeSettings(OLDER));
    p.key('Enter');
    assert.equal(p.flow.mode, 'intro');
  }
});

// Goes through both first-play screens by Enter, from the title into the game. `held` goes down on
// the title, behind the Enter of START GAME (an arrow pressed before it would move the highlight).
function throughScreens(p, held) {
  p.down('Enter');
  p.events.keydown({ preventDefault() {}, ...held });
  p.up('Enter');
  p.tick();
  for (const mode of ['intro', 'reminder']) {
    assert.equal(p.flow.mode, mode);
    p.rest(HALF);
    p.down('Enter');
    p.up('Enter');
    p.tick();
  }
  assert.equal(p.flow.mode, 'playing');
}

test('2: a key held from before START GAME neither fires nor moves until it is pressed again', () => {
  const at = (p) => [p.flow.game.player.x, p.flow.game.player.y];
  for (const event of [{ key: 'ArrowUp' }, { key: 'ArrowDown' }, { key: 'ArrowLeft' }, { key: 'ArrowRight' },
    { key: 'w', code: 'KeyW' }, { key: ' ', code: 'Space' }]) {
    const p = desktop();
    throughScreens(p, event);
    const start = at(p);
    const still = (why) => {
      p.rest(4);
      assert.deepEqual(at(p), start, event.key + ' ' + why);
      assert.equal(p.flow.game.shots.length, 0, event.key + ' ' + why);
    };
    still('held');
    for (let i = 0; i < 3; i++) p.events.keydown({ preventDefault() {}, repeat: true, ...event });
    still('repeated');
    p.events.keyup(event);
    p.events.keydown({ preventDefault() {}, ...event });
    p.tick();
    if (event.key === ' ') assert.equal(p.flow.game.shots.length, 1, 'a new press fires');
    else assert.notDeepEqual(at(p), start, event.key + ' pressed again moves');
  }
});

test('2: a held M does not mute in the game, and a held key is also spent on the touch layout and from SETTINGS', () => {
  const p = desktop();
  throughScreens(p, { key: 'm' });
  p.down('m', { repeat: true });
  p.tick();
  assert.equal(p.flow.settings.sound, true);
  p.up('m');
  p.key('m');
  assert.equal(p.flow.settings.sound, false);

  const q = phone();
  q.events.keydown({ key: ' ', preventDefault() {} });
  start(q);
  q.rest(HALF);
  q.key('a');
  assert.equal(q.flow.mode, 'playing');
  q.events.keydown({ key: ' ', repeat: true, preventDefault() {} });
  q.rest(4);
  assert.equal(q.flow.game.shots.length, 0);

  const r = desktop();
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp', 'ArrowUp']) r.key(key);
  r.down('ArrowDown');
  r.tick();
  r.down('ArrowUp');
  r.tick();
  r.down('Enter');
  r.tick();
  assert.equal(r.flow.mode, 'howto');
  r.rest(HALF);
  r.key('x');
  assert.equal(r.flow.mode, 'settings');
  const cursor = r.flow.cursor;
  r.down('ArrowUp', { repeat: true });
  r.tick();
  assert.equal(r.flow.cursor, cursor, 'the arrow held from before does not move the highlight');
});

// Every mapped name that two physical keys share, as a browser reports the two keys (the number pad
// with Num Lock off sends the arrow names).
const SHARED = [
  [{ key: '=', code: 'Equal' }, { key: '+', code: 'NumpadAdd' }],
  [{ key: '-', code: 'Minus' }, { key: '-', code: 'NumpadSubtract' }],
  [{ key: 'Enter', code: 'Enter' }, { key: 'Enter', code: 'NumpadEnter' }],
  ...[['ArrowUp', 8], ['ArrowDown', 2], ['ArrowLeft', 4], ['ArrowRight', 6], ['Home', 7], ['PageUp', 9], ['End', 1], ['PageDown', 3]]
    .map(([key, n]) => [{ key, code: key }, { key, code: 'Numpad' + n }]),
].flatMap(([a, b]) => [[a, b], [b, a]]);

const send = (p, key, repeat = false) => p.events.keydown({ ...key, repeat, preventDefault() {} });

// The repeat of `key`, which is still held, leaves no key held, no press waiting and the game as it was.
function noEffect(p, key, why) {
  const before = JSON.stringify([p.flow.mode, p.flow.settings, p.flow.game.player]);
  send(p, key, true);
  assert.deepEqual(p.keys.held, {}, why);
  assert.deepEqual(p.keys.pressed, [], why);
  p.tick();
  assert.equal(JSON.stringify([p.flow.mode, p.flow.settings, p.flow.game.player]), before, why);
}

test('2: the other key of the same name does not free the key that left the reminder', () => {
  for (const [first, second] of SHARED) {
    const why = first.code + ', then ' + second.code;
    const p = atIntro();
    p.key('x');
    p.rest(HALF);
    send(p, first);
    p.tick();
    assert.equal(p.flow.mode, 'playing', why);
    send(p, second);
    p.events.keyup(second);
    p.tick();
    noEffect(p, first, why);
    // Released and pressed again it works.
    p.events.keyup(first);
    send(p, first);
    assert.equal(Object.keys(p.keys.held).length, 1, why + ': a new press');
  }
});

test('2: the other key of the same name does not free a key held when the screens are left', () => {
  for (const [first, second] of SHARED) {
    for (const both of [false, true]) {
      const why = first.code + ' held, ' + second.code + (both ? ' held with it' : ' pressed after');
      const p = desktop();
      // Either Enter key starts the game, so a held Enter is the one that did.
      if (first.key === 'Enter') send(p, first);
      else {
        p.down('Enter');
        send(p, first);
        p.up('Enter');
      }
      if (both) send(p, second);
      p.tick();
      for (const mode of ['intro', 'reminder']) {
        assert.equal(p.flow.mode, mode, why);
        p.rest(HALF);
        p.key('x');
      }
      assert.equal(p.flow.mode, 'playing', why);
      if (!both) send(p, second);
      p.events.keyup(second);
      p.tick();
      noEffect(p, first, why);
    }
  }
});

test('2: a same-named key first pressed on a screen while the other is held stays without effect', () => {
  for (const [first, second] of SHARED) {
    const why = first.code + ' held, ' + second.code + ' pressed on the instructions';
    const p = desktop();
    if (first.key === 'Enter') send(p, first);
    else {
      p.down('Enter');
      send(p, first);
      p.up('Enter');
    }
    p.tick();
    p.rest(HALF);
    send(p, second);
    p.tick();
    assert.equal(p.flow.mode, 'intro', why + ': a name already held does not go on');
    p.events.keyup(first);
    for (const mode of ['intro', 'reminder']) {
      assert.equal(p.flow.mode, mode, why);
      p.rest(HALF);
      p.key('x');
    }
    assert.equal(p.flow.mode, 'playing', why);
    noEffect(p, second, why);
  }
});

// A mouse press and release as a browser reports them, at pixel (x, y) of the frame.
function mouseAt(p, x, y) {
  const send = (name, buttons) => p.events[name]({ type: name, offsetX: x, offsetY: y, pointerType: 'mouse', pointerId: 1, button: 0, buttons, preventDefault() {} });
  return {
    press() { send('pointerdown', 1); send('mousedown', 1); },
    release() { send('pointerup', 0); send('click', 0); },
  };
}

test('2: a press begun on the instructions from SETTINGS does nothing when released after a key left them', () => {
  const p = desktop();
  for (const key of ['ArrowDown', 'ArrowDown', 'Enter', 'ArrowUp', 'ArrowUp', 'Enter']) p.key(key);
  assert.equal(p.flow.mode, 'howto');
  const onSound = mouseAt(p, 30 * 8 + 4, 5 * 16 + 4);
  onSound.press();
  p.rest(HALF);
  p.key('Enter');
  const before = [p.flow.mode, p.flow.cursor, p.flow.settings.sound];
  onSound.release();
  p.tick();
  assert.deepEqual([p.flow.mode, p.flow.cursor, p.flow.settings.sound], before);
  // The next press and release are an ordinary menu click.
  onSound.press();
  onSound.release();
  p.tick();
  assert.equal(p.flow.settings.sound, !before[2]);
});

test('2: a press begun on the reminder does not pause the game when released after a key left it', () => {
  const p = atIntro();
  p.key('Enter');
  p.rest(HALF);
  const onHint = mouseAt(p, 72 * 8 + 4, 4);
  onHint.press();
  p.key('Enter');
  assert.equal(p.flow.mode, 'playing');
  onHint.release();
  p.rest(2);
  assert.equal(p.flow.mode, 'playing');
  assert.equal(p.flow.game.shots.length, 0);
  onHint.press();
  onHint.release();
  p.tick();
  assert.equal(p.flow.mode, 'paused', 'a new click on the hint pauses');
});
