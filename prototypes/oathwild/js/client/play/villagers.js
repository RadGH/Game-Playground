// Townsfolk (town round 2026-11-25; owner: "The town is motionless, create some townsfolk that walk around and do not
// have names besides Villager and do not interact"). Drawn through the actors' Tabard bodies like the townspeople, but
// never units, never talk targets, never tapped and no name tag. Every player in a world sees the same villager in
// about the same place from the wall clock — the server sends nothing.
// Since 2026-12-04 (K5, Schedule Kit): each town's villagers live a DAY (js/world/townsfolk.js → shared/schedule.js):
// out of their own door in the morning, errands at the shops, the market on market days, chats on the square, a meal
// at the inn, the chapel on Sundays, home by evening; rain sends them in. Near the hero they are Crowd Kit walkers
// (step round each other and round you). Travellers on the long roads still walk their loop (villagerLoop below).
//
//   const V = createVillagers({ plan, actors, heightAt, quality })
//   V.update(dt, hero)      every frame (hero = the drawn hero's { x, z })
//   V.list()                [{ id, x, z, moving, shown, act }] (tests)
//   V.dispose()
import { createTownLife } from '../../../../../shared/schedule.js';
import { planTownsfolk, townClock, OATHWILD_SCHEDULE, OATHWILD_CLIP, TOWNSFOLK_RATE } from '../../world/townsfolk.js';
import { loadTrades, dressFor } from '../../../../../avatar-3d/tabard/js/trades.js';

const DRAW_R = 75;                                    // bodies only near the camera
const OUTFITS = [['cloth', 6], ['leather', 2], ['robe', 1]];

function rng(seed) { let a = seed >>> 0 || 1; return () => { a ^= a << 13; a ^= a >>> 17; a ^= a << 5; return ((a >>> 0) % 100000) / 100000; }; }
const pickW = (r, t) => { const tot = t.reduce((s, [, w]) => s + w, 0); let x = r() * tot; for (const [v, w] of t) if ((x -= w) <= 0) return v; return t[0][0]; };

/** A villager's loop as timed pieces: walk a → b, or wait at a spot (clip, facing). Same plan = same loop. */
export function villagerLoop(v) {
  const pts = v.route, out = [];
  let t = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d > 0.05) { const dur = d / v.speed; out.push({ kind: 'walk', t0: t, t1: t + dur, a, b }); t += dur; }
    if (b.wait > 0) { out.push({ kind: 'wait', t0: t, t1: t + b.wait, at: b, clip: b.act === 'talk' ? 'talk' : 'idle', face: b.face }); t += b.wait; }
  }
  return { pieces: out, total: t };
}
/** Where a villager is at time `t` (seconds): { x, z, facing (actors' convention: look = (sin f, cos f)), moving, clip }. */
export function villagerAt(v, loop, t) {
  if (!loop.total) return { x: v.route[0].x, z: v.route[0].z, facing: 0, moving: false, clip: 'idle' };
  const tt = ((t + (v.seed % 997)) % loop.total + loop.total) % loop.total;
  let lo = 0, hi = loop.pieces.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (loop.pieces[m].t0 <= tt) lo = m; else hi = m - 1; }
  const p = loop.pieces[lo];
  if (p.kind === 'wait') {
    const prev = loop.pieces[lo - 1] || loop.pieces[loop.pieces.length - 1];
    const f = p.face ?? (prev?.kind === 'walk' ? Math.atan2(prev.b.x - prev.a.x, prev.b.z - prev.a.z) : 0);
    return { x: p.at.x, z: p.at.z, facing: f, moving: false, clip: p.clip };
  }
  const k = (tt - p.t0) / ((p.t1 - p.t0) || 1);
  return { x: p.a.x + (p.b.x - p.a.x) * k, z: p.a.z + (p.b.z - p.a.z) * k, facing: Math.atan2(p.b.x - p.a.x, p.b.z - p.a.z), moving: true, clip: 'walk' };
}

