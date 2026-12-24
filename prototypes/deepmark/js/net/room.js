// Deepmark online (round D6): one co-op room — 1 to 4 heroes in one shared place, the way a classic top-down party plays:
// the leader picks where the party goes (Millbridge, an outdoor zone, a dungeon), everyone arrives there together, and the
// SERVER runs the place: Oathwild's sim (js/rules/combat.js) with every hero in it, the same place every page builds
// (js/rules/sim-place.js, same seed), the monsters (× partyScale), their warnings, hits and deaths, a designed boss fight
// (js/rules/bossfight.js), XP shared by everyone near a kill, and PERSONAL loot: each hero's drops are rolled on their own
// hero and sent only to them (nobody fights over an item); a drop's gold is rolled once and split.
// Pure apart from what it is handed (no sockets, timers or node): js/net/hub.js owns the connections and the clock.
//
//   const R = createRoom({ rules, D, data, code, worldSeed, now, rand, send, log })
//   R.add({ name, char, acct }) → member id | { err }      R.remove(id)    R.away(id) / R.back(id)
//   R.setChar(id, char)   R.go(id, spec)   R.ready(id, no)   R.input(id, frame)   R.respawn(id)   R.kick(id, who)
//   R.step()   (20 a second)        R.info() → the room message for a member       R.size()
import { createWorld, addPlayer, removePlayer, refreshPlayer, respawnPlayer, walkSpeedOf, die, step as simStep } from '../../../oathwild/js/rules/combat.js';
import { classDef } from '../../../oathwild/js/rules/classes.js';
import { stepGates, openList } from '../rules/gates.js';
import { simDungeon, simFields, simTown, populateDungeon, populateFields, arrivalSpots, partyScale, placeAdds } from '../rules/sim-place.js';
import { runBossFight } from '../rules/bossfight.js';
import { rollDrops } from '../rules/loot.js';
import { bossLoot } from '../rules/bosses.js';
import { gainXp } from '../rules/hero.js';
import { dungeonOf, zoneOf, hubOf } from '../rules/zones.js';
import { createDeepRun, spawnGuardian, addSpawner, deepDrops, deepReward, deepUnlocked, openTo, noteDepth, crownOf } from '../rules/deep.js';
import { STEP, MAX_PLAYERS, MAX_CHAR, VIEW_METRES, EVENT_METRES, READY_WAIT_MS, UF, inputOf, gearLook, cleanName } from './protocol.js';

const ID_KEYS = ['who', 'to', 'from', 'by', 'owner'];
const r2 = v => Math.round(v * 100) / 100;

/** A hero sent by a page, checked: a real class, a level in range, sane size. → a fresh copy, or null. */
export function cleanChar(rules, D, char) {
  if (!char || typeof char !== 'object') return null;
  let text; try { text = JSON.stringify(char); } catch { return null; }
  if (text.length > MAX_CHAR) return null;
  const c = JSON.parse(text);
  if (!c.dm || !classDef(rules, c.dm.cls) || !D.trees.classes[c.dm.cls]) return null;
  if (!Number.isInteger(c.level) || c.level < 1 || c.level > (D.levels.cap || 30)) return null;
  if (!c.classLevels || typeof c.classLevels !== 'object' || !c.gear || typeof c.gear !== 'object') return null;
  c.name = cleanName(c.name) || 'Hero';
  return c;
}

