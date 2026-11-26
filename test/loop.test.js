'use strict';

// S7 loop: TIM-1 (S7-LP1, S7-LP2). A fixed-tick accumulator with an injected clock and a catch-up cap.

const test = require('node:test');
const assert = require('node:assert/strict');

const api = require('../src/game.js');

function need() {
  for (const name of ['createLoop', 'advanceLoop']) {
    assert.equal(typeof api[name], 'function', name + ' must be exported by src/game.js');
  }
  assert.equal(typeof api.LOOP, 'object', 'LOOP must be exported by src/game.js');
}

// Advances the loop to each time in `times`; returns the tick counts per call.
function run(loop, times) {
  return times.map((t) => api.advanceLoop(loop, t, () => {}));
}

const sum = (a) => a.reduce((x, y) => x + y, 0);

test('S7-LP1: the first call only sets the baseline and runs no tick', () => {
  need();
  const loop = api.createLoop();
  let calls = 0;
  assert.equal(api.advanceLoop(loop, 123456, () => { calls++; }), 0);
  assert.equal(calls, 0);
});

test('S7-LP1: exactly tickHz ticks run per 1000 ms, whatever the frame spacing', () => {
  need();
  const hz = api.RULES.tickHz;
  for (const step of [1, 7, 16, 20, 33, 50, 100]) {
    const loop = api.createLoop();
    api.advanceLoop(loop, 5000, () => {});
    let total = 0;
    for (let t = step; t <= 1000; t += step) {
      total += api.advanceLoop(loop, 5000 + t, () => {});
      if (t + step > 1000) break;
    }
    const last = 5000 + 1000;
    total += api.advanceLoop(loop, last, () => {});
    assert.equal(total, hz, 'frame spacing ' + step + ' ms');
  }
});

test('S7-LP1: the callback runs once per tick, and the return value is that count', () => {
  need();
  const loop = api.createLoop();
  api.advanceLoop(loop, 0, () => {});
  let calls = 0;
  const n = api.advanceLoop(loop, 100, () => { calls++; });
  assert.equal(n, 3, '100 ms at 30 Hz is exactly three ticks');
  assert.equal(calls, 3);
});

test('S7-LP1: the remainder carries over so no time is lost', () => {
  need();
  const loop = api.createLoop();
  // 20 ms frames: 1.667 ticks per frame -> 3 ticks every 2 frames, never rounding drift.
  const times = [];
  for (let i = 0; i <= 150; i++) times.push(i * 20);
  assert.equal(sum(run(loop, times)), 90, '3000 ms at 30 Hz is 90 ticks');
});

test('S7-LP1: a frame shorter than one tick runs nothing and keeps its time for the next frame', () => {
  need();
  const loop = api.createLoop();
  assert.deepEqual(run(loop, [0, 10, 20, 30, 34, 40]), [0, 0, 0, 0, 1, 0]);
});

test('S7-LP1: the same time twice, or a clock that goes backwards, runs no tick and never throws', () => {
  need();
  const loop = api.createLoop();
  api.advanceLoop(loop, 1000, () => {});
  assert.equal(api.advanceLoop(loop, 1000, () => {}), 0);
  assert.equal(api.advanceLoop(loop, 900, () => {}), 0, 'time went backwards');
  assert.equal(api.advanceLoop(loop, 1000, () => {}), 3, 'time resumes from the new baseline: 100 ms is three ticks');
});

test('S7-LP2: a long pause runs at most LOOP.maxCatchUp ticks and drops the rest', () => {
  need();
  assert.ok(Number.isInteger(api.LOOP.maxCatchUp) && api.LOOP.maxCatchUp >= 1);
  assert.equal(api.LOOP.maxCatchUp, 5, 'the S7 plan sheet value: five ticks, about 167 ms of catch-up');
  assert.ok(Object.isFrozen(api.LOOP));
  const loop = api.createLoop();
  api.advanceLoop(loop, 0, () => {});
  let calls = 0;
  const n = api.advanceLoop(loop, 600000, () => { calls++; });
  assert.equal(n, api.LOOP.maxCatchUp);
  assert.equal(calls, api.LOOP.maxCatchUp);
  assert.equal(api.advanceLoop(loop, 600000, () => {}), 0, 'the dropped backlog does not come back');
  assert.equal(api.advanceLoop(loop, 600034, () => {}), 1, 'normal pace resumes at once');
});

