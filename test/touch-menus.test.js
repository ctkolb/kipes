'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');
const surface = require('./touch.test.js');

function prompt(p, row, x, label, slots) {
  const b = api.screenFor(p.flow);
  api.text(b, 2, row, ' '.repeat(76), 7);
  api.text(b, x, row, label, slots ? 14 : 15);
  if (slots) {
    api.text(b, 2, 21, ' '.repeat(76), 7);
    for (const [left, value] of [[18, slots[0]], [28, slots[1]], [38, slots[2]], [52, 'OK'], [62, 'SKIP']]) {
      const width = value.length === 1 ? 9 : 8;
      for (const y of [21, 22]) api.text(b, left, y, ' '.repeat(width), 31);
      api.text(b, left + (width - value.length) / 2, 22, value, 31);
    }
  }
  p.picture(b);
}

function finish(p, score) {
  p.cell(29, 11);
  assert.equal(p.flow.mode, 'playing');
  p.flow.game.score = score;
  p.cell(79, 0);
  assert.equal(p.flow.mode, 'paused');
  p.cell(50, 14);
  assert.equal(p.flow.mode, score ? 'entry' : 'gameover');
}

test('8, 10: title bounds, selection, difficulty wrap, returns and keyboard-only settings', () => {
  const p = surface();
  const before = p.bytes();
  for (const [x, y] of [[28, 11], [54, 11], [31, 10], [31, 16]]) p.cell(x, y);
  p.send('touchstart', 0, [1, 240, 191], [2, 250, 180]);
  p.send('touchend', 100, [2, 250, 180], [1, 240, 192]);
  assert.equal(p.flow.mode, 'title');
  assert.equal(p.flow.cursor, 0);
  assert.equal(p.bytes(), before);
  p.cell(53, 13);
  assert.equal(p.flow.mode, 'title');
  assert.equal(p.flow.cursor, 2);
  p.picture(api.screenFor(p.flow));
  p.key('Enter');
  assert.equal(p.flow.mode, 'settings');
  p.cell(31, 11);
  assert.equal(p.flow.mode, 'settings');
  assert.equal(p.bytes(), before);
  p.key('Escape');
  for (const [x, skill] of [[46, 2], [53, 0], [29, 1]]) {
    p.cell(x, 12);
    assert.equal(p.flow.settings.skill, skill);
    assert.equal(p.flow.cursor, 1);
  }
  for (const [row, mode] of [[14, 'scores'], [15, 'about']]) {
    p.cell(31, row);
    assert.equal(p.flow.mode, mode);
    prompt(p, 20, 33, 'TAP TO RETURN');
    p.cell(0, 0);
    assert.equal(p.flow.mode, 'title');
    assert.equal(p.flow.cursor, row - 11);
  }
});

test('7–8: pause box edges and all actions at normal and minimum view', () => {
  for (const [cols, rows] of [[80, 25], [40, 12]]) {
    const p = surface({ innerWidth: cols * 8, innerHeight: rows * 16 });
    const left = (cols - 24) / 2, top = Math.floor((rows - 7) / 2);
    const before = p.bytes();
    p.cell(53, 11); p.cell(1, 0);
    for (const [x, y] of [[0, 3], [23, 5], [1, 2], [22, 6]]) p.cell(left + x, top + y);
    assert.equal(p.flow.mode, 'paused');
    assert.equal(p.flow.cursor, 0);
    p.cell(left + 1, top + 4);
    assert.equal(p.flow.cursor, 1);
    assert.equal(p.flow.mode, 'paused');
    p.key('Enter'); assert.equal(p.flow.mode, 'settings');
    p.key('Escape');
    p.cell(left + 22, top + 3);
    assert.equal(p.flow.mode, 'playing');
    p.cell(0, 0); p.cell(left + 1, top + 5);
    assert.equal(p.flow.mode, 'gameover');
    prompt(p, 21, 32, 'TAP TO CONTINUE');
    for (let i = 0; i < 15; i++) p.tick();
    p.cell(3, 5);
    assert.equal(p.flow.mode, 'title');
    assert.equal(p.bytes(), before);
  }
});

