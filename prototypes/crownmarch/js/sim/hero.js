// Crownmarch — the heroes (R3: the Warrior; R6: all seven classes, the three hero types, items, the Builder's camp, the
// General's mercenaries). The reference's blank class hero: no attributes of his own, one point a level into eight
// weapon skills, each point worth (skill/5 + 1) × the skill's multipliers; strength, agility and intellect turned into
// life, damage, armour, speed of blows and mana by the reference's constants (his class's main attribute gives the
// damage: +3 a point); the class book a level every 10 hero levels; ten lives, a revive at a waystone, a camp to rest in.
// XP per level is ours (G1). Pure and seeded.
//
//   xpToNext(L)                       XP from level L to L + 1 (ours: 3 × a quest's XP at L; less below level 10, R12)
//   pointGain(skill, row)             { str, agi, int } one point gives at that skill level (after the +1)
//   heroNumbers(hd, rules, H, I)      life, damage, armour, blow seconds, mana, reach from attributes, book and bag
//   bookLevel(L)                      1 + ⌊L/10⌋, max 10
//   const HS = createHeroes(ctx, rules, H, I)   in the sim: spawn, XP sharing, level-ups, points, revive, camp, every
//                                     hero order (skills, items, shops, camp, mercenaries)
import { passives, createSkills } from './skills.js';
import { createItems, bagStats } from './items.js';
import { createCamp } from './camp.js';
import { createMercs } from './mercs.js';

export const idiv = (a, b) => Math.trunc(a / b);
/** The reference's quest reward at hero level L (⌊3L²/2⌋ + 100 + 15L). */
export const questXp = L => idiv(3 * L * L, 2) + 100 + 15 * L;
/** Ours (G1, PLAN): a level costs three quests' worth at that level. R12 (the pacing bot, docs/feel-log.md): the first nine
 *  levels cost less — 46 % of that at level 1, 6 % more each level, the full price from level 10 — a hero nobody pays took
 *  12 minutes to reach level 2 (16 kills of the creeps the clock makes then). */
export const xpToNext = L => Math.round(3 * questXp(L) * Math.min(1, 0.4 + 0.06 * L));
export const bookLevel = L => Math.min(10, 1 + idiv(L, 10));
/** The stats one point gives once the skill has reached `skill` (the reference: (skill/5 + 1) × each multiplier). */
export function pointGain(skill, mult) { const k = idiv(skill, 5) + 1; return { str: k * (mult.str || 0), agi: k * (mult.agi || 0), int: k * (mult.int || 0) }; }

