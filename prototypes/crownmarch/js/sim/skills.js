// Crownmarch — the heroes' skills (R6): the seven class books with the reference map's numbers (data/heroes.json), the
// weapon skills' own spells, the hero types' tools; every cast, passive, aura, summon and lasting effect. Pure and seeded
// (the sim worker, node tests, the room server run the same code).
//
//   formula(name, L)                         the map's level formulas (L³/300 + 25L …), integer maths as the map's script
//   tierOf(sk, book)                         a skill's tier at a book level (0 = not yet)
//   spellLevel(H, id, skills)                a weapon skill's spell level (1 + skill/5, max 20; Mana Shield 1 + magic/10)
//   heroSkills(H, hd)                        → [{ id, tier, level, … }] every skill the hero has now (class book, weapon
//                                            spells, his type's tool), in book order
//   skillNumbers(H, id, hd)                  → the numbers a skill card shows (damage at his level, mana, cooldown, reach)
//   passives(H, hd)                          → { might, crit, skin, haste, evade, poison, multi, steal… } for heroNumbers
//   const SK = createSkills(ctx, H)          in the sim: cast(u, id, opts), step(dt), blow / hit hooks, record(u)
export const idiv = (a, b) => Math.trunc(a / b);
const L3 = L => L * L * L;
export const FORMULAS = {
  L3_300: L => idiv(L3(L), 300) + 25 * L,
  L3_500: L => idiv(L3(L), 500) + 25 * L,
  L3_1250: L => idiv(L3(L), 1250) + 10 * L,
  L3_1000: L => idiv(L3(L), 1000) + 10 * L,
  L3_250h: L => idiv(L3(L), 250) + 50 * L,
};
export const formula = (name, L) => (FORMULAS[name] ? FORMULAS[name](Math.max(1, L | 0)) : 0);
export function tierOf(sk, book) { if (!sk?.books) return 0; return sk.books[Math.max(1, Math.min(10, book)) - 1] || 0; }
export const bookOf = L => Math.min(10, 1 + idiv(L, 10));
/** A weapon skill's spell level from the hero's skill points (0 = not learned: the first point teaches it). */
export function spellLevel(H, id, skills) {
  const sk = H.skills[id]; if (!sk?.weapon) return 0;
  const v = skills?.[sk.weapon] || 0; if (v <= 0) return 0;
  if (id === 'manashield') return Math.min(sk.per.length, 1 + idiv(v, 10));
  return Math.min(H.spellLevelCap || 20, 1 + idiv(v, 5));
}
/** Every skill the hero has now: his class's (by book), the common one, his weapon skills' spells, his type's tool. */
export function heroSkills(H, hd) {
  const book = bookOf(hd.level), out = [];
  const cls = H.classes[hd.cls] || H.classes.warrior;
  for (const id of ['spots', ...cls.skills]) { const t = tierOf(H.skills[id], book); out.push({ id, tier: t, book: firstBook(H.skills[id]) }); }
  for (const [w, ids] of Object.entries(H.weaponSpells)) for (const id of ids) { const lv = spellLevel(H, id, hd.skills); if (lv) out.push({ id, tier: lv, weapon: w, level: lv }); }
  if (hd.type === 'general') out.push({ id: 'calltoarms', tier: 1 });
  return out;
}
/** R8: the spells cast at one foe (a Spell Shield blocks them). */
export const TARGETED = new Set(['fireball', 'goldstrike', 'souldrain', 'soulburn', 'mark', 'chain']);
const firstBook = sk => { const i = (sk?.books || []).findIndex(t => t > 0); return i < 0 ? 0 : i + 1; };
const tierVal = (sk, t) => (sk.tiers ? sk.tiers[Math.max(1, t) - 1] : null);
/** The numbers of one skill for this hero (for its card and for the cast itself). */
export function skillNumbers(H, id, hd, tier = null) {
  const sk = H.skills[id]; if (!sk) return null;
  const L = hd.level, t = tier ?? (sk.weapon ? spellLevel(H, id, hd.skills) : tierOf(sk, bookOf(L)));
  const v = t > 0 ? tierVal(sk, t) : null, o = { id, name: sk.name, kind: sk.kind, target: sk.target || null, tier: t, cd: sk.cd ?? null, range: sk.range ?? null, reach: sk.reach ?? sk.radius ?? null };
  if (sk.dmg) o.dmg = formula(sk.dmg, L);
  if (sk.heal && typeof sk.heal === 'string') o.heal = formula(sk.heal, L);
  if (Array.isArray(sk.mana)) o.mana = sk.mana[Math.max(1, t) - 1] ?? 0;
  if (sk.levels) o.v = sk.levels[Math.max(1, t) - 1];
  switch (id) {
    case 'might': case 'quickhands': case 'evasion': case 'fear': case 'souldrain': o.v = v; break;
    case 'crit': case 'trueshot': o.chance = v?.[0]; o.mult = v?.[1]; break;
    case 'skin': case 'mark': case 'tradeflow': o.v = v; break;
    case 'unholy': o.dmgUp = v?.[0]; o.armourUp = v?.[1]; break;
    case 'holylight': o.speed = v?.[0]; o.regen = v?.[1]; break;
    case 'heal': case 'soulburn': case 'chain': case 'volcano': o.v = v; break;
    case 'goldrush': if (v) { o.v = v[0]; o.targets = v[1]; o.reach = v[2]; o.mana = v[3]; o.cd = v[4]; } break;
    case 'servants': if (t) { const [life, dmg, cd, armour] = sk.units[t - 1]; Object.assign(o, { life, unitDmg: dmg, unitCd: cd, armour, count: sk.count }); } break;
    case 'manashield': o.v = sk.per[Math.max(1, t) - 1]; break;
    case 'bowmastery': o.v = sk.range * t; break;
    case 'thornring': case 'firenova': o.reach = Math.round((sk.ring.steps - 1) * sk.ring.step + sk.ring.hit); o.maxHits = ringHitsMax(sk.ring); break;
  }
  return o;
}
/** How many of a growing ring's steps pass within `hit` of a foe at distance d (the map's 36 points every 10°, read as a
 *  full circle: a foe is hit by each step whose ring runs within the hit distance of it). */
