'use strict';

// v0.2.0 (D-9): the scrolling playing view. The camera, the view size for a font size, the
// HUD at every width, wall pieces, the faces of the hunters, the menus' screens, the
// incremental painter and the page wiring for zoom and the pause hint.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

// v0.6.0 item 1: the player of these tests has seen the instructions.
const returning = (h) => { h.flow.firstPlay = null; return h; };

const R = api.RULES;
const TOP = R.playfieldY;

const snap = (b) => Buffer.concat([Buffer.from(b.codes), Buffer.from(b.attrs)]).toString('hex');
const rowText = (b, y) => {
  let s = '';
  for (let x = 0; x < b.cols; x++) s += String.fromCharCode(b.codes[y * b.cols + x]);
  return s;
};
const rowsOf = (b) => Array.from({ length: b.rows }, (_, y) => rowText(b, y));

function openRoom(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  return rows;
}

// A game on an open room that fits an 80x25 view exactly, so screen and level cells line up.
function scene(skill) {
  const s = api.newGame(3, skill);
  s.level = { number: 1, w: 79, h: 23, rows: openRoom(79, 23), start: { x: 39, y: 11 } };
  s.player = { x: 39, y: 11, facing: 2, moveWait: 0 };
  s.tick = 500;
  s.since = 0;
  return s;
}

const cell = (b, x, y) => api.get(b, x, y + TOP);

// ---- camera ----

test('D-9 camera: the view follows the player, who stays in the middle away from the edges', () => {
  const level = { w: 241, h: 71 };
  assert.deepEqual(api.cameraFor(level, { x: 125, y: 37 }, 80, 24), { x: 85, y: 25 });
  assert.deepEqual(api.cameraFor(level, { x: 126, y: 38 }, 80, 24), { x: 86, y: 26 }, 'one step moves the view one cell');
  assert.deepEqual(api.cameraFor(level, { x: 125, y: 37 }, 41, 13), { x: 105, y: 31 }, 'an odd view has the player dead centre');
  for (let x = 60; x <= 180; x += 7) {
    for (let y = 20; y <= 50; y += 5) {
      const cam = api.cameraFor(level, { x: x, y: y }, 80, 24);
      assert.deepEqual([x - cam.x, y - cam.y], [40, 12], 'player at ' + x + ',' + y);
    }
  }
});

test('D-9 camera: the view stops at the level edges, and the player then leaves the middle', () => {
  const level = { w: 241, h: 71 };
  assert.deepEqual(api.cameraFor(level, { x: 1, y: 1 }, 80, 24), { x: 0, y: 0 });
  assert.deepEqual(api.cameraFor(level, { x: 239, y: 69 }, 80, 24), { x: 161, y: 47 });
  assert.deepEqual(api.cameraFor(level, { x: 40, y: 12 }, 80, 24), { x: 0, y: 0 }, 'the last position before the view starts to move');
  assert.deepEqual(api.cameraFor(level, { x: 41, y: 13 }, 80, 24), { x: 1, y: 1 });
  for (let x = 1; x < 240; x += 3) {
    for (let y = 1; y < 70; y += 3) {
      for (const [vw, vh] of [[40, 11], [80, 24], [160, 49], [241, 71]]) {
        const cam = api.cameraFor(level, { x: x, y: y }, vw, vh);
        assert.ok(cam.x >= 0 && cam.y >= 0 && cam.x + vw <= 241 && cam.y + vh <= 71, 'no cell outside the level is shown');
        assert.ok(x >= cam.x && x < cam.x + vw && y >= cam.y && y < cam.y + vh, 'the player is always in view');
      }
    }
  }
});

test('D-9 camera: a level smaller than the view is centred in it', () => {
  assert.deepEqual(api.cameraFor({ w: 79, h: 23 }, { x: 5, y: 5 }, 80, 24), { x: 0, y: 0 });
  assert.deepEqual(api.cameraFor({ w: 21, h: 7 }, { x: 5, y: 5 }, 81, 25), { x: -30, y: -9 });
  assert.deepEqual(api.cameraFor({ w: 241, h: 7 }, { x: 100, y: 3 }, 80, 24), { x: 60, y: -8 }, 'each axis on its own');
});

// ---- view size ----

test('D-9 font size: the playing view is as many whole cells as fit the window at the chosen pixel scale', () => {
  assert.deepEqual(api.playView(1280, 800, 1, 0), { scale: 2, cols: 80, rows: 25 }, 'AUTO is the scale at which 80x25 fits');
  assert.deepEqual(api.playView(1280, 800, 1, 1), { scale: 1, cols: 160, rows: 50 }, 'a smaller font shows more of the maze');
  assert.deepEqual(api.playView(1280, 800, 1, 2), { scale: 2, cols: 80, rows: 25 });
  assert.deepEqual(api.playView(1280, 800, 1, 4), { scale: 4, cols: 40, rows: 12 }, 'a larger font shows less');
  assert.deepEqual(api.playView(1920, 1080, 1, 0), { scale: 2, cols: 120, rows: 33 }, 'a wide window is filled, not letterboxed');
  assert.deepEqual(api.playView(1920, 1080, 1, 3), { scale: 3, cols: 80, rows: 22 });
  assert.deepEqual(api.playView(1920, 1080, 2, 0), { scale: 5, cols: 96, rows: 27 }, 'device pixels on a 2x display');
});

test('D-9 font size: a font too large for the window is lowered until 40 by 12 cells fit, and the view has limits', () => {
  assert.deepEqual(api.playView(1280, 800, 1, 8), { scale: 4, cols: 40, rows: 12 });
  assert.deepEqual(api.playView(300, 200, 1, 0), { scale: 1, cols: 40, rows: 12 }, 'never fewer than 40x12 cells');
  assert.deepEqual(api.playView(5000, 4000, 1, 1), { scale: 1, cols: 400, rows: 200 }, 'never more than 400x200');
  for (const zoom of [0, 1, 2, 3, 4, 5, 6, 7, 8]) {
    for (const [w, h] of [[640, 400], [1024, 768], [1366, 768], [2560, 1440]]) {
      const v = api.playView(w, h, 1, zoom);
      assert.ok(v.cols >= api.MIN_COLS && v.rows >= api.MIN_ROWS && v.scale >= 1);
      assert.ok(v.cols * 8 * v.scale <= Math.max(w, 320) && v.rows * 16 * v.scale <= Math.max(h, 192), 'fits the window');
      assert.doesNotThrow(() => api.playingScreen(api.newGame(1), { cols: v.cols, rows: v.rows }));
    }
  }
  assert.deepEqual(api.playView(1280, 800, 0, 0), api.playView(1280, 800, 1, 0), 'a missing pixel ratio counts as 1');
  assert.deepEqual(api.playView(1280, 800, 1, 2.5), api.playView(1280, 800, 1, 0), 'a bad zoom is AUTO');
});

