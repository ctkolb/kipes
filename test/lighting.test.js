'use strict';

// v0.5.0 items 7-10 (brief revision 4): line-of-sight lighting.

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/game.js');

// A level from rows of '#', '.' and '@' (the player, on floor).
function built(rows) {
  let at = null;
  const out = rows.map((row, y) => {
    const x = row.indexOf('@');
    if (x >= 0) at = { x, y };
    return row.replace('@', '.');
  });
  return { level: { number: 1, w: out[0].length, h: out.length, rows: out, start: at }, at };
}

// The cells in sight from '@', as rows: the level's own character where in sight, a space elsewhere.
function sight(rows) {
  assert.equal(typeof api.sightFrom, 'function', 'sightFrom is exported');
  const { level, at } = built(rows);
  const now = api.sightFrom(level, at.x, at.y);
  return level.rows.map((row, y) => Array.from(row, (ch, x) => now[y * level.w + x] ? ch : ' ').join(''));
}

function lit(rows, x, y) {
  return sight(rows)[y][x] !== ' ';
}

// A room of open floor inside a wall.
function room(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  return rows;
}

const put = (rows, x, y, ch) => { rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1); return rows; };

test('7a: an open floor is in sight at any angle and any distance, and its outline with it', () => {
  const rows = put(room(60, 30), 2, 2, '@');
  assert.deepEqual(sight(rows), put(rows.slice(), 2, 2, '.'));
});

test('7a: a wall on the line hides what is behind it, beyond the near range', () => {
  const rows = put(put(room(30, 11), 2, 5, '@'), 10, 5, '#');
  for (const x of [11, 15, 28]) assert.equal(lit(rows, x, 5), false, 'behind the post at ' + x);
  assert.equal(lit(rows, 9, 5), true);
  assert.equal(lit(rows, 10, 5), true, 'the post itself has lit floor beside it');
  assert.equal(lit(rows, 28, 1), true, 'a line that passes it');
});

test('7a: a line through the exact corner of a wall is blocked, from either side of the corner', () => {
  // The line from (1,1) to (7,7) runs through the corner shared by (4,4), (5,4), (4,5) and (5,5).
  for (const [wx, wy] of [[5, 4], [4, 5]]) {
    const rows = put(put(room(12, 12), 1, 1, '@'), wx, wy, '#');
    for (const n of [6, 8, 10]) assert.equal(lit(rows, n, n), false, wx + ',' + wy + ' hides ' + n);
    assert.equal(lit(rows, 4, 4), true);
  }
  assert.equal(lit(put(room(12, 12), 1, 1, '@'), 10, 10), true, 'open corners do not block');
});

test('7a: a doorway shows only what a straight line from the own cell reaches', () => {
  const rows = [
    '#####################',
    '#.........#.........#',
    '#.........#.........#',
    '#.........#.........#',
    '#.........#.........#',
    '#....@..............#',
    '#.........#.........#',
    '#.........#.........#',
    '#.........#.........#',
    '#.........#.........#',
    '#####################',
  ];
  assert.equal(lit(rows, 19, 5), true, 'straight through the doorway');
  for (const [x, y] of [[19, 1], [19, 9], [12, 1], [11, 8]]) assert.equal(lit(rows, x, y), false, x + ',' + y);
});

test('7b: every cell within 3 columns and 3 rows is in sight through walls, and no further', () => {
  // The player is shut in a one-cell box.
  const rows = [
    '#############',
    '#...........#',
    '#...........#',
    '#...........#',
    '#....###....#',
    '#....#@#....#',
    '#....###....#',
    '#...........#',
    '#...........#',
    '#...........#',
    '#############',
  ];
  const { level, at } = built(rows);
  const now = api.sightFrom(level, at.x, at.y);
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const dx = Math.abs(x - at.x), dy = Math.abs(y - at.y);
      const near = dx <= 3 && dy <= 3;
      const floor = level.rows[y][x] === '.';
      if (floor) assert.equal(now[y * level.w + x], near ? 1 : 0, 'floor ' + x + ',' + y);
      else if (near) assert.equal(now[y * level.w + x], 1, 'near wall ' + x + ',' + y);
      // A wall one past the range is lit by the floor beside it (question 3 of the sheet).
      else assert.equal(now[y * level.w + x], dx <= 4 && dy <= 4 ? 1 : 0, 'far wall ' + x + ',' + y);
    }
  }
});

