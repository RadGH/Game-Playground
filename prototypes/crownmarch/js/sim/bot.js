// Crownmarch — an empire bot (R2): plays a seat the way a person would, through the same commands the page sends —
// unpacks the wagon, raises a town hall, lays a cross of streets from it, lines them with huts, puts farms at the
// ends, a woodcutter's lodge toward the nearest wood, a campfire, a market, a tavern, a chapel and a fire station on
// foundations, a wall across each street with a gate in it, chops wood, trains workers, keeps its people fed and
// happy, and reaches each age when it can. Pure (node tools, tests; the page can run it for a seat). R12's pacing bot
// grows from this.
//
//   const bot = createEmpireBot(sim, seat, { instant })   instant: every site finished at once (pictures, frame checks)
//   bot.step()                                           call every sim step (it thinks twice a second)
//   bot.plan                                             what it means to build, in order
// R3: it trains soldiers at its barracks (the best its age allows, melee and ranged), turns a barracks into an Improved
// Barracks and another into an Archery Range in the Bronze Age, keeps its army at a gathering spot inside the walls and
// sends it at any foe that comes within 150 m of the town hall; createHeroBot plays its Warrior (lairs near home, a point
// a level into the axe, a camp when hurt, home to help when the town is attacked).
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// R5: it picks a strength at the wagon (or lets the game pick), lays a foundation for the science lab in the Stone Age, puts
// a share of its people to science and keeps a project running (Woodcraft, Farming and Housing first, then the army
// lines), splits the rest of its workers between industry and commerce as the houses allow, and with collect: true builds
// one of every building its age opens (by its upgrade chain: a barracks → Improved Barracks → Stables …) and trains one of
// every unit — the "every unlock is reachable" check (tools/r5-run.mjs).
// R12: it defends like a player (defenceStep): watch towers round the town before the grace period ends, more as the ages
// come, each raised up its tower line (Guard → Reinforced → Royal → Gatling …; every third one the cannon line from the
// Steam Age); walls and gates raised a tier as the ages open them; hurt buildings mended by two workers once the foes
// have gone; an army that grows with the ages (army: null = 18 + 3 a age, at most 45; 24 for instant / collect runs — a number pins it); a rebel camp
// within 450 m of its hall burnt down by its army when no foe is near the town and it outnumbers the Rebels there (home
// when half have fallen); its hero breaks a Black Obelisk and burns a camp near home; and (hire) it hires another seat's hero
// for a share of its gold income — the reference's way heroes are paid in experience and trade points.
export function createEmpireBot(S, seat, { instant = false, streets = 9, wallAt = 15, army = null, home = null, care = false, profile = null, collect = false, research = true, defence = true, hire = null } = {}) {
  const W = S.works, g = S.grid, em = W.emp(seat), E = em.E, town = W.town, K = W.town.K;
  let phase = 'drive', thinkAt = 0, hall = null, plan = [], placed = 0, log = [];
  const say = t => log.push(`${Math.round(S.time)} s: ${t}`);
  const mine = kind => S.units.filter(u => u.seat === seat && !u.dead && (!kind || u.kind === kind));
  const cmd = m => W.command(seat, m);
  const finish = b => { if (instant && b?.site) W.completeSite(b); };

  /** The town's plan round the hall: streets out of the hall's four sides, huts along them, farms at the ends, the rest. */
  function makePlan() {
    const P = [];
    const hi = hall.i0, hj = hall.j0, cx = hi + 1, cz = hj + 1;          // the hall's middle cells
    const arms = [[1, 0, hi + 4, cz], [-1, 0, hi - 1, cz], [0, 1, cx, hj + 4], [0, -1, cx, hj - 1]];
    for (const [di, dj, si, sj] of arms) {
      const cells = []; for (let k = 0; k < streets; k++) cells.push([si + di * k, sj + dj * k]);
      P.push({ kind: 'road', line: cells });
      // huts both sides, every two cells, starting a cell out
      for (let k = 1; k < streets - 1; k += 2) for (const side of [1, -1]) {
        const [ri, rj] = [si + di * k, sj + dj * k];
        const ci = dj ? ri + side * 2 : ri, cj = di ? rj + side * 2 : rj;
        // the hut's 2 × 2 footprint starts at (ci, cj) for +side, one less for −side so it touches the street
        P.push({ kind: 'hut', at: [side > 0 ? ci - (dj ? 1 : 0) : ci, side > 0 ? cj - (di ? 1 : 0) : cj] });
      }
      // a farm beyond the street's end
      P.push({ kind: 'farm', at: [si + di * (streets + 1), sj + dj * (streets + 1)] });
      // a wall across the street, a gate on the road
      const wi = si + di * wallAt, wj = sj + dj * wallAt;
      const across = []; for (let k = -6; k <= 6; k++) across.push(dj ? [wi + k, wj] : [wi, wj + k]);
      P.push({ kind: 'road', line: (() => { const c = []; for (let k = streets; k <= wallAt + 1; k++) c.push([si + di * k, sj + dj * k]); return c; })() });
      P.push({ kind: 'wall', line: across.filter(([a, b]) => !(a === wi && b === wj)), late: true });
      P.push({ kind: 'gate', at: [wi, wj], late: true });
    }
    // the town's comforts and services round the hall, beside the streets
    const by = (di, dj, k, side) => [hi + 1 + di * (4 + k) + (dj ? side * 3 : 0), hj + 1 + dj * (4 + k) + (di ? side * 3 : 0)];
    P.splice(6, 0, { kind: 'campfire', at: [hi - 2, hj - 2] }, { kind: 'woodcutter', at: null, wood: true }, { kind: 'barracks', at: by(0, 1, 6, 1) });
    P.push({ kind: 'foundation', at: by(1, 0, 0, -1), then: 'market' }, { kind: 'foundation', at: by(-1, 0, 0, 1), then: 'firestation' },
      { kind: 'foundation', at: by(0, 1, 0, -1), then: 'tavern' }, { kind: 'foundation', at: by(0, -1, 0, 1), then: 'chapel' },
      { kind: 'campfire', at: [hi + 5, hj + 5] }, { kind: 'tower', at: [hi + 1 + 16 * 1, hj + 1 + 4], age: 2 });
    // R3: a watch tower beside every gate (inside the wall), a second barracks, a third
    for (const [di, dj, si, sj] of arms) { const wi = si + di * (wallAt - 1), wj = sj + dj * (wallAt - 1); P.push({ kind: 'tower', at: [wi + (dj ? 2 : 0), wj + (di ? 2 : 0)], age: 2 }, { kind: 'tower', at: [wi - (dj ? 2 : 0), wj - (di ? 2 : 0)], age: 2 }); }
    P.push({ kind: 'barracks', at: by(0, -1, 6, -1) }, { kind: 'barracks', at: by(1, 0, 6, 1), age: 5 });
    // R3: the first farm early (food is what an army and a growing town run out of first)
    const f0 = P.findIndex(p => p.kind === 'farm'); if (f0 > 2) P.splice(2, 0, P.splice(f0, 1)[0]);
    // R5: the science lab's foundation soon after (research is slow: it should run from the Stone Age on)
    P.splice(8, 0, { kind: 'foundation', at: by(-1, 0, 4, -1), then: 'lab' });
    return P;
  }
  /** Find a spot near `at` (spiral) where a kind may go. */
  function near(kind, at, R = 6) {
    for (let r = 0; r <= R; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
      if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
      const c = town.check(E, seat, kind, at[0] + di, at[1] + dj); if (c.ok) return [at[0] + di, at[1] + dj];
    }
    return null;
  }
  function woodSpot() {
    // the trunk nearest the hall, then a lodge beside a road toward it
    const t = W.nearestTree(hall.x, hall.z, 400); if (t < 0) return null;
    const [ti, tj] = g.ij(S.march.trees[t].cell);
    const di = Math.sign(ti - hall.i0), dj = Math.sign(tj - hall.j0);
    return near('woodcutter', [hall.i0 + 1 + di * 6, hall.j0 + 1 + dj * 6], 8);
  }

  /** R4: the town's own hall (a caretaker taking over a player's town, a bot carrying on from a save). */
  const ownHall = () => [...town.buildings.values()].find(b => b.seat === seat && K[b.kind].hall && !b.removed) || null;
  let driveFrom = null;
  function think() {
    const workers = mine('worker');
    if (care) return careThink(workers);
    if (phase === 'drive') {
      // R4: a bot seat drives its wagon to its own spot first (several bot towns must not crowd the Crossing)
      const wagon = S.units.find(u => u.id === em.wagon);
      if (home && wagon && !wagon.gone && Math.hypot(wagon.x - home[0], wagon.z - home[1]) > 10 && (driveFrom ?? (driveFrom = S.time)) > S.time - 120) {
        if (wagon.state !== 'move') S.order([wagon.id], home[0], home[1], { mode: 'move' });
        return;
      }
      const r = cmd({ t: 'unpack', profile }); if (r.ok) { phase = 'hall'; say(`unpacked (${r.profile || 'no strength'})`); } return;
    }
    if (phase === 'hall') {
      const c = home ? [home[0] - 26, home[1] - 6] : S.march.places.crossing.at, [ci, cj] = g.ij(g.cellAt(c[0] + 26, c[1] + 6));
      const at = near('townhall', [ci, cj], 10); if (!at) return;
      const r = cmd({ t: 'build', kind: 'townhall', ci: at[0], cj: at[1], ids: workers.map(u => u.id) });
      if (r.ok) { hall = town.buildings.get(r.ids[0]); finish(hall); plan = makePlan(); phase = 'town'; say('town hall laid'); }
      return;
    }
    // (R8: its hall lost — a siege at home, a loaded world — the next one standing, else a new one)
    if (!hall || hall.removed) { hall = ownHall(); if (!hall) { phase = 'hall'; return; } }
    if (hall.site) return;
    // a picture / frame-check town: never short of gold and wood
    if (instant) { E.gold = Math.max(E.gold, 50000); E.wood = Math.max(E.wood, 50000); }
    // people to industry only as far as the houses still grow: they need happiness / 250 + resting % / 7.5 ≥ 13.5 a tick
    // (the reference's rule, with the 0.8 a second between ticks), so the share at work follows the mood (a 5 % margin)
    if (E.citizens > 100) {
      // R5: a full town (every house at its room) can put more to work: the houses only need to hold, not grow
      const er = W.empire(seat), full = er.room > 0 && er.living >= er.room * 0.97;
      const rest = 7.5 * (13.5 - E.happy / 250 + (full ? 0 : 1)), work = Math.max(0, Math.min(50, Math.floor((100 - rest) / 5) * 5));
      // R5: science while a project runs (a share that moves it: at least 20 people), then commerce and industry
      // science costs gold (a tenth of its people a tick): never more than 40 % of the gold coming in, and none while the next
      // age waits on gold (the ages come first)
      const nx0 = S.ages?.ages?.[E.age] && E.age < (S.tuning?.ageCap ?? 12) ? S.ages.ages[E.age] : null, gShort = nx0 && !E.ageUp && E.gold < nx0.gold + 300;
      const budget = Math.floor(Math.min(work, (4 * (E.last?.income || 0)) / Math.max(1, E.citizens) * 100) / 5) * 5;
      const lab = research && W.labOf?.(seat), wantSci = lab && E.research?.proj && !(gShort && E.wood >= nx0.wood * 0.6) ? Math.max(E.gold > 400 ? 5 : 0, Math.min(budget, E.citizens > 2000 ? 15 : 10)) : 0;
      // commerce while gold is what the next age waits on (wood is short far more often); the rest to industry
      const woodRich = E.wood > 4 * E.gold + 3000;
      const left = Math.max(0, work - wantSci), com = (gShort || woodRich) && E.citizens > 400 ? Math.floor(left * (woodRich || E.wood >= (nx0?.wood || 0) ? 0.8 : 0.5) / 5) * 5 : 0, ind = left - com;
      if (ind !== E.split.industry || com !== E.split.commerce || wantSci !== E.split.science) cmd({ t: 'econ', split: { industry: ind, commerce: com, science: wantSci } });
    }
    if (research) pickResearch();
    powerStep();
    wonderStep();
    retireStep();
    if (collect) collectStep();
    // keep fed and content (R5: happiness is what lets people work — keep it near the top: tax only when gold is short and
    // the mood still rises; rations up to 8 while the store lasts)
    if (E.last && E.food < E.last.need * 20 && E.rations > 4) cmd({ t: 'econ', rations: E.rations - 1 });
    else if (E.food > Math.max(30000, (E.last?.need || 0) * 60) && E.rations < 8) cmd({ t: 'econ', rations: E.rations + 1 });
    const nxA = S.ages?.ages?.[E.age], goldShort = (nxA && E.gold < nxA.gold + 400) || E.gold < 1500;
    if (E.happy < 880 && E.tax > 0) cmd({ t: 'econ', tax: E.tax - 1 });
    else if (E.happy >= 950 && goldShort && E.tax < 4 && -20 + 6 * E.rations - 10 * (E.tax + 1) >= 0) cmd({ t: 'econ', tax: E.tax + 1 });
    else if (E.happy >= 950 && !goldShort && E.tax > 1) cmd({ t: 'econ', tax: E.tax - 1 });
    // ages when the money is there
    if (!E.ageUp && E.age < (S.tuning?.ageCap ?? 4)) { const r = cmd({ t: 'age' }); if (r.ok) say(`age ${E.age + 1} started`); }
    // workers: up to 16; everyone but three builders chops (R3: wood is what the army and the towers wait on)
    if (workers.length + (hall.train?.length || 0) < Math.min(30, 14 + 2 * E.age) && E.gold > 200 && E.wood > 600 && !hall.upgrading) cmd({ t: 'train', id: hall.id });
    const choppers = workers.filter(u => u.job?.kind === 'chop');
    const idle = workers.filter(u => !u.job && u.state !== 'move');
    while (choppers.length < workers.length - 3 && idle.length > 1) { const u = idle.pop(); cmd({ t: 'chop', ids: [u.id], tree: -1 }); choppers.push(u); }
    // food running short (eaten more than made): a farm goes to the front of the plan
    if (E.last && E.last.made < E.last.need && E.food < E.last.need * 40) {
      const k = plan.findIndex((p, i) => i >= placed && p.kind === 'farm');
      if (k > placed) plan.splice(placed, 0, plan.splice(k, 1)[0]);
    }
    // the next things in the plan, while there are idle builders and the price
    const builders = idle.length ? idle : instant ? workers : [];
    let tries = 0;
    while (placed < plan.length && builders.length && tries++ < 4) {
      const P = plan[placed];
      if (P.late && E.age < 2 && !instant) break;
      if (P.age && E.age < P.age) { placed++; continue; }
      const k = K[P.kind];
      // (the first four ages come first: their price is kept back from the plan until the Copper Age — R12 tried keeping it
      // back to the Knight Age: the huts then waited on the logs and the towns stopped growing, worse at every age)
      const nx = E.age < 4 && S.ages?.ages?.[E.age], rg = nx && !E.ageUp ? nx.gold : 0, rw = nx && !E.ageUp ? nx.wood : 0;
      if (E.gold < k.gold + 20 + rg || E.wood < k.wood + 50 + rw) {
        // waiting on the price: after 60 s, put it to the end of the plan (cheaper things first)
        P.waitFrom ??= S.time;
        if (S.time - P.waitFrom > 60 && !P.moved) { P.moved = true; plan.push(plan.splice(placed, 1)[0]); }
        break;
      }
      let r = null;
      if (P.line) {
        const cells = P.line.filter(([i, j]) => town.check(E, seat, P.kind, i, j, { free: true }).reason !== 'There is a road here already.');
        if (cells.length) r = cmd({ t: 'line', kind: P.kind, cells, ids: builders.splice(0, 2).map(u => u.id) });
      } else {
        const at = P.wood ? woodSpot() : town.check(E, seat, P.kind, P.at[0], P.at[1]).ok ? P.at : near(P.kind, P.at, 3);
        if (at) r = cmd({ t: 'build', kind: P.kind, ci: at[0], cj: at[1], ids: builders.splice(0, P.kind === 'hut' ? 1 : 2).map(u => u.id) });
      }
      if (r?.ok) for (const id of r.ids) { const b = town.buildings.get(id); finish(b); if (P.then) b.then = P.then; }
      placed++;
    }
    // finished foundations become what they were laid for
    for (const b of town.buildings.values()) if (b.seat === seat && b.then && !b.site && !b.upgrading && b.kind === 'foundation' && (K[b.then].age || 1) <= E.age) { const r = cmd({ t: 'upgrade', id: b.id, to: b.then }); if (r.ok) { if (instant) { b.upgrading.progress = b.upgrading.need; } delete b.then; } }
    army3();
    if (defence && !instant) { defenceStep(); hireStep(); }
    if (!(defence && !instant && campStep())) defend(mine().filter(u => !u.hd && !u.civil && u.kind !== 'worker' && u.kind !== 'wagon'));
    // idle builders help any site nobody works on
    const lonely = [...town.buildings.values()].filter(b => b.seat === seat && b.site && !b.crew);
    for (const b of lonely) { const u = idle.shift(); if (!u) break; cmd({ t: 'work', ids: [u.id], id: b.id }); }
  }

  // ---------------------------------------------------------------- R3: the army
  const SOLDIER_BEST = { barracks: ['maceman', 'stoneclub', 'clubman2', 'clubman'], barracks2: ['swordsman3', 'swordsman2', 'swordsman'], archery: ['archer3', 'archer2', 'archer'], siege: ['catapult3', 'catapult2', 'catapult'], stables: ['cavalier2', 'cavalier', 'horseman'], cloister: ['medic2', 'medic', 'priest2', 'priest'], training: ['lasersoldier', 'trooper2', 'trooper', 'commando2', 'commando', 'musketeer2', 'musketeer', 'sharpshooter'],
    // R9: the late lines (the best its age and tech allow)
    factory: ['assaulttank', 'tank', 'smalltank'], robotics: ['lasertank', 'walker3', 'walker2', 'walker1'], airfield: ['starflyer', 'heli2', 'heli'], advlab: ['knight', 'swifttank'] };
  const RANGED_BEST = { barracks: ['thrower', 'stonethrower'], stables: ['horsearcher2', 'horsearcher'], training: ['sniper', 'sharpshooter'], factory: ['holycannon', 'fieldgun2', 'fieldgun'], robotics: ['artillery'] };

  // ---------------------------------------------------------------- R5: research
  const PICKS = ['wood', 'grain', 'houses', 'weapons', 'armour', 'health', 'defence', 'building', 'regen', 'movement', 'precision', 'infantry', 'towers', 'machines', 'flight', 'destruction'];
  function pickResearch() {
    const Rz = E.research; if (!Rz || Rz.proj || !W.labOf?.(seat)) return;
    // (R9: from the Steam Age the lines take turns — the least advanced first, the tech lines too — so the tiers' elite units
    // and the wonders open; before it, the R5 order)
    if (E.age >= 13) {
      const LATE = ['infantry', 'machines', 'flight', 'towers', 'destruction', 'weapons', 'armour', 'health', 'grain', 'houses', 'defence', 'building', 'regen', 'movement', 'precision', 'wood'];
      const order = [...LATE].sort((a, b) => (Rz.lv[a] || 0) - (Rz.lv[b] || 0) || LATE.indexOf(a) - LATE.indexOf(b));
      for (const line of order) { const r = cmd({ t: 'research', line }); if (r.ok) { say(`research ${line} ${Rz.lv[line] + 1}`); return; } }
      return;
    }
    for (const line of PICKS) { if (line === 'wood' && Rz.lv.wood >= 4 && Rz.lv.grain < 2) continue; const r = cmd({ t: 'research', line }); if (r.ok) { say(`research ${line} ${Rz.lv[line] + 1}`); return; } }
  }

  // ---------------------------------------------------------------- R9: power ahead of need, the wonders at the foes
  /** Keep power ahead of what the town needs: a plant (the best its age opens) when the margin is under 6. */
  let powerAt = 0;
  function powerStep() {
    if (E.age < 13 || S.time < powerAt) return; powerAt = S.time + 5;
    const P = W.powerOf(seat), going = [...town.buildings.values()].filter(b => b.seat === seat && (b.collect === 'power' && (b.site || b.upgrading || b.kind === 'foundation' || b.kind === 'powerplant')));
    for (const b of going) {
      if (b.site || b.upgrading) continue;
      const best = ['fusionplant', 'nuclearplant', 'solarplant', 'coalplant', 'smallplant'].find(k => K[k].age <= E.age && E.gold >= K[k].gold && E.wood >= K[k].wood);
      const to = b.kind === 'foundation' ? 'powerplant' : best;
      if (to) { const r = cmd({ t: 'upgrade', id: b.id, to }); if (r.ok) { if (instant) b.upgrading.progress = b.upgrading.need; if (to !== 'powerplant') b.collect = null; say(`power: ${to}`); } }
    }
    if (going.length || P.supply - P.need >= 6) return;
    const idle = mine('worker').filter(u => !u.job && u.state !== 'move');
    if (!idle.length || E.wood < 400) return;
    const ang = (S.time * 0.37) % (Math.PI * 2), R0 = 16 + (P.supply % 5) * 2;
    const at = near('foundation', [hall.i0 + 1 + Math.round(Math.cos(ang) * R0), hall.j0 + 1 + Math.round(Math.sin(ang) * R0)], 8);
    if (!at) return;
    const r = cmd({ t: 'build', kind: 'foundation', ci: at[0], cj: at[1], ids: idle.slice(0, 2).map(u => u.id) });
    if (r.ok) { const b = town.buildings.get(r.ids[0]); b.collect = 'power'; finish(b); }
  }
  /** R9: in the late ages the 75 fill up with old soldiers: retire the oldest (the lowest age) to make room (the reference's Retire). */
  let retireAt = 0, needRoom = false;          // (the collector found a late unit it had no room for)
  function retireStep() {
    if (E.age < 13 || S.time < retireAt || !needRoom) return; retireAt = S.time + 20; needRoom = false;
    const room = (S.tuning?.supplyCap ?? 75) - W.supply(seat) - W.queued(seat);
    if (room >= 4) return;
    const old = S.units.filter(u => u.seat === seat && !u.dead && !u.hd && !u.civil && u.kind !== 'worker' && u.kind !== 'wagon' && (W.unitRow(u.kind).age || 1) <= E.age - 6 && !W.unitRow(u.kind).merc && !W.unitRow(u.kind).summon)
      .sort((a, b) => (W.unitRow(a.kind).age || 1) - (W.unitRow(b.kind).age || 1)).slice(0, 4);
    if (old.length) { const r = cmd({ t: 'retire', ids: old.map(u => u.id) }); if (r.ok) say(`retired ${old.length} old soldiers`); }
  }
  /** A ready wonder fires at the thickest knot of foes well away from every town (never near your own people). */
  let wonderAt = 0;
  function wonderStep() {
    if (E.age < 20 || S.time < wonderAt || !W.wonders) return; wonderAt = S.time + 10;
    const ws = [...town.buildings.values()].filter(b => b.seat === seat && !b.site && !b.upgrading && K[b.kind].wonder && !W.wonders.ready(b) && !W.paused(b));
    if (!ws.length) return;
    const foes = S.units.filter(u => u.seat < 0 && !u.dead && !u.flying);
    let best = null, bn = 6;
    for (const f of foes.filter((_, i) => i % 7 === 0)) {
      if ([...town.buildings.values()].some(b => b.seat >= 0 && (b.x - f.x) ** 2 + (b.z - f.z) ** 2 < 110 * 110)) continue;
      if (S.units.some(u => u.seat >= 0 && !u.dead && !u.flying && (u.x - f.x) ** 2 + (u.z - f.z) ** 2 < 75 * 75)) continue;
      const n = foes.filter(o => (o.x - f.x) ** 2 + (o.z - f.z) ** 2 < 33 * 33).length;
      if (n > bn) { bn = n; best = f; }
    }
    if (!best) return;
    const b = ws[0], r = cmd({ t: K[b.kind].wonder === 'star' ? 'launch' : 'rift', id: b.id, at: [best.x, best.z] });
    if (r.ok) say(`${K[b.kind].name} fired at ${bn} foes`);
  }

  // ---------------------------------------------------------------- R5: one of every building and unit the age opens (collect)
  const seen = new Set();               // kinds built / units trained once
  const chainOf = kind => { const c = [kind]; while (K[c[0]].from) c.unshift([].concat(K[c[0]].from)[0]); return c; };      // (R9: a kind with several 'from' takes the first)
  const BASE_SKIP = new Set(['road', 'hut', 'farm', 'woodcutter', 'townhall', 'foundation']);
  let collectAt = 0;
  function collectStep() {
    if (S.time < collectAt) return; collectAt = S.time + 3;
    for (const b of town.buildings.values()) if (b.seat === seat && !b.site) seen.add(b.kind);
    const cap = S.tuning?.ageCap ?? 12;
    const nx = !E.ageUp && E.age < cap && S.ages?.ages?.[E.age], keepG = nx ? nx.gold : 0, keepW = nx ? nx.wood : 0;
    // buildings: the next missing kind whose age has come, by its chain
    for (const kind of Object.keys(K)) {
      const k = K[kind]; if (seen.has(kind) || k.age > E.age || k.age > cap || BASE_SKIP.has(kind) && !k.from) continue;
      if (chainOf(kind).some(c => K[c].tech && W.town.techWhy(E, K[c].tech))) continue;          // (R9: a tech tier not reached yet)
      if (k.one && [...town.buildings.values()].some(b => b.seat === seat && (b.kind === kind || b.upgrading?.to === kind || b.then === kind))) continue;
      // (only from what the town and its army do not need: after the plan, or with a good store)
      if ((placed < plan.length && E.wood < 4000) || E.gold < k.gold + keepG + 100 || E.wood < k.wood + keepW + 700) continue;
      const chain = chainOf(kind), hold = [...town.buildings.values()].filter(b => b.seat === seat && b.collect === kind);
      // a building of the chain already set aside for it: take it a step on
      const step = hold.find(b => !b.site && !b.upgrading);
      if (step) {
        const i = chain.indexOf(step.kind);
        if (i >= 0 && i < chain.length - 1) { const r = cmd({ t: 'upgrade', id: step.id, to: chain[i + 1] }); if (r.ok) { if (instant) step.upgrading.progress = step.upgrading.need; return; } if (++step.collectFail > 5) step.collect = null; continue; }
        step.collect = null; continue;
      }
      if (hold.length) continue;                                     // still going up
      // lay the chain's first building, set aside for this kind (beside the streets, out past the huts)
      const base = chain[0], idle = mine('worker').filter(u => !u.job && u.state !== 'move');
      if (!idle.length) break;
      const k0 = K[base], ang = (seen.size * 2.399) % (Math.PI * 2), R0 = 9 + (seen.size % 5) * 3;
      const at = near(base, [hall.i0 + 1 + Math.round(Math.cos(ang) * R0), hall.j0 + 1 + Math.round(Math.sin(ang) * R0)], 7);
      if (!at || E.gold < k0.gold + keepG || E.wood < k0.wood + keepW) break;
      const r = cmd({ t: 'build', kind: base, ci: at[0], cj: at[1], ids: idle.slice(0, 2).map(u => u.id) });
      if (r.ok) { const b = town.buildings.get(r.ids[0]); b.collect = kind; b.collectFail = 0; finish(b); say(`collect: ${base} for ${kind}`); }
      break;
    }
    // units: one of each its buildings can train now
    for (const b of town.buildings.values()) {
      if (b.seat !== seat || b.site || b.upgrading || !K[b.kind].trains || (b.train?.length || 0) >= 6) continue;
      for (const what of K[b.kind].trains) {
        if (seen.has('u:' + what) || S.units.some(u => u.seat === seat && u.kind === what)) { seen.add('u:' + what); continue; }
        const U = W.unitRow(what); if ((U.age || 1) > E.age || (U.tech && W.town.techWhy(E, U.tech))) continue;
        if (E.gold < (U.gold || 0) + keepG + 50 || E.wood < (U.wood || 0) + keepW + 100) continue;
        const r = cmd({ t: 'train', id: b.id, what }); if (r.ok) { seen.add('u:' + what); say(`collect: train ${what}`); return; }
        if (/^Room for/.test(r.reason || '')) needRoom = true;
      }
    }
  }
  let armyAt = 0, sent = false, lent = false;          // (R8: lent = its soldiers march with the siege party: no home defence)
  const rally = () => { const K = S.march.places.keep.at, d = Math.hypot(K[0] - hall.x, K[1] - hall.z) || 1; return [hall.x + (K[0] - hall.x) / d * 22, hall.z + (K[1] - hall.z) / d * 22]; };
  function army3() {
    const U = W.unitRow;
    const soldiers = S.units.filter(u => u.seat === seat && !u.dead && !u.hd && !u.civil && u.kind !== 'worker' && u.kind !== 'wagon');
    // train: every finished barracks keeps two in its queue while the army is short
    const queued = W.queued(seat);
    for (const b of town.buildings.values()) {
      if (b.seat !== seat || b.site || b.upgrading || !K[b.kind].trains || K[b.kind].hall) continue;
      if ((b.train?.length || 0) >= 2 || soldiers.length + queued >= (army ?? (collect || instant ? 24 : Math.min(45, 18 + 3 * E.age)))) continue;
      // keep wood for the town: always 500 back, and 900 while the plan is unfinished before the grace period ends
      if (E.wood < 500 || (S.time < (S.tuning.grace ?? 600) - 180 && E.wood < 900 && placed < plan.length)) continue;
      // (R9: from the Steam Age the army is kept from the last eight ages only: the old lines are what Retire makes room from)
      const can = k => (U(k).age || 1) <= E.age && !W.town.techWhy?.(E, U(k).tech) && (E.age < 13 || (U(k).age || 1) >= E.age - 8);
      const ranged = (RANGED_BEST[b.kind] || []).find(can);
      const melee = (SOLDIER_BEST[b.kind] || []).find(can);
      const pick = ranged && soldiers.filter(u => u.range > 4).length < soldiers.length * 0.4 ? ranged : melee || ranged;
      if (pick && E.gold >= (U(pick).gold || 0) + 30 && E.wood >= (U(pick).wood || 0) + 100) cmd({ t: 'train', id: b.id, what: pick });
    }
    // the Bronze Age: barracks into an Improved Barracks, the second into an Archery Range (via an Improved Barracks)
    if (E.age >= 5) {
      const bs = [...town.buildings.values()].filter(b => b.seat === seat && !b.site && !b.upgrading && (b.kind === 'barracks' || b.kind === 'barracks2') && !b.train?.length);
      const want = [...town.buildings.values()].filter(b => b.seat === seat && b.kind === 'archery').length ? null : 'archery';
      for (const b of bs) {
        if (b.kind === 'barracks' && E.gold > 300) { const r = cmd({ t: 'upgrade', id: b.id, to: 'barracks2' }); if (r.ok) { if (instant) b.upgrading.progress = b.upgrading.need; break; } }
        if (b.kind === 'barracks2' && want && [...town.buildings.values()].filter(q => q.seat === seat && q.kind === 'barracks2').length > 1) { const r = cmd({ t: 'upgrade', id: b.id, to: want }); if (r.ok) { if (instant) b.upgrading.progress = b.upgrading.need; break; } }
      }
    }
  }
  // ---------------------------------------------------------------- R12: defending like a player
  // The tower lines a bot raises its towers along (each step opens with its age and its research; the first that may be
  // built is taken): the arrow line for most, the cannon line for every third tower once the Steam Age comes.
  const TOWER_LINE = ['tower', 'guardtower', 'guardtower2', 'guardtower3', 'gatling', 'machinegun', 'whirlwind'];
  const CANNON_LINE = ['guardtower3', 'cannontower', 'rocketry', 'lasertower'];
  const WALL_LINE = ['wall', 'wall2', 'wall3', 'wall4', 'wall5'], GATE_LINE = ['gate', 'gate2', 'gate3', 'gate4', 'gate5'];
  let defAt = 0;
  const foesNear = (x, z, r) => S.units.some(u => u.seat < 0 && !u.dead && !u.civil && (u.x - x) ** 2 + (u.z - z) ** 2 < r * r);
  /** What may be spent on defence now: 60 % of the next age's price is kept back, except in the last minutes before the war
   *  starts (and while foes are at the town) when the towers come first. */
  function spare(gold, wood, urgent = false) {
    const nx = !E.ageUp && E.age < (S.tuning?.ageCap ?? 20) && S.ages?.ages?.[E.age];
    const kg = urgent || !nx ? 0 : nx.gold * 0.6, kw = urgent || !nx ? 0 : nx.wood * 0.6;
    return E.gold - gold >= kg + 20 && E.wood - wood >= kw + 150;
  }
  function towerSpots() {
    // inside each gate (both sides of the road), then a ring round the hall at 11 cells
    const out = [], hi = hall.i0 + 1, hj = hall.j0 + 1;
    for (const [di, dj] of DIRS) { const wi = hi + di * (wallAt + 2), wj = hj + dj * (wallAt + 2); out.push([wi + (dj ? 2 : 0) + (di ? -di : 0), wj + (di ? 2 : 0) + (dj ? -dj : 0)], [wi - (dj ? 2 : 0) + (di ? -di : 0), wj - (di ? 2 : 0) + (dj ? -dj : 0)]); }
    for (let k = 0; k < 8; k++) { const a = (k + 0.5) / 8 * Math.PI * 2; out.push([hi + Math.round(Math.cos(a) * 11), hj + Math.round(Math.sin(a) * 11)]); }
    return out;
  }
  function defenceStep() {
    if (S.time < defAt || !hall || hall.site || E.age < 2) return;
    defAt = S.time + 4;
    const grace = S.tuning?.grace ?? 600, warSoon = S.time > grace - 300;
    const mineB = [...town.buildings.values()].filter(b => b.seat === seat && !b.removed);
    const threat = foesNear(hall.x, hall.z, 160);
    const workers = mine('worker'), idle = workers.filter(u => (!u.job || u.job.kind === 'chop') && u.state !== 'move');
    // 1. towers (the plan's gate towers count): 4 before the war, then 6 + one every two ages (at most 14); a new one only
    //    when none is going up
    const towers = mineB.filter(b => K[b.kind].tower && !K[b.kind].camp), going = towers.filter(b => b.site);
    const want = Math.min(14, warSoon ? 6 + Math.floor(E.age / 2) : 4);
    if (towers.length < want && !going.length && idle.length >= 2 && spare(K.tower.gold, K.tower.wood, warSoon && towers.length < 4)) {
      for (const sp of towerSpots()) {
        if (towers.some(t => Math.abs(t.i0 - sp[0]) < 3 && Math.abs(t.j0 - sp[1]) < 3)) continue;
        const at = near('tower', sp, 2); if (!at) continue;
        const r = cmd({ t: 'build', kind: 'tower', ci: at[0], cj: at[1], ids: idle.splice(0, 2).map(u => u.id) });
        if (r.ok) { say('defence: a watch tower'); break; }
      }
    }
    // 2. one upgrade at a time: a tower up its line, else a wall piece or a gate up a tier
    if (!mineB.some(b => b.upgrading && (K[b.kind].tower || K[b.kind].wall || K[b.kind].gate))) {
      const step = (b, line) => { const i = line.indexOf(b.kind); if (i < 0 || i >= line.length - 1) return null; const to = line[i + 1], k = K[to]; if (!k || (k.age || 1) > E.age || W.town.techWhy?.(E, k.tech)) return null; return to; };
      let done = false;
      for (const b of towers.filter(b => !b.site).sort((a, b) => TOWER_LINE.indexOf(a.kind) - TOWER_LINE.indexOf(b.kind))) {
        const line = b.id % 3 === 0 && E.age >= 13 && CANNON_LINE.includes(b.kind) ? CANNON_LINE : CANNON_LINE.slice(1).includes(b.kind) ? CANNON_LINE : TOWER_LINE;
        const to = step(b, line); if (!to || !spare(K[to].gold, K[to].wood, threat)) continue;
        if (cmd({ t: 'upgrade', id: b.id, to }).ok) { say(`defence: ${K[b.kind].name} → ${K[to].name}`); done = true; break; }
      }
      if (!done && !threat) for (const b of mineB) {
        if (b.site || !(K[b.kind].wall || K[b.kind].gate)) continue;
        const to = step(b, K[b.kind].wall ? WALL_LINE : GATE_LINE); if (!to || !spare(K[to].gold * 3, K[to].wood * 3)) continue;
        if (cmd({ t: 'upgrade', id: b.id, to }).ok) break;
      }
    }
    // 3. repairs: the worst hurt building first, two workers each, two at a time, once no foe is within 60 m of it
    const mending = new Set(workers.filter(u => u.job?.kind === 'mend').map(u => u.job.target));
    if (mending.size < 2) {
      const hurt = mineB.filter(b => !b.site && b.kind !== 'road' && b.life < b.maxLife * 0.7 && !mending.has(b.id) && !foesNear(b.x, b.z, 60)).sort((a, b) => a.life / a.maxLife - b.life / b.maxLife);
      for (const b of hurt) {
        if (mending.size >= 2 || idle.length < 2) break;
        const c = W.mendCost(b); if (!spare(c.gold, c.wood, true)) continue;
        if (cmd({ t: 'mend', id: b.id, ids: idle.splice(0, 2).map(u => u.id) }).ok) mending.add(b.id);
      }
    }
  }
  /** A rebel camp within 450 m of the hall: the army burns it down — only when no foe is near the town and it has 12
   *  soldiers and more than the Rebels standing at the camp (its towers, guards and workers); it comes home when
   *  half of those sent have fallen and leaves that camp alone for 5 minutes. → true while the army is out at a camp (the
   *  home defence then waits). */
  let campGo = null, campSent = 0, campCool = 0;
  const rebelsAt = (u, r) => S.units.filter(o => o.seat === -1 && !o.dead && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 < r * r).length;
  function campStep() {
    if (lent || !hall || !S.happen) return false;
    const soldiers = mine().filter(u => !u.hd && !u.civil && u.kind !== 'worker' && u.kind !== 'wagon');
    if (foesNear(hall.x, hall.z, 150)) { campGo = null; return false; }
    const camp = campGo != null ? S.unit(campGo) : null;
    if (camp && !camp.dead) {
      if (soldiers.length < campSent * 0.5) { say('the army comes home from a rebel camp it could not burn'); campGo = null; campCool = S.time + 300; return false; }
      if (S.time % 6 < 0.6) { const free = soldiers.filter(u => u.state !== 'fight' && u.target !== camp.id); if (free.length) S.attack(free.map(u => u.id), camp.id); }
      return true;
    }
    if (campGo != null) { say('a rebel camp burnt'); campGo = null; return false; }
    if (soldiers.length < 12 || S.time < campCool) return false;
    let best = null, bd = 450 * 450;
    for (const c of S.happen.camps) { const u = S.unit(c.unit); if (!u || u.dead) continue; const d = (u.x - hall.x) ** 2 + (u.z - hall.z) ** 2; if (d < bd) { bd = d; best = u; } }
    if (!best || soldiers.length < rebelsAt(best, 95)) return false;
    campGo = best.id; campSent = soldiers.length; say(`army out to burn a rebel camp ${Math.round(Math.sqrt(bd))} m away`);
    S.order(soldiers.map(u => u.id), best.x, best.z, { mode: 'amove', loose: true });
    return true;
  }
  /** hire: () → a seat whose hero this empire pays (the reference's pay: income × pay / 75 + 3 × pay experience and pay / 25
   *  trade points a tick, given every 50 s); pay 15 % while the ages are young, 25 % from the Bronze Age (the reference: under 25 % the
   *  pay brings no trade points at all — pay / 25 rounded down). */
  let hireAt = 0;
  function hireStep() {
    if (!hire || S.time < hireAt) return; hireAt = S.time + 30;
    const me = S.seats[seat];
    if (!me || !S.coopCmd) return;
    if (me.hire == null) { const h = hire(); if (h != null && h !== seat && S.coopCmd(seat, { t: 'hire', hero: h }).ok) say(`hired seat ${h}'s hero`); return; }
    const want = E.age >= 5 ? 25 : 15;
    if ((E.payment || 0) < want) S.coopCmd(seat, { t: 'pay', by: 5 });
  }
  /** Foes near the town: every soldier at them; else back to the gathering spot. */
  function defend(soldiers) {
    if (lent || !hall || S.time < armyAt) return;
    armyAt = S.time + 2;
    // foes near the town: everyone at them; else back to the gathering spot
    const R2 = 150 * 150;
    const foes = S.units.filter(u => u.seat < 0 && !u.dead && (u.x - hall.x) ** 2 + (u.z - hall.z) ** 2 < R2);
    const free = soldiers.filter(u => u.state !== 'fight');
    if (foes.length) {
      const f = foes.sort((a, b) => ((a.x - hall.x) ** 2 + (a.z - hall.z) ** 2) - ((b.x - hall.x) ** 2 + (b.z - hall.z) ** 2))[0];
      if (free.length) { S.order(free.map(u => u.id), f.x, f.z, { mode: 'amove', loose: true }); if (!sent) say(`army out to ${f.kind}`); sent = true; }
    } else {
      sent = false;
      const [rx, rz] = rally();
      const away = free.filter(u => (u.x - rx) ** 2 + (u.z - rz) ** 2 > 30 * 30 && u.state !== 'move');
      if (away.length) S.order(away.map(u => u.id), rx, rz, { mode: 'amove', loose: true });
    }
  }

  // ---------------------------------------------------------------- R10: the caretaker in full
  // A player is away and the room says "Helper keeps it going" (care 'bot'; owner D8: fed, happy and defended, nothing big
  // spent). From the moment it takes over it keeps:
  //   - the town fed and content (rations down when the store runs low, up when it is full; tax down when unhappy);
  //   - the town's level: as many workers and soldiers as there were when the player left (losses trained again at the
  //     town hall and the barracks, the best its age allows), sites the player had laid finished;
  //   - what stood: a building lost (burnt, broken by a war band) is laid again on its own spot and raised again to what it
  //     was (a Stables again by its chain); hurt buildings repaired by its workers (js/sim/works.js 'mend');
  //   - the town defended: soldiers within 250 m of the town hall go at any foe within 150 m of it, then back to the
  //     gathering spot; soldiers the player sent further off are left where they were;
  //   - idle workers chopping.
  // "Nothing big": it never starts an age, a research project, a wonder or a new kind of building, and never spends the
  // store below half of what it held when the player left (income on top is its to use). What it did is counted for the
  // player's "While you were away" (server/room.js).
  const CARE = { soldiersNear: 250, reserve: 0.5, hurt: 0.85, menders: 2, mending: 2, rebuildTries: 3 };
  const cs = { level: null, reserve: null, known: null, lost: [], report: { repaired: 0, rebuilt: 0, trained: 0, workers: 0, finished: 0, rations: 0, tax: 0 } };
  const soldiersOf = () => mine().filter(u => !u.hd && !u.civil && u.kind !== 'worker' && u.kind !== 'wagon' && !W.unitRow(u.kind).merc && !W.unitRow(u.kind).summon);
  function careInit() {
    cs.level = { soldiers: soldiersOf().length, workers: mine('worker').length };
    cs.reserve = { gold: Math.floor(E.gold * CARE.reserve), wood: Math.floor(E.wood * CARE.reserve) };
    cs.known = new Map();
    for (const b of town.buildings.values()) if (b.seat === seat && !b.site && b.kind !== 'road' && !b.camp) cs.known.set(b.id, { kind: b.kind, i: b.i0, j: b.j0 });
  }
  const canSpend = (g = 0, w = 0) => E.gold - g >= cs.reserve.gold && E.wood - w >= cs.reserve.wood;
  let careAt = 0;
  function careThink(workers) {
    if (!hall || hall.removed) hall = ownHall();
    if (!hall || hall.site) return;
    if (!cs.level) careInit();
    const R = cs.report;
    if (E.last && E.food < E.last.need * 20 && E.rations > 4) { if (cmd({ t: 'econ', rations: E.rations - 1 }).ok) R.rations--; }
    else if (E.last && E.food > E.last.need * 60 && E.rations < 6) { if (cmd({ t: 'econ', rations: E.rations + 1 }).ok) R.rations++; }
    if (E.happy < 350 && E.tax > 0) { if (cmd({ t: 'econ', tax: E.tax - 1 }).ok) R.tax--; }
    const home = soldiersOf().filter(u => (u.x - hall.x) ** 2 + (u.z - hall.z) ** 2 < CARE.soldiersNear ** 2);
    defend(home);
    const idle = workers.filter(u => (!u.job || u.job.kind === 'chop') && u.state !== 'move');
    const take = n => { const out = []; while (out.length < n && idle.length) out.push(idle.pop()); return out; };
    if (S.time >= careAt) {
      careAt = S.time + 3;
      // what stood and is gone: laid again on its own spot (by its chain), then raised to what it was
      for (const [id, k] of cs.known) if (!town.buildings.has(id) || town.buildings.get(id).removed) { cs.known.delete(id); cs.lost.push({ ...k, tries: 0 }); }
      for (let n = 0; n < cs.lost.length && idle.length; n++) {
        const L = cs.lost[n], base = chainOf(L.kind)[0], kb = K[base];
        if (!canSpend(kb.gold || 0, kb.wood || 0)) break;
        const r = base === 'wall' ? cmd({ t: 'line', kind: 'wall', cells: [[L.i, L.j]], ids: take(1).map(u => u.id) }) : cmd({ t: 'build', kind: base, ci: L.i, cj: L.j, ids: take(2).map(u => u.id) });
        if (r.ok) { const b = town.buildings.get(r.ids[0]); if (b && base !== L.kind) b.careTo = L.kind; if (b) cs.known.set(b.id, { kind: L.kind, i: L.i, j: L.j }); R.rebuilt++; cs.lost.splice(n--, 1); }
        else if (++L.tries >= CARE.rebuildTries) cs.lost.splice(n--, 1);
      }
      // rebuilt ones go back up their chain
      for (const b of town.buildings.values()) {
        if (b.seat !== seat || !b.careTo || b.site || b.upgrading) continue;
        const ch = chainOf(b.careTo), i = ch.indexOf(b.kind);
        if (i < 0 || i >= ch.length - 1) { delete b.careTo; continue; }
        const nk = K[ch[i + 1]]; if (!canSpend(nk.gold || 0, nk.wood || 0)) continue;
        if (cmd({ t: 'upgrade', id: b.id, to: ch[i + 1] }).ok && ch[i + 1] === b.careTo) delete b.careTo;
      }
      // hurt buildings mended, the worst first (two at a time, two workers each)
      const mending = new Set(workers.filter(u => u.job?.kind === 'mend').map(u => u.job.target));
      const hurt = [...town.buildings.values()].filter(b => b.seat === seat && !b.site && !b.removed && b.kind !== 'road' && b.life < b.maxLife * CARE.hurt && !mending.has(b.id)).sort((a, b) => a.life / a.maxLife - b.life / b.maxLife);
      for (const b of hurt) {
        if (mending.size >= CARE.mending || !idle.length) break;
        const c = W.mendCost(b); if (!canSpend(c.gold, c.wood)) continue;
        const r = cmd({ t: 'mend', id: b.id, ids: take(CARE.menders).map(u => u.id) });
        if (r.ok) { mending.add(b.id); R.repaired++; }
      }
      // sites the player had laid: finished by idle workers
      for (const b of town.buildings.values()) { if (b.seat !== seat || !b.site || b.crew || !idle.length) continue; if (cmd({ t: 'work', ids: take(1).map(u => u.id), id: b.id }).ok) { R.finished++; if (!b.careSite) b.careSite = true; } }
      // the level: workers at the town hall, soldiers at the barracks (the best each can train now)
      const queued = W.queued(seat);
      if (workers.length + (hall.train?.length || 0) < cs.level.workers && !hall.upgrading && canSpend(W.unitRow('worker').gold || 0, W.unitRow('worker').wood || 0)) { if (cmd({ t: 'train', id: hall.id }).ok) R.workers++; }
      const sold = soldiersOf().length;
      if (sold + queued < cs.level.soldiers) for (const b of town.buildings.values()) {
        if (b.seat !== seat || b.site || b.upgrading || !K[b.kind].trains || K[b.kind].hall || (b.train?.length || 0) >= 1) continue;
        const can = k => (W.unitRow(k).age || 1) <= E.age && !W.town.techWhy?.(E, W.unitRow(k).tech);
        const pick = (SOLDIER_BEST[b.kind] || []).find(can) || (RANGED_BEST[b.kind] || []).find(can);
        if (!pick) continue;
        const U = W.unitRow(pick); if (!canSpend(U.gold || 0, U.wood || 0)) continue;
        if (cmd({ t: 'train', id: b.id, what: pick }).ok) { R.trained++; break; }
      }
    }
    for (const u of idle) if (!u.job) cmd({ t: 'chop', ids: [u.id], tree: -1 });
  }
  /** What the caretaker did since it took over (the "While you were away" card). */
  const careReport = () => ({ ...cs.report, lostWaiting: cs.lost.length, level: cs.level ? { ...cs.level } : null });
  if (care || S.time > 1) { const h0 = ownHall(); if (h0) { hall = h0; if (!care) { phase = 'town'; plan = makePlan(); placed = 0; } } else if (em.wagon && (w => w && !w.gone)(S.unit(em.wagon))) phase = 'drive'; else phase = 'hall'; }

  return {
    /** R4: saving (the room server keeps its bot seats across a restart) */
    saveState: () => ({ phase, thinkAt, hall: hall?.id ?? null, plan, placed, armyAt, sent, driveFrom, seen: [...seen], care: care ? { level: cs.level, reserve: cs.reserve, known: cs.known ? [...cs.known] : null, lost: cs.lost, report: cs.report, careAt } : null }),
    loadState(st) { ({ phase, thinkAt, plan, placed, armyAt, sent } = st); driveFrom = st.driveFrom ?? null; hall = st.hall != null ? town.buildings.get(st.hall) || null : null; seen.clear(); for (const k of st.seen || []) seen.add(k);
      if (st.care) { cs.level = st.care.level; cs.reserve = st.care.reserve; cs.known = st.care.known ? new Map(st.care.known) : null; cs.lost = st.care.lost || []; Object.assign(cs.report, st.care.report || {}); careAt = st.care.careAt || 0; } },
    careReport,
    seen,
    care,
    get hall() { return hall; },
    /** R8: lend the soldiers to a siege party (it orders them; the bot keeps training) */
    get lent() { return lent; }, set lent(v) { lent = !!v; },
    step() {
      if (S.time < thinkAt) return;
      thinkAt = S.time + 0.5;
      think();
    },
    get plan() { return plan; }, get placed() { return placed; }, get phase() { return phase; }, log,
  };
}