export function ringHits(ring, d) { let n = 0; for (let i = 0; i < ring.steps; i++) if (Math.abs(i * ring.step - d) <= ring.hit + 1e-3) n++; return n; }
const ringHitsMax = ring => { let m = 0; for (let d = 0; d < ring.steps * ring.step; d += 0.5) m = Math.max(m, ringHits(ring, d)); return m; };
/** The passive numbers that change his blows and the blows on him. */
export function passives(H, hd) {
  const book = bookOf(hd.level), cls = H.classes[hd.cls] || H.classes.warrior, has = id => cls.skills.includes(id) ? tierOf(H.skills[id], book) : 0;
  const P = { might: 0, crit: null, skin: 0, haste: 0, evade: 0, poison: null, multi: 0, burning: null, range: 0, manaShield: 0 };
  let t;
  if ((t = has('might'))) P.might = tierVal(H.skills.might, t);
  if ((t = has('crit'))) { const [c, m] = tierVal(H.skills.crit, t); P.crit = { chance: c, mult: m }; }
  if ((t = has('trueshot'))) { const [c, m] = tierVal(H.skills.trueshot, t); P.crit = { chance: c, mult: m }; }
  if ((t = has('skin'))) P.skin = tierVal(H.skills.skin, t);
  if ((t = has('quickhands'))) P.haste = tierVal(H.skills.quickhands, t);
  if ((t = has('evasion'))) P.evade = tierVal(H.skills.evasion, t);
  if (has('poison')) { const s = H.skills.poison; P.poison = { slow: s.slow, atk: s.slowAtk, secs: s.secs }; }
  if (has('multishot')) P.multi = H.skills.multishot.extra;
  const lb = spellLevel(H, 'burning', hd.skills); if (lb) P.burning = { dmg: H.skills.burning.levels[lb - 1], mana: H.skills.burning.mana[lb - 1] };
  const lr = spellLevel(H, 'bowmastery', hd.skills); if (lr) P.range = H.skills.bowmastery.range * lr;
  const lm = spellLevel(H, 'manashield', hd.skills); if (lm) P.manaShield = H.skills.manashield.per[lm - 1];
  return P;
}

