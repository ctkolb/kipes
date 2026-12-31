'use strict';

// Draws share-icon.png, the picture a link to Kipes shows when it is shared
// (the og:image of index.html). The scene is a 20 x 10 cell playfield drawn
// with the game's own glyphs, palette and raster: a room with walls, a hive,
// a hunter and a shooter, and the player firing two waves diagonally at them.
// The waves are yellow by the owner's choice; in the game they are light cyan.
//
// Run from the repository root to write the file again:  node tools/share-icon.js

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const game = require('../src/game.js');

const SCALE = 6;
const FILE = path.join(__dirname, '..', 'share-icon.png');

// # wall, P player, o wave ring, O wave disc, H hunter, S shooter, X hive.
const SCENE = Object.freeze([
  '##############..####',
  '#........H.........#',
  '#.......o...S...X..#',
  '#........O.........#',
  '#.........o...######',
  '#....o........#.....',
  '#.....O.......#.....',
  '#......o......#.....',
  '#...P...............',
  '#####....###########',
]);

const SHOOTER_ANGRY = 0x86;

function look(ch) {
  switch (ch) {
    case 'P': return { code: game.FACE.player, attr: game.attr(15, 0) };
    case 'o': return { code: 0x09, attr: game.attr(14, 0) };
    case 'O': return { code: 0x07, attr: game.attr(14, 0) };
    case 'H': return { code: game.FACE.angry, attr: game.attr(12, 0) };
    case 'S': return { code: SHOOTER_ANGRY, attr: game.attr(0, 12) };
    case 'X': return { code: 0xdb, attr: game.attr(13, 0) };
    default: return null;
  }
}

// The scene as a text buffer, walls joined as the game joins them.
function sceneBuffer() {
  const level = { w: SCENE[0].length, h: SCENE.length, rows: SCENE };
  const b = game.createBuffer(level.w, level.h);
  game.fill(b, 0x20, game.attr(7, 0));
  for (let y = 0; y < level.h; y++) {
    for (let x = 0; x < level.w; x++) {
      const ch = SCENE[y].charAt(x);
      if (ch === '#') game.put(b, x, y, game.wallCode(level, x, y), game.attr(3, 0));
      else if (look(ch) !== null) game.put(b, x, y, look(ch).code, look(ch).attr);
    }
  }
  return b;
}

// The scene as RGBA pixels: { width, height, data }.
function sceneFrame() {
  return game.rasterize(sceneBuffer(), SCALE);
}

function crc32(buf) {
  let r = ~0;
  for (let n = 0; n < buf.length; n++) {
    r ^= buf[n];
    for (let k = 0; k < 8; k++) r = r & 1 ? 0xedb88320 ^ (r >>> 1) : r >>> 1;
  }
  return ~r >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
  const sum = Buffer.alloc(4);
  sum.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, sum]);
}

// An RGBA frame as an 8-bit RGB PNG, every row unfiltered.
function encodePng(frame) {
  const stride = frame.width * 3 + 1;
  const raw = Buffer.alloc(stride * frame.height);
  for (let y = 0; y < frame.height; y++) {
    for (let x = 0; x < frame.width; x++) {
      const from = (y * frame.width + x) * 4;
      const to = y * stride + 1 + x * 3;
      raw[to] = frame.data[from];
      raw[to + 1] = frame.data[from + 1];
      raw[to + 2] = frame.data[from + 2];
    }
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(frame.width, 0);
  head.writeUInt32BE(frame.height, 4);
  head[8] = 8;
  head[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

module.exports = { SCENE: SCENE, SCALE: SCALE, FILE: FILE, sceneBuffer: sceneBuffer, sceneFrame: sceneFrame, encodePng: encodePng };

if (require.main === module) {
  const frame = sceneFrame();
  fs.writeFileSync(FILE, encodePng(frame));
  console.log(path.basename(FILE) + ' ' + frame.width + 'x' + frame.height);
}
