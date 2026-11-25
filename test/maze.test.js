'use strict';

// LVL-1, LVL-5, ASM-4: seeded, bordered, connected maze generation.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

function need() {
  for (const name of ['createRng', 'generateLevel']) {
    assert.equal(typeof api[name], 'function', name + ' must be exported by src/game.js');
  }
  assert.equal(typeof api.RULES, 'object', 'RULES must be exported by src/game.js');
}

function make(seed) {
  const rng = api.createRng(seed);
  return { rng, level: api.generateLevel(rng, 1) };
}

function freeCount(level) {
  let n = 0;
  for (const row of level.rows) for (const ch of row) if (ch === '.') n++;
  return n;
}

function reachable(level, sx, sy) {
  const seen = new Set();
  const stack = [[sx, sy]];
  seen.add(sy * level.w + sx);
  let count = 0;
  while (stack.length > 0) {
    const [x, y] = stack.pop();
    count++;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= level.w || ny >= level.h) continue;
      if (level.rows[ny][nx] !== '.') continue;
      const key = ny * level.w + nx;
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push([nx, ny]);
    }
  }
  return count;
}

function deadEnds(level) {
  let n = 0;
  for (let y = 1; y < level.h - 1; y++) {
    for (let x = 1; x < level.w - 1; x++) {
      if (level.rows[y][x] !== '.') continue;
      let open = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (level.rows[y + dy][x + dx] === '.') open++;
      }
      if (open === 1) n++;
    }
  }
  return n;
}

function hasFreeSquare(level, size) {
  for (let y = 0; y + size <= level.h; y++) {
    for (let x = 0; x + size <= level.w; x++) {
      let all = true;
      for (let j = 0; j < size && all; j++) {
        for (let i = 0; i < size; i++) {
          if (level.rows[y + j][x + i] !== '.') { all = false; break; }
        }
      }
      if (all) return true;
    }
  }
  return false;
}

test('ASM-4: the playfield sits inside the 80x25 grid below the HUD row', () => {
  need();
  const R = api.RULES;
  assert.ok(R.playfieldX >= 0 && R.playfieldX + R.playfieldW <= 80, 'columns fit');
  assert.ok(R.playfieldY >= 1, 'row 0 is not inside the playfield');
  assert.ok(R.playfieldY + R.playfieldH <= 25, 'rows fit');
  assert.ok(R.playfieldW % 2 === 1 && R.playfieldH % 2 === 1, 'odd size for the cell lattice');
});

