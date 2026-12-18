// Crownmarch — the heroes' items (R6): the bag of six, the one-per-slot rule (one armour, one helm, one weapon — a wand or
// a claymore is a weapon too), what items give, shops in the trader towns paid in trade points (sold for half), potions
// and the other things a hero uses, materials dropped by kills and lying on the ground, forging and brewing (the
// reference map's recipes, data/items.json). Pure and seeded.
//
//   slotRefusal(I, bag, id)          → null | why it cannot go in this bag (no room, a second armour …)
//   bagStats(I, bag)                 → { armour, life, dmg, all, mana, manaRegen } from what is carried
//   forgeCheck(I, inv, chain)        → { ok, reason, take: [indices], from, to } the map's improve-from-the-lowest rule
//   forgeApply(I, inv, chain)        → the new piece's id (or null); the materials and the old piece are used up
//   brewCheck(I, inv, potion) / brewApply(I, inv, potion)
//   rollDrop(I, H, rand, side)       → a material id or null (creeps 40 in 175, the Keep's and the Rebels' 40 in 300)
//   const IT = createItems(ctx, H, I)   in the sim: buy, sell, use, drop, pick up, give / take, ground items, horns
export const MATERIALS = ['rock', 'wood', 'iron', 'herb', 'firestone', 'gem'];
const count = (inv, id) => inv.reduce((n, s) => n + (s?.id === id ? 1 : 0), 0);
const free = bag => bag.findIndex(s => !s);

/** Can this item go into this bag? (room, and the map's one armour / one helm / one weapon) */
export function slotRefusal(I, bag, id, { ignore = -1 } = {}) {
  const it = I.items[id]; if (!it) return 'No such thing.';
  if (it.slot) {
    const had = bag.findIndex((s, k) => k !== ignore && s && I.items[s.id]?.slot === it.slot);
    if (had >= 0) return it.slot === 'armour' ? 'He already wears armour: only one at a time.' : it.slot === 'helm' ? 'He already wears a helm: only one at a time.' : `He already carries a weapon (${I.items[bag[had].id].name}): only one at a time.`;
  }
  if (free(bag) < 0 && ignore < 0) return 'His bag is full (6 things).';
  return null;
}
/** What the carried things give (gear in its slot, materials' small bonuses, a wand's mana). */
export function bagStats(I, bag) {
  const o = { armour: 0, life: 0, dmg: 0, all: 0, mana: 0, manaRegen: 0, seeHidden: 0 };
  for (const s of bag) { if (!s) continue; const st = I.items[s.id]?.stats; if (!st) continue; for (const k of Object.keys(o)) if (st[k]) o[k] = k === 'seeHidden' ? Math.max(o[k], st[k]) : o[k] + st[k]; }
  return o;
}
/** The map's forging rule: the chain's lowest piece in the forge is improved (or, with none, the basic piece made), if
 *  every material is there. Nothing is used up on a refusal. */
