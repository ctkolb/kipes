'use strict';

// v0.2.1 (SCL-1, SCL-3): the glide. A pure function gives the whole-pixel offset of the maze from
// the previous view, the current view and the time since the step; a small tracker remembers the
// last camera change and says when a view change is to be shown at once.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

const R = api.RULES;
const STEP_MS = (R.playerMoveEvery * 1000) / R.tickHz; // 100 ms: one player step
const FRAME_MS = 1000 / 60;
const SCALES = [1, 2, 3, 8];
const cellW = (s) => api.CELL_W * s;
const cellH = (s) => api.CELL_H * s;

const at = (x, y) => ({ x: x, y: y });

// ---- glideOffset: the pure function ----

test('SCL-1 glide: the glide lasts one player step, 100 ms', () => {
  assert.equal(STEP_MS, 100);
  assert.equal(api.glideMs(), STEP_MS);
});

test('SCL-1 glide: a step to the right starts one cell behind, ends at rest and is halfway at half the time, at every font size', () => {
  for (const s of SCALES) {
    assert.deepEqual(api.glideOffset(at(10, 5), at(11, 5), 0, s), { x: cellW(s), y: 0 }, 'start, scale ' + s);
    assert.deepEqual(api.glideOffset(at(10, 5), at(11, 5), STEP_MS / 2, s), { x: cellW(s) / 2, y: 0 }, 'halfway, scale ' + s);
    assert.deepEqual(api.glideOffset(at(10, 5), at(11, 5), STEP_MS, s), { x: 0, y: 0 }, 'end, scale ' + s);
  }
});

test('SCL-1 glide: every direction glides from the old picture, with the sign of the camera move', () => {
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
  for (const s of SCALES) {
    for (const [dx, dy] of dirs) {
      const o = api.glideOffset(at(50, 50), at(50 + dx, 50 + dy), 0, s);
      assert.deepEqual(o, { x: dx * cellW(s), y: dy * cellH(s) }, 'direction ' + dx + ',' + dy + ' scale ' + s);
    }
  }
});

test('SCL-1 glide: a diagonal step glides on both axes together, in step', () => {
  for (const s of SCALES) {
    for (let ms = 0; ms <= STEP_MS; ms += 5) {
      const o = api.glideOffset(at(3, 3), at(4, 4), ms, s);
      const ox = api.glideOffset(at(3, 3), at(4, 3), ms, s).x;
      const oy = api.glideOffset(at(3, 3), at(3, 4), ms, s).y;
      assert.deepEqual(o, { x: ox, y: oy }, 'scale ' + s + ' at ' + ms + ' ms');
    }
  }
});

test('SCL-1 glide: every offset is a whole number of device pixels, never more than a cell, and an axis that did not move stays 0', () => {
  for (const s of SCALES) {
    for (let ms = -20; ms <= 140; ms += 1.7) {
      const o = api.glideOffset(at(0, 0), at(1, 0), ms, s);
      assert.ok(Number.isInteger(o.x), 'x is whole at ' + ms);
      assert.ok(Math.abs(o.x) <= cellW(s));
      assert.equal(o.y, 0);
      assert.equal(Object.is(o.y, -0), false, 'no negative zero');
      const p = api.glideOffset(at(0, 0), at(-1, 0), ms, s);
      assert.equal(p.x, -o.x || 0, 'the other way is the mirror image');
      assert.equal(Object.is(p.y, -0), false);
    }
  }
});

test('SCL-1 glide: the view reaches the rest position within one step time and stays there', () => {
  for (const s of SCALES) {
    for (const ms of [STEP_MS, STEP_MS + 0.01, 150, 1000, 1e9]) {
      assert.deepEqual(api.glideOffset(at(0, 0), at(1, 1), ms, s), { x: 0, y: 0 }, ms + ' ms, scale ' + s);
    }
    assert.notDeepEqual(api.glideOffset(at(0, 0), at(1, 1), STEP_MS * 0.75, s), { x: 0, y: 0 });
  }
});

test('SCL-1 glide: a time before the step counts as the start, not as a move past it', () => {
  for (const s of SCALES) assert.deepEqual(api.glideOffset(at(0, 0), at(1, 0), -50, s), { x: cellW(s), y: 0 });
});

