'use strict';

// LVL-1, LVL-5, ASM-4: seeded, bordered, connected maze generation (v0.2.0: a scrolling world of rooms, D-9).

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

function hasFreeBlock(level, bw, bh) {
  for (let y = 0; y + bh <= level.h; y++) {
    for (let x = 0; x + bw <= level.w; x++) {
      let all = true;
      for (let j = 0; j < bh && all; j++) {
        if (level.rows[y + j].slice(x, x + bw) !== '.'.repeat(bw)) all = false;
      }
      if (all) return true;
    }
  }
  return false;
}

// The wall sides of room (cx, cy), in the order up, right, down, left: each
// is the list of its cells, read from the returned rows only.
function sidesOf(level, cx, cy) {
  const R = api.RULES;
  const pw = R.roomW + 1;
  const ph = R.roomH + 1;
  const runs = [
    [cx * pw + 1, cy * ph, 1, 0, R.roomW],
    [(cx + 1) * pw, cy * ph + 1, 0, 1, R.roomH],
    [cx * pw + 1, (cy + 1) * ph, 1, 0, R.roomW],
    [cx * pw, cy * ph + 1, 0, 1, R.roomH],
  ];
  return runs.map(([x, y, dx, dy, n]) => {
    let cells = '';
    for (let i = 0; i < n; i++) cells += level.rows[y + dy * i][x + dx * i];
    return cells;
  });
}

// Rooms with exactly one open side, and inner wall sides still standing.
function roomStats(level) {
  const R = api.RULES;
  let deadEndRooms = 0;
  let standing = 0;
  for (let cy = 0; cy < R.mazeRows; cy++) {
    for (let cx = 0; cx < R.mazeCols; cx++) {
      const sides = sidesOf(level, cx, cy);
      if (sides.filter((c) => c[0] === '.').length === 1) deadEndRooms++;
      if (cx < R.mazeCols - 1 && sides[1][0] === '#') standing++;
      if (cy < R.mazeRows - 1 && sides[2][0] === '#') standing++;
    }
  }
  return { deadEndRooms, standing };
}

test('ASM-4: the world is a lattice of rooms, larger than one 80x25 screen, below the HUD row', () => {
  need();
  const R = api.RULES;
  assert.equal(R.playfieldW, R.mazeCols * (R.roomW + 1) + 1, 'width is the room lattice');
  assert.equal(R.playfieldH, R.mazeRows * (R.roomH + 1) + 1, 'height is the room lattice');
  assert.ok(R.playfieldX === 0 && R.playfieldY >= 1, 'row 0 is the HUD, not the playfield');
  assert.ok(R.playfieldW > 80 && R.playfieldH > 24, 'the world is larger than the screen, so the view scrolls');
  assert.ok(R.roomW >= 3 && R.roomH >= 3, 'rooms are several cells wide and several rows tall');
  assert.ok(R.playerStartX % (R.roomW + 1) !== 0 && R.playerStartY % (R.roomH + 1) !== 0, 'the start cell is inside a room, not on a wall line');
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
  // Rooms of roomW by roomH free cells behind one-cell walls: with every wall
  // standing the free share is 9*4/(10*5) = 0.72, and it rises as sides open.
  for (let seed = 0; seed < 200; seed++) {
    const { level } = make(seed);
    const share = freeCount(level) / (level.w * level.h);
    assert.ok(share > 0.75 && share < 0.95, 'seed ' + seed + ' share ' + share);
  }
});

test('LVL-5: every room is open floor, roomW cells wide and roomH rows tall', () => {
  need();
  const R = api.RULES;
  for (let seed = 0; seed < 20; seed++) {
    const { level } = make(seed);
    for (let cy = 0; cy < R.mazeRows; cy++) {
      for (let cx = 0; cx < R.mazeCols; cx++) {
        for (let y = 1; y <= R.roomH; y++) {
          const row = level.rows[cy * (R.roomH + 1) + y];
          assert.equal(row.slice(cx * (R.roomW + 1) + 1, (cx + 1) * (R.roomW + 1)), '.'.repeat(R.roomW), 'seed ' + seed + ' room ' + cx + ',' + cy);
        }
      }
    }
  }
});

