'use strict';

// v0.2.0 (D-9): the saved settings and score table. Short text codecs that never throw on
// damaged input, and a store that writes a cookie plus local storage and reads the cookie first.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

// v0.6.0 item 1: the player of these tests has seen the instructions.
const returning = (h) => { h.flow.firstPlay = null; return h; };

const entry = (name, score, level, skill) => ({ name: name, score: score, level: level, skill: skill });

// A window with a cookie jar and local storage that behave like a browser's.
function fakeStorageWindow(opts) {
  const o = opts || {};
  const jar = new Map();
  const box = new Map();
  const writes = [];
  const doc = {};
  if (o.cookies !== false) {
    Object.defineProperty(doc, 'cookie', {
      get() {
        if (o.cookieThrows) throw new Error('blocked');
        return Array.from(jar, ([k, v]) => k + '=' + v).join('; ');
      },
      set(text) {
        if (o.cookieThrows) throw new Error('blocked');
        writes.push(text);
        if (o.cookiesIgnored) return;
        const pair = text.split(';')[0];
        const at = pair.indexOf('=');
        jar.set(pair.slice(0, at), pair.slice(at + 1));
      },
    });
  }
  // Without cookies the document has no cookie property and takes none.
  if (o.cookies === false) Object.freeze(doc);
  const win = { document: doc };
  if (o.storage !== false) {
    Object.defineProperty(win, 'localStorage', {
      get() {
        if (o.storageThrows) throw new Error('denied');
        return { getItem: (k) => (box.has(k) ? box.get(k) : null), setItem: (k, v) => { box.set(k, String(v)); } };
      },
    });
  }
  return { win, jar, box, writes };
}

// ---- codecs ----

test('D-9 store: default settings are NORMAL, automatic font size, sound on at volume 3 and every effect on', () => {
  const st = api.defaultSettings();
  assert.deepEqual(Object.keys(st).sort(), ['lighting', 'name', 'scroll', 'seen', 'sfx', 'skill', 'sound', 'volume', 'zoom']); // v0.2.1: SCROLL joins the settings; v0.5.0 item 10: LIGHTING; v0.6.0 item 4: seen
  assert.deepEqual([st.skill, st.zoom, st.sound, st.volume, st.name, st.scroll], [1, 0, true, 3, '', 0]);
  assert.deepEqual(Object.keys(st.sfx), api.SFX);
  assert.ok(api.SFX.every((name) => st.sfx[name] === true));
  assert.notEqual(api.defaultSettings(), st);
  assert.notEqual(api.defaultSettings().sfx, st.sfx, 'a fresh object each call');
});

test('D-9 store: settings survive an encode and decode round trip, for every value', () => {
  assert.equal(api.encodeSettings(api.defaultSettings()), 'v1.1.0.1.3.2047.');
  assert.deepEqual(api.decodeSettings(api.encodeSettings(api.defaultSettings())), api.defaultSettings());
  for (let skill = 0; skill < 3; skill++) {
    for (let zoom = 0; zoom <= 8; zoom++) {
      for (const sound of [true, false]) {
        const st = api.defaultSettings();
        st.skill = skill;
        st.zoom = zoom;
        st.sound = sound;
        st.volume = 1 + ((skill + zoom) % 5);
        st.name = ['', 'A', 'CT7'][skill];
        api.SFX.forEach((name, i) => { st.sfx[name] = (i + zoom) % 3 !== 0; });
        assert.deepEqual(api.decodeSettings(api.encodeSettings(st)), st);
      }
    }
  }
  api.SFX.forEach((name) => {
    const st = api.defaultSettings();
    st.sfx[name] = false;
    const back = api.decodeSettings(api.encodeSettings(st));
    assert.deepEqual(api.SFX.filter((n) => !back.sfx[n]), [name], 'the ' + name + ' switch has its own bit');
  });
});