test('S7-LP2: the cap bites only above the cap; exactly the cap is allowed', () => {
  need();
  const cap = api.LOOP.maxCatchUp;
  const ms = Math.ceil((cap * 1000) / api.RULES.tickHz);
  const loop = api.createLoop();
  api.advanceLoop(loop, 0, () => {});
  assert.equal(api.advanceLoop(loop, ms, () => {}), cap);
  const loop2 = api.createLoop();
  api.advanceLoop(loop2, 0, () => {});
  assert.equal(api.advanceLoop(loop2, ms - 20, () => {}), cap - 1, 'one tick fewer is not capped');
  const loop3 = api.createLoop();
  api.advanceLoop(loop3, 0, () => {});
  assert.equal(api.advanceLoop(loop3, ms + 34, () => {}), cap, 'one tick more is cut to the cap');
});

test('S7-LP2: after a capped pause the fractional remainder of a tick is kept', () => {
  need();
  const loop = api.createLoop();
  api.advanceLoop(loop, 0, () => {});
  api.advanceLoop(loop, 1000 * 60 + 20, () => {});
  // 20 ms of the pause is not a whole tick; 14 more ms complete one.
  assert.equal(api.advanceLoop(loop, 1000 * 60 + 34, () => {}), 1);
});

test('S7-LP2: finite, strictly increasing timestamps near the float limit stay usable, capped, and keep the accumulator finite', () => {
  need();
  const times = [0, 1e307, 1e307 + 1e292, 1e307 + 2e292];
  assert.ok(times.every(Number.isFinite), 'the inputs are finite');
  assert.ok(times.every((t, i) => i === 0 || t > times[i - 1]), 'the inputs strictly increase');
  const loop = api.createLoop();
  let calls = 0;
  const onTick = () => { calls++; };
  assert.equal(api.advanceLoop(loop, times[0], onTick), 0, 'the first call only sets the baseline');
  for (let i = 1; i < times.length; i++) {
    const before = calls;
    assert.equal(api.advanceLoop(loop, times[i], onTick), api.LOOP.maxCatchUp, 'sample ' + i + ' runs the cap');
    assert.equal(calls - before, api.LOOP.maxCatchUp, 'sample ' + i + ' calls onTick the cap number of times');
    assert.ok(Number.isFinite(loop.acc), 'the accumulator is finite after sample ' + i);
    assert.ok(loop.acc >= 0 && loop.acc < 1000, 'the excess backlog is dropped after sample ' + i);
  }
});

test('S7-LP1: bad arguments throw a RangeError and change nothing', () => {
  need();
  const loop = api.createLoop();
  api.advanceLoop(loop, 100, () => {});
  const before = JSON.stringify(loop);
  for (const bad of [NaN, Infinity, -Infinity, '5', null, undefined]) {
    assert.throws(() => api.advanceLoop(loop, bad, () => {}), RangeError, String(bad));
  }
  assert.throws(() => api.advanceLoop(loop, 200, undefined), RangeError);
  assert.throws(() => api.advanceLoop(loop, 200, 'tick'), RangeError);
  assert.equal(JSON.stringify(loop), before);
});

test('S7-LP1: the loop is plain data and survives a JSON round trip mid-run', () => {
  need();
  const a = api.createLoop();
  run(a, [0, 25, 50]);
  const b = JSON.parse(JSON.stringify(a));
  assert.deepEqual(run(a, [75, 100, 125, 150]), run(b, [75, 100, 125, 150]));
});

test('S7-LP1: driving the real flow from the loop is the same as stepping it by hand', () => {
  need();
  const loop = api.createLoop();
  const flow = api.createFlow(8);
  const keys = api.createKeys();
  api.pressKey(keys, { key: 'Enter' });
  api.advanceLoop(loop, 0, () => {});
  let ticks = 0;
  for (let t = 16; t <= 2000; t += 16) {
    ticks += api.advanceLoop(loop, t, () => api.flowStep(flow, api.sampleInput(keys)));
  }
  const manual = api.createFlow(8);
  const mk = api.createKeys();
  api.pressKey(mk, { key: 'Enter' });
  for (let i = 0; i < ticks; i++) api.flowStep(manual, api.sampleInput(mk));
  assert.equal(JSON.stringify(flow), JSON.stringify(manual));
  assert.equal(flow.mode, 'playing');
  assert.equal(flow.game.tick, ticks - 1, 'the start press ran no tick');
});
