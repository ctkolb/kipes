'use strict';

// v0.5.0 item 20 (brief revisions 3 and 4): the mouse in the menus of the desktop layout.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const page = require('./touch-baseline.test.js');

const HALF = api.RULES.tickHz / 2;

// The shared page at font scale 1, addressed by cell. LIGHTING is left as saved.
function surface(options, storage) {
  const p = page(options, storage);
  function send(type, cx, cy, extra) {
    if (p.events[type]) p.events[type]({ type, offsetX: cx * 8 + 4, offsetY: cy * 16 + 8, pointerType: 'mouse', pointerId: 1, button: 0, buttons: 1, preventDefault() {}, ...extra });
  }
  const move = (cx, cy, extra) => send('pointermove', cx, cy, { button: -1, buttons: 0, ...extra });
  // Press, release and the click the browser then reports.
  const click = (cx, cy, extra) => {
    send('pointerdown', cx, cy, extra);
    send('pointerup', cx, cy, { buttons: 0, ...extra });
    send('click', cx, cy, { buttons: 0, ...extra });
  };
  const choose = (cx, cy, extra) => { click(cx, cy, extra); p.tick(); };
  const rest = (n) => { for (let i = 0; i < n; i++) p.tick(); };
  return { ...p, send, move, click, choose, rest };
}

const TITLE_Y = 11;
// v0.6.0 amendment 1: the line of each SETTINGS row.
const SETTINGS_LINES = [4, 6, 7, 8, 9, 10, 11, 12, 14];
const pauseRows = () => ({ x: Math.floor((80 - 24) / 2), y: Math.floor((25 - 7) / 2) + 3 });
const shows = (p) => p.picture(api.screenFor(p.flow, { cols: 80, rows: 25 }), 1);

function onTitle(row) {
  const p = surface();
  if (row !== undefined) p.choose(31, TITLE_Y + row);
  return p;
}

test('20: pointing at a title row highlights it, without a sound, from column 29 to 53', () => {
  const p = surface();
  for (let row = 4; row >= 0; row--) {
    for (const x of [29, 53]) {
      p.move(x, TITLE_Y + row);
      p.tick();
      assert.equal(p.flow.cursor, row, x + ',' + row);
      assert.deepEqual(p.flow.events, []);
      shows(p);
    }
  }
  p.move(31, TITLE_Y + 3);
  p.tick();
  for (const [x, y] of [[28, TITLE_Y], [54, TITLE_Y], [31, TITLE_Y - 1], [31, TITLE_Y + 5], [60, 22], [0, 0]]) {
    p.move(x, y);
    p.tick();
    assert.equal(p.flow.cursor, 3, 'stays off the rows: ' + x + ',' + y);
  }
  assert.equal(p.flow.mode, 'title');
});

test('20: the highlight follows only a pointer that moves', () => {
  const p = surface();
  p.move(31, TITLE_Y + 2);
  p.tick();
  p.key('ArrowDown');
  assert.equal(p.flow.cursor, 3);
  p.move(31, TITLE_Y + 2);
  p.tick();
  assert.equal(p.flow.cursor, 3, 'the same point again');
  p.move(32, TITLE_Y + 2);
  p.tick();
  assert.equal(p.flow.cursor, 2);
});

test('20: a click on a title row does what Enter does there, with its sound', () => {
  const want = [['playing', ['start']], ['title', ['menu']], ['settings', ['menu']], ['scores', ['menu']], ['about', ['menu']]];
  want.forEach(([mode, events], row) => {
    const p = surface();
    p.choose(31, TITLE_Y + row);
    assert.equal(p.flow.mode, mode, 'row ' + row);
    assert.deepEqual(p.flow.events.filter((e) => e !== 'spawn'), events, 'row ' + row);
  });
  const p = surface();
  for (const skill of [2, 0, 1]) {
    p.choose(46, TITLE_Y + 1);
    assert.equal(p.flow.settings.skill, skill, 'the difficulty steps and wraps');
  }
});

