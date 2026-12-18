// Crownmarch — the random events (R7): the reference's 56 s roll (Trigger_Random_Events) — the Black Obelisk, rats, plague,
// baby boom, rebel camps — the obelisk's 600 s, the rebel camps growing every 89 s (Equipment_Camp_Grow: workers, their four
// buildings, war bands, guards) and their bands sent out every 20 s, and the deserters' army (RebellionArmy). Pure and seeded.
//
//   const HP = createHappen(ctx, QD, rules)     HP.step(dt)   HP.record()   HP.spots()   HP.plague() → 0 | 1 plague | 2 baby boom
//   HP.placeObelisk(lair) / HP.placeCamp(lair)      the lairs' jobs (foes.js stepLairs, the window rule)
//   eventOf(QD, roll) → 'obelisk' | 'rats' | 'plague' | 'camp' | 'boom' | null       ratsLoss(food, roll)
import { creepLevel, pickCreep, paceOf } from './foes.js';
import { SIDE } from './combat.js';

/** What a 1–100 roll means (before its conditions). */
export function eventOf(QD, roll) { for (const o of QD.events.odds) if (roll <= o.to) return o.kind; return null; }
/** Rats: food − ⌊food · roll / 14⌋ (the reference's integer maths; roll 6–10 → 43–71 % eaten). → the food eaten */
export const ratsLoss = (food, roll, div = 14) => Math.trunc((Math.floor(food) * roll) / div);