test('7: a wall is in sight when any of the eight cells beside it is floor in sight, diagonals too', () => {
  const rows = put(put(put(room(20, 9), 1, 1, '@'), 10, 1, '#'), 10, 2, '#');
  const now = sight(rows);
  assert.equal(now[0][10], '#', 'the top wall beside a lit cell');
  assert.equal(now[0][0], '#', 'the corner, beside lit floor on the diagonal only');
  const hidden = ['##########', '#@...#####', '##########', '#........#', '##########'];
  const lit7 = sight(hidden);
  assert.equal(lit7[4][9], ' ', 'a wall with no floor in sight beside it');
});

test('7: hunters and hives do not block sight; the level and the game are not touched', () => {
  const g = api.newGame(1);
  api.beginLevel(g);
  const before = JSON.stringify(g);
  const now = api.sightFrom(g.level, g.player.x, g.player.y);
  assert.equal(JSON.stringify(g), before);
  assert.equal(now.length, g.level.w * g.level.h);
  assert.equal(now[g.player.y * g.level.w + g.player.x], 1);
});

// ---- what has been seen ----

function game(rows) {
  const { level, at } = built(rows);
  const g = api.newGame(1);
  g.level = level;
  g.player = { x: at.x, y: at.y, facing: 2, moveWait: 0 };
  g.hives = [];
  g.hunters = [];
  g.shots = [];
  g.bolts = [];
  g.powerUps = [];
  return g;
}

function look(memory, g) {
  assert.equal(typeof api.updateSight, 'function', 'updateSight is exported');
  return api.updateSight(memory, g);
}

// Two halls joined at the far right, more than the near range apart.
function halls() {
  const bar = '##########################...#';
  return [
    '##############################',
    '#@...........................#',
    bar, bar, bar, bar, bar,
    '#............................#',
    '##############################',
  ];
}

test('8: what was in sight stays seen; a lost life keeps it; a new level or game forgets it', () => {
  const g = game(halls());
  const w = g.level.w;
  const memory = api.createSight();
  look(memory, g);
  assert.equal(memory.now[1 * w + 28], 1);
  assert.equal(memory.seen[7 * w + 1], 0, 'not seen yet');
  g.player = { x: 1, y: 7, facing: 2, moveWait: 0 };
  look(memory, g);
  assert.equal(memory.now[1 * w + 20], 0, 'no longer in sight');
  assert.equal(memory.seen[1 * w + 20], 1, 'but seen');
  assert.equal(memory.seen[7 * w + 20], 1);
  // A lost life moves the player back on the same level.
  g.player = { x: 1, y: 1, facing: 2, moveWait: 0 };
  look(memory, g);
  assert.equal(memory.seen[7 * w + 20], 1, 'a lost life keeps it');
  g.level = Object.assign({}, g.level);
  g.player = { x: 1, y: 7, facing: 2, moveWait: 0 };
  look(memory, g);
  assert.equal(memory.seen[1 * w + 20], 0, 'a new level or game forgets');
});

test('8: a drop is remembered only once it was itself in sight, and a new drop on the same cell is new', () => {
  const g = game(halls());
  const memory = api.createSight();
  look(memory, g);
  g.player = { x: 1, y: 7, facing: 2, moveWait: 0 };
  look(memory, g);
  const unseen = { x: 20, y: 1, left: 600 };
  g.powerUps = [unseen];
  look(memory, g);
  assert.equal(memory.drops.has(unseen), false, 'it appeared out of sight on a seen cell');
  const near = { x: 3, y: 7, left: 600 };
  g.powerUps = [unseen, near];
  look(memory, g);
  assert.equal(memory.drops.has(near), true, 'appeared in sight while standing still');
  g.player = { x: 1, y: 1, facing: 2, moveWait: 0 };
  look(memory, g);
  assert.equal(memory.drops.has(unseen), true, 'in sight now');
});