test('D-9 view: createBuffer and rasterize take any size from 1x1 to 400x200', () => {
  const b = api.createBuffer(120, 33);
  assert.deepEqual([b.cols, b.rows, b.codes.length, b.attrs.length], [120, 33, 3960, 3960]);
  const f = api.rasterize(b, 2);
  assert.deepEqual([f.width, f.height, f.data.length], [1920, 1056, 1920 * 1056 * 4]);
  assert.equal(api.createBuffer(1, 1).codes.length, 1);
  for (const [c, r] of [[0, 25], [80, 0], [401, 25], [80, 201], [1.5, 25], ['80', 25], [NaN, 25]]) {
    assert.throws(() => api.createBuffer(c, r), RangeError, c + 'x' + r);
  }
});

// ---- the playing screen at other sizes ----

test('D-9 view: the playing screen has the size it is asked for, the HUD on row 0 and the player in the middle', () => {
  const g = api.newGame(8);
  api.beginLevel(g);
  g.tick = 500;
  for (const [cols, rows] of [[40, 12], [80, 25], [96, 27], [120, 33], [160, 50]]) {
    const b = api.playingScreen(g, { cols: cols, rows: rows });
    assert.deepEqual([b.cols, b.rows], [cols, rows]);
    assert.match(rowText(b, 0), /^ SCORE 000000 /);
    const cam = api.cameraFor(g.level, g.player, cols, rows - TOP);
    assert.deepEqual(api.get(b, g.player.x - cam.x, g.player.y - cam.y + TOP), { code: api.FACE.player, attr: api.attr(15, 0) });
    for (const c of new Set(Array.from(b.codes))) assert.equal(api.hasGlyph(c), true, 'code 0x' + c.toString(16));
  }
  assert.equal(snap(api.playingScreen(g)), snap(api.playingScreen(g, { cols: 80, rows: 25, hi: 0 })), '80x25 is the default');
});

test('D-9 view: a larger view shows more of the maze, and everything in view is drawn where the camera puts it', () => {
  const g = api.newGame(8);
  api.beginLevel(g);
  g.tick = 500;
  g.hunters.push({ x: g.player.x + 30, y: g.player.y, mood: 'calm', dir: 2, scared: 0 }, { x: g.player.x + 70, y: g.player.y, mood: 'chase', dir: 2, scared: 0 });
  const small = api.playingScreen(g, { cols: 80, rows: 25 });
  const large = api.playingScreen(g, { cols: 160, rows: 50 });
  const faces = (b) => Array.from(b.codes).filter((c) => c === api.FACE.calm || c === api.FACE.blink || c === api.FACE.angry).length;
  assert.equal(faces(small), 1, 'the hunter 30 cells away is in the 80-column view, the one 70 away is not');
  assert.equal(faces(large), 2, 'both are in the 160-column view');
  const walls = (b) => Array.from(b.attrs).filter((a, i) => a === api.attr(3, 0) && b.codes[i] !== 0x20 && i >= b.cols).length;
  assert.ok(walls(large) > walls(small) * 2);
});

test('D-9 view: a bad view throws a RangeError before anything is drawn', () => {
  const g = api.newGame(1);
  for (const bad of [null, 5, { cols: 39, rows: 25 }, { cols: 80, rows: 11 }, { cols: 401, rows: 25 }, { cols: 80, rows: 201 }, { cols: 80.5, rows: 25 },
    { cols: '80', rows: 25 }, { cols: 80, rows: 25, hi: -1 }, { cols: 80, rows: 25, hi: 1.5 }]) {
    assert.throws(() => api.playingScreen(g, bad), RangeError, JSON.stringify(bad));
    assert.throws(() => api.hudLayout(g, bad), RangeError, JSON.stringify(bad));
  }
  const odd = api.newGame(1);
  odd.skill = 7;
  assert.throws(() => api.playingScreen(odd), RangeError, 'the skill is checked too');
});

// ---- HUD ----

test('item 13: the HUD shows 15 down to 1 seconds in light cyan, after HIVES where both fit', () => {
  const s = scene(1);
  const wide = { cols: 80, rows: 25 };
  const narrow = { cols: 40, rows: 12 };
  for (let seconds = 15; seconds > 0; seconds--) {
    for (const ticks of [seconds * 30, (seconds - 1) * 30 + 1]) {
      s.gun = ticks;
      for (const view of [wide, narrow]) {
        const fields = api.hudLayout(s, view);
        const gun = fields.find((field) => field.key === 'gun');
        assert.ok(gun, 'countdown visible at ' + view.cols + ' columns');
        assert.equal(gun.str, '\x0f ' + String(seconds).padStart(2));
        assert.equal(gun.attr, api.attr(11, 0));
        assert.equal(rowText(api.playingScreen(s, view), 0).slice(gun.x, gun.x + 4), gun.str);
        assert.equal(api.get(api.playingScreen(s, view), gun.x, 0).attr, gun.attr);
        const hives = fields.findIndex((field) => field.key === 'hives');
        if (view === wide) {
          assert.ok(hives >= 0);
          assert.equal(fields[hives + 1], gun);
        } else {
          assert.equal(hives, -1, 'HIVES gives way to the countdown');
          assert.equal(fields.find((field) => field.key === 'level').x < gun.x, true);
        }
      }
    }
  }
  s.gun = 0;
  for (const view of [wide, narrow]) {
    const fields = api.hudLayout(s, view);
    assert.ok(fields.some((field) => field.key === 'hives'));
    assert.ok(!fields.some((field) => field.key === 'gun'));
    assert.ok(!rowText(api.playingScreen(s, view), 0).includes('\x0f'));
  }
});

test('item 13: with the gun running the gun field wins over HIVES where the row has no room', () => {
  const g = scene(1);
  g.hives = [{ x: 47, y: 9, hp: 3, wait: 99 }];
  for (const [cols, level, keys] of [
    [44, 9, ['score', 'lives', 'level', 'hives', 'gun']],
    [44, 10, ['score', 'hi', 'lives', 'level', 'gun']],
    [44, 100, ['score', 'lives', 'level', 'gun', 'pause']],
    [40, 9, ['score', 'lives', 'level', 'gun', 'skill']],
    [43, 9, ['score', 'hi', 'lives', 'level', 'gun']],
    [80, 100, ['score', 'hi', 'lives', 'level', 'hives', 'gun', 'skill', 'pause']],
  ]) {
    const view = { cols, rows: 25 };
    const label = cols + ' columns at level ' + level;
    g.level.number = level;
    g.gun = 0;
    assert.match(rowText(api.playingScreen(g, view), 0), /HIVES 1 \x18\x1a/, label);
    g.gun = 449;
    assert.deepEqual(api.hudLayout(g, view).map((field) => field.key), keys, label);
    const row = rowText(api.playingScreen(g, view), 0);
    assert.ok(row.includes('\x0f 15'), label);
    assert.equal(row.includes('HIVES 1 \x18\x1a'), keys.includes('hives'), label);
  }
});

