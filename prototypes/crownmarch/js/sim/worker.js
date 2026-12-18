// Crownmarch — the sim worker: runs js/sim/sim.js (the same module the room server will run in R4) at its fixed step,
// off the page's thread, and posts a snapshot of every unit after each batch of steps, with the units born since the
// last one (unpacked, trained, a fire crew) and the sim's events (buildings, gates, fires, ticks, ages). The page only draws.
//
// Lessons rule 108: the message handler is set before anything is imported (an import that waits — a fetch at its top —
// would otherwise swallow the page's first message); the sim's modules come in with await import() inside it.
let S = null, M = null, STEP = 0.05, SNAPN = 8, running = false, paused = false, t0 = 0, done = 0, queue = [], loading = null;
let told = new Int32Array(0);          // R10: the unit id the page was told for each slot (a slot is reused once its body is long gone)
let speed = 1, bots = [], botMod = null;
const post = (m, tr) => self.postMessage(m, tr || []);

self.onmessage = e => {
  const m = e.data;
  if (m.t === 'init') { loading = init(m); return; }
  if (!S) { queue.push(m); return; }
  handle(m);
};

async function init(m) {
  const t = Date.now();
  const [{ buildMarch, loadMarchKits }, sim] = await Promise.all([import('./march.js'), import('./sim.js')]);
  await loadMarchKits();
  STEP = sim.STEP; SNAPN = sim.SNAP;
  M = buildMarch(m.spec);
  S = sim.createSim({ march: M, kinds: m.kinds, tuning: m.tuning || {}, seed: m.seed || 1, data: m.data || null, ages: m.ages || null, foes: m.foes || null, rules: m.rules || null, research: m.research || null, heroes: m.heroes || null, items: m.items || null, quests: m.quests || null, keep: m.keep || null });
  post({ t: 'ready', ms: Date.now() - t, gridVersion: M.grid.version });
  for (const q of queue.splice(0)) handle(q);
  running = true; t0 = performance.now(); done = 0;
  loop();
}

const rec = u => ({ id: u.id, kind: u.kind, seat: u.seat, index: S.units.indexOf(u) });
/** Every unit the page has not been told about yet: a new slot, or a slot whose unit changed (R10: the dead give up their
 *  slots; the page's lists are indexed like the sim's). */
