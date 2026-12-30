'use strict';

// v0.2.0 (D-9): the sound effects as data, the choice of the one sound a step plays,
// and the speaker that plays it on a fake audio context.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const on = () => api.defaultSettings();

// A stand-in for the page's audio context that records what is asked of it.
function fakeAudio(opts) {
  const o = opts || {};
  const log = { contexts: 0, resumed: 0, oscillators: [], gains: [] };
  class Ctx {
    constructor() {
      if (o.throws) throw new Error('no audio');
      log.contexts++;
      this.currentTime = 10;
      this.state = o.suspended ? 'suspended' : 'running';
      this.destination = { name: 'out' };
      log.ctx = this;
    }
    resume() {
      log.resumed++;
      this.state = 'running';
      return { catch() {} };
    }
    createOscillator() {
      const osc = {
        type: 'sine', freqs: [], started: null, stopped: [], to: null,
        frequency: { setValueAtTime: (hz, t) => osc.freqs.push([hz, t]) },
        connect: (node) => { osc.to = node; },
        start: (t) => { osc.started = t; },
        stop: (t) => { osc.stopped.push(t); },
      };
      log.oscillators.push(osc);
      return osc;
    }
    createGain() {
      const gain = { levels: [], to: null, connect: (node) => { gain.to = node; } };
      gain.gain = { value: 1, setValueAtTime: (v, t) => gain.levels.push([v, t]) };
      log.gains.push(gain);
      return gain;
    }
  }
  return { win: o.webkit ? { webkitAudioContext: Ctx } : { AudioContext: Ctx }, log };
}

test('D-9 sound: every switchable effect has a sound, and the three menu sounds share one switch', () => {
  assert.deepEqual(api.SFX, ['fire', 'kill', 'hiveHit', 'hiveDown', 'spawn', 'alert', 'lifeLost', 'levelClear', 'gameOver', 'highScore', 'menu', 'shooterFire', 'powerUp']);
  assert.ok(Object.isFrozen(api.SFX));
  for (const name of api.SFX) {
    assert.ok(Object.prototype.hasOwnProperty.call(api.SOUNDS, name), name + ' has a sound');
    assert.equal(api.SOUNDS[name].group, name, name + ' is switched by its own name');
  }
  assert.deepEqual(Object.keys(api.SOUNDS).filter((n) => !api.SFX.includes(n)).sort(), ['pause', 'powerUpEnd', 'powerUpTaken', 'start']);
  assert.equal(api.SOUNDS.pause.group, 'menu');
  assert.equal(api.SOUNDS.start.group, 'menu');
  for (const name of Object.keys(api.SOUNDS)) assert.ok(api.SFX.includes(api.SOUNDS[name].group), name + ' belongs to a switch');
});

test('D-9 sound: each sound is a short run of square-wave notes a 1982 PC speaker could play', () => {
  assert.ok(Object.isFrozen(api.SOUNDS));
  for (const name of Object.keys(api.SOUNDS)) {
    const s = api.SOUNDS[name];
    assert.ok(Object.isFrozen(s) && Object.isFrozen(s.notes), name + ' is frozen');
    assert.ok(Number.isInteger(s.priority) && s.priority >= 1, name + ' priority');
    assert.ok(s.notes.length >= 1 && s.notes.length <= 12, name + ' is a handful of notes');
    let total = 0;
    for (const note of s.notes) {
      assert.equal(note.length, 2, name + ': one frequency and one length, so one voice');
      const [hz, ms] = note;
      assert.ok(hz === 0 || (hz >= 37 && hz <= 2000), name + ' frequency ' + hz + ' is a rest or in the speaker range');
      assert.ok(Number.isInteger(ms) && ms >= 10 && ms <= 500, name + ' note length ' + ms);
      total += ms;
    }
    assert.ok(s.notes.some((n) => n[0] > 0), name + ' is not silence');
    assert.ok(total <= 1200, name + ' lasts ' + total + ' ms');
  }
  const length = (name) => api.SOUNDS[name].notes.reduce((sum, n) => sum + n[1], 0);
  assert.ok(length('fire') <= 80 && length('menu') <= 40, 'the sounds heard most are the shortest');
});