test('D-9 HUD: at 80 columns every field shows, each in its own colour', () => {
  const g = api.newGame(3);
  api.beginLevel(g);
  const hud = api.hudLayout(g, { cols: 80, rows: 25 });
  assert.deepEqual(hud.map((e) => e.key), ['score', 'hi', 'lives', 'level', 'hives', 'skill', 'pause']);
  assert.deepEqual(hud.map((e) => e.x), [1, 15, 26, 35, 44, 56, 72]);
  assert.equal(hud[6].x + hud[6].str.length, 79, 'the pause hint ends one cell from the right edge');
  assert.equal(new Set(hud.map((e) => e.attr)).size >= 5, true);
  for (const e of hud) assert.equal(api.bgIndex(e.attr), 0);
  const b = api.playingScreen(g);
  for (const e of hud) {
    assert.equal(rowText(b, 0).slice(e.x, e.x + e.str.length), e.str, e.key + ' is drawn where the layout says');
    assert.equal(api.get(b, e.x, 0).attr, e.attr);
  }
});

test('D-9 HUD: a narrower view keeps what matters most; score, lives, level and hives fit the smallest view', () => {
  const g = api.newGame(3);
  api.beginLevel(g);
  const keys = (cols) => api.hudLayout(g, { cols: cols, rows: 25 }).map((e) => e.key);
  assert.deepEqual(keys(40), ['score', 'lives', 'level', 'hives']);
  assert.deepEqual(keys(48), ['score', 'lives', 'level', 'hives', 'pause']);
  assert.deepEqual(keys(56), ['score', 'hi', 'lives', 'level', 'hives']);
  assert.deepEqual(keys(64), ['score', 'hi', 'lives', 'level', 'hives', 'pause']);
  assert.deepEqual(keys(72), ['score', 'hi', 'lives', 'level', 'hives', 'skill', 'pause']);
  assert.deepEqual(keys(400), ['score', 'hi', 'lives', 'level', 'hives', 'skill', 'pause']);
  assert.equal(api.hudLayout(g, { cols: 40, rows: 12 })[2].str, 'LVL 1', 'LEVEL is shortened in a narrow view');
  for (let cols = 40; cols <= 400; cols += 1) {
    const hud = api.hudLayout(g, { cols: cols, rows: 25 });
    let end = 0;
    for (const e of hud) {
      assert.ok(e.x > end || (end === 0 && e.x === 1), cols + ' columns: ' + e.key + ' does not overlap the field before it');
      end = e.x + e.str.length;
    }
    assert.ok(end <= cols - 1, cols + ' columns: nothing runs off the row');
    assert.ok(hud.length >= 4);
  }
});

test('D-9 HUD: a long score, many lives and a high level still fit without overlap', () => {
  const g = api.newGame(3);
  g.score = 123456789;
  g.lives = 12;
  g.level.number = 250;
  for (let i = 0; i < 12; i++) g.hives.push({ x: 5 + i, y: 5, hp: 3, wait: 9 });
  for (const cols of [40, 56, 80, 120]) {
    const hud = api.hudLayout(g, { cols: cols, rows: 25, hi: 999999999 });
    let end = 0;
    for (const e of hud) {
      assert.ok(e.x > end, cols + ' columns: ' + e.key);
      end = e.x + e.str.length;
    }
    assert.ok(end <= cols - 1);
    assert.equal(hud[0].str, 'SCORE 123456789');
  }
});

test('D-9 HUD: the best score is the saved one until this game beats it', () => {
  const g = scene();
  const hi = (opts) => api.hudLayout(g, opts).find((e) => e.key === 'hi').str;
  assert.equal(hi({ hi: 5000 }), 'HI 005000');
  g.score = 4990;
  assert.equal(hi({ hi: 5000 }), 'HI 005000');
  g.score = 5010;
  assert.equal(hi({ hi: 5000 }), 'HI 005010');
  assert.equal(hi(undefined), 'HI 005010');
});

test('D-9 HUD: the hive compass points from the player to the nearest hive, and HARD has none', () => {
  const UP = '\x18';
  const DOWN = '\x19';
  const RIGHT = '\x1a';
  const LEFT = '\x1b';
  const compass = (hives, skill) => {
    const g = scene(skill);
    g.hives = hives.map(([x, y]) => ({ x: x, y: y, hp: 3, wait: 99 }));
    return api.hudLayout(g).find((e) => e.key === 'hives').str;
  };
  assert.equal(compass([[60, 11]]), 'HIVES 1 ' + RIGHT + ' ');
  assert.equal(compass([[10, 11]]), 'HIVES 1 ' + LEFT + ' ');
  assert.equal(compass([[39, 3]]), 'HIVES 1 ' + UP + ' ');
  assert.equal(compass([[39, 20]]), 'HIVES 1 ' + DOWN + ' ');
  assert.equal(compass([[49, 6]]), 'HIVES 1 ' + UP + RIGHT, 'a diagonal shows two arrows');
  assert.equal(compass([[29, 16]]), 'HIVES 1 ' + DOWN + LEFT);
  assert.equal(compass([[70, 11], [39, 9]]), 'HIVES 2 ' + UP + ' ', 'the nearest of two');
  assert.equal(compass([[45, 11], [39, 5]]), 'HIVES 2 ' + RIGHT + ' ', 'a row counts as two columns, as a cell is twice as tall as wide');
  assert.equal(compass([]), 'HIVES 0   ', 'no hive, no arrow');
  assert.equal(compass([[60, 11]], 2), 'HIVES 1   ', 'HARD shows the count only');
  assert.equal(compass([[60, 11]], 0), 'HIVES 1 ' + RIGHT + ' ', 'EASY has the compass');
  for (const code of [0x18, 0x19, 0x1a, 0x1b]) assert.equal(api.hasGlyph(code), true);
});

// ---- walls ----

test('D-9 walls: a wall cell is drawn as the line piece that joins the walls beside it', () => {
  const level = { w: 7, h: 5, rows: ['#######', '#..#..#', '#.###.#', '#.....#', '#######'] };
  const code = (x, y) => api.wallCode(level, x, y);
  assert.deepEqual([code(0, 0), code(6, 0), code(0, 4), code(6, 4)], [0xda, 0xbf, 0xc0, 0xd9], 'the four corners');
  assert.equal(code(1, 0), 0xc4, 'a run along the top');
  assert.equal(code(0, 1), 0xb3, 'a run down the side');
  assert.equal(code(3, 0), 0xc2, 'a tee down from the top');
  assert.equal(code(3, 1), 0xb3);
  assert.equal(code(3, 2), 0xc1, 'a tee up from a run');
  assert.equal(code(2, 2), 0xc4, 'the left end of a run is still a line');
  assert.equal(code(4, 2), 0xc4);
  const cross = { w: 3, h: 3, rows: ['.#.', '###', '.#.'] };
  assert.equal(api.wallCode(cross, 1, 1), 0xc5, 'a crossing');
  assert.deepEqual([api.wallCode(cross, 1, 0), api.wallCode(cross, 0, 1)], [0xb3, 0xc4], 'ends');
  assert.equal(api.wallCode({ w: 3, h: 3, rows: ['...', '.#.', '...'] }, 1, 1), 0xfe, 'a wall with no neighbour is a small block');
});

