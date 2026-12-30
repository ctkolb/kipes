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

// ---- the picture (item 8) ----

const BLANK = 0x20;
const CYAN = api.attr(3, 0);
const DIM = api.attr(8, 0);
const TOP = api.RULES.playfieldY;

// A game on a level larger than the view: a wall post hides a strip to the east of the player.
function scene() {
  const rows = room(101, 61);
  put(rows, 50, 30, '@');
  put(rows, 56, 30, '#');
  return game(rows);
}

const view = { cols: 80, rows: 25 };
const camOf = (g) => api.cameraFor(g.level, g.player, view.cols, view.rows - TOP);

// The cell of the playing screen that shows level cell (x, y).
function cellOf(b, g, x, y) {
  const cam = camOf(g);
  return api.get(b, x - cam.x, TOP + y - cam.y);
}

const screen = (g, light, more) => api.playingScreen(g, { ...view, light, ...more });
const same = (a, b) => Buffer.from(a.codes).equals(Buffer.from(b.codes)) && Buffer.from(a.attrs).equals(Buffer.from(b.attrs));

test('8: out of sight no hunter or projectile is drawn; a player shot and wave always are', () => {
  const g = scene();
  g.hunters = [{ x: 60, y: 30, mood: 'chase' }, { x: 45, y: 30, mood: 'chase' }];
  g.bolts = [{ x: 58, y: 30, facing: 6 }, { x: 55, y: 30, facing: 6 }];
  g.shots = [{ x: 62, y: 30, facing: 2 }, { x: 63, y: 30, facing: 2, wave: 1, part: 0 }];
  const b = screen(g, look(api.createSight(), g));
  const plain = screen(g);
  assert.equal(cellOf(b, g, 60, 30).code, BLANK, 'hidden hunter');
  assert.equal(cellOf(b, g, 58, 30).code, BLANK, 'hidden projectile');
  for (const [x, what] of [[45, 'hunter in sight'], [55, 'projectile in sight'], [62, 'hidden shot'], [63, 'hidden wave']]) {
    assert.deepEqual(cellOf(b, g, x, 30), cellOf(plain, g, x, 30), what);
    assert.notEqual(cellOf(b, g, x, 30).code, BLANK, what);
  }
});

test('8: walls are cyan in sight, dark grey once seen, blank until then; lighting changes no game state', () => {
  const rows = halls();
  const g = game(rows);
  const memory = api.createSight();
  look(memory, g);
  g.player = { x: 1, y: 7, facing: 2, moveWait: 0 };
  const before = JSON.stringify(g);
  const b = screen(g, look(memory, g));
  assert.equal(JSON.stringify(g), before);
  const plain = screen(g);
  assert.equal(cellOf(b, g, 10, 8).attr, CYAN, 'in sight');
  assert.equal(cellOf(b, g, 20, 0).attr, DIM, 'seen before');
  assert.equal(cellOf(b, g, 20, 0).code, cellOf(plain, g, 20, 0).code, 'the same line piece');
  assert.equal(cellOf(b, g, 10, 4).code, BLANK, 'never seen');
  assert.notEqual(cellOf(plain, g, 10, 4).code, BLANK);
});

test('8: hives seen before show their state now in dark grey, without the spawn flash, and go when destroyed', () => {
  const g = game(halls());
  g.hives = [{ x: 20, y: 1, hp: 3, wait: 100 }];
  const memory = api.createSight();
  look(memory, g);
  g.player = { x: 1, y: 7, facing: 2, moveWait: 0 };
  look(memory, g);
  g.hives[0].hp = 2;
  g.hives[0].wait = 2;
  let b = screen(g, memory);
  assert.deepEqual(cellOf(b, g, 20, 1), { code: 0xb2, attr: DIM });
  g.hives = [];
  b = screen(g, memory);
  assert.equal(cellOf(b, g, 20, 1).code, BLANK);
  // A hive never seen is not drawn.
  g.hives = [{ x: 10, y: 4, hp: 3, wait: 100 }];
  assert.equal(cellOf(screen(g, memory), g, 10, 4).code, BLANK);
});

