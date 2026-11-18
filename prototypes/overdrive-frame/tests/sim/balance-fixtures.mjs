// Shared by tests and tools/balance.mjs: a starter build per maker, the kiting bot, and the balance missions.

export { starterBuild } from '../../js/sim/starters.js';

/** Kites like a player: keeps away from the crowd, circles, boosts out of trouble, fires at the nearest. */
export function botInput(S, m) {
  let best = null, bd = Infinity, cx = 0, cz = 0, n = 0;
  // rival aces (enemy mechs) are targets too
  for (const e of [...S.enemies, ...S.mechs.filter(o => o.team === 'enemy')]) { if (e.dead || e.state === 'warn' || e.hidden) continue; const d = Math.hypot(e.x - m.x, e.z - m.z); if (d < bd) { bd = d; best = e; } if (d < 4) { cx += e.x; cz += e.z; n++; } }
  if (!best) return {};
  let ux = (best.x - m.x) / (bd || 1), uz = (best.z - m.z) / (bd || 1);
  if (n) { const tx = cx / n - m.x, tz = cz / n - m.z, tl = Math.hypot(tx, tz) || 1; ux = tx / tl; uz = tz / tl; }
  const k = bd > 4 ? 0.6 : -0.8, midx = S.world.w / 2 - m.x, midz = S.world.h / 2 - m.z, ml = Math.hypot(midx, midz) || 1;
  let mx = ux * k - uz * 0.9 + midx / ml * 0.35, mz = uz * k + ux * 0.9 + midz / ml * 0.35, boost = bd < 2.5, qb = bd < 1.2 && S.time % 1 < 0.05;
  // streets: if the wanted way is blocked within a tile, pick the open direction closest to it (like a player steering)
  const open = (x, z) => { const l = S.world.cells[Math.floor(z) * S.world.w + Math.floor(x)]; return x > 0.3 && z > 0.3 && x < S.world.w - 0.3 && z < S.world.h - 0.3 && (l == null || l < 0 || S.world.lots[l].stage >= 3); };
  const wl = Math.hypot(mx, mz) || 1;
  if (!open(m.x + mx / wl * 0.9, m.z + mz / wl * 0.9)) {
    let bestA = null, bestS = -Infinity;
    for (let a = 0; a < 16; a++) { const ax = Math.cos(a * Math.PI / 8), az = Math.sin(a * Math.PI / 8); if (!open(m.x + ax * 0.9, m.z + az * 0.9) || !open(m.x + ax * 1.8, m.z + az * 1.8)) continue; const sc = (ax * mx + az * mz) / wl; if (sc > bestS) { bestS = sc; bestA = [ax, az]; } }
    if (bestA) { mx = bestA[0]; mz = bestA[1]; }
  }
  // a shielded Juggernaut (sim/juggernaut.js): flank it like a player would — head for the spot behind it, where the
  // shield generator is, and shoot from there
  for (const e of S.enemies) {
    if (e.dead || !e.shield || e.state === 'warn' || Math.hypot(e.x - m.x, e.z - m.z) > 9) continue;
    const bx = e.x - Math.cos(e.face) * 2.4, bz = e.z - Math.sin(e.face) * 2.4, dx = bx - m.x, dz = bz - m.z, d = Math.hypot(dx, dz);
    if (d > 0.4 && open(bx, bz)) { mx = dx / d; mz = dz / d; boost = d > 1.2; }
    best = e; break;
  }
  // dodge like a player: step out of marked artillery circles, quick-boost sideways from shots about to land
  for (const st of S.strikes) { const dx = m.x - st.x, dz = m.z - st.z, d = Math.hypot(dx, dz); if (d < st.r + 0.4) { mx = dx / (d || 1); mz = dz / (d || 1); boost = true; if (st.t < 0.5) qb = true; } }
  // the Juggernaut's marks (sim/juggernaut.js): step off the cannon lane sideways, out of the stomp ring, round its mines
  for (const e of S.enemies) {
    if (e.dead) continue;
    const A = e.atk;
    if (A?.kind === 'cannon') { const cx = Math.cos(A.dir), cz = Math.sin(A.dir), rx = m.x - A.x0, rz = m.z - A.z0, along = rx * cx + rz * cz, side = -rx * cz + rz * cx;
      if (along > -0.5 && along < A.len + 0.5 && Math.abs(side) < A.w / 2 + m.r + 0.4) { const sg = side >= 0 ? 1 : -1; mx = -cz * sg; mz = cx * sg; boost = true; if (A.t > A.wind - 0.4) qb = true; } }
    if (A?.kind === 'stomp') { const dx = m.x - A.x0, dz = m.z - A.z0, d = Math.hypot(dx, dz); if (d < A.r + m.r + 0.5) { mx = dx / (d || 1); mz = dz / (d || 1); boost = true; if (A.t > A.wind - 0.4) qb = true; } }
    for (const n of e.mines || []) { const dx = m.x - n.x, dz = m.z - n.z, d = Math.hypot(dx, dz); if (d < 0.9) { mx += dx / (d || 1) * 1.5; mz += dz / (d || 1) * 1.5; } }
  }
  for (const sh of S.shots) {
    if (sh.team !== 'enemy') continue;
    const rx = m.x - sh.x, rz = m.z - sh.z, d = Math.hypot(rx, rz); if (d > 1.6) continue;
    const sp = Math.hypot(sh.vx, sh.vz) || 1; if ((rx * sh.vx + rz * sh.vz) / sp < d * 0.8) continue;   // not coming at us
    if (sh.dmg > 120 || sh.kind === 'missile') { mx = -sh.vz / sp; mz = sh.vx / sp; qb = m.energy > 60; }
  }
  return { mx, mz, ax: best.x, az: best.z, fire: [bd < 9, bd < 9, bd < 10, bd < 10], boost, qb };
}