/**
 * A bot for a seat's hero (R3): spends every point into one skill (the axe by default: strength = life and damage),
 * hunts creeps at the lairs within reach of home (the nearest first; a harder lair only from level 8), rests at a camp
 * under 40 % life, goes home to the town when foes come near it, and keeps out of the Black Keep's land.
 *   const hb = createHeroBot(sim, seat, { skill: 'axe', home: () => [x, z], reach: 450 })   hb.step() every sim step
 */
/** R6: the weapon skill a class's bot puts its points into (its main attribute ×4: the most life or damage a point). */
export const BOT_SKILL = { warrior: 'axe', ranger: 'hand', necromancer: 'elemental', monk: 'hand', cleric: 'elemental', wizard: 'elemental', trader: 'axe' };
/** The skill for his next point: a strength class all into the axe; the others take turns between their own skill and the
 *  axe (strength is life — a hero of intellect alone has the 150 life he started with). */
export const botPoint = hd => {
  if (hd.cls === 'trader') return (hd.skills.axe || 0) > (hd.skills.elemental || 0) ? 'elemental' : 'axe';      // (his Gold Rush wants mana: intellect in turn)
  return BOT_SKILL[hd.cls] === 'axe' || ((hd.skills.axe || 0) >= (hd.skills[BOT_SKILL[hd.cls]] || 0)) ? BOT_SKILL[hd.cls] || 'axe' : 'axe';
};
const SELF_HITS = { battlecry: 12, thornring: 14, firenova: 18, deathquake: 20, taunt: 30, lightray: 25 };
/**
 * R6: a hero's skills in a fight, as a sensible player would use them (the bots, the class sims): a foe skill at the one
 * he fights, a ground skill where his foe stands, a ring or a cry when foes are close, a shield while fighting, Mend /
 * Gold Rush / Healing Spray when hurt, servants whenever there is room; a healing potion under a third of his life.
 * → the skill cast (or null).
 */