test('8: a drop seen before is dark grey and does not flash; one that appears out of sight is not drawn', () => {
  const g = game(halls());
  const old = { x: 20, y: 1, left: 80 };
  g.powerUps = [old];
  g.tick = 0;
  const memory = api.createSight();
  look(memory, g);
  g.player = { x: 1, y: 7, facing: 2, moveWait: 0 };
  look(memory, g);
  const fresh = { x: 22, y: 1, left: 600 };
  g.powerUps.push(fresh);
  look(memory, g);
  for (const left of [80, 77, 74, 600]) {
    old.left = left;
    const b = screen(g, memory);
    assert.deepEqual(cellOf(b, g, 20, 1), { code: 0x0f, attr: DIM }, 'left ' + left);
    assert.equal(cellOf(b, g, 22, 1).code, BLANK);
  }
  g.powerUps = [];
  assert.equal(cellOf(screen(g, memory), g, 20, 1).code, BLANK, 'expired');
});

test('8, 12: pause shows the same light; without a memory the picture is the earlier one', () => {
  const g = scene();
  g.hunters = [{ x: 60, y: 30, mood: 'chase' }];
  const memory = look(api.createSight(), g);
  const paused = api.pausedScreen(g, { ...view, light: memory }, 0);
  assert.equal(cellOf(paused, g, 60, 30).code, BLANK);
  assert.ok(!same(screen(g, memory), screen(g)));
  assert.ok(same(screen(g, undefined), screen(g)));
  const flow = api.createFlow(5);
  api.flowStep(flow, { enter: true });
  flow.game = g;
  assert.ok(same(api.screenFor(flow, { ...view, light: memory }), screen(g, memory)));
});

test('8, 13: a gliding frame is lit the same: at offset 0 it is the lit screen, and the margin hides hunters', () => {
  const g = scene();
  const cam = camOf(g);
  // The second hunter is behind the post, one column past the view: only a glide would show it.
  g.hunters = [{ x: 60, y: 30, mood: 'chase' }, { x: cam.x + view.cols, y: 30, mood: 'chase' }];
  const memory = look(api.createSight(), g);
  assert.equal(memory.now[30 * g.level.w + cam.x + view.cols], 0);
  const opts = { ...view, light: memory };
  const bytes = (f) => Buffer.from(f.data.buffer, f.data.byteOffset, f.data.length);
  const at = (offset, game) => Buffer.from(bytes(api.glideFrame(api.createGlideCache(), game, opts, 1, offset, null).frame));
  assert.ok(at({ x: 0, y: 0 }, g).equals(bytes(api.rasterize(api.playingScreen(g, opts), 1))));
  const none = { ...g, hunters: [] };
  for (const offset of [{ x: 5, y: 0 }, { x: -8, y: 7 }, { x: 8, y: 16 }]) {
    assert.ok(at(offset, g).equals(at(offset, none)), 'hidden hunters leave no pixel at ' + offset.x + ',' + offset.y);
  }
});

// ---- the page (items 8, 12) ----

const page = require('./touch-baseline.test.js');

function playing(options) {
  const p = page(options);
  p.flow.settings.lighting = true;
  p.key('Enter');
  Object.assign(p.flow.game, scene());
  p.flow.game.hives = [{ x: 90, y: 50, hp: 3, wait: 100000 }, { x: 65, y: 30, hp: 3, wait: 100000 }];
  p.flow.game.hunters = [];
  p.flow.settings.scroll = 1;
  p.tick();
  return p;
}

test('8: the page draws lit, remembers what the walk showed, and a resting frame paints nothing', () => {
  const p = playing();
  const g = p.flow.game;
  const memory = api.createSight();
  look(memory, g);
  const expect = () => p.picture(api.playingScreen(p.flow.game, { cols: 80, rows: 25, light: memory }));
  assert.ok(!same(api.playingScreen(g, { ...view, light: memory }), api.playingScreen(g, view)), 'the post hides wall or floor here');
  expect();
  // Walk south and east, step by step; the memory follows every tick.
  for (const key of ['ArrowDown', 'ArrowRight']) {
    p.events.keydown({ key });
    for (let i = 0; i < 24; i++) { p.tick(); look(memory, g); }
    p.events.keyup({ key });
  }
  p.tick();
  assert.ok(g.player.x > 55 && g.player.y > 33, 'it walked');
  expect();
  let painted = 0;
  const ctx = p.canvas.getContext('2d');
  const put0 = ctx.putImageData;
  ctx.putImageData = function (img) { painted++; put0.call(this, img); };
  p.tick();
  assert.equal(painted, 0);
});

