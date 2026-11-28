'use strict';

// S6 flow and game-over screen: SIM-11, CTL-6 (S6-FL1..FL9, S6-GO1..GO5).
// The flow is pure data: title -> playing -> gameover -> title. Key-edge detection and
// the real input mapping are S7; here `enter` means "pressed in this step".
// v0.2.0 (D-9) adds the settings, scores, paused and entry modes; test/menus.test.js covers those.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const R = api.RULES;

function room(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) {
    rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  }
  return rows;
}

function needFlow() {
  assert.equal(typeof api.createFlow, 'function', 'createFlow must be exported by src/game.js');
  assert.equal(typeof api.flowStep, 'function', 'flowStep must be exported by src/game.js');
}

function needScreen() {
  assert.equal(typeof api.gameOverScreen, 'function', 'gameOverScreen must be exported by src/game.js');
}

const json = (v) => JSON.stringify(v);
const copy = (v) => JSON.parse(JSON.stringify(v));
const snap = (b) => Buffer.concat([Buffer.from(b.codes), Buffer.from(b.attrs)]).toString('hex');
const rowText = (b, y) => {
  let s = '';
  for (let x = 0; x < b.cols; x++) s += String.fromCharCode(b.codes[y * b.cols + x]);
  return s;
};
const rowsOf = (b) => Array.from({ length: b.rows }, (_, y) => rowText(b, y));

function started(seed) {
  const f = api.createFlow(seed);
  api.flowStep(f, { enter: true });
  return f;
}

// A playing flow whose game is a hand-built 9x3 room with the player on (1, 1).
function arena(seed) {
  const f = started(seed);
  const g = f.game;
  g.level = { number: 1, w: 9, h: 3, rows: room(9, 3), start: { x: 1, y: 1 } };
  g.player = { x: 1, y: 1, facing: 2, moveWait: 0 };
  g.hives = [];
  g.hunters = [];
  g.shots = [];
  return f;
}

// A flow that is one step from game over: one life and a hunter on the player's cell.
function doomed(seed) {
  const f = arena(seed);
  f.game.lives = 1;
  f.game.hunters.push({ x: 1, y: 1 });
  return f;
}

test('S6-FL1, SIM-11: createFlow makes plain data in the title mode and rejects a bad seed', () => {
  needFlow();
  const f = api.createFlow(5);
  assert.deepEqual(Object.keys(f).sort(), ['autoZoom', 'back', 'cursor', 'entry', 'events', 'game', 'mode', 'rank', 'rng', 'scores', 'settings']);
  assert.equal(f.mode, 'title');
  assert.equal(f.game, null);
  assert.deepEqual(f.rng, { s: 5 });
  assert.equal(f.cursor, 0, 'the first title row, START GAME');
  assert.deepEqual(f.settings, api.defaultSettings());
  assert.deepEqual(f.scores, []);
  assert.deepEqual(f.events, []);
  assert.equal(f.entry, '');
  assert.equal(f.rank, -1);
  assert.deepEqual(copy(f), f);
  assert.equal(api.createFlow(-1).rng.s, 4294967295);
  for (const bad of [NaN, 1.5, '3', null, undefined]) assert.throws(() => api.createFlow(bad), RangeError, String(bad));
  assert.notEqual(api.createFlow(5), api.createFlow(5));
});

test('S6-FL2, CTL-6: on the title the game keys (direction and fire) change nothing', () => {
  needFlow();
  const f = api.createFlow(9);
  const before = json(f);
  for (const input of [undefined, {}, { enter: false }, { dx: 1, dy: -1, fire: true }, { dx: 1, fire: true, enter: false }]) {
    api.flowStep(f, input);
    assert.equal(json(f), before, json(input));
  }
});

test('S6-FL2, SIM-11: enter on the title starts a fresh game from the flow RNG and runs no tick', () => {
  needFlow();
  const f = api.createFlow(9);
  const ref = api.createRng(9);
  const seed = api.rngNext(ref);
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'playing');
  const want = api.newGame(seed);
  api.beginLevel(want);
  assert.deepEqual(f.game, want);
  assert.equal(f.game.tick, 0);
  assert.equal(f.game.score, 0);
  assert.equal(f.game.lives, R.startLives);
  assert.equal(f.game.level.number, 1);
  assert.equal(f.game.hives.length, api.difficulty(1).hiveCount);
  assert.deepEqual(f.rng, ref, 'the flow RNG advanced by exactly one draw');
});

test('S6-FL2: enter together with fire or a direction on the title starts the game and does nothing more', () => {
  needFlow();
  const f = api.createFlow(9);
  api.flowStep(f, { enter: true, fire: true, dx: 1 });
  assert.equal(f.mode, 'playing');
  assert.equal(f.game.tick, 0);
  assert.deepEqual(f.game.shots, []);
});

