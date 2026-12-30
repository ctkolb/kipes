'use strict';

// v0.6.0 items 5 and 6 (D-18): the "desktop play recommended" screen on devices whose main pointer is
// a finger. The page stand-in answers matchMedia itself; no real phone or browser is used.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');
const surface = require('./touch.test.js');
const title = require('./phone-layout.test.js');

const HALF = api.RULES.tickHz / 2;
const finger = (q) => ({ matches: q === '(pointer: coarse)' });
const mouse = () => ({ matches: false });
const touch = (userAgent) => ({ maxTouchPoints: 5, userAgent });
const phone = (userAgent = 'Chrome/140', options, storage) =>
  surface({ navigator: touch(userAgent), matchMedia: finger, ...options }, storage);

// The brief's screen, each line at its column; the browser line only outside Chrome.
function advice(browserLine) {
  const b = api.createBuffer(40, 12);
  api.text(b, 7, 2, 'DESKTOP PLAY RECOMMENDED', api.attr(14, 0));
  api.text(b, 3, 4, 'THIS GAME IS BEST WITH A KEYBOARD', api.attr(7, 0));
  api.text(b, 14, 5, 'AND A MOUSE.', api.attr(7, 0));
  if (browserLine) api.text(b, 4, 7, 'UNTESTED BROWSER - USE CHROME', api.attr(14, 0));
  api.text(b, 12, 9, 'TAP TO CONTINUE', api.attr(15, 1));
  return b;
}

// The 40 by 12 screen at double size over a black strip.
function shows(p, browserLine) {
  const want = api.rasterize(api.createBuffer(), 1);
  want.data.set(api.rasterize(advice(browserLine), 2).data);
  assert.ok(Buffer.from(p.canvas.data).equals(Buffer.from(want.data)), 'the phone screen');
}

// Clarification 1: input is taken once the screen has been drawn for half a second.
function waited(p) {
  for (let i = 0; i < HALF; i++) p.tick();
  return p;
}

test('5: a device whose main pointer is a finger loads on the screen, with the brief’s text, layout and colours', () => {
  for (const [userAgent, line] of [['Chrome/140', false], ['Mobile CriOS/140', false], ['Mobile Safari', true], ['', true]]) {
    const p = phone(userAgent);
    assert.equal(p.flow.mode, 'title');
    shows(p, line);
    for (let i = 0; i < 90; i++) p.tick();
    p.events.resize();
    shows(p, line);
  }
  for (const c of new Set(advice(true).codes)) assert.equal(api.hasGlyph(c), true, 'code 0x' + c.toString(16));
});

test('5: a touchscreen laptop keeps the v0.4.0 title and its notice, and a computer has neither', () => {
  title(surface({ navigator: touch('Chrome/140'), matchMedia: mouse }));
  title(surface({ navigator: touch('Firefox/140'), matchMedia: mouse }), true);
  title(surface({ navigator: touch('Firefox/140') }), true); // a browser without matchMedia
  for (const matchMedia of [mouse, finger]) {
    const p = surface({ navigator: { maxTouchPoints: 0, userAgent: 'Firefox/140' }, matchMedia });
    p.picture(api.titleScreen());
  }
});

test('6: a tap, a click or a key goes on to the plain title, and the screen is not saved', () => {
  const dismissals = [(p) => p.cell(10, 2, 2), (p) => p.cell(22, 11, 2), (p) => p.click(44, 22), (p) => p.key('x'), (p) => p.key('Enter')];
  for (const userAgent of ['Chrome/140', 'Mobile Safari']) {
    for (const [i, dismiss] of dismissals.entries()) {
      const p = waited(phone(userAgent));
      const before = p.bytes();
      dismiss(p);
      p.tick();
      assert.deepEqual([p.flow.mode, p.flow.cursor], ['title', 0], 'dismissal ' + i);
      // The browser warning was on this screen; the title does not repeat it.
      title(p);
      assert.deepEqual(p.opens, []);
      assert.equal(p.bytes(), before);
      shows(phone(userAgent, {}, p.storage), userAgent === 'Mobile Safari');
    }
  }
});

test('6: a repeat, a held finger and a touch that moved leave the screen up', () => {
  const p = waited(phone('Mobile Safari'));
  let prevented = 0;
  for (let i = 0; i < 3; i++) p.events.keydown({ key: 'Enter', repeat: true, preventDefault() { prevented++; } });
  p.tick();
  p.events.keyup({ key: 'Enter' });
  assert.equal(prevented, 3);
  shows(p, true);
  p.tap(100, 100, 1, 251);
  const at = p.now(); // past the half second, so only the movement and the cancel keep the screen
  p.send('touchstart', at, [2, 100, 100]);
  p.send('touchmove', at + 10, [2, 140, 100]);
  p.send('touchend', at + 100, [2, 140, 100]);
  p.send('touchstart', at, [3, 100, 100]);
  p.send('touchcancel', at + 50, [3, 100, 100]);
  p.tick();
  shows(p, true);
  assert.equal(p.flow.mode, 'title');
});

