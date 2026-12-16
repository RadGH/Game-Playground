// Drive Kit — F4 (2026-12-16): craft without wheels. Boats float at their draft, level, on a lake; they row / paddle /
// pole to a sensible speed, turn, and stop at the shore (beaching); a raft's pole needs the bottom. The sled glides on
// snow, kicks up to its speed, carves where it points, stops dead on grass. Getting out of a boat: never in deep water,
// on a jetty yes.
//   node --test drivekit/tests/craft.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive, CRAFT, rotate, isCraft } from '../js/drive.js';
import { craftNumbers } from '../js/craft.js';
import { modelSpec } from '../../vehiclekit/js/spec.js';

const FAR = [30000, -22000], BASE = 250, LEVEL = BASE - 0.5;
// a lake: the bed falls from the shore (x = FAR.x + 40, depth 0) to 4 m deep 30 m out (x decreasing); dry land east of the shore
const lake = {
  heightAt: (x, z) => { const d = FAR[0] + 40 - x; return d <= 0 ? BASE - 0.5 + Math.min(1.5, -d * 0.06) : LEVEL - Math.min(4, d * 0.13); },
  waterAt: (x, z) => (x < FAR[0] + 40 ? LEVEL : null),
  deckAt: (x, z) => (x > FAR[0] + 5 && x < FAR[0] + 20 && Math.abs(z - FAR[1] - 8) < 1 ? LEVEL + 0.55 : null),
};
const run = (d, s, f) => { for (let i = 0; i < Math.round(s * 60); i++) { f?.(i / 60); d.step(1 / 60); } };
const tilt = q => { const up = rotate(q, [0, 1, 0]); return Math.acos(Math.min(1, up[1])) * 180 / Math.PI; };
const BOATS = ['rowboat', 'canoe', 'raft'];

test('craft presets: Vehicle Kit models with seats for every socket', () => {
  for (const id of [...BOATS, 'sled']) {
    assert.ok(isCraft(id));
    const P = CRAFT[id], S = modelSpec(P.model);
    assert.equal(P.seats.length, S.sockets.seats.length, id + ': a role per seat');
    assert.equal(P.craft, id === 'sled' ? 'sled' : 'boat');
  }
});

test('boats float level at their draft and drift to a stop', async () => {
  for (const id of BOATS) {
    const d = await createDrive({ ground: lake });
    const v = d.addVehicle(id, null, { at: FAR, yaw: 0.3 });
    run(d, 6);
    const s = v.state, n = craftNumbers(v.def, v.spec);
    assert.ok(s.afloat > 0.8, `${id}: afloat (${s.afloat.toFixed(2)})`);
    assert.ok(tilt(s.quat) < 3, `${id}: level (${tilt(s.quat).toFixed(2)}°)`);
    const sink = LEVEL - (s.pos[1] + v.def.float.keel);
    const draft = (v.def.body.mass) / (1000 * v.def.float.length * v.def.float.beam * v.def.float.fill);    // empty: no riders
    assert.ok(Math.abs(sink - draft) < 0.04, `${id}: keel ${sink.toFixed(3)} m under the water (draft ${draft.toFixed(3)})`);
    assert.ok(s.speed < 0.05, `${id}: still (${s.speed.toFixed(3)})`);
    assert.ok(n.top > 3 && n.top < 16, `${id}: top speed ${n.top.toFixed(1)} km/h`);
    d.dispose();
  }
});

test('rowing: it moves forward at a boat\'s speed, turns, and a rider makes it sit lower', async () => {
  const d = await createDrive({ ground: lake });
  const v = d.addVehicle('rowboat', null, { at: [FAR[0] - 60, FAR[1]], yaw: Math.PI / 2 });   // facing +x (toward the shore, far off)
  run(d, 2);
  const y0 = v.state.pos[1];
  d.enter(v, { id: 'me' }, 0);
  run(d, 3);
  assert.ok(v.state.pos[1] < y0 - 0.01, 'sits lower with the rower in');
  const x0 = v.state.pos[0];
  run(d, 12, () => v.drive({ throttle: 1, steer: 0 }));
  const kmh = v.state.forward * 3.6;
  assert.ok(kmh > 6 && kmh < 11, `rowing speed ${kmh.toFixed(1)} km/h`);
  assert.ok(v.state.pos[0] - x0 > 15, 'went forward');
  assert.ok(Math.abs(v.state.stroke) > 10, 'the oars kept stroking');
  // a right turn
  const yawOf = q => { const f = rotate(q, [0, 0, 1]); return Math.atan2(f[0], f[2]); };
  const a0 = yawOf(v.state.quat);
  run(d, 3, () => v.drive({ throttle: 1, steer: 1 }));
  let da = yawOf(v.state.quat) - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  assert.ok(da < -0.4, `turned right (${da.toFixed(2)} rad)`);
  assert.ok(tilt(v.state.quat) < 12, 'stayed upright in the turn');
  d.dispose();
});