/** A fresh hero's record (level 1, one point to spend, ten lives; his type's item in his bag). */
export function newHero(rules, cls = 'warrior', time = 0, type = null, H = null) {
  const R = rules.hero, skills = Object.fromEntries(Object.keys(R.skills).map(k => [k, 0]));
  const bag = Array(H?.bag || 6).fill(null);
  const item = type && H?.types[type]?.item; if (item) bag[0] = { id: item, charges: null };
  return { kind: cls, cls, type, level: 1, xp: 0, points: 1, skills, str: 0, agi: 0, int: 0, lives: R.lives, fallen: false, safeUntil: time + 30, camp: null, tauntAt: -1e9, mana: R.baseMana, kills: 0, bag, cds: {} };
}
/** Spend one point into a skill. → null (done) | why not. */
export function spendPoint(hd, skill, rules) {
  const R = rules.hero, row = R.skills[skill];
  if (!row) return 'No such skill.';
  if (hd.points <= 0) return 'No points to spend: one comes with every level.';
  if (hd.skills[skill] >= R.skillCap) return `${row.name} is at its best (${R.skillCap}).`;
  hd.points--; hd.skills[skill]++;
  const g = pointGain(hd.skills[skill], row);
  hd.str += g.str; hd.agi += g.agi; hd.int += g.int;
  return null;
}
/** Life, damage, armour, blow seconds, mana and reach from the attributes, the class book and the bag. */
export function heroNumbers(hd, rules, H = null, I = null) {
  const R = rules.hero, cls = H?.classes[hd.cls || 'warrior'];
  const it = I ? bagStats(I, hd.bag || []) : { armour: 0, life: 0, dmg: 0, all: 0, mana: 0, manaRegen: 0, seeHidden: 0 };
  const str = hd.str + it.all, agi = hd.agi + it.all, int = hd.int + it.all;
  const P = H ? passives(H, hd) : legacyPassives(rules, hd);
  const prim = cls ? { str, agi, int }[cls.primary] : str, per = H ? H.primaryDmg : R.strDmg;
  return {
    life: R.baseLife + R.strLife * str + it.life, dmg: R.baseDmg + per * prim + it.dmg, armour: R.agiArmour * agi + it.armour,
    // (blows at most 5× as fast: the engine's +400% cap on attack speed — the map leaves agility uncapped)
    cd: R.cd / Math.min(R.hasteCap ?? 5, (1 + R.agiSpeed * agi) * (1 + P.haste)), mana: R.baseMana + R.intMana * int + it.mana, manaRegen: it.manaRegen,
    regen: R.regen + (R.strRegen || 0) * str, range: (cls?.range ?? R.range) + P.range, str, agi, int,
    might: P.might, crit: P.crit, skin: P.skin, evade: P.evade, book: bookLevel(hd.level), P, seeHidden: it.seeHidden,
  };
}
/** (R3's Warrior numbers when the R6 data is not given — old tests) */
function legacyPassives(rules, hd) {
  const W = rules.warrior.books, B = W[Math.min(bookLevel(hd.level), W.length) - 1];
  return { might: B.might, crit: B.crit, skin: B.skin, haste: 0, evade: 0, poison: null, multi: 0, burning: null, range: 0, manaShield: 0 };
}
/** Apply the numbers to the hero's unit (keeps the share of life it had). */
export function applyHero(u, rules, H = null, I = null) {
  const n = heroNumbers(u.hd, rules, H, I), share = u.maxHp ? u.hp / u.maxHp : 1;
  u.maxHp = n.life; u.hp = Math.max(1, Math.min(n.life, n.life * share)); u.dmg = n.dmg; u.armour = n.armour; u.cd = n.cd;
  u.hd.maxMana = n.mana; u.hd.mana = Math.min(u.hd.mana ?? n.mana, n.mana); u.hd.manaRegen = n.manaRegen;
  u.hd.intAll = n.int; u.hd.might = n.might; u.hd.crit = n.crit; u.hd.skin = n.skin; u.hd.book = n.book; u.hd.P = n.P;
  const cls = H?.classes[u.hd.cls || 'warrior'];
  u.armourType = 'hero'; u.atk = cls?.atk || 'blade'; u.range = n.range; u.regen = n.regen; u.level = u.hd.level; u.evade = n.evade;
  u.missile = cls?.missile || null; u.seeHidden = n.seeHidden || 0;
  u.reach = Math.max(25, u.range + 5);
  return n;
}
/** Add XP; → how many levels came. */
export function addXp(hd, n, maxLevel = 800) {
  hd.xp += n; let up = 0;
  while (hd.level < maxLevel && hd.xp >= xpToNext(hd.level)) { hd.xp -= xpToNext(hd.level); hd.level++; hd.points++; up++; }
  return up;
}
/** Camp rest seconds (the reference): 1 + (100 − life %)/5 + (100 − mana %)/5. */
export const campSecs = (lifePct, manaPct) => 1 + (100 - lifePct) / 5 + (100 - manaPct) / 5;