test('LVL-5: the level has the playfield size and plain-string rows', () => {
  need();
  const { level } = make(1);
  assert.equal(level.w, api.RULES.playfieldW);
  assert.equal(level.h, api.RULES.playfieldH);
  assert.equal(level.number, 1);
  assert.equal(level.rows.length, level.h);
  for (const row of level.rows) {
    assert.equal(typeof row, 'string');
    assert.equal(row.length, level.w);
    assert.match(row, /^[#.]+$/);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(level)), level, 'level survives a JSON round trip');
});

test('LVL-1: over 200 seeds the border is solid and the start cell is free', () => {
  need();
  for (let seed = 0; seed < 200; seed++) {
    const { level } = make(seed);
    const last = level.w - 1;
    assert.equal(level.rows[0], '#'.repeat(level.w), 'top border, seed ' + seed);
    assert.equal(level.rows[level.h - 1], '#'.repeat(level.w), 'bottom border, seed ' + seed);
    for (let y = 0; y < level.h; y++) {
      assert.equal(level.rows[y][0], '#', 'left border, seed ' + seed);
      assert.equal(level.rows[y][last], '#', 'right border, seed ' + seed);
    }
    assert.deepEqual(level.start, { x: api.RULES.playerStartX, y: api.RULES.playerStartY });
    assert.equal(level.rows[level.start.y][level.start.x], '.', 'start free, seed ' + seed);
  }
});

test('LVL-1: over 200 seeds every free cell is connected to the start', () => {
  need();
  for (let seed = 0; seed < 200; seed++) {
    const { level } = make(seed);
    assert.equal(reachable(level, level.start.x, level.start.y), freeCount(level), 'seed ' + seed);
  }
});

test('LVL-1: over 200 seeds the free area is a sane share of the playfield', () => {
  need();
  for (let seed = 0; seed < 200; seed++) {
    const { level } = make(seed);
    const share = freeCount(level) / (level.w * level.h);
    assert.ok(share > 0.4 && share < 0.65, 'seed ' + seed + ' share ' + share);
  }
});

test('LVL-5: rooms exist, so every level holds a free 3x3 block', () => {
  need();
  for (let seed = 0; seed < 50; seed++) {
    assert.ok(hasFreeSquare(make(seed).level, 3), 'seed ' + seed);
  }
});

test('LVL-5: the largest room size is generated too (a free 5x5 block appears in the 200-seed corpus)', () => {
  need();
  // Oracle: scan the returned rows for a free square of the largest odd room
  // size the rules allow. It does not call or copy any generator code. A
  // 3x3-only generator cannot form a 5x5 block in this corpus.
  const max = api.RULES.mazeRoomMaxSize % 2 === 1 ? api.RULES.mazeRoomMaxSize : api.RULES.mazeRoomMaxSize - 1;
  assert.ok(max > 3, 'the rules allow rooms larger than the smallest (max size ' + max + ')');
  const withLargest = [];
  for (let seed = 0; seed < 200; seed++) {
    if (hasFreeSquare(make(seed).level, max)) withLargest.push(seed);
  }
  assert.ok(withLargest.length >= 1, 'no level in seeds 0 to 199 has a free ' + max + 'x' + max + ' block: the largest room size is never generated');
});

test('LVL-5: braiding removes dead ends (fewer than a plain maze has)', () => {
  need();
  let total = 0;
  for (let seed = 0; seed < 50; seed++) total += deadEnds(make(seed).level);
  const average = total / 50;
  // A plain 39x11 depth-first maze has about 45 dead ends; with half braided
  // and some rooms the count is well below that.
  assert.ok(average < 30, 'average dead ends ' + average);
  assert.ok(average > 5, 'a maze, not an open field: ' + average);
});

test('ASM-2: the same seed gives a byte-identical level and RNG state', () => {
  need();
  for (const seed of [0, 1, 77, 12345]) {
    const a = make(seed);
    const b = make(seed);
    assert.equal(JSON.stringify(a.level), JSON.stringify(b.level), 'level, seed ' + seed);
    assert.equal(a.rng.s, b.rng.s, 'rng state, seed ' + seed);
  }
});

test('ASM-2: 50 different seeds give 50 different levels', () => {
  need();
  const seen = new Set();
  for (let seed = 0; seed < 50; seed++) seen.add(make(seed).level.rows.join('\n'));
  assert.equal(seen.size, 50);
});

test('ASM-2: generation draws only from the rng it is given', () => {
  need();
  const rng = api.createRng(5);
  const before = rng.s;
  api.generateLevel(rng, 1);
  assert.notEqual(rng.s, before, 'the passed rng is used');
  // Continuing the same rng gives a different level than a fresh one: the
  // level depends on the rng state, not on a hidden seed.
  const second = api.generateLevel(rng, 1);
  const fresh = api.generateLevel(api.createRng(5), 1);
  assert.notEqual(second.rows.join('\n'), fresh.rows.join('\n'));
});

test('LVL-1: a bad level number throws RangeError before the rng is used', () => {
  need();
  const rng = api.createRng(9);
  const before = JSON.stringify(rng);
  for (const bad of [0, -1, 1.5, NaN, '1', undefined]) {
    assert.throws(() => api.generateLevel(rng, bad), RangeError, String(bad));
    assert.equal(JSON.stringify(rng), before);
  }
  assert.equal(api.generateLevel(api.createRng(9), 3).number, 3, 'the number is stored');
});
