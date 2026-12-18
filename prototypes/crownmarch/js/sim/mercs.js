// Crownmarch — mercenaries (R6): the Captain in each trader town sells the reference map's eleven to hero players; only a
// General has room for them (the map: a hero makes 15 rations and eats 15, a General eats none — so 15 rations' worth
// of mercenaries, a Night Rider 3); they grow with their General's level (the map's six level sets); every 10.5 s they
// take his pace; Call to Arms sets them down beside him (the airship's landing); when the hero player's hero dies every
// one of them — and every bone servant and summoned helper of his — dies with him (the reference's DyingHero). Pure.
//
//   const MC = createMercs(ctx, H, I)
//   MC.hire(u, kind) → null | why       MC.of(seat) → his living mercenaries      MC.call(u) → how many came
//   MC.growth(level) → { life, dmg, dmgPct, armour, haste }     MC.onHeroDeath(u)   MC.step(dt)   MC.spots()
export function mercGrowth(H, level) {
  const G = H.mercGrowth, o = { life: 0, dmg: 0, dmgPct: 0, armour: 0, haste: 0 };
  for (const s of G.sets) {
    if (level < s.from) continue;
    const n = Math.min(s.max, (Math.min(level, s.to) - s.from + 1) * s.mul);
    o.life += s.life * n; o.dmg += s.dmg * n; o.armour += s.armour * n; o.haste += s.haste * n; o.dmgPct += s.dmgPct * n;
  }
  o.haste = Math.min(G.hasteCap, o.haste);
  return o;
}
export const bandCap = (H, hd) => (hd?.type === 'general' ? H.types.general.band : 0);

export function createMercs(ctx, H, I) {
  const { units, byId, events } = ctx;
  const row = k => ctx.combat.row(k);
  const now = () => ctx.time();
  const r1 = v => Math.round(v * 10) / 10;
  const of = seat => units.filter(u => !u.dead && u.merc && u.seat === seat);
  const used = seat => of(seat).reduce((n, u) => n + (row(u.kind).supply ?? 1), 0);
  /** A mercenary's numbers from its row and its General's level. */
  function apply(u, level) {
    const K = row(u.kind), g = mercGrowth(H, level), share = u.maxHp ? u.hp / u.maxHp : 1;
    u.maxHp = K.life * (1 + g.life); u.hp = Math.max(1, u.maxHp * share);
    u.dmg = (K.dmg + g.dmg) * (1 + g.dmgPct); u.armour = (K.armour || 0) + g.armour; u.cd = K.cd / (1 + g.haste); u.regen = (K.regen || 0) * (1 + g.life);
    u.level = Math.max(1, Math.round(level / 5));
  }
  function hire(u, kind) {
    const K = row(kind), hd = u.hd;
    if (!K?.merc || !I.shops.captain.mercs.includes(kind)) return 'The Captain does not sell that.';
    if (!ctx.items.townOf(u)) return 'The Captain is in the trader towns: walk into Westford or Eastmere.';
    const cap = bandCap(H, hd);
    if (!cap) return 'Only a General leads mercenaries: any other hero eats the rations they would need.';
    if (used(u.seat) + (K.supply ?? 1) > cap) return `No room: ${used(u.seat)} of ${cap} rations used (a ${K.name} needs ${K.supply ?? 1}).`;
    const st = ctx.seats[u.seat], tp = st?.tp || 0;
    if (tp < K.price) return `A ${K.name} costs ${K.price} trade points (you have ${Math.floor(tp)}).`;
    st.tp = tp - K.price;
    const a = ctx.rand() * Math.PI * 2;
    const id = ctx.spawn(kind, u.x + Math.cos(a) * 3, u.z + Math.sin(a) * 3, u.seat);
    const m = byId.get(id); if (!m) { st.tp += K.price; return 'No room to stand there.'; }
    m.merc = true; m.hiredBy = u.id; m.mode = 'idle'; m.home = [m.x, m.z];
    apply(m, hd.level); m.hp = m.maxHp;
    events.push({ t: 'hiredMerc', seat: u.seat, id: m.id, kind, tp: st.tp, at: [r1(m.x), r1(m.z)] });
    return null;
  }
  /** Call to Arms: every mercenary of his steps out beside him. */
  function call(u) {
    const list = of(u.seat); if (!list.length) return 0;
    ctx.placeAround(list.map(m => m.id), u.x, u.z);
    events.push({ t: 'called', id: u.id, seat: u.seat, n: list.length, at: [r1(u.x), r1(u.z)] });
    return list.length;
  }
  /** The hero player's hero died (a life spent, or for good): every merc and summoned helper of his dies with him. */
  function onHeroDeath(u) {
    let n = 0;
    for (const o of units) if (!o.dead && o.seat === u.seat && (o.merc || o.summon || o.summonBy === u.id)) { ctx.combat.die(o, null, 'fallen'); n++; }
    if (n) events.push({ t: 'say', seat: u.seat, text: n === 1 ? 'Your hero fell, and the one he hired fell with him.' : `Your hero fell, and the ${n} he hired and called fell with him.`, kind: 'bad' });
    return n;
  }
  function onLevel(u) { for (const m of of(u.seat)) apply(m, u.hd.level); }
  let paceAt = 0, tauntAt = new Map();
  function step() {
    const t0 = now();
    // every 10.49 s they take their General's pace (the map's Merc_Speed)
    if (t0 >= paceAt) {
      paceAt = t0 + 10.49;
      for (const h of ctx.heroes.heroes) { if (h.dead) continue; const sp = (row(h.kind).speed || 1.25) * (h.speedMul || 1); for (const m of of(h.seat)) m.speedMul = sp / (row(m.kind).speed || 1); }
    }
    for (const m of units) {
      if (m.dead || !m.merc || m.state !== 'fight') continue;
      const K = row(m.kind);
      // the Defender: foes within 50 m turn on him (5 s apart); the Enchanter: friends within 50 m +10% damage (30 s apart)
      if (K.taunt && (tauntAt.get(m.id) || 0) <= t0) { tauntAt.set(m.id, t0 + K.taunt.cd); ctx.combat.near(m.x, m.z, K.taunt.reach, o => { if (o.seat < 0 && !o.dead && o.dmg > 0 && !o.civil) ctx.combat.engage(o, m.id); return false; }); events.push({ t: 'taunt', id: m.id, seat: m.seat, at: [r1(m.x), r1(m.z)], r: K.taunt.reach }); }
      if (K.enchant && (m.enchAt || 0) <= t0) { m.enchAt = t0 + K.enchant.cd; ctx.combat.near(m.x, m.z, K.enchant.reach, o => { if (o.seat === m.seat && !o.dead) ctx.skills.setFx(o, 'enchant', t0 + K.enchant.secs, { dmg: K.enchant.dmg }); return false; }); events.push({ t: 'buff', id: m.id, k: 'enchant', at: [r1(m.x), r1(m.z)], r: K.enchant.reach }); }
    }
  }
  /** Mark the Map: the trader towns and their Captains (rebel camps and the Black Obelisk join in R7). */
  const spots = () => ctx.M.places.towns.map(t => ({ at: t.at, kind: 'town', name: t.name }));
  return { hire, call, of, used, apply, onHeroDeath, onLevel, step, spots, cap: hd => bandCap(H, hd),
    saveState: () => ({ paceAt }), loadState(st) { paceAt = st?.paceAt || 0; } };
}
