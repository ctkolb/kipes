'use strict';

// ENV-2 no network/dependencies, ENV-3 classic script loads with and without CommonJS,
// DSP-5 no CSS effects, sprites, images, text drawing or filters.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const stripJsComments = (s) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
const stripHtmlComments = (s) => s.replace(/<!--[\s\S]*?-->/g, '');

test('index.html and src/game.js exist', () => {
  assert.ok(fs.existsSync(path.join(root, 'index.html')), 'index.html');
  assert.ok(fs.existsSync(path.join(root, 'src', 'game.js')), 'src/game.js');
});

test('index.html loads exactly one relative classic script: src/game.js', () => {
  const html = stripHtmlComments(read('index.html'));
  assert.match(html, /^\s*<!doctype html>/i);
  const tags = html.match(/<script\b[^>]*>/gi) || [];
  assert.equal(tags.length, 1, 'one script tag');
  assert.match(tags[0], /\bsrc\s*=\s*["']src\/game\.js["']/);
  assert.doesNotMatch(tags[0], /\btype\s*=/i, 'classic script: no type attribute, so never a module');
  assert.match(html, /<script\b[^>]*>\s*<\/script>/i, 'no inline script body');
});

test('index.html has no network, dependency or media elements', () => {
  const html = stripHtmlComments(read('index.html'));
  assert.doesNotMatch(html, /https?:/i);
  assert.doesNotMatch(html, /\/\//);
  for (const tag of ['link', 'img', 'iframe', 'video', 'audio', 'source', 'object', 'embed', 'svg', 'picture', 'base', 'form', 'input']) {
    assert.doesNotMatch(html, new RegExp('<' + tag + '\\b', 'i'), '<' + tag + '>');
  }
  assert.doesNotMatch(html, /@import|@font-face|url\s*\(/i);
});

test('index.html uses no CSS effects and asks for pixelated integer scaling', () => {
  const html = stripHtmlComments(read('index.html'));
  const effects = ['filter', 'box-shadow', 'text-shadow', 'transition', 'animation', 'transform', 'opacity',
    'blur', 'gradient', 'backdrop', 'mask', 'clip-path', 'background-image', 'perspective', 'mix-blend-mode'];
  for (const e of effects) assert.ok(!html.toLowerCase().includes(e), 'CSS effect: ' + e);
  assert.match(html, /image-rendering\s*:\s*pixelated/i);
  assert.doesNotMatch(html, /image-rendering\s*:\s*(auto|smooth|high-quality)/i);
});

test('src/game.js has no module syntax, network access, storage, image or text drawing calls', () => {
  const src = stripJsComments(read('src/game.js'));
  const banned = [
    /\bimport\b/, /\bexport\b/, /\bfetch\b/, /\bXMLHttpRequest\b/, /\bWebSocket\b/, /\bEventSource\b/,
    /\bsendBeacon\b/, /\bimportScripts\b/, /\bWorker\b/, /\blocalStorage\b/, /\bsessionStorage\b/, /\bindexedDB\b/,
    /\bfillText\b/, /\bstrokeText\b/, /\bdrawImage\b/, /\bcreateImageBitmap\b/, /\bnew\s+Image\b/,
    /\bImage\s*\(/, /\bfilter\b/, /\bshadowBlur\b/, /\bshadowColor\b/, /\bglobalAlpha\b/,
    /\bglobalCompositeOperation\b/, /\beval\b/, /\bsetTimeout\b/, /\bsetInterval\b/,
    /:\/\//, /\/\//,
  ];
  for (const re of banned) assert.doesNotMatch(src, re, String(re));
  assert.doesNotMatch(read('src/game.js'), /https?:/i, 'no URL anywhere, comments included');
  assert.match(src, /imageSmoothingEnabled\s*=\s*false/);
  assert.doesNotMatch(src, /imageSmoothingEnabled\s*=\s*true/);
});

const SURFACE = ['PALETTE', 'COLS', 'ROWS', 'CELL_W', 'CELL_H', 'attr', 'fgIndex', 'bgIndex', 'GLYPHS', 'hasGlyph',
  'createBuffer', 'put', 'get', 'fill', 'text', 'box', 'rasterize', 'titleScreen', 'fitScale', 'paint', 'boot'];

test('require() exposes the CommonJS interface', () => {
  const api = require('../src/game.js');
  for (const name of SURFACE) assert.ok(name in api, 'export ' + name);
  assert.equal(typeof api.rasterize, 'function');
  assert.equal(typeof api.boot, 'function');
});

test('the script runs as a classic script in a bare context: no module, require or document needed', () => {
  const sandbox = {};
  vm.runInNewContext(read('src/game.js'), sandbox, { filename: 'src/game.js' });
  assert.equal(typeof sandbox.MazeArcade, 'object');
  for (const name of SURFACE) assert.ok(name in sandbox.MazeArcade, 'global ' + name);
  const api = sandbox.MazeArcade;
  const frame = api.rasterize(api.titleScreen(), 1);
  assert.equal(frame.width, 640);
  assert.equal(frame.height, 400);
  assert.equal(frame.data.length, 640 * 400 * 4);
  assert.equal('module' in sandbox, false);
});

function browserSandbox(readyState) {
  const calls = [];
  const canvas = {
    style: {}, width: 0, height: 0,
    getContext: () => ({ putImageData: (img) => calls.push(img), imageSmoothingEnabled: true }),
  };
  const body = { children: [], appendChild(el) { this.children.push(el); } };
  const doc = {
    readyState, body, listeners: {},
    getElementById: () => null,
    createElement: () => canvas,
    addEventListener(type, fn) { this.listeners[type] = fn; },
  };
  const sandbox = {
    document: doc, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    ImageData: class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } },
    addEventListener() {},
  };
  return { sandbox, doc, canvas, body, calls };
}

test('in a browser-like global the script boots itself once the document is ready', () => {
  const b = browserSandbox('complete');
  vm.runInNewContext(read('src/game.js'), b.sandbox, { filename: 'src/game.js' });
  assert.deepEqual(b.body.children, [b.canvas]);
  assert.equal(b.calls.length, 1);
  assert.equal(b.calls[0].width, 1280);
  assert.equal(b.calls[0].height, 800);
});

test('while the document is still loading the script waits for DOMContentLoaded', () => {
  const b = browserSandbox('loading');
  vm.runInNewContext(read('src/game.js'), b.sandbox, { filename: 'src/game.js' });
  assert.equal(b.body.children.length, 0);
  assert.equal(typeof b.doc.listeners.DOMContentLoaded, 'function');
  b.doc.listeners.DOMContentLoaded();
  assert.deepEqual(b.body.children, [b.canvas]);
  assert.equal(b.calls.length, 1);
});