test('12: the touch layout is never lit', () => {
  const p = page({ navigator: { maxTouchPoints: 5, userAgent: 'Chrome/1' } });
  p.flow.settings.lighting = true;
  const other = page({ navigator: { maxTouchPoints: 5, userAgent: 'Chrome/1' } });
  other.flow.settings.lighting = false;
  for (const q of [p, other]) { q.key('Enter'); q.tick(); }
  assert.equal(p.flow.mode, 'playing');
  assert.ok(Buffer.from(p.canvas.data).equals(Buffer.from(other.canvas.data)));
});

// ---- the setting (item 10, brief revision 4) ----

const LIGHTING_ROW = 5;
const rowText = (b, y) => Array.from({ length: b.cols }, (_, x) => String.fromCharCode(api.get(b, x, y).code)).join('');

test('10: LIGHTING is row 8, on by default; SOUND EFFECTS sits beside the first effect and no other row moves', () => {
  const st = api.defaultSettings();
  assert.equal(st.lighting, true);
  const b = api.settingsScreen(st, LIGHTING_ROW, { cols: 80, rows: 25 }, true);
  assert.match(rowText(b, 7), /SCROLL\s+SMOOTH/);
  assert.match(rowText(b, 8), /\x10 LIGHTING\s+\x11 ON \x10/);
  assert.match(rowText(b, 9), /SHOT FIRED\s+ON/);
  assert.equal(rowText(b, 9).indexOf('SOUND EFFECTS'), 58);
  assert.equal(api.get(b, 58, 9).attr, api.attr(11, 0));
  assert.ok(!rowText(b, 8).includes('SOUND EFFECTS'));
  assert.match(rowText(b, 21), /POWER-UP/);
  assert.match(rowText(b, 23), /BACK/); // v0.6.0 item 3
  st.lighting = false;
  const off = api.settingsScreen(st, 0);
  assert.match(rowText(off, 8), /LIGHTING\s+OFF/);
  assert.equal(api.get(off, 46, 8).attr, api.attr(8, 0));
});

test('10: left, right and Enter flip LIGHTING with a blip, and the rows around it keep their own', () => {
  const f = api.createFlow(1);
  for (const input of [{ menuY: 1 }, { menuY: 1 }, { enter: true }]) api.flowStep(f, input);
  for (let i = 0; i < LIGHTING_ROW; i++) api.flowStep(f, { menuY: 1 });
  let want = true;
  for (const input of [{ menuX: 1 }, { menuX: -1 }, { enter: true }, { menuX: 1 }, { enter: true }]) {
    api.flowStep(f, input);
    want = !want;
    assert.equal(f.settings.lighting, want);
    assert.deepEqual(f.events, ['menu']);
  }
  assert.equal(f.settings.scroll, 0);
  assert.equal(f.settings.sfx.fire, true);
  api.flowStep(f, { menuY: 1 });
  api.flowStep(f, { enter: true });
  assert.equal(f.settings.sfx.fire, false, 'the next row is the first effect');
  for (let i = 0; i < 14; i++) api.flowStep(f, { menuY: 1 }); // v0.6.0 item 3: one more row
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'title', 'BACK is last');
});

test('10: LIGHTING OFF is saved as a last part; ON leaves every saved text as before, and old texts load with it on', () => {
  const old = ['v1.2.4.0.5.2047.CTK', 'v1.2.4.0.5.2047.CTK.1', 'v1.2.4.0.5.2046.CTK.x1', 'v1.2.4.0.5.2047.CTK.1.x3', 'v1.1.0.1.3.2047.'];
  for (const text of old) {
    const st = api.decodeSettings(text);
    assert.equal(st.lighting, true, text);
    assert.equal(api.encodeSettings(st), text);
    st.lighting = false;
    assert.equal(api.encodeSettings(st), text + '.L0');
    assert.deepEqual(api.decodeSettings(text + '.L0'), st, text);
  }
  // The initials may spell the part.
  assert.equal(api.decodeSettings('v1.1.0.1.3.2047.L0').lighting, true);
  assert.equal(api.decodeSettings('v1.1.0.1.3.2047.L0').name, 'L0');
  for (const end of ['.L1', '.L0.L0', '.L0.1', '.L0.x1', '.l0', '.1.x1.L0.L0']) {
    assert.deepEqual(api.decodeSettings('v1.2.4.0.5.2047.CTK' + end), api.defaultSettings(), end);
  }
});