test('8 rev 2: SKIP never writes either store, even with remembered initials and an edited qualifying score', () => {
  const storage = {
    mazearcade_settings: api.encodeSettings({ ...api.defaultSettings(), name: 'X9' }),
    mazearcade_scores: api.encodeScores([{ name: 'ABC', score: 40, level: 1, skill: 1 }]),
  };
  for (const [x, y] of [[62, 21], [69, 22]]) {
    const p = surface({}, storage);
    const before = p.bytes();
    finish(p, 50);
    prompt(p, 20, 26, 'TAP LETTERS THEN OK OR SKIP', 'X9_');
    for (let i = 0; i < 15; i++) p.tick();
    p.cell(28, 21); p.cell(46, 22);
    assert.equal(p.flow.entry, 'XA');
    prompt(p, 20, 26, 'TAP LETTERS THEN OK OR SKIP', 'X_A');
    for (const [cx, cy] of [[61, 22], [70, 21], [62, 20], [69, 23]]) p.cell(cx, cy);
    assert.equal(p.flow.mode, 'entry');
    p.cell(x, y);
    assert.equal(p.flow.mode, 'gameover');
    assert.equal(p.flow.rank, -1);
    assert.equal(p.flow.settings.name, 'X9');
    assert.deepEqual(p.flow.scores, api.decodeScores(storage.mazearcade_scores));
    prompt(p, 21, 32, 'TAP TO CONTINUE');
    for (let i = 0; i < 15; i++) p.tick();
    p.cell(30, 21); assert.equal(p.flow.mode, 'title');
    assert.equal(p.bytes(), before);
  }
});

test('8 rev 2: SKIP cells outside entry retain profile, field and pause behavior', () => {
  const p = surface();
  const before = p.bytes();
  p.cell(62, 21); p.cell(69, 22);
  assert.equal(p.flow.mode, 'title');
  assert.deepEqual(p.opens, [['https://github.com/ctkolb', '_blank', 'noopener']]);
  p.cell(31, 11); p.cell(62, 21);
  assert.ok(p.flow.events.includes('fire'));
  p.cell(3, 0); p.cell(69, 22);
  assert.equal(p.flow.mode, 'paused');
  assert.equal(p.bytes(), before);
});

test('8: independent slots wrap, empty OK refuses, short OK saves once, keyboard editing still saves', () => {
  const p = surface();
  finish(p, 50);
  const before = p.bytes();
  for (let i = 0; i < 15; i++) p.tick();
  for (const ch of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_') {
    p.cell(18, 21);
    assert.equal(p.flow.entry, ch === '_' ? '' : ch);
  }
  p.cell(52, 21);
  assert.equal(p.flow.mode, 'entry');
  assert.equal(p.bytes(), before);
  p.cell(38, 21); p.cell(36, 22); p.cell(36, 22);
  assert.equal(p.flow.entry, 'BA');
  p.tap(59 * 8, 22 * 16); p.tap(59 * 8, 22 * 16);
  p.tick(); p.tick();
  assert.equal(p.flow.mode, 'gameover');
  assert.equal(p.writes.filter(k => k === 'mazearcade_scores').length, 1);
  assert.deepEqual(api.decodeScores(p.storage.mazearcade_scores), [{ name: 'BA', score: 50, skill: 1, level: 1 }]);
  for (let i = 0; i < 15; i++) p.tick();
  p.cell(10, 10); finish(p, 60);
  p.key('Backspace'); p.key('z');
  p.picture(api.screenFor(p.flow));
  for (let i = 0; i < 15; i++) p.tick();
  p.cell(5, 5);
  prompt(p, 20, 26, 'TAP LETTERS THEN OK OR SKIP', 'BZ_');
  p.cell(26, 22); p.key('Enter');
  assert.equal(p.flow.mode, 'gameover');
  assert.equal(api.decodeScores(p.storage.mazearcade_scores)[0].name, 'CZ');
});

test('8, 11: offset and scaled link bounds, exact synchronous opens, no compatibility double click', () => {
  for (const [scale, dpr] of [[1, 1], [3, 1.5], [2, 1.25]]) {
    const unit = scale / dpr;
    const p = surface({ innerWidth: 640 * unit, innerHeight: 400 * unit, devicePixelRatio: dpr });
    const before = p.bytes();
    function link(left, right, row, path) {
      const x = left * 8 * unit, y = row * 16 * unit;
      for (const [a, b] of [[x, y], [right * 8 * unit - 1, y + 16 * unit - 1]]) {
        p.tap(a, b);
        p.click(0, 0, { offsetX: a, offsetY: b, sourceCapabilities: { firesTouchEvents: true } });
        p.click(0, 0, { offsetX: a, offsetY: b, pointerType: 'touch' });
        assert.deepEqual(p.opens.splice(0), [['https://github.com/' + path, '_blank', 'noopener']]);
      }
      for (const [a, b] of [[x - 1, y], [right * 8 * unit, y], [x, y - 1], [x, y + 16 * unit]]) {
        p.tap(a, b);
        assert.deepEqual(p.opens, []);
      }
    }
    link(60, 77, 22, 'ctkolb');
    p.cell(31, 15, unit);
    assert.equal(p.flow.mode, 'about');
    link(53, 59, 13, 'ctkolb/acoder/');
    p.cell(60, 22, unit);
    assert.equal(p.flow.mode, 'title');
    assert.deepEqual(p.opens, []);
    assert.equal(p.bytes(), before);
  }
});