function unsent() {
  const U = S.units, out = [];
  if (told.length < U.length) { const t2 = new Int32Array(Math.max(U.length, told.length * 2, 256)); t2.set(told); told = t2; }
  for (let i = 0; i < U.length; i++) { const u = U[i]; if (u.id !== 0 && told[i] !== u.id) { told[i] = u.id; out.push({ id: u.id, kind: u.kind, seat: u.seat, index: i }); } }
  return out;
}
function handle(m) {
  switch (m.t) {
    case 'seat': post({ t: 'seat', ref: m.ref, seat: S.addSeat(m.seat || {}) }); break;
    case 'spawn': {
      S.spawnGroup(m.kind, m.n, m.x, m.z, m.seat || 0);
      post({ t: 'units', ref: m.ref, list: unsent() });
      break;
    }
    case 'order': { const o = S.order(m.ids, m.x, m.z, { mode: m.mode || 'move' }); post({ t: 'ordered', ref: m.ref, order: o }); break; }
    case 'attack': post({ t: 'cmd', ref: m.ref, res: S.attack(m.ids, m.target) }); break;
    case 'hold': S.hold(m.ids); break;
    case 'hero': post({ t: 'cmd', ref: m.ref, res: S.heroCmd(m.seat, m.msg) }); break;
    case 'addHero': { const u = S.addHero(m.seat ?? 0, m.kind || 'warrior', m.at || null, m.type || null); const list = unsent(); post({ t: 'units', ref: m.ref, list, hero: u ? u.id : null }); break; }
    // checks and pictures: move the game along (XP, the Strength, the grace period, a fight now)
    case 'test': post({ t: 'test', ref: m.ref, res: test(m) }); break;
    // a unit's live numbers for its card
    case 'unit': { const u = S.unit(m.id); post({ t: 'unit', ref: m.ref, res: u && S.combat ? { id: u.id, kind: u.kind, seat: u.seat, state: u.state, mode: u.mode, dead: !!u.dead, captain: !!u.captain, bonus: S.combat.bonusOf(u), ...S.combat.statsOf(u) } : null }); break; }
    case 'cmd': { const res = S.works ? S.works.command(m.seat, m.msg) : { ok: false, reason: 'No empires here.' }; post({ t: 'cmd', ref: m.ref, res }); break; }
    case 'stop': S.stop(m.ids); break;
    case 'cell': S.setCell(m.i, m.j, m.what); break;
    case 'gate': S.setGate(m.i, m.j, m.open); break;
    case 'tuning': S.setTuning(m.values); break;
    // R8: solo's difficulty (New game, or the vote's window online — the room server takes 'vote' itself)
    case 'vote': post({ t: 'cmd', ref: m.ref, res: S.vote(m.seat ?? 0, Number.isInteger(m.level) ? m.level : null) }); break;
    case 'difficulty': if (S.foes) S.foes.setDifficulty(m.level); else S.setTuning({ difficulty: m.level }); post({ t: 'cmd', ref: m.ref, res: { ok: true } }); break;
    case 'pause': paused = !!m.on; t0 = performance.now(); done = 0; break;
    case 'stats': post({ t: 'stats', ref: m.ref, stats: S.stats() }); break;
    // R10: solo "Play as: Hero": the seat's wagon and empire leave before the game starts
    case 'heroOnly': post({ t: 'cmd', ref: m.ref, res: { ok: S.dropEmpire(m.seat ?? 0) } }); break;
    // R10: the world's story
    case 'timeline': post({ t: 'timeline', ref: m.ref, res: { list: S.timeline.list(m.since ?? -1), time: Math.round(S.time), day: S.day, seats: S.seats.map((s, i) => ({ seat: i, name: s.name })) } }); break;
    case 'probe': post({ t: 'probe', ref: m.ref, units: S.units.map(u => ({ id: u.id, kind: u.kind, seat: u.seat, x: u.x, z: u.z, r: u.r, state: u.state, slot: u.slot, settled: u.settled, dead: !!u.dead, job: u.job?.kind || null, mode: u.mode, target: u.target ?? null, returning: !!u.returning, order: u.order, hp: u.hp, reach: u.reach, civil: !!u.civil, dmg: u.dmg })) }); break;
    // a bot plays a seat (pictures, frame checks, the owner watching a town grow): instant = sites finish at once
    case 'bot': (async () => { botMod ||= await import('./bot.js'); bots.push(botMod.createEmpireBot(S, m.seat ?? 0, { instant: !!m.instant, collect: !!m.collect })); })(); break;
    case 'fire': { const em = S.works?.emp(m.seat ?? 0); if (em) S.works.startFire(em); break; }      // pictures / checks: a house fire now
    case 'speed': speed = Math.max(0.25, Math.min(20, +m.speed || 1)); t0 = performance.now(); done = 0; break;
    case 'empire': post({ t: 'empire', ref: m.ref, e: S.works?.empire(m.seat) || null, buildings: S.works ? [...S.works.town.buildings.values()].map(b => S.works.record(b)) : [] }); break;
  }
}

