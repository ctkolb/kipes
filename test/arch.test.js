'use strict';

// ASM-1, ASM-3, ARC-1..4, TIM-1 (state keys grew for S4: shots, hunters, hives; for S6: lives, score, status; for v0.2.0: skill, events, gloat, since): plain-data state, fixed tick, headless and clock-free simulation.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const api = require('../src/game.js');

const SOURCE = fs.readFileSync(path.join(__dirname, '..', 'src', 'game.js'), 'utf8');
const stripJsComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');

function need() {
  for (const name of ['newGame', 'step', 'createRng', 'rngInt', 'generateLevel']) {
    assert.equal(typeof api[name], 'function', name + ' must be exported by src/game.js');
  }
  assert.equal(typeof api.RULES, 'object', 'RULES must be exported by src/game.js');
}

function inputs(seed, n) {
  const pick = api.createRng(seed);
  const out = [];
  for (let i = 0; i < n; i++) out.push({ dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: api.rngInt(pick, 3) === 0 });
  return out;
}

function assertPlainData(value, where) {
  if (value === null) return;
  const t = typeof value;
  if (t === 'string' || t === 'boolean') return;
  if (t === 'number') {
    assert.ok(Number.isFinite(value), where + ' is a finite number');
    return;
  }
  assert.notEqual(t, 'undefined', where + ' is not undefined');
  assert.notEqual(t, 'function', where + ' is not a function');
  assert.equal(t, 'object', where + ' is a plain object or array');
  if (Array.isArray(value)) {
    value.forEach((v, i) => assertPlainData(v, where + '[' + i + ']'));
    return;
  }
  assert.equal(Object.getPrototypeOf(value), Object.prototype, where + ' is a plain object, not a class instance');
  for (const key of Object.keys(value)) assertPlainData(value[key], where + '.' + key);
}

test('TIM-1: RULES is frozen and the tick rate is one positive integer constant', () => {
  need();
  assert.ok(Object.isFrozen(api.RULES));
  assert.ok(Number.isInteger(api.RULES.tickHz) && api.RULES.tickHz > 0);
});

test('ASM-1: the state has exactly the documented plain-data shape', () => {
  need();
  const s = api.newGame(11);
  assert.deepEqual(Object.keys(s).sort(), ['bolts', 'contacts', 'events', 'gloat', 'gun', 'hives', 'hunters', 'level', 'lives', 'player', 'powerUps', 'rng', 'score', 'seed', 'shots', 'since', 'skill', 'status', 'tick']);
  assert.equal(s.contacts, 0);
  assert.equal(s.score, 0);
  assert.equal(s.lives, api.RULES.startLives);
  assert.equal(s.status, 'play');
  assert.equal(s.skill, 1, 'NORMAL unless a skill is given');
  assert.equal(s.gloat, 0);
  assert.equal(s.since, 0);
  assert.deepEqual(s.events, []);
  assert.deepEqual(s.shots, []);
  assert.deepEqual(s.bolts, []);
  assert.deepEqual(s.hunters, []);
  assert.deepEqual(s.hives, []);
  assert.deepEqual(Object.keys(s.player).sort(), ['facing', 'moveWait', 'x', 'y']);
  assert.deepEqual(Object.keys(s.rng), ['s']);
  assert.deepEqual(Object.keys(s.level).sort(), ['h', 'number', 'rows', 'start', 'w']);
  assert.equal(s.seed, 11);
  assertPlainData(s, 'state');
});

test('ASM-1: newGame normalises its seed and rejects a bad one without effect', () => {
  need();
  assert.equal(api.newGame(-1).seed, 4294967295);
  for (const bad of [NaN, 1.5, '3', null, undefined]) assert.throws(() => api.newGame(bad), RangeError, String(bad));
});

test('ASM-2, ARC-4: the RNG lives inside the state at the point the level generation left it', () => {
  need();
  for (const seed of [0, 1, 42, 99999]) {
    const rng = api.createRng(seed);
    api.generateLevel(rng, 1);
    const s = api.newGame(seed);
    assert.equal(s.rng.s, rng.s, 'seed ' + seed);
  }
  assert.notEqual(api.newGame(1).rng.s, api.newGame(2).rng.s);
});

test('ARC-4: state survives a JSON round trip at tick 0 and after 500 mixed ticks', () => {
  need();
  const s = api.newGame(21);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, 'tick 0');
  for (const input of inputs(5, 500)) api.step(s, input);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, 'tick 500');
  assertPlainData(s, 'state');
});

test('ARC-4: a JSON clone made mid-game ends identical to the original', () => {
  need();
  const all = inputs(8, 600);
  const a = api.newGame(77);
  for (let i = 0; i < 300; i++) api.step(a, all[i]);
  const b = JSON.parse(JSON.stringify(a));
  for (let i = 300; i < 600; i++) {
    api.step(a, all[i]);
    api.step(b, all[i]);
  }
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(a.tick, 600);
});

