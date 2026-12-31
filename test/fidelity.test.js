'use strict';

// FID-2: every tunable in RULES is documented with its value (docs/fidelity.md, "Numeric values")
// and recorded in docs/decisions.md: the owner-approved values of D-5, D-6, D-7 and D-8, and over
// them the v0.2.0 values of D-9 (the builder's first set for the features the owner asked for).

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const api = require('../src/game.js');

const read = (rel) => fs.readFileSync(path.join(__dirname, '..', rel), 'utf8');

// The initial values the owner approved (D-5), then the S4 shot values (D-6),
// then the S5 hive and hunter values (D-7), then the S6 score, life and difficulty values (D-8).
const D5_VALUES = {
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
};
const D6_VALUES = { shotCap: 3, shotSpeed: 1 };
const D7_VALUES = {
  hiveCount: 3,
  hiveHits: 3,
  hiveMinStartDist: 20,
  hiveMinSpacing: 8,
  spawnEvery: 120,
  spawnJitter: 60,
  hunterCap: 12,
  hunterMoveEvery: 6,
  hunterWanderPercent: 10,
};
const D8_VALUES = {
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
};
// v0.2.0 (D-9): values that replace an earlier one, then values that are new.
const D9_CHANGED = {
  playfieldW: 241,
  playfieldH: 71,
  playerStartX: 125,
  playerStartY: 37,
  mazeRoomCount: 8,
  mazeRoomMinSize: 2,
  mazeRoomMaxSize: 3,
  hiveCount: 4,
  hiveMinStartDist: 45,
  hiveMinSpacing: 24,
  spawnEvery: 90,
  hunterCap: 16,
  respawnClearRadius: 12,
  hiveCountMax: 8,
  spawnEveryStep: 8,
  spawnEveryMin: 45,
  hunterCapStep: 2,
  hunterCapMax: 30,
};
const D9_NEW = {
  mazeCols: 24,
  mazeRows: 14,
  roomW: 9,
  roomH: 4,
  mazeOpenPercent: 10,
  scoreLevel: 250,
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
};
const EARLIER = Object.assign({}, D5_VALUES, D6_VALUES, D7_VALUES, D8_VALUES);
const V021 = Object.assign({}, EARLIER, D9_CHANGED, D9_NEW);
const V030_CHANGED = { spawnEvery: 120, hunterCapStep: 1, hunterMoveEvery: 7, hunterMoveEveryMin: 5 };
const V030_NEW = { shotSpeedAcross: 2, playerMoveEveryAcross: 2, scoreShooter: 25, shooterRange: 20, shooterCooldown: 90, boltPer: 12, powerUpTicks: 600, powerUpFlashTicks: 90, gunTicks: 450 };
const APPROVED = Object.assign({}, V021, V030_CHANGED, V030_NEW);
const current = (key) => APPROVED[key];

function entryOf(doc, id) {
  const start = doc.indexOf('## ' + id + ' ');
  assert.ok(start >= 0, id + ' exists');
  const after = doc.indexOf('\n## ', start + 5);
  return after >= 0 ? doc.slice(start, after) : doc.slice(start);
}

function need() {
  assert.equal(typeof api.RULES, 'object', 'RULES must be exported by src/game.js');
  assert.notEqual(api.RULES, null);
}

function numericSection() {
  const doc = read('docs/fidelity.md');
  const start = doc.indexOf('\n## Numeric values');
  assert.ok(start >= 0, 'docs/fidelity.md has a "Numeric values" section');
  const rest = doc.slice(start + 1);
  const next = rest.indexOf('\n## ', 3);
  return next >= 0 ? rest.slice(0, next) : rest;
}

test('FID-2: RULES is frozen and holds exactly the recorded keys with the recorded values', () => {
  need();
  assert.ok(Object.isFrozen(api.RULES));
  assert.deepEqual(Object.assign({}, api.RULES), APPROVED);
});

test('FID-2: every RULES value is a finite integer', () => {
  need();
  for (const key of Object.keys(api.RULES)) {
    assert.ok(Number.isInteger(api.RULES[key]), key + ' is an integer');
  }
});

test('FID-2: every RULES key appears as a whole word in docs/fidelity.md', () => {
  need();
  const doc = read('docs/fidelity.md');
  for (const key of Object.keys(api.RULES)) {
    assert.match(doc, new RegExp('\\b' + key + '\\b'), key);
  }
});

