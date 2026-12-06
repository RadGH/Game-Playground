// Fellhost — the hero in a field battle: moving, the basic attack, the class's three Oathwild abilities, dodge, mana.
// Pure (no three.js): stepped with the battle at its fixed step, so a test can play a whole fight (tests/hero.test.mjs).
//
//   const h = createHero(battle, { cls, stats, T, overlay })    cls = rules.byClass[id] (abilities from Oathwild rows)
//   h.step(input)   once per battle step BEFORE battle.step(); input = { mx, mz (world direction, length ≤ 1), yaw (facing
//                   wanted), attack (held), cast: 0|1|2|null (pressed this step), dodge (pressed), aim: { x, z } | null }
//   h.state()       { x, z, yaw, hp, max, mana, maxMana, cds: [s, s, s], basicCd, dodgeCd, down, casting }
//   h.drain()       → looks for the renderer: { k: 'cast' | 'swing' | 'shot' | 'dodge' | 'impact' | 'chain' | 'heal', … }
//   h.setBoss(d)    a dragon (js/sim/dragon.js) every attack can hit too (reports #272/#273): aimed spells, bolts and
//                   shots reach it in the air, swings and areas on the ground only when it is down; a basic hit on
//                   it gives back T.manaOnBossHit mana (a dragon fight is long: the hero never sits on empty)
import { STEP, SIDE_PLAYER } from './battle.js';

const TAU = Math.PI * 2;
const wrapA = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };

