'use strict';

// ASM-2, ARC-3: all randomness comes from one seeded RNG whose state is plain data.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const M = 0xFFFFFFFFn;
const mul = (a, b) => (a * b) & M;

// Independent reference of the published 32-bit generator, using BigInt
// arithmetic instead of Math.imul so it shares no code path with the game.
function reference(seed) {
  let a = BigInt(seed >>> 0);
  return () => {
    a = (a + 0x6D2B79F5n) & M;
    let t = a;
    t = mul(t ^ (t >> 15n), t | 1n);
    t = t ^ ((t + mul(t ^ (t >> 7n), t | 61n)) & M);
    return Number((t ^ (t >> 14n)) & M);
  };
}

function needRng() {
  for (const name of ['createRng', 'rngNext', 'rngInt']) {
    assert.equal(typeof api[name], 'function', name + ' must be exported by src/game.js');
  }
}

const PINNED = {
  0: [1144304738, 1416247, 958946056, 627933444, 2007157716],
  1: [2693262067, 11749833, 2265367787, 4213581821, 4159151403],
  12345: [4207900869, 1317490944, 2079646450, 3513001552, 2187978186],
};

test('ASM-2: pinned output vectors for seeds 0, 1 and 12345', () => {
  needRng();
  for (const seed of Object.keys(PINNED)) {
    const rng = api.createRng(Number(seed));
    const got = PINNED[seed].map(() => api.rngNext(rng));
    assert.deepEqual(got, PINNED[seed], 'seed ' + seed);
  }
});

test('ASM-2: 1000 values per seed match the independent reference', () => {
  needRng();
  for (const seed of [0, 1, 2, 7, 12345, 4294967295]) {
    const rng = api.createRng(seed);
    const ref = reference(seed);
    for (let i = 0; i < 1000; i++) {
      assert.equal(api.rngNext(rng), ref(), 'seed ' + seed + ' draw ' + i);
    }
  }
});

test('ASM-2: rngNext advances the state and returns a uint32', () => {
  needRng();
  const rng = api.createRng(99);
  const before = rng.s;
  const v = api.rngNext(rng);
  assert.notEqual(rng.s, before, 'state must advance');
  assert.ok(Number.isInteger(v) && v >= 0 && v <= 4294967295, 'uint32');
});

test('ASM-2: the same seed gives the same sequence', () => {
  needRng();
  const a = api.createRng(424242);
  const b = api.createRng(424242);
  for (let i = 0; i < 1000; i++) assert.equal(api.rngNext(a), api.rngNext(b));
});

test('ASM-2: seeds 0 to 49 give 50 different sequences', () => {
  needRng();
  const seen = new Set();
  for (let seed = 0; seed < 50; seed++) {
    const rng = api.createRng(seed);
    const key = [];
    for (let i = 0; i < 8; i++) key.push(api.rngNext(rng));
    seen.add(key.join(','));
  }
  assert.equal(seen.size, 50);
});

test('ASM-2: seeds are normalised to an unsigned 32-bit state', () => {
  needRng();
  assert.equal(api.createRng(0).s, 0);
  assert.equal(api.createRng(5).s, 5);
  assert.equal(api.createRng(-1).s, 4294967295);
  assert.equal(api.createRng(4294967296 + 5).s, 5);
  assert.deepEqual(Object.keys(api.createRng(3)), ['s']);
});

test('ASM-2: a bad seed throws RangeError', () => {
  needRng();
  for (const bad of [NaN, 1.5, Infinity, -Infinity, '7', null, undefined, {}, [], true]) {
    assert.throws(() => api.createRng(bad), RangeError, String(bad));
  }
});

test('ARC-4: the RNG state is plain data and a JSON clone continues identically', () => {
  needRng();
  const rng = api.createRng(31337);
  for (let i = 0; i < 100; i++) api.rngNext(rng);
  const clone = JSON.parse(JSON.stringify(rng));
  assert.deepEqual(clone, rng);
  for (let i = 0; i < 100; i++) assert.equal(api.rngNext(clone), api.rngNext(rng));
});

test('ASM-2: rngInt(rng, n) stays in [0, n) and equals the raw draw modulo n', () => {
  needRng();
  for (const n of [1, 2, 3, 6, 10, 100]) {
    const rng = api.createRng(n);
    const ref = reference(n);
    const seen = new Set();
    for (let i = 0; i < 2000; i++) {
      const v = api.rngInt(rng, n);
      assert.ok(Number.isInteger(v) && v >= 0 && v < n, 'range for n=' + n);
      assert.equal(v, ref() % n, 'n=' + n + ' draw ' + i);
      seen.add(v);
    }
    if (n <= 10) assert.equal(seen.size, n, 'every value in [0,' + n + ') appears');
  }
});

test('ASM-2: a bad rngInt bound throws RangeError and leaves the state untouched', () => {
  needRng();
  const rng = api.createRng(8);
  const before = JSON.stringify(rng);
  for (const bad of [0, -1, 1.5, NaN, Infinity, '3', null, undefined]) {
    assert.throws(() => api.rngInt(rng, bad), RangeError, String(bad));
    assert.equal(JSON.stringify(rng), before, 'state after bound ' + String(bad));
  }
});