// With frames 1/60 s apart no painted frame moves the maze by more than a quarter cell on either
// axis, and the movement never reverses. The frame times start at every phase inside a frame.
test('SCL-1 glide: at 60 frames a second no frame moves the maze more than a quarter cell, and it never reverses', () => {
  for (const s of SCALES) {
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      for (let phase = 0; phase < FRAME_MS; phase += 0.37) {
        let last = { x: dx * cellW(s), y: dy * cellH(s) }; // the old picture, as drawn at rest in the old view
        for (let t = phase; t < STEP_MS + FRAME_MS; t += FRAME_MS) {
          const o = api.glideOffset(at(20, 20), at(20 + dx, 20 + dy), t, s);
          const mx = Math.abs(o.x - last.x);
          const my = Math.abs(o.y - last.y);
          assert.ok(mx <= cellW(s) / 4, 'x moves ' + mx + ' at scale ' + s + ' phase ' + phase + ' t ' + t);
          assert.ok(my <= cellH(s) / 4, 'y moves ' + my + ' at scale ' + s + ' phase ' + phase + ' t ' + t);
          assert.ok(Math.abs(o.x) <= Math.abs(last.x) && Math.abs(o.y) <= Math.abs(last.y), 'moves toward rest only, at ' + t);
          if (dx !== 0) assert.equal(Math.sign(o.x) * dx >= 0, true, 'x never changes sign');
          if (dy !== 0) assert.equal(Math.sign(o.y) * dy >= 0, true, 'y never changes sign');
          last = o;
        }
        assert.deepEqual(last, { x: 0, y: 0 }, 'at rest by the end');
      }
    }
  }
});

test('SCL-1 glide: a steady walk scrolls at a steady speed', () => {
  // The player steps every playerMoveEvery ticks, so a new glide starts the moment the last one ends.
  for (const s of SCALES) {
    const w = cellW(s);
    let camX = 100;
    let from = camX - 1; // the walk is already under way at the first frame
    let stepAt = 0;
    const shown = [];
    for (let t = 0; t <= 1500; t += FRAME_MS) {
      if (t - stepAt >= STEP_MS - 1e-9) {
        from = camX;
        camX += 1;
        stepAt += STEP_MS;
      }
      const o = api.glideOffset(at(from, 0), at(camX, 0), t - stepAt, s);
      shown.push(camX * w - o.x);
    }
    const speeds = [];
    for (let i = 2; i < shown.length - 1; i++) speeds.push(shown[i] - shown[i - 1]);
    const ideal = w / (STEP_MS / FRAME_MS);
    assert.ok(speeds.every((v) => v >= 0), 'never backwards, scale ' + s);
    assert.ok(speeds.every((v) => Math.abs(v - ideal) <= 1.0001), 'within a pixel of ' + ideal + ' every frame, scale ' + s);
    const mean = (shown[shown.length - 2] - shown[2]) / (shown.length - 4);
    assert.ok(Math.abs(mean - ideal) < 0.05 * ideal, 'mean speed ' + mean + ' near ' + ideal);
  }
});

// ---- snap cases of the pure function ----

test('SCL-3 snap: a view change of more than one cell on an axis is shown at once, on both axes', () => {
  for (const s of SCALES) {
    for (const to of [at(2, 0), at(-2, 0), at(0, 2), at(0, -3), at(1, 2), at(2, 1), at(-5, 5), at(40, 0)]) {
      for (const ms of [0, 30, 99]) assert.deepEqual(api.glideOffset(at(0, 0), to, ms, s), { x: 0, y: 0 }, JSON.stringify(to) + ' at ' + ms);
    }
  }
});

test('SCL-3 snap: no camera change is no offset, and a camera held at a level edge does not glide', () => {
  for (const s of SCALES) {
    assert.deepEqual(api.glideOffset(at(7, 7), at(7, 7), 0, s), { x: 0, y: 0 });
    assert.deepEqual(api.glideOffset(at(0, 7), at(0, 7), 10, s), { x: 0, y: 0 });
    assert.deepEqual(api.glideOffset(at(0, 7), at(0, 8), 0, s), { x: 0, y: cellH(s) }, 'only the free axis glides');
    assert.deepEqual(api.glideOffset(at(-3, 7), at(-3, 8), 0, s), { x: 0, y: cellH(s) }, 'a level smaller than the view has a negative camera');
  }
});