test('D-9 walls: the table has a glyph for all sixteen neighbour patterns', () => {
  assert.equal(api.WALL_CODES.length, 16);
  assert.ok(Object.isFrozen(api.WALL_CODES));
  for (const code of api.WALL_CODES) assert.equal(api.hasGlyph(code), true, 'code 0x' + code.toString(16));
  // Each line piece reaches the cell edge exactly on the sides it joins.
  for (let mask = 1; mask < 16; mask++) {
    const g = api.GLYPHS[api.WALL_CODES[mask]];
    const lit = { up: (g[0] & 0x18) !== 0, down: (g[15] & 0x18) !== 0, left: (g[7] & 0x80) !== 0, right: (g[7] & 0x01) !== 0 };
    const single = mask === 1 || mask === 2 || mask === 4 || mask === 8;
    if (single) continue;
    assert.deepEqual(lit, { up: (mask & 1) !== 0, down: (mask & 2) !== 0, left: (mask & 4) !== 0, right: (mask & 8) !== 0 }, 'pattern ' + mask);
  }
});

test('D-9 walls: in a real level every wall in view is the piece wallCode names, so rooms read as line drawings', () => {
  const g = api.newGame(12);
  g.tick = 500;
  const b = api.playingScreen(g, { cols: 160, rows: 50 });
  const cam = api.cameraFor(g.level, g.player, 160, 49);
  const seen = new Set();
  for (let sy = 0; sy < 49; sy++) {
    for (let sx = 0; sx < 160; sx++) {
      const x = cam.x + sx;
      const y = cam.y + sy;
      if (g.level.rows[y].charAt(x) !== '#') continue;
      assert.equal(api.get(b, sx, sy + TOP).code, api.wallCode(g.level, x, y), 'wall at ' + x + ',' + y);
      seen.add(api.get(b, sx, sy + TOP).code);
    }
  }
  assert.ok(seen.has(0xc4) && seen.has(0xb3), 'runs');
  assert.ok(seen.size >= 5, 'and corners or tees: ' + seen.size + ' different pieces');
  assert.equal(seen.has(0xfe), false, 'no lone post is left in a generated level');
});

// ---- faces ----

test('D-9 faces: the six faces are drawn glyphs, all different, and the player is the solid one', () => {
  const F = api.FACE;
  assert.deepEqual(Object.keys(F).sort(), ['angry', 'blink', 'calm', 'grin', 'player', 'scared']);
  assert.ok(Object.isFrozen(F));
  const shapes = new Set();
  for (const name of Object.keys(F)) {
    assert.equal(api.hasGlyph(F[name]), true, name);
    const g = Array.from(api.GLYPHS[F[name]]);
    assert.ok(g.filter((row) => row !== 0).length >= 8, name + ' fills most of the cell height');
    shapes.add(g.join(','));
  }
  assert.equal(shapes.size, 6);
  const ink = (code) => Array.from(api.GLYPHS[code]).reduce((n, row) => n + row.toString(2).split('1').length - 1, 0);
  for (const name of ['calm', 'blink', 'angry', 'scared', 'grin']) assert.ok(ink(F.player) > ink(F[name]) + 10, 'the player face is filled in, the ' + name + ' face is an outline');
  assert.deepEqual([F.calm, F.player], [0x01, 0x02], 'the two face cells of the DOS character set');
});

test('D-9 faces: a hunter shows its mood: calm green, hunting red, scared blue, and a moodless hunter looks like one that hunts', () => {
  const g = scene();
  g.hunters = [
    { x: 10, y: 5, mood: 'calm', dir: 2, scared: 0 },
    { x: 12, y: 5, mood: 'chase', dir: 2, scared: 0 },
    { x: 14, y: 5, mood: 'scared', dir: 2, scared: 5 },
    { x: 16, y: 5 },
  ];
  g.tick = 10;
  const b = api.playingScreen(g);
  assert.deepEqual(cell(b, 10, 5), { code: api.FACE.calm, attr: api.attr(10, 0) });
  assert.deepEqual(cell(b, 12, 5), { code: api.FACE.angry, attr: api.attr(12, 0) });
  assert.deepEqual(cell(b, 14, 5), { code: api.FACE.scared, attr: api.attr(9, 0) });
  assert.deepEqual(cell(b, 16, 5), { code: api.FACE.angry, attr: api.attr(12, 0) });
});

test('D-9 faces: a calm hunter blinks now and then, each on its own beat; the others never do', () => {
  const g = scene();
  g.hunters = [{ x: 10, y: 5, mood: 'calm', dir: 2, scared: 0 }, { x: 12, y: 5, mood: 'calm', dir: 2, scared: 0 }, { x: 14, y: 5, mood: 'chase', dir: 2, scared: 0 }];
  const blinks = [0, 0, 0];
  let together = 0;
  for (let t = 0; t < 480; t++) {
    g.tick = t;
    const b = api.playingScreen(g);
    const codes = [cell(b, 10, 5).code, cell(b, 12, 5).code, cell(b, 14, 5).code];
    codes.forEach((c, i) => { if (c === api.FACE.blink) blinks[i]++; });
    if (codes[0] === api.FACE.blink && codes[1] === api.FACE.blink) together++;
    assert.equal(cell(b, 10, 5).attr, api.attr(10, 0), 'a blink keeps the colour');
  }
  assert.deepEqual(blinks, [30, 30, 0], 'three ticks in every 48');
  assert.equal(together, 0, 'two hunters do not blink in step');
});

test('D-9 faces: every hunter grins while the gloat runs, in its own colour', () => {
  const g = scene();
  g.hunters = [{ x: 10, y: 5, mood: 'calm', dir: 2, scared: 0 }, { x: 12, y: 5, mood: 'chase', dir: 2, scared: 0 }, { x: 14, y: 5, mood: 'scared', dir: 2, scared: 3 }, { x: 16, y: 5 }];
  g.gloat = 1;
  const b = api.playingScreen(g);
  assert.deepEqual([10, 12, 14, 16].map((x) => cell(b, x, 5).code), [api.FACE.grin, api.FACE.grin, api.FACE.grin, api.FACE.grin]);
  assert.deepEqual([10, 12, 14, 16].map((x) => api.fgIndex(cell(b, x, 5).attr)), [10, 12, 9, 12]);
  g.gloat = 0;
  assert.notEqual(cell(api.playingScreen(g), 12, 5).code, api.FACE.grin);
});

