// Crownmarch — quests (R7), the reference's Set_Quests / Getting_Quest / Quest_Table / Monster_Table / Camp_Attack /
// Supply_Wagon / Returning_Quest_Items_To_Towns (data/quests.json says each rule in words). Pure and seeded.
//
//   const Q = createQuests(ctx, QD)        Q.step(dt)   Q.command(seat, m)   Q.record(seat)   Q.spots(seat)
//   Q.placeMonster(lair) / Q.placeGiver(lair)     the lairs' jobs (foes.js stepLairs, the window rule)
//   questReward(L) / bigReward(L) / monsterTier(L) / townPeople(M)       the formulas and the towns' people, for tests and the page
//
// Who owns a quest (the map's rules, kept in co-op): the hero who takes it is its owner — his quest log lists it and his
// corner map shows its monster; but the reward goes by where heroes stand, not by who took it: a slain quest monster pays
// every player's hero within 100 m of it, a quest item pays every hero within 100 m of the Captain it is handed to (anyone
// carrying it may hand it in), a defended town every hero within 167 m, a cargo wagon every hero within 100 m of the town
// it reaches. Every hero in reach gets the whole amount at his own level. A friend's quest shows in your log as "open".
import { idiv } from './hero.js';
import { creepLevel, pickCreep } from './foes.js';
import { SIDE } from './combat.js';

/** The friendly townsfolk's seat (the camp children, the cargo wagon): a positive seat no player has — every player's
 *  friend (combat.hostile is by sign), every foe's target. */
export const TOWNSFOLK = 999;
/** QuestReward: ⌊3L²/2⌋ + 100 + 15L. */
export const questReward = L => idiv(3 * L * L, 2) + 100 + 15 * L;
/** QuestReward2 (defending a town, a cargo wagon): 3L² + 250 + 30L. */
export const bigReward = L => 3 * L * L + 250 + 30 * L;
/** The quest monster's tier for a hero of level L: difficulty L − ⌊L/3⌋ against the tiers' upper bounds. */
export function monsterTier(QD, L) {
  const md = L - idiv(L, 3);
  const T = QD.monsters.tiers;
  for (let k = 0; k < T.length; k++) if (T[k].upTo == null || md <= T[k].upTo) return k;
  return T.length - 1;
}
/** Where the trader towns' people stand (the page draws them there; the sim measures the Captain's 16.7 m from it): five
 *  shopkeepers round the middle, the Captain by the way in, four townsfolk (the quest givers) on the near side. */
export function townPeople(M) {
  const C = M.places.crossing.at;
  return M.places.towns.map(t => {
    const yaw0 = Math.atan2(C[0] - t.at[0], -(C[1] - t.at[1]));
    const at = (a, r) => [t.at[0] + Math.sin(a) * r, t.at[1] - Math.cos(a) * r];
    const keepers = [0, 1, 2, 3, 4].map(k => { const a = yaw0 + Math.PI + (k - 2.5) * 0.62; return { at: at(a, 11), yaw: a + Math.PI }; });
    const ca = yaw0 + Math.PI + 2.5 * 0.62, captain = { at: at(ca, 16), yaw: ca + Math.PI };
    const folk = [0, 1, 2, 3].map(k => { const a = yaw0 + (k - 1.5) * 0.62; return { at: at(a, 9.5), yaw: a + Math.PI }; });      // (on the open near half of the square, round its well)
    return { town: t.id, name: t.name, keepers, captain, folk };
  });
}
const DIRS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
/** "near Deepholt" / "1.2 km south-west of Westford" (the nearest named place; north is −z). */
export function placeName(M, x, z) {
  const P = [...M.places.towns.map(t => ({ name: t.name, at: t.at })), { name: M.places.crossing.name || 'the Crossing', at: M.places.crossing.at }, { name: 'the Black Keep', at: M.places.keep.at }, ...(M.places.woods || []).filter(w => w.at && w.name).map(w => ({ name: w.name, at: w.at })), ...(M.places.ridges || []).filter(r => r.at && r.name).map(r => ({ name: r.name, at: r.at })), ...(M.places.lake?.at ? [{ name: M.places.lake.name, at: M.places.lake.at }] : [])];
  let best = P[0], bd = Infinity;
  for (const p of P) { const d = Math.hypot(p.at[0] - x, p.at[1] - z); if (d < bd) { bd = d; best = p; } }
  if (bd < 110) return `near ${best.name}`;
  const a = Math.atan2(x - best.at[0], -(z - best.at[1])), dir = DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
  const dist = bd >= 950 ? `${(Math.round(bd / 100) / 10).toFixed(1)} km` : `${Math.round(bd / 10) * 10} m`;
  return `${dist} ${dir} of ${best.name}`;
}