test('SCL-1 glide: bad arguments throw a RangeError', () => {
  assert.throws(() => api.glideOffset(null, at(0, 0), 0, 1), RangeError);
  assert.throws(() => api.glideOffset(at(0, 0), undefined, 0, 1), RangeError);
  assert.throws(() => api.glideOffset(at(0.5, 0), at(1, 0), 0, 1), RangeError);
  assert.throws(() => api.glideOffset(at(0, 0), at(1, 0), NaN, 1), RangeError);
  assert.throws(() => api.glideOffset(at(0, 0), at(1, 0), '5', 1), RangeError);
  assert.throws(() => api.glideOffset(at(0, 0), at(1, 0), 0, 0), RangeError);
  assert.throws(() => api.glideOffset(at(0, 0), at(1, 0), 0, 1.5), RangeError);
});

// ---- the tracker ----

const KEY = ['level-a', 120, 33, 2];

test('SCL-1 tracker: a first camera is at rest; a camera change then glides from the old camera for one step', () => {
  const sc = api.createScroll();
  assert.deepEqual(api.scrollOffset(sc, KEY, 0, 0, 2), { x: 0, y: 0 }, 'nothing noted yet');
  api.noteScroll(sc, KEY, at(10, 10), 100, false);
  assert.deepEqual(api.scrollOffset(sc, KEY, 100, 0, 2), { x: 0, y: 0 });
  api.noteScroll(sc, KEY, at(11, 10), 103, false);
  assert.deepEqual(api.scrollOffset(sc, KEY, 103, 0, 2), { x: cellW(2), y: 0 }, 'a step just made');
  // 1 tick = 1000/30 ms; the leftover is in ms.
  const third = 1000 / R.tickHz;
  assert.deepEqual(api.scrollOffset(sc, KEY, 104, 0, 2), api.glideOffset(at(10, 10), at(11, 10), third, 2));
  assert.deepEqual(api.scrollOffset(sc, KEY, 104, 10, 2), api.glideOffset(at(10, 10), at(11, 10), third + 10, 2), 'the time left over in the tick counts');
  assert.deepEqual(api.scrollOffset(sc, KEY, 106, 0, 2), { x: 0, y: 0 }, 'at rest after playerMoveEvery ticks');
  assert.equal(api.scrollActive(sc, KEY, 104, 0, 2), true);
  assert.equal(api.scrollActive(sc, KEY, 106, 0, 2), false);
});

test('SCL-3 tracker: a different level, view size or font size shows the new view at once', () => {
  for (const other of [['level-b', 120, 33, 2], ['level-a', 121, 33, 2], ['level-a', 120, 34, 2], ['level-a', 120, 33, 3]]) {
    const sc = api.createScroll();
    api.noteScroll(sc, KEY, at(10, 10), 100, false);
    api.noteScroll(sc, other, at(11, 10), 103, false);
    assert.deepEqual(api.scrollOffset(sc, other, 103, 0, 2), { x: 0, y: 0 }, 'snap for ' + other);
    api.noteScroll(sc, other, at(12, 10), 106, false);
    assert.deepEqual(api.scrollOffset(sc, other, 106, 0, 2), { x: cellW(2), y: 0 }, 'the next step glides again');
  }
});

test('SCL-3 tracker: an offset asked for with another key (a resized window) is zero', () => {
  const sc = api.createScroll();
  api.noteScroll(sc, KEY, at(10, 10), 100, false);
  api.noteScroll(sc, KEY, at(11, 10), 103, false);
  assert.deepEqual(api.scrollOffset(sc, ['level-a', 100, 30, 2], 103, 0, 2), { x: 0, y: 0 });
});

test('SCL-3 tracker: the snap flag (a respawn) shows the view at once even for a one-cell change', () => {
  const sc = api.createScroll();
  api.noteScroll(sc, KEY, at(10, 10), 100, false);
  api.noteScroll(sc, KEY, at(11, 10), 103, true);
  assert.deepEqual(api.scrollOffset(sc, KEY, 103, 0, 2), { x: 0, y: 0 });
  assert.equal(api.scrollActive(sc, KEY, 103, 0, 2), false);
});

