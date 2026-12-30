'use strict';

// MOV-1..5, LVL-1: player movement on the grid.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

function need() {
  for (const name of ['newGame', 'step', 'canStep', 'isFree', 'createRng', 'rngInt']) {
    assert.equal(typeof api[name], 'function', name + ' must be exported by src/game.js');
  }
  assert.equal(typeof api.RULES, 'object', 'RULES must be exported by src/game.js');
  assert.ok(Array.isArray(api.DIRS), 'DIRS must be exported by src/game.js');
}

// A hand-built level inside a real game state, player placed at (x, y).
function build(rows, x, y, facing) {
  const state = api.newGame(1);
  state.level = { number: 1, w: rows[0].length, h: rows.length, rows: rows.slice(), start: { x: x, y: y } };
  state.player.x = x;
  state.player.y = y;
  state.player.facing = facing === undefined ? 2 : facing;
  state.player.moveWait = 0;
  return state;
}

const OPEN = ['.....', '.....', '.....', '.....', '.....'];

// Same string with tick removed, to compare "nothing else changed".
function withoutTick(state) {
  const copy = JSON.parse(JSON.stringify(state));
  delete copy.tick;
  return JSON.stringify(copy);
}

const DIR_VECTORS = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

test('MOV-3: DIRS holds 8 frozen directions clockwise from north', () => {
  need();
  assert.equal(api.DIRS.length, 8);
  for (let i = 0; i < 8; i++) {
    assert.deepEqual({ dx: api.DIRS[i].dx, dy: api.DIRS[i].dy }, { dx: DIR_VECTORS[i][0], dy: DIR_VECTORS[i][1] }, 'direction ' + i);
    assert.ok(Object.isFrozen(api.DIRS[i]), 'entry ' + i + ' frozen');
  }
  assert.ok(Object.isFrozen(api.DIRS));
});

test('MOV-1: a new game puts the player on the free start cell facing the initial direction', () => {
  need();
  const s = api.newGame(4);
  assert.equal(s.player.x, api.RULES.playerStartX);
  assert.equal(s.player.y, api.RULES.playerStartY);
  assert.equal(s.player.facing, api.RULES.initialFacing);
  assert.equal(s.player.moveWait, 0);
  assert.equal(s.tick, 0);
  assert.equal(api.isFree(s.level, s.player.x, s.player.y), true);
  assert.deepEqual(api.DIRS[api.RULES.initialFacing], { dx: 1, dy: 0 }, 'initial facing is east');
});

test('MOV-1, MOV-3: each of the 8 directions moves exactly one cell and sets facing', () => {
  need();
  for (let d = 0; d < 8; d++) {
    const s = build(OPEN, 2, 2, 0);
    const r = api.step(s, { dx: DIR_VECTORS[d][0], dy: DIR_VECTORS[d][1] });
    assert.equal(r, s, 'step returns the same state object');
    assert.equal(s.player.x, 2 + DIR_VECTORS[d][0], 'x for direction ' + d);
    assert.equal(s.player.y, 2 + DIR_VECTORS[d][1], 'y for direction ' + d);
    assert.equal(s.player.facing, d, 'facing for direction ' + d);
    assert.equal(s.tick, 1);
  }
});

test('MOV-2: a wall in an orthogonal direction refuses the step and changes only the tick', () => {
  need();
  const rows = ['.....', '..#..', '.#.#.', '..#..', '.....'];
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
    const s = build(rows, 2, 2, 4);
    const before = withoutTick(s);
    api.step(s, { dx, dy });
    assert.equal(withoutTick(s), before, 'direction ' + dx + ',' + dy);
    assert.equal(s.tick, 1);
  }
});

// Changed by v0.5.0 item 19 (D-16): the refused diagonal is still never taken, but the player now slides along a free side.
test('MOV-3: a diagonal step is blocked by the destination, by either orthogonal wall, or by both', () => {
  need();
  // For each diagonal, build the 2x2 neighbourhood around (2,2) and put walls
  // at: destination only, first orthogonal only, second orthogonal only, both
  // orthogonals only (destination free), and destination plus orthogonals.
  for (let d = 1; d < 8; d += 2) {
    const [dx, dy] = DIR_VECTORS[d];
    // Each case: the walls, then the step the player takes (null: stops).
    const walls = {
      destination: [[[2 + dx, 2 + dy]], [dx, 0]],
      'orthogonal x': [[[2 + dx, 2]], [0, dy]],
      'orthogonal y': [[[2, 2 + dy]], [dx, 0]],
      'both orthogonals': [[[2 + dx, 2], [2, 2 + dy]], null],
      all: [[[2 + dx, 2 + dy], [2 + dx, 2], [2, 2 + dy]], null],
    };
    for (const name of Object.keys(walls)) {
      const grid = OPEN.map((r) => r.split(''));
      const [cells, slide] = walls[name];
      for (const [wx, wy] of cells) grid[wy][wx] = '#';
      const rows = grid.map((r) => r.join(''));
      const s = build(rows, 2, 2, 0);
      assert.equal(api.canStep(s.level, 2, 2, dx, dy), false, 'canStep ' + name + ' direction ' + d);
      const before = withoutTick(s);
      api.step(s, { dx, dy });
      if (slide === null) assert.equal(withoutTick(s), before, 'refused: ' + name + ' direction ' + d);
      else assert.deepEqual([s.player.x, s.player.y], [2 + slide[0], 2 + slide[1]], 'slid: ' + name + ' direction ' + d);
    }
    const open = build(OPEN, 2, 2, 0);
    assert.equal(api.canStep(open.level, 2, 2, dx, dy), true, 'open diagonal ' + d);
  }
});

