// Crownmarch — R9: the great blasts of the late ages. Pure and seeded like the sim it lives in.
//   · the two wonders (owner D11: the reference's two super-weapons with our look): the Star Tower launches the Falling
//     Star (a flying missile, 750 life / armour 250, at 80 m/s — the reference's 300 units every 0.25 s — that bursts
//     within 20 m of its mark: 25,000 within 33 m and 10,000 out to 67 m to everything on the ground, friend and foe; shot
//     down, it bursts where it falls, as the reference's death blast), every 300 s; the Rift Engine (the Star Tower's
//     upgrade, Great Weapons 10) opens a rift for 10 s: 1,000 a second within 27 m to everything, flyers too, never stopped
//   · power plants that blow up when destroyed (Atom Plant 10,000 / 33 m + 5,000 / 67 m, Star Furnace 25,000 / 50 m +
//     10,000 / 83 m) — pulled down they go quietly (the reference's Demolish Plant)
//   · walking bombs (Spark Walker 2,500 / 20 m, Bomb Walker 10,000 / 50 m) bursting on their mark or when killed
// Every blast is a spell's damage (armour does not stand against it, the map's rule; the empire's quarter and the Keep's
// wards apply as to any spell — combat.hit) and hurts everyone in reach, the owner's own people and buildings too.
//
//   const WD = createWonders(ctx, { buildings })
//   WD.command(seat, { t: 'launch' | 'rift', id, at: [x, z] }) → { ok, reason }
//   WD.blast(x, z, rings, { seat, by, air, kind })    rings = [[metres, damage], …] (inner first)
//   WD.step(dt) / WD.ready(b) → seconds left (0 = ready) / WD.saveState() / WD.loadState(st)
import { fmt } from '../../../../shared/format.js';

export const WONDER = { cooldown: 300, missileSpeed: 80, burstWithin: 20, missileFly: 40, launchDelay: 0.5, rift: { secs: 10, beat: 1, r: 26.7, dmg: 1000 },
  star: [[33.3, 25000], [66.7, 10000]] };