test('SCL-5 store: SMOOTH is saved as the v0.2.0 text, byte for byte; STEP adds one trailing part', () => {
  const st = api.defaultSettings();
  assert.equal(st.scroll, 0);
  assert.equal(api.encodeSettings(st), 'v1.1.0.1.3.2047.', 'SMOOTH: exactly what v0.2.0 wrote');
  st.skill = 2;
  st.zoom = 4;
  st.name = 'CTK';
  assert.equal(api.encodeSettings(st), 'v1.2.4.1.3.2047.CTK');
  st.scroll = 1;
  assert.equal(api.encodeSettings(st), 'v1.2.4.1.3.2047.CTK.1');
  assert.equal(api.encodeSettings(Object.assign(api.defaultSettings(), { scroll: 1 })), 'v1.1.0.1.3.2047..1');
  assert.match(api.encodeSettings(st), /^[A-Za-z0-9.]*$/);
});

test('SCL-5 store: SCROLL survives a round trip with every other field, and a v0.2.0 text loads with SMOOTH', () => {
  for (const scroll of [0, 1]) {
    for (const skill of [0, 1, 2]) {
      for (const zoom of [0, 3, 8]) {
        const st = api.defaultSettings();
        st.scroll = scroll;
        st.skill = skill;
        st.zoom = zoom;
        st.sound = skill !== 1;
        st.volume = 1 + zoom % 5;
        st.name = ['', 'CTK', 'A1'][skill];
        api.SFX.forEach((name, i) => { st.sfx[name] = (i + skill) % 2 === 0; });
        assert.deepEqual(api.decodeSettings(api.encodeSettings(st)), st, scroll + ' ' + skill + ' ' + zoom);
      }
    }
  }
  const old = api.decodeSettings('v1.2.4.0.5.2046.CTK');
  assert.deepEqual([old.skill, old.zoom, old.sound, old.volume, old.name, old.scroll], [2, 4, false, 5, 'CTK', 0]);
  assert.equal(old.sfx.fire, false);
  assert.equal(old.sfx.kill, true);
  const step = api.decodeSettings('v1.2.4.0.5.2046.CTK.1');
  assert.deepEqual(Object.assign({}, step, { scroll: 0 }), old, 'every other field as saved');
  assert.equal(step.scroll, 1);
});

test('SCL-5 store: a damaged SCROLL part decodes to the defaults, never to a half-read value', () => {
  for (const bad of ['v1.2.4.0.5.2046.CTK.0', 'v1.2.4.0.5.2046.CTK.2', 'v1.2.4.0.5.2046.CTK.', 'v1.2.4.0.5.2046.CTK.x', 'v1.2.4.0.5.2046.CTK.11',
    'v1.2.4.0.5.2046.CTK.1.1', 'v1.2.4.0.5.2046.CTK.-1', 'v1.2.4.0.5.2046.CTK. 1', 'v1.2.4.0.5.2046..0']) {
    assert.deepEqual(api.decodeSettings(bad), api.defaultSettings(), bad);
  }
});

test('D-9 store: the encoded text is safe as a cookie value', () => {
  const st = api.defaultSettings();
  st.name = 'Z9Z';
  assert.match(api.encodeSettings(st), /^[A-Za-z0-9.]*$/);
  const table = [entry('AAA', 12345, 12, 2), entry('B', 10, 1, 0)];
  assert.equal(api.encodeScores(table), 'AAA.12345.12.2|B.10.1.0');
  assert.match(api.encodeScores(table), /^[A-Za-z0-9.|]*$/);
  assert.equal(api.encodeScores([]), '');
});

test('D-9 store: damaged, foreign or missing settings text decodes to the defaults and never throws', () => {
  const bad = [undefined, null, 5, {}, '', 'v1', 'v2.1.0.1.3.2047.', 'v1.3.0.1.3.2047.', 'v1.1.9.1.3.2047.', 'v1.1.0.2.3.2047.', 'v1.1.0.1.0.2047.',
    'v1.1.0.1.6.2047.', 'v1.1.0.1.3.2048.', 'v1.1.0.1.3.2047.abcd', 'v1.1.0.1.3.2047.abc', 'v1.1.0.1.3.2047.A B', 'v1.-1.0.1.3.2047.', 'v1.1.5.0.1.3.2047.',
    'v1.1.0.1.3.2047', 'v1.1e0.0.1.3.2047.', 'v1. 1.0.1.3.2047.', 'v1.1.0.1.3.2047.AAA.extra', '<script>', 'v1.1.0.1.3.99999999999999999999.'];
  for (const text of bad) assert.deepEqual(api.decodeSettings(text), api.defaultSettings(), String(text));
});

