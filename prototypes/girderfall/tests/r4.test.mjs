// Girderfall R4 (2026-12-25): the crane turns the way the screen says (report #329), the replay is the run that
// happened (owner: "sometimes replays don't match what happened"), and the online board's rules.
//   node --test prototypes/girderfall/tests/r4.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { jobs, newSim, siteOf, run } from './helpers.mjs';
import { slewForScreen } from '../js/rules/crane.js';

// ---- #329 "Crane is inverted. Left arrow rotates to the right etc" (Boiler House)
// A camera at `yaw` round its target (view.js placeCamera) has its right vector at [cos yaw, 0, -sin yaw].
const rightOf = yaw => [Math.cos(yaw), 0, -Math.sin(yaw)];
const screenX = (p, yaw) => { const r = rightOf(yaw); return p[0] * r[0] + p[2] * r[2]; };

test('Left turns the jib to the screen\'s left from every side of the crane (#329)', async () => {
  const level = jobs.find(j => j.id === 'power-boiler'), sim = await newSim();
  sim.load(siteOf(level)); sim.drain();
  const tip = () => sim.extras().cranes[0].ball;
  // four camera sides, and the jib pointing towards, away from and across each of them
  for (const yaw of [0.6, 0.6 + Math.PI / 2, 0.6 + Math.PI, 0.6 - Math.PI / 2]) for (const dir of [-1, 1]) {
    const c = sim.extras().cranes[0], before = screenX(tip(), yaw);
    const slew = slewForScreen(dir, c.angle, rightOf(yaw));
    sim.act({ type: 'crane', id: c.id, slew }); run(sim, 0.8); sim.act({ type: 'crane', id: c.id, slew: 0 }); run(sim, 0.5);
    const moved = screenX(tip(), yaw) - before;
    assert.ok(Math.sign(moved) === dir, `camera yaw ${yaw.toFixed(2)}, pressed ${dir < 0 ? 'Left' : 'Right'}: the jib moved ${moved.toFixed(2)} m across the screen`);
  }
});

test('the turn rule on its own: tip towards and away from the camera', () => {
  // jib along +x, camera on +z looking at -z (right = +x): a positive slew moves the tip to +z (towards the camera) -> 0 across; take a slanted case
  for (const ang of [0, 0.7, 2, 3.5, 5]) for (const yaw of [0, 1, 2.5, 4]) for (const dir of [-1, 1]) {
    const s = slewForScreen(dir, ang, rightOf(yaw)), d = 0.01, tip = a => [Math.cos(a), 0, Math.sin(a)];
    const moved = screenX(tip(ang + s * d), yaw) - screenX(tip(ang), yaw);
    if (Math.abs(moved) > 1e-4) assert.equal(Math.sign(moved), dir, `angle ${ang} yaw ${yaw}`);
  }
});

// ---- the replay is the run that happened (owner 12-25: "sometimes replays don't match what happened")
import { playJob } from './helpers.mjs';
import { SOLUTIONS, MACHINE_SOLUTIONS } from './solutions.mjs';
import { replayPlan, replayCursor, replayLength } from '../js/rules/replay.js';
import { encodeReplay, decodeReplay, packReplay, unpackReplay, levelHash, packQuat, unpackQuat, REPLAY_CAP } from '../js/rules/replaycodec.js';

/** Play a job's test plan and record it the way the page does: every step's poses, events, extras and moving count. */
async function recordRun(id, plan) {
  const level = jobs.find(j => j.id === id), frames = []; let first = null;
  const r = await playJob(level, plan, { onSim: sim => {
    first = new Float32Array(sim.poses(true));
    const step = sim.step.bind(sim);
    sim.step = () => { step(); frames.push({ t: sim.time, poses: new Float32Array(sim.poses()), events: sim.drain(), extras: sim.extras(), moving: sim.moving }); };
  } });
  return { level, r, first, frames };
}
/** The picture as a map of body -> pose, moved on by frames the way the view is (spawn adds, remove takes away, poses move). */
function world(first) {
  const m = new Map(); for (let i = 0; i < first.length; i += 8) m.set(first[i], Array.from(first.subarray(i + 1, i + 8)));
  m.apply = f => { for (const e of f.events) { if (e.type === 'spawn') m.set(e.id, [...e.at, ...e.q]); else if (e.type === 'remove') m.delete(e.id); } for (let i = 0; i < f.poses.length; i += 8) if (m.has(f.poses[i])) m.set(f.poses[i], Array.from(f.poses.subarray(i + 1, i + 8))); };
  return m;
}
function worst(a, b) {
  let pos = 0, rot = 0, missing = 0;
  for (const [id, p] of a) { const q = b.get(id); if (!q) { missing++; continue; } pos = Math.max(pos, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); const sg = p[3] * q[3] + p[4] * q[4] + p[5] * q[5] + p[6] * q[6] < 0 ? -1 : 1; for (let k = 3; k < 7; k++) rot = Math.max(rot, Math.abs(p[k] - sg * q[k])); }
  return { pos, rot, missing: missing + Math.max(0, b.size - a.size) };
}