test('D-9 sound: the sounds that matter more have the higher priority', () => {
  const p = (name) => api.SOUNDS[name].priority;
  assert.ok(p('highScore') > p('gameOver') && p('gameOver') > p('levelClear') && p('levelClear') > p('lifeLost'));
  assert.ok(p('lifeLost') > p('hiveDown') && p('hiveDown') > p('kill') && p('kill') > p('hiveHit') && p('hiveHit') > p('fire'));
  assert.ok(p('alert') > p('spawn') && p('alert') > p('fire'));
});

test('D-9 sound: soundFor picks the one sound with the highest priority, the first on a tie', () => {
  assert.equal(api.soundFor(['fire'], on()), 'fire');
  assert.equal(api.soundFor(['fire', 'kill'], on()), 'kill');
  assert.equal(api.soundFor(['fire', 'hiveDown', 'levelClear'], on()), 'levelClear');
  assert.equal(api.soundFor(['lifeLost', 'gameOver'], on()), 'gameOver');
  assert.equal(api.soundFor(['fire', 'spawn'], on()), 'fire', 'a tie goes to the first');
  assert.equal(api.soundFor(['spawn', 'fire'], on()), 'spawn');
  assert.equal(api.soundFor([], on()), null);
  assert.equal(api.soundFor(['nothing', 'toString', 'constructor'], on()), null, 'an unknown event has no sound');
});

test('D-9 sound: a switched-off effect is skipped and the next one is heard; the master switch silences all', () => {
  const st = on();
  st.sfx.kill = false;
  assert.equal(api.soundFor(['fire', 'kill'], st), 'fire');
  assert.equal(api.soundFor(['kill'], st), null);
  st.sfx.menu = false;
  for (const name of ['menu', 'pause', 'start']) assert.equal(api.soundFor([name], st), null, name + ' follows the menu switch');
  for (const name of api.SFX) {
    const one = on();
    one.sfx[name] = false;
    assert.equal(api.soundFor([name], one), null, name + ' off');
    for (const other of api.SFX) if (other !== name) assert.equal(api.soundFor([other], one), other, other + ' still on');
  }
  const off = on();
  off.sound = false;
  for (const name of Object.keys(api.SOUNDS)) assert.equal(api.soundFor([name], off), null);
});

test('D-9 sound: soundFor never throws on odd arguments', () => {
  for (const bad of [undefined, null, 5, 'fire', {}]) assert.equal(api.soundFor(bad, on()), null);
  for (const bad of [undefined, null, 5, {}, { sound: true }, { sound: true, sfx: null }, { sound: 1, sfx: on().sfx }]) assert.equal(api.soundFor(['fire'], bad), null);
});

test('D-9 sound: the flow names a sound for each thing the player does in the menus and the game', () => {
  const f = api.createFlow(3);
  api.flowStep(f, { menuY: 1 });
  assert.equal(api.soundFor(f.events, f.settings), 'menu');
  api.flowStep(f, { menuY: -1 });
  api.flowStep(f, { enter: true });
  assert.equal(api.soundFor(f.events, f.settings), 'start');
  api.flowStep(f, { fire: true });
  assert.equal(api.soundFor(f.events, f.settings), 'fire');
  api.flowStep(f, { pause: true });
  assert.equal(api.soundFor(f.events, f.settings), 'pause');
  api.flowStep(f, { mute: true });
  api.flowStep(f, { pause: true });
  assert.equal(api.soundFor(f.events, f.settings), null, 'muted');
});

test('D-9 speaker: no audio context is made until the speaker is woken, and then only one', () => {
  const a = fakeAudio();
  const speaker = api.createSpeaker(a.win);
  assert.equal(a.log.contexts, 0, 'a page may not sound before the player acts');
  speaker.wake();
  speaker.wake();
  assert.equal(a.log.contexts, 1);
  assert.equal(speaker.play('fire', 3), true);
  assert.equal(a.log.contexts, 1);
});