test('D-9 store: scores survive a round trip; damaged entries are dropped and the rest kept in order', () => {
  const table = [entry('CTK', 9000, 7, 2), entry('AB', 4500, 3, 1), entry('X', 4500, 2, 0), entry('007', 10, 1, 1)];
  assert.deepEqual(api.decodeScores(api.encodeScores(table)), table);
  assert.deepEqual(api.decodeScores(''), []);
  for (const bad of [undefined, null, 5, {}, '|||', 'garbage', 'AAA.1.1', 'AAA.1.1.1.1']) assert.deepEqual(api.decodeScores(bad), [], String(bad));
  const mixed = 'CTK.9000.7.2|toolong.5.1.1|abc.5.1.1|.5.1.1|AB.0.1.1|AB.5.0.1|AB.5.1.3|AB.-5.1.1|AB.1e3.1.1|AB.4500.3.1|A B.5.1.1';
  assert.deepEqual(api.decodeScores(mixed), [entry('CTK', 9000, 7, 2), entry('AB', 4500, 3, 1)]);
});

test('D-9 store: a decoded table is sorted best first and cut to scoreSlots entries', () => {
  const parts = [];
  for (let i = 1; i <= 15; i++) parts.push('P' + (i % 10) + '.' + i * 10 + '.1.1');
  const table = api.decodeScores(parts.join('|'));
  assert.equal(table.length, api.RULES.scoreSlots);
  assert.deepEqual(table.map((e) => e.score), [150, 140, 130, 120, 110, 100, 90, 80, 70, 60]);
});

// ---- the store ----