const runs = {};
test('recorded runs: Meridian Tower by cutters, Bus Depot by the excavator', { timeout: 600000 }, async () => {
  runs.tower = await recordRun('tower', g => SOLUTIONS.tower(g));
  runs.depot = await recordRun('mach-depot', g => MACHINE_SOLUTIONS['mach-depot'](g));
  assert.ok(runs.tower.r.won && runs.depot.r.won, 'both plans win');
});

test('the replay hands out every recorded frame once, in order, and stands where the run stood at every moment', () => {
  for (const [name, run] of Object.entries(runs)) {
    const { frames, first } = run, plan = replayPlan(frames);
    const live = world(first), at = new Map();                 // the live picture after each frame
    frames.forEach((f, k) => { live.apply(f); if (k % 30 === 0 || k === frames.length - 1) at.set(k, new Map([...live].map(([id, p]) => [id, [...p]]))); });
    for (const speed of [1, 2]) {
      const rep = world(first), cur = replayCursor(frames, plan, { speed }); let n = 0, checked = 0;
      const take = f => { assert.equal(f, frames[n], `${name}: frame ${n} handed out in order`); rep.apply(f); if (at.has(n)) { const d = worst(at.get(n), rep); assert.ok(d.pos === 0 && d.rot < 1e-3 && !d.missing, `${name} at ${f.t.toFixed(2)} s: ${JSON.stringify(d)}`); checked++; } n++; };
      cur.start().forEach(take);
      while (!cur.done()) cur.step(1 / 60).frames.forEach(take);
      cur.rest().forEach(take);
      assert.equal(n, frames.length, `${name}: every frame shown`); assert.ok(checked > 3);
      const end = worst(live, rep); assert.ok(end.pos === 0 && end.rot < 1e-3 && !end.missing, `${name}: the replay ends where the run ended ${JSON.stringify(end)}`);
    }
    // it is never cut while things still fall: the last moment with bodies moving is inside the replay
    const lastMove = [...frames].reverse().find(f => f.moving > 2)?.t ?? 0;
    assert.ok(plan.end >= Math.min(lastMove, frames[frames.length - 1].t), `${name}: ends at ${plan.end.toFixed(1)} s, still moving at ${lastMove.toFixed(1)} s`);
    assert.ok(replayLength(plan, 0.35) < 40, `${name}: ${replayLength(plan, 0.35).toFixed(1)} s to watch`);
  }
  // the excavator's drive in is part of it (shown fast), not skipped
  const p = replayPlan(runs.depot.frames); assert.ok(p.lead < p.from - 1, `the drive in is shown: lead ${p.lead.toFixed(1)} s, first break ${p.from.toFixed(1)} s`);
});

test('quaternions pack into 32 bits within about a tenth of a degree', () => {
  for (let i = 0; i < 500; i++) {
    let q = [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]; const l = Math.hypot(...q); q = q.map(v => v / l);
    const u = unpackQuat(packQuat(...q)), dot = Math.abs(q[0] * u[0] + q[1] * u[1] + q[2] * u[2] + q[3] * u[3]);
    assert.ok(2 * Math.acos(Math.min(1, dot)) < 0.004, `angle ${2 * Math.acos(dot)}`);
  }
});

