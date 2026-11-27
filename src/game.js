/*
 * Maze arcade: text-mode foundation, title screen and the headless simulation.
 *
 * One classic script. It works as a plain <script> in the browser (exposes
 * the global MazeArcade and starts itself) and under Node (CommonJS export).
 * Sections: PALETTE, FONT, BUFFER, RASTER, SCREENS, SIMULATION, INPUT, LOOP,
 * BROWSER. The simulation is headless: a seeded RNG, a generated maze,
 * player movement, shots, hives that spawn hunters, hunters that chase the
 * player, lives, score, levels and the title / playing / game over flow. INPUT
 * turns key events into the flow's input, LOOP is a fixed-tick accumulator
 * with an injected clock, and BROWSER wires them to the page.
 */
(function (root) {
  'use strict';

  // ---- PALETTE -----------------------------------------------------------
  // The 16 standard DOS/VGA colours. An attribute byte is bg << 4 | fg;
  // all 16 background colours are usable (blink is not emulated).

  const COLS = 80;
  const ROWS = 25;
  const CELL_W = 8;
  const CELL_H = 16;

  const PALETTE = [
    [0, 0, 0], [0, 0, 170], [0, 170, 0], [0, 170, 170],
    [170, 0, 0], [170, 0, 170], [170, 85, 0], [170, 170, 170],
    [85, 85, 85], [85, 85, 255], [85, 255, 85], [85, 255, 255],
    [255, 85, 85], [255, 85, 255], [255, 255, 85], [255, 255, 255],
  ];

  function checkColour(n, name) {
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 15) {
      throw new RangeError(name + ' must be an integer from 0 to 15');
    }
  }

  function attr(fg, bg) {
    checkColour(fg, 'fg');
    checkColour(bg, 'bg');
    return (bg << 4) | fg;
  }

  function fgIndex(a) {
    return a & 15;
  }

  function bgIndex(a) {
    return (a >> 4) & 15;
  }

  // ---- FONT --------------------------------------------------------------
  // Hand-drawn 8x16 bitmap glyphs for the CP437 codes the game uses so far.
  // Each glyph is 16 row bytes, bit 7 = leftmost pixel. Capital letters are
  // seven columns wide (column 7 is the letter gap) on rows 3-12.

  const GLYPHS = {};

  function rowByte(pattern) {
    let v = 0;
    for (let i = 0; i < pattern.length; i++) {
      if (pattern.charAt(i) === '#') v |= 0x80 >> i;
    }
    return v;
  }

  // rows: '/'-separated pattern rows placed from row `top`; the rest is blank.
  function drawn(code, top, rows) {
    const parts = rows.split('/');
    const g = [];
    for (let r = 0; r < 16; r++) g.push(0);
    parts.forEach(function (p, i) {
      if (p.length !== 7 && p.length !== 8) throw new Error('glyph ' + code + ' row ' + i + ' is not 7 or 8 wide');
      g[top + i] = rowByte(p);
    });
    if (top + parts.length > 16) throw new Error('glyph ' + code + ' runs past row 15');
    GLYPHS[code] = Object.freeze(g);
  }

  function capital(ch, rows) {
    if (rows.split('/').length !== 10) throw new Error('capital ' + ch + ' needs 10 rows');
    drawn(ch.charCodeAt(0), 3, rows);
  }

  capital('A', '..###../.##.##./##...##/##...##/##...##/#######/##...##/##...##/##...##/##...##');
  capital('B', '######./##...##/##...##/##...##/######./##...##/##...##/##...##/##...##/######.');
  capital('C', '.#####./##...##/##...../##...../##...../##...../##...../##...../##...##/.#####.');
  capital('D', '#####../##..##./##...##/##...##/##...##/##...##/##...##/##...##/##..##./#####..');
  capital('E', '#######/##...../##...../##...../#####../##...../##...../##...../##...../#######');
  capital('F', '#######/##...../##...../##...../#####../##...../##...../##...../##...../##.....');
  capital('G', '.#####./##...##/##...../##...../##...../##.####/##...##/##...##/##...##/.#####.');
  capital('H', '##...##/##...##/##...##/##...##/#######/##...##/##...##/##...##/##...##/##...##');
  capital('I', '.#####./..###../..###../..###../..###../..###../..###../..###../..###../.#####.');
  capital('J', '..#####/....##./....##./....##./....##./....##./....##./##..##./##..##./.####..');
  capital('K', '##...##/##..##./##.##../####.../###..../####.../##.##../##..##./##...##/##...##');
  capital('L', '##...../##...../##...../##...../##...../##...../##...../##...../##...../#######');
  capital('M', '##...##/###.###/#######/#######/##.#.##/##...##/##...##/##...##/##...##/##...##');
  capital('N', '##...##/###..##/####.##/#######/##.####/##..###/##...##/##...##/##...##/##...##');
  capital('O', '.#####./##...##/##...##/##...##/##...##/##...##/##...##/##...##/##...##/.#####.');
  capital('P', '######./##...##/##...##/##...##/######./##...../##...../##...../##...../##.....');
  capital('Q', '.#####./##...##/##...##/##...##/##...##/##...##/##.#.##/##..###/.#####./....###');
  capital('R', '######./##...##/##...##/##...##/######./####.../##.##../##..##./##...##/##...##');
  capital('S', '.#####./##...##/##...../##...../.#####./.....##/.....##/.....##/##...##/.#####.');
  capital('T', '#######/..###../..###../..###../..###../..###../..###../..###../..###../..###..');
  capital('U', '##...##/##...##/##...##/##...##/##...##/##...##/##...##/##...##/##...##/.#####.');
  capital('V', '##...##/##...##/##...##/##...##/##...##/##...##/.##.##./.##.##./..###../...#...');
  capital('W', '##...##/##...##/##...##/##...##/##.#.##/#######/#######/###.###/##...##/##...##');
  capital('X', '##...##/##...##/.##.##./..###../...#.../..###../.##.##./##...##/##...##/##...##');
  capital('Y', '##...##/##...##/##...##/.##.##./..###../..###../..###../..###../..###../..###..');
  capital('Z', '#######/.....##/.....##/....##./...##../..##.../.##..../##...../##...../#######');

  // Digits are drawn like the capitals: seven columns, rows 3-12, column 7 the gap.
  function digit(ch, rows) {
    if (rows.split('/').length !== 10) throw new Error('digit ' + ch + ' needs 10 rows');
    drawn(ch.charCodeAt(0), 3, rows);
  }

  digit('0', '.#####./##...##/##...##/##..###/##.#.##/###..##/##...##/##...##/##...##/.#####.');
  digit('1', '..###../.####../#.###../..###../..###../..###../..###../..###../..###../#######');
  digit('2', '.#####./##...##/.....##/....##./...##../..##.../.##..../##...../##...../#######');
  digit('3', '.#####./##...##/.....##/..####./..####./.....##/.....##/.....##/##...##/.#####.');
  digit('4', '...###./..####./.##.##./##..##./##..##./#######/....##./....##./....##./....##.');
  digit('5', '#######/##...../##...../######./.....##/.....##/.....##/.....##/##...##/.#####.');
  digit('6', '.#####./##...../##...../######./##...##/##...##/##...##/##...##/##...##/.#####.');
  digit('7', '#######/##...##/.....##/....##./...##../...##../...##../...##../...##../...##..');
  digit('8', '.#####./##...##/##...##/##...##/.#####./##...##/##...##/##...##/##...##/.#####.');
  digit('9', '.#####./##...##/##...##/##...##/.######/.....##/.....##/.....##/##...##/.#####.');

  drawn(0x20, 0, '.......');
  drawn('-'.charCodeAt(0), 7, '.#####./.#####.');
  drawn('.'.charCodeAt(0), 11, '..###../..###..');

  // Single-line box pieces: strokes are two pixels wide, centred on columns
  // 3-4 and rows 7-8, and reach the cell edge so neighbours join.
  function lineGlyph(up, down, left, right) {
    const g = [];
    for (let r = 0; r < 16; r++) {
      let b = 0;
      if (up && r <= 8) b |= 0x18;
      if (down && r >= 7) b |= 0x18;
      if (r === 7 || r === 8) {
        if (left) b |= 0xf8;
        if (right) b |= 0x1f;
      }
      g.push(b);
    }
    return Object.freeze(g);
  }

  GLYPHS[0xb3] = lineGlyph(true, true, false, false);
  GLYPHS[0xc4] = lineGlyph(false, false, true, true);
  GLYPHS[0xda] = lineGlyph(false, true, false, true);
  GLYPHS[0xbf] = lineGlyph(false, true, true, false);
  GLYPHS[0xc0] = lineGlyph(true, false, false, true);
  GLYPHS[0xd9] = lineGlyph(true, false, true, false);

  function patterned(even, odd) {
    const g = [];
    for (let r = 0; r < 16; r++) g.push(r % 2 === 0 ? even : odd);
    return Object.freeze(g);
  }

  function halves(top, bottom) {
    const g = [];
    for (let r = 0; r < 16; r++) g.push(r < 8 ? top : bottom);
    return Object.freeze(g);
  }

  GLYPHS[0xdb] = halves(0xff, 0xff);
  GLYPHS[0xdc] = halves(0x00, 0xff);
  GLYPHS[0xdf] = halves(0xff, 0x00);
  GLYPHS[0xb0] = patterned(0x11, 0x44);
  GLYPHS[0xb1] = patterned(0xaa, 0x55);
  GLYPHS[0xb2] = patterned(0xee, 0xbb);

  function hasGlyph(code) {
    return Object.prototype.hasOwnProperty.call(GLYPHS, code);
  }

  // ---- BUFFER ------------------------------------------------------------
  // An 80x25 grid of cells: a CP437 code (0-255) and an attribute byte each.

  function createBuffer() {
    const codes = new Uint8Array(COLS * ROWS);
    const attrs = new Uint8Array(COLS * ROWS);
    codes.fill(0x20);
    attrs.fill(0x07);
    return { cols: COLS, rows: ROWS, codes: codes, attrs: attrs };
  }

  function checkByte(n, name) {
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n > 255) {
      throw new RangeError(name + ' must be an integer from 0 to 255');
    }
  }

  function inside(b, x, y) {
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < b.cols && y < b.rows;
  }

  function put(b, x, y, code, at) {
    checkByte(code, 'code');
    checkByte(at, 'attr');
    if (!inside(b, x, y)) return;
    b.codes[y * b.cols + x] = code;
    b.attrs[y * b.cols + x] = at;
  }

  function get(b, x, y) {
    if (!inside(b, x, y)) return null;
    return { code: b.codes[y * b.cols + x], attr: b.attrs[y * b.cols + x] };
  }

  function fill(b, code, at) {
    checkByte(code, 'code');
    checkByte(at, 'attr');
    b.codes.fill(code);
    b.attrs.fill(at);
  }

  // Writes str from (x, y), clipped to the grid and never wrapped.
  // Returns the number of cells written.
  function text(b, x, y, str, at) {
    checkByte(at, 'attr');
    const s = String(str);
    for (let i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) > 255) throw new RangeError('character ' + i + ' is outside the 8-bit code page');
    }
    let written = 0;
    for (let i = 0; i < s.length; i++) {
      if (inside(b, x + i, y)) {
        put(b, x + i, y, s.charCodeAt(i), at);
        written++;
      }
    }
    return written;
  }

  // Single-line frame w x h cells with its top-left cell at (x, y); the
  // interior is not touched. Clipped to the grid.
  function box(b, x, y, w, h, at) {
    checkByte(at, 'attr');
    if (!Number.isInteger(w) || !Number.isInteger(h) || w < 2 || h < 2) {
      throw new RangeError('box needs integer width and height of at least 2');
    }
    const x2 = x + w - 1;
    const y2 = y + h - 1;
    for (let i = 1; i < w - 1; i++) {
      put(b, x + i, y, 0xc4, at);
      put(b, x + i, y2, 0xc4, at);
    }
    for (let j = 1; j < h - 1; j++) {
      put(b, x, y + j, 0xb3, at);
      put(b, x2, y + j, 0xb3, at);
    }
    put(b, x, y, 0xda, at);
    put(b, x2, y, 0xbf, at);
    put(b, x, y2, 0xc0, at);
    put(b, x2, y2, 0xd9, at);
  }

  // ---- RASTER ------------------------------------------------------------
  // Pure conversion of a buffer into RGBA pixels. Every pixel is exactly a
  // palette colour; each source pixel becomes a scale x scale block.

  function rasterize(b, scale) {
    if (typeof scale !== 'number' || !Number.isInteger(scale) || scale < 1) {
      throw new RangeError('scale must be an integer of at least 1');
    }
    const width = COLS * CELL_W * scale;
    const height = ROWS * CELL_H * scale;
    const data = new Uint8ClampedArray(width * height * 4);
    const blank = new Array(16).fill(0);
    for (let cy = 0; cy < ROWS; cy++) {
      for (let cx = 0; cx < COLS; cx++) {
        const i = cy * COLS + cx;
        const glyph = hasGlyph(b.codes[i]) ? GLYPHS[b.codes[i]] : blank;
        const fg = PALETTE[fgIndex(b.attrs[i])];
        const bg = PALETTE[bgIndex(b.attrs[i])];
        for (let gy = 0; gy < CELL_H; gy++) {
          const bits = glyph[gy];
          for (let sy = 0; sy < scale; sy++) {
            const py = (cy * CELL_H + gy) * scale + sy;
            for (let gx = 0; gx < CELL_W; gx++) {
              const rgb = (bits >> (7 - gx)) & 1 ? fg : bg;
              for (let sx = 0; sx < scale; sx++) {
                const o = (py * width + (cx * CELL_W + gx) * scale + sx) * 4;
                data[o] = rgb[0];
                data[o + 1] = rgb[1];
                data[o + 2] = rgb[2];
                data[o + 3] = 255;
              }
            }
          }
        }
      }
    }
    return { width: width, height: height, data: data };
  }

  // ---- SCREENS -----------------------------------------------------------
  // Screens are pure functions that return a fresh buffer.

  function centred(str) {
    return Math.floor((COLS - str.length) / 2);
  }

  function titleScreen() {
    const b = createBuffer();
    fill(b, 0x20, attr(7, 0));
    box(b, 1, 1, 78, 23, attr(11, 0));

    const title = 'M A Z E   A R C A D E';
    text(b, centred(title), 5, title, attr(14, 0));

    let bar = '';
    for (let i = 0; i < 5; i++) bar += String.fromCharCode(0xb0, 0xb1, 0xb2, 0xdb, 0xb2, 0xb1, 0xb0);
    text(b, centred(bar), 7, bar, attr(12, 0));

    const premise = 'DESTROY THE HIVES - OUTRUN THE HUNTERS';
    text(b, centred(premise), 10, premise, attr(10, 0));

    const keys = 'ARROWS MOVE   SPACE FIRES';
    text(b, centred(keys), 13, keys, attr(7, 0));

    const prompt = 'PRESS ENTER TO START';
    text(b, centred(prompt), 15, prompt, attr(15, 0));

    // All sixteen palette colours as solid two-cell swatches inside a frame.
    box(b, 23, 18, 34, 3, attr(8, 0));
    for (let c = 0; c < 16; c++) {
      put(b, 24 + c * 2, 19, 0xdb, attr(c, 0));
      put(b, 25 + c * 2, 19, 0xdb, attr(c, 0));
    }
    return b;
  }

  // A whole count shown on the game-over screen: a safe integer of at least min.
  function checkTally(v, name, min) {
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min) {
      throw new RangeError(name + ' must be a whole number of at least ' + min);
    }
  }

  // The screen shown when the game ends: { score, level } in decimal. A bad
  // argument throws a RangeError before anything is drawn.
  function gameOverScreen(result) {
    if (typeof result !== 'object' || result === null) throw new RangeError('result must be an object');
    checkTally(result.score, 'score', 0);
    checkTally(result.level, 'level', 1);
    const b = createBuffer();
    fill(b, 0x20, attr(7, 0));
    box(b, 1, 1, 78, 23, attr(11, 0));
    const lines = [
      [7, 'GAME OVER', 12],
      [11, 'SCORE ' + result.score, 14],
      [13, 'LEVEL ' + result.level, 10],
      [17, 'PRESS ENTER TO CONTINUE', 15],
    ];
    for (const [y, str, colour] of lines) text(b, centred(str), y, str, attr(colour, 0));
    return b;
  }

  // The screen shown while playing: the HUD on row 0 (score, lives, level)
  // and the playfield below it, drawn from the game state without changing it.
  // Only glyphs the font already has are used. A game that is not shaped like
  // a game state throws a RangeError before anything is drawn.
  function playingScreen(g) {
    if (typeof g !== 'object' || g === null) throw new RangeError('game must be an object');
    if (typeof g.level !== 'object' || g.level === null || !Array.isArray(g.level.rows)) throw new RangeError('game.level must have rows');
    if (typeof g.player !== 'object' || g.player === null) throw new RangeError('game.player must be an object');
    if (!Array.isArray(g.shots) || !Array.isArray(g.hunters) || !Array.isArray(g.hives)) throw new RangeError('game must have shots, hunters and hives');
    checkTally(g.score, 'score', 0);
    checkTally(g.lives, 'lives', 0);
    checkTally(g.level.number, 'level', 1);
    const b = createBuffer();
    fill(b, 0x20, attr(7, 0));
    text(b, 1, 0, 'SCORE ' + g.score, attr(14, 0));
    text(b, 30, 0, 'LIVES ' + g.lives, attr(10, 0));
    text(b, 60, 0, 'LEVEL ' + g.level.number, attr(11, 0));
    const ox = RULES.playfieldX;
    const oy = RULES.playfieldY;
    for (let y = 0; y < g.level.rows.length; y++) {
      for (let x = 0; x < g.level.rows[y].length; x++) {
        if (g.level.rows[y].charAt(x) === '#') put(b, ox + x, oy + y, 0xb1, attr(3, 0));
      }
    }
    g.shots.forEach(function (s) { put(b, ox + s.x, oy + s.y, 0x2e, attr(15, 0)); });
    g.hunters.forEach(function (h) { put(b, ox + h.x, oy + h.y, 0x58, attr(12, 0)); });
    g.hives.forEach(function (h) { put(b, ox + h.x, oy + h.y, 0x48, attr(13, 0)); });
    put(b, ox + g.player.x, oy + g.player.y, 0x4f, attr(14, 0));
    return b;
  }

  // The screen for the flow's mode: title, playing or game over.
  function screenFor(flow) {
    if (typeof flow !== 'object' || flow === null) throw new RangeError('flow must be an object');
    if (flow.mode === 'title') return titleScreen();
    if (flow.mode === 'playing') return playingScreen(flow.game);
    if (flow.mode === 'gameover') return gameOverScreen({ score: flow.game.score, level: flow.game.level.number });
    throw new RangeError('flow mode must be title, playing or gameover');
  }

  // ---- SIMULATION --------------------------------------------------------
  // Headless game logic: a seeded RNG, maze generation and player movement.
  // Everything between the two marker lines below is pure: plain data in,
  // plain data out, no page access, no clock, no unseeded randomness.
  // BEGIN SIMULATION

  // Every tunable number. docs/fidelity.md lists each key (test group
  // fidelity); the values are the owner-approved initial set (decisions D-5
  // D-6, D-7 and D-8) and may be retuned at playtest. Later stages add their
  // keys when their values are approved.
  const RULES = Object.freeze({
    playfieldW: 79,
    playfieldH: 23,
    playfieldX: 0,
    playfieldY: 1,
    tickHz: 30,
    playerMoveEvery: 3,
    playerStartX: 39,
    playerStartY: 11,
    initialFacing: 2,
    mazeBraidPercent: 50,
    mazeRoomCount: 6,
    mazeRoomMinSize: 3,
    mazeRoomMaxSize: 5,
    shotCap: 3,
    shotSpeed: 1,
    hiveCount: 3,
    hiveHits: 3,
    hiveMinStartDist: 20,
    hiveMinSpacing: 8,
    spawnEvery: 120,
    spawnJitter: 60,
    hunterCap: 12,
    hunterMoveEvery: 6,
    hunterWanderPercent: 10,
    startLives: 5,
    scoreHunter: 10,
    scoreHive: 100,
    respawnClearRadius: 6,
    hiveCountEvery: 2,
    hiveCountMax: 6,
    spawnEveryStep: 10,
    spawnEveryMin: 60,
    hunterCapStep: 1,
    hunterCapMax: 18,
    hunterMoveEveryLevels: 3,
    hunterMoveEveryMin: 4,
  });

  // The four level-sensitive numbers for level n (an integer of at least 1),
  // as a fresh plain object. Level 1 is the D-7 base set; each later level
  // adds hives, shortens the spawn interval and the hunter beat, and raises
  // the hunter cap, each to its limit. All four sit at their limits from level
  // 7 on, so levels 7 and up are alike.
  function difficulty(level) {
    if (typeof level !== 'number' || !Number.isInteger(level) || level < 1) {
      throw new RangeError('level must be an integer of at least 1');
    }
    const k = level - 1;
    return {
      hiveCount: Math.min(RULES.hiveCountMax, RULES.hiveCount + Math.floor(k / RULES.hiveCountEvery)),
      spawnEvery: Math.max(RULES.spawnEveryMin, RULES.spawnEvery - RULES.spawnEveryStep * k),
      hunterCap: Math.min(RULES.hunterCapMax, RULES.hunterCap + RULES.hunterCapStep * k),
      hunterMoveEvery: Math.max(RULES.hunterMoveEveryMin, RULES.hunterMoveEvery - Math.floor(k / RULES.hunterMoveEveryLevels)),
    };
  }

  // Eight directions, clockwise from north. A facing is an index into this.
  const DIRS = Object.freeze([
    Object.freeze({ dx: 0, dy: -1 }),
    Object.freeze({ dx: 1, dy: -1 }),
    Object.freeze({ dx: 1, dy: 0 }),
    Object.freeze({ dx: 1, dy: 1 }),
    Object.freeze({ dx: 0, dy: 1 }),
    Object.freeze({ dx: -1, dy: 1 }),
    Object.freeze({ dx: -1, dy: 0 }),
    Object.freeze({ dx: -1, dy: -1 }),
  ]);

  // -- seeded RNG: a 32-bit generator whose whole state is { s: uint32 } --

  function createRng(seed) {
    if (typeof seed !== 'number' || !Number.isInteger(seed)) {
      throw new RangeError('seed must be an integer');
    }
    return { s: seed >>> 0 };
  }

  // Next raw value, an integer from 0 to 4294967295.
  function rngNext(rng) {
    rng.s = (rng.s + 0x6d2b79f5) >>> 0;
    let t = rng.s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  }

  // An integer from 0 to n - 1. The bound is checked before the state moves.
  function rngInt(rng, n) {
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) {
      throw new RangeError('bound must be an integer of at least 1');
    }
    return rngNext(rng) % n;
  }

  // -- maze --

  const ORTHO = [[0, -1], [1, 0], [0, 1], [-1, 0]];

  function openCount(cells, w, x, y) {
    let n = 0;
    for (let d = 0; d < 4; d++) {
      if (cells[(y + ORTHO[d][1]) * w + x + ORTHO[d][0]] === 1) n++;
    }
    return n;
  }

  // Builds a bordered maze of '#' walls and '.' free cells from the rng.
  // Walls are only ever opened, and never on the border, so every step below
  // keeps the player's start cell connected to all free cells.
  function generateLevel(rng, number) {
    if (typeof number !== 'number' || !Number.isInteger(number) || number < 1) {
      throw new RangeError('level number must be an integer of at least 1');
    }
    const w = RULES.playfieldW;
    const h = RULES.playfieldH;
    const cells = new Uint8Array(w * h);
    const visited = new Uint8Array(w * h);
    const sx = RULES.playerStartX;
    const sy = RULES.playerStartY;

    // 1. Randomised depth-first carve over the odd-odd lattice cells.
    const stack = [sy * w + sx];
    cells[sy * w + sx] = 1;
    visited[sy * w + sx] = 1;
    while (stack.length > 0) {
      const at = stack[stack.length - 1];
      const x = at % w;
      const y = (at - x) / w;
      const options = [];
      for (let d = 0; d < 4; d++) {
        const nx = x + ORTHO[d][0] * 2;
        const ny = y + ORTHO[d][1] * 2;
        if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && visited[ny * w + nx] === 0) options.push(d);
      }
      if (options.length === 0) {
        stack.pop();
      } else {
        const d = options[rngInt(rng, options.length)];
        cells[(y + ORTHO[d][1]) * w + x + ORTHO[d][0]] = 1;
        const to = (y + ORTHO[d][1] * 2) * w + x + ORTHO[d][0] * 2;
        cells[to] = 1;
        visited[to] = 1;
        stack.push(to);
      }
    }

    // 2. Braid: a lattice dead end may open one more wall, which makes loops.
    for (let y = 1; y < h - 1; y += 2) {
      for (let x = 1; x < w - 1; x += 2) {
        if (openCount(cells, w, x, y) !== 1) continue;
        if (rngInt(rng, 100) >= RULES.mazeBraidPercent) continue;
        const options = [];
        for (let d = 0; d < 4; d++) {
          const nx = x + ORTHO[d][0] * 2;
          const ny = y + ORTHO[d][1] * 2;
          if (nx > 0 && ny > 0 && nx < w - 1 && ny < h - 1 && cells[(y + ORTHO[d][1]) * w + x + ORTHO[d][0]] === 0) options.push(d);
        }
        if (options.length === 0) continue;
        const d = options[rngInt(rng, options.length)];
        cells[(y + ORTHO[d][1]) * w + x + ORTHO[d][0]] = 1;
      }
    }

    // 3. Rooms: open rectangles with odd size and odd origin, so each covers
    // whole lattice cells and none touches the border.
    const smallest = RULES.mazeRoomMinSize % 2 === 1 ? RULES.mazeRoomMinSize : RULES.mazeRoomMinSize + 1;
    const sizeChoices = Math.floor((RULES.mazeRoomMaxSize - smallest) / 2) + 1;
    for (let r = 0; r < RULES.mazeRoomCount; r++) {
      const rw = smallest + 2 * rngInt(rng, sizeChoices);
      const rh = smallest + 2 * rngInt(rng, sizeChoices);
      const ox = 1 + 2 * rngInt(rng, Math.floor((w - 2 - rw) / 2) + 1);
      const oy = 1 + 2 * rngInt(rng, Math.floor((h - 2 - rh) / 2) + 1);
      for (let y = oy; y < oy + rh; y++) {
        for (let x = ox; x < ox + rw; x++) cells[y * w + x] = 1;
      }
    }

    const rows = [];
    for (let y = 0; y < h; y++) {
      let row = '';
      for (let x = 0; x < w; x++) row += cells[y * w + x] === 1 ? '.' : '#';
      rows.push(row);
    }
    return { number: number, w: w, h: h, rows: rows, start: { x: sx, y: sy } };
  }

  // -- movement --

  function isFree(level, x, y) {
    if (!Number.isInteger(x) || !Number.isInteger(y)) return false;
    if (x < 0 || y < 0 || x >= level.w || y >= level.h) return false;
    return level.rows[y].charAt(x) === '.';
  }

  // May a body on (x, y) step by (dx, dy), each -1, 0 or 1 and not both 0?
  // The destination must be free. A diagonal step also needs both orthogonal
  // neighbours free, so nothing cuts a corner.
  function canStep(level, x, y, dx, dy) {
    if (!isFree(level, x + dx, y + dy)) return false;
    if (dx !== 0 && dy !== 0) {
      if (!isFree(level, x + dx, y)) return false;
      if (!isFree(level, x, y + dy)) return false;
    }
    return true;
  }

  function facingOf(dx, dy) {
    for (let i = 0; i < 8; i++) {
      if (DIRS[i].dx === dx && DIRS[i].dy === dy) return i;
    }
    throw new RangeError('not a direction');
  }

  function axisOf(v, name) {
    if (v === undefined) return 0;
    if (v === -1 || v === 0 || v === 1) return v;
    throw new RangeError(name + ' must be -1, 0 or 1');
  }

  function flagOf(v, name) {
    if (v === undefined) return false;
    if (v === true || v === false) return v;
    throw new RangeError(name + ' must be true or false');
  }

  // An input is { dx, dy, fire }; a missing input or a missing field means 0
  // or false. fire must be a boolean.
  function readInput(input) {
    if (input === undefined) return { dx: 0, dy: 0, fire: false };
    if (typeof input !== 'object' || input === null) throw new RangeError('input must be an object');
    return { dx: axisOf(input.dx, 'dx'), dy: axisOf(input.dy, 'dy'), fire: flagOf(input.fire, 'fire') };
  }

  // A new game from a seed: level 1, the player on the start cell, nothing
  // else on the board yet. Hives are placed on request (placeHives) and make
  // the hunters; `contacts` counts hunters that have touched the player.
  // `score` and `lives` are the game's tally; `status` is 'play', 'clear' (the
  // last hive is gone) or 'over' (no lives left).
  function newGame(seed) {
    const rng = createRng(seed);
    const normalised = rng.s;
    const level = generateLevel(rng, 1);
    return {
      seed: normalised,
      rng: rng,
      tick: 0,
      level: level,
      player: { x: level.start.x, y: level.start.y, facing: RULES.initialFacing, moveWait: 0 },
      shots: [],
      hunters: [],
      hives: [],
      contacts: 0,
      score: 0,
      lives: RULES.startLives,
      status: 'play',
    };
  }

  // -- shots --

  // Index of the entry of `list` standing on (x, y), or -1.
  function indexAt(list, x, y) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].x === x && list[i].y === y) return i;
    }
    return -1;
  }

  // The shot a fire would make: it starts on the cell next to the player in
  // the facing direction, or null when that cell cannot be entered (a wall,
  // the border or a cut corner).
  function shotStart(state) {
    const p = state.player;
    const d = DIRS[p.facing];
    if (!canStep(state.level, p.x, p.y, d.dx, d.dy)) return null;
    return { x: p.x + d.dx, y: p.y + d.dy, facing: p.facing };
  }

  // Moves every shot except `held` one cell along its own facing. A shot
  // whose next cell cannot be entered is removed. Order is kept.
  function moveShots(state, held) {
    const shots = state.shots;
    let kept = 0;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      if (s !== held) {
        const d = DIRS[s.facing];
        if (!canStep(state.level, s.x, s.y, d.dx, d.dy)) continue;
        s.x += d.dx;
        s.y += d.dy;
      }
      shots[kept] = s;
      kept++;
    }
    shots.length = kept;
  }

  // Resolves every shot that stands on a hunter or a hive. All hits in one
  // call are simultaneous, so the order of the shots never matters: each such
  // shot is spent; a hunter is destroyed once however many shots reach it; a
  // hive loses one hit point per shot and goes when none is left. Returns how
  // many hunters and hives were destroyed. Nothing else is stored.
  function resolveShotHits(state) {
    const shots = state.shots;
    const dead = [];
    for (let i = 0; i < state.hunters.length; i++) dead.push(false);
    const damage = [];
    for (let i = 0; i < state.hives.length; i++) damage.push(0);
    let kept = 0;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      const h = indexAt(state.hunters, s.x, s.y);
      if (h >= 0) {
        dead[h] = true;
        continue;
      }
      const v = indexAt(state.hives, s.x, s.y);
      if (v >= 0) {
        damage[v] += 1;
        continue;
      }
      shots[kept] = s;
      kept++;
    }
    shots.length = kept;
    let hunters = 0;
    kept = 0;
    for (let i = 0; i < state.hunters.length; i++) {
      if (dead[i]) {
        hunters++;
        continue;
      }
      state.hunters[kept] = state.hunters[i];
      kept++;
    }
    state.hunters.length = kept;
    let hives = 0;
    kept = 0;
    for (let i = 0; i < state.hives.length; i++) {
      const hv = state.hives[i];
      hv.hp -= damage[i];
      if (hv.hp <= 0) {
        hives++;
        continue;
      }
      state.hives[kept] = hv;
      kept++;
    }
    state.hives.length = kept;
    return { hunters: hunters, hives: hives };
  }

  // Advances the shots by `cells` cells, one cell at a time, and resolves the
  // hits after every cell, so a faster shot cannot skip over a target. The
  // shot `held` (a shot fired this tick) stays where it is but is resolved
  // with the rest. Does not tick. Returns how many hunters and hives were
  // destroyed in all, and changes no score.
  function advanceShots(state, cells, held) {
    if (typeof cells !== 'number' || !Number.isInteger(cells) || cells < 0) {
      throw new RangeError('cells must be an integer of at least 0');
    }
    let hunters = 0;
    let hives = 0;
    for (let k = 0; k < cells; k++) {
      moveShots(state, held);
      const hit = resolveShotHits(state);
      hunters += hit.hunters;
      hives += hit.hives;
    }
    return { hunters: hunters, hives: hives };
  }

  // -- hives --

  // 1 for every cell that holds a hive, row-major over the level.
  function hiveMask(state) {
    const mask = new Uint8Array(state.level.w * state.level.h);
    for (let i = 0; i < state.hives.length; i++) {
      mask[state.hives[i].y * state.level.w + state.hives[i].x] = 1;
    }
    return mask;
  }

  // How many cells the player can reach from the level start by its own step
  // rule when the cells marked in `blocked` cannot be entered.
  function reachCount(level, blocked) {
    const w = level.w;
    const seen = new Uint8Array(w * level.h);
    const queue = [level.start.y * w + level.start.x];
    seen[queue[0]] = 1;
    for (let head = 0; head < queue.length; head++) {
      const x = queue[head] % w;
      const y = (queue[head] - x) / w;
      for (let d = 0; d < 8; d++) {
        if (!canStep(level, x, y, DIRS[d].dx, DIRS[d].dy)) continue;
        const to = (y + DIRS[d].dy) * w + x + DIRS[d].dx;
        if (seen[to] === 1 || blocked[to] === 1) continue;
        seen[to] = 1;
        queue.push(to);
      }
    }
    return queue.length;
  }

  // Would a hive on (cx, cy), next to the hives already placed, cut any free
  // cell off from the level start?
  function cutsLevel(state, cx, cy) {
    const level = state.level;
    const w = level.w;
    const blocked = hiveMask(state);
    blocked[cy * w + cx] = 1;
    let open = 0;
    for (let i = 0; i < blocked.length; i++) {
      if (blocked[i] === 0 && isFree(level, i % w, (i - (i % w)) / w)) open++;
    }
    return reachCount(level, blocked) < open;
  }

  // Free cells, in row-major order, where a new hive may stand: not on the
  // player, a hunter or a shot, far enough from the start and from every
  // hive already placed. Chebyshev distance, so a diagonal counts as one.
  function hiveCandidates(state) {
    const level = state.level;
    const p = state.player;
    const out = [];
    for (let y = 0; y < level.h; y++) {
      for (let x = 0; x < level.w; x++) {
        if (!isFree(level, x, y)) continue;
        if (x === p.x && y === p.y) continue;
        if (indexAt(state.hunters, x, y) >= 0 || indexAt(state.shots, x, y) >= 0) continue;
        if (Math.max(Math.abs(x - level.start.x), Math.abs(y - level.start.y)) < RULES.hiveMinStartDist) continue;
        let apart = true;
        for (let i = 0; i < state.hives.length; i++) {
          if (Math.max(Math.abs(x - state.hives[i].x), Math.abs(y - state.hives[i].y)) < RULES.hiveMinSpacing) {
            apart = false;
            break;
          }
        }
        if (apart) out.push({ x: x, y: y });
      }
    }
    return out;
  }

  // Appends up to `count` hives to state.hives and returns how many it placed.
  // Each hive takes one random candidate; a candidate that would cut the level
  // is dropped and another is drawn. When no candidate is left it stops, so a
  // request with too little room places fewer. A bad count throws first.
  function placeHives(state, count) {
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0) {
      throw new RangeError('count must be an integer of at least 0');
    }
    let placed = 0;
    for (let n = 0; n < count; n++) {
      const candidates = hiveCandidates(state);
      let found = null;
      while (found === null && candidates.length > 0) {
        const i = rngInt(state.rng, candidates.length);
        const c = candidates[i];
        candidates.splice(i, 1);
        if (!cutsLevel(state, c.x, c.y)) found = c;
      }
      if (found === null) break;
      const wait = difficulty(state.level.number).spawnEvery - 1 + rngInt(state.rng, RULES.spawnJitter + 1);
      state.hives.push({ x: found.x, y: found.y, hp: RULES.hiveHits, wait: wait });
      placed++;
    }
    return placed;
  }

  // -- hunters --

  // The player's step rule with hives solid: canStep, and no hive on the
  // destination or, for a diagonal step, on either orthogonal support cell, so
  // a hive closes a corner as a wall does. `solid` is a hiveMask.
  function hiveStepOpen(level, solid, x, y, dx, dy) {
    if (!canStep(level, x, y, dx, dy)) return false;
    const w = level.w;
    if (solid[(y + dy) * w + x + dx] === 1) return false;
    if (dx !== 0 && dy !== 0 && (solid[y * w + x + dx] === 1 || solid[(y + dy) * w + x] === 1)) return false;
    return true;
  }

  // Steps from every cell to the player's cell, as a table over the level
  // (row-major): -1 where there is no path. Cells are linked by the player's
  // step rule with hives solid (hiveStepOpen). It is local to one call and
  // never stored.
  function playerDistances(state, solid) {
    const level = state.level;
    const w = level.w;
    const dist = new Int32Array(w * level.h).fill(-1);
    const queue = [state.player.y * w + state.player.x];
    dist[queue[0]] = 0;
    for (let head = 0; head < queue.length; head++) {
      const x = queue[head] % w;
      const y = (queue[head] - x) / w;
      for (let d = 0; d < 8; d++) {
        if (!hiveStepOpen(level, solid, x, y, DIRS[d].dx, DIRS[d].dy)) continue;
        const to = (y + DIRS[d].dy) * w + x + DIRS[d].dx;
        if (dist[to] >= 0) continue;
        dist[to] = dist[queue[head]] + 1;
        queue.push(to);
      }
    }
    return dist;
  }

  // May the hunter h step in direction d: by the step rule with hives solid
  // (hiveStepOpen, `solid` a hiveMask), and onto no other hunter?
  function hunterCanGo(state, solid, h, d) {
    if (!hiveStepOpen(state.level, solid, h.x, h.y, DIRS[d].dx, DIRS[d].dy)) return false;
    return indexAt(state.hunters, h.x + DIRS[d].dx, h.y + DIRS[d].dy) < 0;
  }

  // One hunter beat: every hunter, in array order and against live positions,
  // takes at most one step. A hunter on the player's cell, or with no path to
  // the player, stays and draws nothing. Otherwise it draws a roll from 0 to
  // 99: below wanderPercent it takes a random legal step (one more draw when
  // there is a legal cell), else the first direction, in DIRS order, that is
  // one step nearer the player and not held by a hunter. Returns how many
  // hunters moved.
  function moveHunters(state, wanderPercent) {
    if (typeof wanderPercent !== 'number' || !Number.isInteger(wanderPercent) || wanderPercent < 0 || wanderPercent > 100) {
      throw new RangeError('wanderPercent must be an integer from 0 to 100');
    }
    const hunters = state.hunters;
    if (hunters.length === 0) return 0;
    const w = state.level.w;
    const p = state.player;
    const solid = hiveMask(state);
    const dist = playerDistances(state, solid);
    let moved = 0;
    for (let i = 0; i < hunters.length; i++) {
      const hu = hunters[i];
      if (hu.x === p.x && hu.y === p.y) continue;
      const here = dist[hu.y * w + hu.x];
      if (here < 0) continue;
      let to = -1;
      if (rngInt(state.rng, 100) < wanderPercent) {
        const legal = [];
        for (let d = 0; d < 8; d++) {
          if (hunterCanGo(state, solid, hu, d)) legal.push(d);
        }
        if (legal.length > 0) to = legal[rngInt(state.rng, legal.length)];
      } else {
        for (let d = 0; d < 8 && to < 0; d++) {
          if (hunterCanGo(state, solid, hu, d) && dist[(hu.y + DIRS[d].dy) * w + hu.x + DIRS[d].dx] === here - 1) to = d;
        }
      }
      if (to >= 0) {
        hu.x += DIRS[to].dx;
        hu.y += DIRS[to].dy;
        moved++;
      }
    }
    return moved;
  }

  // Every hunter on the player's cell is a contact: it is removed and
  // state.contacts rises by one for it. Returns how many were found. step
  // applies the life cost of a contact once, from this count.
  function resolveContact(state) {
    const p = state.player;
    let kept = 0;
    let touched = 0;
    for (let i = 0; i < state.hunters.length; i++) {
      const hu = state.hunters[i];
      if (hu.x === p.x && hu.y === p.y) {
        touched++;
        continue;
      }
      state.hunters[kept] = hu;
      kept++;
    }
    state.hunters.length = kept;
    state.contacts += touched;
    return touched;
  }

  // The player's new life: back on the level start cell, facing initialFacing
  // with the move timer clear, and every hunter within respawnClearRadius
  // (Chebyshev) of the start removed, array order kept. Shots, hives, hive
  // timers, score and the RNG are left alone. Removed hunters are not kills.
  function respawn(state) {
    const start = state.level.start;
    const p = state.player;
    p.x = start.x;
    p.y = start.y;
    p.facing = RULES.initialFacing;
    p.moveWait = 0;
    let kept = 0;
    for (let i = 0; i < state.hunters.length; i++) {
      const hu = state.hunters[i];
      if (Math.max(Math.abs(hu.x - start.x), Math.abs(hu.y - start.y)) <= RULES.respawnClearRadius) continue;
      state.hunters[kept] = hu;
      kept++;
    }
    state.hunters.length = kept;
  }

  // -- spawning --

  // One spawn visit of every hive, in array order. limits is
  // { cap, every, jitter }, all integers. A hive whose wait is above 0 counts
  // it down by one. A hive whose wait is 0 makes an attempt: when fewer than
  // cap hunters are alive it picks, with one draw, among the cells next to it
  // that it could step to and that hold no hive, hunter, shot or the player,
  // and a hunter appears there; then, made or not, its wait becomes
  // every - 1 plus a draw from 0 to jitter. A hive without a numeric wait is
  // inert. Returns how many hunters were made. A bad limit throws first.
  function spawnHunters(state, limits) {
    if (typeof limits !== 'object' || limits === null) throw new RangeError('limits must be an object');
    if (!Number.isInteger(limits.cap) || limits.cap < 0) throw new RangeError('cap must be an integer of at least 0');
    if (!Number.isInteger(limits.every) || limits.every < 1) throw new RangeError('every must be an integer of at least 1');
    if (!Number.isInteger(limits.jitter) || limits.jitter < 0) throw new RangeError('jitter must be an integer of at least 0');
    const p = state.player;
    let made = 0;
    for (let i = 0; i < state.hives.length; i++) {
      const hv = state.hives[i];
      if (typeof hv.wait !== 'number') continue;
      if (hv.wait > 0) {
        hv.wait -= 1;
        continue;
      }
      if (state.hunters.length < limits.cap) {
        const open = [];
        for (let d = 0; d < 8; d++) {
          const nx = hv.x + DIRS[d].dx;
          const ny = hv.y + DIRS[d].dy;
          if (!canStep(state.level, hv.x, hv.y, DIRS[d].dx, DIRS[d].dy)) continue;
          if (nx === p.x && ny === p.y) continue;
          if (indexAt(state.hives, nx, ny) >= 0 || indexAt(state.hunters, nx, ny) >= 0 || indexAt(state.shots, nx, ny) >= 0) continue;
          open.push(d);
        }
        if (open.length > 0) {
          const d = open[rngInt(state.rng, open.length)];
          state.hunters.push({ x: hv.x + DIRS[d].dx, y: hv.y + DIRS[d].dy });
          made++;
        }
      }
      hv.wait = limits.every - 1 + rngInt(state.rng, limits.jitter + 1);
    }
    return made;
  }

  // Exactly one tick, in place. A bad input throws before anything changes.
  // A refused move (wall, corner, edge) leaves everything but the tick as it
  // was, and does not start the move timer. A refused fire (shot cap, start
  // cell not enterable) does the same. A hive is solid to the player, like a
  // wall, and a diagonal step past one cuts its corner. Order: move, fire, shots move, hits resolve, hunters move (only on
  // a beat tick), hits resolve again, score, contact, hives spawn, level clear. Each hunter
  // or hive a shot destroys adds scoreHunter or scoreHive to the score, once.
  // Each contact costs one life (never below 0): with lives left the player
  // respawns, at zero the status becomes 'over', nothing respawns and no hive
  // spawns that tick. A state whose status is 'over' only counts the tick,
  // after its input is checked. A tick that destroys the last hive of a 'play'
  // state sets the status to 'clear' and changes nothing else; nextLevel moves on.
  // The level number sets the hunter beat, the hunter cap and the spawn interval.
  function step(state, input) {
    const move = readInput(input);
    const level = difficulty(state.level.number);
    if (state.status === 'over') {
      state.tick += 1;
      return state;
    }
    const p = state.player;
    if (p.moveWait > 0) {
      p.moveWait -= 1;
    } else if ((move.dx !== 0 || move.dy !== 0) && hiveStepOpen(state.level, hiveMask(state), p.x, p.y, move.dx, move.dy)) {
      p.x += move.dx;
      p.y += move.dy;
      p.facing = facingOf(move.dx, move.dy);
      p.moveWait = RULES.playerMoveEvery - 1;
    }
    let fresh = null;
    if (move.fire && state.shots.length < RULES.shotCap) fresh = shotStart(state);
    if (fresh !== null) state.shots.push(fresh);
    const first = advanceShots(state, RULES.shotSpeed, fresh);
    if ((state.tick + 1) % level.hunterMoveEvery === 0) moveHunters(state, RULES.hunterWanderPercent);
    const second = resolveShotHits(state);
    state.score += (first.hunters + second.hunters) * RULES.scoreHunter + (first.hives + second.hives) * RULES.scoreHive;
    const touched = resolveContact(state);
    if (touched > 0) {
      state.lives = Math.max(0, state.lives - touched);
      if (state.lives > 0) respawn(state);
      else state.status = 'over';
    }
    if (state.status !== 'over') spawnHunters(state, { cap: level.hunterCap, every: level.spawnEvery, jitter: RULES.spawnJitter });
    if (first.hives + second.hives > 0 && state.hives.length === 0 && state.status === 'play') state.status = 'clear';
    state.tick += 1;
    return state;
  }

  // Puts the hives of the level now in state.level: difficulty(number).hiveCount
  // of them, or fewer when the level has no room. Returns how many were placed.
  // A level that got none is already won, so the status becomes 'clear' and the
  // flow moves on instead of stalling.
  function beginLevel(state) {
    const placed = placeHives(state, difficulty(state.level.number).hiveCount);
    if (placed === 0) state.status = 'clear';
    return placed;
  }

  // The step after a clear: a new maze from the running RNG (no reseed), the
  // player back on its start, shots, hunters and hives replaced, then the
  // hives of the new level. Score, lives, contacts, tick and seed carry over.
  // Anything but a 'clear' state throws a RangeError and is left untouched.
  function nextLevel(state) {
    if (state.status !== 'clear') throw new RangeError("nextLevel needs a state whose status is 'clear'");
    const number = state.level.number + 1;
    difficulty(number);
    const level = generateLevel(state.rng, number);
    state.level = level;
    state.player = { x: level.start.x, y: level.start.y, facing: RULES.initialFacing, moveWait: 0 };
    state.shots = [];
    state.hunters = [];
    state.hives = [];
    state.status = 'play';
    beginLevel(state);
    return state;
  }

  // -- flow: title, playing, game over, title --

  // A flow is plain data: { mode: 'title' | 'playing' | 'gameover', game, rng }.
  // game is null on the title. rng makes the seed of each new game, so one
  // seed fixes a whole run of games.
  function createFlow(seed) {
    return { mode: 'title', game: null, rng: createRng(seed) };
  }

  // One flow step, in place. The input is { enter, dx, dy, fire }; enter means
  // pressed in this step (finding the key edge is the caller's job). A bad
  // input or a corrupt mode throws a RangeError before anything changes.
  // title: enter starts a new game (no tick runs); anything else does nothing.
  // playing: exactly one step of the game, enter ignored; then game over moves
  // to 'gameover' and a cleared level starts the next one. gameover: enter
  // returns to the title and drops the game; anything else does nothing.
  function flowStep(flow, input) {
    const move = readInput(input);
    const enter = input === undefined ? false : flagOf(input.enter, 'enter');
    if (flow.mode === 'title') {
      if (!enter) return flow;
      const game = newGame(rngNext(flow.rng));
      beginLevel(game);
      flow.game = game;
      flow.mode = 'playing';
    } else if (flow.mode === 'playing') {
      step(flow.game, { dx: move.dx, dy: move.dy, fire: move.fire });
      if (flow.game.status === 'over') flow.mode = 'gameover';
      else if (flow.game.status === 'clear') nextLevel(flow.game);
    } else if (flow.mode === 'gameover') {
      if (enter) {
        flow.game = null;
        flow.mode = 'title';
      }
    } else {
      throw new RangeError('flow mode must be title, playing or gameover');
    }
    return flow;
  }

  // END SIMULATION

  // ---- INPUT -------------------------------------------------------------
  // Pure key handling: events in, plain data out. No page access. Held keys
  // are kept as a set and sampled once per tick (CTL-5); Enter is a press edge
  // (CTL-6), so a held Enter cannot skip the game-over screen.

  // Direction contributed by each mapped key (CTL-1, CTL-2). Space and Enter
  // are mapped too but carry no direction.
  const KEY_VECTORS = Object.freeze({
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
    q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
  });

  // The mapped name of a key event, or null for any key the game ignores.
  function keyName(event) {
    if (typeof event !== 'object' || event === null) return null;
    const k = event.key;
    if (typeof k !== 'string') return null;
    if (k === ' ' || k === 'Spacebar') return 'Space';
    if (k === 'Enter') return 'Enter';
    if (Object.prototype.hasOwnProperty.call(KEY_VECTORS, k)) return k;
    if (k.length === 1 && Object.prototype.hasOwnProperty.call(KEY_VECTORS, k.toLowerCase())) return k.toLowerCase();
    return null;
  }

  // The keys held now and whether an Enter press is waiting to be sampled.
  function createKeys() {
    return { held: {}, edge: false };
  }

  // A key went down. Returns true when the key is one the game maps (the page
  // should then stop its default action). A key with ctrl, meta or alt held is
  // left to the browser. Enter makes an edge only when it was not already
  // held, so auto-repeat adds none.
  function pressKey(keys, event) {
    const name = keyName(event);
    if (name === null || event.ctrlKey === true || event.metaKey === true || event.altKey === true) return false;
    if (name === 'Enter' && keys.held.Enter !== true) keys.edge = true;
    keys.held[name] = true;
    return true;
  }

  // A key went up. Returns true when the key is mapped.
  function releaseKey(keys, event) {
    const name = keyName(event);
    if (name === null) return false;
    delete keys.held[name];
    return true;
  }

  // Forget every held key and any waiting Enter press (the window lost focus).
  function releaseAll(keys) {
    keys.held = {};
    keys.edge = false;
  }

  // One tick's input in the flow's shape { enter, dx, dy, fire }. The held
  // directions add up and each axis is clamped, so two arrows make a diagonal
  // and opposite keys cancel. A waiting Enter press is reported once and cleared.
  function sampleInput(keys) {
    let dx = 0;
    let dy = 0;
    for (const name of Object.keys(KEY_VECTORS)) {
      if (keys.held[name] === true) {
        dx += KEY_VECTORS[name][0];
        dy += KEY_VECTORS[name][1];
      }
    }
    const enter = keys.edge;
    keys.edge = false;
    return { enter: enter, dx: Math.max(-1, Math.min(1, dx)), dy: Math.max(-1, Math.min(1, dy)), fire: keys.held.Space === true };
  }

  // ---- LOOP --------------------------------------------------------------
  // A fixed-tick accumulator. The clock is an argument (milliseconds from any
  // monotonic source), so tests drive it with plain numbers. Time is counted
  // in millisecond-hertz: one tick is 1000 units, so tickHz ticks fit exactly
  // in 1000 ms and no rounding drifts.

  // maxCatchUp: the most ticks one advance may run. A longer gap (a hidden
  // tab, a stalled frame) drops the backlog instead of racing to catch up.
  const LOOP = Object.freeze({ maxCatchUp: 5 });

  function createLoop() {
    return { last: null, acc: 0 };
  }

  // Moves the loop to time `now` and calls onTick once for each whole tick
  // that is due, up to LOOP.maxCatchUp. The first call only sets the
  // baseline. A clock that goes backwards becomes the new baseline and runs
  // nothing. Returns how many ticks ran. A bad argument throws a RangeError
  // before anything changes.
  function advanceLoop(loop, now, onTick) {
    if (typeof now !== 'number' || !Number.isFinite(now)) throw new RangeError('now must be a finite number');
    if (typeof onTick !== 'function') throw new RangeError('onTick must be a function');
    if (loop.last === null) {
      loop.last = now;
      return 0;
    }
    const elapsed = now - loop.last;
    loop.last = now;
    if (elapsed <= 0) return 0;
    const total = loop.acc + elapsed * RULES.tickHz;
    if (!Number.isFinite(total)) {
      // The scaled gap overflowed: it is still a long pause, so run the cap
      // and drop the whole backlog, keeping the accumulator finite.
      loop.acc = 0;
      for (let i = 0; i < LOOP.maxCatchUp; i++) onTick();
      return LOOP.maxCatchUp;
    }
    loop.acc = total;
    let due = Math.floor(loop.acc / 1000);
    if (due > LOOP.maxCatchUp) {
      due = LOOP.maxCatchUp;
      loop.acc = loop.acc % 1000;
    } else {
      loop.acc -= due * 1000;
    }
    for (let i = 0; i < due; i++) onTick();
    return due;
  }

  // ---- BROWSER -----------------------------------------------------------
  // Everything that touches the page lives here and takes its environment as
  // an argument, so Node tests can drive it with plain objects.

  // Largest integer scale (in device pixels) at which the 640x400 frame fits.
  function fitScale(viewW, viewH, dpr) {
    const ratio = dpr > 0 ? dpr : 1;
    const s = Math.floor(Math.min((viewW * ratio) / (COLS * CELL_W), (viewH * ratio) / (ROWS * CELL_H)));
    return s >= 1 ? s : 1;
  }

  function paint(ctx, frame, ImageDataCtor) {
    ctx.putImageData(new ImageDataCtor(frame.data, frame.width, frame.height), 0, 0);
  }

  function sameBuffer(a, b) {
    for (let i = 0; i < a.codes.length; i++) {
      if (a.codes[i] !== b.codes[i] || a.attrs[i] !== b.attrs[i]) return false;
    }
    return true;
  }

  // Starts the page: the canvas, the title screen, the key listeners and, when
  // the window can animate, the fixed-tick loop that runs the flow. opts.seed
  // seeds the run; without it the clock does (the only clock use outside the
  // loop's injected time). Returns the live { flow, keys, loop } for tests.
  function boot(win, opts) {
    const doc = win.document;
    const host = doc.getElementById('screen') || doc.body;
    const canvas = doc.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas is not available');
    const options = opts || {};
    const flow = createFlow(Number.isInteger(options.seed) ? options.seed : Date.now());
    const keys = createKeys();
    const loop = createLoop();
    let buffer = screenFor(flow);

    function draw() {
      const dpr = win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
      const frame = rasterize(buffer, fitScale(win.innerWidth, win.innerHeight, dpr));
      canvas.width = frame.width;
      canvas.height = frame.height;
      canvas.style.width = frame.width / dpr + 'px';
      canvas.style.height = frame.height / dpr + 'px';
      ctx.imageSmoothingEnabled = false;
      paint(ctx, frame, win.ImageData);
    }

    function show(next) {
      if (sameBuffer(buffer, next)) return;
      buffer = next;
      draw();
    }

    function tick() {
      flowStep(flow, sampleInput(keys));
    }

    function frame(now) {
      if (advanceLoop(loop, now, tick) > 0) show(screenFor(flow));
      win.requestAnimationFrame(frame);
    }

    host.appendChild(canvas);
    draw();
    win.addEventListener('resize', draw);
    win.addEventListener('keydown', function (event) {
      if (pressKey(keys, event) && typeof event.preventDefault === 'function') event.preventDefault();
    });
    win.addEventListener('keyup', function (event) {
      releaseKey(keys, event);
    });
    win.addEventListener('blur', function () {
      releaseAll(keys);
    });
    if (typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(frame);
    return { flow: flow, keys: keys, loop: loop };
  }

  function start(win) {
    if (win.document.readyState === 'loading') {
      win.document.addEventListener('DOMContentLoaded', function () { boot(win); });
    } else {
      boot(win);
    }
  }

  const api = {
    PALETTE: PALETTE, COLS: COLS, ROWS: ROWS, CELL_W: CELL_W, CELL_H: CELL_H,
    attr: attr, fgIndex: fgIndex, bgIndex: bgIndex,
    GLYPHS: GLYPHS, hasGlyph: hasGlyph,
    createBuffer: createBuffer, put: put, get: get, fill: fill, text: text, box: box,
    rasterize: rasterize, titleScreen: titleScreen, gameOverScreen: gameOverScreen,
    fitScale: fitScale, paint: paint, boot: boot,
    RULES: RULES, DIRS: DIRS,
    difficulty: difficulty,
    createRng: createRng, rngNext: rngNext, rngInt: rngInt,
    generateLevel: generateLevel, isFree: isFree, canStep: canStep,
    newGame: newGame, step: step, advanceShots: advanceShots, resolveShotHits: resolveShotHits,
    placeHives: placeHives, moveHunters: moveHunters, resolveContact: resolveContact,
    spawnHunters: spawnHunters, beginLevel: beginLevel, nextLevel: nextLevel,
    createFlow: createFlow, flowStep: flowStep,
    keyName: keyName, createKeys: createKeys, pressKey: pressKey, releaseKey: releaseKey,
    releaseAll: releaseAll, sampleInput: sampleInput,
    LOOP: LOOP, createLoop: createLoop, advanceLoop: advanceLoop,
    playingScreen: playingScreen, screenFor: screenFor,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MazeArcade = api;
    if (root.document) start(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