export function createQuests(ctx, QD, rules) {
  const { grid, M, units, byId, events, rand } = ctx;
  const now = () => ctx.time();
  const say = (seat, text, kind = 'info', at = null) => events.push({ t: 'say', seat, text, kind, at });
  const allSeats = () => ctx.seats.map((_, i) => i);
  /** A big event, said in plain words with where and what to do: the page shows it as a banner (Look goes there). */
  const tell = (seat, title, text, tone = 'bad', at = null) => events.push({ t: 'say', seat, text, kind: 'event', title, tone, at });
  const randInt = (a, b) => a + Math.floor(rand() * (b - a + 1));
  const r1 = v => Math.round(v * 10) / 10;
  const people = townPeople(M);
  const G = QD.givers, RW = QD.rewards;

  // ---------------------------------------------------------------- state
  // givers: the eight townsfolk (kept for good; ud 1 = has never given a quest) and the wandering ones (gone once taken)
  const givers = [];
  let nextGiver = 1, nextQuest = 1, amount = 0, questSpawn = false, monsterDrop = null, setAt = G.every;
  people.forEach((tp, ti) => tp.folk.slice(0, G.perTown).forEach((f, k) => givers.push({ id: nextGiver++, town: tp.town, x: f.at[0], z: f.at[1], yaw: f.yaw, name: G.names[(ti * G.perTown + k) % G.names.length], ud: 1, quest: null, wander: false })));
  const quests = [];                   // every quest taken this game: { id, type, seat, hero, giver, from, at, state, … }
  let camp = null, wagon = null;
  const questArmy = [];                // the camp attackers (re-sent at a random player's unit every 12 s, the reference)
  let armyAt = 0;
  const totals = { taken: 0, done: 0, failed: 0, xp: 0, byType: {} };

  const heroesNear = (x, z, r) => (ctx.heroes?.heroes || []).filter(h => h.seat >= 0 && h.seat !== TOWNSFOLK && !h.dead && !h.hd.fallen && !h.hd.reviving && (h.x - x) ** 2 + (h.z - z) ** 2 <= r * r);
  /** Experience to every hero within r of (x, z), each at his own level (the reference: not the Freelancer's bonus nor the
   *  difficulty's rate). → [{ seat, id, xp }] */
  function pay(x, z, r, kind, why) {
    const out = [];
    for (const h of heroesNear(x, z, r)) {
      const xp = kind === 'big' ? bigReward(h.hd.level) : questReward(h.hd.level);
      ctx.heroes.give(h, xp); totals.xp += xp;
      out.push({ seat: h.seat, id: h.id, xp });
      say(h.seat, `${why}: +${xp.toLocaleString('en-GB')} experience.`, 'good', [h.x, h.z]);
    }
    events.push({ t: 'questPaid', at: [r1(x), r1(z)], why, paid: out });
    return out;
  }
  const strength = () => ctx.foes?.strength || 1;
  const rebelAt = a => pickCreep(rules.lairs.rebels, creepLevel(strength(), a));
  function spawnAt(kind, x, z, seat, opts = {}) {
    const id = ctx.spawn(kind, x, z, seat, opts); if (id < 0) return null;
    const u = byId.get(id); u.home = [u.x, u.z]; return u;
  }
  const ring = (x, z, k, n, r) => { const a = (k / n) * Math.PI * 2; return [x + Math.cos(a) * r, z + Math.sin(a) * r]; };
  const near = (u, x, z, r) => (u.x - x) ** 2 + (u.z - z) ** 2 <= r * r;
  const walk = (x, z, R = 10) => { const c = grid.nearestWalkable(grid.cellAt(x, z), R); return c >= 0 ? grid.centre(c) : [x, z]; };

  // ---------------------------------------------------------------- givers (Set_Quests, every 90 s)
  function setQuests() {
    const i = randInt(0, 2);
    const plain = givers.filter(g => !g.wander && !g.quest);
    if (!plain.length) return;
    const g = plain[Math.floor(rand() * plain.length)];
    if (i === 1) {
      if (amount < G.max && g.ud === 1) { g.quest = { type: G.town[randInt(1, G.town.length) - 1] }; amount++; events.push({ t: 'giver', g: giverRec(g) }); }
    } else if (!questSpawn && amount < G.max && g.ud === 0) { questSpawn = true; amount++; }
  }
  /** A lair's job: a wandering giver waits there (Spawning, ±10). */
  function placeGiver(l) {
    if (!questSpawn) return false;
    const [x, z] = walk(l.x + 3, l.z + 3, 6);
    const g = { id: nextGiver++, town: null, x, z, yaw: rand() * Math.PI * 2, name: G.wanderNames[Math.floor(rand() * G.wanderNames.length)], ud: 0, wander: true, lair: l.id, quest: { type: G.wander[randInt(1, G.wander.length) - 1] } };
    givers.push(g); questSpawn = false;
    events.push({ t: 'giver', g: giverRec(g) });
    return true;
  }
  const giverRec = g => ({ id: g.id, x: r1(g.x), z: r1(g.z), yaw: r1(g.yaw), name: g.name, town: g.town, wander: g.wander, type: g.quest?.type || null, place: g.town ? M.places.towns.find(t => t.id === g.town)?.name : placeName(M, g.x, g.z) });

  // ---------------------------------------------------------------- taking a quest (Getting_Quest + Quest_Table)
  function take(u, g) {
    const hd = u.hd, L = hd.level;
    if (!g.quest) return 'He has no quest now.';
    if (monsterDrop) return 'The last quest\'s monster is still on its way out into the wilds: ask again in a few seconds.';
    let type = g.quest.type;
    // the town's two events: one at a time (a second becomes a 50/50 monster or potion quest, the reference)
    if (type === 'camp' && camp) type = rand() < 0.5 ? 'slay' : 'potion';
    if (type === 'wagon' && wagon) type = rand() < 0.5 ? 'slay' : 'potion';
    // the giver: a townsperson becomes a plain citizen for good (ud 0); a wandering one goes
    if (g.wander) givers.splice(givers.indexOf(g), 1); else { g.quest = null; g.ud = 0; }
    amount = Math.max(0, amount - 1);
    events.push({ t: 'giver-', id: g.id, keep: !g.wander, g: g.wander ? null : giverRec(g) });
    const q = { id: nextQuest++, type, seat: u.seat, hero: u.id, giver: g.name, from: g.town ? M.places.towns.find(t => t.id === g.town).name : placeName(M, g.x, g.z), at: now(), state: 'on', level: L, reward: QD.types[type].reward, monster: null, kind: null, place: null, item: null };
    quests.push(q); totals.taken++; totals.byType[type] = (totals.byType[type] || 0) + 1;
    if (type === 'slay' || type === 'potion') {
      const tier = QD.monsters.tiers[monsterTier(QD, L)];
      q.kind = tier.kinds[Math.floor(rand() * tier.kinds.length)];
      monsterDrop = { q: q.id, kind: q.kind, ud: type === 'slay' ? 1 : 2 };
      q.state = 'waiting';
    } else if (type === 'map' || type === 'medicine') {
      q.item = 'quest_' + type;
      const why = ctx.heroes.items?.add(u, q.item);
      if (why) ctx.heroes.items?.dropAt(q.item, u.x + 1, u.z + 1);
      q.place = captainOf(u.x, u.z).at;
    } else if (type === 'ambush') {
      const tier = QD.monsters.tiers[monsterTier(QD, L)];
      q.kind = tier.kinds[Math.floor(rand() * tier.kinds.length)];
      const m = spawnAt(q.kind, u.x + 4, u.z + 4, SIDE.CREEPS);
      if (m) { m.quest = q.id; m.questUd = 1; m.mode = 'idle'; q.monster = m.id; q.place = [m.x, m.z]; }
      for (let k = 0; k < QD.monsters.escorts; k++) { const [x, z] = ring(u.x, u.z, k, QD.monsters.escorts, 5); const e = spawnAt(rebelAt(QD.monsters.ambushA), x, z, SIDE.CREEPS); if (e) { e.mode = 'idle'; e.questEscort = q.id; } }
    } else if (type === 'camp') startCamp(q);
    else if (type === 'wagon') startWagon(q);
    events.push({ t: 'quest', seat: u.seat, q: questRec(q) });
    if (type !== 'camp' && type !== 'wagon') say(u.seat, takeLine(q), 'info', q.place);      // (a town's defence and the wagon: their banner says it)
    return null;
  }
  const monsterName = k => (ctx.combat?.row(k)?.name || 'monster').replace(/^the /, '');
  function takeLine(q) {
    switch (q.type) {
      case 'slay': return `Quest: slay a ${monsterName(q.kind)} — it is being sent out to a quiet lair; your map shows it when it is there.`;
      case 'potion': return `Quest: a ${monsterName(q.kind)} carries a magical potion — slay it and bring the potion to a Captain.`;
      case 'map': return 'Quest: carry this map to the Captain in Westford or Eastmere.';
      case 'medicine': return 'Quest: carry this medicine to the Captain in Westford or Eastmere.';
      case 'ambush': return `"Traitor! Die!" — a ${monsterName(q.kind)} and three Rebels fall on your hero. Slay the ${monsterName(q.kind)}.`;
      case 'camp': return `Quest: the Black Keep's soldiers are coming for ${camp?.name}'s children in 90 s. Defend them for 90 s.`;
      case 'wagon': return `Quest: a cargo wagon leaves ${wagon?.fromName} for ${wagon?.toName} in 90 s. Keep it alive on the road.`;
    }
    return 'Quest taken.';
  }
  /** A lair's job: the waiting quest monster and its three Rebels (Spawning, ±20). */
  function placeMonster(l) {
    if (!monsterDrop) return false;
    const q = quests.find(o => o.id === monsterDrop.q);
    const m = spawnAt(monsterDrop.kind, l.x, l.z, SIDE.CREEPS);
    if (!m) return false;
    m.quest = q?.id ?? null; m.questUd = monsterDrop.ud; m.mode = 'idle'; m.leash = 40; m.lair = l.id;
    for (let k = 0; k < QD.monsters.escorts; k++) { const [x, z] = ring(l.x, l.z, k, QD.monsters.escorts, 4); const e = spawnAt(rebelAt(QD.monsters.escortA), x, z, SIDE.CREEPS); if (e) { e.mode = 'idle'; e.leash = 40; e.questEscort = q?.id ?? null; } }
    monsterDrop = null;
    if (q) {
      q.monster = m.id; q.place = [r1(m.x), r1(m.z)]; q.state = 'on'; q.where = placeName(M, m.x, m.z);
      events.push({ t: 'questMonster', seat: q.seat, q: questRec(q), at: q.place, ping: QD.monsters.ping });
      say(q.seat, `Your quest's ${monsterName(q.kind)} waits ${q.where}.`, 'info', q.place);
    }
    return true;
  }

  // ---------------------------------------------------------------- quest monsters, children and the wagon dying
  function onDeath(u, by, why) {
    if (u.questUd) {
      const q = quests.find(o => o.id === u.quest);
      if (u.questUd === 1) {
        // the reference: every hero within 1500 owned by or allied to the killer's owner — in co-op every player's hero
        if (by && (by.seat ?? -1) >= 0 && why === 'killed') { pay(u.x, u.z, RW.slayReach, 'quest', `The ${monsterName(u.kind)} is slain`); if (q) done(q); }
        else if (q) fail(q, `The quest's ${monsterName(u.kind)} is gone.`);
      } else if (u.questUd === 2) {
        ctx.heroes.items?.dropAt('quest_potion', u.x, u.z);
        if (q) { q.state = 'potion'; q.place = [r1(u.x), r1(u.z)]; q.item = 'quest_potion'; events.push({ t: 'quest', seat: q.seat, q: questRec(q) }); say(q.seat, 'The magical potion lies where the monster fell: walk over it, then take it to a Captain.', 'info', q.place); }
      }
    }
    if (u.kind === 'camp_child' && camp) { camp.kids = camp.kids.filter(id => id !== u.id); }
    if (u.kind === 'cargo_wagon' && wagon && u.id === wagon.unit) {
      if (ctx.foes) ctx.foes.strength = strength() + 1;
      events.push({ t: 'strength', value: strength(), why: 'wagon' });
      for (const s of allSeats()) tell(s, 'The cargo wagon was destroyed', `The Regent's Strength grows to ${strength()}.`, 'bad', [u.x, u.z]);
      const q = quests.find(o => o.id === wagon.q); if (q) fail(q, null);
      events.push({ t: 'wagonEnd', ok: false, at: [r1(u.x), r1(u.z)] });
      wagon = null;
    }
  }
  function done(q) { if (q.state === 'done' || q.state === 'failed') return; q.state = 'done'; q.end = now(); totals.done++; events.push({ t: 'quest', seat: q.seat, q: questRec(q) }); }
  function fail(q, line) { if (q.state === 'done' || q.state === 'failed') return; q.state = 'failed'; q.end = now(); totals.failed++; events.push({ t: 'quest', seat: q.seat, q: questRec(q) }); if (line) say(q.seat, line, 'bad'); }

  // ---------------------------------------------------------------- handing in at a Captain (Returning_Quest_Items_To_Towns)
  const captains = people.map(p => ({ town: p.town, name: p.name, at: p.captain.at }));
  const captainOf = (x, z) => captains.reduce((a, c) => (Math.hypot(c.at[0] - x, c.at[1] - z) < Math.hypot(a.at[0] - x, a.at[1] - z) ? c : a));
  const ORDER = ['quest_potion', 'quest_map', 'quest_medicine'];
  function handIns() {
    for (const h of ctx.heroes?.heroes || []) {
      if (h.dead || h.hd.fallen || h.hd.reviving || h.seat < 0 || !h.hd.bag) continue;
      const c = captains.find(cc => near(h, cc.at[0], cc.at[1], RW.handIn)); if (!c) continue;
      // one item each time (the reference: one per selection, in this order)
      for (const id of ORDER) {
        const k = h.hd.bag.findIndex(s => s?.id === id); if (k < 0) continue;
        h.hd.bag[k] = null; ctx.heroes.apply(h); events.push({ t: 'bag', id: h.id, seat: h.seat, bag: h.hd.bag.map(s => (s ? { ...s } : null)), tp: Math.floor(ctx.seats[h.seat]?.tp || 0) });
        // the quest it closes: the carrier's own first, else the oldest open one of that item
        const open = quests.filter(q => q.item === id && q.state !== 'done' && q.state !== 'failed');
        const q = open.find(o => o.seat === h.seat) || open[0];
        pay(c.at[0], c.at[1], RW.returnReach, 'quest', `${itemName(id)} handed to the Captain of ${c.name}`);
        if (q) done(q);
        events.push({ t: 'handIn', seat: h.seat, item: id, town: c.town, at: c.at });
        break;
      }
    }
  }
  const itemName = id => ({ quest_potion: 'The magical potion', quest_map: 'The map', quest_medicine: 'The medicine' })[id] || 'It';

  // ---------------------------------------------------------------- defend the town (Camp_Attack)
  function townFrame(i) {
    const t = M.places.towns[i], K = M.places.keep.at;
    const d = Math.hypot(K[0] - t.at[0], K[1] - t.at[1]) || 1, dx = (K[0] - t.at[0]) / d, dz = (K[1] - t.at[1]) / d;
    return { t, at: walk(t.at[0] + dx * QD.camp.attackFrom, t.at[1] + dz * QD.camp.attackFrom, 12), kids: walk(t.at[0] - dx * QD.camp.childrenAt, t.at[1] - dz * QD.camp.childrenAt, 8) };
  }
  function startCamp(q) {
    const roll = randInt(1, 5), i = roll <= Math.round(5 * QD.camp.westShare) ? 0 : 1;
    const F = townFrame(i);
    camp = { q: q.id, town: F.t.id, name: F.t.name, at: F.at, kidsAt: F.kids, t: roll, phase: 'warn', until: now() + QD.camp.warn, nextWave: 0, kids: [], waves: 0 };
    for (let k = 0; k < QD.camp.children; k++) { const [x, z] = ring(F.kids[0], F.kids[1], k, QD.camp.children, 1.6); const c = spawnAt('camp_child', x, z, TOWNSFOLK); if (c) { c.mode = 'hold'; camp.kids.push(c.id); } }
    q.place = F.at; q.town = F.t.id;
    events.push({ t: 'campAttack', phase: 'warn', town: F.t.id, name: F.t.name, at: F.at, kidsAt: F.kids, until: camp.until });
    for (const s of allSeats()) tell(s, `${F.t.name} will be attacked`, `In 90 s the Black Keep's soldiers come for its children, for 90 s. Keep one child alive: every hero within 167 m then gets experience.`, 'bad', F.at);
  }
  function stepCamp(t) {
    if (!camp) return;
    if (camp.phase === 'warn' && t >= camp.until) {
      camp.phase = 'fight'; camp.until = t + QD.camp.fight; camp.nextWave = t;
      events.push({ t: 'campAttack', phase: 'fight', town: camp.town, name: camp.name, at: camp.at, kidsAt: camp.kidsAt, until: camp.until });
      for (const s of allSeats()) tell(s, `The attack on ${camp.name} begins`, `Five of the Black Keep's soldiers every 7.5 s for 90 s. Keep one child alive.`, 'bad', camp.at);
    }
    if (camp.phase === 'fight') {
      if (t >= camp.nextWave && t < camp.until && camp.kids.length) {
        camp.nextWave = t + QD.camp.every; camp.waves++;
        const ids = [];
        for (const [n, a] of QD.camp.attackers) for (let k = 0; k < n; k++) { const [x, z] = ring(camp.at[0], camp.at[1], ids.length, 5, 2.5); const u = spawnAt(pickCreep(rules.lairs.tables[camp.t], creepLevel(strength(), a)), x, z, SIDE.KEEP); if (u) { u.mode = 'amove'; u.questArmy = true; ids.push(u.id); } }
        questArmy.push(...ids);
        const kid = byId.get(camp.kids[0]);
        if (kid && ids.length) ctx.order(ids, kid.x, kid.z, { mode: 'amove', side: 'raiders', loose: true });
      }
      if (t >= camp.until) {
        const q = quests.find(o => o.id === camp.q), saved = camp.kids.filter(id => byId.get(id) && !byId.get(id).dead).length;
        if (saved) { pay(camp.at[0], camp.at[1], RW.campReach, 'big', `${camp.name}'s children are saved`); if (q) done(q); for (const s of allSeats()) tell(s, `${camp.name}'s children are saved`, `${saved} of ${QD.camp.children} lived through the attack.`, 'good', camp.at); }
        else { if (q) fail(q, null); for (const s of allSeats()) tell(s, `${camp.name}'s children were lost`, `The Black Keep's soldiers reached them all.`, 'bad', camp.at); }
        for (const id of camp.kids) { const c = byId.get(id); if (c && !c.dead) { c.dead = true; c.gone = true; c.state = 'dead'; } }
        events.push({ t: 'campEnd', ok: !!saved, town: camp.town, at: camp.at, saved });
        camp = null;
      }
    }
  }
  /** The attackers: re-sent at a random player's unit every 12 s (Order_Creeps → HuntedUnit[4]). */
  let hunted = null;
  function stepArmy(t) {
    if (t < armyAt) return;
    armyAt = t + QD.camp.retarget;
    for (let k = questArmy.length - 1; k >= 0; k--) { const u = byId.get(questArmy[k]); if (!u || u.dead) questArmy.splice(k, 1); }
    if (!questArmy.length) return;
    hunted = ctx.foes?.pickHunted?.() || hunted;
    const to = hunted && ctx.foes?.huntedAt?.(hunted);
    const free = questArmy.filter(id => byId.get(id).state !== 'fight');
    if (to && free.length) ctx.order(free, to[0], to[1], { mode: 'amove', side: 'raiders', loose: true });
  }

  // ---------------------------------------------------------------- the cargo wagon (Supply_Wagon)
  function startWagon(q) {
    const roll = randInt(1, 5), from = roll <= Math.round(5 * QD.wagon.westShare) ? 0 : 1, to = 1 - from;
    const A = M.places.towns[from], B = M.places.towns[to];
    wagon = { q: q.id, from: A.id, to: B.id, fromName: A.name, toName: B.name, phase: 'warn', until: now() + QD.wagon.warn, unit: null, goal: walk(B.at[0], B.at[1], 12), reorderAt: 0 };
    q.place = A.at; q.town = A.id;
    events.push({ t: 'wagon', phase: 'warn', from: A.id, to: B.id, fromName: A.name, toName: B.name, at: A.at, until: wagon.until });
    for (const s of allSeats()) tell(s, 'A cargo wagon sets out', `From ${A.name} to ${B.name} in 90 s. Guard it on the road: every hero within 100 m when it arrives gets experience; if it is destroyed the Regent grows stronger.`, 'info', A.at);
  }
  function stepWagon(t) {
    if (!wagon) return;
    if (wagon.phase === 'warn' && t >= wagon.until) {
      const A = M.places.towns.find(o => o.id === wagon.from), B = M.places.towns.find(o => o.id === wagon.to);
      const d = Math.hypot(B.at[0] - A.at[0], B.at[1] - A.at[1]) || 1;
      const [x, z] = walk(A.at[0] + (B.at[0] - A.at[0]) / d * 30, A.at[1] + (B.at[1] - A.at[1]) / d * 30, 12);
      const u = spawnAt('cargo_wagon', x, z, TOWNSFOLK);
      if (!u) { wagon = null; return; }
      u.mode = 'move'; wagon.unit = u.id; wagon.phase = 'road';
      events.push({ t: 'wagon', phase: 'road', from: wagon.from, to: wagon.to, fromName: wagon.fromName, toName: wagon.toName, id: u.id, at: [r1(u.x), r1(u.z)] });
    }
    if (wagon.phase !== 'road') return;
    const u = byId.get(wagon.unit);
    if (!u || u.dead) return;            // (its death is handled in onDeath)
    const q = quests.find(o => o.id === wagon.q); if (q) q.place = [r1(u.x), r1(u.z)];
    if (near(u, wagon.goal[0], wagon.goal[1], QD.wagon.arrive + 2)) {
      pay(u.x, u.z, RW.wagonReach, 'big', `The cargo wagon reached ${wagon.toName}`);
      if (q) done(q);
      for (const s of allSeats()) tell(s, 'The cargo wagon arrived', `It reached ${wagon.toName} safely.`, 'good', [u.x, u.z]);
      u.dead = true; u.gone = true; u.state = 'dead';
      events.push({ t: 'wagonEnd', ok: true, at: [r1(u.x), r1(u.z)] });
      wagon = null; return;
    }
    // re-ordered every 2 s: a wagon standing (a crowd, a fight round it) is sent on again
    if (t >= wagon.reorderAt) { wagon.reorderAt = t + QD.wagon.reorder; if (u.state !== 'move') ctx.order([u.id], wagon.goal[0], wagon.goal[1], { mode: 'move', loose: true }); }
  }

  // ---------------------------------------------------------------- the hero walking up to a giver
  function stepWalkers() {
    for (const h of ctx.heroes?.heroes || []) {
      const go = h.hd?.questGo; if (go == null) continue;
      const g = givers.find(o => o.id === go);
      if (!g || !g.quest || h.dead || h.hd.reviving) { h.hd.questGo = null; continue; }
      if (near(h, g.x, g.z, G.reach)) {
        h.hd.questGo = null;
        const why = take(h, g); if (why) say(h.seat, why, 'bad');
      } else if (h.state !== 'move' && h.state !== 'fight') { h.hd.questGo = null; }
    }
  }

  // ---------------------------------------------------------------- the page's orders
  function command(seat, m) {
    const u = ctx.heroes?.of(seat);
    if (!u) return { ok: false, reason: 'Quests are for heroes: you have no hero.' };
    if (u.hd.fallen) return { ok: false, reason: 'Your hero has fallen.' };
    if (m.t === 'quest') {
      const g = givers.find(o => o.id === m.giver);
      if (!g || !g.quest) return { ok: false, reason: 'That quest has been taken.' };
      if (u.dead || u.hd.reviving) return { ok: false, reason: 'Your hero is down: he comes back in a moment.' };
      if (near(u, g.x, g.z, G.reach)) { const why = take(u, g); return why ? { ok: false, reason: why } : { ok: true, taken: true }; }
      if (monsterDrop) return { ok: false, reason: 'The last quest\'s monster is still on its way out into the wilds: ask again in a few seconds.' };
      // walk over; the quest is his when he gets there (16.7 m)
      if (u.hd.camp || u.hd.inside) return { ok: false, reason: 'He is resting: walk him out first.' };
      const o = ctx.order([u.id], g.x, g.z, { mode: 'move' }); if (!o) return { ok: false, reason: 'He cannot get there.' };
      u.hd.questGo = g.id;
      return { ok: true, walking: true, d: Math.round(Math.hypot(g.x - u.x, g.z - u.z)) };
    }
    if (m.t === 'handin') {
      const c = captainOf(u.x, u.z);
      if (!ORDER.some(id => u.hd.bag?.some(s => s?.id === id))) return { ok: false, reason: 'He carries nothing for the Captain.' };
      const o = ctx.order([u.id], c.at[0], c.at[1], { mode: 'move' }); if (!o) return { ok: false, reason: 'He cannot get there.' };
      return { ok: true, walking: true, town: c.town, d: Math.round(Math.hypot(c.at[0] - u.x, c.at[1] - u.z)) };
    }
    return { ok: false, reason: 'No such order.' };
  }

  // ---------------------------------------------------------------- the step
  let checkAt = 0;
  function step() {
    const t = now();
    if (t >= setAt) { setAt = t + G.every; setQuests(); }
    if (t >= checkAt) { checkAt = t + 0.5; handIns(); stepWalkers(); }
    stepCamp(t); stepWagon(t); stepArmy(t);
    // a quest monster's place follows it (it chases, then walks back)
    for (const q of quests) if (q.monster && (q.state === 'on')) { const m = byId.get(q.monster); if (m && !m.dead) q.place = [r1(m.x), r1(m.z)]; }
  }

  // ---------------------------------------------------------------- for the page
  function questRec(q) {
    const T = QD.types[q.type];
    return { id: q.id, type: q.type, name: T.name, seat: q.seat, state: q.state, giver: q.giver, from: q.from, at: q.at, end: q.end ?? null, monster: q.kind ? monsterName(q.kind) : null, kind: q.kind,
      unit: q.monster, place: q.place ? [r1(q.place[0]), r1(q.place[1])] : null, where: q.place ? placeName(M, q.place[0], q.place[1]) : null, reward: q.reward, item: q.item, town: q.town || null };
  }
  /** What a seat's page shows: the givers, its own quests (newest first), friends' open quests, the town's events. */
  function record(seat) {
    const h = ctx.heroes?.of(seat), L = h?.hd.level || 1;
    const mine = quests.filter(q => q.seat === seat).slice(-12).reverse().map(questRec);
    const open = quests.filter(q => q.seat !== seat && (q.state === 'on' || q.state === 'waiting' || q.state === 'potion')).slice(-8).map(questRec);
    return {
      givers: givers.filter(g => g.quest).map(giverRec), level: L, reward: { quest: questReward(L), big: bigReward(L) },
      mine, open, waiting: !!monsterDrop,
      camp: camp ? { town: camp.town, name: camp.name, phase: camp.phase, left: Math.max(0, camp.until - now()), at: camp.at, kidsAt: camp.kidsAt, kids: camp.kids.length, of: QD.camp.children } : null,
      wagon: wagon ? { phase: wagon.phase, fromName: wagon.fromName, toName: wagon.toName, left: Math.max(0, wagon.until - now()), at: wagon.unit ? (() => { const u = byId.get(wagon.unit); return u ? [r1(u.x), r1(u.z)] : null; })() : M.places.towns.find(o => o.id === wagon.from).at, id: wagon.unit, hp: wagon.unit ? Math.round(100 * (byId.get(wagon.unit)?.hp || 0) / 75) : 100 } : null,
      captains: captains.map(c => ({ town: c.town, name: c.name, at: c.at })),
    };
  }
  /** Mark the Map: the quest givers, the quest monsters (Show Quest Monsters: every one out, the reference), the events. */
  function spots(seat) {
    const out = givers.filter(g => g.quest).map(g => ({ at: [g.x, g.z], kind: 'giver', name: g.name }));
    for (const q of quests) if ((q.state === 'on' || q.state === 'potion') && q.place) out.push({ at: q.place, kind: q.seat === seat ? 'quest' : 'questOther', name: q.kind ? monsterName(q.kind) : QD.types[q.type].name });
    if (camp) out.push({ at: camp.at, kind: 'campAttack', name: camp.name });
    if (wagon) { const u = byId.get(wagon.unit); out.push({ at: u ? [u.x, u.z] : M.places.towns.find(o => o.id === wagon.from).at, kind: 'wagon', name: 'Cargo wagon' }); }
    return out;
  }

  // ---------------------------------------------------------------- saving
  function saveState() {
    return { givers: givers.map(g => ({ ...g, quest: g.quest ? { ...g.quest } : null })), nextGiver, nextQuest, amount, questSpawn, monsterDrop: monsterDrop ? { ...monsterDrop } : null, setAt,
      quests: quests.map(q => ({ ...q })), camp: camp ? { ...camp, kids: [...camp.kids] } : null, wagon: wagon ? { ...wagon } : null, questArmy: [...questArmy], armyAt, hunted, checkAt, totals: JSON.parse(JSON.stringify(totals)) };
  }
  function loadState(st) {
    if (!st) return;        // (an R6 save: the towns' givers start fresh)
    givers.length = 0; givers.push(...st.givers.map(g => ({ ...g })));
    ({ nextGiver, nextQuest, amount, questSpawn, monsterDrop, setAt, armyAt, hunted, checkAt } = st);
    quests.length = 0; quests.push(...st.quests.map(q => ({ ...q })));
    camp = st.camp; wagon = st.wagon; questArmy.length = 0; questArmy.push(...st.questArmy);
    Object.assign(totals, st.totals);
  }

  return { step, command, record, doneBy: s => quests.filter(q => q.seat === s && q.state === 'done').length, spots, onDeath, placeMonster, placeGiver, saveState, loadState, givers, quests, captains, totals, people,
    get camp() { return camp; }, get wagon() { return wagon; }, get monsterDrop() { return monsterDrop; }, get questSpawn() { return questSpawn; }, get amount() { return amount; },
    /** the lairs' "no spawn" round the wandering givers (16.7 m) */
    quietAt: (x, z, r) => givers.some(g => g.wander && (g.x - x) ** 2 + (g.z - z) ** 2 <= r * r),
    /** units that wake lairs like a hero (the cargo wagon carries the heroes' aura) */
    wakers: () => (wagon?.unit ? [byId.get(wagon.unit)].filter(u => u && !u.dead) : []),
    // tests
    setQuests, take, startCamp, startWagon, giverRec };
}