test('S6-FL3, ASM-1, CTL-7: while playing one flow step is one tick, and enter does nothing', () => {
  needFlow();
  const a = started(3);
  const b = copy(a);
  const c = copy(a);
  const input = { dx: 1, dy: 0, fire: true };
  for (let t = 0; t < 40; t++) {
    api.flowStep(a, input);
    api.step(b.game, input);
    api.flowStep(c, Object.assign({ enter: true }, input));
    assert.equal(a.game.tick, t + 1);
  }
  assert.equal(a.mode, 'playing');
  assert.equal(json(a.game), json(b.game), 'the same as step on its own');
  assert.equal(json(a), json(c), 'enter is ignored while playing');
  assert.equal(c.mode, 'playing');
});

test('S6-FL4, SIM-11, LIV-4: the step that ends the game also moves the flow to gameover', () => {
  needFlow();
  const f = doomed(4);
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'gameover');
  assert.equal(f.game.status, 'over');
  assert.equal(f.game.lives, 0);
  assert.equal(f.game.contacts, 1);
  assert.equal(f.game.tick, 1);
});

test('S6-FL4, LVL-1: the step that clears the last hive also starts the next level, still playing', () => {
  needFlow();
  const f = arena(4);
  f.game.hives.push({ x: 4, y: 1, hp: 1, wait: 50 });
  f.game.shots.push({ x: 3, y: 1, facing: 2 });
  f.game.lives = 3;
  f.game.contacts = 2;
  const rngBefore = copy(f.game.rng);
  api.flowStep(f, {});
  assert.equal(f.mode, 'playing');
  assert.equal(f.game.status, 'play');
  assert.equal(f.game.level.number, 2);
  assert.equal(f.game.score, R.scoreHive + R.scoreLevel, 'the hive and the level 1 bonus');
  assert.deepEqual(f.events, ['hiveDown', 'levelClear']);
  assert.equal(f.game.since, 1, 'the new level began on this tick');
  assert.equal(f.game.lives, 3);
  assert.equal(f.game.contacts, 2);
  assert.equal(f.game.tick, 1);
  assert.equal(f.game.hives.length, api.difficulty(2).hiveCount);
  assert.deepEqual(f.game.shots, []);
  assert.notDeepEqual(f.game.rng, rngBefore, 'the level drew from the running RNG');
});

test('S6-FL4: the last hive and the last life in one step is game over, not a next level', () => {
  needFlow();
  const f = arena(4);
  f.game.lives = 1;
  f.game.hives.push({ x: 6, y: 1, hp: 1, wait: 50 });
  f.game.hunters.push({ x: 2, y: 1 });
  f.game.shots.push({ x: 5, y: 1, facing: 2 });
  api.flowStep(f, { dx: 1, enter: true });
  assert.equal(f.mode, 'entry', 'the game is over, and its score enters the empty table');
  assert.equal(f.game.status, 'over');
  assert.equal(f.game.level.number, 1);
  assert.equal(f.game.score, R.scoreHive, 'the points of the tick are kept; no level bonus for a level not survived');
  api.flowStep(f, { escape: true });
  assert.equal(f.mode, 'gameover');
});

test('S6-FL5, CTL-6: on game over only enter acts; it returns to the title and drops the game', () => {
  needFlow();
  const f = doomed(6);
  api.flowStep(f, {});
  assert.equal(f.mode, 'gameover', 'a score of 0 never asks for initials');
  assert.deepEqual(f.events, ['lifeLost', 'gameOver']);
  api.flowStep(f, {});
  const before = json(f);
  for (const input of [undefined, {}, { enter: false }, { dx: 1, dy: 1, fire: true }, { dx: -1, fire: true, enter: false },
    { pause: true }, { escape: true }, { menuX: 1, menuY: -1 }, { zoom: 1 }, { typed: ['A', 'Backspace'] }]) {
    api.flowStep(f, input);
    assert.equal(json(f), before, json(input));
  }
  const rng = copy(f.rng);
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'title');
  assert.equal(f.game, null);
  assert.deepEqual(f.rng, rng, 'returning to the title draws nothing');
});

test('S6-FL5: enter on the title then starts a new game, which is not the finished one', () => {
  needFlow();
  const f = doomed(6);
  api.flowStep(f, {});
  const first = copy(f.game);
  api.flowStep(f, { enter: true });
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'playing');
  assert.equal(f.game.score, 0);
  assert.equal(f.game.lives, R.startLives);
  assert.equal(f.game.status, 'play');
  assert.notEqual(f.game.seed, first.seed, 'a later game has another seed');
});

