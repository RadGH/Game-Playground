// Farhaul — the towns on the page (H10): each town's board (Build Kit's town board, drawn and solid, at the House Kit
// lot's notice spot), the service doors you can Use, and the growth the sim decides drawn by Realm Kit (towns.setTier:
// the tier's buildings + the next tier's sites while they go up; towns.setStage: each site's stage 0 lot … 5 finished,
// its colliders following the stage).
//
//   const towns = createTowns({ world, data, places })
//   towns.statics                    the boards (for the builder: drawn, solid, Use opens them)
//   towns.near(x, z, r)              → { thing, dist } the nearest service door within r (thing.kind 'service')
//   towns.sync(view, first?)         after every sim reply: tiers and stages into the drawing (only what changed; first =
//                                    the loading screen: plan at once)
//   towns.name(id)                   a town's name (Realm Kit's Name Forge name; the Landing is "The Landing")
//   towns.siteAt(x, z, r)            → { town, lot, stage, label } a building site within r (the prompt says its stage)
import { townDef, serviceDef, tierDef } from '../sim/towns.js';

export function createTowns({ world, data, places }) {
  const realm = world.realm;
  const statics = Object.entries(places).map(([id, p]) => ({ id: 'board:' + id, kind: 'board', static: true, town: id, at: p.board, yaw: p.boardYaw }));
  const doors = [];
  for (const [id, p] of Object.entries(places)) for (const [s, at] of Object.entries(p.services || {})) doors.push({ id: `svc:${id}:${s}`, kind: 'service', static: true, town: id, service: s, at });
  const drawn = new Map();        // town id → 'tier|building' last set
  const staged = new Map();       // `${town}|${lot}` → stage last set

  function name(id) {
    const p = places[id]; if (!p) return 'Town';
    if (id === 'landing') return p.name || 'The Landing';
    return realm.features?.find(f => f.id === p.realmId)?.name || p.name || townDef(data, p.kind)?.name || 'Town';
  }

  function near(x, z, r) {
    let best = null, bd = Infinity;
    for (const d of doors) { const dd = Math.hypot(d.at[0] - x, d.at[2] - z); if (dd <= r && dd < bd) { bd = dd; best = d; } }
    return best ? { thing: best, dist: bd } : null;
  }

  /** Lot positions of a town's sites, for the Use line: world xz of the lot's house, cached per town. */
  const lotSpots = new Map();
  function siteAt(x, z, r, view) {
    for (const [id, t] of Object.entries(view?.towns || {})) {
      if (!t.build || !places[id]) continue;
      const p = places[id]; if (Math.hypot(p.x - x, p.z - z) > p.R + 20) continue;
      let spots = lotSpots.get(id);
      if (!spots) {
        spots = {};
        const s = world.towns.towns.find(o => o.t.id === p.realmId);
        for (const [lot, H] of s?.siteHouses || []) { const c = Math.cos(p.yaw), sn = Math.sin(p.yaw); spots[lot] = { x: p.x + H.at[0] * c + H.at[1] * sn, z: p.z - H.at[0] * sn + H.at[1] * c, r: Math.max(H.w, H.d) / 2 + 2 }; }
        if (Object.keys(spots).length) lotSpots.set(id, spots);
      }
      for (const [lot, sp] of Object.entries(spots)) {
        if (Math.hypot(sp.x - x, sp.z - z) > sp.r + r) continue;
        const site = t.build.sites[lot];
        return { town: id, lot, stage: site ? site.stage : 0, done: !!site?.done, at: [sp.x, 0, sp.z], dist: Math.max(0, Math.hypot(sp.x - x, sp.z - z) - sp.r) };
      }
    }
    return null;
  }

  /** What to draw for a town: its tier, with the next tier's lots as sites (stage 0 = an empty lot until its list is
   *  full) and the next tier's streets already laid — so handing in the list starts the sites without re-planning the
   *  town in front of the player. A tier just reached keeps the old plan (its sites drawn finished, the same buildings)
   *  until the town's near pieces are out of sight (or a new list fills), then the new tier is planned. */
  const top = kind => townDef(data, kind)?.tiers.length || 1;
  function sync(view, first = false) {
    for (const [id, t] of Object.entries(view?.towns || {})) {
      const p = places[id]; if (!p) continue;
      const want = { tier: t.tier, sites: t.tier < top(t.kind) }, cur = drawn.get(id);
      const near = !!world.towns.towns.find(o => o.t.id === p.realmId)?.near;
      const stale = !cur || cur.tier !== want.tier || cur.sites !== want.sites;
      // the plan drawn still holds what stands now: the last tier + its finished sites (a tier just reached)
      const holds = cur && !t.build && cur.sites && cur.tier + 1 === t.tier;
      if (stale && (first || !cur || !near || !holds || t.build)) {
        world.towns.setTier(p.realmId, want.tier, { sites: want.sites });
        drawn.set(id, want);
        lotSpots.delete(id);
        for (const k of [...staged.keys()]) if (k.startsWith(id + '|')) staged.delete(k);
      }
      const d = drawn.get(id);
      // the stages: a building tier's sites (queued = 0); a tier just reached still drawn on the old plan: every site 5
      const stages = {};
      if (t.build && d.tier + 1 === t.build.tier) { for (const lot of t.build.queue) stages[lot] = 0; for (const [lot, s] of Object.entries(t.build.sites)) stages[lot] = s.stage; }
      else if (d.sites && d.tier + 1 === t.tier) for (const lot of tierDef(data, t.kind, t.tier)?.sites || []) stages[lot] = 5;
      for (const [lot, n] of Object.entries(stages)) {
        const k = `${id}|${lot}`;
        if (staged.get(k) === n) continue;
        world.towns.setStage(p.realmId, lot, n);
        staged.set(k, n);
      }
    }
  }

  /** A site's name: the service it will house, else a home. */
  function siteName(id, lot) {
    const kind = places[id]?.kind || 'landing';
    const S = Object.values(data.towns.services).find(s => s.lot === lot && townDef(data, kind).tiers.some(t => (t.services || []).some(x => data.towns.services[x] === s)));
    return S ? S.name : lot.startsWith('tower') ? 'Tower' : lot === 'block' ? 'Three-storey block' : lot.startsWith('home') ? 'Home' : 'Building';
  }
  return { statics, doors, near, sync, name, siteAt, siteName, serviceName: s => serviceDef(data, s)?.name || 'Service' };
}