test('SCL-3 tracker: finishing a glide ends it at once, and a new step glides again', () => {
  const sc = api.createScroll();
  api.noteScroll(sc, KEY, at(10, 10), 100, false);
  api.noteScroll(sc, KEY, at(11, 11), 103, false);
  assert.equal(api.scrollActive(sc, KEY, 104, 0, 2), true);
  api.finishScroll(sc);
  assert.deepEqual(api.scrollOffset(sc, KEY, 104, 0, 2), { x: 0, y: 0 });
  api.noteScroll(sc, KEY, at(12, 11), 110, false);
  assert.deepEqual(api.scrollOffset(sc, KEY, 110, 0, 2), { x: cellW(2), y: 0 });
  api.finishScroll(api.createScroll());
});

test('SCL-3 tracker: a camera jump of more than one cell is shown at once, and no change keeps a glide going', () => {
  const sc = api.createScroll();
  api.noteScroll(sc, KEY, at(10, 10), 100, false);
  api.noteScroll(sc, KEY, at(11, 10), 103, false);
  api.noteScroll(sc, KEY, at(11, 10), 104, false);
  assert.deepEqual(api.scrollOffset(sc, KEY, 104, 0, 2), api.glideOffset(at(10, 10), at(11, 10), 1000 / R.tickHz, 2), 'a tick with the same camera keeps the glide');
  api.noteScroll(sc, KEY, at(14, 10), 110, false);
  assert.deepEqual(api.scrollOffset(sc, KEY, 110, 0, 2), { x: 0, y: 0 });
});

test('SCL-1 tracker: a new step before the last glide ended finishes it at once and never leaves an offset of more than a cell', () => {
  const sc = api.createScroll();
  api.noteScroll(sc, KEY, at(10, 10), 100, false);
  api.noteScroll(sc, KEY, at(11, 10), 103, false);
  api.noteScroll(sc, KEY, at(12, 10), 104, false);
  const o = api.scrollOffset(sc, KEY, 104, 0, 2);
  assert.deepEqual(o, { x: cellW(2), y: 0 });
});

test('SCL-1 tracker: bad arguments throw a RangeError', () => {
  const sc = api.createScroll();
  assert.throws(() => api.noteScroll(sc, KEY, null, 0, false), RangeError);
  assert.throws(() => api.noteScroll(sc, KEY, at(0, 0), 1.5, false), RangeError);
  assert.throws(() => api.noteScroll(sc, 'key', at(0, 0), 0, false), RangeError);
  assert.throws(() => api.scrollOffset(sc, KEY, 0, -1, 2), RangeError);
});

test('item 4: a three-tick diagonal glide equals its two three-tick axis glides', () => {
  assert.equal(api.glideMs(3), 100);
  for (const scale of SCALES) {
    for (const ms of [0, 20, 50, 70, 90, 100]) {
      const from = at(8, 7);
      const dx = api.glideOffset(from, at(7, 7), ms, scale, 3).x;
      const dy = api.glideOffset(from, at(8, 8), ms, scale, 3).y;
      assert.deepEqual(api.glideOffset(from, at(7, 8), ms, scale, 3), { x: dx, y: dy });
    }
  }
});

test('item 4: a three-tick tracker stays active until time ends even when the offset has rounded to zero', () => {
  const tracker = api.createScroll();
  api.noteScroll(tracker, KEY, at(1, 2), 40, false, 3);
  api.noteScroll(tracker, KEY, at(2, 2), 41, false, 3);
  assert.deepEqual(api.scrollOffset(tracker, KEY, 41, 50, 2), at(8, 0));
  assert.deepEqual(api.scrollOffset(tracker, KEY, 41, 99, 2), at(0, 0));
  assert.equal(api.scrollActive(tracker, KEY, 41, 99, 2), true);
  assert.deepEqual(api.scrollOffset(tracker, KEY, 44, 0, 2), at(0, 0));
  assert.equal(api.scrollActive(tracker, KEY, 44, 0, 2), false);
});

const ACROSS_MS = 2000 / 30;