test('S6-FL6, ASM-2: the same flow seed gives the same games; another flow seed gives other games', () => {
  needFlow();
  const run = (seed) => {
    const f = api.createFlow(seed);
    const seen = [];
    for (let game = 0; game < 3; game++) {
      api.flowStep(f, { enter: true });
      seen.push(f.game.seed, json(f.game.level.rows));
      f.game.lives = 1;
      f.game.hunters.push({ x: f.game.player.x, y: f.game.player.y });
      api.flowStep(f, {});
      api.flowStep(f, { enter: true });
    }
    return json(seen) + json(f);
  };
  assert.equal(run(21), run(21));
  assert.notEqual(run(21), run(22));
});

test('S6-FL7, ARC-4: a scripted run of every mode survives a JSON round trip, and a mid-run clone ends identical', () => {
  needFlow();
  const f = api.createFlow(33);
  let clone = null;
  const modes = new Set();
  const inputs = [];
  for (let i = 0; i < 260; i++) inputs.push({ dx: (i % 3) - 1, dy: (i % 4 === 0) ? 1 : 0, fire: i % 5 === 0 });
  const play = (flow, from, to) => {
    for (let i = from; i < to; i++) {
      api.flowStep(flow, inputs[i]);
      modes.add(flow.mode);
      assert.deepEqual(copy(flow), flow, 'step ' + i);
    }
  };
  assert.deepEqual(copy(f), f);
  api.flowStep(f, { enter: true });
  play(f, 0, 100);
  clone = copy(f);
  f.game.lives = 1;
  f.game.hunters.push({ x: f.game.player.x, y: f.game.player.y });
  clone.game.lives = 1;
  clone.game.hunters.push({ x: clone.game.player.x, y: clone.game.player.y });
  play(f, 100, 140);
  play(clone, 100, 140);
  assert.ok(modes.has('gameover'));
  assert.equal(f.mode, 'gameover');
  for (const flow of [f, clone]) {
    api.flowStep(flow, { enter: true });
    assert.equal(flow.mode, 'title');
    api.flowStep(flow, { enter: true });
  }
  play(f, 140, 260);
  play(clone, 140, 260);
  assert.equal(json(f), json(clone));
  assert.equal(f.mode, 'playing');
});

test('S6-FL8, ASM-1: a bad input or a corrupt mode throws a RangeError and changes nothing', () => {
  needFlow();
  const flows = [api.createFlow(2), started(2), doomed(2)];
  api.flowStep(flows[2], {});
  assert.deepEqual(flows.map((f) => f.mode), ['title', 'playing', 'gameover']);
  for (const f of flows) {
    const before = json(f);
    for (const bad of [{ dx: 2 }, { dy: -2 }, { fire: 'yes' }, { enter: 1 }, { enter: 'true' }, null, 5, 'enter',
      { pause: 1 }, { escape: 'x' }, { mute: 0 }, { menuX: 2 }, { menuY: 0.5 }, { zoom: 'in' }, { typed: 'A' }, { typed: [1] }]) {
      assert.throws(() => api.flowStep(f, bad), RangeError, f.mode + ' ' + json(bad));
      assert.equal(json(f), before, f.mode + ' ' + json(bad));
    }
  }
  const odd = copy(flows[0]);
  odd.mode = 'attract';
  const before = json(odd);
  assert.throws(() => api.flowStep(odd, {}), RangeError);
  assert.equal(json(odd), before);
});

test('S6-FL9 (D-9): Enter, the directions and fire never leave a running game; only its end or the pause menu does', () => {
  needFlow();
  const f = started(8);
  for (let i = 0; i < 200; i++) {
    api.flowStep(f, { enter: i % 2 === 0, dx: 1, fire: true, menuX: 1, menuY: 1, typed: ['A'] });
    assert.equal(f.mode, 'playing', 'step ' + i);
  }
  assert.equal(f.game.tick, 200);
});

// ---- the game-over screen and the digit glyphs ----

test('S6-GO1, SIM-11: gameOverScreen is an 80x25 pure screen with the title, score, level, prompt and a frame', () => {
  needScreen();
  const a = api.gameOverScreen({ score: 1234, level: 9 });
  const b = api.gameOverScreen({ score: 1234, level: 9 });
  assert.notEqual(a, b);
  assert.equal(a.cols, 80);
  assert.equal(a.rows, 25);
  assert.equal(snap(a), snap(b));
  api.put(a, 0, 0, 0xdb, 0xff);
  assert.notEqual(snap(a), snap(api.gameOverScreen({ score: 1234, level: 9 })), 'no aliasing between calls');
  const rows = rowsOf(b);
  for (const line of ['GAME OVER', 'SCORE 1234', 'LEVEL 9', 'PRESS ENTER TO CONTINUE']) {
    const y = rows.findIndex((r) => r.includes(line));
    assert.ok(y >= 0, line);
    const left = rows[y].indexOf(line);
    const right = 80 - (left + line.length);
    assert.ok(Math.abs(left - right) <= 1, line + ' is centred (' + left + ', ' + right + ')');
  }
  assert.equal(api.get(b, 1, 1).code, 0xda, 'frame top-left corner');
  assert.equal(api.get(b, 78, 23).code, 0xd9, 'frame bottom-right corner');
  const order = ['GAME OVER', 'SCORE 1234', 'LEVEL 9', 'PRESS ENTER TO CONTINUE'].map((l) => rows.findIndex((r) => r.includes(l)));
  assert.deepEqual(order, order.slice().sort((x, y) => x - y), 'lines top to bottom in that order');
  for (const c of new Set(Array.from(b.codes))) assert.equal(api.hasGlyph(c), true, 'code 0x' + c.toString(16));
  assert.ok(b.attrs.every((at) => at >= 0 && at <= 255));
});

