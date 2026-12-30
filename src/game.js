/*
 * Kipes: a text-mode maze shooter with a scrolling playfield. From
 * v0.2.1 the view glides between its whole-cell positions in whole device
 * pixels (SCROLL SMOOTH, the default); SCROLL STEP is v0.2.0's jump.
 *
 * One classic script. It works as a plain <script> in the browser (exposes
 * the global MazeArcade and starts itself) and under Node (CommonJS export).
 * Sections: PALETTE, FONT, BUFFER, RASTER, SCREENS, SIMULATION, INPUT, SOUND,
 * STORE, LOOP, BROWSER. The simulation is headless: a seeded RNG, a generated
 * maze of wide rooms, player movement, shots, hives that spawn hunters with
 * moods, lives, score, levels, and the flow of title, settings, scores, about, playing,
 * paused, initials entry and game over. INPUT turns key events into the
 * flow's input, SOUND holds the square-wave effect tables, STORE the text
 * formats of the saved settings and score table, LOOP is a fixed-tick
 * accumulator with an injected clock, and BROWSER wires them to the page.
 */
(function (root) {
  'use strict';

  const VERSION = '0.6.0';

  // ---- PALETTE -----------------------------------------------------------
  // The 16 standard DOS/VGA colours. An attribute byte is bg << 4 | fg;
  // all 16 background colours are usable (blink is not emulated).

  // COLS x ROWS is the menu grid and the default buffer size. The playing
  // view may be any size from MIN_COLS x MIN_ROWS to MAX_COLS x MAX_ROWS.
  const COLS = 80;
  const ROWS = 25;
  const CELL_W = 8;
  const CELL_H = 16;
  const MIN_COLS = 40;
  const MIN_ROWS = 12;
  const MAX_COLS = 400;
  const MAX_ROWS = 200;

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
  drawn(','.charCodeAt(0), 11, '..###../..###../...##../..##...');
  drawn(':'.charCodeAt(0), 5, '..###../..###../......./......./......./..###../..###..');
  drawn('='.charCodeAt(0), 5, '.#####./.#####./......./......./.#####./.#####.');
  drawn('+'.charCodeAt(0), 5, '...##.../...##.../.######./.######./...##.../...##...');
  drawn('!'.charCodeAt(0), 3, '...##.../...##.../...##.../...##.../...##.../...##.../...##.../......../...##.../...##...');
  drawn('_'.charCodeAt(0), 13, '#######/#######');
  drawn('/'.charCodeAt(0), 3, '......#/.....##/.....#./....##./....#../...##../...#.../..##.../..#..../.##....');

  // Arrows and pointers: 0x18 up, 0x19 down, 0x1a right, 0x1b left, 0x10 and
  // 0x11 the solid right and left pointers of menus.
  drawn(0x18, 3, '...##.../..####../.######./...##.../...##.../...##.../...##.../...##.../...##.../...##...');
  drawn(0x19, 3, '...##.../...##.../...##.../...##.../...##.../...##.../...##.../.######./..####../...##...');
  drawn(0x1a, 5, '.....#../.....##./########/########/.....##./.....#..');
  drawn(0x1b, 5, '..#...../.##...../########/########/.##...../..#.....');
  drawn(0x10, 4, '#....../###..../#####../#######/#######/#####../###..../#......');
  drawn(0x11, 4, '......#/....###/..#####/#######/#######/..#####/....###/......#');

  // Faces, one cell each, rows 3-12. 0x01 is the open face of a calm hunter
  // and 0x02 the solid face of the player, as in the code page. The codes
  // 0x80-0x83 hold accented letters in the code page; the game prints none,
  // so they carry the other expressions: 0x80 eyes shut (a blink), 0x81
  // angry, 0x82 scared, 0x83 a wide grin.
  const FACE = Object.freeze({ calm: 0x01, player: 0x02, blink: 0x80, angry: 0x81, scared: 0x82, grin: 0x83 });
  drawn(FACE.calm, 3, '..####../.#....#./#.#..#.#/#.#..#.#/#......#/#.#..#.#/#..##..#/#......#/.#....#./..####..');
  drawn(FACE.blink, 3, '..####../.#....#./#......#/#.#..#.#/#......#/#.#..#.#/#..##..#/#......#/.#....#./..####..');
  drawn(FACE.angry, 3, '..####../.#....#./##....##/#.#..#.#/#.#..#.#/#......#/#..##..#/#.#..#.#/.#....#./..####..');
  drawn(FACE.scared, 3, '..####../.#....#./#.#..#.#/#.#..#.#/#......#/#..##..#/#.#..#.#/#..##..#/.#....#./..####..');
  drawn(FACE.grin, 3, '..####../.#....#./#.#..#.#/#.#..#.#/#......#/#.####.#/#.#..#.#/#..##..#/.#....#./..####..');
  // A shooter wears the same expressions on a square head under a solid
  // two-row helmet (codes 0x84-0x88, free in the code page like 0x80-0x83).
  const SHOOTER_FACE = Object.freeze({ calm: 0x84, blink: 0x85, angry: 0x86, scared: 0x87, grin: 0x88 });
  drawn(SHOOTER_FACE.calm, 3, '########/########/#.#..#.#/#.#..#.#/#......#/#.#..#.#/#..##..#/#......#/#......#/########');
  drawn(SHOOTER_FACE.blink, 3, '########/########/#......#/#.#..#.#/#......#/#.#..#.#/#..##..#/#......#/#......#/########');
  drawn(SHOOTER_FACE.angry, 3, '########/########/##....##/#.#..#.#/#.#..#.#/#......#/#..##..#/#.#..#.#/#......#/########');
  drawn(SHOOTER_FACE.scared, 3, '########/########/#.#..#.#/#.#..#.#/#......#/#..##..#/#.#..#.#/#..##..#/#......#/########');
  drawn(SHOOTER_FACE.grin, 3, '########/########/#.#..#.#/#.#..#.#/#......#/#.####.#/#.#..#.#/#..##..#/#......#/########');
  drawn(FACE.player, 3, '..####../.######./########/##.##.##/##.##.##/########/##.##.##/###..###/.######./..####..');

  // 0x04 is the diamond of a shooter's projectile (rows 5-10).
  drawn(0x04, 5, '...##.../..####../.######./.######./..####../...##...');

  // 0x0f is the power-up's flare.
  drawn(0x0f, 3, '...##.../#..##..#/.#.##.#./..####../########/########/..####../.#.##.#./#..##..#/...##...');

  // 0x07 and 0x09 are the wave front's alternating disc and ring.
  drawn(0x07, 5, '..####../.######./.######./.######./.######./..####..');
  drawn(0x09, 5, '..####../.##..##./.#....#./.#....#./.##..##./..####..');

  // 0xf9 is the small centred dot of a shot; 0xfe the square of a lone wall post.
  drawn(0xf9, 7, '...##.../...##...');
  // The mouse aim marker points the aimed way with |, -, / and \ (D-16).
  drawn('|'.charCodeAt(0), 3, '...##.../...##.../...##.../...##.../...##.../...##.../...##.../...##.../...##.../...##...');
  drawn('\\'.charCodeAt(0), 3, '#....../##...../.#...../.##..../..#..../..##.../...#.../...##../....#../....##.');
  drawn(0xfe, 6, '..####../..####../..####../..####..');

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
  GLYPHS[0xc3] = lineGlyph(true, true, false, true);
  GLYPHS[0xb4] = lineGlyph(true, true, true, false);
  GLYPHS[0xc2] = lineGlyph(false, true, true, true);
  GLYPHS[0xc1] = lineGlyph(true, false, true, true);
  GLYPHS[0xc5] = lineGlyph(true, true, true, true);

  // The line piece of a wall cell from which of its four neighbours are
  // walls, indexed by up | down << 1 | left << 2 | right << 3.
  const WALL_CODES = Object.freeze([
    0xfe, 0xb3, 0xb3, 0xb3, 0xc4, 0xd9, 0xbf, 0xb4,
    0xc4, 0xc0, 0xda, 0xc3, 0xc4, 0xc1, 0xc2, 0xc5,
  ]);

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
  // A grid of cells: a CP437 code (0-255) and an attribute byte each. The
  // default is the 80x25 menu grid; the playing view asks for its own size.

  function createBuffer(cols, rows) {
    const c = cols === undefined ? COLS : cols;
    const r = rows === undefined ? ROWS : rows;
    if (!Number.isInteger(c) || !Number.isInteger(r) || c < 1 || r < 1 || c > MAX_COLS || r > MAX_ROWS) {
      throw new RangeError('buffer size must be whole numbers from 1x1 to ' + MAX_COLS + 'x' + MAX_ROWS);
    }
    const codes = new Uint8Array(c * r);
    const attrs = new Uint8Array(c * r);
    codes.fill(0x20);
    attrs.fill(0x07);
    return { cols: c, rows: r, codes: codes, attrs: attrs };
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

  // The palette as whole RGBA pixels in this machine's byte order.
  const PALETTE_WORDS = (function () {
    const bytes = new Uint8ClampedArray(4);
    const word = new Uint32Array(bytes.buffer);
    const out = new Uint32Array(16);
    for (let i = 0; i < 16; i++) {
      bytes[0] = PALETTE[i][0];
      bytes[1] = PALETTE[i][1];
      bytes[2] = PALETTE[i][2];
      bytes[3] = 255;
      out[i] = word[0];
    }
    return out;
  })();

  const BLANK_GLYPH = Object.freeze(new Array(CELL_H).fill(0));

  function checkScale(scale) {
    if (typeof scale !== 'number' || !Number.isInteger(scale) || scale < 1) {
      throw new RangeError('scale must be an integer of at least 1');
    }
  }

  // Paints the cells of b into frame (made by rasterize for a buffer of the
  // same size at the same scale). With prev, a buffer of the same size that
  // the frame shows now, only cells that differ are painted. Returns the
  // pixel rectangle { x, y, w, h } that holds every change, or null when
  // nothing changed.
  function paintCells(frame, b, scale, prev) {
    checkScale(scale);
    if (frame.width !== b.cols * CELL_W * scale || frame.height !== b.rows * CELL_H * scale) {
      throw new RangeError('frame does not match the buffer at this scale');
    }
    const px = new Uint32Array(frame.data.buffer, frame.data.byteOffset, frame.data.length >> 2);
    const width = frame.width;
    const cellW = CELL_W * scale;
    const diff = prev !== undefined && prev !== null && prev.cols === b.cols && prev.rows === b.rows;
    let x0 = b.cols;
    let y0 = b.rows;
    let x1 = -1;
    let y1 = -1;
    for (let cy = 0; cy < b.rows; cy++) {
      for (let cx = 0; cx < b.cols; cx++) {
        const i = cy * b.cols + cx;
        if (diff && prev.codes[i] === b.codes[i] && prev.attrs[i] === b.attrs[i]) continue;
        if (cx < x0) x0 = cx;
        if (cx > x1) x1 = cx;
        if (cy < y0) y0 = cy;
        if (cy > y1) y1 = cy;
        const glyph = hasGlyph(b.codes[i]) ? GLYPHS[b.codes[i]] : BLANK_GLYPH;
        const fg = PALETTE_WORDS[fgIndex(b.attrs[i])];
        const bg = PALETTE_WORDS[bgIndex(b.attrs[i])];
        const left = cx * cellW;
        for (let gy = 0; gy < CELL_H; gy++) {
          const bits = glyph[gy];
          const first = (cy * CELL_H + gy) * scale * width + left;
          let o = first;
          for (let gx = 0; gx < CELL_W; gx++) {
            const word = (bits >> (7 - gx)) & 1 ? fg : bg;
            for (let sx = 0; sx < scale; sx++) px[o++] = word;
          }
          for (let sy = 1; sy < scale; sy++) px.copyWithin(first + sy * width, first, first + cellW);
        }
      }
    }
    if (x1 < 0) return null;
    return { x: x0 * cellW, y: y0 * CELL_H * scale, w: (x1 - x0 + 1) * cellW, h: (y1 - y0 + 1) * CELL_H * scale };
  }

  function rasterize(b, scale) {
    checkScale(scale);
    const width = b.cols * CELL_W * scale;
    const height = b.rows * CELL_H * scale;
    const frame = { width: width, height: height, data: new Uint8ClampedArray(width * height * 4) };
    paintCells(frame, b, scale, null);
    return frame;
  }

  // ---- SCREENS -----------------------------------------------------------
  // Screens are pure functions that return a fresh buffer. The menus are
  // 80x25; the playing screen is whatever size the view asks for.

  function centredIn(b, str) {
    return Math.floor((b.cols - str.length) / 2);
  }

  function centreText(b, y, str, at) {
    text(b, centredIn(b, str), y, str, at);
  }

  function framed() {
    const b = createBuffer();
    fill(b, 0x20, attr(7, 0));
    box(b, 1, 1, 78, 23, attr(11, 0));
    return b;
  }

  // A score as at least six digits.
  function sixDigits(n) {
    let s = String(n);
    while (s.length < 6) s = '0' + s;
    return s;
  }

  const TITLE_MENU = { x: 29, y: 11, right: 53 };
  const TITLE_LABELS = Object.freeze(['START GAME', 'DIFFICULTY', 'SETTINGS', 'HIGH SCORES', 'ABOUT']);
  const PROFILE_LINK = Object.freeze({ x: 60, y: 22, label: 'GITHUB.COM/CTKOLB', path: 'ctkolb' });
  const ACODER_LINK = Object.freeze({ x: 53, y: 13, label: 'ACODER', path: 'ctkolb/acoder/' });

  function drawLink(b, link) {
    text(b, link.x, link.y, link.label, attr(11, 0));
  }

  // The title screen. view is { cursor, skill, top }: the highlighted menu
  // row (0), the skill index shown beside DIFFICULTY (NORMAL) and the best
  // score-table entry or null (none). A bad view throws a RangeError.
  function titleScreen(view) {
    const v = view === undefined ? {} : view;
    if (typeof v !== 'object' || v === null) throw new RangeError('view must be an object');
    const cursor = v.cursor === undefined ? 0 : v.cursor;
    if (!Number.isInteger(cursor) || cursor < 0 || cursor >= TITLE_LABELS.length) throw new RangeError('cursor must be a menu row');
    const skill = SKILLS[skillIndex(v.skill)];
    const b = framed();

    centreText(b, 3, 'K I P E S', attr(14, 0));

    let bar = '';
    for (let i = 0; i < 5; i++) bar += String.fromCharCode(0xb0, 0xb1, 0xb2, 0xdb, 0xb2, 0xb1, 0xb0);
    centreText(b, 5, bar, attr(12, 0));

    centreText(b, 7, 'DESTROY THE HIVES - OUTRUN THE HUNTERS', attr(10, 0));

    const legend = [
      [FACE.calm, 10, 'CALM'], [FACE.angry, 12, 'HUNTING'], [FACE.scared, 9, 'SCARED'],
      [0xdb, 13, 'HIVE'], [FACE.player, 15, 'YOU'],
    ];
    let x = 17;
    for (const [code, colour, word] of legend) {
      put(b, x, 9, code, attr(colour, 0));
      text(b, x + 2, 9, word, attr(7, 0));
      x += word.length + 5;
    }

    for (let i = 0; i < TITLE_LABELS.length; i++) {
      const on = i === cursor;
      if (on) put(b, TITLE_MENU.x, TITLE_MENU.y + i, 0x10, attr(14, 0));
      text(b, 31, TITLE_MENU.y + i, TITLE_LABELS[i], attr(on ? 15 : 7, 0));
      if (i === 1) {
        if (on) put(b, 44, TITLE_MENU.y + i, 0x11, attr(14, 0));
        text(b, 46, TITLE_MENU.y + i, skill.name, attr(on ? 15 : 7, 0));
        if (on) put(b, 47 + skill.name.length, TITLE_MENU.y + i, 0x10, attr(14, 0));
      }
    }

    centreText(b, 16, 'WASD OR ARROWS MOVE   SPACE FIRES   P PAUSES   M MUTES', attr(7, 0));
    centreText(b, 17, '+ AND - CHANGE THE FONT SIZE WHILE PLAYING', attr(7, 0));

    // All sixteen palette colours as solid two-cell swatches inside a frame.
    box(b, 23, 19, 34, 3, attr(8, 0));
    for (let c = 0; c < 16; c++) {
      put(b, 24 + c * 2, 20, 0xdb, attr(c, 0));
      put(b, 25 + c * 2, 20, 0xdb, attr(c, 0));
    }

    if (typeof v.top === 'object' && v.top !== null) {
      text(b, 3, 22, 'TOP ' + sixDigits(v.top.score) + ' ' + v.top.name, attr(11, 0));
    }
    const version = 'V' + VERSION;
    text(b, PROFILE_LINK.x - 2 - version.length, 22, version, attr(8, 0));
    drawLink(b, PROFILE_LINK);
    return b;
  }

  function aboutScreen() {
    const b = framed();
    centreText(b, 3, 'A B O U T', attr(14, 0));
    centreText(b, 9, 'KIPES IS INSPIRED OUT OF NOSTALGIA', attr(7, 0));
    centreText(b, 10, 'FOR A 1982 GAME WITH A SIMILAR NAME.', attr(7, 0));
    centreText(b, 13, 'IT STARTED AS A TEST PROJECT FOR ' + ACODER_LINK.label + '.', attr(7, 0));
    drawLink(b, ACODER_LINK);
    centreText(b, 20, 'PRESS ENTER TO RETURN', attr(15, 0));
    return b;
  }

  // A whole count shown on a screen: a safe integer of at least min.
  function checkTally(v, name, min) {
    if (typeof v !== 'number' || !Number.isSafeInteger(v) || v < min) {
      throw new RangeError(name + ' must be a whole number of at least ' + min);
    }
  }

  // The score table from row y on: scoreSlots rows, each rank, initials,
  // score, level and skill; an empty slot is dashes. Row `rank` is
  // highlighted.
  function drawScores(b, y, scores, rank) {
    for (let i = 0; i < RULES.scoreSlots; i++) {
      const e = i < scores.length ? scores[i] : null;
      let line = (i < 9 ? ' ' : '') + (i + 1) + '  ';
      if (e === null) {
        line += '---  ------';
      } else {
        let name = String(e.name);
        while (name.length < RULES.nameLength) name += ' ';
        line += name + '  ' + sixDigits(e.score) + '  LEVEL ' + (e.level < 10 ? ' ' : '') + e.level + '  ' + SKILLS[skillIndex(e.skill)].name;
      }
      while (line.length < 33) line += ' ';
      text(b, 23, y + i, line, i === rank ? attr(15, 1) : attr(e === null ? 8 : 7, 0));
    }
  }

  function checkScores(scores) {
    if (!Array.isArray(scores)) throw new RangeError('scores must be an array');
    for (let i = 0; i < scores.length; i++) {
      const e = scores[i];
      if (typeof e !== 'object' || e === null || typeof e.name !== 'string') throw new RangeError('score entry ' + i + ' is malformed');
      checkTally(e.score, 'entry score', 0);
      checkTally(e.level, 'entry level', 1);
      skillIndex(e.skill);
    }
  }

  // The screen shown when the game ends: { score, level } in decimal over the
  // score table. Optional fields: scores (the table, empty when left out),
  // rank (the row this game took, highlighted), skill, and entry (the
  // initials typed so far: the screen then shows where the score will go
  // and asks for the initials). A bad argument throws a RangeError before
  // anything is drawn.
  function gameOverScreen(result) {
    if (typeof result !== 'object' || result === null) throw new RangeError('result must be an object');
    checkTally(result.score, 'score', 0);
    checkTally(result.level, 'level', 1);
    const scores = result.scores === undefined ? [] : result.scores;
    checkScores(scores);
    const entering = typeof result.entry === 'string';
    let shown = scores;
    let rank = Number.isInteger(result.rank) ? result.rank : -1;
    if (entering) {
      rank = scoreRank(scores, result.score);
      if (rank >= 0) {
        let name = result.entry;
        if (name.length < RULES.nameLength) name += '_';
        shown = scores.slice();
        shown.splice(rank, 0, { name: name, score: result.score, level: result.level, skill: skillIndex(result.skill) });
        if (shown.length > RULES.scoreSlots) shown.length = RULES.scoreSlots;
      }
    }
    const b = framed();
    centreText(b, 3, 'GAME OVER', attr(12, 0));
    centreText(b, 5, 'SCORE ' + result.score, attr(14, 0));
    centreText(b, 6, 'LEVEL ' + result.level, attr(10, 0));
    centreText(b, 8, 'HIGH SCORES', attr(11, 0));
    drawScores(b, 10, shown, rank);
    if (entering) centreText(b, 21, 'NEW HIGH SCORE - TYPE YOUR INITIALS AND PRESS ENTER', attr(14, 0));
    else centreText(b, 21, 'PRESS ENTER TO CONTINUE', attr(15, 0));
    return b;
  }

  const ENTRY_BUTTONS = [
    { x: 18, width: 9 }, { x: 28, width: 9 }, { x: 38, width: 9 },
    { x: 52, width: 8, label: 'OK' }, { x: 62, width: 8, label: 'SKIP' },
  ];

  function promptRow(b, row, label, colour) {
    text(b, 2, row, ' '.repeat(b.cols - 4), attr(7, 0));
    centreText(b, row, label, attr(colour, 0));
  }

  function touchPrompts(b, mode, slots) {
    if (mode === 'scores' || mode === 'about') promptRow(b, 20, 'TAP TO RETURN', 15);
    if (mode === 'gameover') promptRow(b, 21, 'TAP TO CONTINUE', 15);
    if (mode !== 'entry') return;
    promptRow(b, 20, 'TAP LETTERS THEN OK OR SKIP', 14);
    promptRow(b, 21, '', 7);
    ENTRY_BUTTONS.forEach(function (button, i) {
      const label = button.label || slots[i];
      const left = button.x + Math.floor((button.width - label.length) / 2);
      for (let row = 21; row <= 22; row++) text(b, button.x, row, ' '.repeat(button.width), attr(15, 1));
      text(b, left, 22, label, attr(15, 1));
    });
  }

  // The score table on its own, reached from the title.
  function scoresScreen(scores) {
    const list = scores === undefined ? [] : scores;
    checkScores(list);
    const b = framed();
    centreText(b, 3, 'H I G H   S C O R E S', attr(14, 0));
    drawScores(b, 7, list, -1);
    centreText(b, 20, 'PRESS ENTER TO RETURN', attr(15, 0));
    return b;
  }

  // ---- the first-play screens (v0.6.0, D-18) ----
  // Each line keeps its column of the brief; the lines are centred together
  // as one block.
  const INSTRUCTIONS = Object.freeze([
    '                           HOW TO PLAY',
    '',
    '  DESTROY EVERY HIVE. DO NOT LET A HUNTER OR ITS SHOTS TOUCH YOU.',
    '',
    '  MOVE    W A S D  OR  THE ARROW KEYS',
    '          TWO KEYS TOGETHER MOVE DIAGONALLY',
    '  AIM     POINT WITH THE MOUSE',
    '  FIRE    CLICK OR HOLD THE MOUSE BUTTON',
    '          SPACE FIRES THE WAY YOU LAST MOVED',
    '  PAUSE   P  OR  ESC',
    '',
    '  YOU SEE ONLY WHAT IS IN SIGHT. HUNTERS OUT OF SIGHT ARE HIDDEN.',
    '  WALLS AND HIVES YOU HAVE SEEN STAY ON SCREEN IN GREY.',
    '',
    '                       CLICK OR PRESS A KEY',
  ]);
  const TOUCH_INSTRUCTIONS = Object.freeze([
    '              HOW TO PLAY',
    ' DESTROY EVERY HIVE.',
    ' AVOID HUNTERS AND THEIR SHOTS.',
    '',
    ' MOVE   DRAG AND HOLD. LIFT TO STOP.',
    ' STEP   FLICK TO MOVE ONE CELL.',
    ' FIRE   TAP THE MAZE. WHILE MOVING,',
    '        TAP WITH A SECOND FINGER.',
    ' PAUSE  TAP THE STATUS BAR.',
    '',
    '            TAP TO CONTINUE',
  ]);
  const REMINDER = Object.freeze([
    '       HOW TO PLAY IS IN SETTINGS.',
    '       OPEN IT THERE AT ANY TIME.',
    '',
    '          CLICK OR PRESS A KEY',
  ]);

  const BROWSER_WARNING = 'UNTESTED BROWSER - USE CHROME';
  // v0.6.0 items 5 and 6: the screen a phone or a tablet loads on.
  const ADVICE = Object.freeze([
    '       DESKTOP PLAY RECOMMENDED',
    '',
    '   THIS GAME IS BEST WITH A KEYBOARD',
    '              AND A MOUSE.',
    '',
    '    ' + BROWSER_WARNING,
    '',
    '            TAP TO CONTINUE',
  ]);

  // Black, light grey text, light cyan control names and, on the last line,
  // white on blue. A titled screen has a yellow first line; the browser
  // warning is yellow too.
  function blockScreen(cols, rows, lines, titled) {
    const b = createBuffer(cols, rows);
    let left = cols;
    let right = 0;
    for (const line of lines) {
      if (line === '') continue;
      left = Math.min(left, line.search(/\S/));
      right = Math.max(right, line.length);
    }
    const x = Math.floor((cols - (right - left)) / 2) - left;
    const y = Math.floor((rows - lines.length) / 2);
    lines.forEach(function (line, i) {
      if (line === '') return;
      const str = line.trim();
      const col = x + line.indexOf(str);
      const yellow = (titled && i === 0) || str === BROWSER_WARNING;
      text(b, col, y + i, str, i === lines.length - 1 ? attr(15, 1) : yellow ? attr(14, 0) : attr(7, 0));
      const name = /^(MOVE|STEP|AIM|FIRE|PAUSE)  /.exec(str);
      if (name) text(b, col, y + i, name[1], attr(11, 0));
    });
    return b;
  }

  // The instructions, on the 80 by 25 menu grid or on the touch layout's 40 by 12.
  function instructionsScreen(touch) {
    return touch ? blockScreen(40, 12, TOUCH_INSTRUCTIONS, true) : blockScreen(COLS, ROWS, INSTRUCTIONS, true);
  }

  function reminderScreen() {
    return blockScreen(COLS, ROWS, REMINDER, false);
  }

  // The browser line shows outside Chrome alone; without it the other lines
  // keep their places.
  function adviceScreen(untested) {
    const lines = ADVICE.map(function (line) { return untested || line.trim() !== BROWSER_WARNING ? line : ''; });
    return blockScreen(40, 12, lines, true);
  }

  const SFX_LABELS = Object.freeze({
    fire: 'SHOT FIRED', kill: 'HUNTER DESTROYED', hiveHit: 'HIVE HIT', hiveDown: 'HIVE DESTROYED',
    spawn: 'HUNTER SPAWNS', alert: 'HUNTER ALERT', lifeLost: 'LIFE LOST', levelClear: 'LEVEL CLEAR',
    gameOver: 'GAME OVER', highScore: 'HIGH SCORE', menu: 'MENU AND PAUSE', shooterFire: 'HUNTER FIRES',
    powerUp: 'POWER-UP',
  });

  // Where the mouse hits the rows of the SETTINGS and SOUND EFFECTS screens:
  // from the pointer column to the end of the values, on the line each row is
  // drawn on. v0.6.0 (amendment 1): the lines between have no row.
  const SETTINGS_MENU = { x: 20, right: 55, lines: Object.freeze([4, 6, 7, 8, 9, 10, 11, 12, 14]) };
  // The thirteen switches in SFX order, then BACK.
  const EFFECTS_MENU = { x: 20, right: 55, lines: Object.freeze([4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18]) };

  // One menu row; a row without a value has null.
  function settingRow(b, on, y, label, value) {
    if (on) put(b, 20, y, 0x10, attr(14, 0));
    text(b, 22, y, label, attr(on ? 15 : 7, 0));
    if (value === null) return;
    if (on) put(b, 44, y, 0x11, attr(14, 0));
    text(b, 46, y, value, attr(on ? 15 : (value === 'OFF' ? 8 : 10), 0));
    if (on) put(b, 47 + value.length, y, 0x10, attr(14, 0));
  }

  function settingsFooter(b) {
    centreText(b, 24, 'W/S OR UP/DOWN SELECT   A/D OR LEFT/RIGHT CHANGE   ESC GOES BACK', attr(8, 0));
  }

  // The settings screen for settings `st` with row `cursor` highlighted.
  // view is the size of the playing view at the current font size, shown
  // beside the font size when given. inGame adds a note that the difficulty
  // applies from the next game.
  function settingsScreen(st, cursor, view, inGame) {
    if (typeof st !== 'object' || st === null || typeof st.sfx !== 'object' || st.sfx === null) throw new RangeError('settings must be an object');
    if (!Number.isInteger(cursor) || cursor < 0 || cursor >= SETTINGS_ITEMS) throw new RangeError('cursor must be a settings row');
    const b = framed();
    centreText(b, 2, 'S E T T I N G S', attr(14, 0));
    function row(i, label, value) {
      settingRow(b, i === cursor, SETTINGS_MENU.lines[i], label, value);
    }
    row(HOW_ROW, 'HOW TO PLAY', null);
    row(SKILL_ROW, 'DIFFICULTY', SKILLS[skillIndex(st.skill)].name);
    if (inGame === true) text(b, 58, SETTINGS_MENU.lines[SKILL_ROW], 'FROM THE NEXT GAME', attr(8, 0));
    row(ZOOM_ROW, 'FONT SIZE', st.zoom > 0 ? st.zoom + 'X' : 'AUTO');
    if (typeof view === 'object' && view !== null && Number.isInteger(view.cols) && Number.isInteger(view.rows)) {
      text(b, 58, SETTINGS_MENU.lines[ZOOM_ROW], 'VIEW ' + view.cols + ' BY ' + view.rows, attr(8, 0));
    }
    row(SOUND_ROW, 'SOUND', st.sound ? 'ON' : 'OFF');
    row(VOLUME_ROW, 'VOLUME', String(st.volume));
    row(EFFECTS_ROW, 'SOUND EFFECTS', null);
    row(SCROLL_ROW, 'SCROLL', SCROLLS[st.scroll === 1 ? 1 : 0]);
    row(LIGHTING_ROW, 'LIGHTING', st.lighting === false ? 'OFF' : 'ON');
    row(BACK_ROW, 'BACK', null);
    settingsFooter(b);
    return b;
  }

  // The switch of each sound effect, with row `cursor` highlighted; the last
  // row is BACK.
  function effectsScreen(st, cursor) {
    const b = framed();
    centreText(b, 2, 'S O U N D   E F F E C T S', attr(14, 0));
    SFX.forEach(function (key, i) {
      settingRow(b, i === cursor, EFFECTS_MENU.lines[i], SFX_LABELS[key], st.sfx[key] ? 'ON' : 'OFF');
    });
    settingRow(b, cursor === SFX.length, EFFECTS_MENU.lines[SFX.length], 'BACK', null);
    settingsFooter(b);
    return b;
  }

  // Phone menus occupy the same frame as the desktop menus. A doubled
  // cell covers two ordinary columns and rows, leaving one unused row.
  const PHONE_TITLE = { x: 5, right: 34, y: 2 };
  const PHONE_BUTTONS = [
    { x: 1, width: 6 }, { x: 8, width: 6 }, { x: 15, width: 6 },
    { x: 22, width: 8, label: 'OK' }, { x: 31, width: 8, label: 'SKIP' },
  ];
  const PHONE_PROFILE = { x: 22, y: 11, link: PROFILE_LINK };
  const PHONE_ACODER = { x: 16, y: 7, link: ACODER_LINK };

  function phoneTitle(b, flow, notice) {
    centreText(b, 0, 'K I P E S', 14);
    text(b, 32, 0, 'V' + VERSION, 8);
    centreText(b, 1, 'DESTROY THE HIVES - OUTRUN THE HUNTERS', 10);
    put(b, 8, PHONE_TITLE.y + flow.cursor, 0x10, 14);
    TITLE_LABELS.forEach(function (label, i) {
      text(b, 10, PHONE_TITLE.y + i, label, flow.cursor === i ? 15 : 7);
    });
    text(b, 24, 3, SKILLS[flow.settings.skill].name, flow.cursor === 1 ? 15 : 7);
    if (flow.cursor === 1) {
      put(b, 22, 3, 0x11, 14);
      put(b, 31, 3, 0x10, 14);
    }
    centreText(b, 7, notice ? BROWSER_WARNING : 'DRAG TO MOVE   TAP TO FIRE', notice ? 14 : 7);
    centreText(b, 8, notice ? 'TAP OR PRESS ANY KEY' : 'TAP HUD TO PAUSE', notice ? 15 : 7);
    const top = flow.scores[0];
    if (top) centreText(b, 9, 'TOP ' + sixDigits(top.score) + ' ' + top.name, 11);
    text(b, PHONE_PROFILE.x, PHONE_PROFILE.y, PROFILE_LINK.label, 11);
  }

  // A touch menu list: ten rows that scroll to keep the cursor in sight,
  // under a title and over a hint.
  function phoneList(b, title, labels, values, cursor, hint) {
    centreText(b, 0, title, 14);
    const start = Math.max(0, Math.min(labels.length - 10, cursor - 4));
    for (let y = 1; y <= 10 && start + y - 1 < labels.length; y++) {
      const i = start + y - 1;
      const on = i === cursor;
      if (on) put(b, 0, y, 0x10, 14);
      text(b, 2, y, labels[i], on ? 15 : 7);
      const value = values[i];
      if (!value) continue;
      if (on) {
        put(b, 22, y, 0x11, 14);
        put(b, 25 + value.length, y, 0x10, 14);
      }
      text(b, 24, y, value, on ? 15 : value === 'OFF' ? 8 : 10);
    }
    centreText(b, 11, hint, 8);
  }

  const PHONE_HINT = 'UP DOWN SELECT  LEFT RIGHT CHANGE  ESC';

  function phoneSettings(b, flow, view) {
    const st = flow.settings;
    // v0.5.0: the touch screen has no LIGHTING row, so later rows are one up.
    const cursor = flow.cursor > LIGHTING_ROW ? flow.cursor - 1 : flow.cursor;
    const labels = ['HOW TO PLAY', 'DIFFICULTY', 'FONT SIZE', 'SOUND', 'VOLUME', 'SOUND EFFECTS', 'SCROLL', 'BACK'];
    const values = [null, SKILLS[st.skill].name, st.zoom ? st.zoom + 'X' : 'AUTO',
      st.sound ? 'ON' : 'OFF', String(st.volume), null, SCROLLS[st.scroll], null];
    let hint = PHONE_HINT;
    if (flow.cursor === SKILL_ROW && flow.back === 'paused') hint = 'NEXT GAME';
    if (flow.cursor === ZOOM_ROW) hint = 'VIEW ' + view.cols + ' BY ' + view.rows;
    phoneList(b, 'SETTINGS', labels, values, cursor, hint);
  }

  function phoneEffects(b, flow) {
    const labels = SFX.map(function (key) { return SFX_LABELS[key]; }).concat('BACK');
    const values = SFX.map(function (key) { return flow.settings.sfx[key] ? 'ON' : 'OFF'; }).concat(null);
    phoneList(b, 'SOUND EFFECTS', labels, values, flow.cursor, PHONE_HINT);
  }

  function phoneScore(b, y, i, e, selected) {
    const at = selected ? attr(15, 1) : e ? 7 : 8;
    text(b, 0, y, ' '.repeat(40), at);
    text(b, 0, y, String(i + 1).padStart(2), at);
    text(b, 3, y, e ? e.name : '---', at);
    text(b, 7, y, (e ? sixDigits(e.score) : '------').padStart(16), at);
    if (!e) return;
    const level = 'L' + e.level;
    text(b, 24, y, level.length > 9 ? level.slice(0, 8) + '+' : level, at);
    text(b, 34, y, SKILLS[e.skill].name, at);
  }

  function phoneMenu(flow, view, touch, notice) {
    if (flow.mode === 'intro' || flow.mode === 'howto') return instructionsScreen(true);
    const b = createBuffer(40, 12);
    const g = flow.game;
    const back = touch.active ? 'TAP TO RETURN' : 'ENTER TO RETURN';
    if (flow.mode === 'title') phoneTitle(b, flow, notice);
    else if (flow.mode === 'settings') phoneSettings(b, flow, view);
    else if (flow.mode === 'effects') phoneEffects(b, flow);
    else if (flow.mode === 'about') {
      centreText(b, 1, 'A B O U T', 14);
      centreText(b, 3, 'KIPES IS INSPIRED OUT OF NOSTALGIA', 7);
      centreText(b, 4, 'FOR A 1982 GAME WITH A SIMILAR NAME.', 7);
      centreText(b, 6, 'IT STARTED AS A TEST PROJECT FOR', 7);
      centreText(b, 7, ACODER_LINK.label + '.', 7);
      text(b, PHONE_ACODER.x, PHONE_ACODER.y, ACODER_LINK.label, 11);
      centreText(b, 10, back, 15);
    } else if (flow.mode === 'entry') {
      centreText(b, 0, 'NEW HIGH SCORE', 14);
      centreText(b, 1, 'SCORE ' + g.score, 14);
      centreText(b, 2, 'LEVEL ' + g.level.number, 10);
      const name = flow.entry.length < RULES.nameLength ? flow.entry + '_' : flow.entry;
      phoneScore(b, 4, scoreRank(flow.scores, g.score), { name, score: g.score, level: g.level.number, skill: g.skill }, true);
      centreText(b, 6, touch.active ? 'TAP LETTERS THEN OK OR SKIP' : 'TYPE INITIALS THEN ENTER', 14);
      if (touch.active) PHONE_BUTTONS.forEach(function (button, i) {
        const label = button.label || touch.slots[i];
        for (let y = 8; y <= 10; y++) text(b, button.x, y, ' '.repeat(button.width), attr(15, 1));
        text(b, button.x + Math.floor((button.width - label.length) / 2), 9, label, attr(15, 1));
      });
    } else {
      const over = flow.mode === 'gameover';
      if (over) {
        const result = g.score + ' L' + g.level.number;
        const prefix = result.length <= 30 ? 'GAME OVER ' : result.length <= 36 ? 'END ' : '';
        centreText(b, 0, prefix + result, 12);
      } else centreText(b, 0, 'HIGH SCORES', 14);
      for (let i = 0; i < RULES.scoreSlots; i++) phoneScore(b, i + 1, i, flow.scores[i], over && i === flow.rank);
      centreText(b, 11, over ? (touch.active ? 'TAP TO CONTINUE' : 'ENTER TO CONTINUE') : back, 15);
    }
    return b;
  }

  function phonePause(cols, rows) {
    return { x: Math.floor((cols - 18) / 2), y: 1 + Math.floor((rows - 6) / 2) };
  }

  function phoneHud(g, cols) {
    const b = createBuffer(cols, 1);
    const compass = skillRules(g.skill).compass ? hiveCompass(g) : '';
    const fields = ['SCORE ' + sixDigits(g.score), 'LIVES ' + g.lives, 'L' + g.level.number,
      'H' + g.hives.length + compass, g.gun > 0 ? '\x0f ' + String(Math.ceil(g.gun / RULES.tickHz)).padStart(2) : '', 'PAUSE'];
    const colours = [14, 10, 11, 13, 11, 7];
    function fits() {
      let used = -1;
      for (const field of fields) if (field) used += field.length + 1;
      return used <= cols;
    }
    if (!fits()) fields[0] = 'S' + sixDigits(g.score);
    if (!fits()) fields[1] = 'V' + g.lives;
    for (const i of [5, 3, 4, 2, 1]) if (!fits()) fields[i] = '';
    const fixed = cols >= 40 && fields[0].length <= 12 && fields[1].length <= 7 &&
      fields[2].length <= 3 && fields[3].length <= 4;
    const offsets = [0, 13, 21, 25, 30];
    let x = 0;
    fields.forEach(function (s, i) {
      if (!s) return;
      if (i === 5) x = cols - s.length;
      else if (fixed) x = offsets[i];
      text(b, x, 0, s, colours[i]);
      x += s.length + 1;
    });
    return { cells: b, pause: !!fields[5] };
  }

  // Double-sized layers have their own cell history. A glide replaces the
  // pixels underneath them, so it needs a fresh copy even on a cache hit.
  function copyLayer(frame, pixels, scale, x, y, dirty) {
    const r = dirty || { x: 0, y: 0, w: pixels.width, h: pixels.height };
    const left = x * CELL_W * 2 * scale + r.x;
    const top = y * CELL_H * 2 * scale + r.y;
    for (let i = 0; i < r.h; i++) {
      const src = ((i + r.y) * pixels.width + r.x) * 4;
      const dest = ((i + top) * frame.width + left) * 4;
      frame.data.set(pixels.data.subarray(src, src + r.w * 4), dest);
    }
    return { x: left, y: top, w: r.w, h: r.h };
  }

  function phoneOverlays(flow, view) {
    const g = flow.game;
    const cols = Math.floor(view.cols / 2);
    const layers = [{ cells: phoneHud(g, cols).cells, x: 0, y: 0 }];
    if (flow.mode === 'paused') {
      const panel = createBuffer(18, 5);
      fill(panel, 0x20, attr(7, 1));
      centreText(panel, 0, 'PAUSED', attr(14, 1));
      put(panel, 2, 1 + flow.cursor, 0x10, attr(14, 1));
      PAUSE_LABELS.forEach(function (s, i) { centreText(panel, 1 + i, s, attr(i === flow.cursor ? 15 : 7, 1)); });
      const pos = phonePause(cols, Math.floor(view.rows / 2));
      layers.push({ cells: panel, x: pos.x, y: pos.y });
    } else if (g.tick - g.since < RULES.bannerTicks && g.hives.length) {
      let s = 'LEVEL ' + g.level.number + ' - DESTROY ' + g.hives.length + (g.hives.length === 1 ? ' HIVE' : ' HIVES');
      if (s.length > cols) s = 'L ' + g.level.number + ' H ' + g.hives.length;
      if (s.length > cols) s = s.replace(/ /g, '');
      if (s.length > cols) s = s.slice(0, cols - 1) + '+';
      const banner = createBuffer(s.length, 1);
      text(banner, 0, 0, s, attr(15, 1));
      layers.push({ cells: banner, x: Math.floor((cols - s.length) / 2), y: 1 });
    }
    return layers;
  }

  // The line piece for the wall cell (x, y) of a level: it joins the walls
  // beside it.
  function wallCode(level, x, y) {
    function wall(wx, wy) {
      return wx >= 0 && wy >= 0 && wx < level.w && wy < level.h && level.rows[wy].charAt(wx) === '#';
    }
    return WALL_CODES[(wall(x, y - 1) ? 1 : 0) | (wall(x, y + 1) ? 2 : 0) | (wall(x - 1, y) ? 4 : 0) | (wall(x + 1, y) ? 8 : 0)];
  }

  // The level cell shown in the top-left cell of a vw x vh window that
  // follows the player: the player sits in the middle, the window stops at
  // the level edges, and a level smaller than the window is centred in it
  // (the result is then negative on that axis).
  function cameraFor(level, player, vw, vh) {
    function axis(pos, size, span) {
      if (size <= span) return 0 - Math.floor((span - size) / 2);
      return Math.max(0, Math.min(size - span, pos - Math.floor(span / 2)));
    }
    return { x: axis(player.x, level.w, vw), y: axis(player.y, level.h, vh) };
  }

  // ---- the glide (v0.2.1) ----
  // Where cameraFor jumps one cell at each player step, the page may let the
  // maze slide the cell in whole device pixels. glideOffset is the pure rule:
  // how far the maze is still displaced from its at-rest place, given the
  // camera before the step, the camera after it and the time since the step.
  // The scroll tracker remembers the last camera change and says when a view
  // change is to be shown at once.

  function checkGlideTicks(ticks) {
    if (!Number.isInteger(ticks) || ticks < 1) throw new RangeError('glide ticks must be a positive whole number');
  }

  // How long one player step lasts, in milliseconds.
  function glideMs(ticks = RULES.playerMoveEvery) {
    checkGlideTicks(ticks);
    return (ticks * 1000) / RULES.tickHz;
  }

  function checkCamera(c, name) {
    if (typeof c !== 'object' || c === null || !Number.isInteger(c.x) || !Number.isInteger(c.y)) {
      throw new RangeError(name + ' must be a camera { x, y } of whole numbers');
    }
  }

  // The pixel offset { x, y } to add to the maze: it starts one cell behind
  // (the picture of the old view) and shrinks in a straight line to 0 over
  // its step time, rounded to whole pixels, so it only moves toward rest. A
  // camera change of more than one cell on either axis is shown at once
  // (0, 0 on both axes), and so is an axis whose camera did not move. A time
  // before the step counts as its start.
  function glideOffset(from, to, elapsedMs, scale, ticks = RULES.playerMoveEvery) {
    checkCamera(from, 'from');
    checkCamera(to, 'to');
    if (typeof elapsedMs !== 'number' || Number.isNaN(elapsedMs)) throw new RangeError('elapsedMs must be a number');
    checkScale(scale);
    const duration = glideMs(ticks);
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return { x: 0, y: 0 };
    const left = 1 - Math.max(0, Math.min(1, elapsedMs / duration));
    return {
      x: dx * Math.round(CELL_W * scale * left) || 0,
      y: dy * Math.round(CELL_H * scale * left) || 0,
    };
  }

  function sameKey(a, b) {
    if (a === null || b === null || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  function checkKey(key) {
    if (!Array.isArray(key)) throw new RangeError('key must be an array');
  }

  // A tracker for one view. key names what the view is drawn from (the
  // level, the view size in cells and the font scale); a different key never
  // glides.
  function createScroll() {
    return { key: null, from: null, to: null, at: 0, ticks: RULES.playerMoveEvery };
  }

  // Notes the camera `cam` after the game tick `tick`. A new key, or snap
  // true (a respawn), shows the view at once; a camera change otherwise starts
  // a glide from the old camera for the given step time in ticks.
  function noteScroll(sc, key, cam, tick, snap, ticks = RULES.playerMoveEvery) {
    checkKey(key);
    checkCamera(cam, 'cam');
    if (!Number.isSafeInteger(tick)) throw new RangeError('tick must be a whole number');
    checkGlideTicks(ticks);
    if (snap === true || !sameKey(sc.key, key) || sc.to === null) {
      sc.key = key.slice();
      sc.from = { x: cam.x, y: cam.y };
      sc.to = { x: cam.x, y: cam.y };
      sc.at = tick;
      sc.ticks = ticks;
      return;
    }
    if (cam.x === sc.to.x && cam.y === sc.to.y) return;
    sc.from = sc.to;
    sc.to = { x: cam.x, y: cam.y };
    sc.at = tick;
    sc.ticks = ticks;
  }

  // Ends any glide at once (the game paused or ended).
  function finishScroll(sc) {
    if (sc.to !== null) sc.from = sc.to;
  }

  // The offset now: `tick` is the game's tick count and `leftoverMs` the time
  // since that tick began. Zero for a tracker without a camera or one noted
  // under another key.
  function scrollOffset(sc, key, tick, leftoverMs, scale) {
    checkKey(key);
    if (!Number.isSafeInteger(tick)) throw new RangeError('tick must be a whole number');
    if (typeof leftoverMs !== 'number' || !Number.isFinite(leftoverMs) || leftoverMs < 0) throw new RangeError('leftoverMs must be a number of at least 0');
    checkScale(scale);
    if (sc.to === null || !sameKey(sc.key, key)) return { x: 0, y: 0 };
    return glideOffset(sc.from, sc.to, ((tick - sc.at) * 1000) / RULES.tickHz + leftoverMs, scale, sc.ticks);
  }

  // Whether a glide is still running: the camera moved by one cell (or less
  // on each axis) and less than its step time has passed. The offset may already
  // round to 0 inside a glide; the glide is over only when its time is.
  function scrollActive(sc, key, tick, leftoverMs, scale) {
    scrollOffset(sc, key, tick, leftoverMs, scale);
    if (sc.to === null || !sameKey(sc.key, key)) return false;
    const dx = sc.to.x - sc.from.x;
    const dy = sc.to.y - sc.from.y;
    if ((dx === 0 && dy === 0) || Math.abs(dx) > 1 || Math.abs(dy) > 1) return false;
    return ((tick - sc.at) * 1000) / RULES.tickHz + leftoverMs < glideMs(sc.ticks);
  }

  // Up to two arrows that point from the player to the nearest hive, or ''
  // when no hive is left. A text cell is twice as tall as it is wide, so a
  // row counts as two columns.
  function hiveCompass(g) {
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < g.hives.length; i++) {
      const dx = g.hives[i].x - g.player.x;
      const dy = (g.hives[i].y - g.player.y) * 2;
      const d = Math.max(Math.abs(dx), Math.abs(dy));
      if (d < bestD) {
        bestD = d;
        best = { dx: dx, dy: dy };
      }
    }
    if (best === null) return '';
    const ax = Math.abs(best.dx);
    const ay = Math.abs(best.dy);
    let out = '';
    if (ay > 0 && ay * 2 >= ax) out += String.fromCharCode(best.dy < 0 ? 0x18 : 0x19);
    if (ax > 0 && ax * 2 >= ay) out += String.fromCharCode(best.dx < 0 ? 0x1b : 0x1a);
    return out;
  }

  function viewOf(opts) {
    const o = opts === undefined ? {} : opts;
    if (typeof o !== 'object' || o === null) throw new RangeError('view must be an object');
    const cols = o.cols === undefined ? COLS : o.cols;
    const rows = o.rows === undefined ? ROWS : o.rows;
    if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < MIN_COLS || rows < MIN_ROWS || cols > MAX_COLS || rows > MAX_ROWS) {
      throw new RangeError('view must be from ' + MIN_COLS + 'x' + MIN_ROWS + ' to ' + MAX_COLS + 'x' + MAX_ROWS + ' cells');
    }
    const hi = o.hi === undefined ? 0 : o.hi;
    checkTally(hi, 'hi', 0);
    return { cols: cols, rows: rows, hi: hi, top: o.phone ? 2 : RULES.playfieldY };
  }

  function checkGame(g) {
    if (typeof g !== 'object' || g === null) throw new RangeError('game must be an object');
    if (typeof g.level !== 'object' || g.level === null || !Array.isArray(g.level.rows)) throw new RangeError('game.level must have rows');
    if (typeof g.player !== 'object' || g.player === null) throw new RangeError('game.player must be an object');
    if (!Array.isArray(g.shots) || !Array.isArray(g.hunters) || !Array.isArray(g.hives)) throw new RangeError('game must have shots, hunters and hives');
    checkTally(g.score, 'score', 0);
    checkTally(g.lives, 'lives', 0);
    checkTally(g.level.number, 'level', 1);
    skillIndex(g.skill);
  }

  // The HUD of row 0 for a game in a view `cols` wide, as a list of
  // { key, x, str, attr } in screen order. From left to right: score, best
  // score, lives, level, hives left (with the hive compass when the skill
  // has one), gun time and skill. The pause hint sits at the right edge.
  // In a narrow view the field with the lower rank gets space first.
  const NARROW_COLS = 56;

  function hudLayout(g, opts) {
    checkGame(g);
    const v = viewOf(opts);
    const skill = skillRules(g.skill);
    const narrow = v.cols < NARROW_COLS;
    const gap = narrow ? 1 : 2;
    let hives = 'HIVES ' + g.hives.length;
    if (skill.compass) hives += ' ' + hiveCompass(g);
    while (hives.length < 10) hives += ' ';
    const gun = g.gun > 0 ? '\x0f ' + String(Math.ceil(g.gun / RULES.tickHz)).padStart(2) : '';
    const all = [
      { key: 'score', str: 'SCORE ' + sixDigits(g.score), attr: attr(14, 0), rank: 0 },
      { key: 'hi', str: 'HI ' + sixDigits(Math.max(v.hi, g.score)), attr: attr(7, 0), rank: 5 },
      { key: 'lives', str: 'LIVES ' + g.lives, attr: attr(10, 0), rank: 1 },
      { key: 'level', str: (narrow ? 'LVL ' : 'LEVEL ') + g.level.number, attr: attr(11, 0), rank: 2 },
      { key: 'hives', str: hives, attr: attr(13, 0), rank: 4 },
      { key: 'gun', str: gun, attr: attr(11, 0), rank: 3 },
      { key: 'skill', str: skill.name, attr: attr(9, 0), rank: 7 },
      { key: 'pause', str: 'P=PAUSE', attr: attr(7, 0), rank: 6 },
    ];
    const kept = {};
    let used = 1;
    for (let rank = 0; rank < all.length; rank++) {
      let seg = all[0];
      for (let i = 0; i < all.length; i++) {
        if (all[i].rank === rank) seg = all[i];
      }
      if (seg.str.length === 0) continue;
      const need = seg.str.length + (used > 1 ? gap : 0);
      if (used + need > v.cols - 1) continue;
      used += need;
      kept[seg.key] = true;
    }
    const out = [];
    let x = 1;
    for (let i = 0; i < all.length; i++) {
      const seg = all[i];
      if (kept[seg.key] !== true) continue;
      const at = seg.key === 'pause' ? v.cols - 1 - seg.str.length : x;
      out.push({ key: seg.key, x: at, str: seg.str, attr: seg.attr });
      x += seg.str.length + gap;
    }
    return out;
  }

  // How a hunter looks: its mood picks the face and the colour. A calm
  // hunter blinks now and then, and every hunter grins while the game's
  // gloat runs. A hunter without a mood looks like one that hunts. A shooter
  // has its own five faces, drawn black on the colour of the mood.
  function hunterLook(g, i) {
    const mood = g.hunters[i].mood;
    const colour = mood === 'calm' ? 10 : (mood === 'scared' ? 9 : 12);
    if (g.hunters[i].kind === 'shooter') {
      // A shooter's face is its own and is drawn black on the mood colour.
      let own = mood === 'calm' ? SHOOTER_FACE.calm : (mood === 'scared' ? SHOOTER_FACE.scared : SHOOTER_FACE.angry);
      if (g.gloat > 0) own = SHOOTER_FACE.grin;
      else if (mood === 'calm' && Number.isInteger(g.tick) && (g.tick + i * 11) % 48 < 3) own = SHOOTER_FACE.blink;
      return { code: own, attr: attr(0, colour) };
    }
    let code = mood === 'calm' ? FACE.calm : (mood === 'scared' ? FACE.scared : FACE.angry);
    if (g.gloat > 0) code = FACE.grin;
    else if (mood === 'calm' && Number.isInteger(g.tick) && (g.tick + i * 11) % 48 < 3) code = FACE.blink;
    return { code: code, attr: attr(colour, 0) };
  }

  // What the lighting memory shows of the level cell (x, y): IN_SIGHT, SEEN
  // before or UNSEEN. Without a memory everything is in sight.
  const UNSEEN = 0;
  const SEEN = 1;
  const IN_SIGHT = 2;

  function lightAt(light, level, x, y) {
    if (light === undefined) return IN_SIGHT;
    if (x < 0 || y < 0 || x >= level.w || y >= level.h) return UNSEEN;
    const i = y * level.w + x;
    return light.now[i] === 1 ? IN_SIGHT : (light.seen[i] === 1 ? SEEN : UNSEEN);
  }

  const DIM_ATTR = attr(8, 0);

  // Out of sight a drop shows only when it was itself seen, and never flashes.
  function drawPowerUps(g, place, light) {
    if (!Array.isArray(g.powerUps)) return;
    g.powerUps.forEach(function (p) {
      if (lightAt(light, g.level, p.x, p.y) !== IN_SIGHT) {
        if (light.drops.has(p)) place(p.x, p.y, 0x0f, DIM_ATTR);
        return;
      }
      const elapsed = RULES.powerUpFlashTicks - p.left;
      const colour = elapsed < 0 ? 11 : (Math.floor(elapsed / 3) % 2 === 0 ? 15 : 8);
      place(p.x, p.y, 0x0f, attr(colour, 0));
    });
  }

  // The moving part of the picture, shared by the playing screen and the
  // layer that glides. The caller supplies the top-left level cell to draw
  // and, when lighting is on, the lighting memory: hunters and their
  // projectiles then show in sight only, walls and hives seen before in dark
  // grey, and what was never seen not at all. The player's shots always show.
  function drawMaze(g, b, cam, top, light) {
    const vh = b.rows - top;
    for (let sy = 0; sy < vh; sy++) {
      const y = cam.y + sy;
      if (y < 0 || y >= g.level.rows.length) continue;
      const row = g.level.rows[y];
      for (let sx = 0; sx < b.cols; sx++) {
        const x = cam.x + sx;
        if (x < 0 || x >= row.length || row.charAt(x) !== '#') continue;
        const shown = lightAt(light, g.level, x, y);
        if (shown !== UNSEEN) put(b, sx, top + sy, wallCode(g.level, x, y), shown === IN_SIGHT ? attr(3, 0) : DIM_ATTR);
      }
    }
    function place(x, y, code, at) {
      const sx = x - cam.x;
      const sy = y - cam.y;
      if (sx >= 0 && sy >= 0 && sx < b.cols && sy < vh) put(b, sx, top + sy, code, at);
    }
    function inSight(x, y) {
      return lightAt(light, g.level, x, y) === IN_SIGHT;
    }
    drawPowerUps(g, place, light);
    if (Array.isArray(g.bolts)) g.bolts.forEach(function (b) { if (inSight(b.x, b.y)) place(b.x, b.y, 0x04, attr(12, 0)); });
    g.shots.forEach(function (s) {
      if (s.wave === undefined) place(s.x, s.y, 0xf9, attr(14, 0));
    });
    const even = g.tick % 2 === 0;
    g.shots.forEach(function (s) {
      if (s.wave === undefined) return;
      const disc = (s.part === 0) === even;
      place(s.x, s.y, disc ? 0x07 : 0x09, attr(11, 0));
    });
    g.hives.forEach(function (h) {
      const code = h.hp >= 3 ? 0xdb : (h.hp === 2 ? 0xb2 : 0xb1);
      const about = typeof h.wait === 'number' && h.wait < 8;
      const shown = lightAt(light, g.level, h.x, h.y);
      if (shown !== UNSEEN) place(h.x, h.y, code, shown === IN_SIGHT ? attr(about ? 15 : 13, 0) : DIM_ATTR);
    });
    g.hunters.forEach(function (h, i) {
      if (!inSight(h.x, h.y)) return;
      const look = hunterLook(g, i);
      place(h.x, h.y, look.code, look.attr);
    });
    return place;
  }

  // The aim marker's character for each of DIRS, and its colour, light grey.
  const AIM_MARKS = Object.freeze(['|', '/', '-', '\\', '|', '/', '-', '\\'].map(function (ch) { return ch.charCodeAt(0); }));
  const AIM_ATTR = attr(7, 0);

  // The cell beside the player that the marker for direction `aim` takes, in
  // view v under camera cam: { x, y } in the level, { sx, sy } on the screen.
  function markerCell(g, aim, cam, v) {
    const x = g.player.x + DIRS[aim].dx;
    const y = g.player.y + DIRS[aim].dy;
    return { x: x, y: y, sx: x - cam.x, sy: v.top + y - cam.y };
  }

  // The HUD and the player's face, aim marker and banner are fixed over the
  // moving maze. opts supplies the view size in cells, the best score so far,
  // while the mouse aims the direction of the marker, and with lighting on the
  // lighting memory (light), brought up to date for g.
  function playingScreen(g, opts) {
    const hud = opts && opts.phone ? [] : hudLayout(g, opts);
    const v = viewOf(opts);
    const b = createBuffer(v.cols, v.rows);
    fill(b, 0x20, attr(7, 0));
    for (let i = 0; i < hud.length; i++) text(b, hud[i].x, 0, hud[i].str, hud[i].attr);
    const top = v.top;
    const cam = cameraFor(g.level, g.player, v.cols, v.rows - top);
    const place = drawMaze(g, b, cam, top, opts ? opts.light : undefined);
    place(g.player.x, g.player.y, FACE.player, attr(15, 0));
    if (opts && opts.aim !== undefined) {
      const m = markerCell(g, opts.aim, cam, v);
      // On empty floor only: nothing else is drawn there.
      if (isFree(g.level, m.x, m.y) && inside(b, m.sx, m.sy) && b.codes[m.sy * b.cols + m.sx] === 0x20) put(b, m.sx, m.sy, AIM_MARKS[opts.aim], AIM_ATTR);
    }
    if (top === RULES.playfieldY && Number.isInteger(g.since) && Number.isInteger(g.tick) && g.tick - g.since < RULES.bannerTicks && g.hives.length > 0) {
      const banner = ' LEVEL ' + g.level.number + ' - DESTROY ' + g.hives.length + (g.hives.length === 1 ? ' HIVE ' : ' HIVES ');
      centreText(b, 2, banner, attr(15, 1));
    }
    return b;
  }

  const PAUSE_LABELS = Object.freeze(['RESUME', 'SETTINGS', 'END GAME']);

  function pauseBox(b) {
    const w = 24;
    const h = 7;
    return { w, h, x0: Math.floor((b.cols - w) / 2), y0: Math.floor((b.rows - h) / 2) };
  }

  // The playing screen with the pause menu boxed over its middle; row
  // `cursor` of the menu is highlighted.
  function pausedScreen(g, opts, cursor) {
    const at = cursor === undefined ? 0 : cursor;
    if (!Number.isInteger(at) || at < 0 || at >= PAUSE_LABELS.length) throw new RangeError('cursor must be a pause menu row');
    const b = playingScreen(g, opts);
    const { w, h, x0, y0 } = pauseBox(b);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) put(b, x0 + x, y0 + y, 0x20, attr(7, 1));
    }
    box(b, x0, y0, w, h, attr(11, 1));
    text(b, x0 + 9, y0 + 1, 'PAUSED', attr(14, 1));
    for (let i = 0; i < PAUSE_LABELS.length; i++) {
      if (i === at) put(b, x0 + 6, y0 + 3 + i, 0x10, attr(14, 1));
      text(b, x0 + 8, y0 + 3 + i, PAUSE_LABELS[i], attr(i === at ? 15 : 7, 1));
    }
    return b;
  }

  // ---- the picture of a gliding frame (v0.2.1) ----
  // A gliding frame is the playing screen with the maze displaced by whole
  // device pixels. The maze layer (walls, shots, hives, hunters) is drawn on
  // a buffer one cell larger on every side, so the strip a shift reveals is
  // real maze; it is rastered once per change and copied row by row. The
  // HUD row, the banner and the player's face are painted on top from the
  // v0.2.0 screen, exactly where v0.2.0 puts them. playingScreen is not
  // touched: it stays the reference, and offset 0 equals it pixel for pixel.

  // The maze layer around camera `cam` for view v (as viewOf gives it): the
  // cells (-1 .. cols) by (-1 .. vh) of the maze window, vh = rows - the
  // HUD row. The buffer cell for window cell (sx, sy) is (sx + 1, sy + 1).
  function worldLayer(g, v, cam, light) {
    const vh = v.rows - v.top;
    const b = { cols: v.cols + 2, rows: vh + 2, codes: null, attrs: null };
    b.codes = new Uint8Array(b.cols * b.rows);
    b.attrs = new Uint8Array(b.cols * b.rows);
    fill(b, 0x20, attr(7, 0));
    drawMaze(g, b, { x: cam.x - 1, y: cam.y - 1 }, 0, light);
    return b;
  }

  // The memory of the glide painter: the pixels of the maze layer, the
  // layer's cells they show, and the frame that is handed out.
  function createGlideCache() {
    return { scale: 0, world: null, worldCells: null, frame: null };
  }

  function sameCells(a, b) {
    return a !== null && b !== null && a.cols === b.cols && a.rows === b.rows;
  }

  // Whether the maze layer, displaced by `offset`, has anything in the pixels
  // of screen cell (cx, cy).
  function mazeUnder(world, cx, cy, top, cw, ch, offset) {
    const x = (cx + 1) * cw - offset.x;
    const y = (cy - top + 1) * ch - offset.y;
    for (let j = Math.floor(y / ch); j <= Math.floor((y + ch - 1) / ch); j++) {
      for (let i = Math.floor(x / cw); i <= Math.floor((x + cw - 1) / cw); i++) {
        if (world.codes[j * world.cols + i] !== 0x20) return true;
      }
    }
    return false;
  }

  // The frame for game g in view opts at font scale `scale` with the maze
  // displaced by offset { x, y } (whole pixels, at most one cell). prev is the
  // screen buffer the canvas shows now, or null. Returns { frame, dirty,
  // buffer }: the pixels, the rectangle to put on the canvas (the maze rows,
  // and the HUD row too when it differs from prev) and the v0.2.0 screen
  // buffer of this state, to keep as the new prev. The frame is the cache's
  // own and is overwritten by the next call.
  function glideFrame(cache, g, opts, scale, offset, prev) {
    const v = viewOf(opts);
    checkScale(scale);
    const cw = CELL_W * scale;
    const ch = CELL_H * scale;
    if (typeof offset !== 'object' || offset === null || !Number.isInteger(offset.x) || !Number.isInteger(offset.y) || Math.abs(offset.x) > cw || Math.abs(offset.y) > ch) {
      throw new RangeError('offset must be whole pixels, at most one cell on each axis');
    }
    const screen = playingScreen(g, opts);
    const top = v.top;
    const vh = v.rows - top;
    const cam = cameraFor(g.level, g.player, v.cols, vh);
    const world = worldLayer(g, v, cam, opts ? opts.light : undefined);
    const width = v.cols * cw;
    const height = v.rows * ch;
    const wide = world.cols * cw;
    if (cache.scale !== scale || cache.world === null || cache.world.width !== wide || cache.world.height !== world.rows * ch) {
      cache.scale = scale;
      cache.world = { width: wide, height: world.rows * ch, data: new Uint8ClampedArray(wide * world.rows * ch * 4) };
      cache.worldCells = null;
      cache.frame = { width: width, height: height, data: new Uint8ClampedArray(width * height * 4) };
    }
    paintCells(cache.world, world, scale, cache.worldCells);
    cache.worldCells = world;

    // The cells the maze does not move under: the HUD rows and every cell
    // where the screen differs from the bare maze layer (the player, the banner).
    // The marker is told by its place: the HUD and the banner also use its characters.
    const mark = opts && opts.aim !== undefined ? markerCell(g, opts.aim, cam, v) : null;
    const marked = mark !== null && inside(screen, mark.sx, mark.sy) ? mark.sy * screen.cols + mark.sx : -1;
    const masked = { cols: screen.cols, rows: screen.rows, codes: screen.codes.slice(), attrs: screen.attrs.slice() };
    for (let cy = 0; cy < screen.rows; cy++) {
      for (let cx = 0; cx < screen.cols; cx++) {
        const i = cy * screen.cols + cx;
        let fixed = cy < top;
        if (!fixed) {
          const j = (cy - top + 1) * world.cols + cx + 1;
          fixed = screen.codes[i] !== world.codes[j] || screen.attrs[i] !== world.attrs[j];
          // The aim marker is for empty floor only, also while the maze moves.
          if (i === marked && screen.attrs[i] === AIM_ATTR && mazeUnder(world, cx, cy, top, cw, ch, offset)) fixed = false;
        }
        if (fixed) masked.codes[i] = (screen.codes[i] + 1) & 255;
      }
    }

    const out = cache.frame;
    const to = new Uint32Array(out.data.buffer, out.data.byteOffset, out.data.length >> 2);
    const from = new Uint32Array(cache.world.data.buffer, cache.world.data.byteOffset, cache.world.data.length >> 2);
    const left = cw - offset.x;
    for (let y = top * ch; y < height; y++) {
      const wy = y - top * ch + ch - offset.y;
      to.set(from.subarray(wy * wide + left, wy * wide + left + width), y * width);
    }
    paintCells(out, screen, scale, masked);

    let hud = !sameCells(prev, screen);
    for (let i = 0; !hud && i < screen.cols; i++) hud = prev.codes[i] !== screen.codes[i] || prev.attrs[i] !== screen.attrs[i];
    const y0 = hud ? 0 : top * ch;
    return { frame: out, dirty: { x: 0, y: y0, w: width, h: height - y0 }, buffer: screen };
  }

  // The screen for the flow's mode. view is the size of the playing view,
  // { cols, rows }; the menus are always 80x25.
  function screenFor(flow, view) {
    if (typeof flow !== 'object' || flow === null) throw new RangeError('flow must be an object');
    const scores = Array.isArray(flow.scores) ? flow.scores : [];
    const st = typeof flow.settings === 'object' && flow.settings !== null ? flow.settings : defaultSettings();
    const top = scores.length > 0 ? scores[0] : null;
    const play = { cols: view === undefined ? undefined : view.cols, rows: view === undefined ? undefined : view.rows, hi: top === null ? 0 : top.score, aim: view === undefined ? undefined : view.aim, light: view === undefined ? undefined : view.light };
    if (flow.mode === 'title') return titleScreen({ cursor: flow.cursor, skill: st.skill, top: top });
    if (flow.mode === 'settings') return settingsScreen(st, flow.cursor, view, flow.back === 'paused');
    if (flow.mode === 'effects') return effectsScreen(st, flow.cursor);
    if (flow.mode === 'scores') return scoresScreen(scores);
    if (flow.mode === 'about') return aboutScreen();
    if (flow.mode === 'intro' || flow.mode === 'howto') return instructionsScreen(false);
    if (flow.mode === 'reminder') return reminderScreen();
    if (flow.mode === 'playing') return playingScreen(flow.game, play);
    if (flow.mode === 'paused') return pausedScreen(flow.game, play, flow.cursor);
    if (flow.mode === 'entry') return gameOverScreen({ score: flow.game.score, level: flow.game.level.number, skill: flow.game.skill, scores: scores, entry: flow.entry });
    if (flow.mode === 'gameover') return gameOverScreen({ score: flow.game.score, level: flow.game.level.number, skill: flow.game.skill, scores: scores, rank: flow.rank });
    throw new RangeError('flow mode must be one of title, settings, scores, about, playing, paused, entry, gameover');
  }

  // ---- SIMULATION --------------------------------------------------------
  // Headless game logic: a seeded RNG, maze generation and player movement.
  // Everything between the two marker lines below is pure: plain data in,
  // plain data out, no page access, no clock, no unseeded randomness.
  // BEGIN SIMULATION

  // Every tunable number. docs/fidelity.md lists each key (test group
  // fidelity). The v0.1.0 values were approved in decisions D-5 to D-8; the
  // v0.2.0 world, mood, score and table values are the builder's first set
  // under decision D-9 and may be retuned at playtest.
  const RULES = Object.freeze({
    playfieldW: 241,
    playfieldH: 71,
    playfieldX: 0,
    playfieldY: 1,
    tickHz: 30,
    playerMoveEvery: 3,
    playerMoveEveryAcross: 2,
    playerStartX: 125,
    playerStartY: 37,
    initialFacing: 2,
    mazeCols: 24,
    mazeRows: 14,
    roomW: 9,
    roomH: 4,
    mazeBraidPercent: 50,
    mazeOpenPercent: 10,
    mazeRoomCount: 8,
    mazeRoomMinSize: 2,
    mazeRoomMaxSize: 3,
    shotCap: 3,
    shotSpeed: 1,
    shotSpeedAcross: 2,
    hiveCount: 4,
    hiveHits: 3,
    hiveMinStartDist: 45,
    hiveMinSpacing: 24,
    spawnEvery: 120,
    spawnJitter: 60,
    hunterCap: 16,
    hunterMoveEvery: 7,
    hunterWanderPercent: 10,
    startLives: 5,
    scoreHunter: 10,
    scoreShooter: 25,
    shooterRange: 20,
    shooterCooldown: 90,
    boltPer: 12,
    powerUpTicks: 600,
    powerUpFlashTicks: 90,
    gunTicks: 450,
    scoreHive: 100,
    scoreLevel: 250,
    respawnClearRadius: 12,
    hiveCountEvery: 2,
    hiveCountMax: 8,
    spawnEveryStep: 8,
    spawnEveryMin: 45,
    hunterCapStep: 1,
    hunterCapMax: 30,
    hunterMoveEveryLevels: 3,
    hunterMoveEveryMin: 5,
    noticeDist: 24,
    loseDist: 40,
    calmRestPercent: 10,
    calmTurnPercent: 5,
    scareRadius: 8,
    scareBeats: 8,
    gloatTicks: 45,
    bannerTicks: 60,
    scoreSlots: 10,
    nameLength: 3,
  });

  // The skill levels a game can be started on, easiest first. Each entry
  // shifts the RULES values: lives, hive hit points and hive count by a
  // delta, the spawn interval and the distances at which hunters notice and
  // lose the player by a percentage, the hunter cap and hunter beat by a
  // delta, and every score by a percentage. compass says whether the HUD
  // points at the nearest hive. NORMAL changes nothing.
  const SKILLS = Object.freeze([
    Object.freeze({ name: 'EASY', livesDelta: 2, hiveHitsDelta: -1, hiveDelta: -1, spawnPercent: 150, capDelta: -4, capStepDelta: 0, beatDelta: 2, beatMinDelta: 2, shooterPercent: 5, boltDown: 4, boltAcross: 6, dropPercent: 8, sensePercent: 60, scorePercent: 50, compass: true }),
    Object.freeze({ name: 'NORMAL', livesDelta: 0, hiveHitsDelta: 0, hiveDelta: 0, spawnPercent: 100, capDelta: 0, capStepDelta: 0, beatDelta: 0, beatMinDelta: 0, shooterPercent: 10, boltDown: 6, boltAcross: 9, dropPercent: 4, sensePercent: 100, scorePercent: 100, compass: true }),
    Object.freeze({ name: 'HARD', livesDelta: -2, hiveHitsDelta: 1, hiveDelta: 1, spawnPercent: 70, capDelta: 4, capStepDelta: 1, beatDelta: -2, beatMinDelta: -1, shooterPercent: 20, boltDown: 12, boltAcross: 18, dropPercent: 2, sensePercent: 150, scorePercent: 200, compass: false }),
  ]);
  const DEFAULT_SKILL = 1;

  // A skill index: a missing one is NORMAL, a bad one throws a RangeError.
  function skillIndex(skill) {
    if (skill === undefined) return DEFAULT_SKILL;
    if (typeof skill !== 'number' || !Number.isInteger(skill) || skill < 0 || skill >= SKILLS.length) {
      throw new RangeError('skill must be an integer from 0 to ' + (SKILLS.length - 1));
    }
    return skill;
  }

  // The numbers a skill sets for a whole game, as a fresh plain object.
  function skillRules(skill) {
    const s = SKILLS[skillIndex(skill)];
    return {
      name: s.name,
      lives: RULES.startLives + s.livesDelta,
      hiveHits: RULES.hiveHits + s.hiveHitsDelta,
      noticeDist: Math.floor((RULES.noticeDist * s.sensePercent) / 100),
      loseDist: Math.floor((RULES.loseDist * s.sensePercent) / 100),
      scorePercent: s.scorePercent,
      compass: s.compass,
    };
  }

  // The five level-sensitive numbers for level n (an integer of at least 1)
  // on a skill (NORMAL when left out), as a fresh plain object. Level 1 on
  // NORMAL is the RULES base set; each later level adds hives, shortens the
  // spawn interval and the hunter beat, and raises the hunter cap, each to
  // its limit. All four sit at their limits from level 15 on. The shooter
  // share (percent of new hunters that are shooters) starts at the skill's
  // value, gains a quarter of it (rounded down) per level, and stops at twice it.
  function difficulty(level, skill) {
    if (typeof level !== 'number' || !Number.isInteger(level) || level < 1) {
      throw new RangeError('level must be an integer of at least 1');
    }
    const s = SKILLS[skillIndex(skill)];
    const k = level - 1;
    return {
      hiveCount: Math.max(1, Math.min(RULES.hiveCountMax, RULES.hiveCount + Math.floor(k / RULES.hiveCountEvery)) + s.hiveDelta),
      spawnEvery: Math.floor((Math.max(RULES.spawnEveryMin, RULES.spawnEvery - RULES.spawnEveryStep * k) * s.spawnPercent) / 100),
      hunterCap: Math.min(RULES.hunterCapMax, RULES.hunterCap + (RULES.hunterCapStep + s.capStepDelta) * k) + s.capDelta,
      hunterMoveEvery: Math.max(RULES.hunterMoveEveryMin + s.beatMinDelta, RULES.hunterMoveEvery + s.beatDelta - Math.floor(k / RULES.hunterMoveEveryLevels)),
      shooterPercent: Math.min(2 * s.shooterPercent, Math.floor((s.shooterPercent * (4 + k)) / 4)),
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

  // Builds a bordered maze of '#' walls and '.' free cells from the rng. The
  // maze is a grid of mazeCols x mazeRows rooms, each roomW x roomH free
  // cells, with walls one cell thick between them; a passage is a whole wall
  // side taken away, so every corridor is as wide as a room. Walls are only
  // ever opened, and never on the border, so every step below keeps the
  // player's start cell connected to all free cells.
  function generateLevel(rng, number) {
    if (typeof number !== 'number' || !Number.isInteger(number) || number < 1) {
      throw new RangeError('level number must be an integer of at least 1');
    }
    const cols = RULES.mazeCols;
    const rws = RULES.mazeRows;
    const pw = RULES.roomW + 1;
    const ph = RULES.roomH + 1;
    const w = cols * pw + 1;
    const h = rws * ph + 1;
    const cells = new Uint8Array(w * h);
    const sx = RULES.playerStartX;
    const sy = RULES.playerStartY;

    for (let cy = 0; cy < rws; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        for (let y = 1; y < ph; y++) {
          for (let x = 1; x < pw; x++) cells[(cy * ph + y) * w + cx * pw + x] = 1;
        }
      }
    }

    // The first cell of the wall side of room (cx, cy) in direction d, and
    // the step from one cell of that side to the next.
    function sideStart(cx, cy, d) {
      if (d === 1 || d === 3) return (cy * ph + 1) * w + (d === 1 ? cx + 1 : cx) * pw;
      return (d === 2 ? cy + 1 : cy) * ph * w + cx * pw + 1;
    }
    function isOpen(cx, cy, d) {
      return cells[sideStart(cx, cy, d)] === 1;
    }
    function open(cx, cy, d) {
      const from = sideStart(cx, cy, d);
      const upright = d === 1 || d === 3;
      const n = upright ? RULES.roomH : RULES.roomW;
      for (let i = 0; i < n; i++) cells[from + i * (upright ? w : 1)] = 1;
    }
    function inMaze(cx, cy) {
      return cx >= 0 && cy >= 0 && cx < cols && cy < rws;
    }

    // 1. Randomised depth-first carve over the rooms, from the start room.
    const visited = new Uint8Array(cols * rws);
    const first = Math.floor(sy / ph) * cols + Math.floor(sx / pw);
    const stack = [first];
    visited[first] = 1;
    while (stack.length > 0) {
      const at = stack[stack.length - 1];
      const cx = at % cols;
      const cy = (at - cx) / cols;
      const options = [];
      for (let d = 0; d < 4; d++) {
        const nx = cx + ORTHO[d][0];
        const ny = cy + ORTHO[d][1];
        if (inMaze(nx, ny) && visited[ny * cols + nx] === 0) options.push(d);
      }
      if (options.length === 0) {
        stack.pop();
      } else {
        const d = options[rngInt(rng, options.length)];
        open(cx, cy, d);
        const to = (cy + ORTHO[d][1]) * cols + cx + ORTHO[d][0];
        visited[to] = 1;
        stack.push(to);
      }
    }

    // 2. Braid: a dead-end room may open one more side, which makes loops.
    for (let cy = 0; cy < rws; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        const shut = [];
        let openSides = 0;
        for (let d = 0; d < 4; d++) {
          if (!inMaze(cx + ORTHO[d][0], cy + ORTHO[d][1])) continue;
          if (isOpen(cx, cy, d)) openSides++;
          else shut.push(d);
        }
        if (openSides !== 1 || shut.length === 0) continue;
        if (rngInt(rng, 100) >= RULES.mazeBraidPercent) continue;
        open(cx, cy, shut[rngInt(rng, shut.length)]);
      }
    }

    // 3. Loosen: every inner wall side still standing may go, by chance.
    for (let cy = 0; cy < rws; cy++) {
      for (let cx = 0; cx < cols; cx++) {
        for (let d = 1; d <= 2; d++) {
          if (!inMaze(cx + ORTHO[d][0], cy + ORTHO[d][1]) || isOpen(cx, cy, d)) continue;
          if (rngInt(rng, 100) < RULES.mazeOpenPercent) open(cx, cy, d);
        }
      }
    }

    // 4. Halls: blocks of rooms with every wall side between them taken away.
    const sizeChoices = RULES.mazeRoomMaxSize - RULES.mazeRoomMinSize + 1;
    for (let r = 0; r < RULES.mazeRoomCount; r++) {
      const rw = Math.min(cols, RULES.mazeRoomMinSize + rngInt(rng, sizeChoices));
      const rh = Math.min(rws, RULES.mazeRoomMinSize + rngInt(rng, sizeChoices));
      const ox = rngInt(rng, cols - rw + 1);
      const oy = rngInt(rng, rws - rh + 1);
      for (let cy = oy; cy < oy + rh; cy++) {
        for (let cx = ox; cx < ox + rw; cx++) {
          if (cx < ox + rw - 1) open(cx, cy, 1);
          if (cy < oy + rh - 1) open(cx, cy, 2);
        }
      }
    }

    // 5. A wall post left standing alone between four open sides is removed.
    for (let py = 1; py < rws; py++) {
      for (let px = 1; px < cols; px++) {
        const at = py * ph * w + px * pw;
        if (cells[at - 1] === 1 && cells[at + 1] === 1 && cells[at - w] === 1 && cells[at + w] === 1) cells[at] = 1;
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

  function playerStepTicks(dy) {
    return dy === 0 ? RULES.playerMoveEveryAcross : RULES.playerMoveEvery;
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
  // or false. fire must be a boolean. A mouse shot also carries aim, the
  // direction (an index into DIRS) to fire in instead of the facing one.
  function readInput(input) {
    if (input === undefined) return { dx: 0, dy: 0, fire: false };
    if (typeof input !== 'object' || input === null) throw new RangeError('input must be an object');
    const out = { dx: axisOf(input.dx, 'dx'), dy: axisOf(input.dy, 'dy'), fire: flagOf(input.fire, 'fire') };
    if (input.aim !== undefined) out.aim = directionOf(input.aim, 'aim');
    return out;
  }

  function directionOf(v, name) {
    if (Number.isInteger(v) && v >= 0 && v < 8) return v;
    throw new RangeError(name + ' must be an integer from 0 to 7');
  }

  // A new game from a seed on a skill (NORMAL when left out): level 1, the
  // player on the start cell, nothing else on the board yet. Hives are placed
  // on request (placeHives) and make the hunters; `contacts` counts hunters
  // that have touched the player. `score` and `lives` are the game's tally;
  // `status` is 'play', 'clear' (the last hive is gone) or 'over' (no lives
  // left). `events` names what happened in the last tick, for the sounds;
  // `gloat` counts down the ticks the hunters grin after a hit, and `since` is
  // the tick the level began on. A bad skill throws before the seed is read.
  function newGame(seed, skill) {
    const sk = skillIndex(skill);
    const rng = createRng(seed);
    const normalised = rng.s;
    const level = generateLevel(rng, 1);
    return {
      seed: normalised,
      skill: sk,
      rng: rng,
      tick: 0,
      since: 0,
      level: level,
      player: { x: level.start.x, y: level.start.y, facing: RULES.initialFacing, moveWait: 0 },
      shots: [],
      hunters: [],
      hives: [],
      contacts: 0,
      score: 0,
      lives: skillRules(sk).lives,
      gloat: 0,
      events: [],
      status: 'play',
      bolts: [],
      powerUps: [],
      gun: 0,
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

  function agePowerUps(state) {
    const drops = state.powerUps;
    if (!Array.isArray(drops)) return;
    let kept = 0;
    for (let i = 0; i < drops.length; i++) {
      const drop = drops[i];
      drop.left -= 1;
      if (drop.left > 0) drops[kept++] = drop;
    }
    drops.length = kept;
  }

  function leavePowerUp(state, x, y) {
    if (!Array.isArray(state.powerUps)) state.powerUps = [];
    const at = indexAt(state.powerUps, x, y);
    const drop = { x: x, y: y, left: RULES.powerUpTicks };
    if (at < 0) state.powerUps.push(drop);
    else state.powerUps[at] = drop;
  }

  // The shot a fire toward `facing` would make: it starts on the cell next to
  // the player that way, or null when that cell cannot be entered (a wall,
  // the border or a cut corner).
  function shotStart(state, facing) {
    const p = state.player;
    const d = DIRS[facing];
    if (!canStep(state.level, p.x, p.y, d.dx, d.dy)) return null;
    return { x: p.x + d.dx, y: p.y + d.dy, facing: facing };
  }

  // A wave follows the wall rule and also needs clear diagonal support cells.
  // A hive on the destination is entered and hit.
  function canWaveStep(state, x, y, d) {
    if (!canStep(state.level, x, y, d.dx, d.dy)) return false;
    return d.dx === 0 || d.dy === 0 ||
      (indexAt(state.hives, x + d.dx, y) < 0 && indexAt(state.hives, x, y + d.dy) < 0);
  }

  function waveStart(state, facing) {
    const p = state.player;
    const d = DIRS[facing];
    const fresh = [];
    for (let part = -1; part <= 1; part++) {
      const x = p.x - part * d.dy;
      const y = p.y + part * d.dx;
      if (part !== 0 && (!isFree(state.level, x, y) || indexAt(state.hives, x, y) >= 0)) continue;
      if (!canWaveStep(state, x, y, d)) continue;
      fresh.push({ x: x + d.dx, y: y + d.dy, facing: facing, wave: state.tick, part: part });
    }
    return fresh;
  }

  function shotSlots(shots) {
    const waves = new Set();
    let ordinary = 0;
    for (let i = 0; i < shots.length; i++) {
      if (shots[i].wave === undefined) ordinary++;
      else waves.add(shots[i].wave);
    }
    return ordinary + waves.size;
  }

  // Moves shots one cell along their facing, holding the fresh cells in place.
  // An across-only sub-step also leaves the other directions in place.
  // A shot whose next cell cannot be entered is removed. Order is kept.
  function moveShots(state, held, acrossOnly) {
    const shots = state.shots;
    let kept = 0;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i];
      const d = DIRS[s.facing];
      if (!held.includes(s) && (!acrossOnly || d.dy === 0)) {
        const open = s.wave === undefined ? canStep(state.level, s.x, s.y, d.dx, d.dy) : canWaveStep(state, s.x, s.y, d);
        if (!open) continue;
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
    const fresh = [held];
    for (let k = 0; k < cells; k++) {
      moveShots(state, fresh);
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

  // 1 for every free cell of the level, row-major: the level's rows as
  // numbers, made fresh for one search and never stored.
  function freeGrid(level) {
    const w = level.w;
    const grid = new Uint8Array(w * level.h);
    for (let y = 0; y < level.h; y++) {
      const row = level.rows[y];
      for (let x = 0; x < w; x++) {
        if (row.charCodeAt(x) === 46) grid[y * w + x] = 1;
      }
    }
    return grid;
  }

  // canStep on a freeGrid: from the cell `at` (row-major, x its column) by
  // direction d. Returns the cell stepped to, or -1 when the step is refused.
  function gridStep(grid, w, h, at, x, d) {
    const dx = DIRS[d].dx;
    const dy = DIRS[d].dy;
    const nx = x + dx;
    if (nx < 0 || nx >= w) return -1;
    const to = at + dy * w + dx;
    if (to < 0 || to >= w * h || grid[to] !== 1) return -1;
    if (dx !== 0 && dy !== 0 && (grid[at + dx] !== 1 || grid[at + dy * w] !== 1)) return -1;
    return to;
  }

  // How many cells the player can reach from the level start by its own step
  // rule when the cells marked in `blocked` cannot be entered. grid is the
  // level's freeGrid.
  function reachCount(level, grid, blocked) {
    const w = level.w;
    const seen = new Uint8Array(w * level.h);
    const queue = [level.start.y * w + level.start.x];
    seen[queue[0]] = 1;
    for (let head = 0; head < queue.length; head++) {
      const at = queue[head];
      const x = at % w;
      for (let d = 0; d < 8; d++) {
        const to = gridStep(grid, w, level.h, at, x, d);
        if (to < 0 || seen[to] === 1 || blocked[to] === 1) continue;
        seen[to] = 1;
        queue.push(to);
      }
    }
    return queue.length;
  }

  // Would a hive on (cx, cy), next to the hives already placed, cut any free
  // cell off from the level start? grid is the level's freeGrid.
  function cutsLevel(state, grid, cx, cy) {
    const level = state.level;
    const w = level.w;
    const blocked = hiveMask(state);
    blocked[cy * w + cx] = 1;
    let open = 0;
    for (let i = 0; i < blocked.length; i++) {
      if (blocked[i] === 0 && grid[i] === 1) open++;
    }
    return reachCount(level, grid, blocked) < open;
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
    const grid = count > 0 ? freeGrid(state.level) : null;
    for (let n = 0; n < count; n++) {
      const candidates = hiveCandidates(state);
      let found = null;
      while (found === null && candidates.length > 0) {
        const i = rngInt(state.rng, candidates.length);
        const c = candidates[i];
        candidates.splice(i, 1);
        if (!cutsLevel(state, grid, c.x, c.y)) found = c;
      }
      if (found === null) break;
      const wait = difficulty(state.level.number, state.skill).spawnEvery - 1 + rngInt(state.rng, RULES.spawnJitter + 1);
      state.hives.push({ x: found.x, y: found.y, hp: skillRules(state.skill).hiveHits, wait: wait });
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

  // The step the player takes for the direction held (v0.5.0, D-16): that
  // direction when it is open. A refused diagonal slides along the part that
  // is open, sideways first. null when there is no step. Hunters do not slide.
  function playerStepFor(level, solid, x, y, dx, dy) {
    if (hiveStepOpen(level, solid, x, y, dx, dy)) return { dx: dx, dy: dy };
    if (dx === 0 || dy === 0) return null;
    if (hiveStepOpen(level, solid, x, y, dx, 0)) return { dx: dx, dy: 0 };
    if (hiveStepOpen(level, solid, x, y, 0, dy)) return { dx: 0, dy: dy };
    return null;
  }

  // Steps from every cell to the player's cell, as a table over the level
  // (row-major): -1 where there is no path, or where the path is longer than
  // `limit` steps when a limit is given. Cells are linked by the player's
  // step rule with hives solid (hiveStepOpen). It is local to one call and
  // never stored.
  function playerDistances(state, solid, limit) {
    const level = state.level;
    const w = level.w;
    const n = w * level.h;
    const most = limit === undefined ? n : limit;
    const grid = freeGrid(level);
    const dist = new Int32Array(n).fill(-1);
    const queue = new Int32Array(n);
    let tail = 0;
    queue[tail++] = state.player.y * w + state.player.x;
    dist[queue[0]] = 0;
    for (let head = 0; head < tail; head++) {
      const at = queue[head];
      const here = dist[at];
      if (here >= most) break;
      const x = at % w;
      for (let d = 0; d < 8; d++) {
        const dx = DIRS[d].dx;
        const dy = DIRS[d].dy;
        const nx = x + dx;
        if (nx < 0 || nx >= w) continue;
        const to = at + dy * w + dx;
        if (to < 0 || to >= n || grid[to] !== 1 || dist[to] >= 0 || solid[to] === 1) continue;
        if (dx !== 0 && dy !== 0) {
          const side = at + dx;
          const upright = at + dy * w;
          if (grid[side] !== 1 || grid[upright] !== 1 || solid[side] === 1 || solid[upright] === 1) continue;
        }
        dist[to] = here + 1;
        queue[tail++] = to;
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

  // Whether n is an integer of at least 0.
  function isCount(n) {
    return typeof n === 'number' && Number.isInteger(n) && n >= 0;
  }

  // The step of a hunter that hunts: one roll from 0 to 99; below
  // wanderPercent a random legal step (one more draw when there is a legal
  // cell), else the first direction, in DIRS order, that is one step nearer
  // the player and not held by a hunter. Returns the direction or -1.
  function chaseStep(state, solid, dist, hu, here, wanderPercent) {
    const w = state.level.w;
    if (rngInt(state.rng, 100) < wanderPercent) {
      const legal = [];
      for (let d = 0; d < 8; d++) {
        if (hunterCanGo(state, solid, hu, d)) legal.push(d);
      }
      return legal.length > 0 ? legal[rngInt(state.rng, legal.length)] : -1;
    }
    for (let d = 0; d < 8; d++) {
      if (hunterCanGo(state, solid, hu, d) && dist[(hu.y + DIRS[d].dy) * w + hu.x + DIRS[d].dx] === here - 1) return d;
    }
    return -1;
  }

  // The step of a calm hunter: one roll from 0 to 99. Below calmRestPercent
  // it stands still. Otherwise it keeps its heading, unless the heading is
  // blocked or the roll falls in the next calmTurnPercent, when it turns to a
  // random legal direction (one more draw when there is one).
  function calmStep(state, solid, hu) {
    const roll = rngInt(state.rng, 100);
    if (roll < RULES.calmRestPercent) return -1;
    const keep = Number.isInteger(hu.dir) && hu.dir >= 0 && hu.dir < 8;
    if (keep && roll >= RULES.calmRestPercent + RULES.calmTurnPercent && hunterCanGo(state, solid, hu, hu.dir)) return hu.dir;
    const legal = [];
    for (let d = 0; d < 8; d++) {
      if (hunterCanGo(state, solid, hu, d)) legal.push(d);
    }
    return legal.length > 0 ? legal[rngInt(state.rng, legal.length)] : -1;
  }

  // The step of a scared hunter: the legal direction that ends farthest from
  // the player, the first in DIRS order on a tie, and only one that does not
  // end nearer. No draw.
  function fleeStep(state, solid, dist, hu, here) {
    const w = state.level.w;
    let best = -1;
    let far = here;
    for (let d = 0; d < 8; d++) {
      if (!hunterCanGo(state, solid, hu, d)) continue;
      const there = dist[(hu.y + DIRS[d].dy) * w + hu.x + DIRS[d].dx];
      if (there > far) {
        far = there;
        best = d;
      }
    }
    return best;
  }

  // One hunter beat: every hunter, in array order and against live positions,
  // takes at most one step. A hunter on the player's cell stays and draws
  // nothing. A hunter without a mood always hunts: with no path to the
  // player it stays and draws nothing, otherwise it takes a chaseStep. A
  // hunter with a mood acts on it. 'calm': it wanders (calmStep) until its
  // path to the player is senses.notice steps or shorter, then it turns to
  // 'chase' and the event 'alert' is noted. 'chase': a chaseStep, until the
  // path is longer than senses.lose or gone, then it is 'calm' again.
  // 'scared': a fleeStep for each of its `scared` acts, then 'chase'.
  // senses defaults to the RULES distances. When every hunter has a mood the
  // paths are only searched as far as the senses reach, so a scared hunter
  // beyond them stands still. Returns how many hunters moved.
  function moveHunters(state, wanderPercent, senses) {
    if (typeof wanderPercent !== 'number' || !Number.isInteger(wanderPercent) || wanderPercent < 0 || wanderPercent > 100) {
      throw new RangeError('wanderPercent must be an integer from 0 to 100');
    }
    let notice = RULES.noticeDist;
    let lose = RULES.loseDist;
    if (senses !== undefined) {
      if (typeof senses !== 'object' || senses === null || !isCount(senses.notice) || !isCount(senses.lose)) {
        throw new RangeError('senses must be { notice, lose } with integers of at least 0');
      }
      notice = senses.notice;
      lose = senses.lose;
    }
    return actHunters(state, wanderPercent, notice, lose);
  }

  // The tick path gives a down interval. Until its first act, a hunter uses
  // the old shared beat. After that, wait counts the ticks before its act.
  // The direct moveHunters path runs one act for every hunter.
  function actHunters(state, wanderPercent, notice, lose, downTicks) {
    const hunters = state.hunters;
    if (hunters.length === 0) return 0;
    const scheduled = downTicks !== undefined;
    const firstBeat = scheduled && (state.tick + 1) % downTicks === 0;
    const w = state.level.w;
    const p = state.player;
    let solid;
    let dist;
    let moved = 0;
    for (let i = 0; i < hunters.length; i++) {
      const hu = hunters[i];
      if (scheduled) {
        const hasWait = isCount(hu.wait);
        if (!hasWait && !firstBeat) continue;
        if (hasWait && hu.wait > 0) {
          hu.wait -= 1;
          continue;
        }
        hu.wait = (hu.kind === 'shooter' ? 2 : 1) * downTicks - 1;
      }
      if (hu.x === p.x && hu.y === p.y) continue;
      if (dist === undefined) {
        solid = hiveMask(state);
        const moody = hunters.every(function (hunter) { return hunter.mood !== undefined; });
        dist = playerDistances(state, solid, moody ? Math.max(notice, lose) : undefined);
      }
      const here = dist[hu.y * w + hu.x];
      let to = -1;
      if (hu.mood === undefined) {
        if (here < 0) continue;
        to = chaseStep(state, solid, dist, hu, here, wanderPercent);
      } else if (hu.mood === 'scared') {
        to = here < 0 ? -1 : fleeStep(state, solid, dist, hu, here);
        hu.scared = isCount(hu.scared) && hu.scared > 1 ? hu.scared - 1 : 0;
        if (hu.scared === 0) hu.mood = 'chase';
      } else {
        if (hu.mood === 'calm' && here >= 0 && here <= notice) {
          hu.mood = 'chase';
          if (Array.isArray(state.events)) state.events.push('alert');
        } else if (hu.mood === 'chase' && (here < 0 || here > lose)) {
          hu.mood = 'calm';
        }
        to = hu.mood === 'chase' ? chaseStep(state, solid, dist, hu, here, wanderPercent) : calmStep(state, solid, hu);
      }
      if (to >= 0) {
        const d = DIRS[to];
        hu.x += d.dx;
        hu.y += d.dy;
        if (scheduled && d.dy === 0) hu.wait = (hu.kind === 'shooter' ? 2 : 1) * Math.round((2 * downTicks) / 3) - 1;
        if (hu.mood !== undefined) hu.dir = to;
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
    if (Array.isArray(state.bolts)) state.bolts.length = 0;
  }

  // -- spawning --

  // One spawn visit of every hive, in array order. limits is
  // { cap, every, jitter }, all integers. A hive whose wait is above 0 counts
  // it down by one. A hive whose wait is 0 makes an attempt: when fewer than
  // cap hunters are alive it picks, with one draw, among the cells next to it
  // that it could step to and that hold no hive, hunter, shot or the player,
  // and a calm hunter appears there, heading away from the hive; then, made
  // or not, its wait becomes
  // every - 1 plus a draw from 0 to jitter. A hive without a numeric wait is
  // inert. limits.shooterPercent (optional, a whole number from 0 to 100,
  // left out means 0): after the cell is picked and before the wait is drawn,
  // one roll from 0 to 99 below it makes the new hunter a shooter, with a
  // kind, an id (tick * 16 + the hive's index) and a cooldown of 0; at 0
  // there is no roll. Returns how many hunters were made. A bad limit throws
  // first.
  function spawnHunters(state, limits) {
    if (typeof limits !== 'object' || limits === null) throw new RangeError('limits must be an object');
    if (!Number.isInteger(limits.cap) || limits.cap < 0) throw new RangeError('cap must be an integer of at least 0');
    if (!Number.isInteger(limits.every) || limits.every < 1) throw new RangeError('every must be an integer of at least 1');
    if (!Number.isInteger(limits.jitter) || limits.jitter < 0) throw new RangeError('jitter must be an integer of at least 0');
    let share = 0;
    if (limits.shooterPercent !== undefined) {
      if (!Number.isInteger(limits.shooterPercent) || limits.shooterPercent < 0 || limits.shooterPercent > 100) {
        throw new RangeError('shooterPercent must be an integer from 0 to 100');
      }
      share = limits.shooterPercent;
    }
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
          const born = { x: hv.x + DIRS[d].dx, y: hv.y + DIRS[d].dy, mood: 'calm', dir: d, scared: 0 };
          if (share > 0 && rngInt(state.rng, 100) < share) {
            born.kind = 'shooter';
            born.id = state.tick * 16 + i;
            born.cool = 0;
          }
          state.hunters.push(born);
          made++;
        }
      }
      hv.wait = limits.every - 1 + rngInt(state.rng, limits.jitter + 1);
    }
    return made;
  }

  // Every hunter with a mood within scareRadius (Chebyshev) of the cell
  // (x, y) turns 'scared' for scareBeats of its own acts.
  function scareNear(state, x, y) {
    for (let i = 0; i < state.hunters.length; i++) {
      const hu = state.hunters[i];
      if (hu.mood === undefined) continue;
      if (Math.max(Math.abs(hu.x - x), Math.abs(hu.y - y)) > RULES.scareRadius) continue;
      hu.mood = 'scared';
      hu.scared = RULES.scareBeats;
    }
  }

  // How many cells each projectile moves in this tick: it adds the speed of
  // the skill (cells per boltPer ticks, down for every direction that changes
  // y, across otherwise) to its carry, and each whole boltPer is one cell. A
  // Map from the projectile to 0, 1 or 2; it is never stored.
  function dueBolts(state) {
    const cells = new Map();
    if (!Array.isArray(state.bolts)) return cells;
    const sk = SKILLS[skillIndex(state.skill)];
    for (let i = 0; i < state.bolts.length; i++) {
      const b = state.bolts[i];
      b.acc = (isCount(b.acc) ? b.acc : 0) + (DIRS[b.facing].dy === 0 ? sk.boltAcross : sk.boltDown);
      const n = Math.floor(b.acc / RULES.boltPer);
      b.acc -= n * RULES.boltPer;
      cells.set(b, n);
    }
    return cells;
  }

  // One sub-step of the flight: every projectile due for more than `sub`
  // cells moves one cell by the step rule with walls and hives solid, and is
  // removed when that step is refused (a wall, a hive, a corner of either,
  // the level edge). Hunters and shots do not stop it.
  function moveBolts(state, cells, sub) {
    const bolts = state.bolts;
    if (!Array.isArray(bolts) || bolts.length === 0) return;
    let solid = null;
    let kept = 0;
    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i];
      if (cells.get(b) > sub) {
        if (solid === null) solid = hiveMask(state);
        const d = DIRS[b.facing];
        if (!hiveStepOpen(state.level, solid, b.x, b.y, d.dx, d.dy)) continue;
        b.x += d.dx;
        b.y += d.dy;
      }
      bolts[kept] = b;
      kept++;
    }
    bolts.length = kept;
  }

  // A projectile and a player shot that stand on one cell cancel: every shot
  // and every projectile on that cell is removed, with no score and no event.
  // Crossing lines that never share a cell do not cancel.
  function cancelBolts(state) {
    const bolts = state.bolts;
    if (!Array.isArray(bolts) || bolts.length === 0 || state.shots.length === 0) return;
    const boltGone = bolts.map(function (b) { return indexAt(state.shots, b.x, b.y) >= 0; });
    const shotGone = state.shots.map(function (s) { return indexAt(bolts, s.x, s.y) >= 0; });
    let kept = 0;
    for (let i = 0; i < bolts.length; i++) {
      if (boltGone[i]) continue;
      bolts[kept] = bolts[i];
      kept++;
    }
    bolts.length = kept;
    kept = 0;
    for (let i = 0; i < state.shots.length; i++) {
      if (shotGone[i]) continue;
      state.shots[kept] = state.shots[i];
      kept++;
    }
    state.shots.length = kept;
  }

  // Every projectile on the player's cell is spent and counts as one hit.
  function boltHits(state) {
    const bolts = state.bolts;
    if (!Array.isArray(bolts) || bolts.length === 0) return 0;
    const p = state.player;
    let kept = 0;
    for (let i = 0; i < bolts.length; i++) {
      if (bolts[i].x === p.x && bolts[i].y === p.y) continue;
      bolts[kept] = bolts[i];
      kept++;
    }
    const hits = bolts.length - kept;
    bolts.length = kept;
    return hits;
  }

  // The shooters fire, in array order. A shooter fires one projectile when
  // its mood is 'chase', the hunters do not gloat, its cooldown is 0, none of
  // its projectiles is in flight, and the player stands on one of the eight
  // lines from it, at most shooterRange cells away, with every step to the
  // player passing the step rule with hives solid (walls, hives, and the
  // corner rule on a diagonal). The projectile stands on the cell next to the
  // shooter on that line; the cooldown is shooterCooldown. No draw. Returns
  // whether any shooter fired.
  function fireShooters(state) {
    const p = state.player;
    let solid = null;
    let fired = false;
    for (let i = 0; i < state.hunters.length; i++) {
      const hu = state.hunters[i];
      if (hu.kind !== 'shooter' || hu.mood !== 'chase' || state.gloat > 0 || hu.cool !== 0 || !isCount(hu.id)) continue;
      const ax = p.x - hu.x;
      const ay = p.y - hu.y;
      const n = Math.max(Math.abs(ax), Math.abs(ay));
      if (n < 1 || n > RULES.shooterRange || (ax !== 0 && ay !== 0 && Math.abs(ax) !== Math.abs(ay))) continue;
      if (Array.isArray(state.bolts) && state.bolts.some(function (b) { return b.by === hu.id; })) continue;
      const dx = Math.sign(ax);
      const dy = Math.sign(ay);
      if (solid === null) solid = hiveMask(state);
      let clear = true;
      for (let k = 0; k < n && clear; k++) clear = hiveStepOpen(state.level, solid, hu.x + k * dx, hu.y + k * dy, dx, dy);
      if (!clear) continue;
      if (!Array.isArray(state.bolts)) state.bolts = [];
      state.bolts.push({ x: hu.x + dx, y: hu.y + dy, facing: facingOf(dx, dy), acc: 0, by: hu.id });
      hu.cool = RULES.shooterCooldown;
      fired = true;
    }
    return fired;
  }

  // Exactly one tick, in place. A bad input throws before anything changes.
  // A refused move (wall, corner, edge) leaves everything but the tick as it
  // was, and does not start the move timer. A refused fire (shot cap, start
  // cell not enterable) does the same. A hive is solid to the player, like a
  // wall, and a diagonal step past one cuts its corner. A refused diagonal
  // slides along a free side (playerStepFor); the facing and the step time are
  // those of the step taken. Order: move, a
  // pickup, a projectile on the player's cell is a hit, fire, then two sub-steps of
  // flight (shots move, a shot and a projectile on one cell cancel, hits
  // resolve, projectiles move, they cancel again, a projectile on the
  // player's cell is a hit), due hunters act, hits resolve
  // again, score, scare, shooters fire (a new projectile cancels and hits at
  // once), contact, hives spawn, level clear, cooldowns count down. Each
  // hunter or hive a shot destroys adds scoreHunter (scoreShooter for a
  // shooter) or scoreHive to the score, once, scaled by the skill; hunters
  // near a destroyed hunter are scared. Each contact and each projectile hit
  // costs one life (never below 0): with lives left the player
  // respawns, every projectile is removed and the hunters gloat, at zero the status becomes 'over',
  // nothing respawns and no hive spawns that tick. A state whose status is
  // 'over' only counts the tick, after its input is checked. A tick that
  // destroys the last hive of a 'play' state sets the status to 'clear' and
  // adds the level bonus (scoreLevel times the level number, scaled by the
  // skill); nextLevel moves on. The level number and the skill set the hunter
  // beat, the hunter cap, the spawn interval and the hunters' senses.
  // state.events is replaced each tick by the names of what happened in it:
  // 'fire', 'kill', 'hiveHit', 'hiveDown', 'alert', 'lifeLost', 'spawn',
  // 'levelClear', 'shooterFire', 'powerUp', 'powerUpTaken', 'powerUpEnd'. A state may carry a plain `tuning`
  // object (a test seam, never made by newGame) to override either share.
  function step(state, input) {
    const move = readInput(input);
    const level = difficulty(state.level.number, state.skill);
    const skill = skillRules(state.skill);
    const events = [];
    state.events = events;
    if (state.status === 'over') {
      state.tick += 1;
      return state;
    }
    if (state.gloat > 0) state.gloat -= 1;
    const p = state.player;
    if (p.moveWait > 0) {
      p.moveWait -= 1;
    } else if (move.dx !== 0 || move.dy !== 0) {
      const to = playerStepFor(state.level, hiveMask(state), p.x, p.y, move.dx, move.dy);
      if (to !== null) {
        p.x += to.dx;
        p.y += to.dy;
        p.facing = facingOf(to.dx, to.dy);
        p.moveWait = playerStepTicks(to.dy) - 1;
        if (Array.isArray(state.powerUps)) {
          const at = indexAt(state.powerUps, p.x, p.y);
          if (at >= 0) {
            state.powerUps.splice(at, 1);
            state.gun = RULES.gunTicks;
            events.push('powerUpTaken');
          }
        }
      }
    }
    agePowerUps(state);
    let bolted = boltHits(state);
    let fresh = [];
    if (move.fire && shotSlots(state.shots) < RULES.shotCap) {
      // Aiming never turns the player: the facing is read after the move.
      const facing = move.aim === undefined ? p.facing : move.aim;
      if (state.gun > 0) fresh = waveStart(state, facing);
      else {
        const ordinary = shotStart(state, facing);
        if (ordinary !== null) fresh.push(ordinary);
      }
    }
    if (fresh.length > 0) {
      state.shots.push(...fresh);
      events.push('fire');
    }
    const huntersBefore = state.hunters.slice();
    const hivesBefore = state.hives.slice();
    const hpBefore = hivesBefore.map(function (hv) { return hv.hp; });
    const first = { hunters: 0, hives: 0 };
    const flying = dueBolts(state);
    for (let sub = 0; sub < RULES.shotSpeedAcross; sub++) {
      moveShots(state, fresh, sub >= RULES.shotSpeed);
      cancelBolts(state);
      const hit = resolveShotHits(state);
      first.hunters += hit.hunters;
      first.hives += hit.hives;
      moveBolts(state, flying, sub);
      cancelBolts(state);
      bolted += boltHits(state);
    }
    actHunters(state, RULES.hunterWanderPercent, skill.noticeDist, skill.loseDist, level.hunterMoveEvery);
    const second = resolveShotHits(state);
    const kills = first.hunters + second.hunters;
    const downed = first.hives + second.hives;
    let shooterKills = 0;
    if (kills > 0) {
      for (let i = 0; i < huntersBefore.length; i++) {
        if (state.hunters.indexOf(huntersBefore[i]) < 0 && huntersBefore[i].kind === 'shooter') shooterKills++;
      }
    }
    // A shooter's award is scaled and rounded down for each shooter; the rest is as it was.
    state.score += (((kills - shooterKills) * RULES.scoreHunter + downed * RULES.scoreHive) * skill.scorePercent) / 100
      + shooterKills * Math.floor((RULES.scoreShooter * skill.scorePercent) / 100);
    const tuning = state.tuning;
    if (kills > 0) {
      events.push('kill');
      const override = tuning && tuning.dropPercent;
      const dropPercent = Number.isInteger(override) && override >= 0 && override <= 100 ? override : SKILLS[skillIndex(state.skill)].dropPercent;
      let dropped = false;
      for (let i = 0; i < huntersBefore.length; i++) {
        const hunter = huntersBefore[i];
        if (state.hunters.indexOf(hunter) >= 0) continue;
        scareNear(state, hunter.x, hunter.y);
        if (dropPercent > 0 && rngInt(state.rng, 100) < dropPercent) {
          leavePowerUp(state, hunter.x, hunter.y);
          dropped = true;
        }
      }
      if (dropped) events.push('powerUp');
    }
    if (fireShooters(state)) {
      events.push('shooterFire');
      cancelBolts(state);
      bolted += boltHits(state);
    }
    if (downed > 0) {
      events.push('hiveDown');
    } else {
      for (let i = 0; i < hivesBefore.length; i++) {
        if (hivesBefore[i].hp < hpBefore[i]) {
          events.push('hiveHit');
          break;
        }
      }
    }
    const touched = resolveContact(state) + bolted;
    state.contacts += bolted;
    if (touched > 0) {
      state.lives = Math.max(0, state.lives - touched);
      if (state.gun > 0) state.gun = 0;
      events.push('lifeLost');
      if (state.lives > 0) {
        respawn(state);
        state.gloat = RULES.gloatTicks;
      } else {
        state.status = 'over';
      }
    }
    const share = typeof tuning === 'object' && tuning !== null && Number.isInteger(tuning.shooterPercent) && tuning.shooterPercent >= 0 && tuning.shooterPercent <= 100 ? tuning.shooterPercent : level.shooterPercent;
    if (state.status !== 'over' && spawnHunters(state, { cap: level.hunterCap, every: level.spawnEvery, jitter: RULES.spawnJitter, shooterPercent: share }) > 0) events.push('spawn');
    if (downed > 0 && state.hives.length === 0 && state.status === 'play') {
      state.status = 'clear';
      clearLevelTransients(state);
      state.score += (RULES.scoreLevel * state.level.number * skill.scorePercent) / 100;
      events.push('levelClear');
    }
    for (let i = 0; i < state.hunters.length; i++) {
      if (state.hunters[i].kind === 'shooter' && isCount(state.hunters[i].cool) && state.hunters[i].cool > 0) state.hunters[i].cool -= 1;
    }
    if (state.gun > 0) {
      state.gun -= 1;
      if (state.gun === 0) events.push('powerUpEnd');
    }
    state.tick += 1;
    return state;
  }

  // These objects disappear as soon as the level ends. Ordinary shots are
  // replaced when nextLevel builds the new board, as before.
  function clearLevelTransients(state) {
    if (Array.isArray(state.bolts)) state.bolts.length = 0;
    if (Array.isArray(state.powerUps)) state.powerUps.length = 0;
    let kept = 0;
    for (let i = 0; i < state.shots.length; i++) {
      const shot = state.shots[i];
      if (shot.wave === undefined) state.shots[kept++] = shot;
    }
    state.shots.length = kept;
  }

  // Puts the hives of the level now in state.level: difficulty(number).hiveCount
  // of them, or fewer when the level has no room. Returns how many were placed.
  // A level that got none is already won, so the status becomes 'clear' and the
  // flow moves on instead of stalling.
  function beginLevel(state) {
    const placed = placeHives(state, difficulty(state.level.number, state.skill).hiveCount);
    if (placed === 0) {
      state.status = 'clear';
      clearLevelTransients(state);
    }
    return placed;
  }

  // The step after a clear: a new maze from the running RNG (no reseed), the
  // player back on its start, shots, hunters and hives replaced, then the
  // hives of the new level. Score, lives, contacts, tick, seed and skill
  // carry over; `since` becomes the tick now and the gloat ends.
  // Anything but a 'clear' state throws a RangeError and is left untouched.
  function nextLevel(state) {
    if (state.status !== 'clear') throw new RangeError("nextLevel needs a state whose status is 'clear'");
    const number = state.level.number + 1;
    difficulty(number, state.skill);
    const level = generateLevel(state.rng, number);
    state.level = level;
    state.player = { x: level.start.x, y: level.start.y, facing: RULES.initialFacing, moveWait: 0 };
    state.shots = [];
    if (Array.isArray(state.bolts)) state.bolts = [];
    if (Array.isArray(state.powerUps)) state.powerUps = [];
    state.hunters = [];
    state.hives = [];
    state.since = state.tick;
    state.gloat = 0;
    state.status = 'play';
    beginLevel(state);
    return state;
  }

  // -- lighting (v0.5.0, brief revision 4) --
  // What the player sees. It changes what is drawn and nothing that happens:
  // none of it is kept in the game state.

  // Cells this many columns and rows from the player are in sight, walls or not.
  const NEAR_SIGHT = 3;

  // Whether the straight line from the middle of (x0, y0) to the middle of
  // (x1, y1) crosses no wall. Through the exact corner of a wall it is
  // blocked, as a diagonal step is. Whole numbers only.
  function sightLine(level, x0, y0, x1, y1) {
    const nx = Math.abs(x1 - x0);
    const ny = Math.abs(y1 - y0);
    const sx = Math.sign(x1 - x0);
    const sy = Math.sign(y1 - y0);
    let x = x0;
    let y = y0;
    for (let i = 0, j = 0; i < nx || j < ny;) {
      // Below 0 the line leaves the cell by a side column, above by a row, at 0 by a corner.
      const side = (2 * i + 1) * ny - (2 * j + 1) * nx;
      if (side === 0 && (!isFree(level, x + sx, y) || !isFree(level, x, y + sy))) return false;
      if (side <= 0) {
        x += sx;
        i++;
      }
      if (side >= 0) {
        y += sy;
        j++;
      }
      if (!isFree(level, x, y)) return false;
    }
    return true;
  }

  // 1 for every cell in sight from (px, py), row-major over the level. A floor
  // cell is in sight by an unblocked line or within NEAR_SIGHT; a wall when
  // it is that near or any of the eight cells beside it is floor in sight.
  function sightFrom(level, px, py) {
    const w = level.w;
    const h = level.h;
    const out = new Uint8Array(w * h);
    function near(x, y) {
      return Math.abs(x - px) <= NEAR_SIGHT && Math.abs(y - py) <= NEAR_SIGHT;
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (isFree(level, x, y) && (near(x, y) || sightLine(level, px, py, x, y))) out[y * w + x] = 1;
      }
    }
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (isFree(level, x, y)) continue;
        let seen = near(x, y);
        for (let d = 0; d < 8 && !seen; d++) {
          const bx = x + DIRS[d].dx;
          const by = y + DIRS[d].dy;
          seen = isFree(level, bx, by) && out[by * w + bx] === 1;
        }
        if (seen) out[y * w + x] = 1;
      }
    }
    return out;
  }

  // The memory of one view: what is in sight now (`now`), what has been in
  // sight on this level (`seen`) and the drops that have been.
  function createSight() {
    return { level: null, x: -1, y: -1, now: null, seen: null, drops: new WeakSet() };
  }

  // Brings the memory up to date with game g and returns it. Another level (a
  // new level or a new game) forgets what was seen; the same one keeps it.
  function updateSight(sight, g) {
    const level = g.level;
    const p = g.player;
    if (sight.level !== level) {
      sight.level = level;
      sight.seen = new Uint8Array(level.w * level.h);
      sight.drops = new WeakSet();
      sight.now = null;
    }
    if (sight.now === null || sight.x !== p.x || sight.y !== p.y) {
      sight.x = p.x;
      sight.y = p.y;
      sight.now = sightFrom(level, p.x, p.y);
      for (let i = 0; i < sight.now.length; i++) {
        if (sight.now[i] === 1) sight.seen[i] = 1;
      }
    }
    if (Array.isArray(g.powerUps)) {
      g.powerUps.forEach(function (drop) {
        if (sight.now[drop.y * level.w + drop.x] === 1) sight.drops.add(drop);
      });
    }
    return sight;
  }

  // -- settings and the score table --

  // The switchable sound effects, in the order of the settings screen and of
  // the saved settings. Each name is also an event name.
  const SFX = Object.freeze(['fire', 'kill', 'hiveHit', 'hiveDown', 'spawn', 'alert', 'lifeLost', 'levelClear', 'gameOver', 'highScore', 'menu', 'shooterFire', 'powerUp']);
  // The first SAVED_BITS switches are the ones v0.2.1 saved, one bit each (0 to 2047);
  // later switches are saved by the text of the settings only when they are off.
  const SAVED_BITS = 11;
  const ZOOM_MAX = 8;
  const VOLUME_MAX = 5;
  // The two ways the view follows the player (v0.2.1): SMOOTH glides it
  // between steps, STEP jumps a whole cell as v0.2.0 did. Index 0 is the default.
  const SCROLLS = Object.freeze(['SMOOTH', 'STEP']);

  // Fresh settings: skill is an index into SKILLS; zoom is the pixel scale of
  // the playing view, 0 for automatic; sound is the master switch and sfx has
  // one switch for each SFX name; name is the last initials entered; scroll
  // is an index into SCROLLS (0, SMOOTH, glides the view); lighting hides
  // what is out of sight on the desktop layout (v0.5.0).
  function defaultSettings() {
    const sfx = {};
    for (let i = 0; i < SFX.length; i++) sfx[SFX[i]] = true;
    return { skill: DEFAULT_SKILL, zoom: 0, sound: true, volume: 3, sfx: sfx, name: '', scroll: 0, lighting: true, seen: false };
  }

  // Where a score would enter the table (0 is the top), or -1 when it would
  // not: a score of 0 never does, and a full table needs a higher score than
  // its last entry. An equal score goes below the entries already there.
  function scoreRank(scores, score) {
    if (!Array.isArray(scores)) throw new RangeError('scores must be an array');
    if (typeof score !== 'number' || !Number.isSafeInteger(score) || score < 0) throw new RangeError('score must be a whole number of at least 0');
    if (score === 0) return -1;
    let at = 0;
    while (at < scores.length && scores[at].score >= score) at++;
    return at < RULES.scoreSlots ? at : -1;
  }

  // Inserts { name, score, level, skill } into the table and trims it to
  // scoreSlots entries. Returns the rank it took, or -1 when it did not enter.
  function addScore(scores, entry) {
    const at = scoreRank(scores, entry.score);
    if (at < 0) return -1;
    scores.splice(at, 0, { name: entry.name, score: entry.score, level: entry.level, skill: entry.skill });
    if (scores.length > RULES.scoreSlots) scores.length = RULES.scoreSlots;
    return at;
  }

  // -- flow: title, settings, scores, about, playing, paused, entry, game over --

  const FLOW_MODES = Object.freeze(['title', 'settings', 'scores', 'about', 'playing', 'paused', 'entry', 'gameover', 'intro', 'reminder', 'howto', 'effects']);
  const TITLE_ITEMS = TITLE_LABELS.length;
  const PAUSE_ITEMS = 3;
  // The SETTINGS rows in the order drawn (v0.6.0, amendment 1). The desktop
  // layout alone shows LIGHTING.
  const HOW_ROW = 0;
  const SKILL_ROW = 1;
  const ZOOM_ROW = 2;
  const SOUND_ROW = 3;
  const VOLUME_ROW = 4;
  const EFFECTS_ROW = 5;
  const SCROLL_ROW = 6;
  const LIGHTING_ROW = 7;
  const BACK_ROW = 8;
  const SETTINGS_ITEMS = BACK_ROW + 1;

  // A flow is plain data. mode is one of FLOW_MODES. game is null until a
  // game starts. rng makes the seed of each new game, so one seed fixes a
  // whole run of games. settings and scores are the saved data. cursor is
  // the highlighted menu row; back is the mode the settings screen returns
  // to; entry is the initials typed so far; rank is the table row the last
  // game took, or -1; events names what the last step did, for the sounds;
  // autoZoom is the pixel scale that automatic zoom stands for (the page
  // sets it). v0.6.0 (D-18): a page also sets firstPlay, { reminder }, to have
  // a player who has not seen the instructions shown them before the first
  // game; reminder says whether the reminder follows. A flow without it starts
  // games at once.
  function createFlow(seed) {
    return {
      mode: 'title',
      game: null,
      rng: createRng(seed),
      settings: defaultSettings(),
      scores: [],
      cursor: 0,
      back: 'title',
      entry: '',
      rank: -1,
      events: [],
      autoZoom: 2,
    };
  }

  function clampInt(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  // The flow input beyond the game's own { dx, dy, fire }: enter, pause,
  // escape and mute are presses made in this step; menuX, menuY and zoom are
  // -1, 0 or 1; typed is a list of characters and 'Backspace'. A missing
  // field means no press. A bad field throws a RangeError.
  function readFlowInput(input) {
    const move = readInput(input);
    const out = { dx: move.dx, dy: move.dy, fire: move.fire, enter: false, click: false, pause: false, escape: false, mute: false, menuX: 0, menuY: 0, zoom: 0, typed: [] };
    if (move.aim !== undefined) out.aim = move.aim;
    if (input === undefined) return out;
    out.enter = flagOf(input.enter, 'enter');
    out.click = flagOf(input.click, 'click');
    out.pause = flagOf(input.pause, 'pause');
    out.escape = flagOf(input.escape, 'escape');
    out.mute = flagOf(input.mute, 'mute');
    out.menuX = axisOf(input.menuX, 'menuX');
    out.menuY = axisOf(input.menuY, 'menuY');
    out.zoom = axisOf(input.zoom, 'zoom');
    if (input.typed !== undefined) {
      if (!Array.isArray(input.typed)) throw new RangeError('typed must be an array');
      for (let i = 0; i < input.typed.length; i++) {
        if (typeof input.typed[i] !== 'string') throw new RangeError('typed must hold strings');
      }
      out.typed = input.typed;
    }
    return out;
  }

  // Moves the menu cursor by dy over n rows, wrapping, and notes the blip.
  function moveCursor(flow, dy, n) {
    if (dy === 0) return;
    flow.cursor = (((flow.cursor + dy) % n) + n) % n;
    flow.events.push('menu');
  }

  function changeSkill(flow, delta, wrap) {
    const n = SKILLS.length;
    const next = wrap ? (flow.settings.skill + delta + n) % n : clampInt(flow.settings.skill + delta, 0, n - 1);
    if (next === flow.settings.skill) return;
    flow.settings.skill = next;
    flow.events.push('menu');
  }

  // Zoom in or out by one pixel scale. Automatic zoom first becomes the scale
  // it stands for.
  function changeZoom(flow, delta) {
    const now = flow.settings.zoom > 0 ? flow.settings.zoom : clampInt(flow.autoZoom, 1, ZOOM_MAX);
    const next = clampInt(now + delta, 1, ZOOM_MAX);
    if (next === flow.settings.zoom) return;
    flow.settings.zoom = next;
    flow.events.push('menu');
  }

  // Changes row `row` of the settings screen by delta (-1 or 1; Enter counts
  // as 1). With wrap, a mouse click, a value at its last goes to its first.
  // A row without a value stays as it is.
  function changeSetting(flow, row, delta, wrap) {
    const st = flow.settings;
    if (row === SKILL_ROW) {
      changeSkill(flow, delta, wrap);
    } else if (row === ZOOM_ROW) {
      const next = wrap && st.zoom === ZOOM_MAX ? 0 : clampInt(st.zoom + delta, 0, ZOOM_MAX);
      if (next !== st.zoom) {
        st.zoom = next;
        flow.events.push('menu');
      }
    } else if (row === SOUND_ROW) {
      st.sound = !st.sound;
      flow.events.push('menu');
    } else if (row === VOLUME_ROW) {
      const next = wrap && st.volume === VOLUME_MAX ? 1 : clampInt(st.volume + delta, 1, VOLUME_MAX);
      if (next !== st.volume) {
        st.volume = next;
        flow.events.push('menu');
      }
    } else if (row === SCROLL_ROW) {
      st.scroll = st.scroll === 1 ? 0 : 1;
      flow.events.push('menu');
    } else if (row === LIGHTING_ROW) {
      st.lighting = !st.lighting;
      flow.events.push('menu');
    }
  }

  // Switches the sound effect of row `row` of the SOUND EFFECTS screen.
  // Switching it on plays it once as a sample.
  function toggleEffect(flow, row) {
    const name = SFX[row];
    flow.settings.sfx[name] = !flow.settings.sfx[name];
    if (flow.settings.sfx[name]) flow.events.push(name);
  }

  function startGame(flow) {
    const game = newGame(rngNext(flow.rng), flow.settings.skill);
    beginLevel(game);
    flow.game = game;
    flow.mode = 'playing';
    flow.rank = -1;
    flow.entry = '';
    flow.events.push('start');
  }

  // The game is finished: a score that enters the table asks for initials
  // first, any other goes straight to game over.
  function finishGame(flow) {
    flow.events.push('gameOver');
    flow.rank = -1;
    if (scoreRank(flow.scores, flow.game.score) >= 0) {
      flow.mode = 'entry';
      flow.entry = flow.settings.name;
    } else {
      flow.mode = 'gameover';
    }
  }

  // Pauses a running game; anything else is left alone. Returns whether it
  // paused. The page calls this when the window loses focus.
  function pauseFlow(flow) {
    if (flow.mode !== 'playing') return false;
    flow.mode = 'paused';
    flow.cursor = 0;
    return true;
  }

  function nameChar(ch) {
    return ch.length === 1 && ((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9'));
  }

  // One flow step, in place. The input is the game's { dx, dy, fire } plus the
  // fields of readFlowInput; a press means pressed in this step (finding the
  // key edge is the caller's job). A bad input or a corrupt mode throws a
  // RangeError before anything changes. flow.events is replaced each step.
  // title: a five-row menu (start, difficulty, settings, high scores, about); enter
  // on the first row starts a new game (no tick runs). settings: one row per
  // setting; left, right and enter change the row, escape goes back; enter
  // opens HOW TO PLAY and SOUND EFFECTS. effects: one switch per sound effect
  // and BACK; enter on BACK or escape returns to settings.
  // scores and about: enter or escape returns to the title. playing: pause or escape
  // pauses (no tick runs); otherwise exactly one step of the game, enter
  // ignored; then game over ends the game and a cleared level starts the
  // next one. paused: a three-row menu (resume, settings, end game); pause or
  // escape resumes. entry: typed letters and digits make the initials, enter
  // records the score, escape skips. gameover: enter returns to the title
  // and drops the game. intro (the instructions before a first game) and
  // reminder: enter goes on, and nothing else does anything. howto is the
  // instructions opened from SETTINGS: enter returns there. mute flips the master sound switch anywhere but in
  // entry; zoom changes the playing view while playing or paused.
  function flowStep(flow, input) {
    const inp = readFlowInput(input);
    if (FLOW_MODES.indexOf(flow.mode) < 0) throw new RangeError('flow mode must be one of ' + FLOW_MODES.join(', '));
    flow.events = [];
    if (inp.mute && flow.mode !== 'entry') flow.settings.sound = !flow.settings.sound;
    if (flow.mode === 'title') {
      moveCursor(flow, inp.menuY, TITLE_ITEMS);
      if (flow.cursor === 1 && inp.menuX !== 0) changeSkill(flow, inp.menuX, false);
      if (inp.enter) {
        if (flow.cursor === 0 && flow.firstPlay && !flow.settings.seen) {
          flow.mode = 'intro';
          flow.events.push('menu');
        } else if (flow.cursor === 0) {
          startGame(flow);
        } else if (flow.cursor === 1) {
          changeSkill(flow, 1, true);
        } else if (flow.cursor === 2) {
          flow.mode = 'settings';
          flow.back = 'title';
          flow.cursor = 0;
          flow.events.push('menu');
        } else {
          flow.mode = flow.cursor === 3 ? 'scores' : 'about';
          flow.events.push('menu');
        }
      }
    } else if (flow.mode === 'intro') {
      if (inp.enter) {
        flow.settings.seen = true;
        if (flow.firstPlay && flow.firstPlay.reminder) {
          flow.mode = 'reminder';
          flow.events.push('menu');
        } else {
          startGame(flow);
        }
      }
    } else if (flow.mode === 'reminder') {
      if (inp.enter) startGame(flow);
    } else if (flow.mode === 'howto') {
      // The instructions from SETTINGS: no reminder, and back to their row.
      if (inp.enter) {
        flow.settings.seen = true;
        flow.mode = 'settings';
        flow.cursor = HOW_ROW;
        flow.events.push('menu');
      }
    } else if (flow.mode === 'settings') {
      moveCursor(flow, inp.menuY, SETTINGS_ITEMS);
      if (inp.escape || (inp.enter && flow.cursor === BACK_ROW)) {
        flow.mode = flow.back === 'paused' ? 'paused' : 'title';
        flow.cursor = flow.mode === 'paused' ? 1 : 2;
        flow.events.push('menu');
      } else if (inp.enter && flow.cursor === HOW_ROW) {
        flow.mode = 'howto';
        flow.events.push('menu');
      } else if (inp.enter && flow.cursor === EFFECTS_ROW) {
        flow.mode = 'effects';
        flow.cursor = 0;
        flow.events.push('menu');
      } else if (inp.menuX !== 0) {
        changeSetting(flow, flow.cursor, inp.menuX);
      } else if (inp.enter) {
        changeSetting(flow, flow.cursor, 1, inp.click);
      }
    } else if (flow.mode === 'effects') {
      moveCursor(flow, inp.menuY, SFX.length + 1);
      const last = flow.cursor === SFX.length;
      if (inp.escape || (inp.enter && last)) {
        flow.mode = 'settings';
        flow.cursor = EFFECTS_ROW;
        flow.events.push('menu');
      } else if (!last && (inp.enter || inp.menuX !== 0)) {
        toggleEffect(flow, flow.cursor);
      }
    } else if (flow.mode === 'scores' || flow.mode === 'about') {
      if (inp.enter || inp.escape) {
        flow.mode = 'title';
        flow.events.push('menu');
      }
    } else if (flow.mode === 'playing') {
      if (inp.zoom !== 0) changeZoom(flow, inp.zoom);
      if (inp.pause || inp.escape) {
        pauseFlow(flow);
        flow.events.push('pause');
      } else {
        step(flow.game, { dx: inp.dx, dy: inp.dy, fire: inp.fire, aim: inp.aim });
        for (let i = 0; i < flow.game.events.length; i++) flow.events.push(flow.game.events[i]);
        if (flow.game.status === 'over') finishGame(flow);
        else if (flow.game.status === 'clear') nextLevel(flow.game);
      }
    } else if (flow.mode === 'paused') {
      if (inp.zoom !== 0) changeZoom(flow, inp.zoom);
      moveCursor(flow, inp.menuY, PAUSE_ITEMS);
      if (inp.pause || inp.escape || (inp.enter && flow.cursor === 0)) {
        flow.mode = 'playing';
        flow.events.push('pause');
      } else if (inp.enter && flow.cursor === 1) {
        flow.mode = 'settings';
        flow.back = 'paused';
        flow.cursor = 0;
        flow.events.push('menu');
      } else if (inp.enter) {
        finishGame(flow);
      }
    } else if (flow.mode === 'entry') {
      for (let i = 0; i < inp.typed.length; i++) {
        const ch = inp.typed[i];
        if (ch === 'Backspace') flow.entry = flow.entry.slice(0, -1);
        else if (nameChar(ch) && flow.entry.length < RULES.nameLength) flow.entry += ch;
      }
      if (inp.escape) {
        flow.mode = 'gameover';
      } else if (inp.enter && flow.entry.length > 0) {
        flow.settings.name = flow.entry;
        flow.rank = addScore(flow.scores, { name: flow.entry, score: flow.game.score, level: flow.game.level.number, skill: flow.game.skill });
        flow.mode = 'gameover';
        flow.events.push('highScore');
      }
    } else if (inp.enter) {
      flow.game = null;
      flow.mode = 'title';
      flow.cursor = 0;
      flow.events.push('menu');
    }
    return flow;
  }

  // END SIMULATION

  // ---- INPUT -------------------------------------------------------------
  // Keyboard sampling and touch input. bindTouch takes the canvas as a
  // parameter and registers listeners on it. Held keys
  // are kept as a set and sampled once per tick (CTL-5). Every other use of a
  // key is a press: Enter, pause, escape and mute once per key-down (CTL-6),
  // the menu keys (arrows and W A S D) and the zoom keys also on the
  // keyboard's own repeat.
  // Presses wait in one list and reach the flow one per tick in the order
  // they were made, so a late frame loses none and reorders none.

  // Direction contributed by each mapped key (CTL-1, CTL-2).
  const KEY_VECTORS = Object.freeze({
    ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
    Home: [-1, -1], PageUp: [1, -1], End: [-1, 1], PageDown: [1, 1],
    q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
    w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  });

  // The arrow each movement letter stands for.
  const LETTER_ARROWS = Object.freeze({ w: 'ArrowUp', s: 'ArrowDown', a: 'ArrowLeft', d: 'ArrowRight' });

  // Keys that make one press per key-down, and keys that also repeat.
  const EDGE_KEYS = Object.freeze({ Enter: true, Pause: true, Escape: true, Mute: true });
  const PRESS_KEYS = Object.freeze({ ArrowUp: true, ArrowDown: true, ArrowLeft: true, ArrowRight: true, w: true, a: true, s: true, d: true, ZoomIn: true, ZoomOut: true });
  // Keys that change the screen: a held arrow stops repeating when one goes down.
  const SCREEN_KEYS = Object.freeze({ Enter: true, Pause: true, Escape: true });
  const TYPED_MAX = 16;
  const PRESSED_MAX = 32;

  // The sample field each press sets, and the value it sets it to.
  const PRESS_FIELDS = Object.freeze({
    Enter: ['enter', true], Pause: ['pause', true], Escape: ['escape', true], Mute: ['mute', true],
    ArrowUp: ['menuY', -1], ArrowDown: ['menuY', 1], ArrowLeft: ['menuX', -1], ArrowRight: ['menuX', 1],
    w: ['menuY', -1], s: ['menuY', 1], a: ['menuX', -1], d: ['menuX', 1],
    ZoomIn: ['zoom', 1], ZoomOut: ['zoom', -1],
  });

  // The mapped name of a key event, or null for any key the game ignores.
  function keyName(event) {
    if (typeof event !== 'object' || event === null) return null;
    const k = event.key;
    if (typeof k !== 'string') return null;
    if (k === ' ' || k === 'Spacebar') return 'Space';
    if (k === 'Enter') return 'Enter';
    if (k === 'Escape' || k === 'Esc') return 'Escape';
    if (k === 'p' || k === 'P') return 'Pause';
    if (k === 'm' || k === 'M') return 'Mute';
    if (k === '+' || k === '=') return 'ZoomIn';
    if (k === '-' || k === '_') return 'ZoomOut';
    if (Object.prototype.hasOwnProperty.call(KEY_VECTORS, k)) return k;
    if (k.length === 1 && Object.prototype.hasOwnProperty.call(KEY_VECTORS, k.toLowerCase())) return k.toLowerCase();
    return null;
  }

  // The keys held now, the presses that wait (in the order made), whether
  // an Enter is among them, the characters typed since the last sample, the
  // repeating keys that may still repeat (those that went down after the
  // last screen key), the letter and digit keys that are down (mapped or
  // not), and those among them whose repeat types nothing.
  function createKeys() {
    return { held: {}, edge: false, pressed: [], typed: [], fresh: {}, typing: {}, silent: {} };
  }

  // Which physical key typed: its code, which stays the same when Shift
  // changes the character, or else the character in upper case.
  function typingKey(event) {
    return typeof event.code === 'string' && event.code !== '' ? event.code : typedChar(event);
  }

  // Whether the key can type a letter or a digit: it does now, or it is on a
  // letter or digit place and may once a modifier is let go.
  function typingPlace(event) {
    const ch = typedChar(event);
    return (ch !== null && ch !== 'Backspace') || /^(Key[A-Z]|Digit[0-9]|Numpad[0-9])$/.test(event.code);
  }

  // The character a key types into the initials, or null: a letter (made
  // upper case), a digit or 'Backspace'.
  function typedChar(event) {
    const k = event.key;
    if (typeof k !== 'string') return null;
    if (k === 'Backspace') return k;
    if (k.length !== 1) return null;
    const up = k.toUpperCase();
    return (up >= 'A' && up <= 'Z') || (up >= '0' && up <= '9') ? up : null;
  }

  // A key went down. Returns true when the key is one the game maps (the page
  // should then stop its default action). A key with ctrl, meta or alt held is
  // left to the browser. A key that was up makes one press; an Enter right
  // behind a waiting Enter is the same press. The keyboard's repeat of a held arrow or zoom
  // key makes a further press when none of that key is waiting, so a held key
  // never builds a backlog, and only until Enter, pause or escape goes down:
  // an arrow held for the game does not run through the menu that follows.
  // Letters, digits and Backspace are also kept as typed characters, mapped
  // or not, except the repeat of a silenced key.
  function pressKey(keys, event) {
    if (typeof event !== 'object' || event === null) return false;
    // Held is held, whatever modifier is down with it (item 21).
    if (typingPlace(event)) keys.typing[typingKey(event)] = true;
    if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return false;
    const name = keyName(event);
    const id = typingKey(event);
    // A new press ends the silence, also after a release the page never saw.
    if (event.repeat !== true) delete keys.silent[id];
    const ch = typedChar(event);
    if (ch !== null && keys.silent[id] !== true && keys.typed.length < TYPED_MAX) keys.typed.push(ch);
    if (name === null) return false;
    const down = keys.held[name] === true;
    const waits = keys.pressed.indexOf(name) >= 0;
    let press = false;
    if (EDGE_KEYS[name] === true) {
      press = !down && !(name === 'Enter' && keys.pressed[keys.pressed.length - 1] === 'Enter');
      if (!down && SCREEN_KEYS[name] === true) keys.fresh = {};
    } else if (PRESS_KEYS[name] === true) {
      if (!down) keys.fresh[name] = true;
      press = !down || (keys.fresh[name] === true && !waits);
    }
    if (press && keys.pressed.length < PRESSED_MAX) keys.pressed.push(name);
    keys.edge = keys.pressed.indexOf('Enter') >= 0;
    keys.held[name] = true;
    return true;
  }

  // A key went up. Returns true when the key is mapped.
  function releaseKey(keys, event) {
    if (typeof event !== 'object' || event === null) return false;
    const id = typingKey(event);
    delete keys.typing[id];
    delete keys.silent[id];
    const name = keyName(event);
    if (name === null) return false;
    delete keys.held[name];
    delete keys.fresh[name];
    return true;
  }

  // Forget every held key and every waiting press (the window lost focus).
  function releaseAll(keys) {
    keys.held = {};
    clearPresses(keys);
  }

  // Forget the presses that wait to be sampled; held keys stay held, but a
  // held arrow or zoom key repeats no more until it is pressed again. A held
  // letter or digit also types nothing until then, even across a lost focus.
  // The page calls this when a game ends, so a press made in the game does
  // not act on the screen that follows.
  function clearPresses(keys) {
    Object.assign(keys.silent, keys.typing);
    keys.edge = false;
    keys.pressed = [];
    keys.typed = [];
    keys.fresh = {};
  }

  // One tick's input in the flow's shape. The held directions add up and each
  // axis is clamped, so two arrows make a diagonal and opposite keys cancel.
  // A letter held with its own arrow counts once.
  // The oldest waiting press, if any, is taken and reported: enter, pause,
  // escape or mute as a flag, a menu arrow as menuX or menuY, a zoom key as
  // zoom (each -1, 0 or 1). The typed characters are reported as a list and
  // cleared.
  function sampleInput(keys, touch, ready) {
    let dx = 0;
    let dy = 0;
    if (ready && touch) {
      const held = touch.stick && touch.stick.dir;
      const dir = held || touch.flick;
      if (dir) {
        dx = dir.dx;
        dy = dir.dy;
        // Even a blocked attempt spends the flick. A hold can still repeat.
        if (held) touch.stick.sampled = true;
        touch.flick = null;
      }
    }
    for (const name of Object.keys(KEY_VECTORS)) {
      if (keys.held[name] === true && keys.held[LETTER_ARROWS[name]] !== true) {
        dx += KEY_VECTORS[name][0];
        dy += KEY_VECTORS[name][1];
      }
    }
    const out = {
      enter: false,
      dx: Math.max(-1, Math.min(1, dx)),
      dy: Math.max(-1, Math.min(1, dy)),
      fire: keys.held.Space === true,
      pause: false, escape: false, mute: false, menuX: 0, menuY: 0, zoom: 0,
      typed: keys.typed,
    };
    if (touch && touch.shots > 0) {
      touch.shots--;
      out.fire = true;
    }
    if (keys.pressed.length > 0) {
      const field = PRESS_FIELDS[keys.pressed[0]];
      if (field !== undefined) out[field[0]] = field[1];
      keys.pressed = keys.pressed.slice(1);
    }
    keys.edge = keys.pressed.indexOf('Enter') >= 0;
    keys.typed = [];
    return out;
  }

  // Clockwise degrees from up. Round away tiny atan2 errors at exact ties.
  function steer(dx, dy, current) {
    const angle = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    const epsilon = 1e-10;
    if (current) {
      const i = DIRS.indexOf(current);
      const distance = Math.abs((angle - i * 45 + 540) % 360 - 180);
      if (distance <= (i % 2 ? 20 : 35) + epsilon) return current;
    }
    const quadrant = Math.floor(angle / 90);
    const within = angle % 90;
    const offset = within <= 30 + epsilon ? 0 : within >= 60 - epsilon ? 2 : 1;
    return DIRS[(2 * quadrant + offset) % 8];
  }

  // ---- mouse aim (v0.5.0, D-15) ----

  // The direction the pointer at (x, y) picks: the angle on screen from the
  // centre of the player's cell, 45 degrees to each of the eight directions.
  // (x, y) are frame pixels at font scale 1 of a playing view of cols by rows
  // cells. null when the pointer is on the player's own cell.
  function aimAt(g, cols, rows, x, y) {
    const cam = cameraFor(g.level, g.player, cols, rows - RULES.playfieldY);
    const sx = g.player.x - cam.x;
    const sy = RULES.playfieldY + g.player.y - cam.y;
    if (Math.floor(x / CELL_W) === sx && Math.floor(y / CELL_H) === sy) return null;
    const angle = Math.atan2(x - (sx + 0.5) * CELL_W, (sy + 0.5) * CELL_H - y) * 180 / Math.PI;
    return (Math.round(angle / 45) + 8) % 8;
  }

  // What is known of the mouse: the pointer's place on the canvas, a held
  // button, a press not yet sampled and the direction it was made in, the
  // clicks released before a tick could take them, whether the last press
  // fired, whether the marker shows, and the last direction aimed at in this
  // game.
  function createMouse() {
    return { at: null, held: false, click: false, pressAim: null, clicks: [], fired: false, shown: false, aim: null, pressedAt: null, pressedOnGuide: false, pressedMode: null };
  }

  // A press released before any tick took it becomes a waiting click, with
  // the direction it was made in.
  function completeClick(mouse) {
    if (mouse.click) mouse.clicks.push(mouse.pressAim);
    mouse.click = false;
  }

  function dropClicks(mouse) {
    mouse.click = false;
    mouse.clicks.length = 0;
  }

  // Adds the mouse's fire to one tick's input. Waiting clicks fire one a tick,
  // oldest first; then a press or held button follows the pointer. Space
  // keeps its own direction, the facing one, and takes the clicks with it.
  function sampleMouse(mouse, input, keys) {
    if (keys.held.Space === true) {
      dropClicks(mouse);
      return input;
    }
    const waiting = mouse.clicks.length > 0;
    if (!waiting && !mouse.held && !mouse.click) return input;
    const aim = waiting ? mouse.clicks.shift() : mouse.aim;
    if (!waiting) mouse.click = false;
    input.fire = true;
    if (aim !== null) input.aim = aim;
    return input;
  }

  // A contact owns its role until lift. Never promote a firing finger to
  // steering, or count a drag back to the anchor as a tap.
  function bindTouch(canvas, touch, targetAt, activate, wake) {
    const contacts = new Map();
    const radius = 12;
    function drop(id, cancelled) {
      if (contacts.get(id) === touch.stick) {
        const stick = touch.stick;
        if (!cancelled && stick.dir && !stick.sampled) touch.flick = stick.dir;
        touch.stick = null;
      }
      contacts.delete(id);
    }
    touch.reset = function () {
      contacts.clear();
      touch.flick = null;
      touch.stick = null;
      touch.shots = 0;
      touch.actions = [];
    };
    touch.reset();
    if (typeof canvas.addEventListener !== 'function') return;

    function handle(event) {
      if (event.cancelable) event.preventDefault();
      if (event.type === 'touchstart') {
        if (touch.quiet && touch.quiet(event)) return;
        wake();
      }
      const rect = canvas.getBoundingClientRect();
      // TouchList can expose indexed contacts without an iterator.
      const changed = event.changedTouches;
      for (let i = 0; i < changed.length; i++) {
        const point = changed[i];
        const id = point.identifier;
        const x = point.clientX;
        const y = point.clientY;
        if (event.type === 'touchcancel' || !Number.isFinite(x) || !Number.isFinite(y)) {
          drop(id, true);
          continue;
        }
        const target = targetAt(x - rect.left, y - rect.top);
        if (event.type === 'touchstart') {
          const limit = target === 'field' || target === 'hud' ? 2 : 1;
          if (target === null || contacts.has(id) || contacts.size >= limit) continue;
          const start = { x, y, target, time: event.timeStamp, tap: true };
          contacts.set(id, start);
          if (target === 'field') touch.active = true;
          if (target === 'field' && !touch.stick) {
            start.dir = null;
            start.sampled = false;
            touch.stick = start;
          }
          continue;
        }
        const start = contacts.get(id);
        if (!start) continue;
        const dx = x - start.x;
        const dy = y - start.y;
        const held = Math.hypot(dx, dy) >= radius;
        if (held) start.tap = false;
        // The lift point can disqualify a tap but never steers.
        if (start === touch.stick && event.type === 'touchmove') {
          // Recentring clears steering, but the first attempt counts for the whole contact.
          start.dir = held ? steer(dx, dy, start.dir) : null;
        }
        if (event.type === 'touchend') {
          drop(id, false);
          const elapsed = event.timeStamp - start.time;
          if (start.tap && elapsed >= 0 && elapsed <= 250 && target === start.target) activate(target);
        }
      }
    }
    for (const name of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) {
      canvas.addEventListener(name, handle, { passive: false });
    }
    canvas.addEventListener('contextmenu', function (event) {
      if (fromTouch(event) || (!event.pointerType && contacts.size)) event.preventDefault();
    });
  }

  function fromTouch(event) {
    return event && (event.pointerType === 'touch' || (event.sourceCapabilities && event.sourceCapabilities.firesTouchEvents));
  }

  // Only a mouse aims: a finger or a pen never does.
  function fromMouse(event) {
    return event && event.pointerType === 'mouse' && Number.isFinite(event.offsetX) && Number.isFinite(event.offsetY);
  }

  // ---- SOUND -------------------------------------------------------------
  // The effects as data: one square-wave voice, as a 1982 PC speaker had.
  // Each sound is a list of [frequency in Hz, length in ms] notes played one
  // after another; frequency 0 is a rest. A sound with a higher priority cuts
  // off one with a lower priority, never the other way round. group names
  // the settings switch (an SFX name) that turns the sound off.

  function sound(group, priority, notes) {
    return Object.freeze({ group: group, priority: priority, notes: Object.freeze(notes.map(function (n) { return Object.freeze(n); })) });
  }

  const SOUNDS = Object.freeze({
    fire: sound('fire', 1, [[1319, 14], [988, 14], [740, 14], [554, 18]]),
    kill: sound('kill', 3, [[196, 18], [147, 18], [98, 22], [65, 40]]),
    hiveHit: sound('hiveHit', 2, [[110, 30], [82, 40]]),
    hiveDown: sound('hiveDown', 5, [[392, 45], [311, 45], [247, 45], [196, 45], [147, 60], [98, 80], [65, 120]]),
    spawn: sound('spawn', 1, [[659, 22], [880, 22]]),
    alert: sound('alert', 2, [[988, 35], [0, 20], [988, 35]]),
    lifeLost: sound('lifeLost', 6, [[880, 55], [740, 55], [622, 55], [523, 55], [440, 55], [370, 55], [311, 55], [262, 140]]),
    levelClear: sound('levelClear', 7, [[523, 80], [659, 80], [784, 80], [1047, 80], [784, 80], [1047, 200]]),
    gameOver: sound('gameOver', 8, [[392, 180], [330, 180], [262, 180], [196, 420]]),
    highScore: sound('highScore', 9, [[523, 90], [659, 90], [784, 90], [1047, 90], [0, 45], [784, 90], [1047, 280]]),
    menu: sound('menu', 1, [[880, 18]]),
    shooterFire: sound('shooterFire', 3, [[220, 20], [330, 20], [494, 20], [740, 30]]),
    powerUp: sound('powerUp', 4, [[784, 30], [1047, 30], [1319, 45]]),
    powerUpTaken: sound('powerUp', 4, [[523, 40], [659, 40], [784, 40], [1047, 40], [1319, 90]]),
    powerUpEnd: sound('powerUp', 3, [[659, 50], [494, 50], [330, 90]]),
    pause: sound('menu', 4, [[659, 50], [440, 70]]),
    start: sound('menu', 4, [[262, 70], [330, 70], [392, 70], [523, 150]]),
  });

  // The one sound to play for a step's events under the settings: the
  // loudest claim wins (highest priority; the first on a tie). Returns its
  // name, or null when sound is off, nothing happened or every event's
  // switch is off.
  function soundFor(events, settings) {
    if (!Array.isArray(events) || typeof settings !== 'object' || settings === null || settings.sound !== true) return null;
    let best = null;
    for (let i = 0; i < events.length; i++) {
      const name = events[i];
      if (!Object.prototype.hasOwnProperty.call(SOUNDS, name)) continue;
      const s = SOUNDS[name];
      if (typeof settings.sfx !== 'object' || settings.sfx === null || settings.sfx[s.group] !== true) continue;
      if (best === null || s.priority > SOUNDS[best].priority) best = name;
    }
    return best;
  }

  // ---- STORE -------------------------------------------------------------
  // The saved settings and score table as short text, safe in a cookie
  // value. Decoding never throws: anything it does not recognise becomes the
  // default, and a damaged score entry is dropped.

  // 'v1.skill.zoom.sound.volume.sfx.name': sfx is one bit per SFX name, for
  // the first SAVED_BITS names (those v0.2.1 knew).
  function encodeSettings(st) {
    let bits = 0;
    for (let i = 0; i < SAVED_BITS; i++) {
      if (st.sfx[SFX[i]] === true) bits |= 1 << i;
    }
    let text = ['v1', st.skill, st.zoom, st.sound ? 1 : 0, st.volume, bits, st.name].join('.');
    // v0.2.1: STEP adds one trailing part; SMOOTH is the v0.2.0 text exactly.
    if (st.scroll === 1) text += '.1';
    // v0.3.0: 'xN' records the new switches that are off, in bits 1 and 2.
    const quiet = (st.sfx.shooterFire !== true ? 1 : 0) | (st.sfx.powerUp === false ? 2 : 0);
    if (quiet !== 0) text += '.x' + quiet;
    // v0.5.0: a last 'L0' for LIGHTING OFF; ON is the earlier text exactly.
    if (st.lighting === false) text += '.L0';
    // v0.6.0: a last 'H1' once the instructions have been seen.
    if (st.seen === true) text += '.H1';
    return text;
  }

  function wholeIn(str, lo, hi) {
    if (typeof str !== 'string' || !/^\d{1,15}$/.test(str)) return null;
    const n = Number(str);
    return n >= lo && n <= hi ? n : null;
  }

  function cleanName(str) {
    return typeof str === 'string' && str.length <= RULES.nameLength && /^[A-Z0-9]*$/.test(str) ? str : null;
  }

  function decodeSettings(str) {
    const st = defaultSettings();
    if (typeof str !== 'string') return st;
    const parts = str.split('.');
    // The optional parts at the end come after the initials at parts[6]:
    // the lighting part, then the seen part.
    const seen = parts.length > 7 && parts[parts.length - 1] === 'H1';
    if (seen) parts.pop();
    const dark = parts.length > 7 && parts[parts.length - 1] === 'L0';
    if (dark) parts.pop();
    if (parts.length < 7 || parts.length > 9 || parts[0] !== 'v1') return st;
    // The optional scroll and switch parts appear in that order.
    const step = parts[7] === '1';
    if (parts.length === 9 && !step) return st;
    const extra = parts[step ? 8 : 7];
    if (extra !== undefined && !/^x[1-3]$/.test(extra)) return st;
    const quiet = extra === undefined ? 0 : Number(extra[1]);
    const skill = wholeIn(parts[1], 0, SKILLS.length - 1);
    const zoom = wholeIn(parts[2], 0, ZOOM_MAX);
    const on = wholeIn(parts[3], 0, 1);
    const volume = wholeIn(parts[4], 1, VOLUME_MAX);
    const bits = wholeIn(parts[5], 0, (1 << SAVED_BITS) - 1);
    const name = cleanName(parts[6]);
    if (skill === null || zoom === null || on === null || volume === null || bits === null || name === null) return st;
    st.skill = skill;
    st.zoom = zoom;
    st.sound = on === 1;
    st.volume = volume;
    for (let i = 0; i < SAVED_BITS; i++) st.sfx[SFX[i]] = (bits & (1 << i)) !== 0;
    st.sfx.shooterFire = (quiet & 1) === 0;
    st.sfx.powerUp = (quiet & 2) === 0;
    st.name = name;
    st.scroll = step ? 1 : 0;
    st.lighting = !dark;
    st.seen = seen;
    return st;
  }

  // 'NAME.score.level.skill' entries joined by '|', best first.
  function encodeScores(scores) {
    return scores.map(function (e) { return [e.name, e.score, e.level, e.skill].join('.'); }).join('|');
  }

  function decodeScores(str) {
    const out = [];
    if (typeof str !== 'string' || str === '') return out;
    const entries = str.split('|');
    for (let i = 0; i < entries.length; i++) {
      const parts = entries[i].split('.');
      if (parts.length !== 4) continue;
      const name = cleanName(parts[0]);
      const score = wholeIn(parts[1], 1, Number.MAX_SAFE_INTEGER);
      const level = wholeIn(parts[2], 1, Number.MAX_SAFE_INTEGER);
      const skill = wholeIn(parts[3], 0, SKILLS.length - 1);
      if (name === null || name === '' || score === null || level === null || skill === null) continue;
      out.push({ name: name, score: score, level: level, skill: skill });
    }
    out.sort(function (x, y) { return y.score - x.score; });
    if (out.length > RULES.scoreSlots) out.length = RULES.scoreSlots;
    return out;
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

  // The playing view for a window: { scale, cols, rows }. zoom is the pixel
  // scale asked for, or 0 for the scale at which 80x25 fits. The view is as
  // many whole cells as fit the window at that scale; a scale too large to
  // show MIN_COLS x MIN_ROWS cells is lowered until it does.
  function playView(viewW, viewH, dpr, zoom) {
    const ratio = dpr > 0 ? dpr : 1;
    const devW = Math.floor(viewW * ratio);
    const devH = Math.floor(viewH * ratio);
    let scale = Number.isInteger(zoom) && zoom > 0 ? zoom : fitScale(viewW, viewH, dpr);
    while (scale > 1 && (Math.floor(devW / (CELL_W * scale)) < MIN_COLS || Math.floor(devH / (CELL_H * scale)) < MIN_ROWS)) scale--;
    return {
      scale: scale,
      cols: Math.max(MIN_COLS, Math.min(MAX_COLS, Math.floor(devW / (CELL_W * scale)))),
      rows: Math.max(MIN_ROWS, Math.min(MAX_ROWS, Math.floor(devH / (CELL_H * scale)))),
    };
  }

  // Puts the frame on the context: all of it, or only the rectangle `dirty`.
  function paint(ctx, frame, ImageDataCtor, dirty) {
    const img = new ImageDataCtor(frame.data, frame.width, frame.height);
    if (dirty === undefined || dirty === null) ctx.putImageData(img, 0, 0);
    else ctx.putImageData(img, 0, 0, dirty.x, dirty.y, dirty.w, dirty.h);
  }

  // The saved data of the page. A value is written as a cookie and, because
  // some browsers keep no cookies for a page opened from disk, to local
  // storage as well; it is read from the cookie first. Every failure is
  // swallowed: a page that cannot save still plays.
  const STORE_PREFIX = 'mazearcade_';

  function createStore(win) {
    function cookieValue(name) {
      try {
        const all = win.document.cookie;
        if (typeof all !== 'string') return null;
        const parts = all.split(';');
        for (let i = 0; i < parts.length; i++) {
          const part = parts[i].trim();
          if (part.indexOf(name + '=') === 0) return decodeURIComponent(part.slice(name.length + 1));
        }
      } catch (err) {
        return null;
      }
      return null;
    }
    function readLocal(key) {
      try {
        const box = win.localStorage;
        if (box && typeof box.getItem === 'function') {
          const v = box.getItem(STORE_PREFIX + key);
          return typeof v === 'string' ? v : null;
        }
      } catch (err) {
        return null;
      }
      return null;
    }
    function read(key) {
      const fromCookie = cookieValue(STORE_PREFIX + key);
      return fromCookie !== null ? fromCookie : readLocal(key);
    }
    function write(key, value) {
      const name = STORE_PREFIX + key;
      try {
        win.document.cookie = name + '=' + encodeURIComponent(value) + '; max-age=31536000; path=/; samesite=lax';
      } catch (err) {
        // No cookies here: local storage below may still work.
      }
      try {
        const box = win.localStorage;
        if (box && typeof box.setItem === 'function') box.setItem(name, value);
      } catch (err) {
        // No local storage either: the page plays without saving.
      }
    }
    return { read: read, readLocal: readLocal, write: write };
  }

  // The speaker: one square-wave voice on the page's audio context, made on
  // the first key press (a page may not sound before the player acts). A
  // window without audio gives a speaker that stays silent.
  function createSpeaker(win) {
    let ctx = null;
    let failed = false;
    let current = null;
    function wake() {
      if (failed) return null;
      if (ctx === null) {
        try {
          const Ctor = win.AudioContext || win.webkitAudioContext;
          if (typeof Ctor !== 'function') {
            failed = true;
            return null;
          }
          ctx = new Ctor();
        } catch (err) {
          failed = true;
          return null;
        }
      }
      try {
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
          const p = ctx.resume();
          if (p && typeof p.catch === 'function') p.catch(function () {});
        }
      } catch (err) {
        // A context that will not resume stays silent.
      }
      return ctx;
    }
    // Plays the named sound at volume 1 to 5. Returns whether it started.
    function play(name, volume) {
      if (!Object.prototype.hasOwnProperty.call(SOUNDS, name)) return false;
      const s = SOUNDS[name];
      const c = wake();
      if (c === null) return false;
      try {
        const now = c.currentTime;
        if (current !== null && now < current.end && s.priority < current.priority) return false;
        if (current !== null) {
          try {
            current.osc.stop();
          } catch (err) {
            // Already stopped.
          }
        }
        const level = 0.03 * Math.max(1, Math.min(VOLUME_MAX, volume));
        const osc = c.createOscillator();
        const gain = c.createGain();
        osc.type = 'square';
        gain.gain.value = 0;
        let t = now + 0.005;
        for (let i = 0; i < s.notes.length; i++) {
          const hz = s.notes[i][0];
          if (hz > 0) osc.frequency.setValueAtTime(hz, t);
          gain.gain.setValueAtTime(hz > 0 ? level : 0, t);
          t += s.notes[i][1] / 1000;
        }
        gain.gain.setValueAtTime(0, t);
        osc.connect(gain);
        gain.connect(c.destination);
        osc.start(now);
        osc.stop(t + 0.01);
        current = { osc: osc, end: t, priority: s.priority };
        return true;
      } catch (err) {
        return false;
      }
    }
    return { wake: wake, play: play };
  }

  // Starts the page: the canvas, the saved settings and scores, the title
  // screen, the key listeners and, when the window can animate, the
  // fixed-tick loop that runs the flow. opts.seed seeds the run; without it
  // the clock does (the only clock use outside the loop's injected time).
  // Menus are drawn 80x25 at the largest scale that fits; the playing view
  // fills the window at the font size of the settings. Returns the live
  // { flow, keys, loop } for tests.
  function boot(win, opts) {
    const doc = win.document;
    const host = doc.getElementById('screen') || doc.body;
    const canvas = doc.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas is not available');
    const options = opts || {};
    const flow = createFlow(Number.isInteger(options.seed) ? options.seed : Date.now());
    const keys = createKeys();
    const touch = {};
    const mouse = createMouse();
    const nav = win.navigator || {};
    const phone = nav.maxTouchPoints > 0 || 'ontouchstart' in win;
    let notice = phone && !/Chrome\/|CriOS/.test(nav.userAgent || '');
    // v0.6.0 items 5 and 6: where the main pointer is a finger, every load
    // starts on the "desktop play recommended" screen, which also carries the
    // browser warning. Nothing of it is saved.
    let advice = phone && typeof win.matchMedia === 'function' && win.matchMedia('(pointer: coarse)').matches === true;
    let dismissedKey = null;
    // v0.6.0: a new player is shown the instructions; the touch layout has no reminder.
    flow.firstPlay = { reminder: !phone };
    // Keys still down that are used up (on the phone screen or a first-play
    // screen, or as the Enter that opened SOUND EFFECTS), and the mapped keys
    // down in play or in a menu, each by its physical key.
    const spent = new Set();
    const downKeys = new Set();
    const loop = createLoop();
    const store = createStore(win);
    const speaker = createSpeaker(win);
    flow.settings = decodeSettings(store.read('settings'));
    // A cookie that can no longer be written is older than local storage: take "seen" from there too.
    if (!flow.settings.seen) flow.settings.seen = decodeSettings(store.readLocal('settings')).seen;
    flow.scores = decodeScores(store.read('scores'));
    let savedSettings = encodeSettings(flow.settings);
    let savedScores = encodeScores(flow.scores);
    let frame = null;
    let frameScale = 0;
    let shown = null;
    const scroll = createScroll();
    const glides = createGlideCache();
    // What has been in sight on this level, for the lighting of the desktop layout.
    const sight = createSight();
    let glideOn = false;
    let glideRest = false;
    // Set while a window resize redraws: the canvas is not yet the new view's.
    let resizing = false;

    function ratio() {
      return win.devicePixelRatio > 0 ? win.devicePixelRatio : 1;
    }

    function inPlay() {
      return flow.mode === 'playing' || flow.mode === 'paused';
    }

    // The lighting memory to draw with, or undefined: the touch layout and
    // LIGHTING OFF draw everything.
    function light() {
      return !phone && inPlay() && flow.settings.lighting !== false ? updateSight(sight, flow.game) : undefined;
    }

    // The glide of the view (v0.2.1): on unless SCROLL is STEP, and only
    // while a game is running. The view is the key, so a new level, game, view
    // size or font scale never glides.
    function smooth() {
      return flow.mode === 'playing' && flow.settings.scroll !== 1;
    }

    function scrollKey(view) {
      return [flow.game.level, flow.game, view.cols, view.rows, view.scale];
    }

    // The time since the last tick began, in milliseconds.
    function sinceTick() {
      return loop.acc / RULES.tickHz;
    }

    function noteView() {
      if (!smooth()) {
        // Not gliding (paused, ended or SCROLL STEP): finish any glide and forget
        // the camera, so the next smooth tick starts from the view as it is then.
        finishScroll(scroll);
        scroll.key = null;
        return;
      }
      const view = playView(win.innerWidth, win.innerHeight, ratio(), flow.settings.zoom);
      const g = flow.game;
      const cam = cameraFor(g.level, g.player, view.cols, view.rows - (phone ? 2 : RULES.playfieldY));
      const ticks = playerStepTicks(DIRS[g.player.facing].dy);
      noteScroll(scroll, scrollKey(view), cam, g.tick, flow.events.indexOf('lifeLost') >= 0, ticks);
    }

    function gliding() {
      if (!smooth()) return false;
      const view = playView(win.innerWidth, win.innerHeight, ratio(), flow.settings.zoom);
      return scrollActive(scroll, scrollKey(view), flow.game.tick, sinceTick(), view.scale);
    }

    // Paints a gliding frame when a glide is running and the canvas has the
    // size of this view. Returns whether it did.
    function drawGlide(view) {
      if (!smooth() || frame === null || frameScale !== view.scale) return false;
      if (frame.width !== view.cols * CELL_W * view.scale || frame.height !== view.rows * CELL_H * view.scale) return false;
      const g = flow.game;
      const key = scrollKey(view);
      const left = sinceTick();
      if (!scrollActive(scroll, key, g.tick, left, view.scale)) return false;
      const top = flow.scores.length > 0 ? flow.scores[0] : null;
      const out = glideFrame(glides, g, { phone, cols: view.cols, rows: view.rows, hi: top === null ? 0 : top.score, aim: view.aim, light: view.light }, view.scale, scrollOffset(scroll, key, g.tick, left, view.scale), shown);
      if (phone) {
        const layers = phoneOverlays(flow, view);
        const dirty = composePhone(out.frame, layers, view.scale, true);
        // Only the maze moves. The doubled HUD is independent of the
        // ordinary blank rows in the glide buffer.
        const y = 2 * CELL_H * view.scale;
        paint(ctx, out.frame, win.ImageData, { x: 0, y, w: out.frame.width, h: out.frame.height - y });
        if (dirty[0]) paint(ctx, out.frame, win.ImageData, dirty[0]);
      } else paint(ctx, out.frame, win.ImageData, out.dirty);
      shown = out.buffer;
      glideOn = true;
      // A gliding frame with no offset on either axis already is the v0.2.0 picture of this
      // state: keep the reference frame in step with the canvas, so the frame after the glide
      // needs no whole paint (and no new canvas size).
      const off = scrollOffset(scroll, key, g.tick, left, view.scale);
      glideRest = off.x === 0 && off.y === 0;
      if (glideRest) frame.data.set(out.frame.data);
      return true;
    }

    // v0.5.0 item 20: what the mouse asks of a menu, taken on a tick. moves
    // are the rows a moved pointer came over, each with the numbers of key
    // presses and clicks that still waited then: it follows those and goes
    // ahead of later ones. clicks wait in order, pointer is the last place
    // seen in the window, and drawnAt is the time of the frame that first drew
    // the screen shown, null until then.
    let moves = [];
    const clicks = [];
    let pointer = null;
    let drawnAt = null;
    // How long a screen that a click leaves ignores clicks, in milliseconds.
    // v0.6.0: the phone screen and the first-play screens ignore every input that long.
    const QUIET_MS = 500;

    // A screen that any click, tap or new key press leaves.
    function onGuide() {
      return flow.mode === 'intro' || flow.mode === 'reminder' || flow.mode === 'howto';
    }

    // An event's time is on the frames' clock; without one, the last frame's.
    function timeOf(event) {
      return Number.isFinite(event.timeStamp) ? event.timeStamp : loop.last;
    }

    // Whether the screen shown had been drawn for QUIET_MS at time `at`.
    function rested(at) {
      return drawnAt !== null && at - drawnAt >= QUIET_MS;
    }

    // Leaves a first-play screen for input made at time `at`.
    function goOn(at) {
      if (rested(at)) clicks.push({ mode: flow.mode, row: null });
    }

    // The menu row at cell (cx, cy) of the screen shown, or null.
    function menuRowAt(cx, cy) {
      let row = -1;
      let rows = 0;
      let left = 0;
      let right = -1;
      if (flow.mode === 'title') {
        [row, rows, left, right] = [cy - TITLE_MENU.y, TITLE_ITEMS, TITLE_MENU.x, TITLE_MENU.right];
      } else if (flow.mode === 'paused') {
        const box = pauseBox(shown);
        [row, rows, left, right] = [cy - box.y0 - 3, PAUSE_ITEMS, box.x0 + 1, box.x0 + box.w - 2];
      } else if (flow.mode === 'settings' || flow.mode === 'effects') {
        const menu = flow.mode === 'settings' ? SETTINGS_MENU : EFFECTS_MENU;
        [row, rows, left, right] = [menu.lines.indexOf(cy), menu.lines.length, menu.x, menu.right];
      }
      return row >= 0 && row < rows && cx >= left && cx <= right ? row : null;
    }

    // Whether the pointer of a mouse event is somewhere new in the window: a
    // canvas that moves or changes under a still pointer is not a move.
    function pointerMoved(event) {
      const rect = canvas.getBoundingClientRect();
      const at = { x: event.offsetX + rect.left, y: event.offsetY + rect.top };
      const moved = pointer === null || at.x !== pointer.x || at.y !== pointer.y;
      pointer = at;
      return moved;
    }

    // A click on a menu screen, made at time `at`: a row, or anywhere on a
    // screen that only goes on.
    function menuClick(cx, cy, at) {
      if (flow.mode === 'scores' || flow.mode === 'about' || flow.mode === 'gameover') {
        goOn(at);
        return;
      }
      const row = menuRowAt(cx, cy);
      if (row !== null) clicks.push({ mode: flow.mode, row: row });
    }

    // The pointer moved over a menu row.
    function pointTo(row) {
      const move = { mode: flow.mode, row: row, keys: keys.pressed.length, clicks: clicks.length };
      const last = moves[moves.length - 1];
      if (last && last.keys === move.keys && last.clicks === move.clicks) moves.pop();
      moves.push(move);
    }

    function highlight(move) {
      if (move.mode === flow.mode) flow.cursor = move.row;
    }

    // The moves that nothing waits ahead of take the highlight, and are done.
    function settleMoves() {
      const later = [];
      for (const move of moves) {
        if (move.keys > 0 || move.clicks > 0) later.push(move);
        else highlight(move);
      }
      moves = later;
    }

    // One tick's share of the mouse, before the step: the moves made before the
    // key press or click that the step uses take the highlight first, and the
    // oldest click acts as Enter on its row. A waiting key press goes first.
    function takeMenuMouse(input, pressed) {
      if (pressed) {
        const later = [];
        for (const move of moves) {
          if (move.keys > 0) {
            move.keys--;
            later.push(move);
          } else {
            highlight(move);
            // A move made after a waiting click is taken again after it,
            // unless an arrow made later has moved on from it.
            if (move.clicks > 0 && input.menuY === 0) later.push(move);
          }
        }
        moves = later;
        return;
      }
      settleMoves();
      if (clicks.length === 0) return;
      for (const move of moves) move.clicks--;
      const click = clicks.shift();
      if (click.mode !== flow.mode) return;
      if (click.row !== null) flow.cursor = click.row;
      input.enter = true;
      input.click = true;
    }

    let lastMenu = null;
    let lastLayers = [];

    function composePhone(target, layers, scale, replaced) {
      const dirty = layers.map(function (layer, i) {
        const old = lastLayers[i];
        if (!old || old.x !== layer.x || old.y !== layer.y || !sameCells(old.cells, layer.cells)) {
          layer.pixels = rasterize(layer.cells, 2 * scale);
          return copyLayer(target, layer.pixels, scale, layer.x, layer.y);
        }
        layer.pixels = old.pixels;
        const r = paintCells(layer.pixels, layer.cells, 2 * scale, old.cells);
        if (replaced) {
          copyLayer(target, layer.pixels, scale, layer.x, layer.y);
          return r && { x: layer.x * CELL_W * 2 * scale + r.x,
            y: layer.y * CELL_H * 2 * scale + r.y, w: r.w, h: r.h };
        }
        if (!r) return null;
        return copyLayer(target, layer.pixels, scale, layer.x, layer.y, r);
      });
      lastLayers = layers;
      return dirty;
    }

    // Force exposed cells to redraw, then skip cells hidden by the new
    // opaque panel or banner. The previous buffer is retired after this draw.
    function maskPanel(prev, next, layer, exposed) {
      if (!layer) return;
      for (let y = 0; y < layer.cells.rows * 2; y++) {
        const start = (layer.y * 2 + y) * next.cols + layer.x * 2;
        for (let i = start; i < start + layer.cells.cols * 2; i++) {
          prev.codes[i] = next.codes[i] ^ (exposed ? 1 : 0);
          prev.attrs[i] = next.attrs[i];
        }
      }
    }

    function drawPhone(view, scale, dpr, whole) {
      const menu = inPlay() ? null : advice ? adviceScreen(notice) : phoneMenu(flow, view, touch, notice);
      if (menu && lastMenu && !whole && frameScale === scale &&
          menu.codes.every((code, i) => code === lastMenu.codes[i] && menu.attrs[i] === lastMenu.attrs[i])) return;
      const replace = menu || lastMenu;
      const interrupted = glideOn && !glideRest;
      const prev = shown;
      lastMenu = menu;
      glideOn = false;
      shown = menu ? createBuffer() : playingScreen(flow.game, { cols: view.cols, rows: view.rows, phone: true });
      const width = shown.cols * CELL_W * scale;
      const height = shown.rows * CELL_H * scale;
      if (whole || !frame || width !== frame.width || height !== frame.height || scale !== frameScale) {
        frameScale = scale;
        canvas.width = width;
        canvas.height = height;
        canvas.style.width = width / dpr + 'px';
        canvas.style.height = height / dpr + 'px';
        ctx.imageSmoothingEnabled = false;
        frame = rasterize(shown, scale);
        lastLayers = [];
      } else if (replace) {
        paintCells(frame, shown, scale, null);
      } else {
        const layers = phoneOverlays(flow, view);
        // After an interrupted glide the reference frame still holds the
        // pre-glide maze. Restore every visible maze cell, keeping the HUD.
        if (interrupted) {
          for (let i = 2 * shown.cols; i < shown.codes.length; i++) prev.codes[i] = shown.codes[i] ^ 1;
        }
        maskPanel(prev, shown, lastLayers[1], true);
        maskPanel(prev, shown, layers[1], false);
        const maze = paintCells(frame, shown, scale, prev);
        const dirty = composePhone(frame, layers, scale, interrupted);
        if (maze) paint(ctx, frame, win.ImageData, maze);
        for (const r of dirty) if (r) paint(ctx, frame, win.ImageData, r);
        return;
      }
      if (menu) {
        lastLayers = [];
        copyLayer(frame, rasterize(menu, 2 * scale), scale, 0, 0);
      } else composePhone(frame, phoneOverlays(flow, view), scale, true);
      paint(ctx, frame, win.ImageData);
    }

    // Draws the flow's screen. Only the cells that changed are painted,
    // unless the size or scale changed or `whole` asks for everything. A
    // glide in progress is painted whole-maze; the first frame after it is
    // the v0.2.0 picture, painted whole, unless the last gliding frame
    // already showed it (offset 0), when only the changed cells are painted.
    function draw(whole) {
      const dpr = ratio();
      const auto = fitScale(win.innerWidth, win.innerHeight, dpr);
      const view = playView(win.innerWidth, win.innerHeight, dpr, flow.settings.zoom);
      flow.autoZoom = auto;
      view.aim = markerAim();
      view.light = light();
      if (drawGlide(view)) return;
      const scale = inPlay() ? view.scale : auto;
      if (phone) {
        drawPhone(view, scale, dpr, whole);
        return;
      }
      const next = screenFor(flow, view);
      if (touch.active) touchPrompts(next, flow.mode, touch.slots);
      const width = next.cols * CELL_W * scale;
      const height = next.rows * CELL_H * scale;
      if (glideOn) {
        glideOn = false;
        if (!glideRest) whole = true;
      }
      if (whole === true || frame === null || frameScale !== scale || frame.width !== width || frame.height !== height) {
        frame = rasterize(next, scale);
        frameScale = scale;
        canvas.width = frame.width;
        canvas.height = frame.height;
        canvas.style.width = frame.width / dpr + 'px';
        canvas.style.height = frame.height / dpr + 'px';
        ctx.imageSmoothingEnabled = false;
        paint(ctx, frame, win.ImageData);
      } else {
        const dirty = paintCells(frame, next, scale, shown);
        if (dirty !== null) paint(ctx, frame, win.ImageData, dirty);
      }
      shown = next;
    }

    function save() {
      const st = encodeSettings(flow.settings);
      if (st !== savedSettings) {
        savedSettings = st;
        store.write('settings', st);
      }
      const sc = encodeScores(flow.scores);
      if (sc !== savedScores) {
        savedScores = sc;
        store.write('scores', sc);
      }
    }

    // Keep blanks independent on the buttons. The existing editor and
    // score preview only see the compact name, including on a keyboard save.
    function applyTap(input, action) {
      if (action === 'hud') input.pause = true;
      else if (action === 'return' || action === 'OK') input.enter = true;
      else if (action === 'SKIP') input.escape = true;
      else if (flow.mode === 'entry') {
        const alphabet = '_ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        const slots = touch.slots;
        slots[action] = alphabet[(alphabet.indexOf(slots[action]) + 1) % alphabet.length];
        input.typed = Array(flow.entry.length).fill('Backspace').concat(slots.join('').replace(/_/g, '').split(''));
      } else {
        flow.cursor = action;
        input.enter = action !== (flow.mode === 'title' ? 2 : 1);
      }
    }

    function tick() {
      const mode = flow.mode;
      const game = flow.game;
      const keyboard = keys.pressed.length || keys.typed.length;
      const pressed = keys.pressed.length > 0;
      const level = flow.game && flow.game.level;
      const input = sampleInput(keys, touch, mode === 'playing' && flow.game.player.moveWait === 0);
      if ((!keyboard || mode === 'playing') && touch.actions.length) applyTap(input, touch.actions.shift());
      if (mouse.shown || mouse.held || mouse.click) takeAim();
      sampleMouse(mouse, input, keys);
      takeMenuMouse(input, pressed);
      flowStep(flow, input);
      // A click or a move waits only for the screen it was made on.
      if (mode !== flow.mode) {
        clicks.length = 0;
        moves = [];
        drawnAt = null;
        // The Enter that opened SOUND EFFECTS changes no switch, also after a lost focus.
        if (flow.mode === 'effects') {
          for (const id of ['Enter', 'NumpadEnter']) if (downKeys.has(id)) spent.add(id);
        }
        // Nothing made before a first-play screen appeared acts on it.
        if (onGuide()) clearPresses(keys);
        else if (mode === 'intro' || mode === 'reminder' || mode === 'howto') {
          // A key still held when the screens are left does nothing until it is pressed again.
          for (const id of downKeys) spent.add(id);
          releaseAll(keys);
        }
      }
      settleMoves();
      // The touch SETTINGS screen has no LIGHTING row: its cursor steps over it.
      if (phone && flow.mode === 'settings' && flow.cursor === LIGHTING_ROW) flow.cursor += input.menuY;
      // Every tick adds to what has been seen, also while lighting is off.
      if (!phone && inPlay()) updateSight(sight, flow.game);
      if (flow.game !== game) mouse.aim = null;
      // A click waits only for the board it was made on.
      if (flow.mode !== 'playing' || flow.game !== game || flow.game.level !== level || flow.events.includes('lifeLost')) mouse.clicks.length = 0;
      if (mode !== flow.mode || (mode === 'playing' && (level !== flow.game.level || flow.events.includes('lifeLost')))) touch.reset();
      if (flow.mode === 'entry' && (mode !== 'entry' || keyboard)) {
        touch.slots = flow.entry.padEnd(RULES.nameLength, '_').split('');
      }
      // A game ends by the last life or by END GAME on the pause menu.
      if ((mode === 'playing' || mode === 'paused') && (flow.mode === 'entry' || flow.mode === 'gameover')) clearPresses(keys);
      noteView();
      const name = soundFor(flow.events, flow.settings);
      if (name !== null) speaker.play(name, flow.settings.volume);
      save();
    }

    function onFrame(now) {
      if (advanceLoop(loop, now, tick) > 0 || glideOn || gliding()) draw(false);
      if (drawnAt === null) drawnAt = now;
      win.requestAnimationFrame(onFrame);
    }

    function openLink(link) {
      const scheme = 'https';
      const url = [scheme + ':', '', 'github.com', link.path].join('/');
      win.open(url, '_blank', 'noopener');
    }

    function cellAt(x, y) {
      if (!Number.isFinite(x) || !Number.isFinite(y) || !shown) return null;
      const cx = Math.floor(x * ratio() / (CELL_W * frameScale));
      const cy = Math.floor(y * ratio() / (CELL_H * frameScale));
      if (cx < 0 || cy < 0 || cx >= shown.cols || cy >= shown.rows) return null;
      return phone ? { cx: Math.floor(cx / 2), cy: Math.floor(cy / 2) } : { cx, cy };
    }

    function linkAt(cx, cy, tap) {
      if (phone) {
        const pos = flow.mode === 'title' ? PHONE_PROFILE : flow.mode === 'about' ? PHONE_ACODER : null;
        if (!pos || cx < pos.x || cx >= pos.x + pos.link.label.length) return null;
        return cy === pos.y || (tap && cy === (pos === PHONE_PROFILE ? 10 : 8)) ? pos.link : null;
      }
      const link = flow.mode === 'title' ? PROFILE_LINK : flow.mode === 'about' ? ACODER_LINK : null;
      return link && cy === link.y && cx >= link.x && cx < link.x + link.label.length ? link : null;
    }

    function targetAt(x, y) {
      const cell = cellAt(x, y);
      if (!cell) return null;
      const { cx, cy } = cell;
      if (notice || advice) return 'notice';
      if (onGuide()) return 'go';
      if (flow.mode === 'playing') return cy === 0 ? 'hud' : 'field';
      const link = linkAt(cx, cy, true);
      if (link) return link;
      const title = phone ? PHONE_TITLE : TITLE_MENU;
      if (flow.mode === 'title' && cx >= title.x && cx <= title.right) {
        const row = cy - title.y;
        if (row >= 0 && row < TITLE_ITEMS) return row;
      }
      if (flow.mode === 'paused') {
        if (phone) {
          const pos = phonePause(Math.floor(shown.cols / 2), Math.floor(shown.rows / 2));
          const i = cy - pos.y - 1;
          return cx >= pos.x && cx < pos.x + 18 && i >= 0 && i < PAUSE_ITEMS ? i : 'blank';
        }
        const box = pauseBox(shown);
        const row = cy - box.y0 - 3;
        if (cx > box.x0 && cx < box.x0 + box.w - 1 && row >= 0 && row < PAUSE_ITEMS) return row;
      }
      if (flow.mode === 'entry' && touch.active && (phone ? cy >= 8 && cy <= 10 : cy === 21 || cy === 22)) {
        const buttons = phone ? PHONE_BUTTONS : ENTRY_BUTTONS;
        const slot = buttons.findIndex(b => cx >= b.x && cx < b.x + b.width);
        if (slot >= 0) return buttons[slot].label || slot;
      }
      if (flow.mode === 'about' || flow.mode === 'scores' || flow.mode === 'gameover') return 'return';
      return 'blank';
    }

    // The pointer of a mouse event: its offset on the canvas, and where the
    // canvas was then.
    function pointerAt(event) {
      const rect = canvas.getBoundingClientRect();
      return { x: event.offsetX, y: event.offsetY, left: rect.left, top: rect.top };
    }

    // The direction the pointer picks now, kept as the last aimed one. On the
    // player's own cell, and outside play, the last one stays.
    function takeAim() {
      if (flow.mode !== 'playing' || mouse.at === null || resizing) return;
      const view = playView(win.innerWidth, win.innerHeight, ratio(), flow.settings.zoom);
      const unit = ratio() / view.scale;
      // The pointer keeps its place in the window when the canvas moves under it.
      const rect = canvas.getBoundingClientRect();
      const dir = aimAt(flow.game, view.cols, view.rows, (mouse.at.x + mouse.at.left - rect.left) * unit, (mouse.at.y + mouse.at.top - rect.top) * unit);
      if (dir !== null) mouse.aim = dir;
    }

    // The direction of the marker, or undefined while it is hidden.
    function markerAim() {
      if (!mouse.shown || flow.mode !== 'playing') return undefined;
      takeAim();
      return mouse.aim === null ? flow.game.player.facing : mouse.aim;
    }

    // A movement key or Space hides the marker until the mouse moves again.
    // Only the press does: the repeat of a key that is held does not.
    function hideMarker(event) {
      if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return;
      const name = keyName(event);
      if (name !== 'Space' && !Object.prototype.hasOwnProperty.call(KEY_VECTORS, name)) return;
      if (keys.held[name] !== true) mouse.shown = false;
    }

    // The desktop layout's P=PAUSE in the top row.
    function onPauseHint(cx, cy) {
      if (cy !== 0) return false;
      return hudLayout(flow.game, { cols: shown.cols, rows: shown.rows }).some(function (s) {
        return s.key === 'pause' && cx >= s.x && cx < s.x + s.str.length;
      });
    }

    function onPointerMove(event) {
      if (!fromMouse(event)) return;
      // A release the page never saw (a browser menu, another window).
      if (Number.isInteger(event.buttons) && (event.buttons & 1) === 0) {
        completeClick(mouse);
        mouse.held = false;
      }
      if (pointerMoved(event)) {
        const cell = cellAt(event.offsetX, event.offsetY);
        const row = cell === null ? null : menuRowAt(cell.cx, cell.cy);
        // Off the rows the highlight stays where it was.
        if (row !== null) pointTo(row);
      }
      if (mouse.at === null || mouse.at.x !== event.offsetX || mouse.at.y !== event.offsetY) {
        mouse.at = pointerAt(event);
        mouse.shown = true;
        takeAim();
      }
      // A primary press made while another button is held arrives as a move.
      if (event.button === 0 && (event.buttons & 1) === 1) onPointerDown(event);
    }

    // A press of the primary button on the playing screen fires, except on
    // P=PAUSE, which the click that follows handles.
    function onPointerDown(event) {
      if (!fromMouse(event) || event.button !== 0) return;
      speaker.wake();
      pointerMoved(event);
      mouse.at = pointerAt(event);
      const cell = cellAt(event.offsetX, event.offsetY);
      mouse.fired = flow.mode === 'playing' && cell !== null && !onPauseHint(cell.cx, cell.cy);
      if (!mouse.fired) return;
      completeClick(mouse);
      mouse.held = true;
      mouse.click = true;
      takeAim();
      mouse.pressAim = mouse.aim;
      // Keep the moves and the release coming while the pointer is off the canvas.
      if (typeof canvas.setPointerCapture === 'function') canvas.setPointerCapture(event.pointerId);
    }

    function onPointerUp(event) {
      if (!fromMouse(event) || event.button !== 0) return;
      completeClick(mouse);
      mouse.held = false;
    }

    function onPointerCancel(event) {
      if (!event || event.pointerType !== 'mouse') return;
      mouse.held = false;
      dropClicks(mouse);
    }

    // Leaves the phone screen or the title notice; one press leaves both.
    function dismissNotice() {
      notice = false;
      advice = false;
      touch.reset();
      draw(false);
    }

    function activate(target) {
      touch.active = true;
      if (target === 'notice') dismissNotice();
      else if (target === 'go') clicks.push({ mode: flow.mode, row: null });
      else if (target === PROFILE_LINK || target === ACODER_LINK) openLink(target);
      else if (target === 'field') touch.shots++;
      else if (target !== 'blank') touch.actions.push(target);
    }

    function onClick(event) {
      if (!event || fromTouch(event)) return;
      const fired = mouse.fired;
      mouse.fired = false;
      // When the button went down, if the page saw it.
      const pressedAt = mouse.pressedAt;
      mouse.pressedAt = null;
      const begunOnGuide = mouse.pressedOnGuide;
      mouse.pressedOnGuide = false;
      const pressedMode = mouse.pressedMode;
      mouse.pressedMode = null;
      // A press begun on the phone screen or a first-play screen acts on no screen after it.
      if (begunOnGuide && !advice && !onGuide()) return;
      // Nor does a press begun elsewhere act on SOUND EFFECTS.
      if (flow.mode === 'effects' && pressedMode !== null && pressedMode !== 'effects') return;
      speaker.wake();
      const cell = cellAt(event.offsetX, event.offsetY);
      if (!cell) return;
      // The phone screen's half second counts from when the button went down.
      if (advice && !rested(pressedAt === null ? timeOf(event) : pressedAt)) return;
      if (notice || advice) return dismissNotice();
      // A press from before the quiet time ended does not count.
      if (onGuide()) return goOn(pressedAt === null ? timeOf(event) : pressedAt);
      const { cx, cy } = cell;
      const link = linkAt(cx, cy);
      if (link) openLink(link);
      // Item 20: a mouse works the menus of the desktop layout. A link only
      // opens, and a press that fired in play is not a menu click.
      else if (!phone && !fired && (!event.pointerType || event.pointerType === 'mouse')) {
        menuClick(cx, cy, timeOf(event));
      }
      if (!inPlay() || cy !== 0) return;
      if (phone) {
        const cols = Math.floor(shown.cols / 2);
        if (cx >= cols - 5 && cx < cols && phoneHud(flow.game, cols).pause) keys.pressed.push('Pause');
        return;
      }
      // A press that fired does not also pause where it was released.
      if (!fired && onPauseHint(cx, cy)) keys.pressed.push('Pause');
    }

    // A touch that starts too soon on the phone screen or a first-play screen
    // is dropped, and so is one on the initials and game-over screens, so
    // follow-up fire taps do not pass them. The time runs from the first draw,
    // not in ticks, which a late frame runs before the screen shows.
    touch.quiet = function (event) {
      return (advice || onGuide() || flow.mode === 'entry' || flow.mode === 'gameover') && !rested(timeOf(event));
    };
    bindTouch(canvas, touch, targetAt, activate, speaker.wake);
    host.appendChild(canvas);
    draw(true);
    win.addEventListener('resize', function () {
      touch.reset();
      resizing = true;
      draw(true);
      resizing = false;
    });
    win.addEventListener('keydown', function (event) {
      speaker.wake();
      touch.active = false;
      const key = event.code || event.key;
      // A key held while the page loads, one that goes down in the first half
      // second, or a browser shortcut does not leave the phone screen. A key
      // seen there stays used until it goes up.
      if (advice) {
        spent.add(physicalKey(event));
        if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return;
        if (event.repeat === true || !rested(timeOf(event))) {
          if (event.preventDefault) event.preventDefault();
          return;
        }
      }
      if (notice || advice || (dismissedKey !== null && dismissedKey === key)) {
        if (notice || advice) {
          dismissedKey = key;
          dismissNotice();
        }
        if (event.preventDefault) event.preventDefault();
        return;
      }
      // A key used on a first-play screen, or held when one was left, stays
      // used until it goes up. It is told by its place on the keyboard, or by
      // its mapped name when the event has none: two keys can share a name.
      const id = physicalKey(event);
      if (event.repeat === true && spent.has(id)) {
        if (event.preventDefault) event.preventDefault();
        return;
      }
      if (onGuide()) return guideKey(event, id);
      spent.delete(id);
      hideMarker(event);
      if (!pressKey(keys, event)) return;
      downKeys.add(id);
      if (typeof event.preventDefault === 'function') event.preventDefault();
    });
    function physicalKey(event) {
      return event.code || keyName(event) || event.key;
    }
    // Any new key press leaves a first-play screen. A shortcut is left to the
    // browser, and a repeat or a key already held is not new.
    function guideKey(event, id) {
      if (event.ctrlKey === true || event.metaKey === true || event.altKey === true) return;
      const name = keyName(event);
      if (name !== null && event.preventDefault) event.preventDefault();
      if (event.repeat === true) return;
      spent.add(id);
      if (name !== null && keys.held[name] === true) return;
      goOn(timeOf(event));
    }
    win.addEventListener('keyup', function (event) {
      if ((event.code || event.key) === dismissedKey) dismissedKey = null;
      const id = physicalKey(event);
      spent.delete(id);
      downKeys.delete(id);
      releaseKey(keys, event);
    });
    win.addEventListener('blur', function () {
      touch.reset();
      dismissedKey = null;
      releaseAll(keys);
      downKeys.clear();
      mouse.held = false;
      dropClicks(mouse);
      clicks.length = 0;
      moves = [];
      if (pauseFlow(flow)) {
        finishScroll(scroll);
        scroll.key = null;
        draw(false);
      }
    });
    if (typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('click', onClick);
      // When the primary button went down, on either layout: a click counts
      // from there on a first-play screen.
      canvas.addEventListener('mousedown', function (event) {
        if (event.button !== 0) return;
        mouse.pressedAt = timeOf(event);
        mouse.pressedOnGuide = advice || onGuide();
        mouse.pressedMode = flow.mode;
      });
    }
    // Mouse aim belongs to the desktop layout.
    if (!phone && typeof canvas.addEventListener === 'function') {
      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('pointermove', onPointerMove);
      win.addEventListener('pointerup', onPointerUp);
      win.addEventListener('pointercancel', onPointerCancel);
    }
    if (typeof win.requestAnimationFrame === 'function') win.requestAnimationFrame(onFrame);
    return { flow: flow, keys: keys, loop: loop };
  }

  // Boots the page once its document is ready and keeps what boot returned
  // as MazeArcade.live, so the running game can be inspected from the console.
  function start(win) {
    if (win.document.readyState === 'loading') {
      win.document.addEventListener('DOMContentLoaded', function () { api.live = boot(win); });
    } else {
      api.live = boot(win);
    }
  }

  const api = {
    VERSION: VERSION, live: null,
    PALETTE: PALETTE, COLS: COLS, ROWS: ROWS, CELL_W: CELL_W, CELL_H: CELL_H,
    MIN_COLS: MIN_COLS, MIN_ROWS: MIN_ROWS, MAX_COLS: MAX_COLS, MAX_ROWS: MAX_ROWS,
    attr: attr, fgIndex: fgIndex, bgIndex: bgIndex,
    GLYPHS: GLYPHS, hasGlyph: hasGlyph, FACE: FACE, WALL_CODES: WALL_CODES,
    createBuffer: createBuffer, put: put, get: get, fill: fill, text: text, box: box,
    rasterize: rasterize, paintCells: paintCells,
    titleScreen: titleScreen, aboutScreen: aboutScreen, gameOverScreen: gameOverScreen, scoresScreen: scoresScreen,
    settingsScreen: settingsScreen, playingScreen: playingScreen, pausedScreen: pausedScreen,
    screenFor: screenFor, wallCode: wallCode, cameraFor: cameraFor, hudLayout: hudLayout,
    glideMs: glideMs, glideOffset: glideOffset, createGlideCache: createGlideCache, glideFrame: glideFrame, createScroll: createScroll, noteScroll: noteScroll,
    finishScroll: finishScroll, scrollOffset: scrollOffset, scrollActive: scrollActive,
    fitScale: fitScale, playView: playView, paint: paint, boot: boot,
    createStore: createStore, createSpeaker: createSpeaker,
    RULES: RULES, DIRS: DIRS, SKILLS: SKILLS, SFX: SFX,
    difficulty: difficulty, skillRules: skillRules,
    createRng: createRng, rngNext: rngNext, rngInt: rngInt,
    generateLevel: generateLevel, isFree: isFree, canStep: canStep,
    newGame: newGame, step: step, advanceShots: advanceShots, resolveShotHits: resolveShotHits,
    placeHives: placeHives, moveHunters: moveHunters, resolveContact: resolveContact,
    spawnHunters: spawnHunters, beginLevel: beginLevel, nextLevel: nextLevel,
    sightFrom: sightFrom, createSight: createSight, updateSight: updateSight,
    defaultSettings: defaultSettings, scoreRank: scoreRank, addScore: addScore,
    createFlow: createFlow, flowStep: flowStep, pauseFlow: pauseFlow,
    keyName: keyName, createKeys: createKeys, pressKey: pressKey, releaseKey: releaseKey,
    releaseAll: releaseAll, clearPresses: clearPresses, sampleInput: sampleInput,
    aimAt: aimAt, createMouse: createMouse, sampleMouse: sampleMouse,
    SOUNDS: SOUNDS, soundFor: soundFor,
    encodeSettings: encodeSettings, decodeSettings: decodeSettings,
    encodeScores: encodeScores, decodeScores: decodeScores,
    LOOP: LOOP, createLoop: createLoop, advanceLoop: advanceLoop,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MazeArcade = api;
    if (root.document) start(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