test('the online replay round trip: bytes -> frames that match the live run (half a centimetre each way, about a tenth of a degree), under the cap', async () => {
  for (const [name, run] of Object.entries(runs)) {
    const { frames, first, level } = run, plan = replayPlan(frames), meta = { job: level.id, hash: levelHash(level), version: 'test' };
    const raw = encodeReplay({ frames }, plan, meta, 12), back = decodeReplay(raw);
    assert.equal(back.meta.job, level.id); assert.equal(back.meta.hash, levelHash(level)); assert.deepEqual(Object.keys(back.plan).sort(), Object.keys(plan).sort());
    // the decoded keyframes, played over the fresh site, stand where the run stood at each keyframe's time
    const live = world(first), rep = world(first); let k = 0, checked = 0;
    for (const f of back.frames) {
      while (k < frames.length && frames[k].t <= f.t + 0.0006) live.apply(frames[k++]);
      rep.apply(f);
      const d = worst(live, rep); assert.ok(d.pos < 0.009 && d.rot < 0.003 && !d.missing, `${name} at ${f.t.toFixed(2)} s: ${JSON.stringify(d)}`); checked++;
    }
    while (k < frames.length) live.apply(frames[k++]);
    const end = worst(live, rep); assert.ok(end.pos < 0.009 && end.rot < 0.003 && !end.missing, `${name}: ends where the run ended ${JSON.stringify(end)}`);
    assert.ok(checked > 20, `${checked} keyframes`);
    // every event is in it, in order
    // every event is kept in order, except that a joint's bend is set once per keyframe (only its last angle counts)
    const count = (list, bend) => list.reduce((n, f) => n + f.events.filter(e => (e.type === 'bend') === bend).length, 0);
    assert.equal(count(back.frames, false), count(frames, false), `${name}: every event kept`);
    assert.ok(count(back.frames, true) <= count(frames, true));
    const lastBend = new Map(), lastBack = new Map(); for (const f of frames) for (const e of f.events) if (e.type === 'bend') lastBend.set(`${e.a}:${e.b}`, e.r);
    for (const f of back.frames) for (const e of f.events) if (e.type === 'bend') lastBack.set(`${e.a}:${e.b}`, e.r);
    for (const [k, r] of lastBend) assert.ok(lastBack.has(k) && r.every((v, i) => Math.abs(v - lastBack.get(k)[i]) < 0.002), `${name}: joint ${k} ends bent as in the run`);
    const packed = await packReplay({ frames }, plan, meta);
    assert.ok(packed.ok, `${name}: ${packed.size} bytes`); assert.ok(packed.size <= REPLAY_CAP);
    const again = await unpackReplay(packed.bytes); assert.equal(again.frames.length > 10, true);
    console.log(`  ${name}: ${frames.length} frames, ${(raw.length / 1024).toFixed(0)} KB raw at 12/s, ${(packed.size / 1024).toFixed(0)} KB gzipped at ${packed.rate}/s`);
  }
});

test('a changed site has a different level hash; the same site the same one', () => {
  const job = jobs.find(j => j.id === 'tower'), same = JSON.parse(JSON.stringify(job));
  assert.equal(levelHash(job), levelHash(same)); assert.match(levelHash(job), /^[0-9a-f]{16}$/);
  same.site.buildings[0].at = [...(same.site.buildings[0].at || [0, 0]), 0.5].slice(0, 2).map((v, i) => (i ? v + 0.5 : v));
  assert.notEqual(levelHash(job), levelHash(same));
  assert.equal(new Set(jobs.map(levelHash)).size, jobs.length, 'every job its own hash');
});

// ---- the board client (shared/rgs-board.js): never blocks; a run that can't go now is kept and sent later
test('board client: a name is asked once, offline runs wait (the better one kept), then go up; a too-long replay is dropped, not the score', async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
  let online = false, posts = [];
  globalThis.fetch = async (url, opt = {}) => {
    if (!online) throw new TypeError('Failed to fetch');
    const json = (status, body) => ({ ok: status < 400, status, json: async () => body, arrayBuffer: async () => new ArrayBuffer(0) });
    if (url.endsWith('/auth/session')) return json(200, { user: null });
    if (opt.method === 'POST') { const b = JSON.parse(opt.body); posts.push(b); if (b.replay && b.replay.length > 100) return json(413, { error: { code: 'replay_too_big', message: 'That replay is too long to keep' } }); return json(200, { ok: true, improved: true, rank: 2, entry: { name: b.name } }); }
    return json(404, {});
  };
  const { createBoard, quickName, deviceId } = await import('../../../shared/rgs-board.js');
  const b = createBoard({ game: 'girderfall' });
  assert.match(deviceId(), /^d:[A-Za-z0-9_-]{16,40}$/); assert.equal(deviceId(), deviceId(), 'the device id is kept');
  assert.equal(quickName('  x ').ok, false); assert.equal(quickName('Wrecking Crew').ok, true);
  let r = await b.submit('tower', { score: { stars: 2, spent: 3000 } });
  assert.equal(r.needName, true); assert.equal(b.pending().length, 1, 'kept until there is a name');
  b.setName('  Wrecking   Crew ');
  assert.equal(b.name, 'Wrecking Crew');
  r = await b.submit('tower', { score: { stars: 3, spent: 2600 } }); assert.equal(r.queued, true);
  r = await b.submit('tower', { score: { stars: 2, spent: 3100 } }); assert.equal(r.queued, true);
  assert.deepEqual(b.pending().map(p => p.score), [{ stars: 3, spent: 2600 }], 'one run per job waits: the better one');
  online = true;
  assert.equal(await b.flush(), 1); assert.equal(b.pending().length, 0);
  assert.deepEqual(posts[0].score, { stars: 3, spent: 2600 }); assert.equal(posts[0].name, 'Wrecking Crew'); assert.equal(posts[0].player, deviceId());
  r = await b.submit('cottage', { score: { stars: 3, spent: 500 }, replay: new Uint8Array(500).fill(7) });
  assert.equal(r.sent, true); assert.equal(r.tooLong, true, 'too long: sent again without the replay');
  assert.equal(posts.at(-1).replay, undefined);
});