test('S6-GO2: the score and level are written in decimal for small, large and boundary values', () => {
  needScreen();
  const seen = new Set();
  for (const score of [0, 7, 10, 1234567, 4294967296, Number.MAX_SAFE_INTEGER]) {
    for (const level of [1, 9, 10, 12, 1000]) {
      const b = api.gameOverScreen({ score: score, level: level });
      const rows = rowsOf(b);
      assert.ok(rows.some((r) => r.includes('SCORE ' + score)), 'score ' + score);
      assert.ok(rows.some((r) => r.includes('LEVEL ' + level)), 'level ' + level);
      assert.equal(rows.filter((r) => /SCORE \d/.test(r)).length, 1);
      seen.add(snap(b));
    }
  }
  assert.equal(seen.size, 30, 'every combination looks different');
  const a = api.gameOverScreen({ score: 12, level: 3 });
  const b = api.gameOverScreen({ score: 21, level: 3 });
  assert.notEqual(snap(a), snap(b), 'digits are not interchangeable');
  assert.ok(rowsOf(api.gameOverScreen({ score: 12, level: 3 })).some((r) => r.includes('LEVEL 3')));
});

test('S6-GO3: a bad argument throws a RangeError before anything is drawn', () => {
  needScreen();
  const want = snap(api.gameOverScreen({ score: 5, level: 2 }));
  for (const bad of [undefined, null, {}, 5, { score: 5 }, { level: 2 }, { score: -1, level: 1 }, { score: 1.5, level: 1 }, { score: '3', level: 1 },
    { score: NaN, level: 1 }, { score: Infinity, level: 1 }, { score: Math.pow(2, 53), level: 1 }, { score: 0, level: 0 }, { score: 0, level: -2 }, { score: 0, level: 1.5 }, { score: 0, level: '1' }, { score: 0, level: NaN }]) {
    assert.throws(() => api.gameOverScreen(bad), RangeError, json(bad));
  }
  assert.equal(snap(api.gameOverScreen({ score: 5, level: 2 })), want);
});

test('S6-GO4, SIM-11: the ten digit glyphs exist, are drawn like the capitals and are all different', () => {
  const seen = new Map();
  for (let c = 0x30; c <= 0x39; c++) {
    const label = String.fromCharCode(c);
    assert.equal(api.hasGlyph(c), true, label);
    const g = Array.from(api.GLYPHS[c]);
    assert.equal(g.length, 16, label);
    assert.ok(g.some((b) => b !== 0), label + ' non-blank');
    for (const r of [0, 1, 2, 13, 14, 15]) assert.equal(g[r], 0, label + ' row ' + r + ' blank');
    for (const b of g) assert.equal(b & 0x01, 0, label + ' column 7 is the gap');
    assert.ok(g.slice(3, 13).every((b) => b !== 0), label + ' draws on every row 3-12');
    seen.set(g.join(','), label);
  }
  assert.equal(seen.size, 10, 'pairwise distinct');
  for (const code of Object.keys(api.GLYPHS).map(Number)) {
    if (code >= 0x30 && code <= 0x39) continue;
    assert.equal(seen.has(Array.from(api.GLYPHS[code]).join(',')), false, 'code ' + code + ' is not a digit shape');
  }
});

test('S6-GO5 (D-9): the title screen is the same for the same view, and a plain call is the default view', () => {
  assert.equal(snap(api.titleScreen()), snap(api.titleScreen()));
  assert.equal(snap(api.titleScreen()), snap(api.titleScreen({ cursor: 0, skill: 1, top: null })));
  assert.notEqual(snap(api.titleScreen()), snap(api.titleScreen({ cursor: 1, skill: 1, top: null })), 'the cursor shows');
  assert.notEqual(snap(api.titleScreen()), snap(api.titleScreen({ cursor: 0, skill: 2, top: null })), 'the skill shows');
  assert.notEqual(snap(api.titleScreen()), snap(api.titleScreen({ cursor: 0, skill: 1, top: { name: 'ABC', score: 500, level: 1, skill: 1 } })), 'the top score shows');
});