export function forgeCheck(I, inv, chain) {
  const C = I.forging.chains[chain]; if (!C) return { ok: false, reason: 'Nothing to forge.' };
  const pieces = inv.map((s, k) => ({ s, k })).filter(p => p.s && I.items[p.s.id]?.chain === chain).sort((a, b) => I.items[a.s.id].step - I.items[b.s.id].step);
  const low = pieces[0] || null, step = low ? I.items[low.s.id].step : -1;
  if (step >= C.steps) return { ok: false, reason: `${I.items[low.s.id].name} is the best there is.`, from: low.s.id };
  const need = step < 0 ? C.basic : C.step, to = `${chain}${step + 1}`;
  const take = low ? [low.k] : [], short = [];
  const used = new Set(take);
  for (const [mat, n] of Object.entries(need)) {
    let got = 0;
    inv.forEach((s, k) => { if (got < n && s && s.id === mat && !used.has(k)) { used.add(k); take.push(k); got++; } });
    if (got < n) short.push(`${n - got} ${I.items[mat]?.name.toLowerCase() || mat}`);
  }
  if (short.length) return { ok: false, reason: `Missing in the forge: ${short.join(', ')}.`, need, from: low?.s.id || null, to };
  return { ok: true, take, need, from: low?.s.id || null, to };
}
export function forgeApply(I, inv, chain) {
  const r = forgeCheck(I, inv, chain); if (!r.ok) return null;
  for (const k of r.take) inv[k] = null;
  inv[r.take[0]] = { id: r.to, charges: null };
  return r.to;
}
export function brewCheck(I, inv, potion) {
  const n = I.brewing.recipes[potion]; if (!n) return { ok: false, reason: 'That cannot be brewed.' };
  const herbs = count(inv, 'herb');
  if (herbs < n) return { ok: false, reason: `Needs ${n} ${n === 1 ? 'herb' : 'herbs'} in the library (${herbs} there).`, need: n };
  return { ok: true, need: n };
}
export function brewApply(I, inv, potion) {
  const r = brewCheck(I, inv, potion); if (!r.ok) return null;
  let left = r.need, at = -1;
  inv.forEach((s, k) => { if (left > 0 && s?.id === 'herb') { inv[k] = null; left--; if (at < 0) at = k; } });
  inv[at] = { id: potion, charges: I.items[potion].charges ?? 1 };
  return potion;
}
/** A kill's material (the map: roll 1–175 for creeps, 1–300 for the Keep and the Rebels; 1–10 rock … 38–40 gem). */
export function rollDrop(H, rand, side) {
  const D = H.drops, top = side === 'creeps' ? D.creeps : D.foes;
  const roll = 1 + Math.floor(rand() * top);
  for (const [upTo, id] of D.table) if (roll <= upTo) return id;
  return null;
}

