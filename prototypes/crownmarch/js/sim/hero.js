// Crownmarch — the hero (R3: the Warrior). The reference's blank class hero: no attributes of his own, one point a level
// into eight weapon skills, each point worth (skill/5 + 1) × the skill's multipliers; strength, agility and intellect
// turned into life, damage, armour, speed of blows and mana by the reference's constants; the class book a level every 10
// hero levels; ten lives, a revive at a waystone, a camp to rest in. XP per level is ours (G1). Pure and seeded.
//
//   xpToNext(L)                       XP from level L to L + 1 (ours: 3 × a quest's XP at L)
//   pointGain(skill, row)             { str, agi, int } one point gives at that skill level (after the +1)
//   heroNumbers(H, rules)             life, damage, armour, blow seconds, mana from the attributes + the book
//   bookLevel(L)                      1 + ⌊L/10⌋, max 10
//   const HS = createHeroes(ctx, rules)   in the sim: spawn, XP sharing, level-ups, points, revive, camp, Taunt
export const idiv = (a, b) => Math.trunc(a / b);
/** The reference's quest reward at hero level L (⌊3L²/2⌋ + 100 + 15L). */
export const questXp = L => idiv(3 * L * L, 2) + 100 + 15 * L;
/** Ours (G1, PLAN): a level costs three quests' worth at that level. */
export const xpToNext = L => 3 * questXp(L);
export const bookLevel = L => Math.min(10, 1 + idiv(L, 10));
/** The stats one point gives once the skill has reached `skill` (the reference: (skill/5 + 1) × each multiplier). */
export function pointGain(skill, mult) { const k = idiv(skill, 5) + 1; return { str: k * (mult.str || 0), agi: k * (mult.agi || 0), int: k * (mult.int || 0) }; }