test('D-9 hives: a hive wears down with its hit points and flashes white just before it spawns', () => {
  const g = scene();
  g.hives = [{ x: 10, y: 5, hp: 4, wait: 50 }, { x: 12, y: 5, hp: 3, wait: 50 }, { x: 14, y: 5, hp: 2, wait: 50 }, { x: 16, y: 5, hp: 1, wait: 50 },
    { x: 18, y: 5, hp: 3, wait: 7 }, { x: 20, y: 5, hp: 3, wait: 8 }, { x: 22, y: 5, hp: 3 }];
  const b = api.playingScreen(g);
  assert.deepEqual([10, 12, 14, 16].map((x) => cell(b, x, 5).code), [0xdb, 0xdb, 0xb2, 0xb1], 'solid, then two lighter shades');
  assert.deepEqual([10, 12, 14, 16, 20, 22].map((x) => api.fgIndex(cell(b, x, 5).attr)), [13, 13, 13, 13, 13, 13], 'magenta');
  assert.equal(api.fgIndex(cell(b, 18, 5).attr), 15, 'white for the last ticks before a spawn');
});

test('D-9 banner: the first bannerTicks ticks of a level name it and its hives, then the banner goes', () => {
  const g = scene();
  g.hives = [{ x: 10, y: 5, hp: 3, wait: 50 }, { x: 60, y: 15, hp: 3, wait: 50 }];
  g.level.number = 4;
  g.since = 1000;
  g.tick = 1000;
  const first = api.playingScreen(g);
  const row = rowText(first, 2);
  assert.ok(row.includes(' LEVEL 4 - DESTROY 2 HIVES '), row);
  const left = row.indexOf(' LEVEL 4');
  assert.ok(Math.abs(left - (80 - left - ' LEVEL 4 - DESTROY 2 HIVES '.length)) <= 1, 'centred');
  assert.equal(api.get(first, left + 1, 2).attr, api.attr(15, 1), 'white on blue');
  g.tick = 1000 + R.bannerTicks - 1;
  assert.ok(rowText(api.playingScreen(g), 2).includes('DESTROY 2 HIVES'));
  g.tick = 1000 + R.bannerTicks;
  assert.equal(rowText(api.playingScreen(g), 2).includes('DESTROY'), false);
  g.tick = 1000;
  g.hives.length = 1;
  assert.ok(rowText(api.playingScreen(g), 2).includes(' DESTROY 1 HIVE '), 'one hive is singular');
});

// ---- menus as screens ----

test('D-9 pause screen: the playing screen with a boxed menu over its middle, at any view size', () => {
  const g = scene();
  for (const [cols, rows] of [[80, 25], [40, 12], [160, 50]]) {
    const view = { cols: cols, rows: rows };
    const play = api.playingScreen(g, view);
    const paused = api.pausedScreen(g, view, 1);
    assert.deepEqual([paused.cols, paused.rows], [cols, rows]);
    const text = rowsOf(paused);
    const y = text.findIndex((r) => r.includes('PAUSED'));
    assert.ok(y > 0, 'PAUSED at ' + cols + 'x' + rows);
    assert.deepEqual([text[y + 2], text[y + 3], text[y + 4]].map((r) => r.includes('RESUME') || r.includes('SETTINGS') || r.includes('END GAME')), [true, true, true]);
    const x = text[y + 3].indexOf('SETTINGS');
    assert.equal(api.get(paused, x - 2, y + 3).code, 0x10, 'the pointer is on the highlighted row');
    assert.equal(api.get(paused, text[y + 2].indexOf('RESUME') - 2, y + 2).code, 0x20);
    let changed = 0;
    for (let i = 0; i < play.codes.length; i++) if (play.codes[i] !== paused.codes[i] || play.attrs[i] !== paused.attrs[i]) changed++;
    assert.ok(changed > 0 && changed <= 24 * 7, 'only the box differs from the playing screen');
    assert.equal(rowText(paused, 0), rowText(play, 0), 'the HUD stays');
  }
  assert.equal(snap(api.pausedScreen(g)), snap(api.pausedScreen(g, undefined, 0)));
  for (const bad of [-1, 3, 1.5, '0']) assert.throws(() => api.pausedScreen(g, undefined, bad), RangeError, String(bad));
});

// v0.6.0 amendment 1: the sound switches are on their own screen.
function effectsScreen(settings, cursor) {
  const f = api.createFlow(1);
  f.settings = settings;
  f.mode = 'effects';
  f.cursor = cursor;
  return api.screenFor(f);
}

test('D-9 settings screen: every setting and every sound effect has a labelled row with its value', () => {
  const st = api.defaultSettings();
  st.skill = 2;
  st.zoom = 3;
  st.volume = 4;
  st.sfx.spawn = false;
  const b = api.settingsScreen(st, 2, { cols: 80, rows: 22 }, false);
  assert.deepEqual([b.cols, b.rows], [80, 25]);
  const text = rowsOf(b);
  const row = (label) => text.find((r) => r.includes(label));
  assert.match(row('DIFFICULTY'), /DIFFICULTY\s+HARD/);
  assert.match(row('FONT SIZE'), /FONT SIZE\s+\x11 3X \x10\s+VIEW 80 BY 22/, 'the highlighted row has arrows, and the view size is shown');
  assert.match(row('SOUND  '), /SOUND\s+ON/);
  assert.match(row('VOLUME'), /VOLUME\s+4/);
  const labels = ['SHOT FIRED', 'HUNTER DESTROYED', 'HIVE HIT', 'HIVE DESTROYED', 'HUNTER SPAWNS', 'HUNTER ALERT', 'LIFE LOST', 'LEVEL CLEAR', 'GAME OVER', 'HIGH SCORE', 'MENU AND PAUSE', 'HUNTER FIRES', 'POWER-UP'];
  assert.equal(labels.length, api.SFX.length);
  const e = effectsScreen(st, 0);
  const effects = rowsOf(e);
  const ys = labels.map((label) => effects.findIndex((r) => r.includes(label + ' ')));
  assert.ok(ys.every((y, i) => y > 0 && (i === 0 || y === ys[i - 1] + 1)), 'thirteen rows in the order of SFX');
  labels.forEach((label, i) => assert.match(effects[ys[i]], new RegExp(label + '\\s+(\\x11 )?' + (api.SFX[i] === 'spawn' ? 'OFF' : 'ON') + '\\s')));
  assert.ok(row('BACK'));
  assert.equal(api.settingsScreen(api.defaultSettings(), 1).codes.includes(0x41), true);
  assert.match(rowsOf(api.settingsScreen(api.defaultSettings(), 0)).find((r) => r.includes('FONT SIZE')), /FONT SIZE\s+AUTO/);
  for (const screen of [b, e]) for (const c of new Set(Array.from(screen.codes))) assert.equal(api.hasGlyph(c), true, 'code 0x' + c.toString(16));
});