// ------------------------------------------------------------------------------------------------ in the sim
export function createSkills(ctx, H) {
  const { units, byId, events } = ctx;
  const S = H.skills;
  const fx = [];                         // lasting effects: rings, waves, pulses, delays, storms, coin workshops
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });
  const now = () => ctx.time();
  const r1 = v => Math.round(v * 10) / 10;
  const hostile = (a, b) => (a < 0) !== (b < 0);
  const near = (x, z, r, f) => ctx.combat.near(x, z, r, f);
  const hurtable = o => !o.dead && !o.gone && !ctx.combat.untouchable(o);
  const foesNear = (u, x, z, r, ground = false) => { const out = []; near(x, z, r, o => { if (hostile(u.seat, o.seat) && hurtable(o) && !o.civil && (!ground || !o.flying)) out.push(o); return false; }); return out; };
  const friendsNear = (seat, x, z, r) => { const out = []; near(x, z, r, o => { if (!o.dead && !o.gone && o.seat >= 0 === seat >= 0 && !o.aboard && !(o.hd?.reviving)) out.push(o); return false; }); return out; };
  const fxOf = u => (u.fxs ||= {});
  /** Put a lasting state on a unit (buff, debuff): kind → { until, …values }; the stronger of two of a kind stays. */
  function setFx(u, kind, until, vals = {}) { const f = fxOf(u), o = f[kind]; if (o && o.until > now() && (o.v ?? 0) > (vals.v ?? 0)) return; f[kind] = { until, ...vals }; }
  const fxOn = (u, kind) => { const f = u.fxs?.[kind]; return f && f.until > now() ? f : null; };

  // ---------------------------------------------------------------- damage and healing done by a skill
  /** A spell's damage on a unit or a building (armour counts; spells never miss and Stone Skin does not stop them). */
  function spellHit(src, t, n, { bld = false, atk = 'magic' } = {}) {
    if (!(n > 0) || !t) return 0;
    if (!bld && !hurtable(t)) return 0;
    return ctx.combat.hit(src, t, bld, { dmg: n, atk, bonus: 0, crit: 1, by: src.id, seat: src.seat, hero: false, spell: true }, false) || 0;
  }
  function heal(t, n, { mana = 0 } = {}) {
    if (!t || t.dead || !(n > 0 || mana > 0)) return 0;
    const before = t.hp; t.hp = Math.min(t.maxHp, t.hp + n);
    if (mana && t.hd) t.hd.mana = Math.min(t.hd.maxMana, t.hd.mana + mana);
    return t.hp - before;
  }
  const buildingsNear = (seat, x, z, r) => { const out = []; if (!ctx.works) return out; for (const b of ctx.works.town.buildings.values()) { if (!hostile(seat, b.seat) || ctx.combat.buildingUntouchable(b)) continue; if ((b.x - x) ** 2 + (b.z - z) ** 2 <= r * r) out.push(b); } return out; };

  // ---------------------------------------------------------------- casting
  /** Can the hero cast this now? → null | why not (in words). */
  function refusal(u, id, opts = {}) {
    const hd = u.hd, sk = S[id];
    if (!sk) return 'No such skill.';
    const have = heroSkills(H, hd).find(s => s.id === id);
    if (!have || !have.tier) { const b = firstBook(sk); return b ? `${sk.name} comes with book level ${b} (hero level ${(b - 1) * 10}).` : `Your ${H.classes[hd.cls].name} cannot use that.`; }
    if (sk.kind === 'passive' || sk.kind === 'auto' || sk.kind === 'weapon') return `${sk.name} works by itself.`;
    if (u.dead || hd.reviving) return 'Your hero is down: he comes back in a moment.';
    if (hd.camp) return 'He is resting.';
    if (hd.inside) return 'He is inside the hideout.';
    if (u.stunUntil > now()) return 'He is stunned.';
    const left = (hd.cds?.[id] || 0) - now();
    if (left > 0) return `${sk.name} is ready in ${Math.ceil(left)} s.`;
    const n = skillNumbers(H, id, hd);
    if (n.mana && hd.mana < n.mana) return `${sk.name} needs ${Math.ceil(n.mana)} mana (he has ${Math.floor(hd.mana)}).`;
    if (sk.target === 'foe') { const t = opts.t; if (!t) return 'No foe in reach.'; if (Math.hypot(t.x - u.x, t.z - u.z) > (sk.range || 40) + (t.r || 0.5)) return `Out of reach: ${sk.name} reaches ${Math.round(sk.range)} m.`; }
    if (sk.target === 'ground' && opts.at && Math.hypot(opts.at[0] - u.x, opts.at[1] - u.z) > (sk.range || 40) + 0.5) return `Too far: ${sk.name} reaches ${Math.round(sk.range)} m.`;
    if (id === 'calltoarms' && !ctx.mercs?.of(u.seat).length) return 'You have no mercenaries to call.';
    return null;
  }
  /** The foe a foe-target skill goes for: the one asked for (if it is a foe in reach), else his own target, else the
   *  nearest foe in reach. */
  function pickFoe(u, id, want) {
    const sk = S[id], R = (sk.range || 40) + 0.5;
    const ok = o => o && !o.dead && hostile(u.seat, o.seat) && hurtable(o) && Math.hypot(o.x - u.x, o.z - u.z) <= R + (o.r || 0.5);
    if (want != null && ok(byId.get(want))) return byId.get(want);
    if (u.target != null && typeof u.target !== 'string' && ok(byId.get(u.target))) return byId.get(u.target);
    let best = null, bd = Infinity;
    near(u.x, u.z, R, o => { if (ok(o) && !o.civil) { const d = (o.x - u.x) ** 2 + (o.z - u.z) ** 2; if (d < bd) { bd = d; best = o; } } return false; });
    return best;
  }
  function pickSpot(u, id, at) {
    const sk = S[id], R = sk.range || 40;
    if (at && Number.isFinite(at[0]) && Number.isFinite(at[1])) return at;
    const t = pickFoe(u, id, null) || (() => { let b = null, bd = Infinity; near(u.x, u.z, R, o => { if (hostile(u.seat, o.seat) && hurtable(o)) { const d = (o.x - u.x) ** 2 + (o.z - u.z) ** 2; if (d < bd) { bd = d; b = o; } } return false; }); return b; })();
    return t ? [t.x, t.z] : (sk.target === 'ground' && id === 'spray' ? [u.x, u.z] : null);
  }
  /** The page's (or a bot's) cast. opts: { target (unit id), at ([x, z]) }. → { ok, reason } */
  function cast(u, id, opts = {}) {
    const hd = u.hd, sk = S[id];
    ctx.combat.index();                  // (who stands where now: a cast can come between two steps)
    let t = null, at = null;
    if (sk?.target === 'foe') t = pickFoe(u, id, opts.target);
    if (sk?.target === 'ground') { at = pickSpot(u, id, opts.at); if (!at && id !== 'clearsight') return { ok: false, reason: 'No foe in reach: tap where it should land.' }; if (!at) at = [u.x, u.z]; }
    const why = refusal(u, id, { t, at }); if (why) return { ok: false, reason: why };
    const n = skillNumbers(H, id, hd), L = hd.level;
    if (n.mana) hd.mana -= n.mana;
    hd.cds ||= {}; hd.cds[id] = now() + (n.cd || 0);
    if (hd.vanish && id !== 'vanish') endVanish(u);
    const ev = { t: 'cast', id: u.id, seat: u.seat, skill: id, tier: n.tier, at: [r1(u.x), r1(u.z)] };
    // R8: a spell cast at one foe meets its Spell Shield first (the obelisk, rebel camps and their towers): blocked, spent
    if (t && TARGETED.has(id) && ctx.powers?.blocked(t)) { ev.to = t.id; ev.tat = [r1(t.x), r1(t.z)]; ev.blocked = true; events.push(ev); return { ok: true, blocked: true }; }
    switch (id) {
      case 'spots': ev.spots = [...(ctx.mercs?.spots() || []), ...(ctx.quests?.spots(u.seat) || []), ...(ctx.happen?.spots() || [])]; break;     // R7: quests, rebel camps, the obelisk too
      case 'taunt': { let k = 0; near(u.x, u.z, sk.reach, o => { if (hostile(u.seat, o.seat) && !o.dead && !o.civil && o.dmg > 0) { ctx.combat.engage(o, u.id); k++; } return false; }); ev.n = k; ev.r = sk.reach; events.push({ t: 'taunt', id: u.id, seat: u.seat, n: k, at: ev.at, r: sk.reach }); break; }
      case 'battlecry': { for (const o of foesNear(u, u.x, u.z, sk.reach)) spellHit(u, o, n.dmg); setFx(u, 'cry', now() + sk.buff.secs, { dmg: sk.buff.dmg }); ev.r = sk.reach; break; }
      case 'thornring': case 'firenova': fx.push({ k: 'ring', by: u.id, seat: u.seat, x: u.x, z: u.z, ring: sk.ring, i: 0, next: now(), dmg: n.dmg, every: 0.1 }); ev.r = n.reach; break;
      case 'mark': { setFx(t, 'mark', now() + sk.secs, { v: n.v }); t.revealUntil = now() + sk.secs; ev.to = t.id; ev.tat = [r1(t.x), r1(t.z)]; break; }
      case 'servants': summonServants(u, n); ev.n = n.count; break;
      case 'souldrain': { const p = n.v; spellHit(u, t, t.maxHp * p, { atk: 'dread' }); if (t.hd) t.hd.mana = Math.max(0, t.hd.mana - t.hd.maxMana * p); heal(u, u.maxHp * p, { mana: hd.maxMana * p }); ev.to = t.id; ev.tat = [r1(t.x), r1(t.z)]; break; }
      case 'deathquake': fx.push({ k: 'pulse', by: u.id, seat: u.seat, x: u.x, z: u.z, r: sk.reach, left: sk.pulses, next: now(), every: sk.every, share: sk.share, bshare: sk.building }); ev.r = sk.reach; break;
      case 'vanish': hd.vanish = now() + sk.secs; u.hidden = true; u.struckAt = -1e9; for (const o of units) if (o.target === u.id && hostile(o.seat, u.seat) && o.state === 'fight') ctx.combat.endFight(o); break;
      case 'mend': ev.n = Math.round(heal(u, u.maxHp * sk.heal)); break;
      case 'holyshield': case 'spiritshield': hd.spirits = { n: sk.spirits, until: now() + sk.secs, what: sk.what, gain: sk.gain, skill: id }; ev.secs = sk.secs; break;
      case 'soulburn': setFx(t, 'burn', now() + sk.secs, { v: n.v, by: u.id, seat: u.seat, weaken: sk.weaken }); ev.to = t.id; ev.tat = [r1(t.x), r1(t.z)]; break;
      case 'lightray': fx.push({ k: 'delay', by: u.id, seat: u.seat, x: u.x, z: u.z, r: sk.reach, at: now() + sk.delay, heal: n.heal, dmg: n.dmg }); ev.r = sk.reach; ev.delay = sk.delay; break;
      case 'fireball': case 'goldstrike': { spellHit(u, t, n.dmg, { atk: id === 'fireball' ? 'magic' : 'siege' }); if (sk.stun && !t.dead) t.stunUntil = now() + sk.stun * (t.hd || t.captain ? 0.5 : 1); ev.to = t.id; ev.tat = [r1(t.x), r1(t.z)]; ev.n = n.dmg; break; }
      case 'chain': { const hits = chainTargets(u, t, sk); let d = n.v; ev.chain = []; for (const o of hits) { spellHit(u, o, d); ev.chain.push([r1(o.x), r1(o.z)]); d *= 1 - sk.less; } ev.to = t.id; break; }
      case 'volcano': case 'burnrain': fx.push({ k: 'waves', by: u.id, seat: u.seat, x: at[0], z: at[1], r: sk.radius, left: sk.waves, next: now(), every: sk.every, dmg: n.v, stun: sk.stun || 0, bshare: sk.building ?? 0.5 }); ev.tat = [r1(at[0]), r1(at[1])]; ev.r = sk.radius; ev.secs = sk.waves * sk.every; break;
      case 'spray': fx.push({ k: 'healwaves', by: u.id, seat: u.seat, x: at[0], z: at[1], r: sk.radius, left: sk.waves, next: now(), every: sk.every, heal: n.v }); ev.tat = [r1(at[0]), r1(at[1])]; ev.r = sk.radius; break;
      case 'clearsight': { for (const o of units) if (!o.dead && hostile(u.seat, o.seat) && (o.x - at[0]) ** 2 + (o.z - at[1]) ** 2 <= sk.radius ** 2) o.revealUntil = now() + sk.secs; ev.tat = [r1(at[0]), r1(at[1])]; ev.r = sk.radius; ev.secs = sk.secs; ev.foes = units.filter(o => !o.dead && hostile(u.seat, o.seat) && (o.x - at[0]) ** 2 + (o.z - at[1]) ** 2 <= sk.radius ** 2).slice(0, 60).map(o => [r1(o.x), r1(o.z)]); break; }
      case 'goldrush': { const hops = rushTargets(u, n); let h0 = n.v; ev.chain = []; for (const o of hops) { heal(o, h0); ev.chain.push([r1(o.x), r1(o.z)]); h0 *= 1 - sk.less; } break; }
      case 'coinswarm': fx.push({ k: 'coins', by: u.id, seat: u.seat, x: at[0], z: at[1], left: Math.round(sk.secs / sk.every), next: now(), every: sk.every, coin: sk.coin }); ev.tat = [r1(at[0]), r1(at[1])]; ev.secs = sk.secs; break;
      case 'calltoarms': ev.n = ctx.mercs.call(u); break;
      default: return { ok: false, reason: 'Unknown skill.' };
    }
    events.push(ev);
    return { ok: true };
  }
  function chainTargets(u, first, sk) {
    const out = [first], seen = new Set([first.id]);
    let at = first;
    while (out.length < sk.jumps) {
      let best = null, bd = sk.jumpReach * sk.jumpReach;
      near(at.x, at.z, sk.jumpReach, o => { if (!seen.has(o.id) && hostile(u.seat, o.seat) && hurtable(o) && !o.civil) { const d = (o.x - at.x) ** 2 + (o.z - at.z) ** 2; if (d < bd) { bd = d; best = o; } } return false; });
      if (!best) break;
      out.push(best); seen.add(best.id); at = best;
    }
    return out;
  }
  /** Gold Rush: the most hurt friend in reach first, then the most hurt within reach of the last, n targets in all. */
  function rushTargets(u, n) {
    const out = [], seen = new Set();
    let at = u;
    const hurt = (x, z, r) => { let best = null, bs = 1.0001; near(x, z, r, o => { if (seen.has(o.id) || o.dead || o.machine || hostile(u.seat, o.seat) || o.aboard || o.hd?.reviving) return false; const s = o.hp / o.maxHp; if (s < bs) { bs = s; best = o; } return false; }); return best; };
    for (let k = 0; k < n.targets; k++) { const o = hurt(at.x, at.z, k === 0 ? (S.goldrush.range || 66.7) : n.reach); if (!o) break; out.push(o); seen.add(o.id); at = o; }
    return out;
  }
  function summonServants(u, n) {
    const mine = units.filter(o => !o.dead && o.summonBy === u.id && o.kind === 'servant').sort((a, b) => a.id - b.id);
    const cap = S.servants.cap;
    for (let k = 0; k < n.count; k++) {
      while (mine.length >= cap) { const old = mine.shift(); ctx.combat.die(old, null, 'expired'); }
      const a = (k / n.count) * Math.PI * 2 + now();
      const id = ctx.spawn('servant', u.x + Math.cos(a) * 2.5, u.z + Math.sin(a) * 2.5, u.seat);
      const s = byId.get(id); if (!s) continue;
      s.maxHp = s.hp = n.life; s.dmg = n.unitDmg; s.cd = n.unitCd; s.armour = n.armour; s.level = n.tier; s.summonBy = u.id; s.summon = true; s.mode = 'idle';
      s.home = [s.x, s.z]; mine.push(s);
    }
  }
  function endVanish(u) { const hd = u.hd; if (!hd.vanish) return; hd.vanish = 0; u.hidden = false; events.push({ t: 'seen', id: u.id, seat: u.seat }); }

  // ---------------------------------------------------------------- hooks the fighting code calls
  /** A blow is being made: the skills' share of it (buffs, Burning Blows, Vanish's first blow, poison, Bond of Death). */
  function blow(u, b) {
    const cry = fxOn(u, 'cry'), unh = fxOn(u, 'unholy'), ench = fxOn(u, 'enchant'), horn = fxOn(u, 'horn'), weak = fxOn(u, 'burn');
    if (cry) b.bonus += cry.dmg;
    if (unh) b.bonus += unh.dmg;
    if (ench) b.bonus += ench.dmg;
    if (horn) b.bonus += horn.v;
    if (weak?.weaken) b.dmg *= 1 - weak.weaken;
    const hd = u.hd;
    if (hd) {
      const P = hd.P || {};
      if (P.burning && hd.mana >= P.burning.mana) { hd.mana -= P.burning.mana; b.dmg += P.burning.dmg; b.burn = true; }
      if (hd.vanish) { b.dmg += S.vanish.bonus; endVanish(u); }
      if (hd.unseenUntil > now()) { hd.unseenUntil = 0; u.hidden = false; }
      if (P.poison) b.poison = P.poison;
    }
    if (u.summonBy != null && fxOn(u, 'bond')) b.steal = fxOn(u, 'bond').v;
    return b;
  }
  /** A blow landed on a unit (after armour): poison, life stolen. */
  function landed(src, t, b, dealt) {
    if (b.poison && !t.dead) { t.slowUntil = now() + b.poison.secs; t.slowBy = Math.max(t.slowUntil > now() ? (t.slowBy || 0) : 0, b.poison.slow); setFx(t, 'poison', now() + b.poison.secs, { atk: b.poison.atk }); }
    if (b.steal && src && !src.dead && dealt > 0) heal(src, dealt * b.steal);
  }
  /** The armour a blow meets on t (Hunter's Mark takes off a flat amount, Shield of Fear a share). */
  function armourOf(t) {
    let a = t.armour || 0;
    const m = fxOn(t, 'mark'); if (m) a -= m.v;
    const f = fxOn(t, 'fear'); if (f && a > 0) a *= 1 - f.v;
    return Math.max(0, a);
  }
  /** Damage about to land on a hero with Mana Shield on: paid from his mana first. → what is left. */
  function shield(t, n) {
    const hd = t.hd; if (!hd?.manaShieldOn || !(hd.P?.manaShield > 0) || hd.mana <= 0) return n;
    const per = hd.P.manaShield, can = hd.mana * per, took = Math.min(n, can);
    hd.mana -= took / per;
    return n - took;
  }
  /** How much slower its blows come (Slowing Poison, the Enchanter's spell on foes). */
  const blowSlow = u => { const p = fxOn(u, 'poison'), d = fxOn(u, 'disench'); return 1 + (p?.atk || 0) + (d?.v || 0); };
  const seenBy = o => (o.revealUntil || 0) > now();

  // ---------------------------------------------------------------- every step
  let auraAt = 0, flowAt = 0, unholyAt = 0, spiritAt = 0;
  function step(dt) {
    const t0 = now();
    // lasting effects
    for (let k = fx.length - 1; k >= 0; k--) {
      const f = fx[k], src = byId.get(f.by) || { id: f.by, seat: f.seat, x: f.x, z: f.z };
      if (f.k === 'ring') {
        while (f.i < f.ring.steps && t0 >= f.next) {
          const r = f.i * f.ring.step, R = r + f.ring.hit;
          for (const o of foesNear(src, f.x, f.z, R)) { const d = Math.hypot(o.x - f.x, o.z - f.z); if (Math.abs(d - r) <= f.ring.hit) spellHit(src, o, f.dmg); }
          f.i++; f.next += f.every;
        }
        if (f.i >= f.ring.steps) fx.splice(k, 1);
      } else if (f.k === 'pulse') {
        if (t0 >= f.next) {
          for (const o of foesNear(src, f.x, f.z, f.r, true)) spellHit(src, o, o.maxHp * f.share);
          for (const b of buildingsNear(f.seat, f.x, f.z, f.r)) spellHit(src, b, b.maxLife * f.bshare, { bld: true });
          events.push({ t: 'pulse', at: [r1(f.x), r1(f.z)], r: f.r, by: f.by });
          f.left--; f.next += f.every; if (f.left <= 0) fx.splice(k, 1);
        }
      } else if (f.k === 'waves') {
        if (t0 >= f.next) {
          for (const o of foesNear(src, f.x, f.z, f.r)) { spellHit(src, o, f.dmg); if (f.stun && !o.dead) o.stunUntil = Math.max(o.stunUntil || 0, t0 + f.stun * (o.hd || o.captain ? 0.5 : 1)); }
          for (const b of buildingsNear(f.seat, f.x, f.z, f.r)) spellHit(src, b, f.dmg * f.bshare, { bld: true });
          events.push({ t: 'wave', at: [r1(f.x), r1(f.z)], r: f.r, by: f.by, left: f.left - 1 });
          f.left--; f.next += f.every; if (f.left <= 0) fx.splice(k, 1);
        }
      } else if (f.k === 'healwaves') {
        if (t0 >= f.next) { for (const o of friendsNear(f.seat, f.x, f.z, f.r)) if (!o.machine) heal(o, f.heal); f.left--; f.next += f.every; if (f.left <= 0) fx.splice(k, 1); }
      } else if (f.k === 'storm') {
        if (t0 >= f.next) { for (const o of foesNear(src, f.x, f.z, f.r)) spellHit(src, o, f.dps * f.every); f.next += f.every; }
        if (t0 >= f.until) fx.splice(k, 1);
      } else if (f.k === 'delay') {
        if (t0 >= f.at) {
          for (const o of friendsNear(f.seat, f.x, f.z, f.r)) if (!o.machine) heal(o, f.heal);
          for (const o of foesNear(src, f.x, f.z, f.r)) spellHit(src, o, f.dmg);
          events.push({ t: 'ray', at: [r1(f.x), r1(f.z)], r: f.r, by: f.by });
          fx.splice(k, 1);
        }
      } else if (f.k === 'coins') {
        if (t0 >= f.next) {
          const id = ctx.spawn('coin', f.x + (ctx.rand() - 0.5) * 3, f.z + (ctx.rand() - 0.5) * 3, f.seat);
          const c = byId.get(id); if (c) { c.coin = { ...f.coin, by: f.by }; c.until = t0 + 30; c.summonBy = f.by; c.summon = true; }
          f.left--; f.next += f.every; if (f.left <= 0) fx.splice(k, 1);
        }
      } else if (f.k === 'ward') {
        if (t0 >= f.next) { for (const o of friendsNear(f.seat, f.x, f.z, f.r)) if (!o.machine) heal(o, o.maxHp * f.heal); f.next += 1; }
        if (t0 >= f.until) fx.splice(k, 1);
      }
    }
    // coins run at the nearest foe and burst
    for (const c of units) {
      if (c.dead || !c.coin) continue;
      let best = null, bd = 40 * 40;
      near(c.x, c.z, 40, o => { if (hostile(c.seat, o.seat) && hurtable(o) && !o.flying) { const d = (o.x - c.x) ** 2 + (o.z - c.z) ** 2; if (d < bd) { bd = d; best = o; } } return false; });
      if (!best) continue;
      if (bd < 2.2 * 2.2) {
        const src = byId.get(c.coin.by) || c;
        for (const o of foesNear(c, c.x, c.z, c.coin.far)) spellHit(src, o, Math.hypot(o.x - c.x, o.z - c.z) <= c.coin.near ? c.coin.dmg : c.coin.farDmg, { atk: 'siege' });
        for (const b of buildingsNear(c.seat, c.x, c.z, c.coin.near)) spellHit(src, b, c.coin.dmg, { bld: true, atk: 'siege' });
        events.push({ t: 'burst', at: [r1(c.x), r1(c.z)], r: c.coin.far });
        ctx.combat.die(c, null, 'expired');
      } else { ctx.moveToward(c, best.x, best.z, dt); c.state = 'idle'; }
    }
    // the burning soul: damage a second
    for (const u of units) { const b = u.fxs?.burn; if (b && b.until > t0 && !u.dead) { const src = byId.get(b.by) || { id: b.by, seat: b.seat }; spellHit(src, u, b.v * dt); } }
    // heroes: spirits, Vanish ending, mana shield, unseen potions, regen of Holy Light, autocast heal
    if (t0 >= spiritAt) {
      spiritAt = t0 + 0.25;
      for (const u of ctx.heroes.heroes) {
        const hd = u.hd; if (u.dead || hd.fallen) continue;
        const sp = hd.spirits;
        if (sp) {
          if (sp.until <= t0 || sp.n <= 0) hd.spirits = null;
          else if (sp.what === 'life' && u.hp < u.maxHp * 0.5) { u.hp = Math.min(u.maxHp, u.hp + u.maxHp * sp.gain); sp.n--; events.push({ t: 'spirit', id: u.id, seat: u.seat, left: sp.n }); }
          else if (hd.mana < hd.maxMana * 0.5) { hd.mana = Math.min(hd.maxMana, hd.mana + hd.maxMana * sp.gain); sp.n--; events.push({ t: 'spirit', id: u.id, seat: u.seat, left: sp.n }); }
        }
        if (hd.vanish && t0 >= hd.vanish) endVanish(u);
        if (hd.unseenUntil && t0 >= hd.unseenUntil) { hd.unseenUntil = 0; if (!hd.vanish) u.hidden = false; }
        autoHeal(u);
      }
    }
    // auras every half second: Bond of Death, Shield of Fear, Holy Light, Unholy Strength, the horns, the Enchanter
    if (t0 >= auraAt) {
      auraAt = t0 + 0.5;
      const until = t0 + 1;
      for (const u of ctx.heroes.heroes) {
        const hd = u.hd; if (u.dead || hd.fallen || hd.reviving) continue;
        const book = bookOf(hd.level), cls = H.classes[hd.cls] || H.classes.warrior;
        const tier = id => (cls.skills.includes(id) ? tierOf(S[id], book) : 0);
        if (tier('bond')) for (const o of units) if (!o.dead && o.summonBy === u.id && o.kind === 'servant' && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 <= S.bond.reach ** 2) setFx(o, 'bond', until, { v: S.bond.steal });
        let t;
        if ((t = tier('fear'))) { const v = S.fear.tiers[t - 1]; for (const o of foesNear(u, u.x, u.z, S.fear.reach)) setFx(o, 'fear', until, { v }); }
        if ((t = tier('holylight'))) { const [sp, rg] = S.holylight.tiers[t - 1]; for (const o of ctx.heroes.heroes) if (!o.dead && o.seat >= 0 && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 <= S.holylight.reach ** 2) setFx(o, 'holy', until, { v: rg, speed: sp }); }
        // the horns in his bag: his people near (not heroes, not machines) hit harder
        const horn = ctx.items?.hornOf(hd); if (horn) for (const o of friendsNear(u.seat, u.x, u.z, horn.reach)) if (!o.hd && !o.machine && !o.civil && o.seat === u.seat) setFx(o, 'horn', until, { v: horn.dmg });
      }
      // the mercenaries' own: the Enchanter's foes slowed round him
      for (const u of units) {
        if (u.dead || !u.merc) continue;
        const K = ctx.combat.row(u.kind);
        if (K.disenchant) for (const o of foesNear(u, u.x, u.z, K.disenchant.reach)) { setFx(o, 'disench', until, { v: K.disenchant.slow }); o.slowUntil = until; o.slowBy = Math.max(o.slowBy || 0, K.disenchant.slow); }
      }
    }
    // Unholy Strength: a servant within reach without it gets it, one every 2 s (the map's autocast)
    if (t0 >= unholyAt) {
      unholyAt = t0 + 2;
      for (const u of ctx.heroes.heroes) {
        const hd = u.hd; if (u.dead || hd.fallen || hd.cls !== 'necromancer') continue;
        const t = tierOf(S.unholy, bookOf(hd.level)); if (!t) continue;
        const [d, a] = S.unholy.tiers[t - 1];
        const s = units.find(o => !o.dead && o.summonBy === u.id && o.kind === 'servant' && !fxOn(o, 'unholy') && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 <= S.unholy.reach ** 2);
        if (s) { setFx(s, 'unholy', t0 + S.unholy.secs, { dmg: d, armour: a }); events.push({ t: 'buff', id: s.id, k: 'unholy', at: [r1(s.x), r1(s.z)] }); }
      }
    }
    // Trade Flow: trade points every minute
    if (t0 >= flowAt) {
      flowAt = t0 + 60;
      if (t0 > 1) for (const u of ctx.heroes.heroes) {
        const hd = u.hd; if (hd.fallen || hd.cls !== 'trader') continue;
        const t = tierOf(S.tradeflow, bookOf(hd.level)); if (!t) continue;
        const v = S.tradeflow.tiers[t - 1], st = ctx.seats[u.seat]; if (!st) continue;
        st.tp = (st.tp || 0) + v; events.push({ t: 'tp', seat: u.seat, n: v, why: 'flow' });
      }
    }
    // servants keep near their Necromancer (a guard's leash round him)
    if ((ctx.steps() % 20) === 0) for (const s of units) {
      if (s.dead || s.kind !== 'servant' || s.state === 'fight') continue;
      const m = byId.get(s.summonBy); if (!m || m.dead) continue;
      const d2 = (s.x - m.x) ** 2 + (s.z - m.z) ** 2;
      if (d2 > 9 * 9 && (s.state !== 'move' || d2 > 40 * 40)) ctx.order([s.id], m.x + (s.id % 5 - 2) * 1.6, m.z + ((s.id >> 2) % 3 - 1) * 1.6, { mode: 'amove' });
    }
  }
  /** Heal (the Cleric's): the most hurt friend within reach, a heal every 0.5 s at most, paid in mana. */
  function autoHeal(u) {
    const hd = u.hd; if (hd.cls !== 'cleric' || u.stunUntil > now() || hd.camp || hd.inside) return;
    const t = tierOf(S.heal, bookOf(hd.level)); if (!t) return;
    if ((hd.cds?.heal || 0) > now()) return;
    const amt = S.heal.tiers[t - 1], mana = S.heal.mana[t - 1]; if (hd.mana < mana) return;
    let best = null, bs = 0.999;
    near(u.x, u.z, S.heal.range, o => { if (o.dead || o.gone || o.machine || hostile(u.seat, o.seat) || o.aboard || o.hd?.reviving || o.kind === 'coin') return false; const s = o.hp / o.maxHp; if (s < bs) { bs = s; best = o; } return false; });
    if (!best) return;
    heal(best, amt); hd.mana -= mana; (hd.cds ||= {}).heal = now() + S.heal.cd;
    events.push({ t: 'heal', id: best.id, by: u.id, n: Math.round(amt), at: [r1(best.x), r1(best.z)] });
  }
  /** The ground effects a temple or an item makes (wards, temple fire). */
  function addFx(f) { fx.push(f); }

  /** For the hero card: every skill with its numbers and how long until it is ready. */
  function record(u, full = true) {
    const hd = u.hd;
    // (the page works the numbers out itself from the same data — js/client/hero-ui.js — so the wire carries only which
    // skills, their tier and whole seconds to ready: a few bytes a second while one cools down)
    if (!full) return heroSkills(H, hd).map(s => ({ id: s.id, tier: s.tier, ready: Math.ceil(Math.max(0, (hd.cds?.[s.id] || 0) - now())), ...(s.id === 'manashield' ? { on: !!hd.manaShieldOn } : {}) }));
    return heroSkills(H, hd).map(s => ({ ...skillNumbers(H, s.id, hd, s.tier), book: s.book || 0, ready: Math.max(0, (hd.cds?.[s.id] || 0) - now()), on: s.id === 'manashield' ? !!hd.manaShieldOn : undefined }));
  }

  return { cast, refusal, blow, landed, armourOf, shield, blowSlow, seenBy, step, record, addFx, fxOn, setFx, endVanish, spellHit, heal, pickFoe,
    saveState: () => ({ fx: fx.map(f => ({ ...f })), auraAt, flowAt, unholyAt, spiritAt }),
    loadState(st) { fx.length = 0; for (const f of st?.fx || []) fx.push({ ...f }); auraAt = st?.auraAt || 0; flowAt = st?.flowAt || 0; unholyAt = st?.unholyAt || 0; spiritAt = st?.spiritAt || 0; },
  };
}