test('8, 10: the page is lit by default; OFF draws all and still records; the choice is saved and loaded', () => {
  const storage = {};
  const p = page({}, storage);
  assert.equal(p.flow.settings.lighting, true);
  p.key('ArrowDown'); p.key('ArrowDown'); p.key('Enter');
  for (let i = 0; i < LIGHTING_ROW; i++) p.key('ArrowDown');
  p.key('Enter');
  assert.equal(p.flow.settings.lighting, false);
  assert.match(storage.mazearcade_settings, /\.L0$/);
  assert.equal(page({}, { ...storage }).flow.settings.lighting, false);
  p.key('Escape'); p.key('ArrowUp'); p.key('ArrowUp'); p.key('Enter');
  Object.assign(p.flow.game, scene());
  p.flow.game.hives = [{ x: 90, y: 50, hp: 3, wait: 100000 }, { x: 65, y: 30, hp: 3, wait: 100000 }];
  p.flow.game.hunters = [];
  p.flow.settings.scroll = 1;
  p.tick();
  const g = p.flow.game;
  p.picture(api.playingScreen(g, view));
  const memory = api.createSight();
  look(memory, g);
  p.events.keydown({ key: 'ArrowDown' });
  for (let i = 0; i < 30; i++) { p.tick(); look(memory, g); }
  p.events.keyup({ key: 'ArrowDown' });
  p.tick();
  // Back on through the pause menu.
  p.key('p'); p.key('ArrowDown'); p.key('Enter');
  for (let i = 0; i < LIGHTING_ROW; i++) p.key('ArrowDown');
  p.key('Enter'); p.key('Escape'); p.key('ArrowUp'); p.key('Enter');
  assert.equal(p.flow.mode, 'playing');
  assert.equal(p.flow.settings.lighting, true);
  p.tick();
  p.picture(api.playingScreen(g, { ...view, light: memory }));
});

test('10, 12: the touch SETTINGS screen keeps its rows: no LIGHTING, and the cursor steps over it', () => {
  const p = page({ navigator: { maxTouchPoints: 5, userAgent: 'Chrome/1' } });
  p.key('ArrowDown'); p.key('ArrowDown'); p.key('Enter');
  const seen = [];
  const pictures = [];
  // v0.6.0 item 3: HOW TO PLAY adds a twentieth row.
  for (let i = 0; i < 20; i++) {
    seen.push(p.flow.cursor);
    pictures.push(Buffer.from(p.canvas.data).toString('base64'));
    p.key('ArrowDown');
  }
  assert.deepEqual(seen, [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
  assert.equal(p.flow.cursor, 0, 'twenty rows');
  assert.equal(new Set(pictures).size, 20, 'each press moves the highlight');
  for (let i = 19; i >= 0; i--) {
    p.key('ArrowUp');
    assert.equal(p.flow.cursor, seen[i]);
  }
  assert.equal(p.flow.settings.lighting, true);
});

test('8, 13: with SCROLL on SMOOTH the page glides the lit picture, and hidden hunters leave no pixel', () => {
  const shots = [true, false].map(function (withHunter) {
    const p = playing();
    const g = p.flow.game;
    p.flow.settings.scroll = 0;
    p.tick();
    // Behind the post, where a gliding margin would show it.
    if (withHunter) g.hunters = [{ x: 90, y: 30, mood: 'chase', wait: 100000 }];
    p.events.keydown({ key: 'ArrowRight' });
    p.tick();
    p.events.keyup({ key: 'ArrowRight' });
    const mid = Buffer.from(p.canvas.data);
    assert.equal(g.player.x, 51);
    assert.ok(!mid.equals(Buffer.from(api.rasterize(api.playingScreen(g, { ...view, light: look(api.createSight(), g) }), 1).data)), 'mid glide');
    return mid;
  });
  assert.ok(shots[0].equals(shots[1]));
});