test('20: the click that starts or resumes a game never fires, also held or twice', () => {
  const p = surface();
  p.send('pointerdown', 31, TITLE_Y);
  p.tick();
  p.send('pointerup', 31, TITLE_Y, { buttons: 0 });
  p.send('click', 31, TITLE_Y);
  p.rest(3);
  assert.equal(p.flow.mode, 'playing');
  assert.deepEqual(p.flow.game.shots, []);
  p.flow.game.hunters = [];
  p.key('p');
  const at = pauseRows();
  p.click(at.x + 8, at.y);
  p.click(at.x + 8, at.y);
  p.rest(4);
  assert.equal(p.flow.mode, 'playing', 'two clicks before a tick resume once');
  assert.deepEqual(p.flow.game.shots, []);
});

test('20: the pause menu is pointed at and clicked inside its box', () => {
  const at = pauseRows();
  function paused() {
    const p = onTitle(0);
    p.flow.settings.lighting = false;
    p.flow.game.hunters = [];
    p.key('p');
    return p;
  }
  const p = paused();
  for (const [x, row] of [[at.x + 1, 2], [at.x + 22, 1], [at.x + 6, 0]]) {
    p.move(x, at.y + row);
    p.tick();
    assert.equal(p.flow.cursor, row);
    assert.deepEqual(p.flow.events, []);
    shows(p);
  }
  for (const [x, y] of [[at.x, at.y + 2], [at.x + 23, at.y + 2], [at.x + 8, at.y - 1], [at.x + 8, at.y + 3]]) {
    p.choose(x, y);
    assert.deepEqual([p.flow.mode, p.flow.cursor], ['paused', 0], 'outside the rows: ' + x + ',' + y);
  }
  p.choose(at.x + 8, at.y + 1);
  assert.deepEqual([p.flow.mode, p.flow.back], ['settings', 'paused']);
  const q = paused();
  q.choose(at.x + 8, at.y + 2);
  assert.equal(q.flow.mode, 'gameover');
});

test('20: SETTINGS rows are pointed at from column 20 to 55 and clicked', () => {
  const p = onTitle(2);
  assert.equal(p.flow.mode, 'settings');
  for (let row = 8; row >= 0; row--) {
    for (const x of [20, 55]) {
      p.move(x, SETTINGS_LINES[row]);
      p.tick();
      assert.equal(p.flow.cursor, row, x + ',' + row);
    }
  }
  shows(p);
  for (const [x, y] of [[19, 8], [56, 8], [58, 10], [30, 2], [30, 24]]) {
    p.choose(x, y);
    assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', 0], 'outside: ' + x + ',' + y);
  }
  assert.equal(p.flow.settings.skill, 1);
  p.choose(30, 12);
  assert.equal(p.flow.settings.lighting, false);
  assert.deepEqual(p.flow.events, ['menu']);
  p.choose(30, 10); // v0.6.0 amendment 1: the switches are on their own screen
  assert.equal(p.flow.mode, 'effects');
  p.choose(30, 4);
  assert.equal(p.flow.settings.sfx.fire, false);
  p.choose(30, 4);
  assert.deepEqual(p.flow.events, ['fire']);
  p.choose(30, 18);
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', 5]);
  p.choose(30, 14);
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['title', 2]);
});

test('20: a click on a value row at its last value wraps; keys and Enter stop there', () => {
  const p = onTitle(2);
  const cases = [[6, 'skill', 2, 0], [7, 'zoom', 8, 0], [9, 'volume', 5, 1]];
  for (const [y, key, last, first] of cases) {
    p.flow.settings[key] = last;
    p.move(30, y);
    p.tick();
    p.key('Enter');
    assert.equal(p.flow.settings[key], last, key + ': Enter');
    p.key('ArrowRight');
    assert.equal(p.flow.settings[key], last, key + ': right');
    p.choose(46, y);
    assert.equal(p.flow.settings[key], first, key + ': click');
    assert.deepEqual(p.flow.events, ['menu']);
    p.choose(46, y);
    assert.equal(p.flow.settings[key], first + 1, key + ': the next value');
  }
});