test('item 4: an across glide takes two ticks at every scale', () => {
  assert.equal(api.glideMs(2), ACROSS_MS);
  for (const scale of SCALES) {
    for (const dx of [-1, 1]) {
      const from = at(2, 3);
      const to = at(2 + dx, 3);
      assert.deepEqual(api.glideOffset(from, to, 0, scale, 2), at(dx * cellW(scale), 0));
      assert.deepEqual(api.glideOffset(from, to, ACROSS_MS / 2, scale, 2), at(dx * cellW(scale) / 2, 0));
      assert.deepEqual(api.glideOffset(from, to, ACROSS_MS, scale, 2), at(0, 0));
    }
  }
});

test('item 4: at 60 frames a second across glides move at most half a cell and down glides at most a quarter, without reversing', () => {
  for (const scale of SCALES) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
      const ticks = dy === 0 ? 2 : 3;
      const end = dy === 0 ? ACROSS_MS : STEP_MS;
      for (let phase = 0; phase < FRAME_MS; phase += 0.37) {
        let prev = at(dx * cellW(scale), dy * cellH(scale));
        for (let time = phase; time < end + FRAME_MS; time += FRAME_MS) {
          const next = api.glideOffset(at(0, 0), at(dx, dy), time, scale, ticks);
          assert.ok(Number.isInteger(next.x) && Number.isInteger(next.y));
          assert.ok(Math.abs(next.x - prev.x) <= cellW(scale) / (ticks === 2 ? 2 : 4));
          assert.ok(Math.abs(next.y - prev.y) <= cellH(scale) / 4);
          assert.ok(next.x * dx >= 0 && next.y * dy >= 0);
          assert.ok(Math.abs(next.x) <= Math.abs(prev.x) && Math.abs(next.y) <= Math.abs(prev.y));
          prev = next;
        }
        assert.deepEqual(prev, at(0, 0));
      }
    }
  }
});

test('item 4: a steady walk across at two ticks a step scrolls at a steady speed', () => {
  for (const scale of SCALES) {
    const width = cellW(scale);
    for (const sign of [1, -1]) {
      let previous = 0;
      for (let frame = 1; frame < 40; frame++) {
        const camera = Math.floor(frame / 4) + 1;
        const elapsed = (frame % 4) * FRAME_MS;
        const offset = api.glideOffset(at(sign * (camera - 1), 0), at(sign * camera, 0), elapsed, scale, 2);
        const position = sign * camera * width - offset.x;
        assert.equal(sign * (position - previous), width / 4, 'frame ' + frame + ', scale ' + scale);
        previous = position;
      }
    }
  }
});

test('item 4: the tracker preserves the length of the step that moved the camera', () => {
  for (const ticks of [2, 3]) {
    const tracker = api.createScroll();
    api.noteScroll(tracker, KEY, at(8, 2), 50, false);
    api.noteScroll(tracker, KEY, at(9, 2), 51, false, ticks);
    api.noteScroll(tracker, KEY, at(9, 2), 52, false, ticks === 2 ? 3 : 2);
    assert.equal(tracker.ticks, ticks);
    assert.deepEqual(api.scrollOffset(tracker, KEY, 51 + ticks - 1, 0, 2), at(ticks === 2 ? 8 : 5, 0));
    assert.equal(api.scrollActive(tracker, KEY, 51 + ticks - 1, 0, 2), true);
    assert.deepEqual(api.scrollOffset(tracker, KEY, 51 + ticks, 0, 2), at(0, 0));
    assert.equal(api.scrollActive(tracker, KEY, 51 + ticks, 0, 2), false);
  }
});

test('item 4: an invalid glide length throws before changing the tracker', () => {
  const tracker = api.createScroll();
  api.noteScroll(tracker, KEY, at(8, 2), 50, false, 2);
  const saved = JSON.stringify(tracker);
  for (const ticks of [0, -1, 2.5, NaN, Infinity, '2', null]) {
    assert.throws(() => api.glideMs(ticks), RangeError);
    assert.throws(() => api.glideOffset(at(0, 0), at(1, 0), 0, 2, ticks), RangeError);
    assert.throws(() => api.noteScroll(tracker, KEY, at(9, 2), 51, true, ticks), RangeError);
    assert.equal(JSON.stringify(tracker), saved);
  }
});