test('MOV-5: the grid edge refuses steps even without a border', () => {
  need();
  const rows = ['...', '...', '...'];
  const corners = [[0, 0, -1, 0], [0, 0, 0, -1], [0, 0, -1, -1], [2, 2, 1, 0], [2, 2, 0, 1], [2, 2, 1, 1], [2, 0, 1, -1], [0, 2, -1, 1]];
  for (const [x, y, dx, dy] of corners) {
    const s = build(rows, x, y, 2);
    assert.equal(api.canStep(s.level, x, y, dx, dy), false, 'canStep ' + [x, y, dx, dy]);
    const before = withoutTick(s);
    api.step(s, { dx, dy });
    assert.equal(withoutTick(s), before, 'edge refusal ' + [x, y, dx, dy]);
  }
  const lvl = build(rows, 1, 1, 2).level;
  assert.equal(api.isFree(lvl, -1, 0), false);
  assert.equal(api.isFree(lvl, 0, -1), false);
  assert.equal(api.isFree(lvl, 3, 0), false);
  assert.equal(api.isFree(lvl, 0, 99), false);
  assert.equal(api.isFree(lvl, 0.5, 0), false);
  assert.equal(api.isFree(lvl, 1, 1), true);
});

test('MOV-4: at most one step per tick, one step every playerMoveEveryAcross ticks while right is held', () => {
  need();
  const every = api.RULES.playerMoveEveryAcross;
  const corridor = ['.'.repeat(60)];
  for (let n = 1; n <= 24; n++) {
    const s = build(corridor, 0, 0, 2);
    let last = 0;
    for (let i = 0; i < n; i++) {
      api.step(s, { dx: 1, dy: 0 });
      assert.ok(s.player.x - last <= 1, 'never more than one cell in a tick');
      last = s.player.x;
    }
    assert.equal(s.player.x, Math.ceil(n / every), 'distance after ' + n + ' ticks');
    assert.equal(s.tick, n);
  }
});

test('MOV-4: a blocked attempt does not use the move timer', () => {
  need();
  const rows = ['.#...', '.....', '.....', '.....', '.....'];
  const s = build(rows, 0, 0, 4);
  api.step(s, { dx: 1, dy: 0 });
  assert.equal(s.player.x, 0, 'wall refuses');
  assert.equal(s.player.moveWait, 0, 'no wait after a refusal');
  api.step(s, { dx: 0, dy: 1 });
  assert.equal(s.player.y, 1, 'the very next tick moves');
  assert.equal(s.player.facing, 4, 'facing follows the successful move');
});

test('MOV-2: a refused move does not turn the player', () => {
  need();
  const rows = ['.#...', '.....', '.....', '.....', '.....'];
  const s = build(rows, 0, 0, 6);
  api.step(s, { dx: 1, dy: 0 });
  assert.equal(s.player.facing, 6);
});

test('MOV-4: during the wait a held key does nothing but count the timer down', () => {
  need();
  const every = api.RULES.playerMoveEveryAcross;
  const s = build(['.'.repeat(30)], 0, 0, 2);
  api.step(s, { dx: 1, dy: 0 });
  assert.equal(s.player.x, 1);
  assert.equal(s.player.moveWait, every - 1);
  for (let w = every - 1; w > 0; w--) {
    const x = s.player.x;
    api.step(s, { dx: 1, dy: 0 });
    assert.equal(s.player.x, x, 'no move while waiting');
    assert.equal(s.player.moveWait, w - 1, 'timer counts down');
  }
});

test('MOV-4: idle ticks change only the tick and never take the timer below zero', () => {
  need();
  const s = build(OPEN, 2, 2, 3);
  const before = withoutTick(s);
  for (const idle of [undefined, {}, { dx: 0, dy: 0 }]) api.step(s, idle);
  assert.equal(withoutTick(s), before);
  assert.equal(s.tick, 3);
});

test('MOV-2: an invalid input throws RangeError before anything changes', () => {
  need();
  const bad = [{ dx: 2 }, { dx: -2, dy: 0 }, { dy: 3 }, { dx: '1' }, { dx: 1.5 }, { dx: NaN }, { dy: Infinity }, { dx: null }, 5, 'x', true];
  for (const input of bad) {
    const s = build(OPEN, 2, 2, 2);
    const before = JSON.stringify(s);
    assert.throws(() => api.step(s, input), RangeError, JSON.stringify(input));
    assert.equal(JSON.stringify(s), before, 'state after ' + JSON.stringify(input));
  }
});

