/*
 * Maze arcade, S2: text-mode foundation and title screen.
 *
 * One classic script. It works as a plain <script> in the browser (exposes
 * the global MazeArcade and starts itself) and under Node (CommonJS export).
 * Sections: PALETTE, FONT, BUFFER, RASTER, SCREENS, BROWSER.
 * No game logic, no input, no timers in this stage.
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

  function boot(win) {
    const doc = win.document;
    const host = doc.getElementById('screen') || doc.body;
    const canvas = doc.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D canvas is not available');
    const buffer = titleScreen();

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

    host.appendChild(canvas);
    draw();
    win.addEventListener('resize', draw);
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
    rasterize: rasterize, titleScreen: titleScreen,
    fitScale: fitScale, paint: paint, boot: boot,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    root.MazeArcade = api;
    if (root.document) start(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