/** A fresh hero's record (level 1, one point to spend, ten lives). */
export function newHero(rules, kind = 'warrior', time = 0) {
  const H = rules.hero, skills = Object.fromEntries(Object.keys(H.skills).map(k => [k, 0]));
  return { kind, level: 1, xp: 0, points: 1, skills, str: 0, agi: 0, int: 0, lives: H.lives, fallen: false, safeUntil: time + 30, camp: null, tauntAt: -1e9, mana: H.baseMana, kills: 0 };
}
/** Spend one point into a skill. → null (done) | why not. */
export function spendPoint(hd, skill, rules) {
  const H = rules.hero, row = H.skills[skill];
  if (!row) return 'No such skill.';
  if (hd.points <= 0) return 'No points to spend: one comes with every level.';
  if (hd.skills[skill] >= H.skillCap) return `${row.name} is at its best (${H.skillCap}).`;
  hd.points--; hd.skills[skill]++;
  const g = pointGain(hd.skills[skill], row);
  hd.str += g.str; hd.agi += g.agi; hd.int += g.int;
  return null;
}
/** The Warrior's book at book level b (R3 has books 1–3; a higher book plays as book 3 until R6 brings the rest). */
export function warriorBook(rules, b) { const W = rules.warrior.books; return W[Math.min(b, W.length) - 1]; }
/** Life, damage, armour, blow seconds and mana from the attributes and the book. */
export function heroNumbers(hd, rules) {
  const H = rules.hero, book = warriorBook(rules, bookLevel(hd.level));
  return {
    life: H.baseLife + H.strLife * hd.str, dmg: H.baseDmg + H.strDmg * hd.str, armour: H.agiArmour * hd.agi,
    cd: H.cd / (1 + H.agiSpeed * hd.agi), mana: H.baseMana + H.intMana * hd.int,
    might: book.might, crit: book.crit, skin: book.skin, book: bookLevel(hd.level),
  };
}
/** Apply the numbers to the hero's unit (keeps the share of life it had). */
export function applyHero(u, rules) {
  const n = heroNumbers(u.hd, rules), share = u.maxHp ? u.hp / u.maxHp : 1;
  u.maxHp = n.life; u.hp = Math.max(1, Math.min(n.life, n.life * share)); u.dmg = n.dmg; u.armour = n.armour; u.cd = n.cd;
  u.hd.maxMana = n.mana; u.hd.mana = Math.min(u.hd.mana ?? n.mana, n.mana);
  u.hd.might = n.might; u.hd.crit = n.crit; u.hd.skin = n.skin; u.hd.book = n.book;
  u.armourType = 'hero'; u.atk = 'blade'; u.range = rules.hero.range; u.regen = rules.hero.regen; u.level = u.hd.level;
  u.reach = 25;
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

export function createHeroes(ctx, rules) {
  const { units, byId, events, grid } = ctx;
  const H = rules.hero;
  const heroes = [];
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });

  function spawnHero(seat, kind = 'warrior', at = null) {
    const p = at || ctx.M.places.crossing.at;
    const id = ctx.spawn(kind, p[0], p[1], seat);
    const u = byId.get(id);
    u.hd = newHero(rules, kind, ctx.time());
    applyHero(u, rules); u.hp = u.maxHp;
    heroes.push(u);
    events.push({ t: 'hero', id, seat, kind });
    return u;
  }
  /** XP from a kill: shared among the players' heroes within reach of the victim (none near: nobody gets it). */
  function shareXp(victim, xp, bySeat) {
    if (!(xp > 0)) return;
    const R2 = rules.xp.share ** 2;
    const near = heroes.filter(h => !h.dead && !h.hd.fallen && !h.hd.reviving && h.seat >= 0 && (h.x - victim.x) ** 2 + (h.z - victim.z) ** 2 <= R2);
    if (!near.length) return;
    const each = xp / near.length;
    for (const h of near) give(h, each);
  }
  function give(h, n) {
    const up = addXp(h.hd, n, H.maxLevel);
    if (up) {
      const was = h.hd.book;
      applyHero(h, rules); h.hp = h.maxHp;               // a level up heals (ours: the reference's engine refill)
      events.push({ t: 'levelup', id: h.id, seat: h.seat, level: h.hd.level, points: h.hd.points, book: h.hd.book, at: [h.x, h.z] });
      if (h.hd.book !== was) events.push({ t: 'book', id: h.id, seat: h.seat, book: h.hd.book });
    }
  }
  /** A hero's death: a life is spent and he comes back at the nearest waystone 2 s later, safe for 15 s. → true
   *  (handled: do not kill him) | false (no lives: he falls for good). */
  function onDeath(u, by) {
    const hd = u.hd;
    if (hd.lives <= 0) { hd.fallen = true; events.push({ t: 'heroFallen', id: u.id, seat: u.seat }); say(u.seat, 'Your hero has fallen for good.', 'bad'); return false; }
    hd.lives--; hd.reviving = ctx.time() + H.reviveAfter; hd.camp = null;
    u.state = 'idle'; u.target = null; u.order = 0; u.hp = 0; u.diedAt = [u.x, u.z];
    ctx.setAct(u, 5);
    events.push({ t: 'heroDown', id: u.id, seat: u.seat, lives: hd.lives, at: [u.x, u.z] });
    say(u.seat, `Your hero is down: ${hd.lives === 1 ? 'one life' : hd.lives + ' lives'} left. He comes back at a waystone.`, 'bad', [u.x, u.z]);
    return true;
  }
  function revive(u) {
    const hd = u.hd; hd.reviving = 0;
    const ws = ctx.M.places.waystones;
    let best = ws[0], bd = Infinity;
    for (const w of ws) { const d = (w.at[0] - u.x) ** 2 + (w.at[1] - u.z) ** 2; if (d < bd) { bd = d; best = w; } }
    let c = grid.nearestWalkable(grid.cellAt(best.at[0] + 4, best.at[1] + 4), 12);
    const [x, z] = grid.centre(c);
    u.x = u.px = x; u.z = u.pz = z; u.hp = u.maxHp; hd.mana = hd.maxMana; hd.safeUntil = ctx.time() + H.safeFor;
    u.state = 'idle'; u.slot = { x, z }; u.settled = true; ctx.setAct(u, 0);
    events.push({ t: 'revived', id: u.id, seat: u.seat, at: [x, z], lives: hd.lives });
  }
  /** The page's hero orders: spend a point, camp, Taunt. */
  function command(seat, m) {
    const u = heroes.find(h => h.seat === seat && (m.id == null || h.id === m.id));
    if (!u) return { ok: false, reason: 'You have no hero.' };
    const hd = u.hd;
    if (hd.fallen) return { ok: false, reason: 'Your hero has fallen.' };
    if (m.t === 'spend') {
      const why = spendPoint(hd, m.skill, rules); if (why) return { ok: false, reason: why };
      applyHero(u, rules);
      events.push({ t: 'spent', id: u.id, seat, skill: m.skill, value: hd.skills[m.skill] });
      return { ok: true };
    }
    if (u.dead || hd.reviving) return { ok: false, reason: 'Your hero is down: he comes back in a moment.' };
    if (m.t === 'camp') {
      if (hd.camp) return { ok: false, reason: 'He is already resting.' };
      let foe = false;
      ctx.combat.near(u.x, u.z, H.campSafe, o => { if (o.seat < 0 && !o.dead) { foe = true; return true; } return false; });
      if (foe) return { ok: false, reason: 'Not safe to set up a camp: enemies within 50 m.' };
      const secs = campSecs(100 * u.hp / u.maxHp, 100 * (hd.mana / Math.max(1, hd.maxMana)));
      hd.camp = { until: ctx.time() + secs, secs };
      u.state = 'idle'; u.target = null; u.order = 0; u.slot = { x: u.x, z: u.z }; ctx.setAct(u, 0);
      events.push({ t: 'camp', id: u.id, seat, secs: Math.round(secs * 10) / 10, at: [u.x, u.z] });
      return { ok: true, secs };
    }
    if (m.t === 'taunt') {
      const T = rules.warrior.taunt, left = hd.tauntAt + T.cd - ctx.time();
      if (left > 0) return { ok: false, reason: `Taunt is ready in ${Math.ceil(left)} s.` };
      if (hd.camp) return { ok: false, reason: 'He is resting.' };
      hd.tauntAt = ctx.time();
      let n = 0;
      ctx.combat.near(u.x, u.z, T.reach, o => { if (o.seat < 0 && !o.dead && !o.civil && o.dmg > 0) { ctx.combat.engage(o, u.id); o.mode = o.mode === 'hold' ? 'hold' : o.mode; n++; } return false; });
      events.push({ t: 'taunt', id: u.id, seat, n, at: [u.x, u.z], r: T.reach });
      return { ok: true, n };
    }
    return { ok: false, reason: 'Unknown order.' };
  }
  function step() {
    const now = ctx.time();
    for (const u of heroes) {
      const hd = u.hd;
      if (hd.reviving && now >= hd.reviving) revive(u);
      if (hd.camp) {
        // resting: he cannot be hit (the reference pauses him); full life and mana at the end
        if (now >= hd.camp.until) { u.hp = u.maxHp; hd.mana = hd.maxMana; hd.camp = null; events.push({ t: 'rested', id: u.id, seat: u.seat }); }
        else { u.state = 'idle'; u.target = null; }
      }
      if (!u.dead && hd.mana < hd.maxMana) hd.mana = Math.min(hd.maxMana, hd.mana + 0.01 * hd.int * 0.05 + 0.0025);
    }
  }
  /** A hero's record for the page (the hero card). */
  function record(u) {
    const hd = u.hd, n = heroNumbers(hd, rules);
    return { id: u.id, seat: u.seat, kind: hd.kind, level: hd.level, xp: Math.floor(hd.xp), next: xpToNext(hd.level), points: hd.points, skills: { ...hd.skills }, str: hd.str, agi: hd.agi, int: hd.int,
      life: Math.round(u.hp), maxLife: Math.round(u.maxHp), mana: Math.round(hd.mana), maxMana: Math.round(hd.maxMana), dmg: Math.round(n.dmg), armour: Math.round(n.armour * 10) / 10, cd: Math.round(n.cd * 100) / 100,
      book: n.book, might: n.might, crit: n.crit, skin: n.skin, lives: hd.lives, fallen: hd.fallen, reviving: hd.reviving ? Math.max(0, hd.reviving - ctx.time()) : 0,
      camp: hd.camp ? { left: Math.max(0, hd.camp.until - ctx.time()), secs: hd.camp.secs } : null, tauntIn: Math.max(0, hd.tauntAt + rules.warrior.taunt.cd - ctx.time()), safe: Math.max(0, hd.safeUntil - ctx.time()), kills: u.kills || 0, x: u.x, z: u.z };
  }
  return { heroes, spawnHero, shareXp, give, onDeath, command, step, record, of: seat => heroes.find(h => h.seat === seat),
    // R4: saving (the heroes are units; the sim saves them, here only which ones)
    saveState: () => ({ ids: heroes.map(h => h.id) }),
    loadState(st) { heroes.length = 0; for (const id of st?.ids || []) { const u = byId.get(id); if (u) heroes.push(u); } },
  };
}
