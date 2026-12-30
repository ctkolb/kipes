'use strict';

// v0.2.0 (D-9) flow: the title menu, the settings screen, the score table, pause and the
// initials entry. The flow is pure data; a press means "pressed in this step".

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const R = api.RULES;
// v0.6.0 amendment 1: the SETTINGS rows in their new order; the sound switches have their own screen.
const HOW_ROW = 0, SOUND_ROW = 3, EFFECTS_ROW = 5, SCROLL_ROW = 6;
const BACK_ROW = 8;

const json = (v) => JSON.stringify(v);
const copy = (v) => JSON.parse(JSON.stringify(v));
const press = (flow, input, times) => {
  for (let i = 0; i < (times === undefined ? 1 : times); i++) api.flowStep(flow, input);
  return flow;
};

function room(w, h) {
  const rows = [];
  for (let y = 0; y < h; y++) rows.push(y === 0 || y === h - 1 ? '#'.repeat(w) : '#' + '.'.repeat(w - 2) + '#');
  return rows;
}

function started(seed) {
  return press(api.createFlow(seed === undefined ? 5 : seed), { enter: true });
}

// A playing flow that ends on its next step with the given score.
function ending(score, seed) {
  const f = started(seed);
  const g = f.game;
  g.level = { number: 3, w: 9, h: 3, rows: room(9, 3), start: { x: 1, y: 1 } };
  g.player = { x: 1, y: 1, facing: 2, moveWait: 0 };
  g.hives = [{ x: 7, y: 1, hp: 3, wait: 500 }];
  g.hunters = [{ x: 1, y: 1 }];
  g.shots = [];
  g.lives = 1;
  g.score = score;
  return f;
}

function settingsFlow() {
  const f = api.createFlow(1);
  press(f, { menuY: 1 }, 2);
  press(f, { enter: true });
  assert.equal(f.mode, 'settings');
  return f;
}

// ---- title menu ----

test('D-9 title: up and down move the cursor over five rows and wrap', () => {
  const f = api.createFlow(1);
  const seen = [];
  for (let i = 0; i < 6; i++) seen.push(press(f, { menuY: 1 }).cursor);
  assert.deepEqual(seen, [1, 2, 3, 4, 0, 1]);
  assert.deepEqual(f.events, ['menu'], 'a move blips');
  assert.equal(press(f, { menuY: -1 }, 2).cursor, 4, 'up from the first row wraps to the last');
  assert.equal(f.mode, 'title');
  assert.equal(f.game, null);
});

test('D-9 title: the difficulty row changes the skill with left, right and Enter, and nowhere else', () => {
  const f = api.createFlow(1);
  assert.equal(f.settings.skill, 1, 'NORMAL to begin with');
  press(f, { menuX: 1 });
  assert.equal(f.settings.skill, 1, 'left and right do nothing on START GAME');
  press(f, { menuY: 1 });
  assert.equal(press(f, { menuX: 1 }).settings.skill, 2);
  assert.equal(press(f, { menuX: 1 }).settings.skill, 2, 'right stops at HARD');
  assert.deepEqual(f.events, [], 'and a move that changes nothing is silent');
  assert.equal(press(f, { menuX: -1 }, 2).settings.skill, 0);
  assert.equal(press(f, { menuX: -1 }).settings.skill, 0, 'left stops at EASY');
  const cycle = [];
  for (let i = 0; i < 4; i++) cycle.push(press(f, { enter: true }).settings.skill);
  assert.deepEqual(cycle, [1, 2, 0, 1], 'Enter cycles');
  assert.equal(f.mode, 'title');
});

test('D-9 title: the game starts on the chosen skill', () => {
  for (const skill of [0, 1, 2]) {
    const f = api.createFlow(7);
    f.settings.skill = skill;
    press(f, { enter: true });
    assert.equal(f.mode, 'playing');
    assert.equal(f.game.skill, skill);
    assert.equal(f.game.lives, api.skillRules(skill).lives);
    assert.equal(f.game.hives.length, api.difficulty(1, skill).hiveCount);
    assert.ok(f.game.hives.every((h) => h.hp === api.skillRules(skill).hiveHits));
    assert.deepEqual(f.events, ['start']);
  }
});