export function createWonders(ctx, { buildings: K }) {
  const { units, byId, events, grid } = ctx;
  const now = () => ctx.time();
  const r1 = v => Math.round(v * 10) / 10;
  const rifts = [];                 // { seat, x, z, until, next, src }
  const launches = [];              // a Star Tower's missile waiting its 0.5 s: { seat, b, x, z, at }

  /** One blast: every unit (any side) on the ground within the rings, flyers too when `air`, and every building. */
  function blast(x, z, rings, { seat = 0, by = null, air = false, kind = 'blast', skip = null } = {}) {
    const C = ctx.combat; if (!C) return 0;
    const R = rings[rings.length - 1][0];
    const src = (by != null && byId.get(by)) || { id: by ?? 0, seat };
    let n = 0;
    const share = d => { for (const [r, dmg] of rings) if (d <= r) return dmg; return 0; };
    C.near(x, z, R + 1, o => {
      if (o === skip || o.dead || o.gone || (o.flying && !air) || C.untouchable(o)) return false;
      const dmg = share(Math.hypot(o.x - x, o.z - z)); if (dmg <= 0) return false;
      C.hit(src, o, false, { dmg, atk: 'dread', bonus: 0, crit: 1, by: src.id, seat, spell: true, blast: kind }, false); n++;
      return false;
    });
    const W = ctx.works;
    if (W) for (const b of [...W.town.buildings.values()]) {
      if (b.removed || b.kind === 'road' || C.buildingUntouchable(b)) continue;
      const hx = Math.max(0, Math.abs(x - b.x) - b.w * grid.cell / 2), hz = Math.max(0, Math.abs(z - b.z) - b.d * grid.cell / 2);
      const dmg = share(Math.hypot(hx, hz)); if (dmg <= 0) continue;
      C.hit(src, b, true, { dmg, atk: 'dread', bonus: 0, crit: 1, by: src.id, seat, spell: true, blast: kind }); n++;
    }
    events.push({ t: 'blast', kind, at: [r1(x), r1(z)], r: rings.map(q => q[0]), seat });
    return n;
  }

  /** Seconds before a wonder may fire again (0 = ready). */
  const ready = b => Math.max(0, (b.wonderAt || 0) - now());
  function command(seat, m) {
    const W = ctx.works, b = W?.town.buildings.get(m.id);
    if (!b || b.seat !== seat) return { ok: false, reason: 'Not your wonder.' };
    const k = K[b.kind];
    if (!k?.wonder) return { ok: false, reason: 'It has no great weapon.' };
    if (b.site || b.upgrading) return { ok: false, reason: 'Finish building it first.' };
    const want = m.t === 'launch' ? 'star' : 'rift';
    if (k.wonder !== want) return { ok: false, reason: want === 'star' ? 'Only a Star Tower launches the Falling Star.' : 'Only a Rift Engine opens a rift.' };
    if (W.paused(b)) return { ok: false, reason: `A power cut: it needs ${fmt(k.power)} power.` };
    if (ready(b) > 0) return { ok: false, reason: `Ready again in ${fmt(Math.ceil(ready(b)))} s.` };
    const [x, z] = m.at || [];
    if (!Number.isFinite(x) || !Number.isFinite(z)) return { ok: false, reason: 'Choose a spot.' };
    if (grid.cellAt(x, z) < 0) return { ok: false, reason: 'Off the edge of the March.' };
    b.wonderAt = now() + WONDER.cooldown; events.push({ t: 'b', b: W.record(b) });
    if (want === 'star') {
      launches.push({ seat, b: b.id, x, z, at: now() + WONDER.launchDelay });
      const D = Math.hypot(x - b.x, z - b.z), eta = WONDER.launchDelay + Math.max(0, D - WONDER.burstWithin) / WONDER.missileSpeed;
      // (where it will burst: 20 m short of its mark on the way in — the warning ring is drawn there)
      const s = D > WONDER.burstWithin ? (D - WONDER.burstWithin) / D : 0, burst = [r1(b.x + (x - b.x) * s), r1(b.z + (z - b.z) * s)];
      events.push({ t: 'wonder', kind: 'star', seat, from: [r1(b.x), r1(b.z)], at: [r1(x), r1(z)], burst, r: WONDER.star.map(q => q[0]), eta: Math.round(eta * 10) / 10, b: b.id });
    } else {
      const R = WONDER.rift;
      rifts.push({ seat, x, z, until: now() + R.secs, next: now(), src: -b.id });
      events.push({ t: 'wonder', kind: 'rift', seat, from: [r1(b.x), r1(b.z)], at: [r1(x), r1(z)], r: [R.r], secs: R.secs, b: b.id });
    }
    return { ok: true };
  }

  function step(dt) {
    const t = now();
    for (let k = launches.length - 1; k >= 0; k--) {
      const L = launches[k]; if (t < L.at) continue;
      launches.splice(k, 1);
      const b = ctx.works?.town.buildings.get(L.b);
      const sx = b ? b.x : L.x, sz = b ? b.z : L.z;
      const id = ctx.spawn('falling_star', sx, sz, L.seat);
      const u = byId.get(id); if (!u) continue;
      // (the missile goes straight to its mark: no order, no fights; it does not take room)
      Object.assign(u, { guided: { x: L.x, z: L.z }, state: 'guided', mode: 'guided', flying: true, yaw: Math.atan2(L.x - sx, -(L.z - sz)) });
      events.push({ t: 'launched', id, seat: L.seat, at: [r1(L.x), r1(L.z)] });
    }
    for (const u of units) {
      if (!u.guided || u.dead) continue;
      const dx = u.guided.x - u.x, dz = u.guided.z - u.z, d = Math.hypot(dx, dz);
      if (d <= WONDER.burstWithin) { ctx.combat.die(u, null, 'burst'); continue; }
      const k = Math.min(WONDER.missileSpeed * dt, d) / d; u.x += dx * k; u.z += dz * k;
    }
    for (let k = rifts.length - 1; k >= 0; k--) {
      const R = rifts[k];
      if (t >= R.next && t < R.until) { R.next += WONDER.rift.beat; blast(R.x, R.z, [[WONDER.rift.r, WONDER.rift.dmg]], { seat: R.seat, by: R.src, air: true, kind: 'rift' }); }
      if (t >= R.until) { rifts.splice(k, 1); events.push({ t: 'rift-', at: [r1(R.x), r1(R.z)] }); }
    }
  }

  /** A death that bursts: the Falling Star (wherever it dies), a walking bomb. */
  function onDeath(u) {
    const row = ctx.combat.row(u.kind);
    if (u.kind === 'falling_star' && !u.blasted) { u.blasted = true; u.gone = true; blast(u.x, u.z, WONDER.star, { seat: u.seat, by: u.id, kind: 'star', skip: u }); }
    else if (row.blast && !u.blasted && !u.retired) { u.blasted = true; blast(u.x, u.z, [[row.blast.r, row.blast.dmg]], { seat: u.seat, by: u.id, kind: 'bomb', skip: u }); }
  }
  /** A building destroyed: a plant with a blast goes up (pulled down it goes quietly). */
  function onDestroyed(b, why) {
    const k = K[b.kind];
    if (!k?.explode || why === 'pulled' || b.site) return;
    blast(b.x, b.z, k.explode.map(([dmg, r]) => [r, dmg]), { seat: b.seat, by: -b.id, kind: 'plant' });
  }

  return {
    command, blast, step, onDeath, onDestroyed, ready, rifts, launches,
    saveState: () => ({ rifts: rifts.map(r => ({ ...r })), launches: launches.map(l => ({ ...l })) }),
    loadState(st) { rifts.length = 0; launches.length = 0; for (const r of st?.rifts || []) rifts.push({ ...r }); for (const l of st?.launches || []) launches.push({ ...l }); },
  };
}