test('D-9 speaker: a sound is one square oscillator through one gain, its notes scheduled end to end', () => {
  const a = fakeAudio();
  const speaker = api.createSpeaker(a.win);
  assert.equal(speaker.play('alert', 3), true);
  assert.equal(a.log.oscillators.length, 1);
  const osc = a.log.oscillators[0];
  const gain = a.log.gains[0];
  assert.equal(osc.type, 'square');
  assert.equal(osc.to, gain);
  assert.equal(gain.to, a.log.ctx.destination);
  assert.equal(gain.gain.value, 0, 'silent until the first note');
  const notes = api.SOUNDS.alert.notes;
  let t = 10.005;
  const wantFreqs = [];
  const wantLevels = [];
  for (const [hz, ms] of notes) {
    if (hz > 0) wantFreqs.push([hz, t]);
    wantLevels.push([hz > 0 ? 0.09 : 0, t]);
    t += ms / 1000;
  }
  wantLevels.push([0, t]);
  const near = (got, want) => got.length === want.length && got.every((g, i) => Math.abs(g[0] - want[i][0]) < 1e-9 && Math.abs(g[1] - want[i][1]) < 1e-9);
  assert.ok(near(osc.freqs, wantFreqs), 'the frequency steps: ' + JSON.stringify(osc.freqs));
  assert.ok(near(gain.levels, wantLevels), 'the gain is on for a note, off for a rest and off at the end: ' + JSON.stringify(gain.levels));
  assert.equal(osc.started, 10);
  assert.ok(Math.abs(osc.stopped[0] - (t + 0.01)) < 1e-9, 'the oscillator stops after the last note');
});

test('D-9 speaker: volume 1 to 5 sets the level, and it is always quiet', () => {
  const levels = [];
  for (const volume of [1, 2, 3, 4, 5, 0, 99]) {
    const a = fakeAudio();
    api.createSpeaker(a.win).play('menu', volume);
    levels.push(Math.round(a.log.gains[0].levels[0][0] * 1000) / 1000);
  }
  assert.deepEqual(levels, [0.03, 0.06, 0.09, 0.12, 0.15, 0.03, 0.15]);
});

test('D-9 speaker: a sound cuts off a playing sound of the same or lower priority, and never one of higher priority', () => {
  const a = fakeAudio();
  const speaker = api.createSpeaker(a.win);
  assert.equal(speaker.play('lifeLost', 3), true);
  assert.equal(speaker.play('fire', 3), false, 'a shot does not cut the life-lost tune');
  assert.equal(a.log.oscillators.length, 1);
  assert.equal(speaker.play('gameOver', 3), true, 'game over does');
  assert.equal(a.log.oscillators.length, 2);
  assert.equal(a.log.oscillators[0].stopped.length, 2, 'the first oscillator was stopped early');
  a.log.ctx.currentTime = 60;
  assert.equal(speaker.play('fire', 3), true, 'once the tune has ended anything plays');
  assert.equal(speaker.play('fire', 3), true, 'equal priority restarts');
});

test('D-9 speaker: a suspended context is resumed, the prefixed constructor works, and an unknown sound is refused', () => {
  const a = fakeAudio({ suspended: true, webkit: true });
  const speaker = api.createSpeaker(a.win);
  assert.equal(speaker.play('fire', 3), true);
  assert.equal(a.log.resumed, 1);
  for (const bad of ['nothing', 'toString', undefined, 5]) assert.equal(speaker.play(bad, 3), false, String(bad));
  assert.equal(a.log.oscillators.length, 1);
});