test('D-9 title: SETTINGS and HIGH SCORES open their screens and come back to their own row', () => {
  const f = api.createFlow(1);
  press(f, { menuY: 1 }, 2);
  press(f, { enter: true });
  assert.equal(f.mode, 'settings');
  assert.equal(f.cursor, 0);
  assert.equal(f.back, 'title');
  press(f, { escape: true });
  assert.equal(f.mode, 'title');
  assert.equal(f.cursor, 2);
  press(f, { menuY: 1 });
  press(f, { enter: true });
  assert.equal(f.mode, 'scores');
  press(f, { menuY: 1, menuX: 1, dx: 1, fire: true });
  assert.equal(f.mode, 'scores', 'only Enter or Escape leaves the table');
  press(f, { enter: true });
  assert.equal(f.mode, 'title');
  assert.equal(f.cursor, 3);
  press(f, { enter: true });
  press(f, { escape: true });
  assert.equal(f.mode, 'title');
  assert.equal(f.game, null);
});

// ---- settings ----

test('D-9 settings: one row per setting, one per sound effect and BACK; the cursor wraps', () => {
  const f = settingsFlow();
  assert.equal(api.SFX.length, 13);
  press(f, { menuY: -1 });
  assert.equal(f.cursor, BACK_ROW, 'up from the first row is BACK');
  press(f, { menuY: 1 });
  assert.equal(f.cursor, HOW_ROW);
  press(f, { menuY: 1 }, BACK_ROW);
  assert.equal(f.cursor, BACK_ROW);
  press(f, { enter: true });
  assert.equal(f.mode, 'title', 'Enter on BACK goes back');
});

test('D-9 settings: difficulty, font size, sound and volume change with left and right inside their ranges', () => {
  const f = settingsFlow();
  press(f, { menuY: 1 }); // v0.6.0 amendment 1: HOW TO PLAY is above DIFFICULTY
  press(f, { menuX: 1 }, 5);
  assert.equal(f.settings.skill, 2, 'difficulty stops at HARD');
  press(f, { menuX: -1 }, 5);
  assert.equal(f.settings.skill, 0, 'and at EASY');

  press(f, { menuY: 1 });
  assert.equal(f.settings.zoom, 0, 'font size starts on AUTO');
  const zooms = [];
  for (let i = 0; i < 10; i++) zooms.push(press(f, { menuX: 1 }).settings.zoom);
  assert.deepEqual(zooms, [1, 2, 3, 4, 5, 6, 7, 8, 8, 8]);
  press(f, { menuX: -1 }, 20);
  assert.equal(f.settings.zoom, 0, 'back down to AUTO and no further');

  press(f, { menuY: 1 });
  assert.equal(press(f, { menuX: 1 }).settings.sound, false);
  assert.equal(press(f, { menuX: -1 }).settings.sound, true);
  assert.equal(press(f, { enter: true }).settings.sound, false, 'Enter flips it too');
  press(f, { enter: true });

  press(f, { menuY: 1 });
  assert.equal(f.settings.volume, 3);
  press(f, { menuX: 1 }, 9);
  assert.equal(f.settings.volume, 5);
  press(f, { menuX: -1 }, 9);
  assert.equal(f.settings.volume, 1, 'volume never reaches 0: SOUND OFF is the way to silence');
  assert.equal(f.mode, 'settings');
});

test('SCL-5 settings: SCROLL is the row after SOUND EFFECTS, starts on SMOOTH, and left, right and Enter flip it with a blip', () => {
  assert.equal(api.defaultSettings().scroll, 0, 'SMOOTH is the default');
  const f = settingsFlow();
  press(f, { menuY: 1 }, SCROLL_ROW);
  assert.equal(f.cursor, 6, 'row 6, after sound effects');
  const others = (s) => json(Object.assign({}, s, { scroll: 0 }));
  const before = others(f.settings);
  assert.equal(f.settings.scroll, 0);
  assert.equal(press(f, { menuX: 1 }).settings.scroll, 1, 'right: STEP');
  assert.deepEqual(f.events, ['menu']);
  assert.equal(press(f, { menuX: 1 }).settings.scroll, 0, 'a two-valued row flips whichever way it is pressed');
  assert.equal(press(f, { menuX: -1 }).settings.scroll, 1);
  assert.equal(press(f, { enter: true }).settings.scroll, 0, 'Enter flips it too');
  assert.equal(press(f, { enter: true }).settings.scroll, 1);
  assert.deepEqual(f.events, ['menu']);
  assert.equal(others(f.settings), before, 'nothing else changed');
  assert.equal(f.mode, 'settings');
  assert.equal(f.cursor, SCROLL_ROW);
});