export function createHeroes(ctx, rules, H = null, I = null) {
  const { units, byId, events, grid } = ctx;
  const R = rules.hero;
  const heroes = [];
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });
  const apply = u => applyHero(u, rules, H, I);
  const className = u => H?.classes[u.hd.cls]?.name || 'hero';
  const HS = { heroes, apply, xpToNext };
  ctx.heroes = HS;
  // R6: the skills, items, the Builder's camp and the mercenaries live beside the heroes
  const skills = H ? createSkills(ctx, H) : null;
  const items = H && I ? createItems(ctx, H, I) : null;
  const camp = H && I ? createCamp(ctx, H, I) : null;
  const mercs = H && I ? createMercs(ctx, H, I) : null;
  Object.assign(ctx, { skills, items, camp, mercs });

  function spawnHero(seat, cls = 'warrior', at = null, type = null) {
    if (H && !H.classes[cls]) cls = 'warrior';
    if (H && type && !H.types[type]) type = null;
    const p = at || ctx.M.places.crossing.at;
    const id = ctx.spawn(cls, p[0], p[1], seat);
    const u = byId.get(id);
    u.hd = newHero(rules, cls, ctx.time(), H ? type : null, H);
    apply(u); u.hp = u.maxHp;
    heroes.push(u);
    events.push({ t: 'hero', id, seat, kind: cls, type });
    return u;
  }
  /** XP from a kill: shared among the players' heroes within reach of the victim (none near: nobody gets it); a
   *  Freelancer gets his share × 1.75 (the map). */
  function shareXp(victim, xp, bySeat) {
    if (!(xp > 0)) return;
    const R2 = rules.xp.share ** 2;
    const near = heroes.filter(h => !h.dead && !h.hd.fallen && !h.hd.reviving && h.seat >= 0 && (h.x - victim.x) ** 2 + (h.z - victim.z) ** 2 <= R2);
    if (!near.length) return;
    const each = xp / near.length;
    for (const h of near) give(h, each * (H && h.hd.type === 'freelancer' ? H.types.freelancer.xp : 1));
  }
  function give(h, n) {
    const up = addXp(h.hd, n, R.maxLevel);
    if (up) {
      const was = h.hd.book;
      apply(h); h.hp = h.maxHp;               // a level up heals (ours: the reference's engine refill)
      events.push({ t: 'levelup', id: h.id, seat: h.seat, level: h.hd.level, points: h.hd.points, book: h.hd.book, at: [h.x, h.z] });
      if (h.hd.book !== was) events.push({ t: 'book', id: h.id, seat: h.seat, book: h.hd.book, cls: h.hd.cls });
      mercs?.onLevel(h);
    }
  }
  /** A hero's death: a life is spent and he comes back at the nearest waystone 2 s later, safe for 15 s. Every
   *  mercenary and summoned helper of his dies with him (the reference). → true (handled: do not kill him) | false. */
  function onDeath(u, by) {
    const hd = u.hd;
    if (hd.inside) camp?.leave(u);
    mercs?.onHeroDeath(u);
    hd.spirits = null; hd.vanish = 0; u.hidden = false; hd.manaShieldOn = hd.manaShieldOn && !!hd.P?.manaShield;
    if (hd.lives <= 0) { hd.fallen = true; events.push({ t: 'heroFallen', id: u.id, seat: u.seat }); say(u.seat, 'Your hero has fallen for good.', 'bad'); return false; }
    hd.lives--; hd.reviving = ctx.time() + R.reviveAfter; hd.camp = null;
    u.state = 'idle'; u.target = null; u.order = 0; u.hp = 0; u.diedAt = [u.x, u.z];
    ctx.setAct(u, 5);
    events.push({ t: 'heroDown', id: u.id, seat: u.seat, lives: hd.lives, at: [u.x, u.z], cls: hd.cls });
    say(u.seat, `Your ${className(u)} is down: ${hd.lives === 1 ? 'one life' : hd.lives + ' lives'} left. He comes back at a waystone.`, 'bad', [u.x, u.z]);
    return true;
  }
  function revive(u) {
    const hd = u.hd; hd.reviving = 0;
    const ws = ctx.M.places.waystones;
    let best = ws[0], bd = Infinity;
    for (const w of ws) { const d = (w.at[0] - u.x) ** 2 + (w.at[1] - u.z) ** 2; if (d < bd) { bd = d; best = w; } }
    let c = grid.nearestWalkable(grid.cellAt(best.at[0] + 4, best.at[1] + 4), 12);
    const [x, z] = grid.centre(c);
    u.x = u.px = x; u.z = u.pz = z; u.hp = u.maxHp; hd.mana = hd.maxMana; hd.safeUntil = ctx.time() + R.safeFor;
    u.state = 'idle'; u.slot = { x, z }; u.settled = true; ctx.setAct(u, 0);
    events.push({ t: 'revived', id: u.id, seat: u.seat, at: [x, z], lives: hd.lives });
  }
  const ok = (why, extra = {}) => (why ? { ok: false, reason: why } : { ok: true, ...extra });
  /** The page's hero orders. */
  function command(seat, m) {
    const u = heroes.find(h => h.seat === seat && (m.id == null || h.id === m.id));
    if (!u) return { ok: false, reason: 'You have no hero.' };
    const hd = u.hd;
    if (hd.fallen) return { ok: false, reason: 'Your hero has fallen.' };
    // R7: take a quest (walk to its giver), hand a quest's item to a Captain (js/sim/quests.js)
    if (m.t === 'quest' || m.t === 'handin') return ctx.quests ? ctx.quests.command(seat, m) : { ok: false, reason: 'No quests here.' };
    if (m.t === 'spend') {
      const why = spendPoint(hd, m.skill, rules); if (why) return { ok: false, reason: why };
      const P0 = hd.P?.manaShield;
      apply(u);
      if (!P0 && hd.P?.manaShield) hd.manaShieldOn = true;          // the map: the first Magic point turns Mana Shield on
      events.push({ t: 'spent', id: u.id, seat, skill: m.skill, value: hd.skills[m.skill] });
      return { ok: true };
    }
    // R6: a hero from an older game (or a fresh solo hero) chooses his class / way once
    if (m.t === 'type') {
      if (!H) return ok('No hero types here.');
      if (hd.type) return ok(`He is a ${H.types[hd.type].name} already.`);
      if (!H.types[m.type]) return ok('No such way.');
      hd.type = m.type; const item = H.types[m.type].item;
      if (item) { const k = hd.bag.findIndex(s => !s); if (k >= 0) hd.bag[k] = { id: item, charges: null }; else { items.dropAt(hd.bag[5].id, u.x + 1, u.z, hd.bag[5].charges); hd.bag[5] = { id: item, charges: null }; } }
      apply(u); events.push({ t: 'heroType', id: u.id, seat, type: m.type }); events.push({ t: 'bag', id: u.id, seat, bag: hd.bag.map(s => (s ? { ...s } : null)) });
      return ok(null);
    }
    // things that work while he is down or resting: the bag's shop dealings need him in a town (checked there)
    if (m.t === 'sell') return ok(items ? items.sell(u, m.slot | 0) : 'No items here.');
    if (m.t === 'toggle') {
      if (m.skill !== 'manashield' || !hd.P?.manaShield) return ok('Nothing to turn on.');
      hd.manaShieldOn = !hd.manaShieldOn; events.push({ t: 'toggled', id: u.id, seat, skill: 'manashield', on: hd.manaShieldOn });
      return ok(null, { on: hd.manaShieldOn });
    }
    if (u.dead || hd.reviving) return { ok: false, reason: 'Your hero is down: he comes back in a moment.' };
    if (m.t === 'camp') {
      if (hd.camp) return { ok: false, reason: 'He is already resting.' };
      if (hd.inside) return { ok: false, reason: 'He is resting in the hideout.' };
      let foe = false;
      ctx.combat.near(u.x, u.z, R.campSafe, o => { if (o.seat < 0 && !o.dead) { foe = true; return true; } return false; });
      if (foe) return { ok: false, reason: 'Not safe to set up a camp: enemies within 50 m.' };
      const secs = campSecs(100 * u.hp / u.maxHp, 100 * (hd.mana / Math.max(1, hd.maxMana)));
      hd.camp = { until: ctx.time() + secs, secs };
      u.state = 'idle'; u.target = null; u.order = 0; u.slot = { x: u.x, z: u.z }; ctx.setAct(u, 0);
      events.push({ t: 'camp', id: u.id, seat, secs: Math.round(secs * 10) / 10, at: [u.x, u.z] });
      return { ok: true, secs };
    }
    if (m.t === 'taunt' && !skills) {
      const T = rules.warrior.taunt, left = hd.tauntAt + T.cd - ctx.time();
      if (left > 0) return { ok: false, reason: `Taunt is ready in ${Math.ceil(left)} s.` };
      if (hd.camp) return { ok: false, reason: 'He is resting.' };
      hd.tauntAt = ctx.time();
      let n = 0;
      ctx.combat.near(u.x, u.z, T.reach, o => { if (o.seat < 0 && !o.dead && !o.civil && o.dmg > 0) { ctx.combat.engage(o, u.id); n++; } return false; });
      events.push({ t: 'taunt', id: u.id, seat, n, at: [u.x, u.z], r: T.reach });
      return { ok: true, n };
    }
    if (!skills) return { ok: false, reason: 'Unknown order.' };
    switch (m.t) {
      case 'taunt': { const r = skills.cast(u, 'taunt', {}); if (r.ok) hd.tauntAt = ctx.time(); return r; }
      case 'cast': return skills.cast(u, m.skill, { target: m.target, at: Array.isArray(m.at) ? m.at : null });
      case 'buy': return ok(items.buy(u, m.shop, m.item));
      case 'use': return ok(items.use(u, m.slot | 0, { target: m.target }));
      case 'drop': return ok(items.drop(u, m.slot | 0));
      case 'put': { const b = ctx.works?.town.buildings.get(m.b); if (!b || b.seat !== seat || !camp.slots(b)) return ok('That holds nothing of yours.'); if (!nearB(u, b)) return ok('Walk your hero to it (within 12 m).'); return ok(items.put(u, m.slot | 0, b)); }
      case 'take': { const b = ctx.works?.town.buildings.get(m.b); if (!b || b.seat !== seat || !camp.slots(b)) return ok('That holds nothing of yours.'); if (!nearB(u, b)) return ok('Walk your hero to it (within 12 m).'); return ok(items.take(u, b, m.k | 0)); }
      case 'hire': return ok(mercs.hire(u, m.kind));
      case 'combine': case 'pitch': case 'enter': case 'leave': case 'travel': case 'forge': case 'brew': case 'sacrifice': case 'gift': case 'temple': case 'up':
        return camp.command(u, m);
    }
    return { ok: false, reason: 'Unknown order.' };
  }
  const nearB = (u, b) => { const hx = Math.max(0, Math.abs(u.x - b.x) - b.w * 2), hz = Math.max(0, Math.abs(u.z - b.z) - b.d * 2); return hx * hx + hz * hz <= (H?.near.building || 12) ** 2; };
  function step(dt) {
    const now = ctx.time();
    for (const u of heroes) {
      const hd = u.hd;
      if (hd.reviving && now >= hd.reviving) revive(u);
      if (hd.camp) {
        // resting: he cannot be hit (the reference pauses him); full life and mana at the end
        if (now >= hd.camp.until) { u.hp = u.maxHp; hd.mana = hd.maxMana; hd.camp = null; events.push({ t: 'rested', id: u.id, seat: u.seat }); }
        else { u.state = 'idle'; u.target = null; }
      }
      if (u.dead) continue;
      // mana back: 0.05 a second + 0.01 for each point of intellect (the reference's constants), a wand's share more
      if (hd.mana < hd.maxMana) hd.mana = Math.min(hd.maxMana, hd.mana + (0.01 * (hd.intAll ?? hd.int) * 0.05 + 0.0025) * (1 + (hd.manaRegen || 0)));
      // R6: his pace (a speed potion, Holy Light) and Holy Light's extra regeneration
      if (skills) {
        const holy = skills.fxOn(u, 'holy');
        u.speedMul = (hd.fastUntil > now ? 1 + hd.fast : 1) * (holy ? 1 + holy.speed : 1);
        if (holy && u.hp < u.maxHp) u.hp = Math.min(u.maxHp, u.hp + u.regen * holy.v * dt);
      }
    }
    skills?.step(dt); items?.step(dt); camp?.step(dt); mercs?.step(dt);
  }
  /** A hero's record for the page (the hero card, his window, his bag). */
  function record(u) {
    const hd = u.hd, n = heroNumbers(hd, rules, H, I), st = ctx.seats[u.seat];
    return { id: u.id, seat: u.seat, kind: hd.kind, cls: hd.cls || 'warrior', type: hd.type || null, level: hd.level, xp: Math.floor(hd.xp), next: xpToNext(hd.level), points: hd.points, skills: { ...hd.skills }, str: n.str, agi: n.agi, int: n.int, baseStr: hd.str, baseAgi: hd.agi, baseInt: hd.int,
      life: Math.round(u.hp), maxLife: Math.round(u.maxHp), mana: Math.round(hd.mana), maxMana: Math.round(hd.maxMana), dmg: Math.round(n.dmg), armour: Math.round(n.armour * 10) / 10, cd: Math.round(n.cd * 100) / 100, range: Math.round(n.range * 10) / 10, regen: Math.round(n.regen * 100) / 100,
      book: n.book, might: n.might, crit: n.crit, skin: n.skin, evade: n.evade, lives: hd.lives, fallen: hd.fallen, reviving: hd.reviving ? Math.max(0, hd.reviving - ctx.time()) : 0,
      camp: hd.camp ? { left: Math.max(0, hd.camp.until - ctx.time()), secs: hd.camp.secs } : null, tauntIn: Math.max(0, (hd.cds?.taunt || 0) - ctx.time(), hd.tauntAt + rules.warrior.taunt.cd - ctx.time()), safe: Math.max(0, hd.safeUntil - ctx.time()), kills: u.kills || hd.kills || 0, x: u.x, z: u.z,
      // R6
      tp: Math.floor(st?.tp || 0), bag: (hd.bag || []).map(s => (s ? { ...s } : null)), spells: skills ? skills.record(u, false) : [], spirits: hd.spirits ? { n: hd.spirits.n, left: Math.max(0, hd.spirits.until - ctx.time()), skill: hd.spirits.skill } : null,
      vanish: hd.vanish ? Math.max(0, hd.vanish - ctx.time()) : 0, unseen: hd.unseenUntil ? Math.max(0, hd.unseenUntil - ctx.time()) : 0, fast: hd.fastUntil > ctx.time() ? Math.max(0, hd.fastUntil - ctx.time()) : 0, inside: hd.inside || 0, manaShield: hd.P?.manaShield ? { on: !!hd.manaShieldOn, per: hd.P.manaShield } : null,
      band: mercs ? { used: mercs.used(u.seat), cap: mercs.cap(hd), n: mercs.of(u.seat).length } : null, inTown: items?.townOf(u)?.id || null, gifts: hd.gifts || null,
      servants: units.filter(o => !o.dead && o.summonBy === u.id && o.kind === 'servant').length };
  }
  Object.assign(HS, { spawnHero, shareXp, give, onDeath, command, step, record, of: seat => heroes.find(h => h.seat === seat), skills, items, camp, mercs,
    // R4: saving (the heroes are units; the sim saves them, here only which ones and R6's lasting parts)
    saveState: () => ({ ids: heroes.map(h => h.id), skills: skills?.saveState() || null, items: items?.saveState() || null, mercs: mercs?.saveState() || null }),
    loadState(st) {
      heroes.length = 0;
      for (const id of st?.ids || []) {
        const u = byId.get(id); if (!u) continue;
        // R6: a hero from an R5 save — his class is his kind (the Warrior), his way to choose, an empty bag
        const hd = u.hd; hd.cls ||= hd.kind || 'warrior'; hd.type ??= null; hd.cds ||= {}; if (!hd.bag) hd.bag = Array(H?.bag || 6).fill(null);
        heroes.push(u);
        if (H) apply(u);
      }
      skills?.loadState(st?.skills); items?.loadState(st?.items); mercs?.loadState(st?.mercs);
    },
  });
  return HS;
}