test('FID-2: the Numeric values table lists each RULES key once with the value in code, and nothing else', () => {
  need();
  const section = numericSection();
  const rows = {};
  for (const line of section.split('\n')) {
    const m = /^\|\s*`(\w+)`\s*\|\s*(-?\d+)\s*\|/.exec(line);
    if (!m) continue;
    assert.equal(rows[m[1]], undefined, m[1] + ' listed twice');
    rows[m[1]] = Number(m[2]);
  }
  assert.deepEqual(rows, Object.assign({}, api.RULES));
});

// D-16 added by v0.5.0 brief revision 2 and D-17 by revisions 3 and 4 (item 15), D-18 by v0.6.0 (item 10).
test('FID-2: docs/decisions.md D-5 records the approved values and D-1 to D-19 are all kept', () => {
  const doc = read('docs/decisions.md');
  const headings = doc.split('\n').filter((l) => /^## D-\d+ /.test(l)).map((l) => l.match(/^## D-\d+ /)[0]);
  assert.deepEqual(headings, ['## D-1 ', '## D-2 ', '## D-3 ', '## D-4 ', '## D-5 ', '## D-6 ', '## D-7 ', '## D-8 ', '## D-9 ', '## D-10 ', '## D-11 ', '## D-12 ', '## D-13 ', '## D-14 ', '## D-15 ', '## D-16 ', '## D-17 ', '## D-18 ', '## D-19 ']);
  assert.match(doc, /^## D-5 — \d{4}-\d{2}-\d{2} — S3 simulation initial numeric values$/m);
  const start = doc.indexOf('## D-5 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  for (const key of Object.keys(D5_VALUES)) {
    assert.ok(entry.includes(key + '=' + D5_VALUES[key]), 'D-5 lists ' + key + '=' + D5_VALUES[key]);
  }
  assert.match(entry, /no[- ]corner[- ]cutting/i);
  assert.match(entry, /3x3 or 5x5/);
});

const D6_TEXT = 'For S4, shotCap is 3 and shotSpeed is 1 cell per tick. A diagonal shot follows the strict no-corner-cutting rule. '
  + 'When multiple shots enter one target in the same sub-step, every shot is spent; a hunter is destroyed once, while a hive takes one point of damage per shot. '
  + 'The simulation permits one shot for each fire=true tick while below the shot cap, with no additional firing cooldown. '
  + 'Hive hit points remain a S5 tuning value. Hives are solid to the player; shots disappear at walls, and walls do not change.';

test('FID-2: docs/decisions.md D-6 records the owner-approved S4 decision text exactly', () => {
  const doc = read('docs/decisions.md');
  assert.match(doc, /^## D-6 — \d{4}-\d{2}-\d{2} — S4 accepted owner decisions$/m);
  const start = doc.indexOf('## D-6 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  assert.ok(entry.includes(D6_TEXT), 'D-6 holds the approved text');
  for (const key of Object.keys(D6_VALUES)) assert.match(entry, new RegExp('\\b' + key + '\\b'), key);
});

const D7_TEXT = 'For S5, hiveCount is 3, hiveHits is 3, hiveMinStartDist is 20 cells, hiveMinSpacing is 8 cells, spawnEvery is 120 ticks, '
  + 'spawnJitter is 60 ticks, hunterCap is 12, hunterMoveEvery is 6 ticks, and hunterWanderPercent is 10 percent. '
  + 'Hives are placed explicitly through placeHives; newGame starts with no hives or hunters. '
  + 'Hunter contact removes the touching hunter and increments state.contacts once; S5 records contact, while life loss, respawn, and game over remain for S6. '
  + 'Hunters use eight-way strict-corner movement with no shared cells, in array order on a shared beat. '
  + 'A blocked or capped spawn attempt resets the hive timer. '
  + 'Hive placement enforces the approved start distance and spacing and preserves level connectivity.';

test('FID-2: docs/decisions.md D-7 records the owner-approved S5 decision text exactly, dated 2026-11-24', () => {
  const doc = read('docs/decisions.md');
  assert.match(doc, /^## D-7 — 2026-11-24 — S5 accepted owner decisions$/m);
  const start = doc.indexOf('## D-7 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  assert.ok(entry.includes(D7_TEXT), 'D-7 holds the approved text');
  for (const key of Object.keys(D7_VALUES)) assert.match(entry, new RegExp('\\b' + key + '\\b'), key);
  assert.ok(doc.indexOf('## D-6 ') < start, 'D-7 is appended after D-6');
});

test('FID-2: the nine S5 keys are in RULES with the D-7 values unless D-9 replaced them, and the S5 reading notes are in docs/fidelity.md', () => {
  need();
  for (const key of Object.keys(D7_VALUES)) assert.equal(api.RULES[key], current(key), key);
  for (const key of ['hiveHits', 'spawnJitter', 'hunterWanderPercent']) assert.equal(api.RULES[key], D7_VALUES[key], key + ' is still the D-7 value');
  const doc = read('docs/fidelity.md');
  assert.match(doc, /SHT-8[^\n]*`TBD`/, 'the accepted SHT-8 rule row keeps its text (D-3)');
  const start = doc.indexOf('Reading notes for S5');
  assert.ok(start >= 0, 'a Reading notes for S5 block');
  const notes = doc.slice(start);
  for (const word of ['contacts', 'placeHives', 'wait', 'beat', 'D-7']) assert.ok(notes.includes(word), 'S5 notes mention ' + word);
});

const D8_TEXT = 'For S6, startLives is 5, scoreHunter is 10 and scoreHive is 100, with no level-clear bonus and no extra lives. '
  + 'Each hunter contact costs one life; at zero lives the game ends, and if the last hive is destroyed on the same tick as the lethal contact, game over wins and the points scored that tick are kept. '
  + 'After a life loss the player respawns at the level start cell, facing east, with the move timer reset, and hunters within respawnClearRadius 6 cells (Chebyshev distance) of the start are removed; shots and hives stay. '
  + 'A cleared level starts the next one at once, with a new maze from the running seeded RNG, no life refill, score and contacts carried over, and old hunters and shots dropped. '
  + 'Difficulty by level n, with k = n - 1: hiveCount is 3 plus 1 per hiveCountEvery 2 levels up to hiveCountMax 6; spawnEvery is 120 minus spawnEveryStep 10 per level down to spawnEveryMin 60; '
  + 'hunterCap is 12 plus hunterCapStep 1 per level up to hunterCapMax 18; hunterMoveEvery is 6 minus 1 per hunterMoveEveryLevels 3 levels down to hunterMoveEveryMin 4; '
  + 'hiveHits, spawnJitter and hunterWanderPercent stay at the D-7 values; all four parameters are at their limits from level 7. '
  + 'The flow is title, playing, game over, title; Enter on game over returns to the title and another Enter starts a new game. '
  + 'Playing HUD wiring remains for S7.';

test('FID-2: docs/decisions.md D-8 records the owner-approved S6 decision text exactly, dated 2026-11-24', () => {
  const doc = read('docs/decisions.md');
  assert.match(doc, /^## D-8 — 2026-11-24 — S6 accepted owner decisions$/m);
  const start = doc.indexOf('## D-8 ');
  const after = doc.indexOf('\n## ', start + 5);
  const entry = after >= 0 ? doc.slice(start, after) : doc.slice(start);
  assert.ok(entry.includes(D8_TEXT), 'D-8 holds the approved text');
  for (const key of Object.keys(D8_VALUES)) assert.match(entry, new RegExp('\\b' + key + '\\b'), key);
  assert.ok(doc.indexOf('## D-7 ') < start, 'D-8 is appended after D-7');
  assert.ok(doc.indexOf('## Pending') > start, 'D-8 comes before the Pending block');
});

test('FID-2: the twelve S6 keys are in RULES with the D-8 values unless D-9 replaced them', () => {
  need();
  for (const key of Object.keys(D8_VALUES)) assert.equal(api.RULES[key], current(key), key);
  for (const key of ['startLives', 'scoreHunter', 'scoreHive', 'hiveCountEvery', 'hunterMoveEveryLevels']) {
    assert.equal(api.RULES[key], D8_VALUES[key], key + ' is still the D-8 value');
  }
  assert.equal(Object.keys(D8_VALUES).length, 12);
});

test('FID-2: docs/decisions.md D-9 records the v0.2.0 request and every value it changed or added, dated 2026-11-27', () => {
  const doc = read('docs/decisions.md');
  assert.match(doc, /^## D-9 — 2026-11-27 — v0\.2\.0 owner request and first values$/m);
  const entry = entryOf(doc, 'D-9');
  for (const key of Object.keys(D9_CHANGED)) {
    assert.ok(entry.includes(key + '=' + D9_CHANGED[key]), 'D-9 lists ' + key + '=' + D9_CHANGED[key]);
    assert.notEqual(EARLIER[key], undefined, key + ' had an earlier value');
    assert.notEqual(EARLIER[key], D9_CHANGED[key], key + ' really changed');
  }
  for (const key of Object.keys(D9_NEW)) {
    assert.ok(entry.includes(key + '=' + D9_NEW[key]), 'D-9 lists ' + key + '=' + D9_NEW[key]);
    assert.equal(EARLIER[key], undefined, key + ' is new');
  }
  for (const word of ['pause', 'sound', 'difficulty', 'leaderboard', 'cookie', 'scrolling', 'faces', 'font size']) {
    assert.ok(entry.toLowerCase().includes(word), 'D-9 names the requested feature: ' + word);
  }
  assert.match(entry, /not owner-approved one by one/, 'D-9 says the values are a first set, not approved values');
  const start = doc.indexOf('## D-9 ');
  assert.ok(doc.indexOf('## D-8 ') < start, 'D-9 is appended after D-8');
  assert.ok(doc.indexOf('## Pending') > start, 'D-9 comes before the Pending block');
  for (const id of ['D-5', 'D-7', 'D-8']) assert.ok(!/D-9/.test(entryOf(doc, id)), id + ' is kept as written');
});

test('FID-2: the Numeric values table marks each row with the decision its value comes from', () => {
  need();
  const section = numericSection();
  for (const line of section.split('\n')) {
    const m = /^\|\s*`(\w+)`\s*\|\s*(-?\d+)\s*\|([^|]*)\|/.exec(line);
    if (!m) continue;
    const key = m[1];
    if (Object.hasOwn(V030_CHANGED, key)) {
      assert.ok(m[3].includes('(D-12; was ' + V021[key] + ')'), key + ' names D-12 and its v0.2.1 value');
      continue;
    }
    if (Object.hasOwn(V030_NEW, key)) {
      assert.ok(m[3].includes('(D-12)'), key + ' names D-12');
      continue;
    }
    const isD9 = Object.prototype.hasOwnProperty.call(D9_CHANGED, key) || Object.prototype.hasOwnProperty.call(D9_NEW, key);
    assert.equal(/\(D-9[;)]/.test(m[3]), isD9, key + (isD9 ? ' is marked (D-9)' : ' is not marked (D-9)'));
    if (Object.prototype.hasOwnProperty.call(D9_CHANGED, key)) assert.ok(m[3].includes('was ' + EARLIER[key]), key + ' names its earlier value ' + EARLIER[key]);
    if (!isD9) assert.match(m[3], /\(D-[5678][;)]/, key + ' names its decision');
  }
});

test('FID-2: docs/fidelity.md lists the skill levels as the code has them', () => {
  need();
  const doc = read('docs/fidelity.md');
  const signed = (n) => (n < 0 ? String(n) : '+' + n);
  assert.equal(api.SKILLS.length, 3);
  for (const s of api.SKILLS) {
    const row = '| ' + [s.name, signed(s.livesDelta), signed(s.hiveHitsDelta), signed(s.hiveDelta), s.spawnPercent, signed(s.capDelta), signed(s.beatDelta),
      s.sensePercent, s.scorePercent, s.compass ? 'yes' : 'no'].join(' | ') + ' |';
    assert.ok(doc.includes(row), 'skill row: ' + row);
  }
});

test('FID-2: the D-12 skill rows list each cap step delta, hunter move floor delta, shooter share, projectile speeds and drop share', () => {
  const doc = read('docs/fidelity.md');
  const skillRules = doc.slice(doc.indexOf('## v0.2.0 rules (D-9)'), doc.indexOf('## v0.2.1 rules (D-11)'));
  const numeric = numericSection();
  for (const [key, values] of [['capStepDelta', [0, 0, 1]], ['beatMinDelta', [2, 0, -1]], ['shooterPercent', [5, 10, 20]], ['boltDown', [4, 6, 12]], ['boltAcross', [6, 9, 18]], ['dropPercent', [8, 4, 2]]]) {
    assert.deepEqual(api.SKILLS.map((skill) => skill[key]), values, key);
    const row = '| `' + key + '` | ' + values.join(' | ') + ' |';
    const line = skillRules.split('\n').find((entry) => entry.startsWith(row));
    assert.ok(line && line.includes('(D-12)'), row);
    if (key === 'dropPercent') {
      const numericRow = '| `' + key + '` | ' + values.map((value) => value + '%').join(' | ') + ' |';
      const numericLine = numeric.split('\n').find((entry) => entry.startsWith(numericRow));
      assert.ok(numericLine && numericLine.includes('(D-12)'), 'Numeric values includes ' + numericRow);
    }
  }
});

test('item 20: the Numeric values section records the v0.3.0 first values outside RULES', () => {
  const section = numericSection();
  for (const [name, words] of [
    ['Hunter step across', 'Two thirds'], ['Shooter step', 'Twice'],
    ['Shooter share by level', 'one quarter'], ['Wave width and cap', 'three parallel lanes'],
    ['Drop flash period', 'three ticks'], ['Gun HUD field', 'Four cells after HIVES'],
    ['Shooter and projectile glyphs', '0x84 to 0x88'], ['Drop and wave glyphs', '0x0f'],
    ['Saved switch endings', '2047'], ['Settings rows', 'rows 9 through 21'],
  ]) {
    const line = section.split('\n').find((row) => row.startsWith('| ' + name + ' | '));
    assert.ok(line && line.includes(words) && line.includes('(D-12)'), name);
  }
  for (const [label, key] of [['HUNTER FIRES', 'shooterFire'], ['POWER-UP appears', 'powerUp'], ['POWER-UP taken', 'powerUpTaken'], ['POWER-UP runs out', 'powerUpEnd']]) {
    const line = section.split('\n').find((row) => row.startsWith('| ' + label + ' sound | '));
    assert.ok(line && line.includes('Priority ' + api.SOUNDS[key].priority) && line.includes(JSON.stringify(api.SOUNDS[key].notes)) && line.includes('(D-12)'), label);
  }
});

test('item 20: the rules and reconciliation record current verification and outstanding owner checks', () => {
  const doc = read('docs/fidelity.md');
  const start = doc.indexOf('## v0.3.0 rules (D-12)');
  const end = doc.indexOf('## v0.3.0 reconciliation (D-12)');
  assert.ok(start > 0 && end > start);
  const rules = doc.slice(start, end);
  for (const item of ['1–4', '5–6', '7–9', '10–11', '12', '13', '14', '15', '16–17', '18', '19–20']) {
    assert.ok(rules.includes('| ' + item + ' |'), 'brief item ' + item);
  }
  const rec = doc.slice(end);
  const count = /\b(\d+) tests, (\d+) pass, 0 fail\b/.exec(rec);
  assert.ok(count && count[1] === count[2] && Number(count[1]) > 692);
  assert.match(rec, /^\*\*NOT_CHECKED\.\*\* Sound heard by a person, the scroll modes in S3, the narrow-view top row with the gun running, other browsers, and frame pacing\./m);
  assert.match(rec, /25 real-share runs, each with 2,000 playing ticks and eight checkpoints/);
});

test('item 20: D-12 records the first values, superseded rules and S2 playtest, with AL-4 recorded separately', () => {
  const entry = entryOf(read('docs/decisions.md'), 'D-12');
  for (const phrase of [
    'Every number below is a first value', 'D-6 (shot speed', 'D-9 (the hunter and spawn values',
    'D-11 item 6', 'spawnEvery` is 120 ticks', 'EASY 8 percent, NORMAL 4, HARD 2',
    'lies for 600 ticks (20 seconds), flashes for its last 90 ticks',
    'The wave gun then lasts 450 ticks (15', 'S2 owner playtest (2026-12-12)',
    'Firefox 162.0 (aarch64)', 'shooters and projectiles on EASY, NORMAL and HARD',
  ]) assert.ok(entry.includes(phrase), 'D-12 includes ' + phrase);
  const limits = read('docs/accepted-limits.md');
  for (const id of ['AL-1', 'AL-2', 'AL-3', 'AL-4']) assert.ok(limits.includes(id));
  assert.match(limits, /AL-4.*shooter reach counters.*review r16/);
  assert.match(limits, /Disposition: accepted, LOW\./);
});

test('FID-2: docs/fidelity.md has the v0.2.0 rules, their reading notes and a reconciliation that says what was not checked', () => {
  const doc = read('docs/fidelity.md');
  const rules = doc.indexOf('\n## v0.2.0 rules (D-9)');
  assert.ok(rules >= 0, 'a v0.2.0 rules section');
  assert.ok(rules > doc.indexOf('Reading notes for S6'), 'after the S6 notes');
  const end = doc.indexOf('\n## ', rules + 5);
  const section = doc.slice(rules, end);
  for (const id of ['PAU-1', 'PAU-2', 'SND-1', 'SND-2', 'SND-3', 'DIF-1', 'DIF-2', 'SCO-1', 'SCO-2', 'SCO-3', 'SCO-4', 'WLD-1', 'WLD-2', 'WLD-3', 'WLD-4', 'FCE-1', 'FCE-2', 'FNT-1', 'FNT-2']) {
    const line = section.split('\n').find((l) => l.startsWith('| ' + id + ' | '));
    assert.ok(line, id + ' has a row');
    const owner = line.includes('| OWNER (D-9) | ACCEPT |');
    const assumed = line.includes('| ASSUMED | ACCEPT |');
    assert.ok(owner !== assumed, id + ' is either an owner request or a builder choice the owner accepted in D-13 (both ACCEPT)');
  }
  const notes = section.slice(section.indexOf('Reading notes for v0.2.0'));
  for (const word of ['D-9', 'events', 'skill', 'moveHunters', 'createStore', 'createSpeaker', 'playView', 'cameraFor', 'pauseFlow', 'sampleInput']) {
    assert.ok(notes.includes(word), 'v0.2.0 notes mention ' + word);
  }
  const rec = doc.slice(doc.indexOf('\n## v0.2.0 reconciliation (D-9)'));
  assert.ok(rec.length > 100, 'a v0.2.0 reconciliation section');
  assert.ok(rec.includes('NOT_CHECKED'), 'it names what was not checked');
  assert.match(rec, /No person has heard the sounds|Nobody has listened/);
  const count = /(\d+) tests, (\d+) pass, 0 fail/.exec(rec);
  assert.ok(count && count[1] === count[2], 'it records a full passing run');
});

test('FID-2: the rules that D-9 replaced keep their accepted text and carry an annotation', () => {
  const doc = read('docs/fidelity.md');
  const row = (id) => doc.split('\n').find((l) => l.startsWith('| ' + id + ' | ') && l.includes(' | ACCEPT | '));
  assert.ok(row('CTL-7').includes('No pause key and no escape-to-title key in scope unless the owner adds them. See OQ-5.'));
  assert.ok(row('SCR-5').includes('No high-score table and no persistence (brief exclusion).'));
  assert.ok(row('TIM-6').includes('No sound (brief exclusion).'));
  for (const id of ['CTL-7', 'SCR-5', 'TIM-6', 'TIM-5', 'ASM-4']) assert.ok(row(id).includes('Annotation (D-9):'), id);
});

test('FID-2: docs/fidelity.md has the S6 reading notes for the level, flow and screen behavior', () => {
  const doc = read('docs/fidelity.md');
  const start = doc.indexOf('Reading notes for S6');
  assert.ok(start >= 0, 'a Reading notes for S6 block');
  const end = doc.indexOf('\n## ', start);
  const notes = end >= 0 ? doc.slice(start, end) : doc.slice(start);
  for (const word of ['D-8', 'status', 'clear', 'nextLevel', 'beginLevel', 'flowStep', 'createFlow', 'gameOverScreen', 'Enter', 'respawn', 'lives', 'score', 'CTL-6', 'SIM-11']) {
    assert.ok(notes.includes(word), 'S6 notes mention ' + word);
  }
  assert.ok(doc.indexOf('Reading notes for S5') < start, 'S6 notes follow the S5 notes');
});