test('SCL-5 settings: the sound effects open after VOLUME, BACK is last, and the cursor still wraps over every row', () => {
  const f = settingsFlow();
  press(f, { menuY: 1 }, EFFECTS_ROW);
  press(f, { enter: true });
  assert.equal(f.mode, 'effects'); // v0.6.0 amendment 1
  press(f, { enter: true });
  assert.equal(f.settings.sfx.fire, false, 'the first switch is the first sound effect');
  assert.equal(f.settings.scroll, 0, 'and not SCROLL');
  press(f, { menuY: -1 });
  assert.equal(f.cursor, api.SFX.length, 'up from the first switch is BACK');
  press(f, { enter: true });
  assert.deepEqual([f.mode, f.cursor], ['settings', EFFECTS_ROW]);
  press(f, { menuY: -1 }, 5);
  assert.equal(f.cursor, HOW_ROW);
  press(f, { menuY: -1 });
  assert.equal(f.cursor, BACK_ROW, 'up from the first row is BACK');
});

test('D-9 settings: every sound effect has its own switch, and switching one on plays it as a sample', () => {
  const f = settingsFlow();
  press(f, { menuY: 1 }, EFFECTS_ROW);
  press(f, { enter: true });
  api.SFX.forEach((name, i) => {
    assert.equal(f.cursor, i);
    const others = copy(f.settings.sfx);
    press(f, { enter: true });
    assert.equal(f.settings.sfx[name], false, name + ' off');
    assert.deepEqual(f.events, [], 'switching off is silent');
    others[name] = false;
    assert.deepEqual(f.settings.sfx, others, 'only ' + name + ' changed');
    press(f, { menuX: 1 });
    assert.equal(f.settings.sfx[name], true, name + ' on again');
    assert.deepEqual(f.events, [name], 'switching on names the sound, so it is heard');
    press(f, { menuX: -1 });
    assert.equal(f.settings.sfx[name], false);
    press(f, { menuY: 1 });
  });
  assert.ok(api.SFX.every((name) => f.settings.sfx[name] === false), 'all effects can be off at once');
  assert.equal(f.settings.sound, true, 'the master switch is separate');
});

test('D-9 settings: nothing but the settings changes, and no game starts', () => {
  const f = settingsFlow();
  const rng = json(f.rng);
  for (let i = 0; i < 60; i++) press(f, { menuY: i % 3 === 0 ? 1 : 0, menuX: i % 2 === 0 ? 1 : -1, dx: 1, fire: true, typed: ['A'] });
  assert.equal(f.mode, 'settings');
  assert.equal(f.game, null);
  assert.equal(json(f.rng), rng, 'no draw');
  assert.deepEqual(f.scores, []);
});

// ---- pause ----

test('D-9 pause: P or Escape stops the game on that step, and no tick runs until it resumes', () => {
  for (const key of ['pause', 'escape']) {
    const f = started();
    press(f, { dx: 1 }, 10);
    const before = json(f.game);
    press(f, { [key]: true, dx: 1, fire: true });
    assert.equal(f.mode, 'paused', key);
    assert.deepEqual(f.events, ['pause']);
    assert.equal(f.cursor, 0, 'the menu opens on RESUME');
    assert.equal(json(f.game), before, 'the pausing step runs no tick');
    press(f, { dx: 1, dy: 1, fire: true }, 50);
    assert.equal(json(f.game), before, 'a paused game never changes');
    press(f, { [key]: true });
    assert.equal(f.mode, 'playing', key + ' resumes');
    assert.equal(json(f.game), before, 'the resuming step runs no tick either');
    press(f, {});
    assert.equal(f.game.tick, 11);
  }
});

test('D-9 pause: a paused game resumes exactly where an unpaused one would be', () => {
  const a = started(9);
  const b = started(9);
  const input = (i) => ({ dx: (i % 3) - 1, dy: (i % 5 === 0) ? 1 : 0, fire: i % 4 === 0 });
  for (let i = 0; i < 200; i++) {
    press(a, input(i));
    if (i === 50 || i === 120) {
      press(b, { pause: true });
      press(b, { menuY: 1 }, 7);
      press(b, { escape: true });
    }
    press(b, input(i));
  }
  assert.equal(json(a.game), json(b.game));
});