export function createRoom({ rules, D, data, code, worldSeed = 1, now = () => Date.now(), rand = Math.random, send = () => {}, log = () => {} }) {
  const P = D.world.party || {};
  const members = new Map();          // id → { id, n, name, char, acct, inp, presses, q, ready, away, known: Map }
  let leader = null, joinN = 0, idN = 0;
  let place = null;                   // { no, spec, S, world, fight, bossId, named, started, startAt, spots, grace }
  let placeNo = 0;

  // ------------------------------------------------------------------ the room message
  function info(forId) {
    return {
      t: 'room', code, you: forId, leader, worldSeed,
      members: [...members.values()].sort((a, b) => a.n - b.n).map(m => ({ id: m.id, name: m.name, cls: m.char.dm.cls, level: m.char.level, look: m.char.look || null, gear: gearLook(m.char), away: m.away != null, acct: m.acct?.username || null })),
    };
  }
  const tellAll = () => { for (const m of members.values()) if (m.away == null) send(m.id, info(m.id)); };

  // ------------------------------------------------------------------ places
  /** Build the place a spec names (the same calls every page makes) and fill it with the party. */
  function build(spec) {
    let S;
    if (spec.kind === 'dungeon') S = simDungeon(D, data.purposes, { zone: spec.zone, n: 0, seed: spec.seed });
    else if (spec.kind === 'deep') S = simDungeon(D, data.purposes, { depth: spec.depth, seed: spec.seed });   // (round D8: a depth, the same place every page builds)
    else if (spec.kind === 'fields') S = simFields(D, { fields: data.fields, styles: data.styles }, { zone: spec.zone, worldSeed, open: spec.open || {}, arrive: spec.arrive });
    else S = simTown(data.TOWN, data.styles, { worldSeed, arrive: spec.arrive || 'back', town: spec.zone || 'millbridge' });   // (round D9: Stonecross too)
    const world = createWorld(rules, { seed: ((spec.seed || S.seed || 1) * 7919) >>> 0 });
    if (spec.kind === 'town') world.walkable = (x, z) => S.walk.walkable(x, z);
    const spots = arrivalSpots(S.walk, S.arrive, MAX_PLAYERS + 1, S.facing || 0);
    const p = { no: ++placeNo, spec, S, world, fight: null, bossId: null, named: new Map(), started: false, startAt: now(), spots, graceUntil: -1, monsters: 0 };
    let i = 0;
    for (const m of [...members.values()].sort((a, b) => a.n - b.n)) enter(p, m, i++);
    const heroLevel = Math.max(1, ...[...members.values()].map(m => m.char.level || 1));
    if (spec.kind !== 'town') {
      const r = spec.kind !== 'fields' ? populateDungeon(world, D, S, { heroLevel, party: members.size }) : populateFields(world, D, S, { heroLevel, party: members.size, named: p.named });
      p.bossId = r.bossId; p.monsters = r.monsters; p.bossLevel = r.bossId ? world.units.get(r.bossId)?.level || 1 : 1; p.bossName = r.bossId ? world.units.get(r.bossId)?.name || null : null;
      if (p.bossId) p.fight = runBossFight({ world, rules, D, walk: S.walk, bossId: p.bossId, heroes: () => [...members.keys()].map(id => world.units.get(id)), scale: D.world.packScale.normal, on: bossTell(p), spawnAdd: placeAdds(world, D, S.Z, D.world.packScale.normal) });
      // a depth (round D8): kills fill the bar, then the guardian rises by the hero who made the last kill
      if (spec.kind === 'deep') {
        const PK = partyScale(D, members.size);
        p.deep = createDeepRun({ D, world, S, heroes: () => [...members.keys()].map(id => world.units.get(id)),
          spawn: near => spawnGuardian(world, D, S, { x: near.x, z: near.z, facing: near.facing }, { party: PK, seed: spec.seed }) });
        p.deepAdd = addSpawner(world, D, S, PK);
      }
    }
    return p;
  }
  /** A boss fight's moments, to every page (each draws the bar and says the words itself). */
  const bossTell = p => ({
    start: ({ say }) => all({ t: 'boss', k: 'start', say }),
    phase: ({ n, say }) => all({ t: 'boss', k: 'phase', n, say }),
    bar: b => { p.bar = b; },                      // (sent with each snapshot as `bb` when it changed)
    over: () => all({ t: 'boss', k: 'over' }),
  });
  function all(msg) { for (const m of members.values()) if (m.away == null) send(m.id, msg); }
  /** A hero into the place: at its own arrival spot, asleep to the monsters until their page has built it. */
  function enter(p, m, i) {
    m.char.id = m.id;
    const at = p.spots[Math.min(i, p.spots.length - 1)];
    const u = addPlayer(p.world, m.char, { at: [at.x, at.z], shrine: [at.x, at.z] });
    u.facing = p.S.facing || 0;
    u.safeUntil = 1e9;                             // nothing lands on a hero whose page is still loading
    if (u.potion && m.char.dm?.trip?.flask != null) u.potion.left = Math.max(0, Math.min(u.potion.max, m.char.dm.trip.flask));
    m.ready = false; m.known = new Map(); m.q = m.q || 0; m.presses = []; m.inp = {};
    return u;
  }
  function placeMsg(p, m) {
    return { t: 'place', no: p.no, spec: p.spec, you: m.id, worldSeed, ...(p.deep ? { deep: p.deep.state() } : {}), at: (() => { const u = p.world.units.get(m.id); return u ? [r2(u.x), r2(u.z)] : null; })(), bossId: p.bossId, named: Object.fromEntries(p.named), ...(p.S.Dg ? { gates: openList(p.S.Dg) } : {}) };
  }
  function moveTo(spec) {
    // what each hero carried in the old place (the flask) goes with them
    if (place) for (const m of members.values()) { const u = place.world.units.get(m.id); if (u?.potion && m.char.dm?.trip) m.char.dm.trip.flask = u.potion.left; }
    place = build(spec);
    log('room.place', { code, no: place.no, kind: spec.kind, zone: spec.zone, party: members.size, monsters: place.monsters });
    for (const m of members.values()) if (m.away == null) send(m.id, placeMsg(place, m));
  }
  /** The arrival grace (spawnSafety.graceSeconds): monsters notice nobody for a moment after the party arrives. */
  function begin() {
    const W = place.world, G = D.world.spawnSafety.graceSeconds;
    place.started = true; place.graceUntil = W.t + G;
    place.deep?.begin(W.t);
    for (const u of W.units.values()) if (u.kind === 'monster') { if (u.dmAggro == null) u.dmAggro = u.aggroRange; u.aggroRange = 0; }
    for (const m of members.values()) if (m.ready) { const u = W.units.get(m.id); if (u) u.safeUntil = W.t + G; }
  }
  function graceTick() {
    const W = place.world;
    if (place.graceUntil < 0 || W.t < place.graceUntil) return;
    place.graceUntil = -1;
    for (const u of W.units.values()) if (u.kind === 'monster' && u.dmAggro != null) { u.aggroRange = u.dmAggro; u.dmAggro = null; }
  }

  // ------------------------------------------------------------------ members
  function add({ name, char, acct = null }) {
    if (members.size >= MAX_PLAYERS) return { err: 'full' };
    const c = cleanChar(rules, D, char);
    if (!c) return { err: 'char' };
    const id = 'h' + (++idN);
    const m = { id, n: ++joinN, name: cleanName(name) || c.name, char: c, acct, inp: {}, presses: [], q: 0, ready: false, away: null, known: new Map() };
    members.set(id, m);
    if (!leader) leader = id;
    if (!place) moveTo({ kind: 'town', zone: 'millbridge', arrive: 'back' });
    else { const u = enter(place, m, members.size - 1); void u; send(id, placeMsg(place, m)); }
    log('room.join', { code, id, party: members.size });
    tellAll();
    return id;
  }
  function remove(id, why = 'left') {
    const m = members.get(id); if (!m) return;
    members.delete(id);
    if (place) removePlayer(place.world, id);
    if (leader === id) leader = [...members.values()].sort((a, b) => a.n - b.n)[0]?.id || null;
    log('room.leave', { code, id, why, party: members.size });
    tellAll();
  }
  function away(id) { const m = members.get(id); if (!m) return; m.away = now(); const u = place?.world.units.get(id); if (u) u.safeUntil = 1e9; tellAll(); }
  function back(id) {
    const m = members.get(id); if (!m) return false;
    m.away = null; m.known = new Map();
    send(id, info(id));
    if (place) { send(id, placeMsg(place, m)); m.ready = false; }
    tellAll();
    return true;
  }
  function setChar(id, char) {
    const m = members.get(id); if (!m) return false;
    const c = cleanChar(rules, D, char); if (!c) return false;
    c.id = id; m.char = c; m.name = c.name;
    const u = place?.world.units.get(id);
    if (u) { u.char = c; u.name = c.name; try { refreshPlayer(place.world, id); } catch (e) { log('room.char-refresh', { code, err: String(e.message || e) }); } }
    tellAll();
    return true;
  }
  /** The leader takes the party somewhere. spec = { kind, zone, arrive, open }; refused (false) from anyone else. */
  function go(id, spec) {
    if (id !== leader) return { err: 'leader' };
    const kind = spec?.kind;
    const zone = String(spec?.zone || '');
    if (kind === 'dungeon' && !dungeonOf(D, zone, 0)) return { err: 'zone' };
    if (kind === 'fields' && !zoneOf(D, zone)) return { err: 'zone' };
    if (!['town', 'fields', 'dungeon', 'deep'].includes(kind)) return { err: 'zone' };
    if (kind === 'deep') {
      // the leader's own sigils decide how deep (their best + 1), once the act's lord has fallen for them
      const L = members.get(id)?.char, depth = Math.floor(Number(spec.depth) || 0);
      if (!L || !deepUnlocked(D, L) || depth < 1 || depth > openTo(L)) return { err: 'zone' };
      moveTo({ kind, zone: 'deep', depth, arrive: 'town', open: {}, seed: 1 + Math.floor(rand() * 99999) });
      return { ok: true };
    }
    const open = {};
    for (const [k, v] of Object.entries(spec.open || {})) if (zoneOf(D, k)) open[k] = !!v;
    const arrive = /^[a-z]{1,12}$/.test(spec.arrive || '') ? spec.arrive : kind === 'town' ? 'back' : 'town';
    moveTo({ kind, zone: kind === 'town' ? (hubOf(D, zone) ? zone : 'millbridge') : zone, arrive, open, seed: kind === 'dungeon' ? 1 + Math.floor(rand() * 99999) : 0 });
    return { ok: true };
  }
  function ready(id, no) {
    const m = members.get(id); if (!m || !place || no !== place.no) return;
    m.ready = true;
    if (place.started) { const u = place.world.units.get(id); if (u) u.safeUntil = place.world.t + D.world.spawnSafety.graceSeconds; }
    else if ([...members.values()].every(x => x.ready || x.away != null)) begin();
  }
  function input(id, f) {
    const m = members.get(id); if (!m) return;
    const inp = inputOf(f, place ? (x, z) => place.S.walk.y(x, z) : undefined);
    if (Number.isFinite(f.q) && f.q > m.q) m.q = f.q;
    // presses (a cast, a roll, a draught) are kept until a step takes them; what is held (move, aim, attack) is the latest
    if (inp.cast || inp.dodge || inp.potion) m.presses.push({ cast: inp.cast || null, dodge: !!inp.dodge, potion: !!inp.potion });
    m.inp = { move: inp.move || null, aim: inp.aim, attack: !!inp.attack };
  }
  function respawn(id) {
    const u = place?.world.units.get(id); if (!u?.downed) return;
    const i = [...members.keys()].indexOf(id), at = place.spots[Math.max(0, i)];
    respawnPlayer(place.world, id, [at.x, at.z]);
    u.safeUntil = place.world.t + D.world.spawnSafety.graceSeconds;
  }
  /** Dev / test servers only (the browser checks): stand next to the nearest live monster and leave it at 1 health; or be safe; or stand by the boss. */
  function dev(id, a) {
    const W = place?.world, u = W?.units.get(id); if (!u) return;
    if (a === 'safe') { u.safeUntil = 1e9; return; }
    // (round D8b, the two-page flow) 'fill': monsters of a depth fall until its bar is full (the guardian rises);
    // 'guardian': stand by the depth's guardian and leave it at 1 health
    if (a === 'fill' && place.deep) {
      let need = place.deep.goal - place.deep.state().have;
      for (const m of [...W.units.values()]) { if (need <= 0) break; const w = place.deep.worthLeft(m.id); if (!w || !m.alive) continue; die(W, m, u); need -= w; }
      return;
    }
    if (a === 'guardian' && place.deep?.guardian) {
      const g = place.deep.guardian; if (!g.alive) return;
      const s = place.S.walk.standAt(g.x + 1.4, g.z + 0.6); u.x = s.x; u.z = s.z; g.hp = 1; u.safeUntil = W.t + 8; return;
    }
    // (round D12, the two-page flow) 'boss': stand in sight of the place's boss, safe (its health untouched)
    if (a === 'boss' && place.bossId) {
      const b = W.units.get(place.bossId); if (!b?.alive) return;
      const s = place.S.walk.standAt(b.x + 6, b.z + 2); u.x = s.x; u.z = s.z; u.safeUntil = 1e9; return;
    }
    if (a === 'near') {
      let best = null, bd = 1e9;
      for (const m of W.units.values()) { if (m.kind !== 'monster' || !m.alive || m.id === place.bossId) continue; const d = Math.hypot(m.x - u.x, m.z - u.z); if (d < bd) { bd = d; best = m; } }
      if (!best) return;
      const s = place.S.walk.standAt(best.x + 1.4, best.z + 0.6);
      u.x = s.x; u.z = s.z; best.hp = 1; u.safeUntil = W.t + 8;
    }
  }
  function kick(id, who) { if (id !== leader || who === id || !members.has(who)) return false; send(who, { t: 'left', why: 'kicked' }); remove(who, 'kicked'); return true; }

  // ------------------------------------------------------------------ the step
  function step() {
    if (!place) return;
    const t = now();
    for (const m of [...members.values()]) if (m.away != null && t - m.away > (P.awaySeconds ?? 120) * 1000) remove(m.id, 'away');
    if (!members.size) return;
    if (!place.started) {
      if (t - place.startAt > READY_WAIT_MS) begin();
      else { if ((place.idle = (place.idle || 0) + 1) % 5 === 0) snapshots(); return; }
    }
    const W = place.world;
    graceTick();
    // XP is shared by everyone near a fight: each hero within xpMetres of a monster someone has hit helps with it
    const xpM = P.xpMetres ?? 40;
    for (const u of W.units.values()) {
      if (u.kind !== 'monster' || !u.tappers?.size) continue;
      for (const m of members.keys()) { const h = W.units.get(m); if (h && !h.downed && Math.hypot(h.x - u.x, h.z - u.z) <= xpM) u.tappers.add(m); }
    }
    const inputs = {}, sips = {};
    for (const m of members.values()) {
      const u = W.units.get(m.id); if (!u) continue;
      const pr = m.presses.shift();
      const inp = { ...m.inp };
      if (inp.aim) inp.aim = { origin: [u.x, place.S.walk.y(u.x, u.z) + 1.4, u.z], dir: inp.aim.dir || [Math.sin(u.facing), 0, Math.cos(u.facing)] };
      if (pr?.cast) inp.cast = pr.cast;
      if (pr?.dodge) inp.dodge = true;
      if (pr?.potion) inp.potion = true;
      // a channel goes on while the page holds the key (its latest frame says so)
      inputs[m.id] = m.away != null || u.downed ? {} : inp;
      sips[m.id] = u.potion?.left ?? 0;
    }
    const before = new Map();
    for (const u of W.units.values()) before.set(u.id, { x: u.x, z: u.z });
    const events = simStep(W, STEP, inputs);
    // (round D16) levers, bars and hidden doors: worked by a hero walking up to them, told to every page
    if (place.S.Dg) for (const g of stepGates(place.S.Dg, [...members.keys()].map(id => W.units.get(id)))) all({ t: 'gate', no: place.no, ...g });
    for (const u of W.units.values()) {
      const b = before.get(u.id);
      if (!b || (b.x === u.x && b.z === u.z)) continue;
      const s = place.S.walk.settle(b, { x: u.x, z: u.z }, { solid: u.kind !== 'monster' || !u.returning });
      u.x = s.x; u.z = s.z;
    }
    // the flask (round D2): out of a fight a sip comes back only from a spare draught the hero carries
    for (const m of members.values()) {
      const u = W.units.get(m.id); if (!u?.potion) continue;
      if (u.potion.left > sips[m.id]) {
        const trip = m.char.dm?.trip;
        if (trip && trip.draughts > 0) trip.draughts -= u.potion.left - sips[m.id];
        else { u.potion.left = sips[m.id]; u.potion.refillAt = W.t + 5; }
      }
      if (m.char.dm?.trip) m.char.dm.trip.flask = u.potion.left;
    }
    place.fight?.tick();
    const out = [];
    for (const e of events) {
      if (e.t === 'loot') { loot(e); continue; }
      if (e.t === 'xp') { const m = members.get(e.who); if (m) { try { gainXp(rules, D, m.char, 0); } catch { /* the page levels its own copy */ } } }
      if (e.t === 'death' && place.deep) deepDeath(e);
      if (e.t === 'death' && e.who === place.bossId) bossDown(e);
      out.push(e);
    }
    snapshots(out);
  }
  /** Personal loot: every hero who helped rolls their own drops (sent only to them); the gold of one roll is split. */
  function loot(e) {
    const W = place.world, c = W.containers.get(e.container);
    W.containers.delete(e.container);
    if (!c) return;
    const who = (c.eligible || []).filter(id => members.has(id));
    if (!who.length) return;
    let gold = 0;
    who.forEach((id, i) => {
      const m = members.get(id);
      const args = { table: c.table, level: c.level, char: m.char, rng: W.rng, family: c.family, monster: c.monster, name: c.name };
      const share = place.deep ? deepDrops(rules, D, place.S, args) : rollDrops(rules, D, args);   // (a depth: its item level, D8)
      if (i === 0) gold = share.gold || 0;
      const g = gold > 0 ? Math.max(1, Math.round(gold / who.length)) : 0;
      if (g || share.items.length) send(id, { t: 'drops', at: [r2(e.at[0]), r2(e.at[1])], gold: g, items: share.items });
    });
  }
  /** A depth's kill (round D8): the bar to everyone; the bar full → the guardian rises with its designed fight. */
  function deepDeath(e) {
    // the guardian rises in front of a hero: the one who made the kill when it was a hero (not a pet), else the first one standing
    const W = place.world, by = W.units.get(e.by), heroes = [...members.keys()].map(id => W.units.get(id)).filter(u => u && !u.downed);
    const killer = by?.kind === 'player' && !by.downed ? by : heroes[0] || null;
    const r = place.deep.onDeath(e.who, killer || null);
    if (!r) return;
    const g = r.guardian;
    if (g) {
      place.bossId = g.id; place.bossLevel = g.level; place.bossName = g.name;
      place.fight = runBossFight({ world: W, rules, D, walk: place.S.walk, bossId: g.id, heroes: () => [...members.keys()].map(id => W.units.get(id)), scale: D.world.packScale.normal, on: bossTell(place), spawnAdd: place.deepAdd });
    }
    all({ t: 'deep', no: place.no, k: g ? 'guardian' : 'bar', st: place.deep.state(), ...(g ? { name: g.name } : {}) });
  }
  /** A boss with its own loot table (the act boss): every hero in the place gets their own guaranteed piece + rolls + gold.
   *  A depth's guardian (round D8): each hero's own reward at the depth's item level, the time, a sigil on every page. */
  function bossDown(e) {
    const W = place.world;
    if (place.deep) {
      const done = place.deep.guardianDown(); if (!done) return;
      for (const m of members.values()) {
        const bl = deepReward(rules, D, m.char, place.S.deep, { swift: done.swift, mods: place.S.mods, rng: W.rng });
        send(m.id, { t: 'drops', at: [r2(e.at[0]), r2(e.at[1])], gold: bl.gold || 0, items: bl.items || [], boss: true, from: place.bossName, guaranteed: bl.guaranteed ? { name: bl.guaranteed.name, rarity: bl.guaranteed.rarity || 'rare' } : null, spread: 1.4 });
        // (round D13) the room's own copy of the hero keeps the record too (each page notes its own and sends it with the
        // next save): going deeper at once is allowed, and a crowned guardian's first-time legendary is paid once
        noteDepth(m.char, place.S.deep.depth, done.seconds, done.swift, crownOf(D, place.S.deep.depth));
      }
      all({ t: 'deep', no: place.no, k: 'done', st: place.deep.state(), seconds: done.seconds, swift: done.swift });
      return;
    }
    for (const m of members.values()) {
      const bl = bossLoot(rules, D, m.char, e.def, place.bossLevel || 1, W.rng);
      if (!bl || (!bl.items?.length && !bl.gold)) continue;
      send(m.id, { t: 'drops', at: [r2(e.at[0]), r2(e.at[1])], gold: bl.gold || 0, items: bl.items || [], boss: true, from: place.bossName, guaranteed: bl.guaranteed ? { name: bl.guaranteed.name, rarity: bl.guaranteed.rarity || 'rare' } : null, spread: 1.4 });
    }
  }

  // ------------------------------------------------------------------ what each page is sent
  function unitInfo(u) {
    if (u.kind === 'player') { const m = members.get(u.id); return { k: 'player', n: u.name, lv: u.level, side: u.side, mh: u.maxHp, mm: u.maxMp, look: m?.char.look || null, gear: gearLook(m?.char), cls: m?.char.dm?.cls }; }
    return { k: u.kind, n: u.name, lv: u.level, side: u.side, mh: u.maxHp, def: u.defId, art: u.art, rank: u.rank || 'normal', ...(u.affixes?.length ? { ax: u.affixes } : {}), ...(u.dmNamed ? { nm: 1 } : {}) };
  }
  const flags = u => (u.downed ? UF.downed : 0) | (u.casting ? UF.casting : 0) | (u.channel ? UF.channel : 0) | (u.returning ? UF.returning : 0);
  function snapshots(events = []) {
    const W = place.world;
    for (const m of members.values()) {
      if (m.away != null) continue;
      const me = W.units.get(m.id);
      const cx = me ? me.x : place.S.arrive.x, cz = me ? me.z : place.S.arrive.z;
      const rows = [], fresh = {}, seen = new Set();
      for (const u of W.units.values()) {
        if (u.kind !== 'player' && Math.hypot(u.x - cx, u.z - cz) > VIEW_METRES) continue;
        seen.add(u.id);
        const key = u.kind === 'player' ? `${u.level}|${u.maxHp}|${u.name}|${JSON.stringify(gearLook(u.char))}` : `${u.maxHp}|${u.level}`;
        if (m.known.get(u.id) !== key) { fresh[u.id] = unitInfo(u); m.known.set(u.id, key); }
        const row = [u.id, r2(u.x), r2(u.z), r2(u.facing || 0), Math.round(u.hp), flags(u), u.maxHp];
        if (u.kind === 'player') row.push(Math.round(u.mp || 0), u.maxMp || 0);
        rows.push(row);
      }
      for (const id of [...m.known.keys()]) if (!seen.has(id)) m.known.delete(id);
      const msg = { t: 's', no: place.no, w: r2(W.t), ack: m.q, run: place.started ? 1 : 0, u: rows };
      if (Object.keys(fresh).length) msg.i = fresh;
      if (me) msg.me = meBlock(me, m);
      const shots = W.projectiles.filter(p => Math.hypot(p.x - cx, p.z - cz) < VIEW_METRES).map(p => [p.owner || null, r2(p.x), r2(p.z), r2(p.dx || 0), r2(p.dz || 0), r2(p.speed || 0)]);
      if (shots.length) msg.p = shots;
      if (place.bar && place.bar !== m.barSent) { msg.bb = place.bar; m.barSent = place.bar; }
      send(m.id, msg);
      const mine = events.filter(e => near(e, cx, cz, m.id));
      if (mine.length) send(m.id, { t: 'ev', no: place.no, e: mine });
    }
  }
  function near(e, cx, cz, id) {
    if (e.t === 'xp') return e.who === id;
    // a boss's or a named elite's fall is told to the whole party wherever they stand (quest credit is shared)
    if (e.t === 'death' && (e.who === place.bossId || place.named.has(e.who))) return true;
    for (const k of ID_KEYS) if (e[k] === id) return true;
    const W = place.world;
    const at = Array.isArray(e.at) ? e.at : null;
    if (at) return Math.hypot(at[0] - cx, at[1] - cz) <= EVENT_METRES;
    for (const k of ID_KEYS) { const u = e[k] && W.units.get(e[k]); if (u) return Math.hypot(u.x - cx, u.z - cz) <= EVENT_METRES; }
    return true;
  }
  function meBlock(u, m) {
    const cd = {}; for (const [k, v] of Object.entries(u.cooldowns || {})) if (v > place.world.t) cd[k] = r2(v);
    return {
      mp: Math.round(u.mp || 0), mm: u.maxMp, pot: u.potion ? [u.potion.left, u.potion.max, r2(u.potion.refillAt || 0)] : null, cd,
      cast: u.casting?.spell || null, ch: u.channel?.spell || null, safe: r2(Math.min(u.safeUntil || 0, 1e6)), dr: m.char.dm?.trip?.draughts ?? null,
      sp: r2(walkSpeedOf(place.world, u)), busy: u.dash || u.rush || u.knock || u.casting ? 1 : 0,
    };
  }

  return {
    code, info, add, remove, away, back, setChar, go, ready, input, respawn, kick, dev, step,
    size: () => members.size, has: id => members.has(id), leader: () => leader, place: () => place,
    status: () => ({ code, players: members.size, place: place ? { no: place.no, kind: place.spec.kind, zone: place.spec.zone, depth: place.spec.depth ?? null, deep: place.deep?.state() || null, started: place.started, monsters: [...place.world.units.values()].filter(u => u.kind === 'monster' && u.alive).length } : null }),
    member: id => members.get(id) || null,
  };
}