// ------------------------------------------------------------------------------------------------ in the sim
export function createItems(ctx, H, I) {
  const { units, byId, events } = ctx;
  const ground = [];                   // { gid, id, charges, x, z, at }
  let nextG = 1;
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });
  const now = () => ctx.time();
  const r1 = v => Math.round(v * 10) / 10;
  const N = (n, w) => `${n} ${n === 1 ? w : w + 's'}`;
  const bagOf = hd => (hd.bag ||= Array(H.bag).fill(null));
  const changed = u => { ctx.heroes.apply(u); events.push({ t: 'bag', id: u.id, seat: u.seat, bag: u.hd.bag.map(s => (s ? { ...s } : null)), tp: Math.floor(ctx.seats[u.seat]?.tp || 0) }); };
  /** The trader town the hero stands in (shops are there), or null. */
  function townOf(u) { for (const t of ctx.M.places.towns) if (Math.hypot(u.x - t.at[0], u.z - t.at[1]) <= H.near.shop) return t; return null; }

  function add(u, id, charges = null) {
    const bag = bagOf(u.hd), why = slotRefusal(I, bag, id); if (why) return why;
    bag[free(bag)] = { id, charges: charges ?? I.items[id].charges ?? null };
    changed(u); return null;
  }
  // ---------------------------------------------------------------- buying and selling (trade points)
  function buy(u, shop, id) {
    const S = I.shops[shop]; if (!S) return 'No such shop.';
    if (!townOf(u)) return 'Shops are in the trader towns: walk into Westford or Eastmere.';
    if (!S.sells?.includes(id)) return `The ${S.name} does not sell that.`;
    const it = I.items[id], st = ctx.seats[u.seat], tp = st?.tp || 0;
    if (tp < it.price) return `${it.name} costs ${it.price.toLocaleString('en-GB')} trade points (you have ${Math.floor(tp).toLocaleString('en-GB')}).`;
    const why = slotRefusal(I, bagOf(u.hd), id); if (why) return why;
    st.tp = tp - it.price;
    add(u, id);
    events.push({ t: 'bought', seat: u.seat, id: u.id, item: id, price: it.price, tp: st.tp });
    return null;
  }
  function sell(u, slot) {
    const bag = bagOf(u.hd), s = bag[slot]; if (!s) return 'Nothing there.';
    if (!townOf(u)) return 'Sell in a trader town: walk into Westford or Eastmere.';
    const it = I.items[s.id]; if (it.noSell) return `${it.name} cannot be sold.`;
    const st = ctx.seats[u.seat], got = Math.floor(it.price / 2);
    bag[slot] = null; st.tp = (st.tp || 0) + got;
    changed(u);
    events.push({ t: 'sold', seat: u.seat, id: u.id, item: s.id, tp: st.tp, got });
    return null;
  }
  // ---------------------------------------------------------------- using things
  function use(u, slot, opts = {}) {
    const hd = u.hd, bag = bagOf(hd), s = bag[slot]; if (!s) return 'Nothing there.';
    const it = I.items[s.id];
    if (u.dead || hd.reviving) return 'Your hero is down.';
    if (it.group === 'kit') return ctx.camp ? ctx.camp.pitch(u, slot) : 'He cannot build.';
    if (s.id === 'rock') return throwRock(u, opts);
    const U = it.use; if (!U) return it.group === 'material' ? `${it.name} is for forging or building.` : `${it.name} works while he carries it.`;
    if (U.heal) { if (u.hp >= u.maxHp) return 'He is not hurt.'; u.hp = Math.min(u.maxHp, u.hp + u.maxHp * U.heal); }
    if (U.mana) { if (hd.mana >= hd.maxMana) return 'His mana is full.'; hd.mana = Math.min(hd.maxMana, hd.mana + hd.maxMana * U.mana); }
    if (U.unseen) { hd.unseenUntil = now() + U.unseen; u.hidden = true; u.struckAt = -1e9; for (const o of units) if (o.target === u.id && o.seat < 0 && o.state === 'fight') ctx.combat.endFight(o); }
    if (U.speed) { hd.fastUntil = now() + U.secs; hd.fast = U.speed; }
    if (U.life) { hd.lives += U.life; }
    if (U.attr) { hd[U.attr] += U.n; hd.gifts = hd.gifts || {}; hd.gifts[U.attr] = (hd.gifts[U.attr] || 0) + U.n; }
    if (U.levels) { const need = ctx.heroes.xpToNext(hd.level) - hd.xp; ctx.heroes.give(u, Math.max(1, need)); }
    if (U.ward) { const sp = ctx.spawn('ward', u.x + 1.5, u.z + 1.5, u.seat); const w = byId.get(sp); if (w) { w.until = now() + U.ward.secs; w.summon = true; w.summonBy = u.id; } ctx.skills.addFx({ k: 'ward', by: u.id, seat: u.seat, x: u.x + 1.5, z: u.z + 1.5, r: U.ward.reach, heal: U.ward.heal, next: now(), until: now() + U.ward.secs, ward: sp }); }
    if (U.renew) { for (const o of units) if (!o.dead && o.seat >= 0 && !o.machine && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 <= U.renew.reach ** 2) o.hp = Math.min(o.maxHp, o.hp + o.maxHp * U.renew.heal); }
    if (U.call) { if (!ctx.mercs?.of(u.seat).length) return 'You have no mercenaries to call.'; ctx.mercs.call(u); }
    if (s.charges != null) { s.charges--; if (s.charges <= 0) bag[slot] = null; }
    changed(u);
    events.push({ t: 'used', id: u.id, seat: u.seat, item: s.id, at: [r1(u.x), r1(u.z)] });
    return null;
  }
  /** A rock in the bag: thrown at a foe within 40 m for 100 damage (the item's own ability; it comes back). */
  function throwRock(u, opts) {
    const hd = u.hd;
    if ((hd.cds?.rock || 0) > now()) return `Ready in ${Math.ceil(hd.cds.rock - now())} s.`;
    const t = ctx.skills.pickFoe(u, 'fireball', opts.target); if (!t) return 'No foe within 40 m.';
    ctx.skills.spellHit(u, t, I.items.rock.stats.throwRock, { atk: 'siege' });
    (hd.cds ||= {}).rock = now() + 10;
    events.push({ t: 'shot', k: 'stone', a: [r1(u.x), r1(u.z)], b: [r1(t.x), r1(t.z)], fly: 0.4, to: t.id, from: u.id });
    return null;
  }
  // ---------------------------------------------------------------- the ground: drops and things put down
  function dropAt(id, x, z, charges = null) {
    if (ground.length >= H.drops.max) { const k = Math.max(0, ground.findIndex(o => !I.items[o.id]?.quest)); const [o] = ground.splice(k, 1); events.push({ t: 'item-', gid: o.gid }); }
    const g = { gid: nextG++, id, charges: charges ?? I.items[id]?.charges ?? null, x: r1(x), z: r1(z), at: now() };
    ground.push(g); events.push({ t: 'item+', g: { ...g } });
    return g;
  }
  function drop(u, slot) {
    const bag = bagOf(u.hd), s = bag[slot]; if (!s) return 'Nothing there.';
    if (I.items[s.id].noSell) return `${I.items[s.id].name} stays with him.`;
    bag[slot] = null; changed(u);
    const g = dropAt(s.id, u.x + 1.2, u.z + 0.6, s.charges); g.from = u.seat; g.at = now() + 3;     // (not picked straight back up)
    return null;
  }
  /** A foe died: its material (if the roll gives one) lies where it fell. */
  function onDeath(u, by, why) {
    if (why !== 'killed' || !by || (by.seat ?? -1) < 0 || u.seat >= 0 || u.summon) return;
    const id = rollDrop(H, ctx.rand, u.seat === -3 ? 'creeps' : 'foes');
    if (id) dropAt(id, u.x, u.z);
  }
  // ---------------------------------------------------------------- building inventories (forge, library, crate, tower, temple)
  const invOf = b => (b.inv ||= Array(ctx.camp?.slots(b) || 0).fill(null));
  function put(u, slot, b) {
    const bag = bagOf(u.hd), s = bag[slot]; if (!s) return 'Nothing there.';
    if (I.items[s.id].noSell) return `${I.items[s.id].name} stays with him.`;
    const inv = invOf(b), k = free(inv); if (k < 0) return 'It is full.';
    inv[k] = s; bag[slot] = null; changed(u); events.push({ t: 'inv', b: b.id, seat: b.seat }); events.push({ t: 'b', b: ctx.works.record(b) });
    return null;
  }
  function take(u, b, k) {
    const inv = invOf(b), s = inv[k]; if (!s) return 'Nothing there.';
    const why = slotRefusal(I, bagOf(u.hd), s.id); if (why) return why;
    inv[k] = null; add(u, s.id, s.charges); events.push({ t: 'inv', b: b.id, seat: b.seat }); events.push({ t: 'b', b: ctx.works.record(b) });
    return null;
  }
  /** The best horn in the bag (its aura). */
  function hornOf(hd) { let best = null; for (const s of hd.bag || []) { const a = s && I.items[s.id]?.aura; if (a && (!best || a.dmg > best.dmg)) best = a; } return best; }

  function step() {
    const t0 = now();
    // ground items: picked up by a hero walking over them (room in his bag), gone after a while
    for (let k = ground.length - 1; k >= 0; k--) {
      const g = ground[k];
      if (t0 - g.at > H.drops.lie && !I.items[g.id]?.quest) { ground.splice(k, 1); events.push({ t: 'item-', gid: g.gid }); continue; }     // (R7: a quest's potion lies until taken, as the map's)
      if (t0 < g.at) continue;
      for (const h of ctx.heroes.heroes) {
        if (h.dead || h.hd.fallen || h.hd.reviving || h.hd.inside) continue;
        const pr = I.items[g.id]?.quest ? 4.5 : H.drops.pick;          // (R7: a quest's potion: a walk to its 4 m cell picks it up)
        if ((h.x - g.x) ** 2 + (h.z - g.z) ** 2 > pr * pr) continue;
        if (slotRefusal(I, bagOf(h.hd), g.id)) continue;
        ground.splice(k, 1); add(h, g.id, g.charges);
        events.push({ t: 'item-', gid: g.gid, by: h.id, seat: h.seat, item: g.id });
        break;
      }
    }
  }
  return { buy, sell, use, drop, dropAt, put, take, add, townOf, hornOf, invOf, onDeath, step, ground, bagOf,
    saveState: () => ({ ground: ground.map(g => ({ ...g })), nextG }),
    loadState(st) { ground.length = 0; for (const g of st?.ground || []) ground.push({ ...g }); nextG = st?.nextG || 1; },
  };
}