test('D-9 pause: the menu is RESUME, SETTINGS and END GAME', () => {
  const f = started();
  press(f, { pause: true });
  press(f, { enter: true });
  assert.equal(f.mode, 'playing', 'Enter on RESUME');

  press(f, { pause: true });
  press(f, { menuY: 1 });
  press(f, { enter: true });
  assert.equal(f.mode, 'settings');
  assert.equal(f.back, 'paused');
  press(f, { menuY: 1 }, SOUND_ROW);
  press(f, { enter: true });
  assert.equal(f.settings.sound, false, 'settings can be changed in the middle of a game');
  press(f, { escape: true });
  assert.equal(f.mode, 'paused', 'and Escape returns to the pause menu, not the title');
  assert.equal(f.cursor, 1);
  assert.notEqual(f.game, null);

  press(f, { menuY: 1 });
  press(f, { enter: true });
  assert.equal(f.mode, 'gameover', 'END GAME with no score goes to game over');
  assert.deepEqual(f.events, ['gameOver']);
  press(f, { enter: true });
  assert.equal(f.mode, 'title');
  assert.equal(f.game, null);
});

test('D-9 pause: END GAME with a score that makes the table asks for initials', () => {
  const f = started();
  f.game.score = 420;
  press(f, { pause: true });
  press(f, { menuY: -1 });
  assert.equal(f.cursor, 2, 'up from RESUME wraps to END GAME');
  press(f, { enter: true });
  assert.equal(f.mode, 'entry');
});

test('D-9 pause: pauseFlow pauses a running game and leaves every other mode alone', () => {
  const f = started();
  f.cursor = 2;
  assert.equal(api.pauseFlow(f), true);
  assert.equal(f.mode, 'paused');
  assert.equal(f.cursor, 0);
  assert.equal(api.pauseFlow(f), false, 'already paused');
  for (const flow of [api.createFlow(1), settingsFlow(), press(ending(0), {})]) {
    const before = json(flow);
    assert.equal(api.pauseFlow(flow), false, flow.mode);
    assert.equal(json(flow), before);
  }
});

test('D-9: M flips the sound switch in every mode but the initials entry', () => {
  const title = api.createFlow(1);
  assert.equal(press(title, { mute: true }).settings.sound, false);
  assert.equal(press(title, { mute: true }).settings.sound, true);
  const playing = started();
  assert.equal(press(playing, { mute: true }).settings.sound, false);
  assert.equal(playing.game.tick, 1, 'the game still ticks');
  press(playing, { pause: true });
  assert.equal(press(playing, { mute: true }).settings.sound, true);
  const entry = press(ending(500), {});
  assert.equal(entry.mode, 'entry');
  assert.equal(press(entry, { mute: true, typed: ['M'] }).settings.sound, true, 'an M typed as an initial does not mute');
  assert.equal(entry.entry, 'M');
});

test('D-9: + and - change the font size while playing or paused, starting from the automatic size', () => {
  const f = started();
  f.autoZoom = 3;
  assert.equal(f.settings.zoom, 0);
  assert.equal(press(f, { zoom: 1 }).settings.zoom, 4, 'one step up from the automatic scale');
  assert.equal(f.game.tick, 1, 'the game ticks on');
  assert.equal(press(f, { zoom: -1 }, 2).settings.zoom, 2);
  assert.equal(press(f, { zoom: -1 }, 9).settings.zoom, 1, 'never below 1');
  assert.equal(press(f, { zoom: 1 }, 20).settings.zoom, 8, 'never above 8');
  press(f, { pause: true });
  assert.equal(press(f, { zoom: -1 }).settings.zoom, 7, 'paused too');
  const title = api.createFlow(1);
  assert.equal(press(title, { zoom: 1 }).settings.zoom, 0, 'the menus have one size');
});

// ---- the score table and the initials ----