// The three screens a click leaves, each entered just now.
const LEAVES = {
  scores: (p) => p.choose(31, TITLE_Y + 3),
  about: (p) => p.choose(31, TITLE_Y + 4),
  gameover: (p) => {
    p.choose(31, TITLE_Y);
    p.flow.game.lives = 1;
    p.flow.game.score = 0;
    p.flow.game.hunters = [{ x: p.flow.game.player.x, y: p.flow.game.player.y }];
    p.tick();
  },
};

test('20: on scores, about and game over a click goes on, but not in the first half second', () => {
  for (const [mode, enter] of Object.entries(LEAVES)) {
    for (const wait of [0, HALF - 1, HALF]) {
      const p = surface();
      enter(p);
      assert.equal(p.flow.mode, mode);
      p.rest(wait);
      p.choose(5, 5);
      assert.equal(p.flow.mode, wait < HALF ? mode : 'title', mode + ' after ' + wait);
      if (wait < HALF) {
        p.rest(HALF);
        assert.equal(p.flow.mode, mode, 'an early click is dropped, not kept');
      } else assert.deepEqual(p.flow.events, ['menu']);
    }
    // Enter is not held back.
    const p = surface();
    enter(p);
    p.key('Enter');
    assert.equal(p.flow.mode, 'title', mode + ' by Enter at once');
  }
});

test('20: a link only opens, also in the first half second', () => {
  const p = surface();
  LEAVES.about(p);
  p.choose(54, 13);
  assert.equal(p.opens.length, 1);
  p.rest(HALF);
  p.choose(54, 13);
  assert.equal(p.opens.length, 2);
  assert.equal(p.flow.mode, 'about');
  const q = surface();
  q.choose(62, 22);
  assert.equal(q.opens.length, 1);
  assert.equal(q.flow.mode, 'title');
});

test('20: a press that fired does not act on the screen where it is released', () => {
  const p = onTitle(0);
  p.send('pointerdown', 31, TITLE_Y);
  p.flow.game.lives = 1;
  p.flow.game.score = 0;
  p.flow.game.hunters = [{ x: p.flow.game.player.x, y: p.flow.game.player.y }];
  p.tick();
  assert.equal(p.flow.mode, 'gameover');
  p.rest(HALF);
  p.send('pointerup', 31, TITLE_Y, { buttons: 0 });
  p.send('click', 31, TITLE_Y);
  p.tick();
  assert.equal(p.flow.mode, 'gameover');
  p.choose(31, TITLE_Y);
  assert.equal(p.flow.mode, 'title', 'the next click goes on');
});

test('20: a waiting key goes first, a lost focus drops a waiting click, and the initials screen takes none', () => {
  const p = surface();
  p.events.keydown({ key: 'ArrowDown' });
  p.click(31, TITLE_Y + 3);
  p.tick();
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['title', 1]);
  p.events.keyup({ key: 'ArrowDown' });
  p.tick();
  assert.equal(p.flow.mode, 'scores');

  const q = onTitle(0);
  q.flow.game.hunters = [];
  q.key('p');
  const at = pauseRows();
  q.click(at.x + 8, at.y + 2);
  q.events.blur();
  q.tick();
  assert.equal(q.flow.mode, 'paused');

  q.flow.game.score = 50;
  q.choose(at.x + 8, at.y + 2);
  assert.equal(q.flow.mode, 'entry');
  q.rest(HALF);
  q.choose(31, TITLE_Y);
  q.choose(5, 5);
  assert.deepEqual([q.flow.mode, q.flow.entry], ['entry', '']);
});

test('20, 12: only a mouse works the menus, and the touch layout is as before', () => {
  for (const pointerType of ['pen', 'touch']) {
    const p = surface();
    p.move(31, TITLE_Y + 3, { pointerType });
    p.choose(31, TITLE_Y + 3, { pointerType });
    assert.deepEqual([p.flow.mode, p.flow.cursor], ['title', 0], pointerType);
  }
  const phone = surface({ navigator: { maxTouchPoints: 5, userAgent: 'Chrome/1' } });
  const before = Buffer.from(phone.canvas.data);
  for (const y of [TITLE_Y, TITLE_Y + 3, 4, 6]) {
    phone.move(31, y);
    phone.choose(31, y);
  }
  assert.deepEqual([phone.flow.mode, phone.flow.cursor], ['title', 0]);
  assert.ok(Buffer.from(phone.canvas.data).equals(before));
});