export function heroFight(S, seat) {
  const h = S.heroes.of(seat); if (!h || h.dead || h.hd.fallen || h.hd.reviving || h.hd.camp || h.hd.inside) return null;
  const hd = h.hd, SK = S.heroes.skills; if (!SK) return null;
  if (h.hp < h.maxHp * 0.33) { const k = hd.bag.findIndex(b => b && /^heal/.test(b.id)); if (k >= 0 && S.heroCmd(seat, { t: 'use', slot: k }).ok) return 'potion'; }
  if (hd.mana < hd.maxMana * 0.2) { const k = hd.bag.findIndex(b => b && /^mana/.test(b.id)); if (k >= 0) S.heroCmd(seat, { t: 'use', slot: k }); }
  const foe = typeof h.target === 'number' ? S.unit(h.target) : null;
  let near = 0; S.combat.near(h.x, h.z, 20, o => { if (o.seat < 0 && !o.dead) near++; return false; });
  const fighting = h.state === 'fight' || near > 0;
  for (const sp of SK.record(h)) {
    if (!sp.tier || sp.ready > 0 || (sp.mana && hd.mana < sp.mana)) continue;
    if (sp.kind === 'passive' || sp.kind === 'auto' || sp.kind === 'weapon' || sp.kind === 'toggle') continue;
    const id = sp.id; let go = false, opts = {};
    if (id === 'spots' || id === 'clearsight' || id === 'calltoarms' || id === 'vanish') continue;
    if (id === 'servants') go = S.units.filter(o => !o.dead && o.summonBy === h.id && o.kind === 'servant').length < 12 && (fighting || hd.mana > hd.maxMana * 0.6);
    else if (id === 'mend') go = h.hp < h.maxHp * 0.4;
    else if (id === 'goldrush' || id === 'spray') go = h.hp < h.maxHp * 0.6, opts.at = [h.x, h.z];
    else if (id === 'holyshield' || id === 'spiritshield') go = fighting && !hd.spirits;
    else if (SELF_HITS[id]) { let n = 0; S.combat.near(h.x, h.z, SELF_HITS[id], o => { if (o.seat < 0 && !o.dead && !o.civil) n++; return false; }); go = n > 0; }
    else if (sp.target === 'foe') { go = fighting; if (foe && !foe.dead) opts.target = foe.id; }
    else if (sp.target === 'ground') { go = fighting && !!(foe && !foe.dead); if (go) opts.at = [foe.x, foe.z]; }
    if (!go) continue;
    if (S.heroCmd(seat, { t: 'cast', skill: id, ...opts }).ok) return id;
  }
  return null;
}
/** R6: in a trader town with trade points: a healing potion or two (a General also hires mercenaries). */
export function heroShop(S, seat) {
  const h = S.heroes.of(seat); if (!h || h.dead || !S.heroes.items?.townOf(h)) return 0;
  const tp = () => S.seats[seat].tp || 0; let n = 0;
  while (h.hd.bag.filter(b => b && /^heal/.test(b.id)).length < 2 && tp() >= 20 && h.hd.bag.some(b => !b)) { if (!S.heroCmd(seat, { t: 'buy', shop: 'priestess', item: tp() >= 60 ? 'heal2' : 'heal1' }).ok) break; n++; }
  if (h.hd.type === 'general') for (const k of ['merc_warrior', 'merc_archer', 'merc_cleric']) if (tp() >= 80 && S.heroCmd(seat, { t: 'hire', kind: k }).ok) n++;
  return n;
}
export function createHeroBot(S, seat, { skill = null, home = null, reach = 450, care = false } = {}) {
  // (R4: each seat's bot thinks on its own beat — eight heroes choosing a lair in the same step made the room server wait
  // for eight whole-map paths at once)
  let thinkAt = (seat % 9) * 0.29, lairAt = null, log = [], rs = 99 + seat * 7, shopAt = 0, siege = false;
  const rnd = () => { rs = (rs * 1103515245 + 12345) >>> 0; return rs / 4294967296; };
  const say = t => log.push(`${Math.round(S.time)} s: ${t}`);
  const keep = S.march.places.keep, KR = keep.gorge.outer + 60;
  function think() {
    const h = S.heroes.of(seat); if (!h || h.dead || h.hd.fallen) return;
    const hd = h.hd;
    while (hd.points > 0) { const r = S.heroCmd(seat, { t: 'spend', skill: skill || botPoint(hd) }); if (!r.ok) break; }
    if (!hd.type && S.heroes.skills) S.heroCmd(seat, { t: 'type', type: 'freelancer' });
    if (hd.reviving || hd.camp) return;
    heroFight(S, seat);
    if (siege) return;                    // (R8: marching with a siege party: it orders him)
    if (!care && (S.seats[seat].tp || 0) >= 20) heroShop(S, seat);
    const base = home ? home() : S.march.places.crossing.at;
    // hurt: rest (a camp needs 50 m clear of foes; else walk home first)
    if (h.hp < h.maxHp * 0.4) {
      const r = S.heroCmd(seat, { t: 'camp' });
      if (r.ok) { say(`camp ${Math.round(r.secs)} s`); return; }
      if (h.state !== 'move' || h.mode !== 'move') S.order([h.id], base[0], base[1], { mode: 'move' });
      return;
    }
    if (h.state === 'fight') return;
    // R4 caretaker: the hero keeps himself safe (rests when hurt, above) and stands where he was left; R10: within 300 m of
    // his town when foes come within 150 m of it, he goes to help
    if (care) {
      if (h.state === 'move' && h.mode === 'amove') return;
      let foe = null, fd = 150 * 150;
      if ((h.x - base[0]) ** 2 + (h.z - base[1]) ** 2 < 300 * 300) for (const u of S.units) { if (u.seat >= 0 || u.dead || u.civil || u.seat === -99) continue; const d = (u.x - base[0]) ** 2 + (u.z - base[1]) ** 2; if (d < fd) { fd = d; foe = u; } }
      if (foe) S.order([h.id], foe.x, foe.z, { mode: 'amove' });
      return;
    }
    // R6: trade points and no potion: a walk to the nearest trader town (heroShop buys there), every few minutes at most
    if (S.heroes.items && (S.seats[seat].tp || 0) >= 60 && !hd.bag.some(b => b && /^heal/.test(b.id)) && !S.heroes.items.townOf(h) && S.time > (shopAt || 0)) {
      const t = [...S.march.places.towns].sort((p, q) => Math.hypot(p.at[0] - h.x, p.at[1] - h.z) - Math.hypot(q.at[0] - h.x, q.at[1] - h.z))[0];
      shopAt = S.time + 300; lairAt = { l: null, until: S.time + 90 }; S.order([h.id], t.at[0] + 4, t.at[1] + 8, { mode: 'move' }); say(`to ${t.name} to shop`); return;
    }
    if (lairAt && !lairAt.l && S.time < lairAt.until && !S.heroes.items?.townOf(h)) return;
    // R7: quests — hand in what he carries, go after his quest's monster or potion, help a town under attack or the cargo
    // wagon, else take a quest from a giver within reach now and then
    if (S.quests && questThink(h)) return;
    // the town attacked: home
    const foesHome = S.units.some(u => u.seat < 0 && !u.dead && (u.x - base[0]) ** 2 + (u.z - base[1]) ** 2 < 150 * 150);
    if (foesHome && (h.x - base[0]) ** 2 + (h.z - base[1]) ** 2 > 60 * 60) { if (h.mode !== 'amove' || h.state !== 'move') { S.order([h.id], base[0], base[1], { mode: 'amove' }); say('home to defend'); } return; }
    // R12: what a player does about the Regent's events — break the Black Obelisk (each one left standing 600 s makes the
    // Strength 2 greater) and burn a rebel camp near home (each sends war bands every 20 s), as a player would on the card
    if (S.happen && eventThink(h, base)) return;
    // the nearest lair within reach of home, out of the Keep's land
    if (!lairAt || S.time > lairAt.until) {
      const ok = S.march.lairs.filter(l => (!l.hard || hd.level >= 8) && Math.hypot(l.x - base[0], l.z - base[1]) < reach && Math.hypot(l.x - keep.at[0], l.z - keep.at[1]) > KR);
      ok.sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z));
      const pick = ok[Math.floor(rnd() * Math.min(3, ok.length))] || ok[0];
      if (pick) { lairAt = { l: pick, until: S.time + 150 + (seat % 9) * 3 }; S.order([h.id], pick.x + 8, pick.z + 8, { mode: 'amove' }); say(`to ${pick.id} (level ${hd.level})`); }
    }
  }
  function eventThink(h, base) {
    const ob = S.happen.ob, hd = h.hd, d2 = (u, at) => (u.x - at[0]) ** 2 + (u.z - at[1]) ** 2;
    const o = ob?.spawn === 3 && ob.unit != null ? S.unit(ob.unit) : null;
    let target = null, why = null;
    // (only while he has more than 4 lives left: a hero on his last lives keeps to the lairs)
    if (hd.lives <= 4) return false;
    if (o && !o.dead && hd.level >= 3 && (d2(o, [h.x, h.z]) < (reach * 2) ** 2 || d2(o, base) < (reach * 2) ** 2)) { target = o; why = 'to break the Black Obelisk'; }
    if (!target && hd.level >= 6) for (const c of S.happen.camps) { const u = S.unit(c.unit); if (u && !u.dead && d2(u, base) < reach * reach) { target = u; why = 'to burn a rebel camp'; break; } }
    if (!target) return false;
    if (d2(target, [h.x, h.z]) < 25 * 25) { if (h.target !== target.id && h.state !== 'fight') S.attack([h.id], target.id); questGo = { why, until: S.time + 10 }; return true; }
    return goTo(h, [target.x, target.z], 'amove', why, 90);
  }
  let questAt = 0, questGo = null;
  const goTo = (h, at, mode, why, hold = 60) => { if (questGo && questGo.why === why && S.time < questGo.until && h.state === 'move') return true; questGo = { why, until: S.time + hold }; lairAt = { l: null, until: S.time + hold }; const o = S.order([h.id], at[0], at[1], { mode }); if (o) say(why); return !!o; };
  function questThink(h) {
    const Q = S.quests, hd = h.hd, far = (at, r) => !at || Math.hypot(at[0] - h.x, at[1] - h.z) > r;
    if (hd.questGo != null) return true;                                   // walking to a giver
    if (hd.bag?.some(s => s && /^quest_/.test(s.id))) { const r = S.heroCmd(seat, { t: 'handin' }); if (r.ok) { questGo = { why: 'hand in', until: S.time + 120 }; lairAt = { l: null, until: S.time + 120 }; say('to the Captain to hand in'); return true; } }
    const mine = Q.quests.filter(q => q.seat === seat && (q.state === 'on' || q.state === 'potion'));
    for (const q of mine) {
      if (!q.place || far(q.place, reach * 2)) continue;
      if (q.state === 'potion') return goTo(h, q.place, 'move', 'to the potion');
      if (q.monster && (q.type === 'slay' || q.type === 'potion' || q.type === 'ambush')) return goTo(h, q.place, 'amove', `after the quest's ${q.kind}`);
    }
    if (Q.camp && !far(Q.camp.at, reach * 2)) return goTo(h, Q.camp.at, 'amove', `to defend ${Q.camp.name}`);
    if (Q.wagon?.unit) { const w = S.unit(Q.wagon.unit); if (w && !w.dead && !far([w.x, w.z], reach)) return goTo(h, [w.x + 4, w.z + 4], 'amove', 'beside the cargo wagon', 8); }
    if (S.time < questAt || mine.length || Q.monsterDrop) return false;
    questAt = S.time + 60;
    const g = Q.givers.filter(o => o.quest && !far([o.x, o.z], reach * 1.6)).sort((a, b) => Math.hypot(a.x - h.x, a.z - h.z) - Math.hypot(b.x - h.x, b.z - h.z))[0];
    if (!g) return false;
    const r = S.heroCmd(seat, { t: 'quest', giver: g.id });
    if (r.ok) { lairAt = { l: null, until: S.time + 200 }; say(`to ${g.name} for a quest`); return true; }
    return false;
  }
  return { step() { if (S.time < thinkAt) return; thinkAt = S.time + 0.5; think(); }, log, care,
    seat, get siege() { return siege; }, set siege(v) { siege = !!v; },
    saveState: () => ({ thinkAt, lairAt: lairAt ? { l: lairAt.l?.id ?? null, until: lairAt.until } : null, rs, shopAt, questAt, questGo: questGo ? { ...questGo } : null }),
    loadState(st) { thinkAt = st.thinkAt; rs = st.rs; shopAt = st.shopAt || 0; questAt = st.questAt || 0; questGo = st.questGo || null; lairAt = st.lairAt ? { l: st.lairAt.l == null ? null : S.march.lairs.find(l => l.id === st.lairAt.l) || null, until: st.lairAt.until } : null; } };
}

