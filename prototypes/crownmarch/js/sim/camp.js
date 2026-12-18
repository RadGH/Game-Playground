// Crownmarch — the Builder's camp (R6): kits put together from the materials in his bag (the reference's Builder's Manual:
// one item = one material), pitched beside him, and what each building does: the hideout heals whoever rests inside,
// the campfire is a place to travel back to, the forge and the library work on what is put in them, the crate stores,
// traps wait hidden for a foe, the temple turns materials into power for gifts and great spells, the tower shoots and
// grows to level 10 (4 rocks + 1 wood in it a level). Pure, inside the sim.
//
//   const C = createCamp(ctx, H, I)     ctx: the sim's parts; H data/heroes.json, I data/items.json
//   C.command(u, m) → { ok, reason }   combine / pitch / enter / leave / travel / forge / brew / sacrifice / gift / temple / up
//   C.slots(b)                         how many things a camp building holds
//   C.step(dt)                         the hideout's healing, traps, the temple's power, building regeneration
import { forgeCheck, forgeApply, brewCheck, brewApply, MATERIALS } from './items.js';

export function createCamp(ctx, H, I) {
  const { events, byId } = ctx;
  const W = () => ctx.works, K = () => ctx.works.town.K;
  const CA = H.camp;
  const now = () => ctx.time();
  const r1 = v => Math.round(v * 10) / 10;
  const own = (seat, kind) => [...W().town.buildings.values()].filter(b => b.seat === seat && !b.removed && !b.site && (b.kind === kind || (kind === 'camp_tower' && K()[b.kind]?.campTower)));
  const slots = b => K()[b.kind]?.slots || 0;
  const nearB = (u, b) => { const hx = Math.max(0, Math.abs(u.x - b.x) - b.w * 2), hz = Math.max(0, Math.abs(u.z - b.z) - b.d * 2); return hx * hx + hz * hz <= H.near.building * H.near.building; };
  const name = id => I.items[id]?.name || K()[id]?.name || id;

  /** Put a kit together from the bag's materials (the Builder's Book). */
  function combine(u, kitId) {
    const it = I.items[kitId]; if (!it || it.group !== 'kit') return 'No such kit.';
    if (u.hd.type !== 'builder' || !u.hd.bag?.some(s => s?.id === 'manual')) return "Only a Builder carries the Builder's Book.";
    if (it.req && !own(u.seat, it.req).length) return `Pitch a ${name(it.req)} first.`;
    const bag = u.hd.bag, take = [], short = [];
    for (const [m, n] of Object.entries(it.need)) {
      let got = 0; bag.forEach((s, k) => { if (got < n && s?.id === m && !take.includes(k)) { take.push(k); got++; } });
      if (got < n) short.push(`${n - got} ${name(m).toLowerCase()}`);
    }
    if (short.length) return `Missing in his bag: ${short.join(', ')}.`;
    for (const k of take) bag[k] = null;
    bag[take[0]] = { id: kitId, charges: null };
    ctx.heroes.apply(u); events.push({ t: 'bag', id: u.id, seat: u.seat, bag: u.hd.bag.map(s => (s ? { ...s } : null)), tp: Math.floor(ctx.seats[u.seat]?.tp || 0) });
    events.push({ t: 'combined', id: u.id, seat: u.seat, item: kitId });
    return null;
  }
  /** Pitch a kit: the building rises on the nearest free ground within 12 m of him. */
  function pitch(u, slot) {
    const s = u.hd.bag?.[slot], it = s && I.items[s.id]; if (!it?.kit) return 'That is not a kit.';
    if (it.place && !own(u.seat, it.place).length) return `A ${name(it.kit)} must stand near a ${name(it.place)}: pitch one first.`;
    const g = ctx.grid, [ci, cj] = g.ij(g.cellAt(u.x, u.z)), fake = { age: 99, gold: 1e12, wood: 1e12 };
    const R = Math.ceil(CA.near / g.cell);
    for (let r = 1; r <= R; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const c = W().town.check(fake, u.seat, it.kit, ci + di, cj + dj, { free: true });
      if (!c.ok || c.cells.some(cc => ctx.units.some(o => !o.dead && g.cellAt(o.x, o.z) === cc && !o.flying))) continue;
      const b = W().town.place(fake, u.seat, it.kit, ci + di, cj + dj, { free: true, time: now() });
      if (!b) continue;
      W().completeSite(b); b.camp = true; b.inv = Array(slots(b)).fill(null);
      if (K()[b.kind].trap) b.armedAt = now() + K()[b.kind].trap.arm;
      if (K()[b.kind].temple) b.power = 0;
      u.hd.bag[slot] = null; ctx.heroes.apply(u); events.push({ t: 'bag', id: u.id, seat: u.seat, bag: u.hd.bag.map(s => (s ? { ...s } : null)), tp: Math.floor(ctx.seats[u.seat]?.tp || 0) });
      events.push({ t: 'pitched', id: u.id, seat: u.seat, b: b.id, kind: b.kind, at: [r1(b.x), r1(b.z)] });
      return null;
    }
    return 'No free ground within 12 m of him: move to open ground.';
  }
  function bOf(u, id, flag) {
    const b = W().town.buildings.get(id);
    if (!b || b.removed || b.seat !== u.seat) return [null, 'That is not yours.'];
    if (flag && !K()[b.kind][flag]) return [null, 'It cannot do that.'];
    if (!nearB(u, b)) return [null, `Walk your hero to the ${K()[b.kind].name} (within 12 m).`];
    return [b, null];
  }
  function command(u, m) {
    const hd = u.hd;
    switch (m.t) {
      case 'combine': return done(combine(u, m.item));
      case 'pitch': return done(pitch(u, m.slot | 0));
      case 'enter': {
        const [b, why] = bOf(u, m.b, 'holds'); if (why) return done(why);
        if (hd.inside) return done('He is inside already.');
        if (ctx.units.some(o => o.hd?.inside === b.id)) return done('Someone is inside already.');
        hd.inside = b.id; u.state = 'idle'; u.target = null; u.order = 0; u.hidden = true; u.x = u.px = b.x; u.z = u.pz = b.z;
        events.push({ t: 'inside', id: u.id, seat: u.seat, b: b.id }); return done(null);
      }
      case 'leave': return done(leave(u));
      case 'travel': {
        const [b] = [W().town.buildings.get(m.b)];
        if (!b || b.removed || b.seat !== u.seat || !K()[b.kind]?.travel) return done('Travel to one of your campfires.');
        if (hd.inside) leave(u);
        const at = [b.x + 3, b.z + 3];
        const ids = [u.id, ...(ctx.mercs?.of(u.seat) || []).map(o => o.id)];
        ctx.placeAround(ids, at[0], at[1]);
        events.push({ t: 'travelled', id: u.id, seat: u.seat, at: [r1(at[0]), r1(at[1])] }); return done(null);
      }
      case 'forge': {
        const [b, why] = bOf(u, m.b, 'forge'); if (why) return done(why);
        const inv = ctx.items.invOf(b), r = forgeCheck(I, inv, m.chain); if (!r.ok) return done(r.reason);
        const got = forgeApply(I, inv, m.chain);
        events.push({ t: 'forged', seat: u.seat, b: b.id, item: got, at: [r1(b.x), r1(b.z)] }); events.push({ t: 'inv', b: b.id, seat: b.seat }); events.push({ t: 'b', b: W().record(b) });
        return done(null, { item: got });
      }
      case 'brew': {
        const [b, why] = bOf(u, m.b, 'brew'); if (why) return done(why);
        const inv = ctx.items.invOf(b), r = brewCheck(I, inv, m.item); if (!r.ok) return done(r.reason);
        brewApply(I, inv, m.item);
        events.push({ t: 'brewed', seat: u.seat, b: b.id, item: m.item }); events.push({ t: 'inv', b: b.id, seat: b.seat }); events.push({ t: 'b', b: W().record(b) });
        return done(null, { item: m.item });
      }
      case 'sacrifice': {
        const [b, why] = bOf(u, m.b, 'temple'); if (why) return done(why);
        const inv = ctx.items.invOf(b), s = inv[0];
        if (!s) return done('Put a material in the temple first.');
        const p = CA.temple.sacrifice[s.id]; if (!p) return done(`Only materials give power (${MATERIALS.map(name).join(', ').toLowerCase()}).`);
        inv[0] = null; b.power = Math.min(CA.temple.maxPower, (b.power || 0) + p);
        events.push({ t: 'sacrificed', seat: u.seat, b: b.id, item: s.id, power: b.power }); events.push({ t: 'inv', b: b.id, seat: b.seat }); events.push({ t: 'b', b: W().record(b) });
        return done(null, { power: b.power });
      }
      case 'gift': {
        const [b, why] = bOf(u, m.b, 'temple'); if (why) return done(why);
        const cost = CA.temple.gifts[m.item]; if (!cost) return done('No such gift.');
        if ((b.power || 0) < cost) return done(`Not enough power: ${cost} needed (${Math.floor(b.power || 0)} in the temple).`);
        const no = ctx.items.add(u, m.item); if (no) return done(no);
        b.power -= cost; events.push({ t: 'gifted', seat: u.seat, b: b.id, item: m.item, power: b.power }); events.push({ t: 'b', b: W().record(b) });
        return done(null);
      }
      case 'temple': return done(templeSpell(u, m));
      case 'up': {
        const b = W().town.buildings.get(m.b);
        if (!b || b.removed || b.seat !== u.seat || !K()[b.kind]?.campTower) return done('That is not your tower.');
        const k = K()[b.kind]; if (!k.next) return done('The tower is at its best (level 10).');
        if (!nearB(u, b)) return done('Walk your hero to the tower (within 12 m).');
        const inv = ctx.items.invOf(b), need = CA.towerUp, take = [], short = [];
        for (const [mat, n] of Object.entries(need)) { let got = 0; inv.forEach((s, j) => { if (got < n && s?.id === mat) { take.push(j); got++; } }); if (got < n) short.push(`${n - got} ${name(mat).toLowerCase()}`); }
        if (short.length) return done(`Missing in the tower: ${short.join(', ')}.`);
        for (const j of take) inv[j] = null;
        const share = b.life / b.maxLife, nk = K()[k.next];
        b.kind = k.next; b.maxLife = nk.life; b.life = Math.max(1, nk.life * share); b.armour = nk.armour;     // (the map keeps the share of life)
        b.inv = inv.slice(0, nk.slots || 0); while (b.inv.length < (nk.slots || 0)) b.inv.push(null);
        events.push({ t: 'b', b: W().record(b) }); events.push({ t: 'towerUp', seat: u.seat, b: b.id, level: nk.campTower, at: [r1(b.x), r1(b.z)] });
        return done(null, { level: nk.campTower });
      }
    }
    return done('Unknown order.');
  }
  const done = (why, extra = {}) => (why ? { ok: false, reason: why } : { ok: true, ...extra });
  function leave(u) {
    const hd = u.hd; if (!hd.inside) return 'He is not inside.';
    const b = W().town.buildings.get(hd.inside); hd.inside = 0; if (!hd.vanish && !hd.unseenUntil) u.hidden = false;
    if (b) ctx.placeAround([u.id], b.x + b.w * 2 + 1.5, b.z);
    events.push({ t: 'outside', id: u.id, seat: u.seat }); return null;
  }
  /** The temple's great spells, paid in its power (cast round the temple: within 67 m of it). */
  function templeSpell(u, m) {
    const [b, why] = bOf(u, m.b, 'temple'); if (why) return why;
    const T = CA.temple, sp = T.spells[m.spell]; if (!sp) return 'No such spell.';
    b.cds ||= {};
    if ((b.cds[m.spell] || 0) > now()) return `${sp.name} is ready in ${Math.ceil(b.cds[m.spell] - now())} s.`;
    if ((b.power || 0) < sp.cost) return `${sp.name} needs ${sp.cost} power (${Math.floor(b.power || 0)} in the temple).`;
    let at = m.at && Number.isFinite(m.at[0]) ? m.at : null;
    if (sp.target === 'ground') {
      if (!at) { const f = ctx.skills.pickFoe({ ...u, x: b.x, z: b.z, target: null }, 'volcano', null) || nearestFoe(b.x, b.z, T.reach); if (!f) return 'No foe within 67 m of the temple.'; at = [f.x, f.z]; }
      if (Math.hypot(at[0] - b.x, at[1] - b.z) > T.reach) return 'Too far from the temple (67 m).';
    }
    b.power -= sp.cost; b.cds[m.spell] = now() + (sp.cd || 0); events.push({ t: 'b', b: W().record(b) });
    const ev = { t: 'templeSpell', seat: u.seat, b: b.id, spell: m.spell, at: [r1(b.x), r1(b.z)] };
    if (m.spell === 'blessing' || m.spell === 'renewal') { u.regenFx = { until: now() + sp.secs, life: sp.heal / sp.secs, mana: sp.mana / sp.secs }; ev.to = u.id; }
    else if (m.spell === 'firerain') { ctx.skills.addFx({ k: 'waves', by: u.id, seat: u.seat, x: at[0], z: at[1], r: sp.radius, left: sp.waves, next: now(), every: sp.every, dmg: sp.dmg, stun: 0, bshare: 0.5 }); ev.tat = at.map(r1); ev.r = sp.radius; }
    else if (m.spell === 'firestorm') { ctx.skills.addFx({ k: 'storm', by: u.id, seat: u.seat, x: at[0], z: at[1], r: sp.radius, next: now(), every: 0.5, dps: sp.dps, until: now() + sp.secs }); ev.tat = at.map(r1); ev.r = sp.radius; ev.secs = sp.secs; }
    else {
      for (let k = 0; k < sp.count; k++) { const a = k / sp.count * Math.PI * 2; const id = ctx.spawn(sp.unit, b.x + Math.cos(a) * 6, b.z + Math.sin(a) * 6, u.seat); const s = byId.get(id); if (s) { s.until = now() + sp.secs; s.summon = true; s.summonBy = u.id; } }
    }
    events.push(ev);
    return null;
  }
  function nearestFoe(x, z, r) { let best = null, bd = r * r; ctx.combat.near(x, z, r, o => { if (o.seat < 0 && !o.dead && !ctx.combat.untouchable(o)) { const d = (o.x - x) ** 2 + (o.z - z) ** 2; if (d < bd) { bd = d; best = o; } } return false; }); return best; }

  let slowAt = 0;
  function step(dt) {
    const t0 = now();
    // the hideout: whoever is inside heals 12.5% of life and mana a second
    for (const h of ctx.heroes.heroes) {
      const hd = h.hd; if (!hd.inside) continue;
      const b = W().town.buildings.get(hd.inside);
      if (!b || b.removed) { hd.inside = 0; if (!hd.vanish) h.hidden = false; continue; }
      h.hp = Math.min(h.maxHp, h.hp + h.maxHp * CA.hideoutHeal * dt); hd.mana = Math.min(hd.maxMana, hd.mana + hd.maxMana * CA.hideoutHeal * dt);
    }
    // blessings: life and mana over 5 s
    for (const h of ctx.heroes.heroes) { const f = h.regenFx; if (!f) continue; if (t0 >= f.until || h.dead) { h.regenFx = null; continue; } h.hp = Math.min(h.maxHp, h.hp + f.life * dt); h.hd.mana = Math.min(h.hd.maxMana, h.hd.mana + f.mana * dt); }
    if (t0 < slowAt) return;
    slowAt = t0 + 0.25;
    for (const b of [...W().town.buildings.values()]) {
      const k = K()[b.kind]; if (!k?.camp || b.removed) continue;
      // regeneration (the map's per building)
      if (k.regen && b.life < b.maxLife) { b.life = Math.min(b.maxLife, b.life + k.regen * 0.25); b.dirtyLife = true; }
      if (k.temple) { const p0 = Math.floor(b.power || 0); b.power = Math.min(CA.temple.maxPower, (b.power || 0) + CA.temple.regen * 0.25); if (Math.floor(b.power) !== p0) events.push({ t: 'b', b: W().record(b) }); }
      // traps: once set, the first foe within reach sets it off
      const T = k.trap;
      if (T && t0 >= (b.armedAt || 0)) {
        if (!nearestFoe(b.x, b.z, T.trigger)) continue;
        const src = byId.get(ctx.heroes.of(b.seat)?.id) || { id: -b.id, seat: b.seat, x: b.x, z: b.z };
        ctx.combat.near(b.x, b.z, Math.max(T.reach, T.farReach), o => { if (o.seat < 0 && !o.dead && !ctx.combat.untouchable(o) && !o.flying) { const d = Math.hypot(o.x - b.x, o.z - b.z); ctx.skills.spellHit(src, o, d <= T.reach ? T.dmg : T.farDmg, { atk: 'siege' }); } return false; });
        events.push({ t: 'trap', seat: b.seat, kind: b.kind, at: [r1(b.x), r1(b.z)], r: Math.max(T.reach, T.farReach) });
        W().destroy(b, { quiet: true, why: 'sprung' });
      }
    }
  }
  /** The page's numbers for one camp building (its things, power, spells ready). */
  function record(b) {
    const k = K()[b.kind]; if (!k?.camp) return null;
    return { id: b.id, kind: b.kind, inv: (b.inv || []).map(s => (s ? { ...s } : null)), power: b.power != null ? Math.floor(b.power) : null, cds: b.cds ? Object.fromEntries(Object.entries(b.cds).map(([s, t]) => [s, Math.max(0, t - now())])) : {}, armed: k.trap ? t0ok(b) : null };
  }
  const t0ok = b => now() >= (b.armedAt || 0);
  return { command, combine, pitch, slots, step, record, own, leave };
}