export function createVillagers({ plan, actors, heightAt, quality = 'medium', clock = () => Date.now() / 1000, weather = () => 'clear' }) {
  const count = { low: 4, medium: 10, high: 14 }[quality] ?? 10;
  const all = (plan?.villagers || []);
  // the same villagers in every town, thinned evenly by quality
  const keep = all.filter((v, i) => (i % 14) < count);
  const bodyOf = v => { const r = rng(v.seed); return { kind: 'tabard', sex: r() < 0.5 ? 'female' : 'male', age: r() < 0.18 ? 'old' : 'middle', outfit: pickW(r, OUTFITS) }; };
  // travellers: their road loop, as before
  const V = keep.filter(v => v.traveller).map(v => ({ v, loop: villagerLoop(v), npc: { id: v.id, name: 'Villager', villager: true, body: bodyOf(v) }, side: 0, facing: 0, shown: false, x: v.route[0].x, z: v.route[0].z, moving: false }));
  // townsfolk: one Schedule Kit town per Oathwild town, built once the House Kit's settlement table has loaded
  const keepIds = new Set(keep.map(v => v.id));
  const towns = [];       // { id, bounds, life, people: [{ p, npc, shown, facing }] }
  let ready = false;
  (async () => {
    try {
      const [presets, townsData, W, D] = await Promise.all([
        fetch(new URL('../../../../../housekit/data/settlements.json', import.meta.url)).then(r => r.json()),
        fetch(new URL('../../../data/towns.json', import.meta.url)).then(r => r.json()),
        loadTrades().catch(() => null), import('../../../../../avatar-3d/tabard/js/tabard.js').then(m => m.loadTabardData()).catch(() => null),   // loaded late: node tests import this file without three.js
      ]);
      // townsfolk dress by their Schedule Kit role from Tabard's town & trades wardrobe (labourers in work clothes, elders in
      // coats and robes, villagers in tunics and dresses), hands empty in town; without the table they keep the old outfits
      const dressed = (npc, body) => { if (W && D) { const d = dressFor(npc, W, D.items, { sex: body.sex, tools: false }); if (d.items.length) body.items = d.items; } return body; };
      const ids = [...new Set(all.filter(v => !v.traveller).map(v => v.town))];
      for (const id of ids) {
        const R = planTownsfolk(plan, id, presets, townsData); if (!R) continue;
        const roster = R.roster.filter(p => keepIds.has(p.id));
        if (!roster.length) continue;
        const life = createTownLife({ town: R.town, data: OATHWILD_SCHEDULE, roster, rate: TOWNSFOLK_RATE, near: 40, slices: 4 });
        const byId = new Map(all.map(v => [v.id, v]));
        towns.push({ id, bounds: R.bounds, life, people: life.people.map(p => ({ p, npc: { id: p.npc.id, name: 'Villager', villager: true, body: { ...dressed(p.npc, bodyOf(byId.get(p.npc.id) || { seed: p.npc.seed })), ...(p.npc.role === 'elder' ? { role: 'elder', age: 'old' } : {}) } }, shown: false, facing: p.heading })) });
      }
      ready = true;
    } catch (e) { console.warn('villagers: townsfolk days', e); }
  })();
  const lerpAngle = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  const near = (b, x, z, m) => x > b[0] - m && x < b[2] + m && z > b[1] - m && z < b[3] + m;
  return {
    update(dt, hero) {
      const t = clock();
      for (const w of V) {
        const s = villagerAt(w.v, w.loop, t);
        // step aside for a hero standing in the way (only the drawing moves)
        const hx = hero.x - s.x, hz = hero.z - s.z, hd = Math.hypot(hx, hz);
        let want = 0;
        if (s.moving && hd < 1.4) { const side = Math.sign(Math.cos(s.facing) * hx - Math.sin(s.facing) * hz) || 1; want = -side * (1.4 - hd); }
        w.side += (want - w.side) * Math.min(1, dt * 4);
        const x = s.x + Math.cos(s.facing) * w.side, z = s.z - Math.sin(s.facing) * w.side;
        const nearHero = Math.hypot(x - hero.x, z - hero.z) < DRAW_R;
        if (!nearHero) { if (w.shown) { actors.drop('npc:' + w.v.id); w.shown = false; } continue; }
        const a = actors.npc(w.npc);
        a.villager = true;
        w.shown = true;
        const speed = s.moving ? Math.hypot(x - w.x, z - w.z) / Math.max(dt, 1e-3) : 0;
        w.facing = lerpAngle(w.facing, s.facing, Math.min(1, dt * 6));
        a.place(x, heightAt(x, z), z, w.facing);
        if (s.moving) actors.moveClip(a, Math.min(2.4, Math.max(0.6, speed)));
        else actors.playLoop(a, s.clip);
        w.x = x; w.z = z; w.moving = s.moving;
      }
      if (!ready) return;
      const { day, minute } = townClock(t), wx = weather();
      for (const T of towns) {
        // a town far from the hero: nobody drawn, nothing to move (their place is worked out from the clock when you come back)
        if (!near(T.bounds, hero.x, hero.z, DRAW_R)) { for (const q of T.people) if (q.shown) { actors.drop('npc:' + q.npc.id); q.shown = false; } continue; }
        if (T.life.ctx.weather !== wx) T.life.setWeather(wx);
        T.life.update(dt, { day, minute, focus: [hero.x, hero.z], hero: { x: hero.x, z: hero.z, r: 0.45 } });
        for (const q of T.people) {
          const p = q.p, show = !p.inside && Math.hypot(p.x - hero.x, p.z - hero.z) < DRAW_R;
          if (!show) { if (q.shown) { actors.drop('npc:' + q.npc.id); q.shown = false; } continue; }
          const a = actors.npc(q.npc);
          a.villager = true; q.shown = true;
          q.facing = lerpAngle(q.facing, p.heading, Math.min(1, dt * 6));
          a.place(p.x, heightAt(p.x, p.z), p.z, q.facing);
          if (p.moving) actors.moveClip(a, Math.min(2.4, Math.max(0.6, p.speedNow ?? p.npc.speed)));
          else actors.playLoop(a, OATHWILD_CLIP[p.clip] || 'idle');
        }
      }
    },
    list: () => [...V.map(w => ({ id: w.v.id, x: w.x, z: w.z, moving: w.moving, shown: w.shown, act: 'travel' })),
      ...towns.flatMap(T => T.people.map(q => ({ id: q.npc.id, x: q.p.x, z: q.p.z, moving: q.p.moving, shown: q.shown, act: q.p.act, inside: q.p.inside, town: T.id })))],
    get ready() { return ready; },
    dispose() { for (const w of V) if (w.shown) actors.drop('npc:' + w.v.id); for (const T of towns) for (const q of T.people) if (q.shown) actors.drop('npc:' + q.npc.id); },
  };
}