test('SCL-5 settings screen: SCROLL shows SMOOTH or STEP after VOLUME and SOUND EFFECTS', () => {
  const st = api.defaultSettings();
  const text = rowsOf(api.settingsScreen(st, 0));
  const y = (label) => text.findIndex((r) => r.includes(label));
  assert.equal(y('VOLUME'), 9);
  assert.equal(y('SOUND EFFECTS'), 10);
  assert.equal(y('SCROLL'), 11);
  assert.match(text[11], /SCROLL\s+SMOOTH/);
  assert.equal(y('SHOT FIRED'), -1, 'the switches have left this screen');
  assert.equal(y('BACK'), 14);
  const effects = rowsOf(effectsScreen(st, 0));
  const at = (label) => effects.findIndex((r) => r.includes(label));
  assert.deepEqual([at('SHOT FIRED'), at('MENU AND PAUSE'), at('HUNTER FIRES'), at('BACK')], [4, 14, 15, 18]);
  st.scroll = 1;
  const on = rowsOf(api.settingsScreen(st, 6));
  assert.match(on[11], /SCROLL\s+\x11 STEP \x10/, 'the highlighted row has arrows');
  assert.equal(api.get(api.settingsScreen(st, 6), 20, 11).code, 0x10, 'the pointer is on the SCROLL line');
  assert.doesNotMatch(on[11], /SMOOTH/);
  for (const c of new Set(Array.from(api.settingsScreen(st, 6).codes))) assert.equal(api.hasGlyph(c), true, 'code 0x' + c.toString(16));
});

test('D-9 settings screen: the cursor shows on each row, a mid-game note explains the difficulty, and bad arguments throw', () => {
  const st = api.defaultSettings();
  const rows = 9; // v0.6.0 amendment 1
  const seen = new Set();
  for (let cursor = 0; cursor < rows; cursor++) {
    const b = api.settingsScreen(st, cursor);
    const ys = [];
    for (let y = 0; y < 25; y++) if (api.get(b, 20, y).code === 0x10) ys.push(y);
    assert.equal(ys.length, 1, 'one pointer for row ' + cursor);
    seen.add(ys[0]);
  }
  assert.equal(seen.size, rows, 'each row has its own line');
  assert.ok(rowsOf(api.settingsScreen(st, 0, undefined, true)).some((r) => r.includes('FROM THE NEXT GAME')));
  assert.equal(rowsOf(api.settingsScreen(st, 0, undefined, false)).some((r) => r.includes('FROM THE NEXT GAME')), false);
  for (const bad of [-1, rows, 1.5, '0', undefined]) assert.throws(() => api.settingsScreen(st, bad), RangeError, String(bad));
  for (const bad of [null, 5, {}, { sfx: null }]) assert.throws(() => api.settingsScreen(bad, 0), RangeError);
});

test('D-9 scores screen: ten ranked rows with initials, score, level and skill; empty slots are dashes', () => {
  const table = [{ name: 'CTK', score: 12340, level: 12, skill: 2 }, { name: 'AB', score: 900, level: 3, skill: 0 }];
  const text = rowsOf(api.scoresScreen(table));
  assert.ok(text.some((r) => r.includes('H I G H   S C O R E S')));
  const first = text.findIndex((r) => r.includes(' 1  CTK'));
  assert.match(text[first], / 1 {2}CTK {2}012340 {2}LEVEL 12 {2}HARD/);
  assert.match(text[first + 1], / 2 {2}AB {3}000900 {2}LEVEL {2}3 {2}EASY/);
  for (let i = 2; i < 10; i++) assert.match(text[first + i], new RegExp((i < 9 ? ' ' : '') + (i + 1) + ' {2}--- {2}------'), 'slot ' + (i + 1));
  assert.ok(text.some((r) => r.includes('PRESS ENTER TO RETURN')));
  assert.equal(snap(api.scoresScreen()), snap(api.scoresScreen([])));
  for (const bad of [5, 'x', [null], [{ name: 5, score: 1, level: 1, skill: 1 }], [{ name: 'A', score: -1, level: 1, skill: 1 }], [{ name: 'A', score: 1, level: 0, skill: 1 }], [{ name: 'A', score: 1, level: 1, skill: 9 }]]) {
    assert.throws(() => api.scoresScreen(bad), RangeError, JSON.stringify(bad));
  }
});

test('D-9 game-over screen: the table is shown with this game\'s row highlighted', () => {
  const table = [{ name: 'CTK', score: 5000, level: 4, skill: 1 }, { name: 'AB', score: 900, level: 3, skill: 0 }];
  const b = api.gameOverScreen({ score: 900, level: 3, skill: 0, scores: table, rank: 1 });
  const text = rowsOf(b);
  assert.ok(text.some((r) => r.includes('HIGH SCORES')));
  const y = text.findIndex((r) => r.includes(' 2  AB'));
  assert.equal(api.get(b, text[y].indexOf('AB'), y).attr, api.attr(15, 1), 'this game: white on blue');
  assert.equal(api.get(b, text[y - 1].indexOf('CTK'), y - 1).attr, api.attr(7, 0), 'the others are plain');
  assert.ok(text.some((r) => r.includes('PRESS ENTER TO CONTINUE')));
});

test('D-9 game-over screen: while the initials are typed the row is shown where the score will go, with a cursor', () => {
  const table = [{ name: 'CTK', score: 5000, level: 4, skill: 1 }, { name: 'AB', score: 900, level: 3, skill: 0 }];
  const look = (entry) => rowsOf(api.gameOverScreen({ score: 2000, level: 6, skill: 2, scores: table, entry: entry }));
  const empty = look('');
  const y = empty.findIndex((r) => r.includes(' 2  _ '));
  assert.ok(y > 0, 'the new row is second, with a cursor for the first initial');
  assert.match(empty[y], / 2 {2}_ {4}002000 {2}LEVEL {2}6 {2}HARD/);
  assert.ok(empty[y - 1].includes('CTK') && empty[y + 1].includes(' 3  AB'), 'the entries below move down');
  assert.ok(look('C')[y].includes(' 2  C_ '));
  assert.ok(look('CT')[y].includes(' 2  CT_'));
  assert.ok(look('CT7')[y].includes(' 2  CT7 '), 'three initials: no cursor');
  assert.ok(empty.some((r) => r.includes('NEW HIGH SCORE - TYPE YOUR INITIALS AND PRESS ENTER')));
  assert.equal(empty.some((r) => r.includes('PRESS ENTER TO CONTINUE')), false);
  assert.equal(table.length, 2, 'the table itself is not changed by drawing');
});