test('D-9 speaker: a window without audio, or one whose audio throws, stays silent and never throws', () => {
  for (const win of [{}, fakeAudio({ throws: true }).win, { AudioContext: 5 }]) {
    const speaker = api.createSpeaker(win);
    assert.equal(speaker.wake(), null);
    assert.equal(speaker.play('fire', 3), false);
    assert.equal(speaker.play('gameOver', 5), false);
  }
  const broken = fakeAudio();
  const speaker = api.createSpeaker(broken.win);
  speaker.wake();
  broken.log.ctx.createOscillator = () => { throw new Error('gone'); };
  assert.equal(speaker.play('fire', 3), false);
});

// ---- item 16: HUNTER FIRES ----

test('item 16: HUNTER FIRES has its own switch and sound in the one-voice style', () => {
  assert.equal(api.SFX[11], 'shooterFire', 'the twelfth switch');
  const s = api.SOUNDS.shooterFire;
  assert.equal(s.group, 'shooterFire');
  assert.equal(s.priority, 3);
  assert.deepEqual(s.notes.map((n) => Array.from(n)), [[220, 20], [330, 20], [494, 20], [740, 30]]);
  assert.ok(Object.isFrozen(s) && Object.isFrozen(s.notes));
  const one = on();
  one.sfx.shooterFire = false;
  assert.equal(api.soundFor(['shooterFire'], one), null);
  for (const name of api.SFX) if (name !== 'shooterFire') assert.equal(api.soundFor([name], one), name);
  assert.equal(api.soundFor(['shooterFire'], on()), 'shooterFire');
});

test('item 16: joint event lists: alert and shooterFire give shooterFire, kill and shooterFire give kill, and each gives the other with a switch off', () => {
  assert.equal(api.soundFor(['alert', 'shooterFire'], on()), 'shooterFire');
  assert.equal(api.soundFor(['shooterFire', 'alert'], on()), 'shooterFire');
  assert.equal(api.soundFor(['kill', 'shooterFire'], on()), 'kill', 'a tie goes to the first, and the firing phase notes its event after the kill');
  for (const joint of [['alert', 'shooterFire'], ['kill', 'shooterFire'], ['fire', 'shooterFire'], ['spawn', 'shooterFire'], ['hiveHit', 'shooterFire']]) {
    const noFire = on();
    noFire.sfx.shooterFire = false;
    assert.equal(api.soundFor(joint, noFire), joint[0], joint.join('+') + ' with HUNTER FIRES off');
    const noOther = on();
    noOther.sfx[joint[0]] = false;
    assert.equal(api.soundFor(joint, noOther), 'shooterFire', joint.join('+') + ' with ' + joint[0] + ' off');
  }
  for (const loud of ['hiveDown', 'lifeLost', 'levelClear', 'gameOver', 'highScore']) {
    assert.equal(api.soundFor(['shooterFire', loud], on()), loud, loud + ' outranks the shooter');
  }
  const p = (name) => api.SOUNDS[name].priority;
  assert.ok(p('shooterFire') > p('alert') && p('shooterFire') > p('fire') && p('shooterFire') > p('spawn') && p('shooterFire') > p('hiveHit'));
  assert.ok(p('shooterFire') === p('kill') && p('shooterFire') < p('hiveDown'));
});

test('item 16: through the flow, switching HUNTER FIRES on in the settings is heard as its own sound, and off is silent', () => {
  const f = api.createFlow(3);
  api.flowStep(f, { menuY: 1 });
  api.flowStep(f, { menuY: 1 });
  api.flowStep(f, { enter: true });
  assert.equal(f.mode, 'settings');
  for (let i = 0; i < 5; i++) api.flowStep(f, { menuY: 1 }); // v0.6.0 amendment 1
  api.flowStep(f, { enter: true });
  for (let i = 0; i < 11; i++) api.flowStep(f, { menuY: 1 });
  assert.equal(f.cursor, 11);
  api.flowStep(f, { enter: true });
  assert.equal(f.settings.sfx.shooterFire, false);
  assert.equal(api.soundFor(f.events, f.settings), null);
  api.flowStep(f, { enter: true });
  assert.equal(f.settings.sfx.shooterFire, true);
  assert.deepEqual(f.events, ['shooterFire']);
  assert.equal(api.soundFor(f.events, f.settings), 'shooterFire');
});

