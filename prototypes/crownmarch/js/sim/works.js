// Crownmarch — the empire running inside the sim (R2): each empire seat's numbers, its town on the grid, the start wagon
// and its unpacking, workers' errands (build, chop and carry), the economy and house ticks, comfort, house fires and the
// fire crews, gates opening for your own and closing when clear, ages, worker training, starving and deserters. Pure and
// seeded like the sim it lives in (the sim worker, node tests, the room server in R4).
//
//   const W = createWorks(ctx, { data, ages })        ctx: the sim's own parts (grid, M, units, spawn, events, rand, …)
//   W.addEmpire(seat)                                  numbers + a wagon at the Crossing
//   W.command(seat, msg)                               build / line / chop / unpack / upgrade / age / train / econ / gate / pulldown
//   W.stepUnit(u, dt)                                  a unit on an errand (state 'job')
//   W.step(dt)                                         ticks, sites, upgrades, gates, fires (after the units moved)
//   W.empire(seat) → numbers for the town panel        W.record(b) → a building as the page draws it
import { startEmpire, economyTick, houseTick, houseRegen, comfortAt, fireRoll, happyEvent, ageCheck, ageStart, ageFinish, happyBand, roomOf } from './empire.js';
import { startResearch, offered, refusal as researchRefusal, start as researchStart, abort as researchAbort, labTick, finish as researchFinish, mods as researchMods, effectText, rate as researchRate } from './research.js';
import { createTown, stageOf, gateCloseRefusal, GATE } from './town.js';
import { findPath, ringCells } from './path.js';
import { BLOCK } from './grid.js';
import { fmt } from '../../../../shared/format.js';
import { enc, dec } from './save.js';
/** R10: repair — full life takes this many times the build time, and costs this share of the price. */
export const MEND = { time: 1.5, cost: 0.35 };

/** The Rebels' seat: deserters change to it (R7 gives them their camps). */
export const REBELS = -1;
/** Units that are not soldiers (they neither starve first nor desert). */
export const CIVIL = new Set(['worker', 'wagon', 'folk']);
const BIG_TREES = new Set(['ancient_oak']);

/** The trunks on the grid: cell → tree index (−1 none). */
export function trunkCells(grid, M) { const a = new Int32Array(grid.N).fill(-1); M.trees.forEach((t, i) => { a[t.cell] = i; }); return a; }
/** A tree falls: its trunk cell (and a giant's spread) stop blocking, unless another standing trunk is right there.
 *  The sim and the page's mirror both call this, so their grids agree. */
export function fellTree(grid, M, trunkAt, felled, i) {
  felled[i] = 1;
  const t = M.trees[i], [ti, tj] = grid.ij(t.cell);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const c = grid.idx(ti + di, tj + dj); if (c < 0 || !(grid.block[c] & BLOCK.TREE)) continue;
    if (c !== t.cell && !BIG_TREES.has(t.species)) continue;
    let other = false;
    const [qi, qj] = grid.ij(c);
    for (let ej = -1; ej <= 1 && !other; ej++) for (let ei = -1; ei <= 1; ei++) { const q = grid.idx(qi + ei, qj + ej); if (q >= 0 && trunkAt[q] >= 0 && trunkAt[q] !== i && !felled[trunkAt[q]] && (q === c || BIG_TREES.has(M.trees[trunkAt[q]].species))) { other = true; break; } }
    if (!other) grid.setBlock(c, BLOCK.TREE, false);
  }
}