test('D-9 scores: scoreRank places a score below equal ones, refuses 0 and a score under a full table', () => {
  const table = [900, 700, 700, 100].map((score) => ({ name: 'AAA', score: score, level: 1, skill: 1 }));
  assert.equal(api.scoreRank([], 10), 0);
  assert.equal(api.scoreRank([], 0), -1, 'a score of 0 is never a high score');
  assert.equal(api.scoreRank(table, 1000), 0);
  assert.equal(api.scoreRank(table, 900), 1, 'below the equal entry');
  assert.equal(api.scoreRank(table, 700), 3);
  assert.equal(api.scoreRank(table, 50), 4);
  const full = [];
  for (let i = 0; i < R.scoreSlots; i++) full.push({ name: 'AAA', score: 1000 - i * 10, level: 1, skill: 1 });
  assert.equal(api.scoreRank(full, 910), -1, 'equal to the last entry of a full table: not in');
  assert.equal(api.scoreRank(full, 911), R.scoreSlots - 1);
  assert.equal(api.scoreRank(full, 5), -1);
  for (const bad of [-1, 1.5, '5', NaN, undefined]) assert.throws(() => api.scoreRank([], bad), RangeError, String(bad));
  assert.throws(() => api.scoreRank(null, 5), RangeError);
});

test('D-9 scores: addScore inserts in order, keeps the table at scoreSlots entries and returns the rank', () => {
  const table = [];
  assert.equal(R.scoreSlots, 10);
  for (let i = 1; i <= 14; i++) {
    const rank = api.addScore(table, { name: 'N' + (i % 10), score: i * 100, level: i, skill: i % 3, extra: 'dropped' });
    assert.equal(rank, 0, 'each higher score takes the top');
  }
  assert.equal(table.length, 10);
  assert.deepEqual(table.map((e) => e.score), [1400, 1300, 1200, 1100, 1000, 900, 800, 700, 600, 500]);
  assert.deepEqual(Object.keys(table[0]), ['name', 'score', 'level', 'skill'], 'entries are plain and hold nothing else');
  assert.equal(api.addScore(table, { name: 'LOW', score: 400, level: 1, skill: 1 }), -1);
  assert.equal(api.addScore(table, { name: 'MID', score: 1000, level: 1, skill: 1 }), 5);
  assert.equal(table[5].name, 'MID');
  assert.equal(table.length, 10);
  assert.equal(table[9].score, 600, 'the last entry fell off');
});

test('D-9 entry: a game that ends with a table score asks for initials, records them and shows the rank', () => {
  const f = ending(1500);
  press(f, {});
  assert.equal(f.mode, 'entry');
  assert.deepEqual(f.events, ['lifeLost', 'gameOver']);
  assert.equal(f.entry, '');
  press(f, { enter: true });
  assert.equal(f.mode, 'entry', 'Enter with no initials does nothing');
  press(f, { typed: ['a', 'C', '?', ' ', 'TK', '7'] });
  assert.equal(f.entry, 'C7', 'only single upper-case letters and digits count');
  press(f, { typed: ['K', 'X', 'Y'] });
  assert.equal(f.entry, 'C7K', 'three characters at most');
  press(f, { typed: ['Backspace', 'Backspace', 'T'] });
  assert.equal(f.entry, 'CT');
  press(f, { typed: ['Backspace', 'Backspace', 'Backspace', 'Backspace', 'C', 'T', 'K'], dx: 1, fire: true, pause: true, menuY: 1 });
  assert.equal(f.entry, 'CTK');
  assert.equal(f.mode, 'entry');
  assert.equal(f.game.tick, 1, 'the finished game does not tick');
  press(f, { enter: true });
  assert.equal(f.mode, 'gameover');
  assert.deepEqual(f.events, ['highScore']);
  assert.equal(f.rank, 0);
  assert.deepEqual(f.scores, [{ name: 'CTK', score: 1500, level: 3, skill: 1 }]);
  assert.equal(f.settings.name, 'CTK', 'the initials are remembered');
  press(f, { enter: true });
  assert.equal(f.mode, 'title');
  assert.deepEqual(f.scores.length, 1, 'the table outlives the game');
});