export function createHappen(ctx, QD, rules) {
  const { grid, M, units, byId, events, rand } = ctx;
  const now = () => ctx.time();
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });
  const allSeats = () => ctx.seats.map((_, i) => i);
  /** A big event, said in plain words with where and what to do: the page shows it as a banner (Look goes there). */
  const tell = (seat, title, text, tone = 'bad', at = null) => events.push({ t: 'say', seat, text, kind: 'event', title, tone, at });
  const randInt = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const r1 = v => Math.round(v * 10) / 10;
  const E = QD.events, OB = QD.obelisk, RC = QD.rebelCamps;
  const strength = () => ctx.foes?.strength || 1;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const kd = () => ctx.combat?.diff().kd ?? 10;
  const rebelAt = a => pickCreep(rules.lairs.rebels, creepLevel(strength(), a));

  let rollAt = E.every, growAt = RC.grow, attackAt = RC.attack, huntAt = 0, desAt = 0;
  // the Black Obelisk: spawn 0 (none) · 2 (queued for a lair) · 3 (standing); rearmAt: when a new one may be rolled again
  const ob = { spawn: 0, unit: null, until: 0, guards: [], rearmAt: 0, at: null };
  let campQueued = false;
  const camps = [];          // { unit, mana, at }
  const bands = [];          // { ids, hunted, camp }
  const deserters = { ids: [], hunted: null };
  let plague = { kind: 0, until: 0, roll: 0 };
  const counts = { rolls: 0, byRoll: { obelisk: 0, rats: 0, plague: 0, camp: 0, boom: 0, none: 0 }, fired: { obelisk: 0, rats: 0, plague: 0, camp: 0, boom: 0 }, obeliskDone: 0, obeliskBroken: 0, campsPlaced: 0, campsDropped: 0, bandsOut: 0, workers: 0, built: 0, deserted: 0 };

  function spawnAt(kind, x, z, seat, opts = {}) {
    const id = ctx.spawn(kind, x, z, seat, opts); if (id < 0) return null;
    const u = byId.get(id); u.home = [u.x, u.z]; return u;
  }
  const ring = (x, z, k, n, r) => { const a = (k / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; };
  const d2 = (u, x, z) => (u.x - x) ** 2 + (u.z - z) ** 2;
  const alive = id => { const u = byId.get(id); return u && !u.dead ? u : null; };

  // ---------------------------------------------------------------- the 56 s roll
  /** One roll: what it is and whether it fires (its conditions). → { roll, kind, fired } */
  function roll(r = randInt(1, 100)) {
    const kind = eventOf(QD, r);
    counts.rolls++; counts.byRoll[kind || 'none']++;
    let fired = false;
    if (kind === 'obelisk') { if (ob.spawn === 0 && now() >= ob.rearmAt && kd() > 0) { ob.spawn = 2; fired = true; } }
    else if (kind === 'rats') { fired = true; rats(r); }
    else if (kind === 'plague') { if (plague.kind === 0) { plague = { kind: 1, until: now() + r * E.plagueSecs, roll: r }; fired = true; tellPlague('plague'); } }
    else if (kind === 'camp') { if (kd() > 0) { campQueued = true; fired = true; } }
    else if (kind === 'boom') { if (plague.kind === 0) { plague = { kind: 2, until: now() + r * E.boomSecs, roll: r }; fired = true; tellPlague('boom'); } }
    if (fired) counts.fired[kind]++;
    events.push({ t: 'roll', roll: r, kind, fired });
    return { roll: r, kind, fired };
  }
  const empires = () => (ctx.works ? [...ctx.works.empires.values()] : []);
  function rats(r) {
    for (const em of empires()) {
      const lost = ratsLoss(em.E.food, r, E.ratsDiv);
      em.E.food -= lost;
      events.push({ t: 'rats', seat: em.seat, lost, roll: r });
      tell(em.seat, 'Rats in your stores', `They ate ${lost.toLocaleString('en-GB')} food (${Math.round(100 * r / E.ratsDiv)}% of it). Your farms fill the stores again.`, 'bad');
    }
  }
  function tellPlague(kind) {
    const secs = Math.round(plague.until - now());
    for (const em of empires()) {
      events.push({ t: kind, seat: em.seat, secs, roll: plague.roll });
      tell(em.seat, kind === 'plague' ? 'Plague in your towns' : 'A baby boom', kind === 'plague' ? `For ${secs} s every house loses 2% of its people every 7.5 s. It passes by itself.` : `For ${secs} s every house gains 3% more people every 7.5 s.`, kind === 'plague' ? 'bad' : 'good');
    }
  }
  function stepPlague(t) {
    if (plague.kind && t >= plague.until) {
      const was = plague.kind; plague = { kind: 0, until: 0, roll: 0 };
      // (the reference's end message goes to a leftover player variable; ours tells every empire)
      for (const em of empires()) { events.push({ t: was === 1 ? 'plagueEnd' : 'boomEnd', seat: em.seat }); say(em.seat, was === 1 ? 'The plague has left your towns.' : 'The baby boom is over.', 'info'); }
    }
  }

  // ---------------------------------------------------------------- the Black Obelisk
  function placeObelisk(l) {
    if (ob.spawn !== 2) return false;
    const u = spawnAt('black_obelisk', l.x, l.z, SIDE.KEEP);
    if (!u) return false;
    u.mode = 'hold'; u.obelisk = true;
    ob.unit = u.id; ob.spawn = 3; ob.until = now() + OB.secs; ob.at = [r1(u.x), r1(u.z)]; ob.guards = [];
    const table = 1 + Math.floor(rand() * 5);
    for (let k = 0; k < OB.guards; k++) {
      // nine on a 20 m ring at 0°, 36° … 288° (the reference's spacing)
      const a = (k * 36) * Math.PI / 180, x = u.x + Math.cos(a) * OB.ring, z = u.z + Math.sin(a) * OB.ring;
      const g = spawnAt(pickCreep(rules.lairs.tables[table], creepLevel(strength(), OB.guardA)), x, z, SIDE.CREEPS);
      if (g) { g.mode = 'idle'; g.leash = 30; g.obeliskGuard = true; ob.guards.push(g.id); }
    }
    counts.fired.obeliskPlaced = (counts.fired.obeliskPlaced || 0) + 1;
    events.push({ t: 'obelisk', phase: 'up', id: u.id, at: ob.at, until: ob.until, where: ctx.placeName?.(u.x, u.z) });
    for (const s of allSeats()) tell(s, 'A Black Obelisk has risen', `${cap(ctx.placeName?.(u.x, u.z) || 'In the wilds')}. Break it within 10 minutes (500 life; nine creeps guard it), or the Regent's Strength grows by 2.`, 'bad', ob.at);
    return true;
  }
  function stepObelisk(t) {
    if (ob.spawn !== 3) return;
    const u = byId.get(ob.unit);
    if (!u || u.dead) return;             // (its death: onDeath)
    if (t >= ob.until) {
      // it stood its time: every creep within 50 m vanishes with it, the Strength grows by 2
      for (const o of units) if (!o.dead && o.seat === SIDE.CREEPS && d2(o, u.x, u.z) <= OB.clear * OB.clear) { o.dead = true; o.gone = true; o.state = 'dead'; }
      u.dead = true; u.gone = true; u.state = 'dead';
      if (ctx.foes) ctx.foes.strength = strength() + OB.strength;
      counts.obeliskDone++;
      events.push({ t: 'obelisk', phase: 'done', at: ob.at }, { t: 'strength', value: strength(), why: 'obelisk' });
      for (const s of allSeats()) tell(s, 'The Black Obelisk is complete', `It stood its 10 minutes: the Regent's Strength grows to ${strength()}.`, 'bad', ob.at);
      ob.spawn = 0; ob.unit = null; ob.rearmAt = t + OB.rearm; ob.guards = [];
    }
  }

  // ---------------------------------------------------------------- rebel camps
  function placeCamp(l) {
    if (!campQueued) return false;
    campQueued = false;
    const live = camps.filter(c => alive(c.unit));
    if (live.length > RC.max) { counts.campsDropped++; return true; }          // (the reference: dropped when more than 2 stand)
    const u = spawnAt('rebel_camp', l.x, l.z, SIDE.REBELS);
    if (!u) return false;
    u.mode = 'hold'; u.rebelCamp = true;
    camps.push({ unit: u.id, mana: 0, at: [r1(u.x), r1(u.z)] });
    counts.campsPlaced++;
    events.push({ t: 'rebelCamp', phase: 'up', id: u.id, at: [r1(u.x), r1(u.z)], where: ctx.placeName?.(u.x, u.z) });
    for (const s of allSeats()) tell(s, 'The Rebels pitched a camp', `${cap(ctx.placeName?.(u.x, u.z) || 'In the wilds')}. Burn it down (250 life) before it raises towers and sends war bands.`, 'bad', [u.x, u.z]);
    return true;
  }
  const isGround = u => !u.dead && u.seat === SIDE.REBELS && !ctx.combat?.row(u.kind).structure && !u.captain && !u.keep && !u.guard;
  function grow() {
    for (const c of camps) {
      const cu = alive(c.unit); if (!cu) continue;
      const R2 = RC.reach * RC.reach, B2 = RC.bandReach * RC.bandReach;
      // 1. a worker when fewer than 4 stand near and the camp's mana is full
      const workers = units.filter(o => !o.dead && o.kind === 'rebel_worker' && d2(o, cu.x, cu.z) <= R2);
      if (workers.length < RC.workers && c.mana >= RC.mana) {
        const w = spawnAt('rebel_worker', cu.x + 4, cu.z + 4, SIDE.REBELS);
        if (w) { w.mode = 'idle'; w.rebelWorker = c.unit; workers.push(w); counts.workers++; }
        c.mana = 0;
      }
      // 2. every worker near gets a building to raise (d from a random real: the first of a tick usually none, the reference)
      let d = 1 + rand() * 7;
      for (const w of workers) {
        if (Number.isInteger(d) && d >= 1 && d <= 8 && !w.build) {
          const kind = RC.build[d], dist = 4 * d + 30, a = (45 * d) * Math.PI / 180;
          const x = cu.x + Math.cos(a) * dist, z = cu.z + Math.sin(a) * dist, cell = grid.cellAt(x, z);
          const taken = units.some(o => !o.dead && o.rebelBuilt && d2(o, x, z) < 16);
          if (!taken && cell >= 0 && grid.walkable(cell)) {
            w.build = { kind, at: [r1(x), r1(z)] };
            ctx.order([w.id], x, z, { mode: 'move' });
          }
        }
        d += 2; if (d > 8) d = 1;
      }
      // 3. a war band when fewer than 5 are out: 4 Rebels + the Warchief + 1 a barracks near; then every free Rebel near joins
      const out = bands.filter(b => b.ids.some(alive)).length;
      if (out < RC.bands) {
        const ids = [];
        const barracks = units.filter(o => !o.dead && o.kind === 'rebel_barracks' && !o.raising && d2(o, cu.x, cu.z) <= B2).length;
        for (let k = 0; k < RC.bandBase + barracks; k++) { const [x, z] = ring(cu.x, cu.z, k, RC.bandBase + barracks + 1, 6); const r = spawnAt(rebelAt(0), x, z, SIDE.REBELS); if (r) ids.push(r.id); }
        const [cx, cz] = ring(cu.x, cu.z, RC.bandBase + barracks, RC.bandBase + barracks + 1, 6);
        const chief = spawnAt('warchief', cx, cz, SIDE.REBELS, { captain: true, level: strength() });
        if (chief) ids.push(chief.id);
        const inBand = new Set(bands.flatMap(b => b.ids));
        for (const o of units) if (isGround(o) && o.deserter == null && !inBand.has(o.id) && !ids.includes(o.id) && o.kind !== 'rebel_worker' && !o.rebelGuard && !o.questEscort && !o.quest && d2(o, cu.x, cu.z) <= B2) ids.push(o.id);
        for (const id of ids) { const o = byId.get(id); o.mode = 'amove'; o.band = true; }
        const b = { ids, hunted: ctx.foes?.pickHunted?.() || null, camp: c.unit };
        bands.push(b); counts.bandsOut++;
        events.push({ t: 'rebelBand', n: ids.length, at: [r1(cu.x), r1(cu.z)], camp: c.unit, strength: strength() });
      }
      // 4. guards when fewer than 5 stand
      const guards = units.filter(o => !o.dead && o.rebelGuard === c.unit).length;
      if (guards < RC.guardsUnder) for (let k = 0; k < RC.guardsAdd; k++) { const [x, z] = ring(cu.x, cu.z, k + guards, 6, 9); const g = spawnAt(rebelAt(0), x, z, SIDE.REBELS); if (g) { g.mode = 'idle'; g.rebelGuard = c.unit; g.leash = 30; } }
    }
  }
  /** Workers who reached their spot raise the building (60 s: it grows to its full life and shoots once finished). */
  function stepBuilders(t, dt) {
    for (const w of units) {
      if (w.dead || w.kind !== 'rebel_worker' || !w.build) continue;
      if (d2(w, w.build.at[0], w.build.at[1]) <= 3.5 * 3.5 || (w.state !== 'move' && d2(w, w.build.at[0], w.build.at[1]) <= 10 * 10)) {
        const taken = units.some(o => !o.dead && o.rebelBuilt && d2(o, w.build.at[0], w.build.at[1]) < 16);
        if (!taken) {
          const s = spawnAt(w.build.kind, w.build.at[0], w.build.at[1], SIDE.REBELS);
          if (s) { s.mode = 'hold'; s.rebelBuilt = true; s.raising = t + RC.buildSecs; s.civil = true; s.hp = s.maxHp * 0.1; counts.built++; events.push({ t: 'rebelBuild', id: s.id, kind: s.kind, at: [r1(s.x), r1(s.z)] }); }
        }
        w.build = null;
      } else if (w.state !== 'move') w.build = null;
    }
    for (const s of units) {
      if (s.dead || !s.raising) continue;
      s.hp = Math.min(s.maxHp, s.hp + s.maxHp * 0.9 * dt / RC.buildSecs);
      if (t >= s.raising) { s.raising = 0; s.civil = false; s.hp = Math.max(s.hp, s.maxHp * 0.999); }
    }
  }
  /** War bands: each sent at its hunted unit every 20 s (a new one picked every 90 s). */
  function sendBands(t) {
    const reHunt = t >= huntAt; if (reHunt) huntAt = t + RC.hunt;
    for (let k = bands.length - 1; k >= 0; k--) {
      const b = bands[k]; b.ids = b.ids.filter(alive);
      if (!b.ids.length) { bands.splice(k, 1); continue; }
      if (reHunt || !b.hunted) b.hunted = ctx.foes?.pickHunted?.() || b.hunted;
      const to = b.hunted && ctx.foes?.huntedAt?.(b.hunted);
      const free = b.ids.filter(id => byId.get(id).state !== 'fight');
      if (to && free.length) ctx.order(free, to[0], to[1], { mode: 'amove', side: 'raiders', loose: true });
    }
  }

  // ---------------------------------------------------------------- deserters: the Rebels' army (RebellionArmy → HuntedUnit[5])
  function addDeserter(u) { deserters.ids.push(u.id); counts.deserted++; u.mode = 'amove'; desAt = Math.min(desAt, now() + 1); }
  function sendDeserters(t) {
    if (t < desAt) return;
    desAt = t + QD.deserters.reorder;
    deserters.ids = deserters.ids.filter(alive);
    if (!deserters.ids.length) return;
    if (!deserters.hunted || !ctx.foes?.huntedAt?.(deserters.hunted) || Math.floor(t / RC.hunt) !== Math.floor((t - QD.deserters.reorder) / RC.hunt)) deserters.hunted = ctx.foes?.pickHunted?.() || null;
    const to = deserters.hunted && ctx.foes?.huntedAt?.(deserters.hunted);
    const free = deserters.ids.filter(id => byId.get(id).state !== 'fight');
    if (to && free.length) ctx.order(free, to[0], to[1], { mode: 'amove', side: 'raiders', loose: true });
  }

  function onDeath(u) {
    if (u.id === ob.unit && ob.spawn === 3) {
      counts.obeliskBroken++;
      events.push({ t: 'obelisk', phase: 'broken', at: ob.at });
      for (const s of allSeats()) tell(s, 'The Black Obelisk is broken', `The Regent's Strength stays as it is.`, 'good', ob.at);
      ob.spawn = 0; ob.unit = null; ob.rearmAt = now() + OB.rearm; ob.guards = [];
    }
    if (u.rebelCamp) {
      events.push({ t: 'rebelCamp', phase: 'down', id: u.id, at: [r1(u.x), r1(u.z)] });
      for (const s of allSeats()) say(s, 'A rebel camp is burnt down.', 'good', [u.x, u.z]);
    }
  }

  function step(dt) {
    const t = now();
    if (t >= rollAt) { rollAt = t + E.every / paceOf(ctx.tn); roll(); }
    stepPlague(t);
    stepObelisk(t);
    for (const c of camps) c.mana = Math.min(RC.mana, c.mana + dt * 1);
    if (t >= growAt) { growAt = t + RC.grow / paceOf(ctx.tn); grow(); }
    if (t >= attackAt) { attackAt = t + RC.attack; sendBands(t); }
    stepBuilders(t, dt);
    sendDeserters(t);
    for (let k = camps.length - 1; k >= 0; k--) if (!alive(camps[k].unit)) camps.splice(k, 1);
  }

  function record() {
    const o = ob.spawn === 3 ? alive(ob.unit) : null;
    return {
      obelisk: o ? { id: o.id, at: ob.at, left: Math.max(0, ob.until - now()), life: Math.round(100 * o.hp / o.maxHp), guards: ob.guards.filter(alive).length } : null,
      obeliskQueued: ob.spawn === 2,
      camps: camps.map(c => { const u = alive(c.unit); if (!u) return null; const bs = units.filter(b => !b.dead && b.rebelBuilt && d2(b, u.x, u.z) <= RC.reach * RC.reach); return { id: u.id, at: c.at, life: Math.round(100 * u.hp / u.maxHp), towers: bs.filter(b => b.kind !== 'rebel_barracks').length, barracks: bs.filter(b => b.kind === 'rebel_barracks').length }; }).filter(Boolean),
      campQueued, bands: bands.map(b => ({ n: b.ids.length, at: (() => { const u = alive(b.ids[0]); return u ? [r1(u.x), r1(u.z)] : null; })() })).filter(b => b.n),
      plague: plague.kind ? { kind: plague.kind === 1 ? 'plague' : 'boom', left: Math.max(0, plague.until - now()) } : null,
      nextRoll: rollAt, deserters: deserters.ids.length,
    };
  }
  /** Mark the Map: the rebel camps and the obelisk. */
  function spots() {
    const out = [];
    const o = ob.spawn === 3 ? alive(ob.unit) : null; if (o) out.push({ at: [o.x, o.z], kind: 'obelisk', name: 'the Black Obelisk' });
    for (const c of camps) { const u = alive(c.unit); if (u) out.push({ at: [u.x, u.z], kind: 'rebelCamp', name: 'Rebel camp' }); }
    return out;
  }

  function saveState() {
    return { rollAt, growAt, attackAt, huntAt, desAt, ob: { ...ob, guards: [...ob.guards] }, campQueued, camps: camps.map(c => ({ ...c })), bands: bands.map(b => ({ ...b, ids: [...b.ids] })), deserters: { ids: [...deserters.ids], hunted: deserters.hunted }, plague: { ...plague }, counts: JSON.parse(JSON.stringify(counts)) };
  }
  function loadState(st) {
    if (!st) return;
    ({ rollAt, growAt, attackAt, huntAt, desAt, campQueued } = st);
    Object.assign(ob, st.ob); camps.length = 0; camps.push(...st.camps); bands.length = 0; bands.push(...st.bands);
    deserters.ids = [...st.deserters.ids]; deserters.hunted = st.deserters.hunted; plague = { ...st.plague }; Object.assign(counts, st.counts);
  }

  return { step, roll, record, spots, onDeath, placeObelisk, placeCamp, addDeserter, saveState, loadState, counts, camps, bands, ob, deserters,
    plague: () => plague.kind, get campQueued() { return campQueued; },
    /** the lairs' "no spawn" round the obelisk and the camps (16.7 m) */
    quietAt: (x, z, r) => units.some(u => !u.dead && (u.obelisk || u.rebelCamp) && d2(u, x, z) <= r * r),
    // tests
    grow, sendBands, rats };
}
