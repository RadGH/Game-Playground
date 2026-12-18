// Crownmarch — the Black Keep in full (R8): the reference's whole garrison (the Iron Regent's 127 and the 118 Rebels round
// his land, data/keep.json) laid onto our crag and the Burnt Fields, each back at its own spot 600 s after it dies; the
// Iron Regent's fight (his advisers called on a timer, three phases, the Judgement rings); who did what (the shared win and
// lose screens). Pure and seeded (the sim worker, node tests, the room server).
//
//   layKeep(M, keepData, rules)       → { spots: [{ kind, side, at }], boss: [x, z] } (pure: the tests and the pictures use it)
//   const K = createKeep(ctx, rules, keepData)
//   K.step()  K.keep (spots, boss)  K.fight (the boss fight's state)  K.summary(why)  K.bossHit(seat, n)
import { SIDE } from './combat.js';

/** A point in a polygon ([[x, z], …]). */
export function pointIn(x, z, poly) { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; }

/**
 * The garrison's spots on our map (ours: PLAN "R8 as built"). The reference's castle rectangle goes into our curtain as a
 * square into a circle, turned so its bridge (east) faces our causeway; spots outside the castle stand beyond the gorge in
 * the same direction, further out the further they stood from the castle's wall, always inside the Burnt Fields. Every
 * spot lands on walkable ground (the nearest walkable cell when it falls on a wall or the castle).
 */
export function layKeep(M, KD, rules) {
  const grid = M.grid, K = M.places.keep, at = K.at, cu = K.curtain, LY = rules.keep.layout || { inside: 7, gap: 10, out: 0.6 };
  const [x0, y0, x1, y1] = KD.castle, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
  const th = K.causeway.dir, cs = Math.cos(th), sn = Math.sin(th);
  const R = (cu?.r || K.plateau - 18) - LY.inside, outer = K.gorge.outer + LY.gap;
  const burnt = M.places.burnt?.poly;
  const walkable = (x, z) => { const c = grid.cellAt(x, z); return c >= 0 && grid.walkable(c); };
  const snap = (x, z) => {
    if (walkable(x, z)) return [x, z];
    const c = grid.nearestWalkable(grid.cellAt(x, z), 8); if (c < 0) return null;
    return grid.centre(c);
  };
  const place = (x, y) => {
    const nx = (x - cx) / hw, ny = (y - cy) / hh;
    if (Math.abs(nx) <= 1 && Math.abs(ny) <= 1) {
      // inside: the square into the disc, turned onto the causeway
      const u = nx * Math.sqrt(1 - ny * ny / 2), v = ny * Math.sqrt(1 - nx * nx / 2);
      return snap(at[0] + R * (u * cs - v * sn), at[1] + R * (u * sn + v * cs));
    }
    // outside: the same direction, beyond the gorge, the distance past the wall scaled down; pulled in until it stands in
    // the Burnt Fields
    const ph = Math.atan2(y - cy, x - cx), a = ph + th;
    const wall = Math.min(hw / Math.max(1e-6, Math.abs(Math.cos(ph))), hh / Math.max(1e-6, Math.abs(Math.sin(ph))));
    const past = Math.max(0, Math.hypot(x - cx, y - cy) - wall);
    for (let r = outer + (past / 15) * LY.out; r >= outer; r -= 6) {
      const px = at[0] + Math.cos(a) * r, pz = at[1] + Math.sin(a) * r;
      if ((!burnt || pointIn(px, pz, burnt)) && walkable(px, pz)) return [px, pz];
    }
    // nowhere along that ray: turn toward the causeway (the Burnt Fields lie on that side) a step at a time
    for (let k = 1; k <= 24; k++) {
      const b = a + (th - a) * k / 24, r = outer + 8;
      const px = at[0] + Math.cos(b) * r, pz = at[1] + Math.sin(b) * r;
      if ((!burnt || pointIn(px, pz, burnt)) && walkable(px, pz)) return [px, pz];
    }
    return snap(at[0] + Math.cos(th) * outer, at[1] + Math.sin(th) * outer);
  };
  const r2 = v => Math.round(v * 100) / 100;
  const spots = [];
  for (const s of KD.spots) {
    const p = place(s.x, s.y); if (!p) continue;
    // two spots never on the same point (the reference's spots are a body apart; ours are closer)
    let [px, pz] = p;
    for (let k = 0; k < 8 && spots.some(o => Math.hypot(o.at[0] - px, o.at[1] - pz) < 1.3); k++) { const a = k * 2.1; const q = [px + Math.cos(a) * 1.4, pz + Math.sin(a) * 1.4]; if (walkable(...q)) [px, pz] = q; }
    spots.push({ kind: s.k, side: s.s, at: [r2(px), r2(pz)] });
  }
  // the Iron Regent before his keep's door (ours: the reference's inner keep is its own maze)
  let boss = null;
  const door = K.door;
  if (door) for (const off of [6, 9, 12, 4]) { const x = door.at[0] + Math.sin(door.facing) * off, z = door.at[1] + Math.cos(door.facing) * off; if (walkable(x, z)) { boss = [x, z]; break; } }
  return { spots, boss: boss || snap(at[0], at[1]) || at };
}