test('D-9 screenFor: each of the eight modes draws its own screen from the flow', () => {
  const f = api.createFlow(4);
  f.scores.push({ name: 'CTK', score: 5000, level: 4, skill: 1 });
  f.settings.skill = 2;
  f.cursor = 1;
  assert.equal(snap(api.screenFor(f)), snap(api.titleScreen({ cursor: 1, skill: 2, top: f.scores[0] })));
  assert.ok(rowsOf(api.screenFor(f)).some((r) => r.includes('TOP 005000 CTK')), 'the title shows the best score');
  f.mode = 'settings';
  f.cursor = 5;
  assert.equal(snap(api.screenFor(f, { cols: 96, rows: 27 })), snap(api.settingsScreen(f.settings, 5, { cols: 96, rows: 27 }, false)));
  f.mode = 'scores';
  assert.equal(snap(api.screenFor(f)), snap(api.scoresScreen(f.scores)));
  f.mode = 'about';
  assert.equal(snap(api.screenFor(f)), snap(api.aboutScreen()));
  f.mode = 'title';
  f.cursor = 0;
  api.flowStep(f, { enter: true });
  const view = { cols: 96, rows: 27 };
  assert.equal(snap(api.screenFor(f, view)), snap(api.playingScreen(f.game, { cols: 96, rows: 27, hi: 5000 })), 'playing: the view size and the saved best score');
  api.flowStep(f, { pause: true });
  api.flowStep(f, { menuY: 1 });
  assert.equal(snap(api.screenFor(f, view)), snap(api.pausedScreen(f.game, { cols: 96, rows: 27, hi: 5000 }, 1)));
  f.mode = 'settings';
  f.back = 'paused';
  f.cursor = 0;
  assert.ok(rowsOf(api.screenFor(f, view)).some((r) => r.includes('FROM THE NEXT GAME')));
  f.game.score = 7000;
  f.mode = 'entry';
  f.entry = 'Z';
  assert.equal(snap(api.screenFor(f, view)), snap(api.gameOverScreen({ score: 7000, level: 1, skill: 2, scores: f.scores, entry: 'Z' })));
  f.mode = 'gameover';
  f.rank = 0;
  assert.equal(snap(api.screenFor(f, view)), snap(api.gameOverScreen({ score: 7000, level: 1, skill: 2, scores: f.scores, rank: 0 })));
  for (const mode of ['settings', 'scores', 'about', 'entry', 'gameover', 'title']) {
    f.mode = mode;
    const b = api.screenFor(f, view);
    assert.deepEqual([b.cols, b.rows], [80, 25], mode + ' is always 80x25');
  }
});

// ---- incremental painting ----

test('D-9 painter: paintCells with the buffer on screen repaints only the changed cells and reports their rectangle', () => {
  const a = api.playingScreen(scene());
  const frame = api.rasterize(a, 2);
  const b = api.playingScreen(scene());
  assert.equal(api.paintCells(frame, b, 2, a), null, 'nothing changed: nothing painted');
  api.put(b, 10, 5, 0x41, api.attr(14, 4));
  api.put(b, 12, 7, 0xdb, api.attr(10, 0));
  const before = Buffer.from(frame.data);
  const dirty = api.paintCells(frame, b, 2, a);
  assert.deepEqual(dirty, { x: 10 * 16, y: 5 * 32, w: 3 * 16, h: 3 * 32 }, 'the rectangle that holds both cells, in pixels');
  assert.equal(Buffer.compare(Buffer.from(frame.data), Buffer.from(api.rasterize(b, 2).data)), 0, 'the frame is now exactly the new screen');
  let outside = 0;
  for (let i = 0; i < before.length; i += 4) {
    const px = (i / 4) % frame.width;
    const py = Math.floor(i / 4 / frame.width);
    const inRect = px >= dirty.x && px < dirty.x + dirty.w && py >= dirty.y && py < dirty.y + dirty.h;
    if (!inRect && (before[i] !== frame.data[i] || before[i + 1] !== frame.data[i + 1] || before[i + 2] !== frame.data[i + 2])) outside++;
  }
  assert.equal(outside, 0, 'no pixel outside the rectangle changed');
});

test('D-9 painter: over a played game the incrementally painted frame always equals a full raster', () => {
  const g = api.newGame(77);
  api.beginLevel(g);
  const pick = api.createRng(5);
  let shown = api.playingScreen(g, { cols: 60, rows: 20 });
  const frame = api.rasterize(shown, 1);
  let painted = 0;
  for (let t = 0; t < 200; t++) {
    api.step(g, { dx: api.rngInt(pick, 3) - 1, dy: api.rngInt(pick, 3) - 1, fire: t % 3 === 0 });
    const next = api.playingScreen(g, { cols: 60, rows: 20 });
    if (api.paintCells(frame, next, 1, shown) !== null) painted++;
    shown = next;
    if (t % 20 === 0) assert.equal(Buffer.compare(Buffer.from(frame.data), Buffer.from(api.rasterize(next, 1).data)), 0, 'tick ' + t);
  }
  assert.ok(painted > 50);
  assert.equal(Buffer.compare(Buffer.from(frame.data), Buffer.from(api.rasterize(shown, 1).data)), 0);
});

test('D-9 painter: a frame of the wrong size or a bad scale is refused; without a previous buffer everything is painted', () => {
  const b = api.createBuffer(40, 12);
  const frame = api.rasterize(b, 2);
  assert.throws(() => api.paintCells(frame, api.createBuffer(41, 12), 2, null), RangeError);
  assert.throws(() => api.paintCells(frame, b, 1, null), RangeError);
  for (const bad of [0, 1.5, '2', NaN]) assert.throws(() => api.paintCells(frame, b, bad, null), RangeError, String(bad));
  assert.deepEqual(api.paintCells(frame, b, 2), { x: 0, y: 0, w: 640, h: 384 });
  assert.deepEqual(api.paintCells(frame, b, 2, api.createBuffer(80, 25)), { x: 0, y: 0, w: 640, h: 384 }, 'a previous buffer of another size does not count');
});

test('D-9 painter: paint puts the whole frame, or only the dirty rectangle of it', () => {
  const calls = [];
  const ctx = { putImageData: (...args) => calls.push(args) };
  const Img = class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } };
  const frame = api.rasterize(api.createBuffer(40, 12), 1);
  api.paint(ctx, frame, Img);
  api.paint(ctx, frame, Img, null);
  api.paint(ctx, frame, Img, { x: 16, y: 32, w: 8, h: 16 });
  assert.deepEqual(calls.map((c) => c.slice(1)), [[0, 0], [0, 0], [0, 0, 16, 32, 8, 16]]);
  assert.equal(calls[2][0].data, frame.data);
});

// ---- the page ----

function page(w, h, saved) {
  const calls = [];
  const frames = [];
  const listeners = {};
  const canvasListeners = {};
  const canvas = {
    style: {}, width: 0, height: 0,
    getContext: () => ({ putImageData: (...args) => calls.push(args), imageSmoothingEnabled: true }),
    addEventListener: (type, fn) => { canvasListeners[type] = fn; },
  };
  const box = new Map(Object.entries(saved || {}).map(([k, v]) => ['mazearcade_' + k, v]));
  const win = {
    innerWidth: w, innerHeight: h, devicePixelRatio: 1,
    ImageData: class { constructor(d, wd, ht) { this.data = d; this.width = wd; this.height = ht; } },
    document: { body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas },
    localStorage: { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => box.set(k, v) },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
  };
  let clock = 0;
  const tick = (n) => {
    for (let i = 0; i < (n === undefined ? 1 : n); i++) {
      clock += 34;
      frames.shift()(clock);
    }
  };
  const key = (name) => {
    listeners.keydown({ key: name, preventDefault() {} });
    listeners.keyup({ key: name });
    tick(1);
  };
  return { win, canvas, calls, listeners, canvasListeners, box, tick, key };
}

