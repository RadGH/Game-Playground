// The never-hurt drive matrix (PLAN §7 round 3, Helper V acceptance): every vehicle at full speed at a person, a pet, a
// cow herd and a parked car from 12 angles. Shared by tests/sim/vehicle.test.mjs; run it alone for the numbers:
//   node prototypes/larkfield/tests/sim/vehicle-matrix.mjs [kind] [target]
import { newVehicle, vehicleSpec, stepVehicle, boxesOf, clearance, DT } from '../../js/sim/vehicle.js';

const D = 45;
export const TARGETS = {
  person: () => [{ id: 'walker', kind: 'person', pos: [0, 0], r: 0.35 }],
  pet: () => [{ id: 'dog', kind: 'dog', pos: [0, 0], r: 0.3 }],
  herd: () => [[-1.6, 0], [0, 0], [1.6, 0], [-0.8, 1.5], [0.8, 1.5], [0, -1.5]].map(([x, z], i) => ({ id: 'cow' + i, kind: 'cow', pos: [x, z], r: 0.7, herd: 'h1' })),
  car: () => [],
};

/** separating-axis test: do two footprint boxes overlap? (gap < 0 = touching) */
export function boxGap(a, b) {
  let gap = -Infinity;
  for (const [ax, az] of [[a.fx, a.fz], [a.lx, a.lz], [b.fx, b.fz], [b.lx, b.lz]]) {
    const proj = B => { const c = B.cx * ax + B.cz * az, e = Math.abs(B.fx * ax + B.fz * az) * B.hl + Math.abs(B.lx * ax + B.lz * az) * B.hw; return [c - e, c + e]; };
    const [a0, a1] = proj(a), [b0, b1] = proj(b);
    gap = Math.max(gap, Math.max(b0 - a1, a0 - b1));
  }
  return gap;
}

export function drive(data, kind, target, angleDeg, { seconds = 30, mode = 'point', still = false } = {}) {
  const a = angleDeg * Math.PI / 180, sp = vehicleSpec(data, kind);
  const v = newVehicle(data, kind, { id: 'v', at: [-Math.sin(a) * D, 0, -Math.cos(a) * D], yaw: a });
  v.speed = sp.top;
  const goal = [Math.sin(a) * D, Math.cos(a) * D];
  const bodies = TARGETS[target]();
  if (still) for (const b of bodies) b.player = true;      // a player standing still: nobody steps aside for them
  const vehicles = [v];
  if (target === 'car') { const c = newVehicle(data, 'hatchback', { id: 'parked', at: [0, 0, 0], yaw: a + Math.PI / 2 + 0.3 }); vehicles.push(c); }
  const env = { data, bodies, vehicles, trailers: {} };
  let contacts = 0, minGap = Infinity, stopT = 0, maxStop = 0, t = 0, horns = 0, passed = false;
  while (t < seconds) {
    const dx = goal[0] - v.pos[0], dz = goal[1] - v.pos[2], d = Math.hypot(dx, dz);
    if (d < 4) { passed = true; break; }
    // Classic: full gas, steer only toward the goal (no help going round anything)
    const rel = Math.atan2(Math.sin(Math.atan2(dx, dz) - v.yaw), Math.cos(Math.atan2(dx, dz) - v.yaw));
    const r = stepVehicle(v, mode === 'classic' ? { mx: Math.max(-1, Math.min(1, -rel * 2)), mz: 1, mode } : { mx: dx / d, mz: dz / d, mode }, env, DT);
    horns += r.events.filter(e => e.kind === 'horn').length;
    // the bodies step aside as told, never into the rig
    const ys = new Map(r.yields.map(y => [y.id, y]));
    for (const b of bodies) {
      const y = ys.get(b.id); if (!y) continue;
      const nx = b.pos[0] + y.vx * DT, nz = b.pos[1] + y.vz * DT, bx = boxesOf(v, env);
      if (clearance(bx, nx, nz, b.r) >= Math.min(clearance(bx, b.pos[0], b.pos[1], b.r), 0.5)) b.pos = [nx, nz];
    }
    const bx = boxesOf(v, env);
    for (const b of bodies) { const c = clearance(bx, b.pos[0], b.pos[1], b.r); minGap = Math.min(minGap, c); if (c < 0) contacts++; }
    if (target === 'car') { const cb = boxesOf(vehicles[1], env); for (const p of bx) for (const q of cb) { const g = boxGap(p, q); minGap = Math.min(minGap, g); if (g < 0) contacts++; } }
    if (Math.abs(v.speed) < 0.2) { stopT += DT; maxStop = Math.max(maxStop, stopT); } else stopT = 0;
    t += DT;
  }
  return { kind, target, angle: angleDeg, contacts, minGap: Math.round(minGap * 100) / 100, maxStop: Math.round(maxStop * 100) / 100, passed, seconds: Math.round(t * 10) / 10, horns };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('vehicle-matrix.mjs')) {
  const { data } = await import('./helpers.mjs');
  const kinds = process.argv[2] ? [process.argv[2]] : Object.keys(data.vehicles).filter(k => !k.startsWith('_'));
  const targets = process.argv[3] ? [process.argv[3]] : Object.keys(TARGETS);
  const mode = process.argv[4] || 'point', still = process.argv[5] === 'still';
  const t0 = Date.now(); let bad = 0;
  for (const k of kinds) for (const tg of targets) {
    const rs = []; for (let i = 0; i < 12; i++) rs.push(drive(data, k, tg, i * 30, { mode, still, seconds: still ? 12 : 30 }));
    const worst = rs.reduce((m, r) => ({ contacts: m.contacts + r.contacts, minGap: Math.min(m.minGap, r.minGap), maxStop: Math.max(m.maxStop, r.maxStop), fails: m.fails + (r.passed ? 0 : 1) }), { contacts: 0, minGap: Infinity, maxStop: 0, fails: 0 });
    if (worst.contacts || worst.maxStop > 4 || worst.fails) bad++;
    console.log(k.padEnd(10), tg.padEnd(7), JSON.stringify(worst), worst.fails ? rs.filter(r => !r.passed).map(r => r.angle + ':' + r.seconds).join(' ') : '');
  }
  console.log('bad', bad, 'ms', Date.now() - t0);
}