test('beaching: rowed at the shore it runs aground and stops; no driving onto land', async () => {
  const d = await createDrive({ ground: lake });
  const v = d.addVehicle('rowboat', null, { at: [FAR[0] + 10, FAR[1] - 20], yaw: Math.PI / 2 });
  d.enter(v, { id: 'me' }, 0);
  run(d, 40, () => v.drive({ throttle: 1, steer: 0 }));
  const x = v.state.pos[0];
  assert.ok(x > FAR[0] + 30, `reached the shallows (${(x - FAR[0]).toFixed(1)})`);
  assert.ok(x < FAR[0] + 42, `never far up the shore (${(x - FAR[0]).toFixed(1)} m, the shore at 40)`);
  assert.ok(Math.abs(v.state.forward) < 0.4, 'stopped');
  // can't step out in deep water; can at the jetty
  const d2 = await createDrive({ ground: lake });
  const deep = d2.addVehicle('canoe', null, { at: [FAR[0] - 30, FAR[1]], yaw: 0 });
  const me = { id: 'me' }; d2.enter(deep, me, 0); run(d2, 2);
  const r = d2.exit(me); assert.equal(r.ok, false); assert.match(r.reason, /deep|shore|jetty/i);
  const jetty = d2.addVehicle('rowboat', null, { at: [FAR[0] + 12, FAR[1] + 6.2], yaw: Math.PI / 2 });
  const me2 = { id: 'me2' }; d2.enter(jetty, me2, 0); run(d2, 2);
  const out = d2.exit(me2);
  assert.ok(out.ok, 'out onto the jetty: ' + out.reason);
  assert.ok(Math.abs(out.at[1] - (LEVEL + 0.55)) < 0.01, 'standing on the deck');
  d.dispose(); d2.dispose();
});

test('the raft\'s pole needs the bottom: slow in deep water', async () => {
  const sp = async x => {
    const d = await createDrive({ ground: lake });
    const v = d.addVehicle('raft', null, { at: [x, FAR[1]], yaw: -Math.PI / 2 });   // facing away from the shore
    d.enter(v, { id: 'me' }, 0);
    run(d, 8, () => v.drive({ throttle: 1, handbrake: 0 }));
    const f = Math.abs(v.state.forward); d.dispose(); return f;
  };
  const shallow = await sp(FAR[0] + 28), deep = await sp(FAR[0] - 30);
  assert.ok(shallow > deep * 1.4, `poled ${shallow.toFixed(2)} m/s in the shallows, ${deep.toFixed(2)} m/s over deep water`);
});

test('the sled: glides on snow, kicks to its speed, carves, grinds to a stop on grass', async () => {
  const ground = { heightAt: () => BASE };
  const surface = (x) => (x < FAR[0] + 60 ? 'snow' : 'grass');
  const d = await createDrive({ ground, surface });
  const v = d.addVehicle('sled', null, { at: FAR, yaw: Math.PI / 2 });
  d.enter(v, { id: 'me' }, 0);
  run(d, 2);
  assert.ok(v.state.grounded && tilt(v.state.quat) < 2, 'on its runners');
  run(d, 6, () => v.drive({ throttle: 1, handbrake: 0 }));
  const kmh = v.state.forward * 3.6;
  assert.ok(kmh > 12 && kmh < 23, `kicked to ${kmh.toFixed(1)} km/h`);
  // glide: let go — it keeps going a long way on snow
  const x0 = v.state.pos[0], v0 = v.state.forward;
  run(d, 2, () => v.drive({ throttle: 0, handbrake: 0 }));
  assert.ok(v.state.forward > v0 * 0.7, `glides (${v0.toFixed(2)} → ${v.state.forward.toFixed(2)} m/s)`);
  // sideways: it goes where it points (no ice-skate slide)
  assert.ok(Math.abs(v.state.vel[2]) < 0.3, 'no sideways slide');
  // onto the grass: it stops within a few metres
  run(d, 30, () => v.drive({ throttle: 0, handbrake: 0 }));
  assert.ok(Math.abs(v.state.forward) < 0.1, 'stopped');
  assert.ok(v.state.pos[0] < FAR[0] + 60 + 8, `stopped soon after the snow ended (${(v.state.pos[0] - FAR[0] - 60).toFixed(1)} m on)`);
  assert.ok(v.state.pos[0] > x0, 'it glided on');
  d.dispose();
});

test('the test track: a lake with water at every mooring, a jetty over the water from dry land, a snow field', async () => {
  const { createTrack } = await import('../js/track.js');
  const T = createTrack({ at: [2000, 2000], base: 120 }), L = T.lake, J = L.jetty;
  for (const m of L.moor) assert.ok(T.waterAt(...m) != null && L.level - T.heightAt(...m) > 1, 'a mooring in water over a metre deep');
  assert.equal(T.waterAt(...J.a), null, 'the jetty starts on land');
  assert.ok(T.waterAt(...J.b) != null, 'and ends over water');
  assert.equal(T.deckAt((J.a[0] + J.b[0]) / 2, (J.a[1] + J.b[1]) / 2), J.y);
  assert.equal(T.surfaceAt(...T.spots.snow.at), 'snow');
  assert.equal(T.waterAt(...T.spots.start.at), null);
  assert.ok(T.zones.some(z => z.kind === 'lake') && T.zones.some(z => z.kind === 'snow'), 'the dressing keeps off both');
});