/**
 * R8: a siege party — the armies and heroes of some seats taking the Black Keep the way players would: they gather on the
 * March's own way in, just short of the Keep's land; push along that way a stretch at a time (attack-moving: the Rebels in
 * the Burnt Fields, the causeway, the curtain's gateway, the courtyard), a stretch done when most of them stand at its end
 * and nothing of the foes is left round it; at the Iron Regent everyone attacks him and the heroes cast (heroFight); under
 * a third of their strength they fall back to gather again (new soldiers from home join there). Pure (node tools).
 *   const sb = createSiegeBot(S, seats, { empireBots, heroBots })   sb.step() every sim step   sb.report()
 */
export function createSiegeBot(S, seats0, { empireBots = [], heroBots = [], retreat = 0.33, gatherFor = 300, start = 0, stretchFor = 90, minArmy = 5, rest = 0, party = null } = {}) {
  // (party: a function → { seats, empireBots, heroBots } for a room whose bot seats come and go; rest: seconds at home between
  // sieges — 0 for the check, which gathers again at once)
  const P = () => (party ? party() : { seats: seats0, empireBots, heroBots });
  let seats = P().seats;
  const g = S.grid, K = S.march.places.keep, log = [];
  const say = t => log.push(`${Math.round(S.time)} s: ${t}`);
  const inLand = (x, z) => Math.hypot(x - K.at[0], z - K.at[1]) < K.gorge.outer + 30 || pointInPoly(x, z, S.march.places.burnt.poly);
  // the way in: the walked way from the Crossing to the Iron Regent, cut into stretches of ~45 m inside the Keep's land
  let way = null;
  function makeWay() {
    const b = S.unit(S.foes.keep.boss); if (!b) return null;
    const goal = g.nearestWalkable(g.cellAt(b.x, b.z), 4), f = S.flows.field([goal]);
    let c = g.cellAt(...S.march.places.crossing.at); const pts = [];
    for (let k = 0; k < 2000 && c >= 0 && c !== goal; k++) { pts.push(g.centre(c)); const n = S.flows.next(f, c); if (n < 0 || n === c) break; c = n; }
    pts.push([b.x, b.z]);
    const first = pts.findIndex(p => inLand(p[0], p[1]));
    const back = Math.max(0, first - 40);                         // (~160 m short of the land: out of the Rebels' and the war bands' way)
    const out = [pts[back]];
    let acc = 0;
    for (let i = first; i < pts.length; i++) { if (i > first) acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc >= 45) { out.push(pts[i]); acc = 0; } }
    out.push([b.x, b.z]);
    return out;
  }
  let phase = 'wait', wp = 1, until = start, members = [], top = 0, best = { wp: 0, garrison: Infinity, boss: 1 }, sieges = 0, thinkAt = 0, wpAt = 0;
  const mine = () => S.units.filter(u => seats.includes(u.seat) && !u.dead && !u.gone && !u.civil && !u.aboard && u.kind !== 'worker' && u.kind !== 'wagon' && u.kind !== 'coin' && (u.hd ? !u.hd.fallen && u.hd.lives > 3 : (S.combat.row(u.kind).dmg ?? 0) > 0));     // (a hero down to his last three lives stays out of it)
  const hpOf = list => list.reduce((a, u) => a + Math.max(0, u.hp), 0);
  const near = (list, at, r) => list.filter(u => (u.x - at[0]) ** 2 + (u.z - at[1]) ** 2 <= r * r);
  const foesAt = (at, r) => { let n = 0; S.combat.near(at[0], at[1], r, o => { if (o.seat < 0 && !o.dead && !o.gone && !o.structure) n++; return false; }); return n; };
  function lend(on) { const q = P(); for (const b of q.empireBots) b.lent = on; for (const b of q.heroBots) b.siege = on; spare(); }
  /** A hero on his last three lives goes back to his own bot (home, camp, lairs) instead of standing with the party. */
  function spare() { for (const b of P().heroBots) { const s = b.seat ?? null; const h = s != null ? S.heroes.of(s) : null; if (h && h.hd.lives <= 3) b.siege = false; } }
  function go(list, at, mode = 'amove') { const ids = list.filter(u => !u.hd?.reviving && !u.hd?.camp).map(u => u.id); if (ids.length) S.order(ids, at[0], at[1], { mode, loose: true }); }
  function think() {
    seats = P().seats; if (!seats.length) return;
    spare();
    if (S.time < until && phase === 'wait') return;
    way ||= makeWay(); if (!way) return;
    const army = mine();
    const b = S.unit(S.foes.keep.boss);
    if (!b) { phase = 'won'; return; }
    best.garrison = Math.min(best.garrison, S.foes.keep.spots.filter(s => s.unit && S.unit(s.unit) && !S.unit(s.unit).dead).length);
    best.boss = Math.min(best.boss, b.hp / b.maxHp);
    if (phase === 'wait') { if (army.length < minArmy) { until = S.time + 30; return; } lend(true); phase = 'gather'; until = S.time + gatherFor; go(army, way[0], 'move'); say(`gather ${army.length} at the edge of the Keep's land`); return; }
    if (phase === 'gather') {
      const here = near(army, way[0], 45);
      if (here.length >= 5 && (here.length >= army.length * 0.75 || S.time > until)) {
        members = here.map(u => u.id); top = hpOf(here); wp = 1; wpAt = S.time; phase = 'push'; sieges++;
        say(`siege ${sieges}: ${here.length} march in (${here.filter(u => u.hd).length} heroes)`);
        go(here, way[wp]);
      } else if (S.time % 15 < 0.6) go(army.filter(u => !here.includes(u) && u.state !== 'move'), way[0], 'move');
      return;
    }
    if (phase === 'fall') { if (S.time > until) { if (rest > 0) { lend(false); phase = 'wait'; until = S.time + rest; say(`home to rest ${Math.round(rest / 60)} min`); } else { phase = 'gather'; until = S.time + gatherFor; go(mine(), way[0], 'move'); } } return; }
    // pushing
    const list = members.map(id => S.unit(id)).filter(u => u && !u.dead && !(u.hd && (u.hd.fallen)));
    if (!list.length || hpOf(list) < top * retreat) { phase = 'fall'; until = S.time + 60; go(list, way[0], 'move'); say(`fall back at stretch ${wp}/${way.length - 1} (${list.length} left)`); return; }
    best.wp = Math.max(best.wp, wp);
    for (const s of seats) heroFight(S, s);
    if (wp >= way.length - 1) {
      const free = list.filter(u => u.target !== b.id);
      if (free.length) S.attack(free.filter(u => !u.hd?.reviving).map(u => u.id), b.id);
      return;
    }
    const at = way[wp], there = near(list, at, 30);
    // (a stretch done: most of them at its end and its foes gone — or held long enough: a guard behind a wall they cannot reach)
    if (there.length >= list.length * 0.5 && (foesAt(at, 40) === 0 || S.time - wpAt > stretchFor)) { wp++; wpAt = S.time; go(list, way[wp]); say(`stretch ${wp}/${way.length - 1} (${list.length} marching)`); }
    else if (S.time % 6 < 0.6) go(list.filter(u => u.state !== 'fight' && u.state !== 'move'), at);
  }
  return {
    step() { if (S.time < thinkAt) return; thinkAt = S.time + 0.5; think(); },
    get phase() { return phase; }, get way() { return way; }, log,
    report: () => ({ phase, sieges, stretch: wp, stretches: way ? way.length - 1 : 0, best: { ...best, boss: Math.round(best.boss * 1000) / 10 } }),
    saveState: () => ({ phase, wp, until, members: [...members], top, best: { ...best }, sieges, wpAt }),
    loadState(st) { if (!st) return; ({ phase, wp, until, top, sieges, wpAt } = st); members = [...(st.members || [])]; best = { ...st.best }; if (best.garrison == null) best.garrison = Infinity; },
  };
}
function pointInPoly(x, z, poly) { let ins = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) ins = !ins; } return ins; }