test('item 16, F23: a life-loss sound still playing rejects a new HUNTER FIRES cue, and the cue plays once it has ended', () => {
  const a = fakeAudio();
  const speaker = api.createSpeaker(a.win);
  assert.equal(speaker.play('lifeLost', 3), true);
  assert.equal(speaker.play('shooterFire', 3), false, 'priority 3 is below the life-loss tune (6)');
  assert.equal(a.log.oscillators.length, 1);
  a.log.ctx.currentTime = 60;
  assert.equal(speaker.play('shooterFire', 3), true, 'the tune has ended');
  assert.equal(a.log.oscillators.length, 2);
  assert.equal(speaker.play('alert', 3), false, 'and the alert (2) cannot cut it');
  assert.equal(speaker.play('kill', 3), true, 'a kill of the same priority restarts');
});

test('item 16: the POWER-UP switch groups three distinct one-voice cues', () => {
  for (const [event, priority, notes] of [
    ['powerUp', 4, [[784, 30], [1047, 30], [1319, 45]]],
    ['powerUpTaken', 4, [[523, 40], [659, 40], [784, 40], [1047, 40], [1319, 90]]],
    ['powerUpEnd', 3, [[659, 50], [494, 50], [330, 90]]],
  ]) {
    assert.deepEqual(api.SOUNDS[event], { group: 'powerUp', priority, notes });
    const settings = on();
    assert.equal(api.soundFor([event], settings), event);
    settings.sfx.powerUp = false;
    assert.equal(api.soundFor([event], settings), null);
    assert.equal(api.soundFor(['shooterFire'], settings), 'shooterFire');
  }
});

test('item 16: joint power-up events choose cues by priority and honour each switch', () => {
  for (const [other, event, withBoth] of [
    ['kill', 'powerUp', 'powerUp'], ['fire', 'powerUpTaken', 'powerUpTaken'],
    ['kill', 'powerUpEnd', 'kill'], ['lifeLost', 'powerUpTaken', 'lifeLost'],
    ['shooterFire', 'powerUp', 'powerUp'],
  ]) {
    const events = [other, event];
    assert.equal(api.soundFor(events, on()), withBoth);
    const noPowerUp = on();
    noPowerUp.sfx.powerUp = false;
    assert.equal(api.soundFor(events, noPowerUp), other);
    const noOther = on();
    noOther.sfx[other] = false;
    assert.equal(api.soundFor(events, noOther), event);
    noOther.sfx.powerUp = false;
    assert.equal(api.soundFor(events, noOther), null);
  }
});

test('item 16, F23: in the settings flow the POWER-UP sample respects an active life-loss cue', () => {
  const a = fakeAudio();
  const speaker = api.createSpeaker(a.win);
  const f = api.createFlow(3);
  for (const input of [{ menuY: 1 }, { menuY: 1 }, { enter: true }]) api.flowStep(f, input);
  for (let i = 0; i < 5; i++) api.flowStep(f, { menuY: 1 }); // v0.6.0 amendment 1
  api.flowStep(f, { enter: true });
  for (let i = 0; i < 12; i++) api.flowStep(f, { menuY: 1 });
  assert.equal(f.mode, 'effects');
  assert.equal(f.cursor, 12);
  api.flowStep(f, { enter: true });
  assert.equal(f.settings.sfx.powerUp, false);
  assert.equal(api.soundFor(f.events, f.settings), null);
  assert.equal(speaker.play('lifeLost', 3), true);
  api.flowStep(f, { enter: true });
  assert.deepEqual(f.events, ['powerUp']);
  const sample = api.soundFor(f.events, f.settings);
  assert.equal(sample, 'powerUp');
  assert.equal(speaker.play(sample, 3), false);
  assert.equal(a.log.oscillators.length, 1);
  a.log.ctx.currentTime = 60;
  assert.equal(speaker.play(sample, 3), true);
  assert.equal(a.log.oscillators.length, 2);
});