test('D-9 store: a value is written as a year-long cookie and to local storage, under the game\'s own prefix', () => {
  const f = fakeStorageWindow();
  const store = api.createStore(f.win);
  assert.equal(store.read('settings'), null, 'nothing saved yet');
  store.write('settings', 'v1.2.4.0.5.2047.CTK');
  assert.equal(f.writes.length, 1);
  assert.match(f.writes[0], /^mazearcade_settings=v1\.2\.4\.0\.5\.2047\.CTK; /);
  assert.match(f.writes[0], /max-age=31536000/);
  assert.match(f.writes[0], /path=\//);
  assert.match(f.writes[0], /samesite=lax/i);
  assert.equal(f.box.get('mazearcade_settings'), 'v1.2.4.0.5.2047.CTK');
  assert.equal(store.read('settings'), 'v1.2.4.0.5.2047.CTK');
  assert.equal(store.read('scores'), null, 'another key is separate');
});

test('D-9 store: the cookie value is escaped, so a score table with separators reads back whole', () => {
  const f = fakeStorageWindow();
  const store = api.createStore(f.win);
  const text = api.encodeScores([entry('A', 30, 1, 1), entry('B', 20, 2, 0)]);
  store.write('scores', text);
  assert.doesNotMatch(f.writes[0].split(';')[0], /\|/, 'no raw separator in the cookie');
  f.box.clear();
  assert.equal(store.read('scores'), text, 'read back from the cookie alone');
});

test('D-9 store: the cookie is read first; local storage is the fallback when the browser keeps no cookie', () => {
  const both = fakeStorageWindow();
  both.jar.set('mazearcade_settings', 'from-cookie');
  both.box.set('mazearcade_settings', 'from-storage');
  both.jar.set('other', 'x');
  both.jar.set('xmazearcade_settings', 'y');
  assert.equal(api.createStore(both.win).read('settings'), 'from-cookie');

  const fileUrl = fakeStorageWindow({ cookiesIgnored: true });
  const store = api.createStore(fileUrl.win);
  store.write('scores', 'CTK.500.2.1');
  assert.equal(fileUrl.jar.size, 0, 'a page opened from disk: the cookie did not stick');
  assert.equal(store.read('scores'), 'CTK.500.2.1', 'local storage kept it');
});

test('D-9 store: with no cookies and no storage, or with both throwing, the store reads null and never throws', () => {
  const windows = [
    fakeStorageWindow({ cookies: false, storage: false }).win,
    fakeStorageWindow({ cookieThrows: true, storageThrows: true }).win,
    { document: Object.freeze({}) },
    { document: Object.freeze({ cookie: 5 }), localStorage: {} },
  ];
  for (const win of windows) {
    const store = api.createStore(win);
    store.write('settings', 'v1.1.0.1.3.2047.');
    assert.equal(store.read('settings'), null);
  }
  const half = fakeStorageWindow({ cookieThrows: true });
  const store = api.createStore(half.win);
  store.write('settings', 'kept');
  assert.equal(store.read('settings'), 'kept', 'cookies blocked, storage works');
});

// ---- the page saves and loads ----

function pageWindow(saved) {
  const f = fakeStorageWindow();
  for (const key of Object.keys(saved || {})) f.jar.set('mazearcade_' + key, encodeURIComponent(saved[key]));
  const frames = [];
  const listeners = {};
  const canvas = { style: {}, width: 0, height: 0, getContext: () => ({ putImageData() {}, imageSmoothingEnabled: true }) };
  Object.assign(f.win, {
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    ImageData: class { constructor(d, w, h) { this.data = d; this.width = w; this.height = h; } },
    addEventListener: (type, fn) => { listeners[type] = fn; },
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
  });
  Object.assign(f.win.document, { body: { appendChild() {} }, getElementById: () => null, createElement: () => canvas });
  let clock = 0;
  const tick = (n) => {
    for (let i = 0; i < (n || 1); i++) {
      clock += 34;
      frames.shift()(clock);
    }
  };
  const key = (name) => {
    listeners.keydown({ key: name, preventDefault() {} });
    listeners.keyup({ key: name });
    tick(1);
  };
  return Object.assign(f, { tick, key, listeners });
}

test('D-9 store: the page loads saved settings and scores at boot', () => {
  const f = pageWindow({ settings: 'v1.2.4.0.5.2046.CTK', scores: 'CTK.9000.7.2|AB.4500.3.1' });
  const h = returning(api.boot(f.win, { seed: 1 }));
  assert.equal(h.flow.settings.skill, 2);
  assert.equal(h.flow.settings.zoom, 4);
  assert.equal(h.flow.settings.sound, false);
  assert.equal(h.flow.settings.volume, 5);
  assert.equal(h.flow.settings.sfx.fire, false);
  assert.equal(h.flow.settings.name, 'CTK');
  assert.deepEqual(h.flow.scores, [entry('CTK', 9000, 7, 2), entry('AB', 4500, 3, 1)]);
  assert.equal(f.writes.length, 0, 'nothing is written back until something changes');
});

test('D-9 store: a page with damaged saved data boots on the defaults', () => {
  const f = pageWindow({ settings: 'nonsense', scores: '|||x' });
  const h = returning(api.boot(f.win, { seed: 1 }));
  assert.deepEqual(h.flow.settings, api.defaultSettings());
  assert.deepEqual(h.flow.scores, []);
});

test('D-9 store: a changed setting is saved on the tick it changes, and a quiet tick writes nothing', () => {
  const f = pageWindow();
  const h = returning(api.boot(f.win, { seed: 1 }));
  f.tick(1);
  f.tick(5);
  assert.equal(f.writes.length, 0);
  f.key('m');
  assert.equal(h.flow.settings.sound, false);
  assert.equal(f.writes.length, 1);
  assert.match(f.writes[0], /^mazearcade_settings=v1\.1\.0\.0\.3\.2047\.;/);
  assert.equal(f.box.get('mazearcade_settings'), 'v1.1.0.0.3.2047.');
  f.tick(10);
  assert.equal(f.writes.length, 1);
  f.key('ArrowDown');
  f.key('ArrowRight');
  assert.equal(h.flow.settings.skill, 2);
  assert.equal(f.box.get('mazearcade_settings'), 'v1.2.0.0.3.2047.');
});

test('SCL-5 store: the page loads a saved STEP, and a SCROLL change made in the settings is saved at once', () => {
  const f = pageWindow({ settings: 'v1.1.0.1.3.2047..1' });
  const h = returning(api.boot(f.win, { seed: 1 }));
  assert.equal(h.flow.settings.scroll, 1);
  assert.equal(f.writes.length, 0);
  const g = pageWindow({ settings: 'v1.1.0.1.3.2047.' });
  const k = returning(api.boot(g.win, { seed: 1 }));
  assert.equal(k.flow.settings.scroll, 0, 'a v0.2.0 value loads with SMOOTH');
  g.tick(1);
  g.key('ArrowDown');
  g.key('ArrowDown');
  g.key('Enter');
  assert.equal(k.flow.mode, 'settings');
  for (let i = 0; i < 6; i++) g.key('ArrowDown'); // v0.6.0 amendment 1
  assert.equal(k.flow.cursor, 6);
  g.key('ArrowRight');
  assert.equal(k.flow.settings.scroll, 1);
  assert.equal(g.box.get('mazearcade_settings'), 'v1.1.0.1.3.2047..1');
  g.key('ArrowLeft');
  assert.equal(g.box.get('mazearcade_settings'), 'v1.1.0.1.3.2047.', 'back on SMOOTH it is the v0.2.0 text again');
});

test('D-9 store: a high score entered through the page keys is saved and is there on the next visit', () => {
  const f = pageWindow();
  const h = returning(api.boot(f.win, { seed: 4 }));
  f.tick(1);
  f.key('Enter');
  assert.equal(h.flow.mode, 'playing');
  h.flow.game.score = 730;
  h.flow.game.lives = 1;
  h.flow.game.hunters.push({ x: h.flow.game.player.x, y: h.flow.game.player.y });
  f.tick(1);
  assert.equal(h.flow.mode, 'entry');
  for (const name of ['c', 'T', 'k']) f.key(name);
  assert.equal(h.flow.entry, 'CTK', 'typed initials reach the flow, in upper case');
  f.key('Backspace');
  f.key('7');
  f.key('Enter');
  assert.equal(h.flow.mode, 'gameover');
  assert.deepEqual(h.flow.scores, [entry('CT7', 730, 1, 1)]);
  assert.equal(f.box.get('mazearcade_scores'), 'CT7.730.1.1');
  assert.equal(decodeURIComponent(f.jar.get('mazearcade_scores')), 'CT7.730.1.1');
  assert.equal(f.box.get('mazearcade_settings'), 'v1.1.0.1.3.2047.CT7', 'the initials are saved with the settings');

  const again = pageWindow();
  for (const [k, v] of f.jar) again.jar.set(k, v);
  const next = returning(api.boot(again.win, { seed: 9 }));
  assert.deepEqual(next.flow.scores, [entry('CT7', 730, 1, 1)]);
  assert.equal(next.flow.settings.name, 'CT7');
});

// ---- item 17: HUNTER FIRES in the saved text ----

const V020 = 'v1.2.4.0.5.2046.CTK';
const V021_STEP = 'v1.2.4.0.5.2046.CTK.1';

test('item 17: a literal v0.2.0 text and both literal v0.2.1 texts (SMOOTH and STEP) decode with every field as saved and HUNTER FIRES on', () => {
  const smooth = api.decodeSettings(V020);
  assert.deepEqual([smooth.skill, smooth.zoom, smooth.sound, smooth.volume, smooth.name, smooth.scroll], [2, 4, false, 5, 'CTK', 0]);
  assert.equal(smooth.sfx.fire, false);
  assert.equal(smooth.sfx.shooterFire, true);
  assert.deepEqual(api.decodeSettings('v1.2.4.0.5.2046.CTK'), smooth, 'a v0.2.1 SMOOTH text is the v0.2.0 text');
  const step = api.decodeSettings(V021_STEP);
  assert.deepEqual([step.skill, step.zoom, step.sound, step.volume, step.name, step.scroll, step.sfx.shooterFire], [2, 4, false, 5, 'CTK', 1, true]);
  assert.deepEqual(Object.assign({}, step, { scroll: 0 }), smooth, 'every other field as saved');
  for (const [text, bits] of [['v1.1.0.1.3.2047.', 2047], ['v1.0.2.1.1.0.', 0], ['v1.1.3.1.4.1365.AB', 1365]]) {
    const st = api.decodeSettings(text);
    const old = ['fire', 'kill', 'hiveHit', 'hiveDown', 'spawn', 'alert', 'lifeLost', 'levelClear', 'gameOver', 'highScore', 'menu'];
    old.forEach((name, i) => assert.equal(st.sfx[name], (bits & (1 << i)) !== 0, text + ' ' + name));
    assert.equal(st.sfx.shooterFire, true, text);
  }
});

test('item 17: the page boots from literal v0.2.0 and v0.2.1 settings and scores: every field as saved, the new switch on, nothing written back', () => {
  for (const [text, scroll] of [[V020, 0], [V021_STEP, 1]]) {
    const f = pageWindow({ settings: text, scores: 'CTK.9000.7.2|AB.4500.3.1' });
    const h = returning(api.boot(f.win, { seed: 1 }));
    assert.deepEqual([h.flow.settings.skill, h.flow.settings.zoom, h.flow.settings.sound, h.flow.settings.volume, h.flow.settings.name, h.flow.settings.scroll], [2, 4, false, 5, 'CTK', scroll]);
    assert.equal(h.flow.settings.sfx.fire, false);
    assert.equal(h.flow.settings.sfx.shooterFire, true);
    assert.deepEqual(h.flow.scores, [entry('CTK', 9000, 7, 2), entry('AB', 4500, 3, 1)]);
    f.tick(3);
    assert.equal(f.writes.length, 0, 'nothing is written back');
  }
});

test('item 17: with the switch on, the saved text is the v0.2.1 text byte for byte, SMOOTH and STEP', () => {
  const st = api.decodeSettings(V020);
  assert.equal(api.encodeSettings(st), V020);
  st.scroll = 1;
  assert.equal(api.encodeSettings(st), V021_STEP);
  assert.equal(api.encodeSettings(api.defaultSettings()), 'v1.1.0.1.3.2047.');
  const wide = api.defaultSettings();
  wide.sfx.menu = false;
  assert.equal(api.encodeSettings(wide), 'v1.1.0.1.3.1023.', 'the eleven old switches keep their bits');
});

test('item 17: the switch off survives a round trip, with SMOOTH and with STEP', () => {
  const st = api.defaultSettings();
  st.sfx.shooterFire = false;
  assert.equal(api.encodeSettings(st), 'v1.1.0.1.3.2047..x1');
  assert.deepEqual(api.decodeSettings('v1.1.0.1.3.2047..x1'), st);
  st.scroll = 1;
  st.name = 'CTK';
  st.skill = 2;
  assert.equal(api.encodeSettings(st), 'v1.2.0.1.3.2047.CTK.1.x1');
  assert.deepEqual(api.decodeSettings('v1.2.0.1.3.2047.CTK.1.x1'), st);
  st.scroll = 0;
  assert.equal(api.encodeSettings(st), 'v1.2.0.1.3.2047.CTK.x1');
  assert.deepEqual(api.decodeSettings('v1.2.0.1.3.2047.CTK.x1'), st);
  assert.match(api.encodeSettings(st), /^[A-Za-z0-9.]*$/);
  const mixed = api.defaultSettings();
  mixed.sfx.shooterFire = false;
  mixed.sfx.fire = false;
  assert.equal(api.encodeSettings(mixed), 'v1.1.0.1.3.2046..x1');
  assert.deepEqual(api.decodeSettings(api.encodeSettings(mixed)), mixed);
});

test('item 17: each legal ending is read and each malformed one decodes to the defaults', () => {
  const head = 'v1.2.4.0.5.2046.CTK';
  const legal = [
    [head, 0, true, true], [head + '.1', 1, true, true],
    [head + '.x1', 0, false, true], [head + '.1.x1', 1, false, true],
    [head + '.x2', 0, true, false], [head + '.1.x2', 1, true, false],
    [head + '.x3', 0, false, false], [head + '.1.x3', 1, false, false],
  ];
  for (const [text, scroll, fires, powerUp] of legal) {
    const st = api.decodeSettings(text);
    assert.deepEqual([st.skill, st.name, st.scroll, st.sfx.shooterFire, st.sfx.powerUp], [2, 'CTK', scroll, fires, powerUp], text);
  }
  for (const end of ['.x1.1', '.x0', '.x', '.X1', '.x1.x1', '.x01', '.1.1.x1', '.1.x1.x1', '.x11', '.1.x', '.0.x1', '.2.x1', '.x1.x1.1']) {
    assert.deepEqual(api.decodeSettings(head + end), api.defaultSettings(), end);
  }
  assert.deepEqual(api.decodeSettings('v1.2.4.0.5.2048.CTK'), api.defaultSettings(), 'bits stay within the eleven old switches');
});

test('item 17: POWER-UP and HUNTER FIRES use separate bits in the optional ending', () => {
  for (const scroll of [0, 1]) {
    const base = scroll ? V021_STEP : V020;
    for (const [suffix, hunterFires, powerUp] of [['', true, true], ['.x1', false, true], ['.x2', true, false], ['.x3', false, false]]) {
      const st = api.decodeSettings(base);
      assert.equal(st.sfx.powerUp, true, 'legacy text defaults POWER-UP to on');
      st.sfx.shooterFire = hunterFires;
      st.sfx.powerUp = powerUp;
      assert.equal(api.encodeSettings(st), base + suffix);
      assert.deepEqual(api.decodeSettings(base + suffix), st);
    }
  }
  for (const end of ['.x4', '.x03', '.x2.1', '.x3.x1', '.1.x02', '.1.x4', '.1.x2.1']) {
    assert.deepEqual(api.decodeSettings(V020 + end), api.defaultSettings(), end);
  }
});

test('item 17: the page loads legacy settings and scores, persists POWER-UP off, and restores the legacy bytes when on', () => {
  for (const [saved, scroll] of [[V020, 0], [V021_STEP, 1]]) {
    const scores = 'CTK.9000.7.2|AB.4500.3.1';
    const f = pageWindow({ settings: saved, scores });
    const h = returning(api.boot(f.win, { seed: 1 }));
    const st = h.flow.settings;
    assert.deepEqual([st.skill, st.zoom, st.sound, st.volume, st.name, st.scroll], [2, 4, false, 5, 'CTK', scroll]);
    assert.deepEqual([st.sfx.fire, st.sfx.shooterFire, st.sfx.powerUp], [false, true, true]);
    assert.deepEqual(h.flow.scores, [entry('CTK', 9000, 7, 2), entry('AB', 4500, 3, 1)]);
    f.tick(1);
    assert.equal(f.writes.length, 0);
    for (const key of ['ArrowDown', 'ArrowDown', 'Enter']) f.key(key);
    assert.equal(h.flow.mode, 'settings');
    for (let i = 0; i < 5; i++) f.key('ArrowDown'); // v0.6.0 amendment 1
    f.key('Enter');
    for (let i = 0; i < 12; i++) f.key('ArrowDown');
    assert.equal(h.flow.cursor, 12);
    f.key('Enter');
    assert.equal(st.sfx.powerUp, false);
    assert.equal(f.box.get('mazearcade_settings'), saved + '.x2');
    const next = pageWindow({ settings: saved + '.x2', scores });
    assert.equal(returning(api.boot(next.win, { seed: 1 })).flow.settings.sfx.powerUp, false);
    f.key('Enter');
    assert.equal(st.sfx.powerUp, true);
    assert.equal(f.box.get('mazearcade_settings'), saved);
    assert.equal(f.jar.get('mazearcade_scores'), encodeURIComponent(scores));
    assert.equal(f.box.has('mazearcade_scores'), false, 'the existing score table was never rewritten');
  }
});

test('item 17: the page saves HUNTER FIRES off with the xN ending and the v0.2.1 text again when it is on', () => {
  const f = pageWindow({ settings: V020 });
  const h = returning(api.boot(f.win, { seed: 1 }));
  f.tick(1);
  f.key('ArrowDown');
  f.key('ArrowDown');
  f.key('Enter');
  assert.equal(h.flow.mode, 'settings');
  for (let i = 0; i < 5; i++) f.key('ArrowDown'); // v0.6.0 amendment 1
  f.key('Enter');
  for (let i = 0; i < 11; i++) f.key('ArrowDown');
  assert.equal(h.flow.cursor, 11);
  f.key('Enter');
  assert.equal(h.flow.settings.sfx.shooterFire, false);
  assert.equal(f.box.get('mazearcade_settings'), 'v1.2.4.0.5.2046.CTK.x1');
  f.key('Enter');
  assert.equal(f.box.get('mazearcade_settings'), V020);
});