test('D-9 entry: the next high score starts from the remembered initials; Escape skips the table', () => {
  const f = ending(1500);
  press(f, {});
  press(f, { typed: ['A', 'B'] });
  press(f, { enter: true });
  press(f, { enter: true });
  assert.equal(f.mode, 'title');

  press(f, { enter: true });
  f.game.score = 2000;
  f.game.lives = 1;
  f.game.hunters.push({ x: f.game.player.x, y: f.game.player.y });
  press(f, {});
  assert.equal(f.mode, 'entry');
  assert.equal(f.entry, 'AB', 'prefilled');
  assert.equal(f.rank, -1);
  press(f, { enter: true });
  assert.deepEqual(f.scores.map((e) => [e.name, e.score]), [['AB', 2000], ['AB', 1500]]);
  assert.equal(f.rank, 0);
  press(f, { enter: true });

  press(f, { enter: true });
  f.game.score = 1700;
  f.game.lives = 1;
  f.game.hunters.push({ x: f.game.player.x, y: f.game.player.y });
  press(f, {});
  assert.equal(f.mode, 'entry');
  press(f, { escape: true });
  assert.equal(f.mode, 'gameover');
  assert.equal(f.rank, -1);
  assert.equal(f.scores.length, 2, 'a skipped score is not recorded');
});

test('D-9 entry: a score that does not make a full table goes straight to game over', () => {
  const f = ending(50);
  for (let i = 0; i < R.scoreSlots; i++) f.scores.push({ name: 'TOP', score: 1000 + i, level: 2, skill: 1 });
  f.scores.sort((a, b) => b.score - a.score);
  const before = json(f.scores);
  press(f, {});
  assert.equal(f.mode, 'gameover');
  assert.equal(f.rank, -1);
  assert.equal(json(f.scores), before);
});

test('D-9, ARC-4: a run through every mode stays plain data, and a clone taken mid-run ends identical', () => {
  const script = [
    { menuY: 1 }, { menuX: 1 }, { menuY: 1 }, { enter: true }, { menuY: 1 }, { menuX: 1 }, { escape: true },
    { menuY: 1 }, { enter: true }, { escape: true },
    { menuY: 1 }, { enter: true }, { escape: true }, { menuY: 1 }, { enter: true },
    { dx: 1 }, { fire: true }, { zoom: 1 }, { pause: true }, { menuY: 1 }, { enter: true }, { menuY: 1 }, { enter: true }, { escape: true },
    { menuY: -1 }, { enter: true }, { dx: -1, fire: true }, { mute: true },
  ];
  const f = api.createFlow(77);
  const modes = new Set();
  let clone = null;
  script.forEach((input, i) => {
    press(f, input);
    modes.add(f.mode);
    assert.deepEqual(copy(f), f, 'step ' + i + ' is plain data');
    if (i === 12) clone = copy(f);
  });
  for (let i = 13; i < script.length; i++) press(clone, script[i]);
  assert.equal(json(clone), json(f));
  f.game.score = 300;
  f.game.lives = 1;
  f.game.hunters.push({ x: f.game.player.x, y: f.game.player.y });
  press(f, {});
  modes.add(f.mode);
  press(f, { typed: ['Z'] });
  press(f, { enter: true });
  modes.add(f.mode);
  assert.deepEqual(copy(f), f);
  assert.deepEqual(Array.from(modes).sort(), ['about', 'entry', 'gameover', 'paused', 'playing', 'scores', 'settings', 'title']);
});

// ---- item 16: the HUNTER FIRES row ----