const CITY = { w: 32, h: 32, lots: [
  { x: 12, z: 8, w: 2, d: 2, h: 1, hp: 3000 }, { x: 6, z: 16, w: 2, d: 1, h: 0.6, hp: 2000 }, { x: 18, z: 18, w: 3, d: 2, h: 1.4, hp: 5000 },
  { x: 22, z: 6, w: 1, d: 1, h: 0.3, hp: 400, explosive: 900 }, { x: 8, z: 24, w: 2, d: 2, h: 0.8, hp: 2500 }, { x: 25, z: 25, w: 2, d: 2, h: 0.5, hp: 1500 },
] };
const ring = (at, kind, count, extra = {}) => [0, 1, 2, 3].map(i => ({ at: at + i * 0.5, kind, count: Math.ceil(count / 4), from: 'edge', spread: 2.5, ...extra }));

export const BALANCE_MISSIONS = [
  { id: 'b-swarm', name: 'Swarm (4–8 min mission scale): 300 swarmers + leapers + spitters + 2 brutes', map: CITY, start: [{ x: 16, z: 16 }], drop: 1, par: { time: 300 },
    waves: [...ring(2, 'swarmer', 60), ...ring(20, 'swarmer', 80), ...ring(25, 'leaper', 12), ...ring(30, 'spitter', 8), ...ring(45, 'swarmer', 100), { at: 50, kind: 'brute', count: 2, from: 'edge' }, ...ring(70, 'swarmer', 60), ...ring(72, 'leaper', 12)],
    objectives: [{ id: 'clear', type: 'killAll' }] },
  { id: 'b-army', name: 'Army: troopers, tanks, artillery, gunship, drones', map: CITY, start: [{ x: 4, z: 4 }], drop: 1, par: { time: 300 },
    waves: [...ring(2, 'trooper', 12), { at: 8, kind: 'tank', count: 2, from: 'edge' }, { at: 12, kind: 'artillery', count: 1, from: 'edge' }, ...ring(20, 'drone', 16), { at: 30, kind: 'gunship', count: 1, from: 'edge' }, { at: 35, kind: 'sniper', count: 1, from: 'edge' }, ...ring(40, 'trooper', 16), { at: 45, kind: 'shieldbearer', count: 2, from: 'edge' }],
    objectives: [{ id: 'clear', type: 'killAll' }] },
];

/** Walk to a point through the streets (a flow field from the point). */
import { makeFlow, updateFlow, flowDir } from '../../js/sim/flow.js';
export function goTo(S, m, p) {
  if (!S._botFlow || S._botFlowFor !== p) { S._botFlow = makeFlow(S.world); updateFlow(S._botFlow, S.world, [p]); S._botFlowFor = p; }
  const f = flowDir(S._botFlow, m.x, m.z) || [p.x - m.x, p.z - m.z];
  return { mx: f[0], mz: f[1], boost: true };
}