test('LVL-5: a wall side is whole or gone, so every passage is as wide as the room', () => {
  need();
  const R = api.RULES;
  for (let seed = 0; seed < 50; seed++) {
    const { level } = make(seed);
    for (let cy = 0; cy < R.mazeRows; cy++) {
      for (let cx = 0; cx < R.mazeCols; cx++) {
        for (const cells of sidesOf(level, cx, cy)) {
          assert.match(cells, /^(#+|\.+)$/, 'seed ' + seed + ' room ' + cx + ',' + cy);
        }
      }
    }
  }
});

test('LVL-5: no wall post is left standing alone in open floor', () => {
  need();
  for (let seed = 0; seed < 50; seed++) {
    const { level } = make(seed);
    for (let y = 1; y < level.h - 1; y++) {
      for (let x = 1; x < level.w - 1; x++) {
        if (level.rows[y][x] !== '#') continue;
        const alone = level.rows[y][x - 1] === '.' && level.rows[y][x + 1] === '.' && level.rows[y - 1][x] === '.' && level.rows[y + 1][x] === '.';
        assert.equal(alone, false, 'seed ' + seed + ' post at ' + x + ',' + y);
      }
    }
  }
});

test('LVL-5: halls exist, so every level holds a free block two rooms wide and two rooms tall', () => {
  need();
  const R = api.RULES;
  assert.ok(R.mazeRoomMinSize >= 2 && R.mazeRoomCount >= 1, 'the rules ask for at least one hall of 2 by 2 rooms');
  for (let seed = 0; seed < 50; seed++) {
    assert.ok(hasFreeBlock(make(seed).level, 2 * R.roomW + 1, 2 * R.roomH + 1), 'seed ' + seed);
  }
});

test('LVL-5: the largest hall size is generated too (a free block of that many rooms appears in the corpus)', () => {
  need();
  // Oracle: scan the returned rows for a free block as large as a hall of the
  // largest size the rules allow. It does not call or copy any generator code.
  const R = api.RULES;
  const max = R.mazeRoomMaxSize;
  assert.ok(max > R.mazeRoomMinSize, 'the rules allow halls larger than the smallest (max size ' + max + ')');
  const bw = max * (R.roomW + 1) - 1;
  const bh = max * (R.roomH + 1) - 1;
  const withLargest = [];
  for (let seed = 0; seed < 60; seed++) {
    if (hasFreeBlock(make(seed).level, bw, bh)) withLargest.push(seed);
  }
  assert.ok(withLargest.length >= 1, 'no level in seeds 0 to 59 has a free ' + bw + 'x' + bh + ' block: the largest hall size is never generated');
});

test('LVL-5: braiding removes dead-end rooms (fewer than a plain maze has), and walls remain', () => {
  need();
  const R = api.RULES;
  let deadEnds = 0;
  let standing = 0;
  for (let seed = 0; seed < 50; seed++) {
    const stats = roomStats(make(seed).level);
    deadEnds += stats.deadEndRooms;
    standing += stats.standing;
  }
  // A plain depth-first maze over 24x14 rooms has about a tenth of its rooms
  // as dead ends (about 34); with half braided, some sides loosened and the
  // halls, the count is well below that.
  assert.ok(deadEnds / 50 < 25, 'average dead-end rooms ' + deadEnds / 50);
  assert.ok(deadEnds / 50 > 2, 'some dead ends are left: ' + deadEnds / 50);
  const inner = (R.mazeCols - 1) * R.mazeRows + (R.mazeRows - 1) * R.mazeCols;
  const share = standing / 50 / inner;
  assert.ok(share > 0.2 && share < 0.5, 'a maze, not an open field: share of inner wall sides standing ' + share);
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