export function createHero(battle, { cls, stats, T, overlay }) {
  const me = battle.hero;
  if (!me) throw new Error('battle has no hero');
  const side = me.side ?? SIDE_PLAYER;
  const looks = [], pending = [];
  let mana = stats.mana, basicCd = 0, dodgeCd = 0, dodgeLeft = 0, dodgeDir = [0, 0], casting = 0;
  let vx = 0, vz = 0, boss = null;
  const cds = cls.abilities.map(() => 0);
  const mounted = () => !!me.def.mount;
  const power = () => stats.power;
  const elem = el => overlay.elements[el] || {};
  // F1 (2026-12-05): every area is capped — a.targets soldiers at most (nearest first), rim damage a.edge, the rest scattered
  const opts = (a, mult, max = a.targets) => ({ dmg: mult * power(), kind: a.element === 'physical' ? 'melee' : a.element, by: me, push: a.push * overlay.knock.push, down: a.down ? overlay.knock.downSeconds * a.down : 0, burn: elem(a.element).burn || 0, shock: elem(a.element).shock || 0, max: max ?? undefined, edge: a.edge ?? 1, scatter: overlay.scatter || { push: 1.6, panic: 1.2 } });
  /** Mana an ability costs: Fellhost's own (overlay.mass) or Oathwild's × tuning. */
  const costOf = a => (a.mana != null ? a.mana : Math.round(a.mp * T.manaCostMult));
  /** Seconds from pressing a spell to its release: the cast animation's wind-up (melee swings and charges go at once). */
  const windupOf = a => (a.kind === 'melee' || a.kind === 'dash' || a.kind === 'heal' ? 0 : Math.min(0.45, Math.max(0.2, (a.cast || 0) * 0.4)));

  // ---- the boss (a dragon): what reaches it, and how hard (its own hurt() takes armour and the in-the-air share)
  const bossUp = () => boss && boss.state !== 'dead';
  const bossLow = () => bossUp() && boss.y < 6;
  /** the boss is within `ang` of the facing `yaw` from (x, z) */
  const facingBoss = (x, z, yaw, ang) => { const dx = boss.x - x, dz = boss.z - z, d = Math.hypot(dx, dz); return d < boss.bodyR || Math.abs(wrapA(Math.atan2(dx, dz) - yaw)) <= ang; };
  function bossHit(n, kind, basic = false) {
    if (!bossUp()) return 0;
    const dealt = boss.hurt(n, kind, 'hero');
    if (dealt > 0 && basic) mana = Math.min(stats.mana, mana + (T.manaOnBossHit ?? 0));
    return dealt;
  }
  /** an area at (x, z) of `r` m catches the boss's body (on the ground, or anywhere up to `maxY` m) */
  const bossIn = (x, z, r, maxY = 6) => bossUp() && boss.y < maxY && Math.hypot(boss.x - x, boss.z - z) <= r + boss.bodyR;
  function bossOnLine(x, z, yaw, len, w, maxY) {
    if (!bossUp() || boss.y >= maxY) return false;
    const fx = Math.sin(yaw), fz = Math.cos(yaw), dx = boss.x - x, dz = boss.z - z, along = dx * fx + dz * fz;
    return along > -boss.bodyR && along < len + boss.bodyR && Math.abs(dx * fz - dz * fx) < w / 2 + boss.bodyR;
  }
  /** aim help: the boss when it is in reach and nearer than (or instead of) the soldier ahead */
  function bossAim(range, tIdx) {
    if (!bossUp() || !boss.reachable(me.x, me.z, range)) return null;
    const bd = Math.hypot(boss.x - me.x, boss.z - me.z);
    if (tIdx >= 0) { const s = battle.soldiers[tIdx]; if (Math.hypot(s.x - me.x, s.z - me.z) < bd - boss.bodyR) return null; }
    return { x: boss.x, z: boss.z };
  }

  /** Where a spell lands: the aim point, else the nearest foe ahead within range, else straight ahead at range. */
  function aimPoint(a, aim) {
    const range = a.range || 20;
    if (!aim && bossUp()) { const b = bossAim(range, battle.nearestTo(me.x, me.z, range, side, me.yaw, 1.4)); if (b) return b; }
    if (aim) { const dx = aim.x - me.x, dz = aim.z - me.z, d = Math.hypot(dx, dz); if (d <= range) return aim; return { x: me.x + dx / d * range, z: me.z + dz / d * range }; }
    const t = battle.nearestTo(me.x, me.z, range, side, me.yaw, 1.4);
    if (t >= 0) return { x: battle.soldiers[t].x, z: battle.soldiers[t].z };
    return { x: me.x + Math.sin(me.yaw) * range * 0.7, z: me.z + Math.cos(me.yaw) * range * 0.7 };
  }

  function fire(a, aim) {
    const yaw = me.yaw, x = me.x, z = me.z;
    const per = a.mult;                              // per pulse; repeats → several pulses
    switch (a.kind) {
      case 'chain': {
        // Oathwild's chain lightning is a 3-pulse beam; here ONE bolt that forks through the ranks with the whole power
        const at = aimPoint(a, aim);
        const arcs = battle.chain({ x, z, side, i: me.i }, at, { dmg: per * a.repeats * power(), arcs: a.chain.arcs, fork: a.chain.fork, jump: a.chain.jump, falloff: a.chain.falloff, range: a.range, shock: a.chain.shock, stagger: a.chain.stagger || 0 });
        // the dragon: a bolt aimed at it (or with nobody else in reach) strikes its body with the whole power
        if (bossUp() && boss.reachable(x, z, a.range || 22) && (Math.hypot(at.x - boss.x, at.z - boss.z) <= boss.bodyR + 3 || !arcs.length)) {
          const dealt = bossHit(per * a.repeats * power(), a.element);
          if (dealt) arcs.unshift({ a: [x, z], b: [boss.x, boss.z], gen: 0, i: -1, boss: true, h: boss.y + 3.5 });   // h: the drawn height of its end (the dragon's body)
        }
        looks.push({ k: 'chain', from: { x, z }, arcs, hits: arcs.length, stagger: a.chain.stagger || 0 });
        break;
      }
      case 'melee': {
        for (let r = 0; r < a.repeats; r++) pending.push({ at: battle.time + r * a.repeatEvery, run: () => { const hit = battle.sweep(me.x, me.z, me.yaw, a.arc || 2, a.reach || 3, side, opts(a, per)); if (bossIn(me.x, me.z, a.reach || 3) && facingBoss(me.x, me.z, me.yaw, (a.arc || 2) / 2 + 0.3)) bossHit(per * power(), a.element === 'physical' ? 'melee' : a.element); looks.push({ k: 'impact', shape: 'arc', x: me.x, z: me.z, yaw: me.yaw, arc: a.arc, reach: a.reach, element: a.element, hits: hit.length }); } });
        break;
      }
      case 'around': {
        for (let r = 0; r < a.repeats; r++) pending.push({ at: battle.time + r * a.repeatEvery, run: () => { const hit = battle.burst(me.x, me.z, a.radius || 5, side, opts(a, per)); if (bossIn(me.x, me.z, a.radius || 5)) bossHit(per * power(), a.element === 'physical' ? 'melee' : a.element); looks.push({ k: 'impact', shape: 'ring', x: me.x, z: me.z, radius: a.radius, element: a.element, hits: hit.length }); } });
        break;
      }
      case 'dash': {
        const len = a.range || 12, fx = Math.sin(yaw), fz = Math.cos(yaw);
        const hit = battle.line(x, z, yaw, len, (a.radius || 1.6) * 2, side, opts(a, per));
        if (bossOnLine(x, z, yaw, len, (a.radius || 1.6) * 2, 6)) bossHit(per * power(), a.element === 'physical' ? 'melee' : a.element);
        battle.moveHero(x + fx * len, z + fz * len, yaw);
        looks.push({ k: 'impact', shape: 'line', x, z, yaw, length: len, width: (a.radius || 1.6) * 2, element: a.element, hits: hit.length, dash: true });
        break;
      }
      case 'beam': {
        const len = a.range || 20, w = Math.max(1.6, a.width || 2);
        const hit = battle.line(x, z, yaw, len, w, side, opts(a, per * a.repeats));
        if (bossOnLine(x, z, yaw, len, w, 30)) bossHit(per * a.repeats * power(), a.element);
        looks.push({ k: 'impact', shape: 'line', x, z, yaw, length: len, width: w, element: a.element, hits: hit.length });
        break;
      }
      case 'bolt': {
        const at = aimPoint(a, aim), d = Math.hypot(at.x - x, at.z - z), flight = 0.15 + d / 32;
        looks.push({ k: 'shot', from: { x, z }, to: bossIn(at.x, at.z, 1, 30) && boss.y > 2 ? { ...at, y: boss.y + 3 } : at, flight, element: a.element, big: true });
        pending.push({ at: battle.time + flight, run: () => { const hit = battle.burst(at.x, at.z, a.radius || 4, side, opts(a, per)); if (bossIn(at.x, at.z, a.radius || 4, 30)) bossHit(per * power(), a.element); looks.push({ k: 'impact', shape: 'ring', x: at.x, z: at.z, radius: a.radius || 4, element: a.element, hits: hit.length, explode: true }); } });
        break;
      }
      case 'ground': {
        const at = aimPoint(a, aim);
        looks.push({ k: 'mark', x: at.x, z: at.z, radius: a.radius || 4, seconds: Math.max(0.3, a.delay), element: a.element });
        const pulses = a.zone ? Math.max(1, Math.round(overlay.zone.seconds / overlay.zone.every)) : 1;
        for (let r = 0; r < pulses; r++) pending.push({ at: battle.time + Math.max(0.3, a.delay) + r * overlay.zone.every, run: () => { if (bossIn(at.x, at.z, a.radius || 4)) bossHit((r === 0 ? per : (a.zoneMult ?? a.zone?.strike?.mult ?? 0.5)) * power(), a.element); const hit = battle.burst(at.x, at.z, a.radius || 4, side, (r === 0 ? opts(a, per) : { ...opts(a, a.zoneMult ?? a.zone?.strike?.mult ?? 0.5, a.zoneTargets ?? a.targets), burn: Math.min(2, elem(a.element).burn || 0), scatter: null })); looks.push({ k: 'impact', shape: 'ring', x: at.x, z: at.z, radius: a.radius || 4, element: a.element, hits: hit.length, explode: r === 0, linger: !!a.zone }); } });
        break;
      }
      case 'heal': {
        const amount = me.max * overlay.heal.share;
        for (let r = 0; r < a.repeats; r++) pending.push({ at: battle.time + r * a.repeatEvery, run: () => { battle.heal(me.i, amount / a.repeats); looks.push({ k: 'heal', x: me.x, z: me.z }); } });
        break;
      }
    }
  }

  function step(input = {}) {
    const now = battle.time;
    for (let k = pending.length - 1; k >= 0; k--) if (pending[k].at <= now) { const p = pending.splice(k, 1)[0]; if (me.alive) p.run(); }
    basicCd = Math.max(0, basicCd - STEP); dodgeCd = Math.max(0, dodgeCd - STEP); casting = Math.max(0, casting - STEP);
    for (let k = 0; k < cds.length; k++) cds[k] = Math.max(0, cds[k] - STEP);
    if (!me.alive) return;
    mana = Math.min(stats.mana, mana + T.manaRegen * STEP);
    me.hp = Math.min(me.max, me.hp + T.heroRegen * STEP);
    // facing
    if (input.yaw != null) me.yaw += wrapA(input.yaw - me.yaw) * Math.min(1, STEP * 14);
    // moving (attacking slows you: lessons 91)
    let x = me.x, z = me.z;
    if (dodgeLeft > 0) {
      const sp = T.dodgeDistance / T.dodgeTime;
      x += dodgeDir[0] * sp * STEP; z += dodgeDir[1] * sp * STEP; dodgeLeft -= STEP;
    } else {
      const want = (mounted() ? T.heroRideSpeed : T.heroRunSpeed) * (casting > 0 ? 0.35 : 1);
      const mx = input.mx || 0, mz = input.mz || 0, ml = Math.min(1, Math.hypot(mx, mz));
      const tvx = ml > 0.05 ? mx / Math.hypot(mx, mz) * want * ml : 0, tvz = ml > 0.05 ? mz / Math.hypot(mx, mz) * want * ml : 0;
      const acc = (mounted() ? 14 : 30) * STEP;
      vx += Math.max(-acc, Math.min(acc, tvx - vx)); vz += Math.max(-acc, Math.min(acc, tvz - vz));
      x += vx * STEP; z += vz * STEP;
      if (input.yaw == null && Math.hypot(vx, vz) > 0.5) me.yaw += wrapA(Math.atan2(vx, vz) - me.yaw) * Math.min(1, STEP * 10);
    }
    // soldiers in the way: the hero slides round them (never through)
    const n = battle.soldiers.length;
    for (let q = 0; q < n; q++) {
      const s = battle.soldiers[q]; if (s === me || !s.alive || s.fled) continue;
      const dx = x - s.x, dz = z - s.z; if (Math.abs(dx) > 2 || Math.abs(dz) > 2) continue;
      const d = Math.hypot(dx, dz), m = me.r + s.r;
      if (d < m && d > 1e-4) { x = s.x + dx / d * m; z = s.z + dz / d * m; }
    }
    battle.moveHero(x, z, me.yaw);
    // dodge
    if (input.dodge && mounted()) looks.push({ k: 'refuse', why: 'mounted' });     // F1.8: no dodge on horseback
    else if (input.dodge && dodgeCd <= 0) {
      let dx = input.mx || 0, dz = input.mz || 0; const l = Math.hypot(dx, dz);
      if (l < 0.1) { dx = -Math.sin(me.yaw); dz = -Math.cos(me.yaw); } else { dx /= l; dz /= l; }
      dodgeDir = [dx, dz]; dodgeLeft = T.dodgeTime; dodgeCd = T.dodgeCooldown;
      battle.guard(me.i, T.dodgeTime + 0.07);
      looks.push({ k: 'dodge', x: me.x, z: me.z, dir: dodgeDir });
    }
    // abilities
    if (input.cast != null && cls.abilities[input.cast]) {
      const a = cls.abilities[input.cast], k = input.cast, cost = costOf(a);
      if (cds[k] > 0) looks.push({ k: 'refuse', why: 'cooldown', slot: k });
      else if (mana < cost) looks.push({ k: 'refuse', why: 'mana', slot: k });
      else {
        const wind = windupOf(a), aim = input.aim || null;
        mana -= cost; cds[k] = a.cooldown; casting = Math.max(0.35, wind + 0.15, a.cast * 0.5);
        looks.push({ k: 'cast', slot: k, id: a.id, name: a.name, element: a.element, kind: a.kind, wind, x: me.x, z: me.z, yaw: me.yaw });
        // the cast animation winds up, then the spell is released where the hero now faces
        if (wind > 0) pending.push({ at: battle.time + wind - 1e-9, run: () => fire(a, aim) }); else fire(a, aim);
      }
    }
    // the basic attack (held = keeps swinging / shooting)
    if (input.attack && basicCd <= 0 && casting <= 0) {
      basicCd = cls.basic === 'ranged' ? (T.basicShotEvery ?? T.basicEvery) : T.basicEvery;
      casting = Math.max(casting, T.basicSlow ?? 0.25);      // drawing a shot or a swing slows you a moment (lessons 91; F1.10: no free kiting)
      if (cls.basic === 'ranged') {
        const t = battle.nearestTo(me.x, me.z, T.basicRange, side, me.yaw, 1.0);
        const b = bossUp() && facingBoss(me.x, me.z, me.yaw, 1.0) ? bossAim(T.basicRange, t) : null;
        if (b) {
          const d = Math.hypot(b.x - me.x, b.z - me.z), flight = 0.1 + d / 40;
          looks.push({ k: 'shot', from: { x: me.x, z: me.z }, to: { x: b.x, z: b.z, y: boss.y + 3 }, flight, element: cls.abilities[0]?.element || 'arcane', basic: true, boss: true });
          pending.push({ at: battle.time + flight, run: () => bossHit((T.basicShotMult ?? T.basicMult * 0.8) * power(), 'spell', true) });
        } else if (t >= 0) {
          const s = battle.soldiers[t], d = Math.hypot(s.x - me.x, s.z - me.z), flight = 0.1 + d / 40;
          looks.push({ k: 'shot', from: { x: me.x, z: me.z }, to: { x: s.x, z: s.z }, flight, element: cls.abilities[0]?.element || 'arcane', basic: true });
          pending.push({ at: battle.time + flight, run: () => { if (s.alive) battle.damage(s.i, (T.basicShotMult ?? T.basicMult * 0.8) * power(), 'spell', me.i); } });
        } else looks.push({ k: 'swing', x: me.x, z: me.z, yaw: me.yaw, hits: 0, ranged: true });
      } else {
        const hit = battle.sweep(me.x, me.z, me.yaw, 1.9, T.basicReach + (mounted() ? 0.4 : 0), side, { dmg: T.basicMult * power(), kind: 'melee', by: me, push: 0.4 });
        const onBoss = bossIn(me.x, me.z, T.basicReach + (mounted() ? 0.4 : 0), 4) && facingBoss(me.x, me.z, me.yaw, 1.1) && bossHit(T.basicMult * power(), 'melee', true) > 0;
        looks.push({ k: 'swing', x: me.x, z: me.z, yaw: me.yaw, hits: hit.length + (onBoss ? 1 : 0), boss: onBoss });
      }
    }
  }

  return {
    step,
    setBoss(b) { boss = b || null; },
    get me() { return me; },
    state: () => ({ x: me.x, z: me.z, yaw: me.yaw, hp: me.hp, max: me.max, alive: me.alive, mana, maxMana: stats.mana, cds: cds.slice(), maxCds: cls.abilities.map(a => a.cooldown), costs: cls.abilities.map(costOf), basicCd, dodgeCd, casting, mounted: mounted() }),
    drain: () => looks.splice(0, looks.length),
  };
}
