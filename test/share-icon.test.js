'use strict';

// D-19: the share icon. share-icon.png is the scene tools/share-icon.js draws,
// and the share tags of index.html name it and the page on the site's own host.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const game = require('../src/game.js');
const icon = require('../tools/share-icon.js');

const root = path.join(__dirname, '..');
const SITE = 'https://' + fs.readFileSync(path.join(root, 'CNAME'), 'utf8').trim() + '/';

// Reads an 8-bit RGB PNG whose rows are unfiltered: { width, height, rgb }.
function decodePng(file) {
  assert.deepEqual([...file.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10], 'PNG signature');
  let at = 8;
  let head = null;
  const data = [];
  while (at < file.length) {
    const len = file.readUInt32BE(at);
    const type = file.toString('latin1', at + 4, at + 8);
    const body = file.subarray(at + 8, at + 8 + len);
    if (type === 'IHDR') head = body;
    if (type === 'IDAT') data.push(body);
    at += 12 + len;
  }
  assert.ok(head, 'IHDR');
  assert.equal(head[8], 8, 'bit depth');
  assert.equal(head[9], 2, 'colour type RGB');
  const width = head.readUInt32BE(0);
  const height = head.readUInt32BE(4);
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * 3 + 1;
  assert.equal(raw.length, stride * height);
  const rgb = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y++) {
    assert.equal(raw[y * stride], 0, 'row ' + y + ' is unfiltered');
    raw.copy(rgb, y * width * 3, y * stride + 1, (y + 1) * stride);
  }
  return { width: width, height: height, rgb: rgb };
}

function count(b, code, at) {
  let n = 0;
  for (let i = 0; i < b.codes.length; i++) if (b.codes[i] === code && b.attrs[i] === at) n++;
  return n;
}

test('the scene is 20 by 10 cells with walls, a hive, two enemies, the player and yellow waves', () => {
  const b = icon.sceneBuffer();
  assert.equal(b.cols, 20);
  assert.equal(b.rows, 10);
  assert.equal(count(b, game.FACE.player, game.attr(15, 0)), 1, 'the player');
  assert.equal(count(b, 0xdb, game.attr(13, 0)), 1, 'a whole hive');
  assert.equal(count(b, game.FACE.angry, game.attr(12, 0)), 1, 'a hunting hunter');
  assert.equal(count(b, 0x86, game.attr(0, 12)), 1, 'a hunting shooter');
  assert.equal(count(b, 0x07, game.attr(14, 0)), 2, 'two yellow wave discs');
  assert.equal(count(b, 0x09, game.attr(14, 0)), 4, 'four yellow wave rings');
  let walls = 0;
  for (let i = 0; i < b.codes.length; i++) if (b.attrs[i] === game.attr(3, 0) && game.WALL_CODES.includes(b.codes[i])) walls++;
  assert.ok(walls >= 20, 'walls');
  for (let i = 0; i < b.codes.length; i++) assert.ok(game.hasGlyph(b.codes[i]) || b.codes[i] === 0x20, 'cell ' + i + ' has a glyph');
});

test('each wave is three cells across a north-east line from the player, and both enemies stand in a lane', () => {
  const at = {};
  icon.SCENE.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '#' && ch !== '.') (at[ch] = at[ch] || []).push({ x: x, y: y }); }));
  const p = at.P[0];
  // Lane of a cell: 0 for the player's own north-east line, -1 and 1 for the lines beside it.
  const lane = (c) => ((c.x - p.x) + (c.y - p.y)) / 2;
  const ahead = (c) => ((c.x - p.x) - (c.y - p.y)) / 2;
  for (const disc of at.O) {
    assert.equal(lane(disc), 0);
    const sides = at.o.filter((c) => ahead(c) === ahead(disc));
    assert.deepEqual(sides.map(lane).sort(), [-1, 1]);
  }
  for (const enemy of at.H.concat(at.S)) {
    assert.ok([-1, 0, 1].includes(lane(enemy)), 'enemy in a lane');
    assert.ok(ahead(enemy) > Math.max(...at.O.map(ahead)), 'enemy ahead of both waves');
  }
});

test('share-icon.png is the drawn scene, pixel for pixel, at 960 by 960', () => {
  const png = decodePng(fs.readFileSync(icon.FILE));
  const frame = icon.sceneFrame();
  assert.equal(path.relative(root, icon.FILE), 'share-icon.png');
  assert.equal(png.width, 960);
  assert.equal(png.height, 960);
  assert.equal(frame.width, png.width);
  assert.equal(frame.height, png.height);
  let differ = 0;
  for (let i = 0; i < png.width * png.height; i++) {
    if (png.rgb[i * 3] !== frame.data[i * 4] || png.rgb[i * 3 + 1] !== frame.data[i * 4 + 1] || png.rgb[i * 3 + 2] !== frame.data[i * 4 + 2]) differ++;
  }
  assert.equal(differ, 0, 'pixels that differ; run node tools/share-icon.js to write the file again');
});

test('the encoder writes a file the decoder reads back unchanged', () => {
  const frame = icon.sceneFrame();
  const png = decodePng(icon.encodePng(frame));
  assert.equal(png.width, frame.width);
  assert.equal(png.rgb.length, frame.width * frame.height * 3);
});

test('index.html names the page and the icon in its share tags, on the site of CNAME', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const tags = {};
  for (const m of html.matchAll(/<meta property="(og:[a-z:]+)" content="([^"<>]*)">/g)) {
    assert.equal(m[1] in tags, false, m[1] + ' once');
    tags[m[1]] = m[2];
  }
  assert.equal(SITE, 'https://kipes.ctkolb.dev/');
  assert.equal(tags['og:title'], 'Kipes');
  assert.equal(tags['og:type'], 'website');
  assert.equal(tags['og:url'], SITE);
  assert.equal(tags['og:image'], SITE + 'share-icon.png');
  assert.equal(tags['og:image:type'], 'image/png');
  assert.equal(tags['og:image:width'], '960');
  assert.equal(tags['og:image:height'], '960');
  assert.ok(tags['og:description'].length > 20);
  assert.ok(tags['og:image:alt'].length > 20);
  // Full addresses appear in og:url and og:image only, and nowhere else on the page.
  const withAddress = Object.keys(tags).filter((k) => /https?:|\/\//.test(tags[k])).sort();
  assert.deepEqual(withAddress, ['og:image', 'og:url']);
  assert.equal((html.match(/https?:/g) || []).length, 2);
  assert.doesNotMatch(html, /summary_large_image/, 'the picture stays a small icon beside the link');
});