test('ASM-1, ARC-2: one step is exactly one tick, and a step takes (state, input)', () => {
  need();
  assert.ok(api.step.length <= 2);
  const s = api.newGame(6);
  for (let i = 1; i <= 50; i++) {
    api.step(s, i % 3 === 0 ? { dx: 1, dy: 0 } : undefined);
    assert.equal(s.tick, i);
  }
});

test('ARC-2, TIM-1: the same seed and inputs give the same result however much real time passes', () => {
  need();
  const all = inputs(13, 400);
  const a = api.newGame(5);
  for (const input of all) api.step(a, input);
  const until = process.hrtime.bigint() + 20000000n;
  while (process.hrtime.bigint() < until) { /* real time passes between the two runs */ }
  const b = api.newGame(5);
  for (const input of all) api.step(b, input);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('ARC-1, ASM-3: the SIMULATION section is delimited and uses no browser, clock or random API', () => {
  const begin = SOURCE.indexOf('BEGIN SIMULATION');
  const end = SOURCE.indexOf('END SIMULATION');
  assert.ok(begin >= 0, 'BEGIN SIMULATION marker');
  assert.ok(end > begin, 'END SIMULATION marker after the begin marker');
  assert.equal(SOURCE.indexOf('BEGIN SIMULATION', begin + 1), -1, 'one begin marker');
  assert.equal(SOURCE.indexOf('END SIMULATION', end + 1), -1, 'one end marker');
  const slice = stripJsComments(SOURCE.slice(begin, end));
  assert.ok(slice.length > 500, 'the section holds the simulation');
  const banned = ['document', 'window', 'navigator', 'Math.random', 'Date', 'performance', 'requestAnimationFrame',
    'setTimeout', 'setInterval', 'globalThis', 'console', 'localStorage', 'process', 'require'];
  for (const word of banned) {
    const escaped = word.replace('.', '\\.');
    assert.doesNotMatch(slice, new RegExp('\\b' + escaped + '\\b'), word);
  }
});

test('ARC-1, ASM-3: the game runs headless with Math.random, Date and performance poisoned', () => {
  need();
  const context = vm.createContext({});
  vm.runInContext([
    'Math.random = function () { throw new Error("Math.random used"); };',
    'globalThis.Date = function () { throw new Error("Date used"); };',
    'Object.defineProperty(globalThis, "performance", { get: function () { throw new Error("performance used"); } });',
    'Object.defineProperty(globalThis, "setTimeout", { get: function () { throw new Error("timer used"); } });',
  ].join('\n'), context);
  vm.runInContext(SOURCE, context, { filename: 'src/game.js' });
  const game = context.MazeArcade;
  assert.equal(typeof game.newGame, 'function', 'newGame is exposed as a global in a bare context');
  const all = inputs(3, 200);
  const poisoned = game.newGame(9);
  const outside = api.newGame(9);
  for (const input of all) {
    game.step(poisoned, input);
    api.step(outside, input);
  }
  assert.equal(poisoned.tick, 200);
  assert.equal(JSON.stringify(poisoned), JSON.stringify(outside), 'same result in a different realm');
});

function placed(game, seed) {
  const s = game.newGame(seed);
  assert.equal(typeof game.placeHives, 'function', 'placeHives must be exported by src/game.js');
  assert.equal(game.placeHives(s, 3), 3);
  return s;
}

test('ASM-1, ARC-4, S5-A2: a state with placed hives survives a JSON round trip over 1000 mixed ticks', () => {
  need();
  const s = placed(api, 31);
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s, 'tick 0');
  const all = inputs(15, 1000);
  for (let i = 0; i < 1000; i++) {
    api.step(s, all[i]);
    if (i % 250 === 249) {
      assert.deepEqual(JSON.parse(JSON.stringify(s)), s, 'tick ' + (i + 1));
      assertPlainData(s, 'state');
    }
  }
  assert.ok(Number.isInteger(s.contacts) && s.contacts >= 0);
});

test('ARC-4, S5-A2: a JSON clone of a game with hives made mid-game ends identical to the original', () => {
  need();
  const all = inputs(17, 900);
  const a = placed(api, 61);
  for (let i = 0; i < 450; i++) api.step(a, all[i]);
  const b = JSON.parse(JSON.stringify(a));
  for (let i = 450; i < 900; i++) {
    api.step(a, all[i]);
    api.step(b, all[i]);
  }
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  assert.equal(a.tick, 900);
});

test('ARC-1, ASM-3, S5-A3: placed hives run headless with Math.random, Date and performance poisoned', () => {
  need();
  const context = vm.createContext({});
  vm.runInContext([
    'Math.random = function () { throw new Error("Math.random used"); };',
    'globalThis.Date = function () { throw new Error("Date used"); };',
    'Object.defineProperty(globalThis, "performance", { get: function () { throw new Error("performance used"); } });',
    'Object.defineProperty(globalThis, "setTimeout", { get: function () { throw new Error("timer used"); } });',
  ].join('\n'), context);
  vm.runInContext(SOURCE, context, { filename: 'src/game.js' });
  const game = context.MazeArcade;
  const all = inputs(19, 600);
  const poisoned = placed(game, 23);
  const outside = placed(api, 23);
  for (const input of all) {
    game.step(poisoned, input);
    api.step(outside, input);
  }
  assert.equal(poisoned.tick, 600);
  assert.equal(JSON.stringify(poisoned), JSON.stringify(outside), 'same result in a different realm');
});

test('ARC-1, ASM-3, S6-AR1: levels, game over and the whole flow run headless with Math.random, Date and performance poisoned', () => {
  need();
  const context = vm.createContext({});
  vm.runInContext([
    'Math.random = function () { throw new Error("Math.random used"); };',
    'globalThis.Date = function () { throw new Error("Date used"); };',
    'Object.defineProperty(globalThis, "performance", { get: function () { throw new Error("performance used"); } });',
    'Object.defineProperty(globalThis, "setTimeout", { get: function () { throw new Error("timer used"); } });',
  ].join('\n'), context);
  vm.runInContext(SOURCE, context, { filename: 'src/game.js' });
  const poisoned = context.MazeArcade;
  for (const name of ['createFlow', 'flowStep', 'nextLevel', 'beginLevel', 'gameOverScreen']) {
    assert.equal(typeof poisoned[name], 'function', name + ' is exposed as a global in a bare context');
  }
  const all = inputs(29, 500);
  function run(game) {
    const f = game.createFlow(14);
    const trail = [];
    game.flowStep(f, { enter: true });
    for (let i = 0; i < 500; i++) {
      if (i === 120 || i === 240) f.game.status = 'clear';
      if (i === 400) {
        f.game.lives = 1;
        f.game.hunters.push({ x: f.game.player.x, y: f.game.player.y });
      }
      game.flowStep(f, all[i]);
      trail.push(f.mode + ':' + f.game.level.number);
      if (f.mode === 'gameover') break;
    }
    const screen = game.gameOverScreen({ score: f.game.score, level: f.game.level.number });
    game.flowStep(f, { enter: true });
    game.flowStep(f, { enter: true });
    return JSON.stringify([trail, f, Array.from(screen.codes), Array.from(screen.attrs)]);
  }
  const a = run(poisoned);
  const b = run(api);
  assert.equal(a, b, 'same result in a different realm');
  assert.ok(a.includes('gameover:3'), 'two level changes and a game over happened');
});

// ---- S7: input, loop and screens stay outside the simulation and need no page, clock or randomness ----

test('S7-AR1: the INPUT and LOOP sections use no browser, clock or random API, and sit outside the simulation markers', () => {
  const end = SOURCE.indexOf('END SIMULATION');
  const input = SOURCE.indexOf('---- INPUT');
  const loop = SOURCE.indexOf('---- LOOP');
  const browser = SOURCE.indexOf('---- BROWSER');
  assert.ok(end >= 0 && input > end && loop > input && browser > loop, 'INPUT and LOOP follow END SIMULATION, before BROWSER');
  const slice = stripJsComments(SOURCE.slice(input, browser));
  assert.ok(slice.length > 500, 'the sections hold the code');
  const banned = ['document', 'window', 'navigator', 'Math.random', 'Date', 'performance', 'requestAnimationFrame',
    'setTimeout', 'setInterval', 'globalThis', 'console', 'localStorage', 'process', 'require'];
  for (const word of banned) {
    assert.doesNotMatch(slice, new RegExp('\\b' + word.replace('.', '\\.') + '\\b'), word);
  }
});

test('S7-AR1: keys, loop and screens run headless with Math.random, Date and performance poisoned, same result as outside', () => {
  const context = vm.createContext({});
  vm.runInContext([
    'Math.random = function () { throw new Error("Math.random used"); };',
    'globalThis.Date = function () { throw new Error("Date used"); };',
    'Object.defineProperty(globalThis, "performance", { get: function () { throw new Error("performance used"); } });',
    'Object.defineProperty(globalThis, "setTimeout", { get: function () { throw new Error("timer used"); } });',
  ].join('\n'), context);
  vm.runInContext(SOURCE, context, { filename: 'src/game.js' });
  const poisoned = context.MazeArcade;
  for (const name of ['createKeys', 'pressKey', 'releaseKey', 'releaseAll', 'sampleInput', 'createLoop', 'advanceLoop', 'playingScreen', 'screenFor']) {
    assert.equal(typeof poisoned[name], 'function', name + ' is exposed as a global in a bare context');
  }
  function run(game) {
    const flow = game.createFlow(21);
    const keys = game.createKeys();
    const loop = game.createLoop();
    const trail = [];
    game.pressKey(keys, { key: 'Enter' });
    game.advanceLoop(loop, 0, () => {});
    for (let t = 20; t <= 6000; t += 20) {
      if (t === 1000) game.pressKey(keys, { key: 'ArrowRight' });
      if (t === 2000) game.pressKey(keys, { key: ' ' });
      game.advanceLoop(loop, t, () => game.flowStep(flow, game.sampleInput(keys)));
      if (t % 1000 === 0) trail.push(Array.from(game.screenFor(flow).codes).join(','));
    }
    return JSON.stringify([flow, trail]);
  }
  assert.equal(run(poisoned), run(api), 'same result in a different realm');
});
