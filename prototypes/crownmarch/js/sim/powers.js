// Crownmarch — what the foes do besides hitting (R8): the reference's abilities on its wave captains, the Keep's garrison,
// the Rebels and the quest monsters (data/combat.json "powers"): casts at a foe (Cripple, Grave Bolt, Curse, Slow, Time
// Stop, Purge), at a spot with a warning ring first (Falling Fire), on a friend (Haste, the Mending Chant), on itself
// (Berserk, Frenzy), round itself (Howl) and always (the Warmaster's Command, life drinking, the barrages, Spell Ward);
// and the spell rules both sides meet: a Spell Shield blocks the first spell cast at it (back 40 s later), Hard Skin takes
// every blow down to 5, an empire's people and buildings take a quarter of a spell (the reference's Empire Armor), a
// Spell Ward halves it. Pure and seeded (the sim worker, node tests, the room server).
//
//   const P = createPowers(ctx, rules)
//   P.arm(u)                       a new unit's passives (from its row's "powers")
//   P.step(dt)                     casting, auras, falling fire
//   P.blow(u, b) / P.pace(u) / P.armourCut(t) / P.adjust(t, blow, n, bld) / P.blocked(t) / P.extra(u, t) / P.wake(u)
//                                  the hooks the fighting code calls
//   P.setFx(u, kind, until, vals) / P.fxOn(u, kind)
const HASTES = ['berserk', 'frenzy', 'haste', 'laststand'];
const GOOD = ['cry', 'unholy', 'enchant', 'horn', 'holy', 'bond', 'haste', 'frenzy', 'berserk'];       // (what Purge strips)