export function createKeep(ctx, rules, KD) {
  const { M, units, byId, events } = ctx;
  const KP = rules.keep, B = rules.boss;
  const keep = { spots: [], boss: null, dead: [], version: 2 };
  const fight = { on: false, phase: 0, quietAt: 0, nextSummon: 0, summonWarned: false, nextJudge: 0, judges: [], called: [], startedAt: 0 };
  const tally = new Map();             // seat → { kills, keepKills, bossDmg, lost, lastBlow }
  let rebuild = false, raised = false, won = null;
  const T = s => { let o = tally.get(s); if (!o) tally.set(s, o = { kills: 0, keepKills: 0, bossDmg: 0, lost: 0 }); return o; };
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });
  const r1 = v => Math.round(v * 10) / 10;

  function spawnAt(kind, x, z, seat, opts = {}) {
    let c = ctx.grid.cellAt(x, z);
    if (c < 0 || !ctx.grid.walkable(c)) { c = ctx.grid.nearestWalkable(c, 8); if (c < 0) return null; [x, z] = ctx.grid.centre(c); }
    const id = ctx.spawn(kind, x, z, seat, opts);
    const u = byId.get(id); if (!u) return null;
    u.home = [x, z];
    return u;
  }
  // ---------------------------------------------------------------- the garrison
  function raiseAll() {
    raised = true;
    const L = KD ? layKeep(M, KD, rules) : { spots: [], boss: M.places.keep.at };
    keep.spots.length = 0;
    for (const s of L.spots) keep.spots.push({ kind: s.kind, side: s.side, at: s.at, unit: null, back: null });
    for (const s of keep.spots) raiseGuard(s);
    if (!keep.boss || !byId.get(keep.boss) || byId.get(keep.boss).dead) {
      const b = spawnAt(KP.boss, L.boss[0], L.boss[1], SIDE.KEEP, { keep: true });
      if (b) { b.boss = true; b.mode = 'idle'; b.leash = 20; keep.boss = b.id; events.push({ t: 'boss', id: b.id, at: [r1(L.boss[0]), r1(L.boss[1])] }); }
    }
    keep.layoutBoss = L.boss;
  }
  function raiseGuard(s) {
    const seat = s.side === 'rebels' ? SIDE.REBELS : SIDE.KEEP;
    const u = spawnAt(s.kind, s.at[0], s.at[1], seat, { keep: true });
    if (!u) return;
    u.mode = u.fixed ? 'hold' : 'idle'; u.leash = 25; u.guard = s; u.yaw = Math.PI;     // (the reference's facing 270: toward the south)
    s.unit = u.id; s.back = null;
  }
  /** R7 saves carry the R3 Keep (30 guards on their own spots): they leave and the whole garrison takes the crag. */
  function rebuildOld() {
    rebuild = false;
    for (const u of units) if (u.guard && !u.dead) { u.dead = true; u.gone = true; u.state = 'dead'; events.push({ t: 'died', id: u.id, seat: u.seat, kind: u.kind, why: 'expired', by: null, bySeat: null, at: [r1(u.x), r1(u.z)] }); }
    raiseAll();
  }

  // ---------------------------------------------------------------- the Iron Regent's fight
  const boss = () => { const b = byId.get(keep.boss); return b && !b.dead ? b : null; };
  const hostileToKeep = o => o.seat >= 0 && !o.dead && !o.gone && !o.civil && !(o.kind === 'wagon') && !ctx.combat.untouchable(o);
  function playersNear(x, z, r) { const out = []; ctx.combat.near(x, z, r, o => { if (hostileToKeep(o)) out.push(o); return false; }); return out; }
  const phaseOf = b => { let p = 0; B.phases.forEach((ph, i) => { if (b.hp / b.maxHp <= ph.from + 1e-9) p = i; }); return p; };
  function stepFight(t) {
    const b = boss();
    if (!b) return;
    const near = playersNear(b.x, b.z, B.engage);
    if (near.length) fight.quietAt = t;
    if (!fight.on) {
      if (!near.length) return;
      fight.on = true; fight.startedAt = t; fight.phase = phaseOf(b); fight.nextSummon = t + 10; fight.summonWarned = false; fight.nextJudge = t + (B.phases[fight.phase].judgementEvery || 12);
      events.push({ t: 'bossFight', on: true, id: b.id, at: [r1(b.x), r1(b.z)], phase: fight.phase });
      for (const s of ctx.seats.keys()) say(s, 'The Iron Regent turns to fight!', 'bad', [b.x, b.z]);
      return;
    }
    if (t - fight.quietAt > B.reset) { endFight('quiet'); return; }
    // phases (a phase reached stays for the fight: his 3,500 a second back never steps him back to an earlier one)
    const ph = Math.max(fight.phase, phaseOf(b));
    if (ph !== fight.phase) {
      fight.phase = ph; const P = B.phases[ph];
      events.push({ t: 'bossPhase', id: b.id, phase: ph, name: P.name, about: P.about, at: [r1(b.x), r1(b.z)] });
      fight.nextJudge = Math.min(fight.nextJudge, t + (P.judgementEvery || 12));
    }
    const P = B.phases[fight.phase];
    // the last stand: his blows come faster (refreshed while it lasts)
    if (P.haste) ctx.powers?.setFx(b, 'laststand', t + 1, { haste: P.haste });
    // his advisers: a warning ring where they will stand, then three come for 120 s (at most six called at once)
    const S0 = B.summon;
    fight.called = fight.called.filter(id => { const u = byId.get(id); return u && !u.dead; });
    if (!fight.summonWarned && t >= fight.nextSummon - S0.warn) {
      fight.summonWarned = true;
      fight.summonAt = summonSpots(b);
      events.push({ t: 'bossWarn', k: 'summon', id: b.id, spots: fight.summonAt.map(p => [r1(p[0]), r1(p[1])]), r: 2.5, warn: S0.warn, at: [r1(b.x), r1(b.z)] });
    }
    if (t >= fight.nextSummon) {
      fight.nextSummon = t + (P.summonEvery || S0.every); fight.summonWarned = false;
      const room = S0.maxAlive - fight.called.length, ids = [];
      for (const [x, z] of (fight.summonAt || summonSpots(b)).slice(0, Math.max(0, Math.min(S0.n, room)))) {
        const u = spawnAt(S0.kind, x, z, SIDE.KEEP, { keep: true });
        if (!u) continue;
        u.until = t + S0.secs; u.called = true; u.leash = 60; u.mode = 'idle'; u.home = [b.x, b.z];
        fight.called.push(u.id); ids.push(u.id);
      }
      if (ids.length) {
        events.push({ t: 'bossCall', id: b.id, ids, n: ids.length, at: [r1(b.x), r1(b.z)], secs: S0.secs });
        for (const s of ctx.seats.keys()) say(s, `The Iron Regent calls ${ids.length} High Advisers to his side.`, 'bad', [b.x, b.z]);
      }
    }
    // the Judgement (from the second phase): a ring under the thickest knot of his foes, then his blow on everyone in it
    const J = B.judgement;
    for (let k = fight.judges.length - 1; k >= 0; k--) {
      const j = fight.judges[k]; if (t < j.at) continue;
      fight.judges.splice(k, 1);
      const hit = playersNear(j.x, j.z, j.r);
      for (const o of hit) ctx.combat.hit(b, o, false, { dmg: b.dmg, atk: b.atk, bonus: 0, crit: 1, by: b.id, seat: b.seat, hero: false, spell: true, power: 'judgement' }, false);
      events.push({ t: 'bossJudge', id: b.id, at: [r1(j.x), r1(j.z)], r: j.r, n: hit.length });
    }
    if (P.judgementEvery && t >= fight.nextJudge) {
      fight.nextJudge = t + P.judgementEvery;
      const marks = playersNear(b.x, b.z, J.reach);
      if (marks.length) {
        let best = marks[0], bn = -1;
        for (const o of marks) { let n = 0; for (const p of marks) if ((p.x - o.x) ** 2 + (p.z - o.z) ** 2 <= J.r * J.r) n += p.hd ? 3 : 1; if (n > bn) { bn = n; best = o; } }
        const j = { x: best.x, z: best.z, r: J.r, at: t + J.warn };
        fight.judges.push(j);
        events.push({ t: 'bossWarn', k: 'judge', id: b.id, at: [r1(j.x), r1(j.z)], r: j.r, warn: J.warn });
      }
    }
  }
  function summonSpots(b) {
    const out = [], R = B.summon.radius;
    for (let k = 0; k < B.summon.n; k++) {
      const a = (k / B.summon.n) * Math.PI * 2 + ctx.rand() * 0.6;
      let x = b.x + Math.cos(a) * R * 0.6, z = b.z + Math.sin(a) * R * 0.6;
      const c = ctx.grid.cellAt(x, z);
      if (c < 0 || !ctx.grid.walkable(c)) { const n = ctx.grid.nearestWalkable(ctx.grid.cellAt(b.x, b.z), 4); if (n >= 0) [x, z] = ctx.grid.centre(n); else [x, z] = [b.x, b.z]; }
      out.push([x, z]);
    }
    return out;
  }
  function endFight(why) {
    if (!fight.on) return;
    fight.on = false; fight.judges.length = 0; fight.summonWarned = false;
    for (const id of fight.called) { const u = byId.get(id); if (u && !u.dead) ctx.combat.die(u, null, 'expired'); }
    fight.called.length = 0;
    events.push({ t: 'bossFight', on: false, id: keep.boss, why });
  }

  // ---------------------------------------------------------------- who did what
  function onDeath(u, by, why) {
    if (why !== 'killed' && why !== 'starved' && why !== 'fallen') return;
    const bs = by?.seat;
    if (u.seat < 0 && bs != null && bs >= 0) { const o = T(bs); o.kills++; if (u.guard || u.called || u.boss) o.keepKills++; if (u.boss) o.lastBlow = true; }
    if (u.seat >= 0 && !u.hd && why === 'killed') T(u.seat).lost++;
    if (u.id === keep.boss) { won = ctx.time(); endFight('won'); }
  }
  ctx.combat.onDeath(onDeath);
  /** Damage on the Iron Regent, by seat (the win screen's "who did what"). */
  function bossHit(seat, n) { if (seat != null && seat >= 0 && n > 0) T(seat).bossDmg += n; }
  /** The shared summary every player sees at the end (win or lose): the world and each seat. */
  function summary(why) {
    const A = ctx.ages?.ages || null;
    const seats = ctx.seats.map((st, s) => {
      const em = ctx.works?.emp(s), h = ctx.heroes?.of(s), o = T(s);
      const E = em?.E;
      return {
        seat: s, name: st.name, team: st.team,
        empire: E && E.started ? { age: E.age, ageName: A?.[E.age - 1]?.name || `Age ${E.age}`, people: Math.round(E.people || 0), buildings: [...(ctx.works.town.buildings.values())].filter(b => b.seat === s && !b.removed && b.kind !== 'road').length, fallen: !!E.fallen } : null,
        hero: h ? { cls: h.hd.cls, level: h.hd.level, lives: h.hd.lives, fallen: !!h.hd.fallen } : null,
        kills: o.kills, keepKills: o.keepKills, bossDmg: Math.round(o.bossDmg), lost: o.lost, lastBlow: !!o.lastBlow,
        quests: ctx.quests?.doneBy?.(s) ?? 0,
      };
    });
    return { why, time: Math.round(ctx.time()), strength: ctx.foes?.strength || 1, difficulty: ctx.combat.diff().name, garrison: keep.spots.filter(s => s.unit && !byId.get(s.unit)?.dead).length, seats };
  }

  function step() {
    const t = ctx.time();
    if (rebuild) rebuildOld();
    if (!raised) raiseAll();
    for (const s of keep.spots) {
      if (s.back != null) { if (t >= s.back) { raiseGuard(s); events.push({ t: 'respawn', kind: s.kind, at: s.at }); } continue; }
      const u = byId.get(s.unit);
      if (!u || u.dead) { s.back = t + KP.respawn; s.unit = null; }
    }
    if (won == null) stepFight(t);
  }

  function saveState() {
    return { version: 2, spots: keep.spots.map(s => ({ ...s })), boss: keep.boss, dead: [...keep.dead], layoutBoss: keep.layoutBoss || null, raised, won,
      fight: { ...fight, judges: fight.judges.map(j => ({ ...j })), called: [...fight.called], summonAt: fight.summonAt ? fight.summonAt.map(p => [...p]) : null },
      tally: [...tally].map(([s, o]) => [s, { ...o }]) };
  }
  /** st: this module's save, or (format ≤ 4) the R3 keep { spots (30), boss, dead }: then the old guards leave on the next step. */
  function loadState(st) {
    keep.spots.length = 0; keep.spots.push(...(st?.spots || []).map(s => ({ ...s })));
    keep.boss = st?.boss ?? null; keep.dead = [...(st?.dead || [])]; keep.layoutBoss = st?.layoutBoss || undefined;
    tally.clear(); for (const [s, o] of st?.tally || []) tally.set(+s, { ...o });
    if (st?.version === 2) {
      raised = !!st.raised; won = st.won ?? null;
      Object.assign(fight, st.fight || {}); fight.judges = (st.fight?.judges || []).map(j => ({ ...j })); fight.called = [...(st.fight?.called || [])];
    } else { raised = true; rebuild = true; won = null; }
  }

  return { keep, fight, tally, step, summary, bossHit, saveState, loadState, boss, endFight,
    get won() { return won; },
    record: () => {
      const b = boss();
      return { boss: keep.boss, fight: fight.on, phase: fight.phase, nextSummon: fight.on ? Math.max(0, Math.round(fight.nextSummon - ctx.time())) : null, called: fight.called.length,
        hp: b ? Math.round(b.hp) : 0, maxHp: b ? Math.round(b.maxHp) : 0, garrison: keep.spots.filter(s => s.unit && !byId.get(s.unit)?.dead).length, garrisonAll: keep.spots.length };
    },
  };
}