test('D-9 page: the menus are 80x25 at the largest scale that fits; the playing view fills the window', () => {
  const p = page(1920, 1080);
  const h = returning(api.boot(p.win, { seed: 2 }));
  assert.deepEqual([p.canvas.width, p.canvas.height], [1280, 800], 'title: 80x25 cells at scale 2');
  p.tick(1);
  p.key('Enter');
  assert.equal(h.flow.mode, 'playing');
  assert.deepEqual([p.canvas.width, p.canvas.height], [1920, 1056], 'playing: 120x33 cells at scale 2');
  assert.equal(h.flow.autoZoom, 2);
  p.key('p');
  assert.deepEqual([p.canvas.width, p.canvas.height], [1920, 1056], 'paused: the same view');
  p.key('ArrowDown');
  p.key('Enter');
  assert.equal(h.flow.mode, 'settings');
  assert.deepEqual([p.canvas.width, p.canvas.height], [1280, 800], 'settings: a menu again');
});

test('D-9 page: + and - change the font size while playing, the canvas follows, and the size is saved', () => {
  const p = page(1280, 800);
  const h = returning(api.boot(p.win, { seed: 2 }));
  p.tick(1);
  p.key('Enter');
  assert.deepEqual([p.canvas.width, p.canvas.height], [1280, 800]);
  p.key('-');
  assert.equal(h.flow.settings.zoom, 1);
  assert.deepEqual([p.canvas.width, p.canvas.height], [1280, 800], '160x50 cells at scale 1');
  const last = p.calls[p.calls.length - 1][0];
  // v0.5.0 item 10: lit by default. The player has not moved, so a fresh memory is what the page holds.
  const want = api.rasterize(api.playingScreen(h.flow.game, { cols: 160, rows: 50, light: api.updateSight(api.createSight(), h.flow.game) }), 1);
  assert.equal(Buffer.compare(Buffer.from(last.data), Buffer.from(want.data)), 0, 'the wider view is on the canvas');
  assert.equal(p.box.get('mazearcade_settings'), 'v1.1.1.1.3.2047.');
  p.key('+');
  p.key('=');
  assert.equal(h.flow.settings.zoom, 3);
  assert.deepEqual([p.canvas.width, p.canvas.height], [1272, 768], '53x16 cells at scale 3');
  p.key('+');
  p.key('+');
  assert.equal(h.flow.settings.zoom, 5);
  assert.deepEqual([p.canvas.width, p.canvas.height], [1280, 768], 'too large for 40x12 cells: drawn at scale 4');
});

test('D-9 page: a saved font size is used from the first game on', () => {
  const p = page(1280, 800, { settings: 'v1.1.1.1.3.2047.' });
  const h = returning(api.boot(p.win, { seed: 2 }));
  assert.equal(h.flow.settings.zoom, 1);
  assert.deepEqual([p.canvas.width, p.canvas.height], [1280, 800], 'the title is still 80x25 at scale 2');
  p.tick(1);
  p.key('Enter');
  // v0.5.0 item 10: lit by default. The player has not moved, so a fresh memory is what the page holds.
  const want = api.rasterize(api.playingScreen(h.flow.game, { cols: 160, rows: 50, light: api.updateSight(api.createSight(), h.flow.game) }), 1);
  assert.equal(Buffer.compare(Buffer.from(p.calls[p.calls.length - 1][0].data), Buffer.from(want.data)), 0);
});

test('D-9 page: while playing, a tick repaints only the rectangle that changed', () => {
  const p = page(1280, 800);
  const h = returning(api.boot(p.win, { seed: 2 }));
  p.tick(1);
  p.key('Enter');
  h.flow.game.tick = 1000;
  p.tick(1);
  const n = p.calls.length;
  p.listeners.keydown({ key: 'ArrowRight', preventDefault() {} });
  p.tick(1);
  assert.equal(p.calls.length, n + 1);
  const call = p.calls[n];
  assert.equal(call.length, 7, 'putImageData with a dirty rectangle');
  assert.ok(call[5] < 1280 || call[6] < 800, 'smaller than the whole canvas');
});

test('D-9 page: a click on the HUD pause hint pauses, a second click resumes, and a click elsewhere does nothing', () => {
  const p = page(1280, 800);
  const h = returning(api.boot(p.win, { seed: 2 }));
  p.tick(1);
  assert.equal(typeof p.canvasListeners.click, 'function');
  p.canvasListeners.click({ offsetX: 1200, offsetY: 10 });
  p.tick(1);
  assert.equal(h.flow.mode, 'title', 'the title has no pause hint');
  p.key('Enter');
  const hint = api.hudLayout(h.flow.game, { cols: 80, rows: 25 }).find((e) => e.key === 'pause');
  const x = (hint.x + 1) * 16 + 4;
  p.canvasListeners.click({ offsetX: 300, offsetY: 10 });
  p.canvasListeners.click({ offsetX: x, offsetY: 200 });
  p.canvasListeners.click({});
  p.canvasListeners.click(null);
  p.tick(1);
  assert.equal(h.flow.mode, 'playing', 'clicks off the hint are ignored');
  p.canvasListeners.click({ offsetX: x, offsetY: 10 });
  p.tick(1);
  assert.equal(h.flow.mode, 'paused');
  p.canvasListeners.click({ offsetX: x, offsetY: 10 });
  p.tick(1);
  assert.equal(h.flow.mode, 'playing');
});

test('item 16: the settings screen shows HUNTER FIRES with its value, and the difficulty note in a game', () => {
  const st = api.defaultSettings();
  const text = rowsOf(effectsScreen(st, 11)); // v0.6.0 amendment 1: on the SOUND EFFECTS screen
  assert.match(text[15], /HUNTER FIRES\s+\x11 ON \x10/, 'highlighted, with arrows');
  assert.match(rowsOf(api.settingsScreen(st, 0, { cols: 80, rows: 25 }, true))[6], /DIFFICULTY\s+NORMAL\s+FROM THE NEXT GAME/);
  st.sfx.shooterFire = false;
  const off = rowsOf(effectsScreen(st, 0));
  assert.match(off[15], /HUNTER FIRES\s+OFF/);
  assert.equal(api.get(effectsScreen(st, 0), 46, 15).attr, api.attr(8, 0), 'OFF is dark grey like the others');
  assert.equal(rowsOf(api.settingsScreen(st, 0, { cols: 80, rows: 25 }, false)).some((r) => r.includes('FROM THE NEXT GAME')), false);
});

test('item 16: POWER-UP shows its own ON and OFF values in row 16', () => {
  const st = api.defaultSettings();
  const selected = effectsScreen(st, 12); // v0.6.0 amendment 1
  assert.match(rowsOf(selected)[16], /POWER-UP\s+\x11 ON \x10/);
  assert.equal(api.get(selected, 20, 16).code, 0x10);
  st.sfx.powerUp = false;
  const unselected = effectsScreen(st, 0);
  assert.match(rowsOf(unselected)[16], /POWER-UP\s+OFF/);
  assert.match(rowsOf(unselected)[15], /HUNTER FIRES\s+ON/);
  assert.equal(api.get(unselected, 46, 16).attr, api.attr(8, 0));
});