function test(m) {
  const h = S.heroes?.of(m.seat ?? 0);
  switch (m.what) {
    case 'xp': if (h) S.heroes.give(h, m.n || 1000); return h ? S.heroes.record(h) : null;
    case 'strength': if (S.foes) S.foes.strength = m.n; return S.foes?.record();
    case 'tune': Object.assign(S.tuning, m.values || {}); return true;
    case 'spawn': { const ids = []; for (let k = 0; k < (m.n || 1); k++) { const id = S.spawn(m.kind, m.x + (k % 5) * 2, m.z + Math.floor(k / 5) * 2, m.seatOf ?? -3, { keep: m.keep, captain: m.captain, level: m.level }); ids.push(id); } return ids; }
    case 'kill': { const u = S.unit(m.id); if (u) S.combat.die(u, m.by != null ? S.unit(m.by) || { seat: 0 } : { seat: 0 }, 'killed'); return true; }
    case 'hurt': { const u = S.unit(m.id); if (u) { u.hp = Math.max(1, u.maxHp * (m.share ?? 0.5)); } return true; }
    // R10 (pictures and checks): a building hurt to a share of its life (the Repair card)
    case 'hurtB': { const b = S.works?.town.buildings.get(m.id); if (!b) return null; b.life = Math.max(1, b.maxLife * (m.share ?? 0.5)); b.dirtyLife = true; return { life: b.life, maxLife: b.maxLife }; }
    case 'boss': return S.foes ? { id: S.foes.keep.boss, ...(() => { const b = S.unit(S.foes.keep.boss); return b ? { x: b.x, z: b.z, hp: b.hp, maxHp: b.maxHp } : {}; })(), layout: S.foes.keep.layoutBoss, fight: S.foes.K.record(), spots: S.foes.keep.spots.map(s => ({ kind: s.kind, side: s.side, at: s.at, unit: s.unit })) } : null;
    // R8 (pictures and checks): the boss to a share of his life (a phase), his next call / Judgement now
    case 'bossAt': { const b = S.unit(S.foes.keep.boss); if (!b) return null; b.hp = b.maxHp * (m.share ?? 0.5); if (m.regen != null) b.regen = m.regen; if (m.now) { S.foes.K.fight.nextSummon = S.time + 3.2; S.foes.K.fight.summonWarned = false; S.foes.K.fight.nextJudge = S.time + 0.2; } return S.foes.K.record(); }
    case 'cast': { const u = S.unit(m.id); if (!u?.powers) return null; if (u.pcd) for (const p of u.powers) u.pcd[p] = 0; return u.powers; }
    case 'foes': return S.foes?.record();
    // a war band now: kinds at (x, z) marching on (tx, tz) the raiders' way (pictures and checks)
    case 'raid': { const ids = []; (m.kinds || []).forEach((k, i) => ids.push(S.spawn(k, m.x + (i % 4) * 2.5, m.z + Math.floor(i / 4) * 2.5, m.seatOf ?? -2, { captain: !!S.combat.rows[k]?.captain, level: m.level || 2 }))); S.order(ids, m.tx, m.tz, { mode: 'amove', side: 'raiders', loose: true }); return ids; }
    // the Keep's garrison weakened in place (as the keepPower tuning does for those that come back)
    case 'weaken': { const K = S.march.places.keep.at, p = m.power ?? 0.001; let n = 0; for (const u of S.units) if (!u.dead && u.seat < 0 && Math.hypot(u.x - K[0], u.z - K[1]) < 170) { u.maxHp *= p; u.hp = Math.min(u.hp, u.maxHp); u.dmg *= p; u.armour *= p; u.regen *= p; n++; } S.tuning.keepPower = p; return n; }
    case 'place': { const u = S.unit(m.id); if (u) { const g = S.grid, c = g.nearestWalkable(g.cellAt(m.x, m.z), 10); const [x, z] = g.centre(c); u.x = u.px = x; u.z = u.pz = z; u.slot = { x, z }; u.state = 'idle'; u.order = 0; } return !!u; }
    // a finished building of a kind near (x, z) (screens and checks): the first spot where it may go; money given
    case 'raise': { const W = S.works, E = W.emp(m.seat ?? 0).E, g = S.grid, [ci, cj] = g.ij(g.cellAt(m.x, m.z)); const k0 = W.town.K[m.kind] || {}; E.gold = Math.max(E.gold, 1e4 + (k0.gold || 0)); E.wood = Math.max(E.wood, 1e4 + (k0.wood || 0)); if (m.age) E.age = Math.max(E.age, m.age);
      for (let r = 0; r < 40; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) { if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !W.town.check(E, m.seat ?? 0, m.kind, ci + di, cj + dj).ok) continue; const b = W.town.place(E, m.seat ?? 0, m.kind, ci + di, cj + dj); W.placed?.(b); W.completeSite(b); return { id: b.id, x: b.x, z: b.z }; }
      return null; }
    // every living unit (or those given) made tougher: a long fight to measure (the phone frame check)
    case 'tough': { for (const u of S.units) if (!u.dead && (!m.ids || m.ids.includes(u.id))) { u.maxHp *= m.k || 100; u.hp = u.maxHp; } return true; }
    // R5 (pictures and checks): an empire straight to an age (its era look, what it opens); research levels; a lab project done now
    case 'age': { const em = S.works?.emp(m.seat ?? 0); if (!em) return null; em.E.age = Math.max(1, Math.min(20, m.n)); em.E.ageUp = null; em.E.started = true; S.works.refreshSeat(em.seat); return em.E.age; }
    case 'levels': { const em = S.works?.emp(m.seat ?? 0); if (!em?.E.research) return null; Object.assign(em.E.research.lv, m.lv || {}); em.E.grain = em.E.research.lv.grain; em.E.houseLevel = em.E.research.lv.houses; S.works.refreshSeat(em.seat); return em.E.research.lv; }
    // every site and upgrade of a seat finished now (pictures)
    case 'finish': { let n = 0; for (const b of S.works.town.buildings.values()) { if (b.seat !== (m.seat ?? 0)) continue; if (b.site) { S.works.completeSite(b); n++; } if (b.upgrading) { b.upgrading.progress = b.upgrading.need; n++; } } return n; }
    case 'buildings': return [...S.works.town.buildings.values()].filter(b => b.seat === (m.seat ?? 0) && (m.j == null || b.j0 === m.j)).map(b => ({ id: b.id, kind: b.kind, i: b.i0, j: b.j0, site: !!b.site, up: b.upgrading?.to || null }));
    case 'people': { const em = S.works?.emp(m.seat ?? 0); if (!em) return null; for (const b of S.works.town.buildings.values()) if (b.seat === em.seat && b.house && !b.site) { b.house.tier = Math.max(b.house.tier, m.tier ?? b.house.tier); b.house.people = 1e9; } return true; }
    // R6 (pictures and checks): trade points, things into his bag, a camp kit pitched where he stands, a level
    case 'tp': S.seats[m.seat ?? 0].tp = m.n; return S.seats[m.seat ?? 0].tp;
    case 'full': if (h) { h.hp = h.maxHp; h.hd.mana = h.hd.maxMana; } return !!h;
    case 'give': { if (!h) return null; const why = S.heroes.items.add(h, m.item, m.charges ?? null); return why || true; }
    case 'pitch': { if (!h) return null; const k = h.hd.bag.findIndex(s => !s); if (k < 0) return 'full'; h.hd.bag[k] = { id: m.item, charges: null }; const r = S.heroCmd(m.seat ?? 0, { t: 'pitch', slot: k }); return r.ok ? [...S.works.town.buildings.values()].filter(b => b.seat === (m.seat ?? 0) && b.camp).map(b => ({ id: b.id, kind: b.kind, x: b.x, z: b.z })) : r.reason; }
    case 'drop': { S.heroes.items.dropAt(m.item, m.x, m.z); return true; }
    // R7 (pictures and checks): the event roll at a number; a town giver with a quest of a type; the quests' and events' records
    case 'roll': return S.happen ? S.happen.roll(m.n) : null;
    case 'giver': { const Q = S.quests; if (!Q) return null; const g = Q.givers.find(o => !o.wander && !o.quest && o.ud === 1 && (m.town == null || o.town === m.town)) || Q.givers.find(o => !o.wander && (m.town == null || o.town === m.town)); g.quest = { type: m.type || 'slay' }; g.ud = 1; S.drain && 0; return Q.giverRec(g); }
    case 'quests': return { q: S.quests?.record(m.seat ?? 0), h: S.happen?.record() };
    // a rebel camp at (x, z) grown at once (its four buildings standing, a war band, guards and a worker) — the frame check
    case 'camp': { const HP = S.happen; if (!HP) return null; if (!HP.campQueued) HP.roll(20); HP.placeCamp({ x: m.x, z: m.z, id: 'test' }); const c = HP.camps.at(-1), cu = S.unit(c.unit); if (!cu) return null;
      for (const d of [1, 3, 5, 7]) { const kind = S.questData.rebelCamps.build[d], a = 45 * d * Math.PI / 180, r = 4 * d + 30; const id = S.spawn(kind, cu.x + Math.cos(a) * r, cu.z + Math.sin(a) * r, -1); const s = S.unit(id); if (s) { s.mode = 'hold'; s.rebelBuilt = true; } }
      c.mana = 25; HP.grow(); if (m.band) { const b = HP.bands.at(-1); if (b) S.order(b.ids, m.band[0], m.band[1], { mode: 'amove', side: 'raiders', loose: true }); }
      return { id: c.unit, at: c.at, band: HP.bands.at(-1)?.ids.length || 0 }; }
    case 'win': { const b = S.unit(S.foes.keep.boss); if (b) S.combat.die(b, { seat: 0 }, 'killed'); return true; }
    case 'lose': { const h = S.heroes.of(0); if (h) { h.hd.lives = 0; h.hd.safeUntil = 0; S.combat.die(h, null, 'killed'); } const em = S.works.emp(0); if (em) { em.E.fallen = true; for (const u of S.units) if (u.seat === 0 && !u.dead && !u.hd) S.combat.die(u, null, 'fallen'); } S.tuning.grace = 0; return true; }
  }
  return null;
}

function loop() {
  if (!running) return;
  if (!paused) {
    const due = Math.floor((performance.now() - t0) * speed / (STEP * 1000));
    let n = 0;
    while (done < due && n < 4 * speed) { for (const b of bots) b.step(); S.step(); done++; n++; }
    if (done < due - 8) done = due;        // fell far behind (a tab in the background): skip, don't race
    if (n) {
      const ev = S.drain();
      const born = unsent();
      const snap = S.snapshot();
      const buf = snap.slice(0, S.units.length * SNAPN);
      post({ t: 'snap', time: S.time, n: S.units.length, buf, ev, born, simMs: S.stats().simMs }, [buf.buffer]);
    }
  }
  setTimeout(loop, 4);
}