test('MOV-1, MOV-5, LVL-1: a 5000-tick random walk on 20 generated levels never leaves free cells', () => {
  need();
  for (let seed = 0; seed < 20; seed++) {
    const s = api.newGame(seed);
    const pick = api.createRng(1000 + seed);
    let moves = 0;
    for (let t = 0; t < 5000; t++) {
      const px = s.player.x;
      const py = s.player.y;
      api.step(s, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1 });
      const mx = Math.abs(s.player.x - px);
      const my = Math.abs(s.player.y - py);
      assert.ok(mx <= 1 && my <= 1, 'at most one cell per tick');
      if (mx + my > 0) moves++;
      assert.equal(api.isFree(s.level, s.player.x, s.player.y), true, 'seed ' + seed + ' tick ' + t);
    }
    assert.ok(moves <= Math.ceil(5000 / api.RULES.playerMoveEveryAcross), 'cadence bound');
    assert.ok(moves > 100, 'the walk actually moved');
    assert.equal(s.tick, 5000);
  }
});

test('MOV-3: every generated level has legal diagonal steps (rooms give 8-way room to be used)', () => {
  need();
  for (let seed = 0; seed < 30; seed++) {
    const { level } = api.newGame(seed);
    let diagonals = 0;
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        if (!api.isFree(level, x, y)) continue;
        for (let d = 1; d < 8; d += 2) {
          if (api.canStep(level, x, y, DIR_VECTORS[d][0], DIR_VECTORS[d][1])) diagonals++;
        }
      }
    }
    assert.ok(diagonals > 50, 'seed ' + seed + ' diagonals ' + diagonals);
  }
});

test('MOV-3: strict corner rule keeps movement reachability equal to 4-connectivity', () => {
  need();
  const { level } = api.newGame(3);
  const seen = new Set([level.start.y * level.w + level.start.x]);
  const stack = [[level.start.x, level.start.y]];
  while (stack.length > 0) {
    const [x, y] = stack.pop();
    for (let d = 0; d < 8; d++) {
      const [dx, dy] = DIR_VECTORS[d];
      if (!api.canStep(level, x, y, dx, dy)) continue;
      const key = (y + dy) * level.w + (x + dx);
      if (seen.has(key)) continue;
      seen.add(key);
      stack.push([x + dx, y + dy]);
    }
  }
  let free = 0;
  for (let y = 0; y < level.h; y++) for (let x = 0; x < level.w; x++) if (api.isFree(level, x, y)) free++;
  assert.equal(seen.size, free, 'every free cell reachable by legal steps');
});

test('item 1: step time in each of the eight directions', () => {
  const rows = Array.from({ length: 15 }, () => '.'.repeat(15));
  for (const [facing, [dx, dy]] of DIR_VECTORS.entries()) {
    const s = build(rows, 7, 7, (facing + 4) % 8);
    const observed = [];
    for (let tick = 1; tick <= 9; tick++) {
      const before = [s.player.x, s.player.y];
      api.step(s, { dx, dy });
      if (s.player.x !== before[0] || s.player.y !== before[1]) {
        assert.deepEqual([s.player.x, s.player.y], [before[0] + dx, before[1] + dy]);
        assert.equal(s.player.facing, facing);
        observed.push(tick);
      }
    }
    assert.deepEqual(observed, dy === 0 ? [1, 3, 5, 7, 9] : [1, 4, 7], 'facing ' + facing);
  }
});

test('item 1: the wait is that of the step just made', () => {
  for (const [first, second, wait] of [
    [[1, 0], [1, 1], 1], [[0, 1], [1, 0], 2], [[1, 1], [-1, 0], 2],
  ]) {
    const s = build(OPEN, 1, 1);
    api.step(s, { dx: first[0], dy: first[1] });
    const x = 1 + first[0];
    const y = 1 + first[1];
    assert.equal(s.player.moveWait, wait);
    for (let t = 0; t < wait; t++) {
      api.step(s, { dx: second[0], dy: second[1] });
      assert.deepEqual([s.player.x, s.player.y], [x, y]);
      assert.equal(s.player.moveWait, wait - t - 1);
    }
    api.step(s, { dx: second[0], dy: second[1] });
    assert.deepEqual([s.player.x, s.player.y], [x + second[0], y + second[1]]);
    assert.equal(s.player.moveWait, second[1] === 0 ? 1 : 2);
  }
});

test('item 1: a refused step starts no timer in any direction', () => {
  for (const [dx, dy] of DIR_VECTORS) {
    const rows = ['#####', '#####', '##.##', '#####', '#####'];
    const s = build(rows, 2, 2, 7);
    const idle = JSON.parse(JSON.stringify(s));
    api.step(idle, {});
    api.step(s, { dx, dy });
    assert.equal(JSON.stringify(s), JSON.stringify(idle), 'same state as idle for ' + dx + ',' + dy);
    assert.equal(s.player.moveWait, 0);
  }
});
