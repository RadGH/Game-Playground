// shared/lagmeter.js — frames the page holds back on purpose (Realm Kit's frame-rate cap and 20 fps idle rate) are not
// lag (owner lag report #319: 22 "stalls" of exactly 50 ms were the idle rate, and the median counted the waits).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLagMeter } from '../../shared/lagmeter.js';

let clock = 0;
Object.defineProperty(performance, 'now', { value: () => clock, configurable: true, writable: true });
/** One drawn frame: `idle` ms of held-back ticks before it (every `tick` ms), then `work` ms of update + render. */
function drawn(lag, { work = 8, idle = 0, tick = 16.7, late = 0 } = {}) {
  for (let w = tick; w <= idle; w += tick) { clock += tick; lag.skip(); }
  if (late) { clock += late; lag.skip(); }
  clock += Math.max(0, tick - work);       // waiting for the next tick
  lag.begin(clock); clock += work / 2; lag.mid(); clock += work / 2; lag.end();
}

test('the idle rate (20 fps: two held-back ticks a frame) is not a stall and not a slow frame', () => {
  clock = 0;
  const lag = createLagMeter(null, { renderer: null });
  clock = 2000;
  for (let i = 0; i < 200; i++) drawn(lag, { work: 6, idle: 33.4 });
  const S = lag.summary();
  assert.equal(S.stalls.total, 0, 'no stalls');
  assert.ok(S.frameMs.median <= 17 && S.frameMs.p99 <= 17, 'frames are their real length: ' + JSON.stringify(S.frameMs));
  assert.equal(lag.held, 400);
});

test('a real slow frame still counts, with or without the cap', () => {
  clock = 0;
  const lag = createLagMeter(null, { renderer: null });
  clock = 2000;
  for (let i = 0; i < 50; i++) drawn(lag, { work: 6, idle: 33.4 });
  drawn(lag, { work: 140, idle: 33.4 });                // the frame's own work ran long
  drawn(lag, { work: 6, idle: 16.7, late: 180 });        // a held-back tick came 180 ms late (the browser busy)
  for (let i = 0; i < 50; i++) drawn(lag, { work: 6 }); // no cap
  drawn(lag, { work: 90 });
  const st = lag.stalls();
  assert.equal(st.length, 3, JSON.stringify(st.map(s => s.ms)));
  assert.ok(st[0].ms >= 140 && st[0].render >= 69, 'own work: ' + st[0].ms);
  assert.ok(st[1].ms >= 180, 'late tick: ' + st[1].ms);
  assert.ok(st[2].ms >= 90);
  assert.equal(lag.summary().stalls.over100, 2);
});

test('without skip() (a page with no cap) frames are timed end to end as before', () => {
  clock = 0;
  const lag = createLagMeter(null, { renderer: null });
  clock = 2000;
  for (let i = 0; i < 100; i++) drawn(lag, { work: 6, tick: 50 });   // a page that really draws at 20 fps
  assert.equal(lag.summary().frameMs.median, 50);
});