export function createPowers(ctx, rules) {
  const { units, byId, events } = ctx;
  const PW = rules.powers || {}, SP = rules.spells || { empireTakes: 0.25 };
  const now = () => ctx.time();
  const r1 = v => Math.round(v * 10) / 10;
  const hostile = (a, b) => (a < 0) !== (b < 0);
  const pending = [];                  // falling fire waiting to land: { by, seat, x, z, at, P }
  const fires = [];                    // where it burns afterwards (a look only): { x, z, until, r }
  let castAt = 0, auraAt = 0;

  const fxOn = (u, kind) => { const f = u.fxs?.[kind]; return f && f.until > now() ? f : null; };
  function setFx(u, kind, until, vals = {}) { const f = (u.fxs ||= {}); f[kind] = { until, ...vals }; }

  // ---------------------------------------------------------------- passives
  function arm(u) {
    const K = ctx.combat.row(u.kind), list = K.powers || null;
    if (!list?.length) { u.powers = null; return; }
    u.powers = list.filter(p => PW[p]);
    for (const p of u.powers) {
      const D = PW[p];
      if (p === 'spellcut') u.spellCut = D.cut;
      if (p === 'lifesteal') u.steal = D.steal;
      if (D.extra) u.barrage = { extra: D.extra, reach: D.reach };
      if (p === 'spellshield') u.shieldAt = 0;
      if (p === 'unbreakable') u.hardSkin = D.hit;
    }
    u.pcd = {};
    for (const p of u.powers) if (PW[p].cd) u.pcd[p] = now() + 1 + ctx.rand() * 2;      // (not all at the same tick)
  }
  /** Is a spell aimed at t stopped by its Spell Shield? (it then recharges) */
  function blocked(t) {
    if (!t || t.shieldAt == null) return false;
    if (now() < t.shieldAt) return false;
    t.shieldAt = now() + (PW.spellshield?.recharge || 40);
    events.push({ t: 'blocked', id: t.id, at: [r1(t.x), r1(t.z)] });
    return true;
  }
  /** A blow is being made: life drinking, a crippled or howled-at striker hits weaker, a cursed one may miss. */
  function blow(u, b) {
    if (u.steal) b.steal = Math.max(b.steal || 0, u.steal);
    const c = fxOn(u, 'cripple'), h = fxOn(u, 'howl'), cu = fxOn(u, 'curse');
    if (c) b.dmg *= 1 - c.dmgCut;
    if (h) b.dmg *= 1 - h.dmgCut;
    if (cu) b.miss = cu.miss;
    return b;
  }
  /** How much longer between blows (slows) or shorter (hastes): a multiplier on the cooldown. */
  function pace(u) {
    if (!u.fxs) return 1;
    let m = 1;
    const c = fxOn(u, 'cripple'), s = fxOn(u, 'slow');
    if (c) m *= 1 + c.atkSlow;
    if (s) m *= 1 + s.atkSlow;
    let hs = 0; for (const k of HASTES) { const f = fxOn(u, k); if (f) hs = Math.max(hs, f.haste); }
    return m * (1 - hs);
  }
  const armourCut = t => { const h = fxOn(t, 'howl'); return h ? h.armour : 0; };
  /** The spell rules on what a hit deals (after armour): Hard Skin, Spell Ward, the empire's quarter. */
  function adjust(t, blow, n, bld) {
    if (bld) return blow.spell && t.seat >= 0 ? n * SP.empireTakes : n;
    if (!blow.spell) return t.hardSkin ? Math.min(n, t.hardSkin) : n;       // Hard Skin: no blow deals more than its number
    let d = n;
    if (t.spellCut) d *= 1 - t.spellCut;
    if (t.seat >= 0 && !t.hd && !t.summon) d *= SP.empireTakes;
    return d;
  }
  /** Barrage: the other marks one blow also flies at (never the first one, never a building). */
  function extra(u, t) {
    const B = u.barrage; if (!B) return [];
    const out = [];
    ctx.combat.near(u.x, u.z, B.reach, o => { if (out.length >= B.extra) return true; if (o === t || !hostile(u.seat, o.seat) || ctx.combat.untouchable(o) || o.civil) return false; out.push(o); return false; });
    return out;
  }
  /** Time Stop ends when something strikes the sleeper. */
  function wake(u) { if (u.asleep) { u.asleep = false; u.stunUntil = 0; } }

  // ---------------------------------------------------------------- casting
  const canAct = u => !u.dead && !u.gone && !(u.stunUntil > now()) && u.state !== 'dead';
  /** A foe (of the caster) for a foe-cast: its fight's target if in range, a hero before others for some, the nearest. */
  function pickFoe(u, D, kind) {
    const R = D.range + (u.r || 0.5);
    const ok = o => o && !o.dead && !o.gone && hostile(u.seat, o.seat) && !ctx.combat.untouchable(o) && !o.civil && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 <= (R + (o.r || 0.5)) ** 2 && !fxOn(o, kind) && !(kind === 'timestop' && o.asleep);
    let best = null, bd = Infinity, hero = null, hd = Infinity;
    ctx.combat.near(u.x, u.z, R + 1, o => {
      if (!ok(o)) return false;
      const d = (o.x - u.x) ** 2 + (o.z - u.z) ** 2;
      if (o.hd && d < hd) { hd = d; hero = o; }
      if (d < bd) { bd = d; best = o; }
      return false;
    });
    if (D.heroFirst && hero) return hero;
    const t = typeof u.target === 'number' ? byId.get(u.target) : null;
    if (ok(t)) return t;
    return best;
  }
  function fcast(u, p, extra = {}) { events.push({ t: 'fcast', id: u.id, seat: u.seat, k: p, at: [r1(u.x), r1(u.z)], ...extra }); }
  /** A debuff or hurt cast at t (a spell: a Spell Shield stops it first). */
  function castAt_(u, p, D, t) {
    u.pcd[p] = now() + D.cd;
    const ev = { to: t.id, tat: [r1(t.x), r1(t.z)] };
    if (blocked(t)) { fcast(u, p, { ...ev, blocked: true }); return; }
    const until = now() + (D.secs || 0);
    switch (p) {
      case 'cripple': setFx(t, 'cripple', until, { dmgCut: D.dmgCut, atkSlow: D.atkSlow }); slowFor(t, until, D.slow); break;
      case 'slow': setFx(t, 'slow', until, { atkSlow: D.atkSlow }); slowFor(t, until, D.slow); break;
      case 'curse': setFx(t, 'curse', until, { miss: D.miss }); break;
      case 'timestop': t.stunUntil = until; t.asleep = true; setFx(t, 'timestop', until, {}); break;
      case 'purge': for (const k of GOOD) if (t.fxs?.[k]) delete t.fxs[k]; if (t.hd) { t.hd.spirits = null; } slowFor(t, until, D.slow); setFx(t, 'purge', until, {}); break;
      case 'gravebolt': ctx.combat.hit(u, t, false, { dmg: u.str || u.dmg, atk: 'dread', bonus: 0, crit: 1, by: u.id, seat: u.seat, hero: false, spell: true, power: p }, false); break;
    }
    fcast(u, p, { ...ev, secs: D.secs || 0 });
  }
  function slowFor(t, until, by) { if (!by) return; t.slowUntil = Math.max(t.slowUntil > now() ? t.slowUntil : 0, until); t.slowBy = Math.max(t.slowUntil > now() ? (t.slowBy || 0) : 0, by); }
  function tryCast(u, p) {
    const D = PW[p], t0 = now();
    if (!D.cd || (u.pcd[p] || 0) > t0) return;
    switch (D.kind) {
      case 'foe': { const t = pickFoe(u, D, p); if (t) castAt_(u, p, D, t); return; }
      case 'self': if (u.state === 'fight') { u.pcd[p] = t0 + D.cd; setFx(u, p, t0 + D.secs, { haste: D.haste }); fcast(u, p, { secs: D.secs }); } return;
      case 'ally': {
        let best = null;
        ctx.combat.near(u.x, u.z, D.range, o => { if (o.dead || o.gone || hostile(u.seat, o.seat) || o.state !== 'fight' || fxOn(o, p) || o.structure) return false; best = o; return true; });
        if (best) { u.pcd[p] = t0 + D.cd; setFx(best, p, t0 + D.secs, { haste: D.haste }); fcast(u, p, { to: best.id, tat: [r1(best.x), r1(best.z)], secs: D.secs }); }
        return;
      }
      case 'allyheal': {
        const hurt = [];
        ctx.combat.near(u.x, u.z, D.range, o => { if (!o.dead && !o.gone && !hostile(u.seat, o.seat) && o.hp < o.maxHp * D.below && !ctx.combat.row(o.kind).structure) hurt.push(o); return false; });
        if (!hurt.length) return;
        hurt.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
        u.pcd[p] = t0 + D.cd;
        const ids = [];
        for (const o of hurt.slice(0, D.n)) { o.hp = Math.min(o.maxHp, o.hp + D.heal); ids.push(o.id); events.push({ t: 'heal', id: o.id, by: u.id, n: Math.round(D.heal), at: [r1(o.x), r1(o.z)] }); }
        fcast(u, p, { ids });
        return;
      }
      case 'area': {
        const hit = [];
        ctx.combat.near(u.x, u.z, D.reach, o => { if (hostile(u.seat, o.seat) && !o.dead && !o.gone && !ctx.combat.untouchable(o) && !o.civil) hit.push(o); return false; });
        if (!hit.length) return;
        u.pcd[p] = t0 + D.cd;
        for (const o of hit) if (!blocked(o)) setFx(o, p, t0 + D.secs, { dmgCut: D.dmgCut, armour: D.armour });
        fcast(u, p, { r: D.reach, n: hit.length, secs: D.secs });
        return;
      }
      case 'ground': {
        // the spot where most foes stand within the radius (a hero counts thrice)
        const marks = [];
        ctx.combat.near(u.x, u.z, D.range, o => { if (hostile(u.seat, o.seat) && !o.dead && !o.gone && !ctx.combat.untouchable(o) && !o.civil) marks.push(o); return false; });
        if (!marks.length) return;
        let best = marks[0], bn = -1;
        for (const o of marks) { let n = 0; for (const q of marks) if ((q.x - o.x) ** 2 + (q.z - o.z) ** 2 <= D.radius * D.radius) n += q.hd ? 3 : 1; if (n > bn) { bn = n; best = o; } }
        u.pcd[p] = t0 + D.cd;
        pending.push({ by: u.id, seat: u.seat, x: best.x, z: best.z, at: t0 + D.warn, p });
        events.push({ t: 'fwarn', id: u.id, k: p, at: [r1(best.x), r1(best.z)], r: D.radius, warn: D.warn });
        fcast(u, p, { tat: [r1(best.x), r1(best.z)], r: D.radius, warn: D.warn });
        return;
      }
    }
  }
  function land(f) {
    const D = PW[f.p], src = byId.get(f.by) || { id: f.by, seat: f.seat, x: f.x, z: f.z };
    let n = 0;
    ctx.combat.near(f.x, f.z, D.radius, o => {
      if (!hostile(f.seat, o.seat) || o.dead || o.gone || ctx.combat.untouchable(o)) return false;
      n++;
      ctx.combat.hit(src, o, false, { dmg: D.dmg, atk: 'magic', bonus: 0, crit: 1, by: f.by, seat: f.seat, hero: false, spell: true, power: f.p }, false);
      if (!o.dead && D.stun) o.stunUntil = Math.max(o.stunUntil || 0, now() + D.stun * (o.hd ? 0.5 : 1));
      return false;
    });
    if (ctx.works) for (const b of ctx.works.town.buildings.values()) {
      if (!hostile(f.seat, b.seat) || ctx.combat.buildingUntouchable(b)) continue;
      if ((b.x - f.x) ** 2 + (b.z - f.z) ** 2 <= D.radius * D.radius) ctx.combat.hit(src, b, true, { dmg: D.dmg, atk: 'magic', bonus: 0, crit: 1, by: f.by, seat: f.seat, spell: true }, false);
    }
    if (D.fire) fires.push({ x: f.x, z: f.z, until: now() + D.fire, r: D.radius * 0.5 });
    events.push({ t: 'fland', k: f.p, at: [r1(f.x), r1(f.z)], r: D.radius, n, fire: D.fire || 0 });
  }

  // ---------------------------------------------------------------- every step
  function step() {
    const t0 = now();
    for (let k = pending.length - 1; k >= 0; k--) if (t0 >= pending[k].at) { land(pending[k]); pending.splice(k, 1); }
    for (let k = fires.length - 1; k >= 0; k--) if (t0 >= fires[k].until) fires.splice(k, 1);
    if (t0 >= castAt) {
      castAt = t0 + 0.25;
      for (const u of units) {
        if (!u.powers || u.dead || u.gone || u.seat >= 0 || !canAct(u)) continue;
        for (const p of u.powers) tryCast(u, p);
      }
    }
    if (t0 >= auraAt) {
      auraAt = t0 + 0.5;
      // the Warmaster's Command: the Keep's people near him walk faster (never past the fastest pace) and heal
      for (const u of units) {
        if (u.dead || u.gone || !u.powers?.includes('command')) continue;
        const D = PW.command;
        ctx.combat.near(u.x, u.z, D.reach, o => {
          if (o.dead || o.gone || o.seat !== u.seat) return false;
          setFx(o, 'command', t0 + 1, {});
          const sp = ctx.combat.row(o.kind).speed ?? 1;
          o.speedMul = sp > 0 ? Math.min(1 + D.speed, D.maxPace / sp) : 1;
          if (o.hp < o.maxHp) o.hp = Math.min(o.maxHp, o.hp + D.regen * 0.5);
          return false;
        });
      }
      for (const u of units) if (u.seat < 0 && u.speedMul && u.speedMul !== 1 && !fxOn(u, 'command')) u.speedMul = 1;
    }
  }

  return { arm, step, blow, pace, armourCut, adjust, blocked, extra, wake, setFx, fxOn, pending, fires,
    saveState: () => ({ pending: pending.map(f => ({ ...f })), fires: fires.map(f => ({ ...f })), castAt, auraAt }),
    loadState(st) { pending.length = 0; fires.length = 0; for (const f of st?.pending || []) pending.push({ ...f }); for (const f of st?.fires || []) fires.push({ ...f }); castAt = st?.castAt || 0; auraAt = st?.auraAt || 0; },
  };
}