test('6: the key that left the screen does nothing more until it is released', () => {
  const p = waited(phone());
  p.events.keydown({ key: 'Enter', preventDefault() {} });
  p.events.keydown({ key: 'Enter', repeat: true, preventDefault() {} });
  p.tick();
  assert.equal(p.flow.mode, 'title');
  p.events.keyup({ key: 'Enter' });
  p.key('Enter');
  assert.equal(p.flow.mode, 'playing');
});

test('5, 6: a first visit on a phone shows this screen on load, then the touch instructions on START GAME', () => {
  const p = phone('Chrome/140', { firstPlay: true });
  shows(p, false);
  assert.equal(p.flow.mode, 'title');
  waited(p);
  p.cell(10, 2, 2);
  assert.equal(p.flow.mode, 'title', 'the first tap only dismisses, though it lands on START GAME');
  p.cell(10, 2, 2);
  assert.equal(p.flow.mode, 'intro');
  for (let i = 0; i < HALF + 1; i++) p.tick();
  p.send('touchstart', 2000, [1, 200, 200]);
  p.send('touchend', 2100, [1, 200, 200]);
  p.tick();
  assert.equal(p.flow.mode, 'playing', 'no reminder on the touch layout');
});

// ---- review fixes: kipes-S2-R-CODE-r8 F1 and F2 ----

const finger1 = [1, 160, 80];
const ENTER = { key: 'Enter', code: 'Enter' };

test('6, clarification 1: a key, click or tap begun in the first half second is ignored', () => {
  const inputs = [
    ['key', (p, at) => p.events.keydown({ key: 'x', code: 'KeyX', timeStamp: at })],
    ['click', (p, at) => {
      p.events.mousedown({ button: 0, timeStamp: at });
      p.click(20, 6, { pointerType: 'mouse', timeStamp: at + 101 });
    }],
    ['tap', (p, at) => {
      p.send('touchstart', at, finger1);
      p.send('touchend', at + 101, finger1);
    }],
  ];
  for (const [kind, act] of inputs) {
    // The first frame, at time 0, draws the screen.
    const early = phone('Mobile Safari');
    const before = early.bytes();
    act(early, 499); // the click and the tap are released at 600
    early.events.frame(650);
    shows(early, true);
    assert.equal(early.bytes(), before, kind);
    const ready = phone('Mobile Safari');
    act(ready, 500);
    ready.events.frame(650);
    title(ready);
  }
});

test('6, clarification 1: a key pressed too early stays spent until it is released', () => {
  const p = phone('Chrome/140', { firstPlay: true });
  let prevented = 0;
  const enter = (timeStamp, repeat) => p.events.keydown({ ...ENTER, repeat, timeStamp, preventDefault() { prevented++; } });
  enter(100, false);
  assert.equal(prevented, 1, 'the early press is not left to the browser');
  p.events.frame(550);
  shows(p, false);
  p.send('touchstart', 600, finger1);
  p.send('touchend', 650, finger1);
  title(p);
  p.events.blur();
  enter(700, true);
  p.events.frame(750);
  assert.equal(p.flow.mode, 'title');
  p.events.keyup(ENTER);
  enter(760, false);
  p.events.frame(800);
  assert.equal(p.flow.mode, 'intro', 'a new press works');
});

test('6: the key that left the screen stays spent across blur until it is released', () => {
  const p = phone('Chrome/140', { firstPlay: true });
  p.events.frame(600);
  p.events.keydown({ ...ENTER, timeStamp: 601 });
  p.events.blur();
  p.events.keydown({ ...ENTER, repeat: true, timeStamp: 650 });
  p.events.frame(675);
  assert.equal(p.flow.mode, 'title');
  p.events.keyup(ENTER);
  p.events.keydown({ ...ENTER, timeStamp: 681 });
  p.events.frame(715);
  assert.equal(p.flow.mode, 'intro');
});

test('6: a key already repeating on the screen stays spent when a tap leaves it', () => {
  const p = phone('Chrome/140', { firstPlay: true });
  p.events.frame(600);
  p.events.keydown({ ...ENTER, repeat: true, timeStamp: 601 });
  p.send('touchstart', 620, finger1);
  p.send('touchend', 680, finger1);
  title(p);
  p.events.keydown({ ...ENTER, repeat: true, timeStamp: 690 });
  p.events.frame(730);
  assert.equal(p.flow.mode, 'title');
});

test('6: a mouse press begun on the screen does nothing when released after a key left it', () => {
  for (const begun of [100, 601]) {
    const p = phone();
    p.events.mousedown({ button: 0, timeStamp: begun });
    p.events.frame(600);
    p.events.keydown({ key: 'x', code: 'KeyX', timeStamp: 602 });
    title(p);
    p.click(48, 23, { pointerType: 'mouse', timeStamp: 650 }); // the profile link
    assert.deepEqual(p.opens, [], 'press at ' + begun);
    // The next press and release are ordinary.
    p.events.mousedown({ button: 0, timeStamp: 700 });
    p.click(48, 23, { pointerType: 'mouse', timeStamp: 750 });
    assert.equal(p.opens.length, 1, 'press at ' + begun);
  }
});