test('20: a later move owns the highlight after a click or a key that still waits', () => {
  const p = onTitle(2);
  p.click(30, 12); // v0.6.0 amendment 1: LIGHTING
  p.move(30, 11);
  p.tick();
  assert.equal(p.flow.settings.lighting, false, 'the click acts on the row clicked');
  assert.equal(p.flow.cursor, 6, 'the later move');
  p.tick();
  assert.equal(p.flow.cursor, 6, 'a still pointer keeps it');

  const q = surface();
  q.events.keydown({ key: 'ArrowDown' });
  q.move(31, TITLE_Y + 3);
  q.events.keydown({ key: 'ArrowUp' });
  q.tick();
  assert.equal(q.flow.cursor, 3, 'after the arrow made before the move');
  q.tick();
  assert.equal(q.flow.cursor, 2, 'and before the arrow made after it');
});

test('20: a key acts on the row highlighted when it was made, not on a later move', () => {
  const at = pauseRows();
  function paused() {
    const p = onTitle(0);
    p.flow.game.hunters = [];
    p.key('p');
    return p;
  }
  const p = paused();
  p.events.keydown({ key: 'Enter' });
  p.move(at.x + 8, at.y + 2);
  p.tick();
  assert.equal(p.flow.mode, 'playing', 'Enter on RESUME');

  const q = paused();
  q.move(at.x + 8, at.y + 1);
  q.events.keydown({ key: 'Enter' });
  q.move(at.x + 8, at.y + 2);
  q.tick();
  assert.deepEqual([q.flow.mode, q.flow.back], ['settings', 'paused'], 'a move between two ticks still counts');
});

test('20: a move made after a click keeps the highlight past a key that goes first', () => {
  const p = onTitle(2);
  p.click(30, 12);
  p.move(30, 11);
  p.events.keydown({ key: 'm' });
  p.tick();
  assert.deepEqual([p.flow.settings.sound, p.flow.cursor], [false, 6]);
  p.tick();
  assert.deepEqual([p.flow.settings.lighting, p.flow.cursor], [false, 6]);

  // An arrow made after the move moves on from it.
  const q = surface();
  q.click(31, TITLE_Y + 1);
  q.move(31, TITLE_Y + 2);
  q.events.keydown({ key: 'ArrowDown' });
  q.events.keydown({ key: 'Enter' });
  q.tick();
  assert.equal(q.flow.cursor, 3);
  q.tick();
  assert.equal(q.flow.mode, 'scores');
});

test('20: a waiting move is dropped with the screen it was made on, and by a lost focus', () => {
  const p = surface();
  p.move(31, TITLE_Y + 2);
  p.events.keydown({ key: 'Enter' });
  p.move(31, TITLE_Y + 4);
  p.tick();
  assert.deepEqual([p.flow.mode, p.flow.cursor], ['settings', 0]);
  p.tick();
  assert.equal(p.flow.cursor, 0);

  const q = surface();
  q.events.keydown({ key: 'ArrowDown' });
  q.move(31, TITLE_Y + 3);
  q.events.blur();
  q.tick();
  q.tick();
  assert.equal(q.flow.cursor, 0);
});

test('20: the half second runs from the first draw, also in a catch-up frame', () => {
  const p = surface();
  const at = (timeStamp) => p.click(5, 5, { timeStamp });
  for (const key of ['ArrowUp', 'Enter']) {
    p.events.keydown({ key });
    p.events.keyup({ key });
  }
  p.events.frame(34);
  // ABOUT is entered on the first of five ticks, all drawn together at 201.
  p.events.frame(201);
  assert.equal(p.flow.mode, 'about');
  for (let frame = 7; frame <= 18; frame++) p.events.frame(Math.ceil(frame * 1000 / 30));
  for (const early of [601, 700]) {
    at(early);
    p.events.frame(early + 33);
    assert.equal(p.flow.mode, 'about', 'a click at ' + early);
  }
  at(701);
  p.events.frame(767);
  assert.equal(p.flow.mode, 'title', 'half a second after the draw');
});