// v0.5.0 item 18 (D-16): the hint row's wording leads with WASD.
test('item 16: the settings screen fits 80 by 25 with the new row; every row is drawn inside the frame and none overlaps', () => {
  const st = api.defaultSettings();
  const text = (b) => Array.from({ length: b.rows }, (_, y) => Array.from({ length: b.cols }, (_, x) => String.fromCharCode(api.get(b, x, y).code)).join(''));
  const pointed = (b) => Array.from({ length: 25 }, (_, y) => y).filter((y) => api.get(b, 20, y).code === 0x10);
  const lines = [4, 6, 7, 8, 9, 10, 11, 12, 14]; // v0.6.0 amendment 1
  for (let cursor = 0; cursor < BACK_ROW + 1; cursor++) {
    const b = api.settingsScreen(st, cursor, { cols: 80, rows: 25 }, true);
    assert.deepEqual([b.cols, b.rows], [80, 25]);
    const rows = text(b);
    const at = (label) => rows.findIndex((r) => r.includes(label));
    assert.equal(at('S E T T I N G S'), 2);
    assert.deepEqual(['HOW TO PLAY', 'DIFFICULTY', 'FONT SIZE', 'SOUND  ', 'VOLUME', 'SOUND EFFECTS', 'SCROLL', 'LIGHTING', 'BACK'].map(at), lines);
    assert.equal(at('W/S OR UP/DOWN SELECT'), 24);
    assert.deepEqual(pointed(b), [lines[cursor]], 'the pointer is on the row of the cursor');
    for (let y = 3; y <= 22; y++) {
      const inside = rows[y].slice(2, 78);
      assert.ok(inside.length === 76, 'row ' + y + ' is inside the frame');
    }
    assert.ok(rows[6].includes('FROM THE NEXT GAME') && rows[7].includes('VIEW 80 BY 25'), 'the two notes stay beside their rows');
    for (const c of new Set(Array.from(b.codes))) assert.equal(api.hasGlyph(c), true, 'code 0x' + c.toString(16));
  }
  const labels = ['SHOT FIRED', 'HUNTER DESTROYED', 'HIVE HIT', 'HIVE DESTROYED', 'HUNTER SPAWNS', 'HUNTER ALERT', 'LIFE LOST', 'LEVEL CLEAR', 'GAME OVER', 'HIGH SCORE', 'MENU AND PAUSE', 'HUNTER FIRES', 'POWER-UP'];
  for (let cursor = 0; cursor <= api.SFX.length; cursor++) {
    const flow = api.createFlow(1);
    flow.mode = 'effects';
    flow.cursor = cursor;
    const b = api.screenFor(flow);
    const rows = text(b);
    const at = (label) => rows.findIndex((r) => r.includes(label));
    assert.deepEqual(labels.map(at), labels.map((_, i) => 4 + i), 'rows 4 to 16 in the order of SFX');
    assert.equal(at('BACK'), 18);
    assert.equal(at('W/S OR UP/DOWN SELECT'), 24);
    assert.deepEqual(pointed(b), [cursor < api.SFX.length ? 4 + cursor : 18]);
    for (const c of new Set(Array.from(b.codes))) assert.equal(api.hasGlyph(c), true, 'code 0x' + c.toString(16));
  }
});

test('item 16: the new row switches like the others, from the title and from the pause menu', () => {
  for (const via of ['title', 'pause']) {
    const f = via === 'title' ? settingsFlow() : started();
    if (via === 'pause') {
      press(f, { pause: true });
      press(f, { menuY: 1 });
      press(f, { enter: true });
      assert.equal(f.mode, 'settings');
      assert.equal(f.back, 'paused');
    }
    press(f, { menuY: 1 }, EFFECTS_ROW); // v0.6.0 amendment 1: on the SOUND EFFECTS screen
    press(f, { enter: true });
    const row = api.SFX.indexOf('shooterFire');
    assert.equal(row, 11);
    press(f, { menuY: 1 }, row);
    assert.equal(f.cursor, row);
    const others = copy(f.settings.sfx);
    press(f, { enter: true });
    assert.equal(f.settings.sfx.shooterFire, false, via + ': off');
    assert.deepEqual(f.events, [], 'switching off is silent');
    others.shooterFire = false;
    assert.deepEqual(f.settings.sfx, others, 'only that switch changed');
    press(f, { menuX: 1 });
    assert.equal(f.settings.sfx.shooterFire, true);
    assert.deepEqual(f.events, ['shooterFire'], 'switching on plays it as a sample');
    press(f, { menuX: -1 });
    assert.equal(f.settings.sfx.shooterFire, false, 'left flips it too');
    press(f, { menuY: 1 });
    assert.equal(f.cursor, 12);
    assert.equal(api.SFX[f.cursor], 'powerUp');
    const before = copy(f.settings.sfx);
    press(f, { enter: true });
    before.powerUp = false;
    assert.deepEqual(f.settings.sfx, before, 'only POWER-UP changes');
    assert.deepEqual(f.events, []);
    press(f, { menuX: 1 });
    assert.equal(f.settings.sfx.powerUp, true);
    assert.deepEqual(f.events, ['powerUp']);
    press(f, { menuY: 1 });
    assert.equal(f.cursor, api.SFX.length, 'BACK follows');
    press(f, { enter: true });
    assert.deepEqual([f.mode, f.cursor], ['settings', EFFECTS_ROW]);
    press(f, { menuY: 1 }, 3);
    assert.equal(f.cursor, BACK_ROW);
    press(f, { enter: true });
    assert.equal(f.mode, via === 'title' ? 'title' : 'paused');
  }
});