export function createWorks(ctx, { data, ages, unitRows = null, research = null }) {
  const UR = unitRows || {};
  const RS = research;                    // R5: data/research.json (null in the R2 tests: no lab, no strengths)
  const { grid, M, units, events, rand, tn, ACT } = ctx;
  const town = createTown({ grid, M, data, ages, research });
  const K = data.kinds, TIERS = data.houses.tiers;
  const empires = new Map();              // seat → { E, seat, … }
  const treeWood = new Float32Array(M.trees.length);
  const felled = new Uint8Array(M.trees.length);
  const trunkAt = trunkCells(grid, M);
  M.trees.forEach((t, i) => { treeWood[i] = Math.round(t.h * 10); });
  const fires = [];
  let nextFire = 1, econAt = 0, houseAt = 0, comfortDirty = true, comfortSources = [], comfortAt1 = 0, gateAt = 0, syncAt = 0, labAt = 0, careAt = 0;
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });

  // ---------------------------------------------------------------- empires
  function addEmpire(seat) {
    const E = startEmpire(ctx.T);
    if (RS) { E.research = startResearch(RS); E.sci = 0; }
    const n = empires.size, c = M.places.crossing.at;
    // wagons wait round the Crossing's camp, one per empire (any number: a spiral of spots)
    const a = n * 2.4, r = 6 + n * 3.5;
    const wagon = ctx.spawn('wagon', c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, seat);
    const em = { seat, E, wagon, trainQ: [] };
    empires.set(seat, em);
    events.push({ t: 'empire', seat, wagon });
    return em;
  }
  const emp = seat => empires.get(seat);

  // ---------------------------------------------------------------- the page's commands
  function command(seat, m) {
    const em = emp(seat); if (!em) return { ok: false, reason: 'Not an empire.' };
    const E = em.E;
    switch (m.t) {
      case 'unpack': return unpack(em, m.profile);
      // R5: the science lab, the strength of an empire that began before strengths
      case 'research': return startProject(em, m.line);
      case 'abort': {
        if (!E.research?.proj) return { ok: false, reason: 'The lab has no project.' };
        const p = researchAbort(E.research); events.push({ t: 'research', seat, line: p.line, abort: true });
        say(seat, `${RS.lines[p.line].name} research dropped: ${fmt(p.need - Math.max(0, p.left))} points and ${fmt(p.paid)} gold lost.`, 'info');
        return { ok: true };
      }
      // R5: the airship takes chosen people aboard / sets them down
      case 'board': { const sh = ctx.byId.get(m.ship); if (!sh || sh.seat !== seat) return { ok: false, reason: 'Not your airship.' }; return ctx.board(m.ids || [], m.ship); }
      case 'land': { const sh = ctx.byId.get(m.ship); if (!sh || sh.seat !== seat) return { ok: false, reason: 'Not your airship.' }; return ctx.land(m.ship); }
      case 'profile': {
        if (!RS) return { ok: false, reason: 'No strengths here.' };
        if (E.profile) return { ok: false, reason: 'Your empire has its strength already.' };
        if (!RS.profiles[m.profile] || m.profile === '_doc' || m.profile === 'order') return { ok: false, reason: 'No such strength.' };
        setProfile(em, m.profile);
        return { ok: true };
      }
      case 'build': {
        const b = town.place(E, seat, m.kind, m.ci, m.cj, { time: ctx.time() });
        if (!b) return { ok: false, reason: town.check(E, seat, m.kind, m.ci, m.cj).reason };
        placed(b); assign(m.ids, [b], m.queue);
        return { ok: true, ids: [b.id] };
      }
      case 'line': {
        const L = town.checkLine(E, seat, m.kind, m.cells);
        if (!L.ok) return { ok: false, reason: L.reason };
        const bs = town.placeLine(E, seat, m.kind, m.cells, { time: ctx.time() });
        for (const b of bs) placed(b);
        assign(m.ids, bs, m.queue);
        return { ok: true, ids: bs.map(b => b.id), note: L.reason };
      }
      case 'chop': return chop(m.ids, m.tree, seat);
      // R10: Repair — chosen workers mend a hurt building (yours, or one shared with you): life back at 1.5× its build time from
      // nothing to full, for 35 % of its price over the whole of its life, paid as the life comes back (Warcraft's own repair rule
      // — the reference leaves repair to the engine; ours: a crew shares the work as on a site)
      case 'mend': {
        const b = town.buildings.get(m.id); if (!b || b.seat !== seat || b.removed) return { ok: false, reason: 'Not yours.' };
        if (b.site) return { ok: false, reason: 'It is still being built: workers build it.' };
        if (b.life >= b.maxLife) return { ok: false, reason: 'It is not hurt.' };
        if (b.kind === 'road') return { ok: false, reason: 'Roads need no repair.' };
        const ws = (m.ids || []).filter(id => { const u = ctx.byId.get(id); return u && !u.dead && u.kind === 'worker' && u.seat === seat; });
        if (!ws.length) return { ok: false, reason: 'Only workers repair.' };
        for (const id of ws) startJob(ctx.byId.get(id), { kind: 'mend', target: b.id });
        return { ok: true, n: ws.length, cost: mendCost(b) };
      }
      case 'work': {
        // chosen workers go and build a site already laid out (or help one under way)
        const b = town.buildings.get(m.id); if (!b || b.seat !== seat) return { ok: false, reason: 'Not yours.' };
        if (!b.site) return { ok: false, reason: 'It is already built.' };
        const ws = (m.ids || []).filter(id => ctx.byId.get(id)?.kind === 'worker');
        if (!ws.length) return { ok: false, reason: 'Only workers build.' };
        assign(ws, [b], m.queue);
        return { ok: true };
      }
      case 'upgrade': {
        const b = town.buildings.get(m.id); if (!b || b.seat !== seat) return { ok: false, reason: 'Not yours.' };
        const why = town.checkUpgrade(E, b, m.to); if (why) return { ok: false, reason: why };
        town.startUpgrade(E, b, m.to, ctx.time()); changed(b);
        return { ok: true };
      }
      case 'age': {
        const why = ageCheck(E, ages, { cap: ctx.T.ageCap ?? ages.r2 }); if (why) return { ok: false, reason: why };
        if (!town.hasHall(seat)) return { ok: false, reason: 'Build a town hall first.' };
        ageStart(E, ages, ctx.time()); events.push({ t: 'ageStart', seat, to: E.ageUp.to });
        return { ok: true };
      }
      case 'train': {
        const why = trainCheck(E, seat, m.id, m.what || 'worker'); if (why) return { ok: false, reason: why };
        const b = town.buildings.get(m.id), U = unitRow(m.what || 'worker');
        E.gold -= U.gold; E.wood -= U.wood;
        (b.train ||= []).push({ what: m.what || 'worker', need: U.train ?? U.build ?? 10, progress: 0 });
        changed(b);
        return { ok: true };
      }
      case 'untrain': {
        // take the last one queued off (its price back, the reference's cancel)
        const b = town.buildings.get(m.id); if (!b || b.seat !== seat || !b.train?.length) return { ok: false, reason: 'Nothing is being trained.' };
        const k = m.index != null && m.index < b.train.length ? m.index : b.train.length - 1;
        const q = b.train.splice(k, 1)[0], U = unitRow(q.what);
        E.gold += U.gold; E.wood += U.wood; changed(b);
        return { ok: true };
      }
      case 'econ': {
        const clampI = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
        if (m.rations != null) E.rations = clampI(m.rations, 0, 20);
        if (m.tax != null) E.tax = clampI(m.tax, 0, 20);
        if (m.split) {
          const s = { industry: clampI(m.split.industry ?? E.split.industry, 0, 100), commerce: clampI(m.split.commerce ?? E.split.commerce, 0, 100), science: clampI(m.split.science ?? E.split.science, 0, 100) };
          for (const k of Object.keys(s)) s[k] = Math.round(s[k] / 5) * 5;          // 5 % steps (the reference's items)
          let work = s.industry + s.commerce + s.science;
          while (work > 100) { const k = ['science', 'commerce', 'industry'].find(q => s[q] > 0); s[k] -= 5; work -= 5; }
          E.split = { ...s, relax: 100 - work };
        }
        return { ok: true };
      }
      case 'gate': {
        const b = town.buildings.get(m.id); if (!b?.gate || b.seat !== seat) return { ok: false, reason: 'Not your gate.' };
        b.gate.locked = !!m.lock;
        for (const c of b.cells) if (!b.site) grid.setGatePass(c, b.gate.locked ? 0 : 1);
        changed(b);
        return { ok: true };
      }
      // R9: Retire (the reference's A07D on every soldier): chosen units of yours leave for good — no price back, no happiness
      // lost — to make room under the 75 for newer ones (heroes, the wagon and workers stay)
      case 'retire': {
        const list = (m.ids || []).map(id => ctx.byId.get(id)).filter(u => u && u.seat === seat && !u.dead && !u.hd && u.kind !== 'wagon' && u.kind !== 'worker' && !unitRow(u.kind).merc && !unitRow(u.kind).summon && !u.guided);
        if (!list.length) return { ok: false, reason: 'Only your soldiers and machines can retire.' };
        for (const u of list) { u.aboard = null; u.retired = true; kill(u, 'retired'); u.gone = true; }
        say(seat, `${fmt(list.length)} retired: room for ${fmt(list.length)} more.`, 'info');
        return { ok: true, n: list.length };
      }
      // R9: the two wonders (js/sim/wonders.js)
      case 'launch': case 'rift': return W.wonders ? W.wonders.command(seat, m) : { ok: false, reason: 'No wonders here.' };
      case 'pulldown': {
        const b = town.buildings.get(m.id); if (!b || b.seat !== seat) return { ok: false, reason: 'Not yours.' };
        // R9: a plant that would blow up is taken down safely (the reference's Demolish Plant)
        if (K[b.kind].demolish && !b.site) say(seat, `Your ${K[b.kind].name} was taken down safely: no blast.`, 'info', [b.x, b.z]);
        // a site nobody has worked on yet gives its price back; anything else is pulled down for nothing (the reference)
        if (b.site && b.progress <= 0 && !b.upgrading) { E.gold += K[b.kind].gold; E.wood += K[b.kind].wood; }
        destroy(b, { quiet: true });
        return { ok: true };
      }
    }
    return { ok: false, reason: 'Unknown order.' };
  }

  /** A unit's row: data/units.json (R3), else the R2 table. */
  const unitRow = what => UR[what] || data.units[what] || {};
  /** R10: what mending a building from where it stands to full life costs (gold, wood). */
  const mendCost = b => { const k = K[b.kind] || {}, share = Math.max(0, 1 - b.life / b.maxLife) * MEND.cost; return { gold: Math.ceil((k.gold || 0) * share), wood: Math.ceil((k.wood || 0) * share) }; };
  /** Why a building cannot train this unit now (null = it can). */
  function trainCheck(E, seat, id, what) {
    const b = town.buildings.get(id); if (!b || b.seat !== seat) return 'Not yours.';
    const k = K[b.kind];
    if (b.site) return 'Finish building it first.';
    if (b.upgrading) return `It is becoming a ${K[b.upgrading.to].name}.`;
    if (!k.trains?.includes(what)) return `A ${k.name} cannot train that.`;
    const U = unitRow(what);
    if ((U.age || 1) > E.age) return `Opens in the ${ages.ages[(U.age || 1) - 1].name}.`;
    { const tw = town.techWhy(E, U.tech); if (tw) return tw; }                        // R9: the tech tiers' elite units
    if (paused(b)) return 'A power cut: it waits for power.';
    if ((b.train?.length || 0) >= 7) return 'Seven in the queue at most.';
    if (E.gold < (U.gold || 0) || E.wood < (U.wood || 0)) return `Needs ${fmt(U.gold || 0)} gold and ${fmt(U.wood || 0)} wood (you have ${fmt(Math.floor(E.gold))} and ${fmt(Math.floor(E.wood))}).`;
    if (supply(seat) + queued(seat) + (U.supply ?? 1) > (ctx.T.supplyCap ?? 75)) return `Room for ${fmt(ctx.T.supplyCap ?? 75)} people and soldiers at most: you have ${fmt(supply(seat) + queued(seat))}.`;
    return null;
  }

  // ---------------------------------------------------------------- the wagon
  function unpack(em, profile = null) {
    const u = ctx.byId.get(em.wagon);
    if (!u || u.gone) return { ok: false, reason: 'Already unpacked.' };
    const c = grid.cellAt(u.x, u.z);
    if (c < 0 || town.forbid[c]) return { ok: false, reason: town.forbid[c] === 2 ? 'Too close to a trader town: drive on.' : "The Black Keep's land: drive on." };
    u.gone = true; u.state = 'idle'; u.dead = true;
    const ids = [];
    // the reference: 5 workers, 5 club men, 5 spear throwers at the wagon
    // (R3: the reference's Improved Club Men and Spear Throwers, the age-2 and age-4 soldiers)
    for (const [kind, n] of [['worker', 5], ['clubman2', 5], ['thrower', 5]]) if (UR[kind] || kind === 'worker') ids.push(...ctx.spawnGroup(UR[kind] ? kind : 'clubman', n, u.x + (kind === 'worker' ? 0 : kind === 'clubman2' ? -6 : 6), u.z + (kind === 'worker' ? -4 : 4), em.seat));
    events.push({ t: 'unpacked', seat: em.seat, ids, at: [u.x, u.z] });
    // R5: the empire's strength (the reference's profile, picked at the start; random when none is picked — chosen from the
    // seat and the clock, not the sim's random stream, so a game's dice stay where they were)
    if (RS && !em.E.profile) { const O = RS.profiles.order; setProfile(em, O.includes(profile) ? profile : O[(em.seat * 7 + Math.floor(ctx.time())) % O.length], !O.includes(profile)); }
    return { ok: true, ids, profile: em.E.profile };
  }

  // ---------------------------------------------------------------- R5: strengths, research, power
  /** An empire takes its strength: every unit and building of it gets the bonus at once. */
  function setProfile(em, id, random = false) {
    em.E.profile = id;
    refreshSeat(em.seat);
    events.push({ t: 'profile', seat: em.seat, profile: id, random });
    say(em.seat, `Your empire's strength: ${RS.profiles[id].name}${random ? ' (picked for you)' : ''}. ${RS.profiles[id].what}`, 'good');
  }
  /** The seat's finished science lab (one an empire), or null. */
  const labOf = seat => { for (const b of town.buildings.values()) if (b.seat === seat && !b.site && K[b.kind].lab && !b.removed) return b; return null; };
  function startProject(em, line) {
    if (!RS || !em.E.research) return { ok: false, reason: 'No research here.' };
    const lab = labOf(em.seat);
    const why = researchRefusal(RS, em.E.research, line, { lab: !!lab });
    if (why) return { ok: false, reason: why };
    researchStart(RS, em.E.research, line, ctx.time());
    events.push({ t: 'research', seat: em.seat, line, start: true, need: em.E.research.proj.need });
    return { ok: true };
  }
  /** The multipliers this seat's research and strength give (cached until either changes). */
  const modsCache = new Map();
  function modsOf(seat) {
    const em = emp(seat); if (!em || !RS || !em.E.research) return null;
    const key = JSON.stringify([em.E.research.lv, em.E.profile]);
    let c = modsCache.get(seat);
    if (!c || c.key !== key) { c = { key, m: researchMods(RS, em.E.research, em.E.profile) }; modsCache.set(seat, c); }
    return c.m;
  }
  /** A unit's numbers from its base and its empire's research and strength (spawn, a research done, a strength taken). */
  function applyMods(u) {
    const row = unitRow(u.kind); if (row.hero || u.hd || u.seat < 0 || row.merc || row.summon) return;      // (R6: a hero's mercenaries and helpers are his, not the empire's)
    const m = modsOf(u.seat); if (!m) return;
    const B = u.base ||= { hp: u.maxHp, dmg: u.dmg, armour: u.armour, cd: u.cd, range: u.range, regen: u.regen };
    const o = m.unit(row, u.kind), share = u.maxHp > 0 ? u.hp / u.maxHp : 1;
    u.maxHp = B.hp * o.life; u.hp = Math.max(Math.min(u.hp, u.maxHp), u.maxHp * share);
    u.dmg = B.dmg * o.dmg; u.armour = B.armour + o.armour; u.cd = B.cd / o.haste; u.range = B.range + o.range; u.regen = B.regen * o.regen;
    u.reach = Math.max(u.reach || 0, u.range + 5);
    const pace = tn('footSpeed', 3.33) * (row.speed || 1);
    u.speedMul = o.speed > 0 && pace > 0 ? 1 + o.speed / pace : 1;
  }
  /** A building's life and armour from its kind (or house tier) and its empire's research and strength. */
  function applyBuildingMods(b) {
    const k = K[b.kind];
    const baseLife = b.house ? TIERS[b.house.tier].life : k.life, baseArm = b.house ? TIERS[b.house.tier].armour : k.armour;
    const m = k.camp ? null : modsOf(b.seat), o = m ? m.building(k) : { life: 1, armour: 0 };
    const share = b.maxLife > 0 ? b.life / b.maxLife : 1;
    b.maxLife = baseLife * o.life; b.armour = baseArm + o.armour;
    if (!b.site) b.life = Math.max(1, Math.min(b.maxLife, b.maxLife * share));
  }
  /** What a tower shoots with now (its kind's attack, its empire's Defences / Tower Craft / Precision / Walls and Towers). */
  function towerAttack(b) {
    const a = K[b.kind]?.attack; if (!a) return null;
    const m = K[b.kind].camp ? null : modsOf(b.seat); if (!m) return a;
    const o = m.tower(K[b.kind]);
    return { ...a, dmg: a.dmg * o.dmg, cd: a.cd / o.haste, range: a.range + o.range };
  }
  /** Is this building stopped by a power cut? (the reference: every powered building pauses while need > supply) */
  const paused = b => !!K[b.kind]?.power && !!emp(b.seat)?.E.power?.off;
  /** Every unit and building of a seat to its numbers again (after research or a strength). */
  function refreshSeat(seat) {
    for (const u of units) if (u.seat === seat && !u.dead) applyMods(u);
    for (const b of town.buildings.values()) if (b.seat === seat) { applyBuildingMods(b); b.dirtyLife = true; }
  }
  /** The power an empire makes and needs (finished plants and powered buildings). */
  function powerOf(seat) {
    let supply = 0, need = 0;
    for (const b of town.buildings.values()) { if (b.seat !== seat || b.site) continue; const k = K[b.kind]; if (k.supply) supply += k.supply; if (k.power) need += k.power; }
    return { supply, need };
  }
  /** The lab's 2 s tick for every empire (the reference's Science_Lab). */
  function labStep() {
    for (const em of empires.values()) {
      const E = em.E, Rz = E.research; if (!Rz?.proj || !E.started) continue;
      const lab = labOf(em.seat); if (!lab) continue;
      const r = labTick(RS, Rz, E, E.sci || 0);
      if (r.done) {
        const f = researchFinish(RS, Rz);
        if (f.line === 'grain') E.grain = Rz.lv.grain;
        if (f.line === 'houses') E.houseLevel = Rz.lv.houses;
        refreshSeat(em.seat);
        events.push({ t: 'researched', seat: em.seat, line: f.line, level: f.level, tier: f.tier ? f.tier.unit : null, at: [lab.x, lab.z] });
        say(em.seat, `${f.name} research done: level ${fmt(f.level)} — ${effectText(RS, f.line, f.level)}.${f.tier ? ` Tier reached: the ${f.tier.unit} opens${f.tier.age ? ` with the ${ages.ages[f.tier.age - 1].name}` : ''}.` : ''}`, 'good', [lab.x, lab.z]);
      }
    }
  }
  /** Hospitals heal your hurt people (not machines) round them; idle repair wagons mend buildings (once a second). */
  function careStep() {
    for (const b of town.buildings.values()) {
      const h = K[b.kind].heals; if (!h || b.site || paused(b)) continue;
      for (const u of units) {
        if (u.dead || u.seat < 0 || u.hp >= u.maxHp || unitRow(u.kind).machine || u.hd?.reviving) continue;
        if ((u.x - b.x) ** 2 + (u.z - b.z) ** 2 > h.reach * h.reach) continue;
        u.hp = Math.min(u.maxHp, u.hp + h.rate);
      }
    }
  }
  function repairStep(u, dt) {
    const R = unitRow(u.kind).repair; if (!R || u.dead) return;
    if (u.state === 'move' || u.state === 'fight') { u.mending = null; return; }
    let b = u.mending != null ? town.buildings.get(u.mending) : null;
    if (!b || b.removed || b.site || b.life >= b.maxLife) {
      // the nearest hurt building of its side within 30 m (yours or an ally's: co-op)
      b = null; let bd = 30 * 30;
      for (const q of town.buildings.values()) { if (q.site || q.removed || q.seat < 0 || q.life >= q.maxLife || q.kind === 'road') continue; const d = (q.x - u.x) ** 2 + (q.z - u.z) ** 2; if (d < bd) { bd = d; b = q; } }
      u.mending = b ? b.id : null;
      if (!b) { u.working = false; return; }
    }
    const hx = Math.max(0, Math.abs(u.x - b.x) - b.w * grid.cell / 2), hz = Math.max(0, Math.abs(u.z - b.z) - b.d * grid.cell / 2);
    if (Math.hypot(hx, hz) > R.range) {
      // walk there the way everyone walks (an order to the spot beside it), at most every 4 s
      u.working = false;
      if (ctx.time() >= (u.mendGo || 0)) { u.mendGo = ctx.time() + 4; const keep = u.mending; ctx.order([u.id], b.x, b.z, { mode: 'move' }); u.mending = keep; }
      return;
    }
    u.working = true;
    b.life = Math.min(b.maxLife, b.life + R.rate * dt); b.dirtyLife = true;
  }

  // ---------------------------------------------------------------- sites and builders
  function placed(b) {
    // units standing where it goes step aside
    for (const u of units) {
      if (u.dead) continue;
      const c = grid.cellAt(u.x, u.z);
      if (b.cells.includes(c) && b.kind !== 'road') { const n = grid.nearestWalkable(c, 8); if (n >= 0) { [u.x, u.z] = grid.centre(n); u.px = u.x; u.pz = u.z; u.path = null; } }
    }
    events.push({ t: 'b+', b: record(b) });
    comfortDirty = true;
  }
  function changed(b) { events.push({ t: 'b', b: record(b) }); }
  /** The ids given (workers of the seat) take the sites, in order. queue: add to what they were doing. */
  function assign(ids = [], sites, queue = false) {
    for (const id of ids) {
      const u = ctx.byId.get(id); if (!u || u.dead || u.kind !== 'worker') continue;
      const list = queue && u.job?.kind === 'build' ? u.job.list : [];
      for (const b of sites) list.push(b.id);
      startJob(u, { kind: 'build', list });
    }
  }
  function startJob(u, job) { u.job = job; u.state = 'job'; u.order = 0; u.path = null; u.settled = false; u.working = false; u.bestT = ctx.time(); u.best = Infinity; }
  function stopJob(u, why = null) { u.job = null; u.state = 'idle'; u.working = false; u.path = null; u.slot = { x: u.x, z: u.z }; u.settled = true; if (why) events.push({ t: 'cannot', id: u.id, why }); }

  // ---------------------------------------------------------------- chopping
  /** tree = a tree's index, or −1: each worker the nearest standing tree within 120 m of where it stands. */
  function chop(ids = [], tree, seat) {
    if (tree >= 0 && (!M.trees[tree] || felled[tree])) return { ok: false, reason: 'That tree is gone.' };
    let n = 0, none = 0;
    for (const id of ids) {
      const u = ctx.byId.get(id); if (!u || u.dead || u.kind !== 'worker' || u.seat !== seat) continue;
      const t = tree >= 0 ? tree : nearestTree(u.x, u.z, 120);
      if (t < 0) { none++; continue; }
      startJob(u, { kind: 'chop', tree: t, phase: 'go', load: u.job?.load || 0 }); n++;
    }
    return n ? { ok: true } : { ok: false, reason: none ? 'No trees within 120 m of them.' : 'Only workers chop wood.' };
  }
  function treeGoals(i) {
    const t = M.trees[i], [ti, tj] = grid.ij(t.cell), r = BIG_TREES.has(t.species) ? 2 : 1;
    const out = [];
    for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue; const c = grid.idx(ti + di, tj + dj); if (c >= 0 && grid.passable(c)) out.push(c); }
    return out;
  }
  function nearestTree(x, z, within = 30) {
    let best = -1, bd = within * within;
    const c0 = grid.cellAt(x, z), [ci, cj] = grid.ij(c0), R = Math.ceil(within / grid.cell);
    for (let dj = -R; dj <= R; dj++) for (let di = -R; di <= R; di++) {
      const c = grid.idx(ci + di, cj + dj); if (c < 0) continue;
      const i = trunkAt[c]; if (i < 0 || felled[i]) continue;
      const t = M.trees[i], d = (t.x - x) ** 2 + (t.z - z) ** 2;
      if (d < bd && treeGoals(i).length) { bd = d; best = i; }
    }
    return best;
  }
  function fell(i) {
    fellTree(grid, M, trunkAt, felled, i);
    events.push({ t: 'tree', id: i, felled: true });
  }
  const dropOffs = seat => [...town.buildings.values()].filter(b => b.seat === seat && !b.site && K[b.kind].drop);

  // ---------------------------------------------------------------- walking an errand
  function plan(u, goals) {
    const from = grid.cellAt(u.x, u.z);
    u.path = findPath(grid, from, goals, { maxNodes: 60000 });
    u.pi = 0; u.goals = goals instanceof Set ? goals : new Set(goals); u.planAt = ctx.time();
    u.best = Infinity; u.bestT = ctx.time();
    return !!u.path;
  }
  /** Walk the planned path; → true once standing in a goal cell. */
  function follow(u, dt) {
    const here = grid.cellAt(u.x, u.z);
    if (u.goals?.has(here)) return true;
    if (!u.path) return false;
    while (u.pi < u.path.length) { const [cx, cz] = grid.centre(u.path[u.pi]); if (Math.hypot(cx - u.x, cz - u.z) < 1.1) u.pi++; else break; }
    if (u.pi >= u.path.length && !u.goals?.has(here)) { u.path = null; return false; }      // pushed off the end: plan again
    let wp = u.pi < u.path.length ? u.path[u.pi] : u.path[u.path.length - 1] ?? here;
    for (let k = u.pi + 1; k < Math.min(u.path.length, u.pi + 8); k++) { const [cx, cz] = grid.centre(u.path[k]); if (grid.sight(u.x, u.z, cx, cz, u.r)) wp = u.path[k]; else break; }
    let [wx, wz] = grid.centre(wp);
    // the straight line to the next cell clips a corner (the body is off its cell's middle): step to the middle first
    if (!grid.sight(u.x, u.z, wx, wz, u.r * 0.8)) {
      const mid = grid.passable(here) ? here : grid.nearestWalkable(here, 3);
      if (mid >= 0) { const [mx, mz] = grid.centre(mid); if (Math.hypot(mx - u.x, mz - u.z) > 0.15) { wx = mx; wz = mz; } }
    }
    ctx.moveToward(u, wx, wz, dt);
    // progress: closer to the goal along the path (a door that will not open, a crowd: plan again)
    const left = (u.path.length - u.pi) * grid.cell + Math.hypot(wx - u.x, wz - u.z);
    if (left < u.best - 0.4) { u.best = left; u.bestT = ctx.time(); }
    if (ctx.time() - u.bestT > 6) { u.path = null; u.bestT = ctx.time(); u.best = Infinity; u.stuck = (u.stuck || 0) + 1; }
    return false;
  }

  function stepUnit(u, dt) {
    const J = u.job; u.working = false;
    if (!J) { u.state = 'idle'; return; }
    const em = emp(u.seat), E = em?.E;
    if (J.kind === 'build') {
      // the nearest unfinished site of the list
      J.list = J.list.filter(id => { const b = town.buildings.get(id); return b && (b.site); });
      if (!J.list.length) { stopJob(u); return; }
      let b = town.buildings.get(J.target);
      if (!b || !b.site || !J.list.includes(b.id)) {
        b = J.list.map(id => town.buildings.get(id)).sort((p, q) => Math.hypot(p.x - u.x, p.z - u.z) - Math.hypot(q.x - u.x, q.z - u.z))[0];
        J.target = b.id; u.path = null;
      }
      if (!u.path && !(u.goals && u.goalsFor === b.id && u.goals.has(grid.cellAt(u.x, u.z)))) {
        // builders spread round the site: each takes a side cell nobody else has (nearest few of those)
        const ring = ringCells(grid, b.i0, b.j0, b.w, b.d);
        b.claims ||= new Map();
        for (const [cc, id] of b.claims) { const o = ctx.byId.get(id); if (!o || o.dead || o.job?.target !== b.id || id === u.id) b.claims.delete(cc); }
        const free = ring.filter(cc => !b.claims.has(cc)).map(cc => { const [x, z] = grid.centre(cc); return [cc, (x - u.x) ** 2 + (z - u.z) ** 2]; }).sort((p, q) => p[1] - q[1]).slice(0, 3).map(p => p[0]);
        const goals = free.length ? free : ring;
        u.goalsFor = b.id;
        if (!plan(u, goals) || (u.stuck || 0) > 4) { J.list = J.list.filter(id => id !== b.id); u.stuck = 0; events.push({ t: 'cannot', id: u.id, why: 'site' }); return; }
        const end = u.path.length ? u.path[u.path.length - 1] : grid.cellAt(u.x, u.z);
        b.claims.set(end, u.id);
      }
      if (nearBox(u, b, 2.2) || follow(u, dt)) {
        u.working = true; u.stuck = 0;
        u.yaw = turnTo(u.yaw, Math.atan2(b.x - u.x, -(b.z - u.z)), dt * 8);
        b.crewNext = (b.crewNext || 0) + 1;
        const n = Math.max(1, b.crew || 1), share = (1 + (tn('crewBonus', 0.5)) * (n - 1)) / n;
        b.progress += dt * share * (ctx.T.buildSpeed ?? 1);
        b.life = Math.min(b.maxLife, b.maxLife * (0.1 + 0.9 * Math.min(1, b.progress / b.need)));
        const st = stageOf(b);
        if (b.progress >= b.need) completeSite(b);
        else if (st !== b.stage) { b.stage = st; changed(b); }
      }
      return;
    }
    if (J.kind === 'chop') {
      // R5: Woodcraft — the load (the reference's 40-200 by level; the untrained load is the tuning's) and the chop speed
      const md = modsOf(u.seat), wl = emp(u.seat)?.E.research?.lv.wood || 0;
      const carryMax = wl > 0 && md ? md.carry : tn('chopLoad', 20), chopK = md ? md.chop : 1;
      if (J.phase === 'go' || J.phase === 'chop') {
        if (felled[J.tree]) { const n = nearestTree(u.x, u.z, 30); if (n < 0) { J.phase = J.load > 0 ? 'carry' : 'done'; if (J.phase === 'done') { stopJob(u, 'trees'); return; } } else { J.tree = n; u.path = null; J.phase = 'go'; } }
        if (J.phase === 'go') {
          if (!u.path && !(u.goalsFor === 't' + J.tree && u.goals?.has(grid.cellAt(u.x, u.z)))) {
            u.goalsFor = 't' + J.tree;
            const goals = treeGoals(J.tree);
            if (!goals.length || !plan(u, goals) || (u.stuck || 0) > 4) { u.stuck = 0; const n = nearestTree(u.x, u.z, 24); if (n >= 0 && n !== J.tree) { J.tree = n; u.path = null; } else stopJob(u, 'trees'); return; }
          }
          if (follow(u, dt)) { J.phase = 'chop'; u.stuck = 0; }
          return;
        }
        // chopping: wood comes off the tree into the load
        const t = M.trees[J.tree];
        u.working = true;
        u.yaw = turnTo(u.yaw, Math.atan2(t.x - u.x, -(t.z - u.z)), dt * 8);
        const take = Math.min(tn('chopRate', 2) * chopK * dt, carryMax - J.load, treeWood[J.tree]);
        J.load += take; treeWood[J.tree] -= take;
        if (treeWood[J.tree] <= 0.001) fell(J.tree);
        if (J.load >= carryMax - 1e-6 || felled[J.tree]) { J.phase = 'carry'; u.path = null; }
        return;
      }
      if (J.phase === 'carry') {
        const drops = dropOffs(u.seat);
        if (!drops.length) { if (!J.warned) { J.warned = true; say(u.seat, 'Your workers have nowhere to take the wood: build a town hall or a woodcutter\'s lodge.', 'bad'); } u.state = 'job'; return; }
        const b = drops.sort((p, q) => Math.hypot(p.x - u.x, p.z - u.z) - Math.hypot(q.x - u.x, q.z - u.z))[0];
        if (!u.path && !(u.goalsFor === 'd' + b.id && u.goals?.has(grid.cellAt(u.x, u.z)))) {
          u.goalsFor = 'd' + b.id;
          if (!plan(u, ringCells(grid, b.i0, b.j0, b.w, b.d)) || (u.stuck || 0) > 4) { u.stuck = 0; stopJob(u, 'drop'); return; }
        }
        if (follow(u, dt)) {
          if (E) E.wood += Math.round(J.load);
          events.push({ t: 'wood', seat: u.seat, n: Math.round(J.load), at: [u.x, u.z] });
          J.load = 0; J.phase = 'go'; u.path = null; u.stuck = 0;
        }
        return;
      }
      return;
    }
    if (J.kind === 'mend') {
      const b = town.buildings.get(J.target);
      if (!b || b.removed || b.site || b.life >= b.maxLife) { stopJob(u); return; }
      if (!u.path && !(u.goals && u.goalsFor === 'm' + b.id && u.goals.has(grid.cellAt(u.x, u.z)))) {
        u.goalsFor = 'm' + b.id;
        if (!plan(u, ringCells(grid, b.i0, b.j0, b.w, b.d)) || (u.stuck || 0) > 4) { u.stuck = 0; stopJob(u, 'site'); return; }
      }
      if (nearBox(u, b, 2.2) || follow(u, dt)) {
        u.working = true; u.stuck = 0;
        u.yaw = turnTo(u.yaw, Math.atan2(b.x - u.x, -(b.z - u.z)), dt * 8);
        b.crewNext = (b.crewNext || 0) + 1;
        const n = Math.max(1, b.crew || 1), share = (1 + (tn('crewBonus', 0.5)) * (n - 1)) / n;
        const k = K[b.kind], gain = Math.min(b.maxLife - b.life, b.maxLife / Math.max(1, (b.need || k.build || 10) * MEND.time) * dt * share * (ctx.T.buildSpeed ?? 1));
        // paid as it mends (whole coins and logs: the fractions wait in the building's purse)
        const owe = b.mendOwe ||= { g: 0, w: 0 };
        owe.g += gain / b.maxLife * MEND.cost * (k.gold || 0); owe.w += gain / b.maxLife * MEND.cost * (k.wood || 0);
        const pg = Math.floor(owe.g), pw = Math.floor(owe.w);
        if (E && (E.gold < pg || E.wood < pw)) { if (!J.warned) { J.warned = true; say(u.seat, `Not enough ${E.gold < pg ? 'gold' : 'wood'} to go on repairing the ${k.name || b.kind}.`, 'bad', [b.x, b.z]); } stopJob(u); return; }
        if (E) { E.gold -= pg; E.wood -= pw; const P = b.mendPaid ||= { g: 0, w: 0 }; P.g += pg; P.w += pw; }
        owe.g -= pg; owe.w -= pw;
        b.life += gain; b.dirtyLife = true;
        if (b.life >= b.maxLife - 1e-6) { b.life = b.maxLife; b.mendOwe = null; events.push({ t: 'mended', id: b.id, seat: b.seat, at: [b.x, b.z] }); changed(b); }
      }
      return;
    }
    if (J.kind === 'fire') {
      const f = fires.find(q => q.id === J.fire);
      if (!f || ctx.time() > J.until) { u.dead = true; u.gone = true; u.state = 'dead'; return; }
      const d = Math.hypot(f.x - u.x, f.z - u.z);
      if (d < 10.5) {                       // the reference's firemen throw from 150 (10 m)
        u.working = true; u.yaw = turnTo(u.yaw, Math.atan2(f.x - u.x, -(f.z - u.z)), dt * 8);
        J.cool = (J.cool ?? 0) - dt;
        if (J.cool <= 0) { J.cool = 0.75; f.hp -= tn('crewHit', 2); if (f.hp <= 0) putOut(f, 'crew'); }
        return;
      }
      if (!u.path) {
        // stand anywhere within 9 m of the flames
        const c = grid.cellAt(f.x, f.z), [fi, fj] = grid.ij(c), goals = [];
        for (let dj = -3; dj <= 3; dj++) for (let di = -3; di <= 3; di++) { const q = grid.idx(fi + di, fj + dj); if (q < 0 || !grid.passable(q)) continue; const [qx, qz] = grid.centre(q); if (Math.hypot(qx - f.x, qz - f.z) < 9.5) goals.push(q); }
        if (!plan(u, goals)) { u.dead = true; u.gone = true; u.state = 'dead'; }
        return;
      }
      follow(u, dt);
    }
  }
  /** Within m metres of a building's footprint (a builder at work stands anywhere along its side). */
  const nearBox = (u, b, m) => { const hx = Math.max(0, Math.abs(u.x - b.x) - b.w * grid.cell / 2), hz = Math.max(0, Math.abs(u.z - b.z) - b.d * grid.cell / 2); return hx * hx + hz * hz <= m * m; };
  const turnTo = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * Math.min(1, k); };

  function completeSite(b) {
    const k = K[b.kind];
    town.finish(b); b.stage = 5;
    const em = emp(b.seat), E = em?.E;
    if (E) {
      if (k.hall && !E.started) { E.started = true; say(b.seat, 'Your town hall stands: the town has begun.', 'good', [b.x, b.z]); }
      if (k.farm) E.farms++;
      if (k.house) b.house.people = tn('hutStart', 5);     // a new hut's people: 5 of 20 (ours, G9)
    }
    if (k.gate) for (const c of b.cells) grid.setGatePass(c, b.gate.locked ? 0 : 1);
    applyBuildingMods(b); b.life = b.maxLife;
    comfortDirty = true;
    changed(b);
    events.push({ t: 'built', id: b.id, seat: b.seat, kind: b.kind, at: [b.x, b.z] });
  }

  /** A building is lost: happiness −10 for a house, −5 for anything else (not for pulling one down). The last town hall
   *  of a started empire lost = the empire has fallen: all its people die with it (the reference). */
  function destroy(b, { quiet = false, why = 'destroyed', by = null } = {}) {
    if (b.removed) return;
    const k = K[b.kind], em = emp(b.seat);
    if (em && !quiet) happyEvent(em.E, k.house ? 'houseLost' : 'lost');
    if (em && k.farm && !b.site) em.E.farms = Math.max(0, em.E.farms - 1);
    // R5: the science lab lost: its project and everything paid into it are gone (the reference)
    if (em && k.lab && !b.site && em.E.research?.proj) { const pj = researchAbort(em.E.research); events.push({ t: 'research', seat: b.seat, line: pj.line, lost: true }); say(b.seat, `Your science lab is gone, and with it the ${RS.lines[pj.line].name} research.`, 'bad', [b.x, b.z]); }
    for (const f of fires) if (f.b === b.id) putOut(f, 'house');
    town.remove(b);
    comfortDirty = true;
    W.wonders?.onDestroyed(b, quiet ? 'pulled' : why);            // R9: a plant's blast (pulled down: none)
    events.push({ t: 'b-', id: b.id, seat: b.seat, kind: b.kind, why: quiet ? 'pulled' : why, at: [b.x, b.z], ...(by != null ? { by } : {}) });
    if (!quiet && em) say(b.seat, `Your ${k.name} was ${why === 'fire' ? 'burnt down' : 'destroyed'}.`, 'bad', [b.x, b.z]);
    if (em && k.hall && em.E.started && !em.E.fallen && !town.hasHall(b.seat)) {
      em.E.fallen = true;
      for (const u of units) if (u.seat === b.seat && !u.dead && !u.hd && u.kind !== 'wagon' && !unitRow(u.kind).merc && !unitRow(u.kind).summon) kill(u, 'fallen');
      events.push({ t: 'fallen', seat: b.seat });
      say(b.seat, 'Your last town hall has fallen: your empire is no more.', 'bad', [b.x, b.z]);
    }
  }

  // ---------------------------------------------------------------- fires (house fires after the grace period)
  function startFire(em) {
    const homes = [...town.buildings.values()].filter(b => b.seat === em.seat && b.house && !b.site && !fires.some(f => f.b === b.id));
    if (!homes.length) return;
    const b = homes[Math.floor(rand() * homes.length)];
    const f = { id: nextFire++, b: b.id, seat: em.seat, x: b.x, z: b.z, hp: 4, until: ctx.time() + tn('fireSecs', 30), tick: 1 };
    fires.push(f);
    events.push({ t: 'fire+', id: f.id, b: b.id, at: [f.x, f.z] });
    say(em.seat, 'A house is on fire!', 'bad', [f.x, f.z]);
    // every fire station of the seat sends a crew (30 s of work, the reference's firemen)
    for (const s of town.buildings.values()) {
      if (s.seat !== em.seat || s.site || !K[s.kind].fire) continue;
      const ring = ringCells(grid, s.i0, s.j0, s.w, s.d); if (!ring.length) continue;
      const [x, z] = grid.centre(ring[0]);
      const id = ctx.spawn('folk', x, z, em.seat);
      const u = ctx.byId.get(id); u.crew = true;
      startJob(u, { kind: 'fire', fire: f.id, until: ctx.time() + 30 });
    }
  }
  function putOut(f, why) {
    const i = fires.indexOf(f); if (i < 0) return;
    fires.splice(i, 1);
    events.push({ t: 'fire-', id: f.id, why });
    if (why === 'crew') say(f.seat, 'The fire crew put the fire out.', 'good', [f.x, f.z]);
  }
  /** 1 a second to every building within 10 m of the flames (the reference's fire burns its neighbours too). */
  function burn() {
    for (const f of [...fires]) {
      if (ctx.time() >= f.until) { putOut(f, 'out'); continue; }
      for (const b of [...town.buildings.values()]) {
        if (b.kind === 'road' || (b.kind === 'hut' && b.house?.tier === 0 && !b.site)) continue;      // (the reference's Hut is invulnerable)
        const hx = Math.max(0, Math.abs(f.x - b.x) - b.w * grid.cell / 2), hz = Math.max(0, Math.abs(f.z - b.z) - b.d * grid.cell / 2);
        if (hx * hx + hz * hz > 100) continue;
        b.life -= tn('fireDamage', 1);
        if (b.life <= 0) destroy(b, { why: b.id === f.b ? 'fire' : 'fire' });
        else b.dirtyLife = true;
      }
    }
  }

  // ---------------------------------------------------------------- the step after the units moved
  const supply = seat => units.reduce((n, u) => n + (u.seat === seat && !u.dead && !u.guided && u.kind !== 'wagon' && u.kind !== 'folk' && !u.hd && !unitRow(u.kind).merc && !unitRow(u.kind).summon ? (unitRow(u.kind).supply ?? 1) : 0), 0);
  const queued = seat => [...town.buildings.values()].reduce((n, b) => n + (b.seat === seat && b.train ? b.train.reduce((a, q) => a + (unitRow(q.what).supply ?? 1), 0) : 0), 0);
  function rebuildComfort() {
    comfortSources = [];
    for (const b of town.buildings.values()) { const c = K[b.kind].comfort; if (c && !b.site && b.seat !== REBELS && !paused(b)) comfortSources.push({ x: b.x, z: b.z, group: c.group, grow: c.grow, reach: c.reach, seat: b.seat }); }
    comfortDirty = false;
  }

  function step(dt) {
    const t = ctx.time();
    // crews counted this step build next step (a crew of n builds 1 + 0.5 × (n − 1) times as fast — ours)
    for (const b of town.buildings.values()) { b.crew = b.crewNext || 0; b.crewNext = 0; }
    if (comfortDirty) rebuildComfort();
    // houses fill between ticks; comfort read once a second
    const doComfort = t >= comfortAt1;
    if (doComfort) comfortAt1 = t + 1;
    for (const b of town.buildings.values()) {
      if (b.house && !b.site) {
        if (doComfort) b.house.comfort = comfortAt(b.x, b.z, comfortSources);
        const em = emp(b.seat); if (em) houseRegen(dt, b.house, b.house.comfort || 0, em.E, TIERS, tn('houseRegen', 0.8));
        const R = b.house.rebuild;
        if (R) { R.progress += dt; if (R.progress >= R.need) { b.house.tier = R.to; b.house.rebuild = null; b.maxLife = 0; applyBuildingMods(b); b.life = b.maxLife; changed(b); events.push({ t: 'grew', id: b.id, seat: b.seat, tier: R.to, at: [b.x, b.z] }); } }
      }
      // building upgrades go on by themselves (the reference's upgrades; ours take their build time, G11)
      if (b.upgrading) { b.upgrading.progress += dt; if (b.upgrading.progress >= b.upgrading.need) { const from = b.kind; town.finishUpgrade(b); applyBuildingMods(b); comfortDirty = true; changed(b); events.push({ t: 'upgraded', id: b.id, seat: b.seat, from, kind: b.kind, at: [b.x, b.z] }); } }
      // training at a town hall, one at a time
      if (b.train?.length && !b.site && !paused(b)) {
        const q = b.train[0]; q.progress += dt;
        if (q.progress >= q.need) {
          b.train.shift();
          const ring = ringCells(grid, b.i0, b.j0, b.w, b.d);
          const [x, z] = ring.length ? grid.centre(ring[Math.floor(rand() * ring.length)]) : [b.x, b.z + b.d * 2 + 2];
          const id = ctx.spawn(q.what || 'worker', x, z, b.seat);
          const nu = ctx.byId.get(id); if (nu) { nu.home = [x, z]; nu.slot = { x, z }; }
          events.push({ t: 'trained', seat: b.seat, id, kind: q.what || 'worker', at: [x, z] });
          changed(b);
        }
      }
    }
    // ages
    for (const em of empires.values()) if (em.E.ageUp && t >= em.E.ageUp.done) { const n = ageFinish(em.E); events.push({ t: 'age', seat: em.seat, age: n }, { t: 'era', seat: em.seat, age: n }); say(em.seat, `Your people enter the ${ages.ages[n - 1].name}.`, 'good'); }
    // R5: the science labs every 2 s, hospitals once a second, repair wagons every step
    if (RS && t >= labAt) { labAt = t + (RS.tick || 2); labStep(); }
    if (t >= careAt) { careAt = t + 1; careStep(); }
    for (const u of units) if (!u.dead && u.seat >= 0 && unitRow(u.kind).repair) repairStep(u, dt);
    // gates: open for your own as they come, shut when nobody is near (never on someone)
    if (t >= gateAt) { gateAt = t + 0.25; stepGates(t); }
    // fires burn a second at a time
    if (fires.length && Math.floor(t) !== Math.floor(t - dt)) burn();
    // the 5 s economy and the 7.5 s houses (one clock for everyone, like the reference's timers)
    if (t >= econAt) { econAt = t + tn('econTick', 5); for (const em of empires.values()) if (em.E.started) econ(em); }
    if (t >= houseAt) { houseAt = t + tn('houseTick', 7.5); for (const em of empires.values()) houses(em, t); }
    // the page's sync of things that move without events (progress bars, life)
    if (t >= syncAt) {
      syncAt = t + 0.5;
      const rows = [];
      for (const b of town.buildings.values()) if (b.site || b.upgrading || b.house?.rebuild || b.train?.length || b.dirtyLife || b.house) { rows.push([b.id, Math.round(b.progress * 10) / 10, Math.round(b.life), b.upgrading ? Math.round(b.upgrading.progress * 10) / 10 : -1, b.house ? Math.round(b.house.people * 10) / 10 : -1, b.house?.rebuild ? Math.round(b.house.rebuild.progress * 10) / 10 : -1, b.train?.length ? Math.round(b.train[0].progress * 10) / 10 : -1, b.train?.length || 0]); b.dirtyLife = false; }
      events.push({ t: 'bp', rows });
      for (const em of empires.values()) events.push({ t: 'emp', seat: em.seat, e: empire(em.seat) });
      // R4: a hero player without an empire gets the same record (his hero, the foes, the coop numbers)
      for (let s = 0; s < (ctx.seats?.length || 0); s++) if (!empires.has(s) && W.heroes?.of(s)) events.push({ t: 'emp', seat: s, e: empire(s) });
    }
  }

  function econ(em) {
    const E = em.E, seat = em.seat;
    const army = units.filter(u => u.seat === seat && !u.dead && !CIVIL.has(u.kind) && !u.hd && !unitRow(u.kind).civil && !unitRow(u.kind).flying && !unitRow(u.kind).merc && !unitRow(u.kind).summon);
    // R5: power made and needed now (the reference counts both as plants and users are built, upgraded or lost)
    Object.assign(E.power, powerOf(seat));
    const r = economyTick(E, { army: army.length });
    if (r.powerOff || r.powerOn) {
      comfortDirty = true;
      events.push({ t: 'power', seat, off: !!r.powerOff, supply: E.power.supply, need: E.power.need });
      say(seat, r.powerOff ? `Power cut! Your powered buildings have stopped: they need ${fmt(E.power.need)} power and your plants make ${fmt(E.power.supply)}.` : 'Power is back: your powered buildings work again.', r.powerOff ? 'bad' : 'good');
    }
    // the people in science this tick (the lab's 2 s ticks use it until the next), and the reference's reminder every 4th tick
    E.sci = r.work.science;
    if (E.research) {
      if (E.sci > 0 && !E.research.proj) { E.research.warn = (E.research.warn || 0) + 1; if (E.research.warn >= (RS?.warnEvery || 4)) { E.research.warn = 0; say(seat, labOf(seat) ? 'You have people working in science but no project: start one at your science lab.' : 'You have people working in science but no science lab: they do nothing.', 'info'); } }
      else E.research.warn = 0;
    }
    if (W.coop) W.coop.paid(seat, E, r.income);                 // R4: a hired hero's pay is banked (paid every 50 s)
    if (r.starve) {
      for (const u of army.slice(0, r.starve)) kill(u, 'starved');
      say(seat, 'Your people are starving!', 'bad');
    }
    if (r.desert) {
      const left = army.filter(u => !u.dead).slice(0, r.desert);
      for (const u of left) desert(u);
      say(seat, `${left.length === 1 ? 'A soldier has' : fmt(left.length) + ' soldiers have'} gone over to the Rebels!`, 'bad');
    }
    events.push({ t: 'tick', seat, r: { made: r.made, need: r.need, income: r.gold, wood: r.wood, happy: E.happy, food: E.food } });
  }
  function houses(em, t) {
    const E = em.E;
    const list = [...town.buildings.values()].filter(b => b.seat === em.seat && b.house && !b.site);
    const hs = list.map(b => b.house);
    const changes = houseTick(E, hs, { tiers: TIERS, plague: W.happen ? W.happen.plague() : 0 });      // R7: plague 1, baby boom 2
    for (const ch of changes) {
      const b = list[hs.indexOf(ch.house)];
      if (ch.up) { const to = b.house.tier + 1; b.house.rebuild = { to, progress: 0, need: TIERS[to].build }; changed(b); }
      else if (ch.down) { b.house.tier -= 1; b.house.rebuild = null; const l0 = b.life; applyBuildingMods(b); b.life = Math.min(l0, b.maxLife); changed(b); events.push({ t: 'shrank', id: b.id, seat: b.seat, tier: b.house.tier, at: [b.x, b.z] }); }
    }
    // a house fire: 1 in 40 per empire per tick, after the grace period
    if (t >= tn('grace', 600) && list.length && fireRoll(rand, tn('fireOdds', 40))) startFire(em);
  }
  function kill(u, why) {
    if (W.combat) { W.combat.die(u, null, why); return; }
    u.dead = true; u.state = 'dead'; u.job = null; u.working = false; ctx.setAct(u, ACT.die);
    const em = emp(u.seat); if (em) happyEvent(em.E, 'lost');
    events.push({ t: 'died', id: u.id, seat: u.seat, why });
  }
  /** An empire's soldier, tower or worker killed an enemy: +5 happiness (the reference). */
  function onKill(seat, victim) { const em = emp(seat); if (em) happyEvent(em.E, 'kill'); }
  function onLost(u) { const em = emp(u.seat); if (em && u.kind !== 'folk') happyEvent(em.E, 'lost'); }
  function desert(u) {
    const from = u.seat;
    u.seat = REBELS; u.job = null; u.target = null; u.resume = null;
    events.push({ t: 'deserted', id: u.id, from, kind: u.kind, at: [Math.round(u.x), Math.round(u.z)] });
    // R7 (the map): they join the Rebels' army, sent at a random player's unit every 12 s (js/sim/happen.js)
    if (W.happen) { u.deserter = from; u.order = 0; u.state = 'idle'; W.happen.addDeserter(u); return; }
    // (R2–R6: they walked off to the Rebels' land, the Burnt Fields — a plain move — and stayed there as Rebels)
    const P = M.places.burnt.poly, cx = P.reduce((a, p) => a + p[0], 0) / P.length, cz = P.reduce((a, p) => a + p[1], 0) / P.length;
    ctx.order([u.id], cx, cz, { mode: 'move', side: 'foes' });
    u.deserter = from;
  }

  function stepGates(t) {
    const R2 = GATE.reachOpen * GATE.reachOpen;
    for (const b of town.buildings.values()) {
      if (!b.gate || b.site) continue;
      const g = b.gate;
      // friends coming: any players' unit (allies in co-op) on the move within reach
      let near = false;
      for (const u of units) {
        if (u.dead || u.seat < 0) continue;
        const d2 = (u.x - b.x) ** 2 + (u.z - b.z) ** 2;
        if (d2 < R2 && (u.state === 'move' || u.state === 'job')) { near = true; break; }
      }
      if (near && !g.locked) { g.friendAt = t; if (!g.open) setGateOpen(b, true); }
      if (g.open && (g.locked || t - g.friendAt > GATE.holdOpen)) {
        const why = gateCloseRefusal(b, units.filter(u => !u.dead), []);
        if (!why) { setGateOpen(b, false); g.refusal = null; }
        else if (g.refusal !== why) { g.refusal = why; changed(b); }
      }
    }
  }
  function setGateOpen(b, open) {
    b.gate.open = open;
    for (const c of b.cells) grid.setGate(c, open);
    events.push({ t: 'gate', id: b.id, open, locked: b.gate.locked });
  }

  // ---------------------------------------------------------------- for the page
  function record(b) {
    return { id: b.id, seat: b.seat, kind: b.kind, i0: b.i0, j0: b.j0, w: b.w, d: b.d, x: b.x, z: b.z, site: b.site, stage: b.site ? stageOf(b) : 5, progress: b.progress, need: b.need, life: b.life, maxLife: b.maxLife,
      upgrading: b.upgrading ? { ...b.upgrading } : null, house: b.house ? { tier: b.house.tier, people: b.house.people, rebuild: b.house.rebuild ? { ...b.house.rebuild } : null, comfort: b.house.comfort || 0 } : null,
      gate: b.gate ? { ...b.gate } : null, train: b.train ? b.train.map(q => ({ ...q })) : null, ...(b.wonderAt ? { wonderAt: b.wonderAt } : {}), ...(K[b.kind]?.camp && W.heroes?.camp ? { camp: W.heroes.camp.record(b) } : {}) };
  }
  function empire(seat) {
    const em = emp(seat);
    if (!em) {
      // R4: a hero player (no empire): the hero, the foes, the coop numbers
      const h = W.heroes?.of(seat); if (!h) return null;
      return { heroOnly: true, time: ctx.time(), foes: W.foes ? W.foes.record() : null, hero: W.heroes.record(h), coop: W.coop?.record(seat) || null, quests: W.quests?.record(seat) || null, happen: W.happen?.record() || null };
    }
    const E = em.E;
    const houses = [...town.buildings.values()].filter(b => b.seat === seat && b.house && !b.site);
    return { gold: Math.floor(E.gold), wood: Math.floor(E.wood), food: Math.floor(E.food), rations: E.rations, tax: E.tax, happy: E.happy, mood: happyBand(E.happy), age: E.age, split: { ...E.split },
      people: E.citizens, room: houses.reduce((a, b) => a + TIERS[b.house.tier].cap, 0), living: Math.floor(houses.reduce((a, b) => a + b.house.people, 0)), houses: houses.length, farms: E.farms, started: E.started, starving: E.starving,
      ageUp: E.ageUp ? { ...E.ageUp } : null, last: E.last ? { made: E.last.made, need: E.last.need, gold: E.last.gold, wood: E.last.wood, happyDelta: E.last.happyDelta, work: E.last.work } : null,
      nextEcon: econAt, nextHouse: houseAt, supply: supply(seat), queued: queued(seat), cap: ctx.T.supplyCap ?? 75, wagon: (w => !!w && !w.gone)(ctx.byId.get(em.wagon)), time: ctx.time(), fallen: !!E.fallen,
      foes: W.foes ? W.foes.record() : null, hero: W.heroes?.of(seat) ? W.heroes.record(W.heroes.of(seat)) : null, payment: E.payment || 0, coop: W.coop?.record(seat) || null,
      // R7: quests (givers, yours, friends' open ones, the towns' events) and the random events (obelisk, camps, plague)
      quests: W.quests?.record(seat) || null, happen: W.happen?.record() || null,
      // R5: strength, research, power
      profile: E.profile || null, sci: E.sci || 0, lab: labOf(seat)?.id ?? null, power: { ...E.power, ...powerOf(seat) },
      research: E.research ? { lv: { ...E.research.lv }, proj: E.research.proj ? { line: E.research.proj.line, need: E.research.proj.need, left: Math.max(0, E.research.proj.left), paid: E.research.proj.paid } : null, offered: offered(RS, E.research), done: E.research.done || 0 } : null };
  }

  // ---------------------------------------------------------------- R4: saving (js/sim/save.js codes the values)
  function saveState() {
    return enc({
      empires: [...empires.values()].map(em => ({ seat: em.seat, E: em.E, wagon: em.wagon, trainQ: em.trainQ })),
      treeWood, felled, fires, nextFire, econAt, houseAt, comfortAt1, gateAt, syncAt, labAt, careAt,
      town: { nextId: town.nextId(), owner: town.owner, road: town.road, buildings: [...town.buildings.values()] },
    });
  }
  function loadState(st) {
    const s = dec(st);
    empires.clear();
    for (const em of s.empires) empires.set(em.seat, em);
    treeWood.set(s.treeWood); felled.set(s.felled);
    fires.length = 0; fires.push(...s.fires);
    ({ nextFire, econAt, houseAt, comfortAt1, gateAt, syncAt } = s);
    labAt = s.labAt ?? 0; careAt = s.careAt ?? 0;
    modsCache.clear();
    // (a format-1 save: no research, no strength yet — js/sim/save.js upgrade)
    for (const em of empires.values()) { if (RS && !em.E.research) em.E.research = startResearch(RS); em.E.sci ??= 0; em.E.power ||= { supply: 0, need: 0, off: false }; }
    comfortDirty = true; comfortSources = [];
    town.owner.set(s.town.owner); town.road.set(s.town.road);
    town.buildings.clear();
    for (const b of s.town.buildings) town.buildings.set(b.id, b);
    town.setNextId(s.town.nextId);
  }

  const W = { town, empires, fires, felled, treeWood, addEmpire, command, placed, stepUnit, step, empire, record, emp, kill, destroy, startFire, completeSite, stepGates, chop, nearestTree, onKill, onLost, trainCheck, unitRow, supply, queued, mendCost, combat: null, heroes: null, foes: null, coop: null, saveState, loadState,
    // R5
    research: RS, applyMods, applyBuildingMods, towerAttack, paused, labOf, powerOf, modsOf, refreshSeat, setProfile: (seat, id) => { const em = emp(seat); if (em) setProfile(em, id); } };
  return W;
}
