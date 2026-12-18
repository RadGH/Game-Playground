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
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function createEmpireBot(S, seat, { instant = false, streets = 9, wallAt = 15 } = {}) {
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
    P.splice(6, 0, { kind: 'campfire', at: [hi - 2, hj - 2] }, { kind: 'woodcutter', at: null, wood: true });
    P.push({ kind: 'foundation', at: by(1, 0, 0, -1), then: 'market' }, { kind: 'foundation', at: by(-1, 0, 0, 1), then: 'firestation' },
      { kind: 'foundation', at: by(0, 1, 0, -1), then: 'tavern' }, { kind: 'foundation', at: by(0, -1, 0, 1), then: 'chapel' },
      { kind: 'campfire', at: [hi + 5, hj + 5] }, { kind: 'barracks', at: by(0, 1, 6, 1) }, { kind: 'tower', at: [hi + 1 + 16 * 1, hj + 1 + 4], age: 2 });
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

  function think() {
    const workers = mine('worker');
    if (phase === 'drive') { const r = cmd({ t: 'unpack' }); if (r.ok) { phase = 'hall'; say('unpacked'); } return; }
    if (phase === 'hall') {
      const c = S.march.places.crossing.at, [ci, cj] = g.ij(g.cellAt(c[0] + 26, c[1] + 6));
      const at = near('townhall', [ci, cj], 10); if (!at) return;
      const r = cmd({ t: 'build', kind: 'townhall', ci: at[0], cj: at[1], ids: workers.map(u => u.id) });
      if (r.ok) { hall = town.buildings.get(r.ids[0]); finish(hall); plan = makePlan(); phase = 'town'; say('town hall laid'); }
      return;
    }
    if (hall.site) return;
    // a picture / frame-check town: never short of gold and wood
    if (instant) { E.gold = Math.max(E.gold, 50000); E.wood = Math.max(E.wood, 50000); }
    // people to industry only as far as the houses still grow: they need happiness / 250 + resting % / 7.5 ≥ 13.5 a tick
    // (the reference's rule, with the 0.8 a second between ticks), so the share at work follows the mood (a 5 % margin)
    if (E.citizens > 100) {
      const rest = 7.5 * (13.5 - E.happy / 250), ind = Math.max(0, Math.min(30, Math.floor((100 - rest - 5) / 5) * 5));
      if (ind !== E.split.industry) cmd({ t: 'econ', split: { industry: ind, commerce: 0, science: 0 } });
    }
    // keep fed and content: rations up when food runs low, tax with happiness
    if (E.last && E.food < E.last.need * 20 && E.rations > 4) cmd({ t: 'econ', rations: E.rations - 1 });
    else if (E.food > 30000 && E.rations < 7) cmd({ t: 'econ', rations: E.rations + 1 });
    if (E.happy > 700 && E.tax < 4) cmd({ t: 'econ', tax: E.tax + 1 });
    else if (E.happy < 350 && E.tax > 0) cmd({ t: 'econ', tax: E.tax - 1 });
    // ages when the money is there
    if (!E.ageUp && E.age < (S.tuning?.ageCap ?? 4)) { const r = cmd({ t: 'age' }); if (r.ok) say(`age ${E.age + 1} started`); }
    // workers: up to 12, a third of them chopping
    if (workers.length + (hall.train?.length || 0) < 12 && E.gold > 200 && !hall.upgrading) cmd({ t: 'train', id: hall.id });
    const choppers = workers.filter(u => u.job?.kind === 'chop');
    const idle = workers.filter(u => !u.job && u.state !== 'move');
    if (choppers.length < Math.ceil(workers.length / 3) && idle.length) cmd({ t: 'chop', ids: [idle.pop().id], tree: -1 });
    // the next things in the plan, while there are idle builders and the price
    const builders = idle.length ? idle : instant ? workers : [];
    let tries = 0;
    while (placed < plan.length && builders.length && tries++ < 4) {
      const P = plan[placed];
      if (P.late && E.age < 2 && !instant) break;
      if (P.age && E.age < P.age) { placed++; continue; }
      const k = K[P.kind];
      if (E.gold < k.gold + 20 || E.wood < k.wood + 50) break;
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
    for (const b of town.buildings.values()) if (b.seat === seat && b.then && !b.site && !b.upgrading && b.kind === 'foundation') { const r = cmd({ t: 'upgrade', id: b.id, to: b.then }); if (r.ok) { if (instant) { b.upgrading.progress = b.upgrading.need; } delete b.then; } }
    // idle builders help any site nobody works on
    const lonely = [...town.buildings.values()].filter(b => b.seat === seat && b.site && !b.crew);
    for (const b of lonely) { const u = idle.shift(); if (!u) break; cmd({ t: 'work', ids: [u.id], id: b.id }); }
  }

  return {
    step() {
      if (S.time < thinkAt) return;
      thinkAt = S.time + 0.5;
      think();
    },
    get plan() { return plan; }, get placed() { return placed; }, get phase() { return phase; }, log,
  };
}
