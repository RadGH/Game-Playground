// Oathwild — what happens inside a Dungeon Kit dungeon (K1, 2026-12-04; dungeonkit/README.md "How Oathwild builds a
// dungeon"). Server-authoritative, like server/arena.js: server/world.js makes one when its place is a kit dungeon
// (W.dungeon.kit) and calls the hooks marked below. Pure apart from what it is handed (no sockets, no timers, no files).
//
//   const K = createKitDungeonMode({ world, ws, W, players, unitOf, say, broadcast, dirty, fillCamp, activeCamps, unitMeta, spawnMonster, campReady })
//   K.use(P, id)          the 'dungeon' act: pull a lever, lift a bar, take a key, unlock a gate, search a cracked wall
//   K.holds(campId)       an ambush camp waits (populate leaves it) until a hero comes within its trigger
//   K.filled(campId, us)  a camp just spawned: patrols get their route
//   K.step(dt)            every sim step: ambushes, traps, the boss fight (entry seal, phase two, adds, falling rock)
//   K.wire()              the dungeon's state for 'wstate' ({ open, sealed, keys, done }) — the page moves gates by it
//   K.peekHidden(u, chest) a hidden cache shows (and glows) only to a hero within SEARCH_METRES of it
//
// State: ws.dungeon = { open: { gate / secret id: bool }, keys: { gate id: true }, done: { objective id: time } } is saved
// with the region's world record; D.state.open (the walk grid's gates) is filled from it at start. The entry seal is NOT
// saved: it shuts the boss room's door only while the fight lasts.
const USE_METRES = 4.5, SEARCH_METRES = 3.5, TRAP_REARM = 25, SEAL_LEASH = 6;
const r2 = v => Math.round(v * 100) / 100;

// what each trap kind does when it goes off: a hostile zone that fills for `delay` s then lands (play.js draws it like
// any marked blow), on top of the tell that is always drawn (lessons rule 39)
export const TRAPS = {
  rockfall: { delay: 1.0, radius: 2.6, mult: 1.8, element: 'physical', seconds: 1.05, say: 'Stones crack loose overhead!' },
  'gas-vent': { delay: 0.6, radius: 2.4, mult: 0.45, element: 'poison', seconds: 4, tick: 1, say: 'The vent hisses green gas!' },
  tripwire: { delay: 0.45, radius: 1.8, mult: 1.3, element: 'physical', seconds: 0.5, say: 'Click — darts fly from the wall!' },
  snare: { delay: 0.3, radius: 1.4, mult: 0.6, element: 'physical', seconds: 0.35, status: 'chill', say: 'A snare bites your ankle!' },
  'pressure-plate': { delay: 0.5, radius: 2.2, mult: 1.4, element: 'physical', seconds: 0.55, say: 'A plate sinks under your boot!' },
  'fire-jet': { delay: 0.7, radius: 2, mult: 1.5, element: 'fire', seconds: 0.75, say: 'Fire roars out of the wall!' },
};

export function createKitDungeonMode({ world, ws, W, players, unitOf, say, broadcast, dirty, fillCamp, activeCamps, unitMeta, spawnMonster, campReady = () => true }) {
  const D = W.dungeon, P = D.plan, K = D.kit, spec = W.spec || {};
  const region = W.place;
  ws.dungeon = ws.dungeon && typeof ws.dungeon === 'object' ? ws.dungeon : {};
  const S = ws.dungeon;
  S.open = S.open || {}; S.keys = S.keys || {}; S.done = S.done || {};
  // the saved gates and doors back into the walk grid
  for (const [id, v] of Object.entries(S.open)) if (id in D.state.open) { D.state.open[id] = !!v; D.walk.setOpen(id, !!v); }
  const feats = new Map(P.features.filter(f => ['gate', 'lever', 'key', 'secret'].includes(f.kind)).map(f => [f.id, f]));
  const camps = W.regionRules?.camps || null;
  const campRow = id => (camps || world.rules.data.regions.regions[region]?.camps || {})[id];
  const traps = (K.hazards || []).filter(h => !h.pit && h.size && TRAPS[h.kind]).map(h => ({ h, armedAt: 0 }));
  const roomOf = id => P.rooms.find(r => r.id === id);
  const inRoom = (room, x, z) => !!room && x >= room.rect[0] && x <= room.rect[2] && z >= room.rect[1] && z <= room.rect[3];
  const heroes = () => { const out = []; for (const Pl of players.values()) { const u = unitOf(Pl); if (u && u.alive !== false && !u.downed) out.push({ P: Pl, u }); } return out; };
  const objectiveFor = featureId => (K.objectives || []).find(o => o.feature === featureId);
  const done = (featureId) => { const o = objectiveFor(featureId); if (o && !S.done[o.id]) { S.done[o.id] = r2(ws.time); } };

  // ---------------------------------------------------------------- the boss
  const bossPack = (K.encounters || []).find(e => e.kind === 'boss');
  const bossRoom = bossPack ? roomOf(bossPack.area) : null;
  const ev = kind => (K.events || []).find(e => e.kind === kind && (!bossPack || e.area === bossPack.area));
  const sealEv = ev('entry-seal'), phaseEv = ev('phase-two'), addsEv = ev('reinforcements'), fallEv = ev('collapse');
  // the door the seal shuts: a gate standing at the seal's spot (the Glowroot boss's own lever gate)
  const sealGate = sealEv ? P.features.find(f => f.kind === 'gate' && Math.hypot(f.at[0] - sealEv.at[0], f.at[1] - sealEv.at[2]) < 5) : null;
  const fight = { on: false, sealed: false, phase: 1, nextFall: 0, boss: null };
  const bossUnit = () => {
    if (fight.boss && world.units.get(fight.boss.id) === fight.boss && fight.boss.alive) return fight.boss;
    fight.boss = null;
    for (const u of world.units.values()) if (u.kind === 'monster' && u.alive && u.camp === bossPack?.id && u.rank === 'boss') { fight.boss = u; break; }
    return fight.boss;
  };
  function seal(on) {
    if (!sealGate || fight.sealed === on) return;
    fight.sealed = on;
    // shut: a wall in the walk grid (heroes standing in the doorway are moved off it by the walk's own snap)
    D.walk.setOpen(sealGate.id, on ? false : !!D.state.open[sealGate.id]);
    dirty();
    broadcast({ t: 'say', text: on ? 'The gate crashes down behind you!' : 'The gate grinds open again.', kind: on ? 'warn' : 'info' });
  }
  function bossStep(dt) {
    const b = bossUnit();
    const inside = bossRoom ? heroes().filter(h => inRoom(bossRoom, h.u.x, h.u.z)) : [];
    const engaged = !!(b && b.threat?.size && inside.length);
    if (engaged && !fight.on) {
      fight.on = true; fight.phase = 1;
      if (inside.length && sealGate && !inside.some(h => Math.hypot(h.u.x - sealGate.at[0], h.u.z - sealGate.at[1]) < SEAL_LEASH * 0.5)) seal(true);
      broadcast({ t: 'say', text: `${b.name || 'The boss'} wakes!`, kind: 'warn' });
    }
    if (!fight.on) return;
    // the fight ends: the boss falls, every hero in the room is down or gone, or the boss gave up and walked home
    if (!b || !inside.length || !b.threat?.size) {
      fight.on = false; seal(false);
      if (!b) { done(`boss-${bossRoom?.id}`); S.done[`boss-${bossRoom?.id}`] = r2(ws.time); dirty(); broadcast({ t: 'say', text: `${bossPack.members.find(m => m.boss)?.name || 'The boss'} falls. The way out behind the hollow is clear.`, kind: 'quest' }); }
      return;
    }
    if (fight.phase === 1 && b.hp / b.maxHp <= (phaseEv?.at_health ?? 0.5)) {
      fight.phase = 2; fight.nextFall = world.t + 1.5;
      broadcast({ t: 'say', text: `${b.name} roars — the cavern shakes and more goblins pour in!`, kind: 'warn' });
      if (addsEv) {
        const ids = spec.reinforcements || ['goblin_warrior', 'goblin_sneak'];
        ids.forEach((id, i) => {
          const a = (i / ids.length) * Math.PI * 2, p = D.walk.standAt(addsEv.at[0] + Math.sin(a) * 2, addsEv.at[2] + Math.cos(a) * 2, 0.6);
          const m = spawnMonster(world, id, Math.max(1, (b.level || 7) - 1), [p.x, p.z], { home: [p.x, p.z], region });
          if (!m) return;
          m.aggroRange = 40; unitMeta.set(m.id, { adds: true });
          const target = inside[i % inside.length].u; m.threat?.set(target.id, 5);
        });
      }
    }
    // phase two: the roof comes down — on the collapse spot and on a hero in the room, each marked first
    if (fight.phase === 2 && world.t >= fight.nextFall) {
      fight.nextFall = world.t + 6.5;
      const spots = [];
      if (fallEv) spots.push([fallEv.at[0], fallEv.at[2]]);
      const h = inside[Math.floor(world.rng() * inside.length)]; if (h) spots.push([h.u.x, h.u.z]);
      for (const [x, z] of spots) zone({ x, z, radius: 3, delay: 1.4, mult: 1.6, element: 'physical', seconds: 1.45, kind: 'rockfall', owner: b });
    }
  }

  // ---------------------------------------------------------------- traps and falling rock: hostile zones
  // (a zone needs a body to hit from: a stand-in of the dungeon's own level that is never in world.units — foes.js ghost)
  let ghost = null;
  function ghostUnit(level) {
    if (ghost && ghost.level === level) return ghost;
    const m = spawnMonster(world, 'goblin_warrior', level, [0, 0], { region });
    if (!m) return null;
    world.units.delete(m.id);
    ghost = { ...m, id: 'dungeon-trap', name: 'a trap', alive: true, hp: 1e9, maxHp: 1e9, ghost: true, windup: null, affixes: [], traits: null };
    return ghost;
  }
  function zone({ x, z, radius, delay, mult, element, seconds, tick = null, kind, owner = null, status = null }) {
    const src = owner || ghostUnit(Math.max(...(spec.levels || [5])));
    if (!src) return;
    const dt = world.dt || 0.05, every = tick ?? delay;
    const zn = { id: `z${world.nextId++}`, owner: owner ? owner.id : 'dungeon-trap', ghost: owner ? null : src, x, z, radius, until: world.t + Math.max(seconds, delay) + dt * 0.9, every, next: world.t + delay - 1e-6, place: { strike: { mult, status }, hostile: true }, row: { mult, element, applies: [] }, ctx: { basic: true, special: true }, kind };
    world.zones.push(zn);
    world.events.push({ at: r2(world.t), t: 'zone', who: zn.owner, id: zn.id, kind, hostile: true, element, at: [r2(x), r2(z)], t0: r2(world.t), radius, seconds: r2(zn.until - world.t), tick: r2(every) });
  }
  function trapStep() {
    const hs = heroes(); if (!hs.length) return;
    for (const T of traps) {
      if (world.t < T.armedAt) continue;
      const h = T.h, c = Math.cos(h.facing || 0), s = Math.sin(h.facing || 0);
      const hit = hs.find(({ u }) => {
        const dx = u.x - h.at[0], dz = u.z - h.at[2];
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        return Math.abs(lx) <= h.size[0] / 2 && Math.abs(lz) <= h.size[1] / 2;
      });
      if (!hit) continue;
      const R = TRAPS[h.kind];
      T.armedAt = world.t + TRAP_REARM;
      zone({ x: h.at[0], z: h.at[2], radius: Math.max(R.radius, Math.max(...h.size) * 0.55), delay: R.delay, mult: R.mult, element: R.element, seconds: R.seconds, tick: R.tick, kind: h.kind, status: R.status });
      say(hit.P, R.say, 'warn');
    }
  }

  // ---------------------------------------------------------------- ambushes and patrols
  const ambushes = new Map();
  for (const pk of D.encounters.packs) if (pk.ambush) ambushes.set(pk.id, { pk, sprung: false });
  function ambushStep() {
    for (const A of ambushes.values()) {
      if (A.sprung || activeCamps.has(A.pk.id)) continue;
      if (!campReady(A.pk.id)) continue;
      const hit = heroes().find(({ u }) => Math.hypot(u.x - A.pk.home[0], u.z - A.pk.home[1]) <= A.pk.ambush.trigger + 2);
      if (!hit) continue;
      A.sprung = true;
      fillCamp(A.pk.id);
      for (const u of world.units.values()) if (u.camp === A.pk.id && u.alive) { u.aggroRange = 30; u.threat?.set(hit.u.id, 4); }
      broadcast({ t: 'say', text: A.pk.members.every(m => m.monster === 'cave_bat') ? 'Bats burst out of the dark!' : 'An ambush!', kind: 'warn' });
    }
  }

  return {
    sealGate,
    holds: id => { const A = ambushes.get(id); return !!A && !A.sprung; },
    /** A camp came back after respawn: its ambush waits again. */
    cleared: id => { const A = ambushes.get(id); if (A) A.sprung = false; },
    filled(id, units) {
      const row = campRow(id); if (!row?.patrol) return;
      for (const u of units) {
        const off = [u.home.x - row.at[0], u.home.z - row.at[1]];
        u.patrol = row.patrol.map(p => { const s = D.walk.standAt(p[0] + off[0], p[1] + off[1], 0.5); return { x: s.x, z: s.z }; });
        u.patrolI = 1; u.patrolDir = 1;
      }
    },
    use(Pl, id) {
      const u = unitOf(Pl); if (!u) return { why: 'Not now.' };
      const f = feats.get(id);
      if (!f) return { why: 'Nothing to use there.' };
      const spot = f.kind === 'secret' ? (f.searchAt || f.at) : f.at;
      const reach = f.kind === 'secret' ? SEARCH_METRES + 0.5 : f.kind === 'gate' ? f.width / 2 + 3 : USE_METRES;
      if (Math.hypot(u.x - spot[0], u.z - spot[1]) > reach + 1) return { why: 'Walk closer.' };
      if (f.kind === 'lever') {
        const g = feats.get(f.gate);
        if (f.mechanism === 'bar' && D.state.open[f.gate]) return { say: 'The bar is already off. The old door stands open.' };
        const r = D.pullLever(id); if (!r) return { why: 'It will not move.' };
        S.open[r.gate] = r.open;
        if (fight.sealed && r.gate === sealGate?.id) D.walk.setOpen(r.gate, false);   // (the seal holds while the fight lasts)
        done(id); dirty();
        const text = f.mechanism === 'bar' ? 'You heave the bar off. The old door swings open — a way back to the start.'
          : r.open ? `You pull the lever. Far off, a gate grinds up${g?.room ? '' : ''}.` : 'You push the lever back. A gate rattles down.';
        broadcast({ t: 'say', text: `${Pl.char.name}: ${text}`, kind: 'quest' });
        return { ok: true };
      }
      if (f.kind === 'key') {
        if (S.keys[f.gate]) return { say: 'The key is already taken.' };
        S.keys[f.gate] = true; done(id); dirty();
        broadcast({ t: 'say', text: `${Pl.char.name} takes the iron key. It fits a gate somewhere below.`, kind: 'quest' });
        return { ok: true };
      }
      if (f.kind === 'gate') {
        if (D.state.open[id]) return { say: 'It is open.' };
        if (f.opens === 'key' && S.keys[id]) { D.state.open[id] = true; S.open[id] = true; D.walk.setOpen(id, true); dirty(); broadcast({ t: 'say', text: 'The iron key turns. The gate swings open.', kind: 'quest' }); return { ok: true }; }
        return { say: f.opens === 'bar' ? 'Barred from the other side.' : f.opens === 'key' ? 'Locked. There must be a key.' : 'A heavy gate. A lever must work it.' };
      }
      if (f.kind === 'secret') {
        if (D.state.open[id]) return { say: 'The hidden door stands open.' };
        D.openSecret(id); S.open[id] = true; done(id); dirty();
        broadcast({ t: 'say', text: `${Pl.char.name} finds a hidden door behind the cracked stone!`, kind: 'found' });
        return { ok: true };
      }
      return { why: 'Nothing to use there.' };
    },
    step(dt) { ambushStep(); trapStep(); if (bossPack) bossStep(dt); },
    wire: () => ({ open: { ...D.state.open }, sealed: fight.sealed && sealGate ? [sealGate.id] : [], keys: Object.keys(S.keys), done: Object.keys(S.done), fight: fight.on ? fight.phase : 0 }),
    peekHidden: (u, chest) => !chest.hidden || (u && Math.hypot(u.x - chest.at[0], u.z - chest.at[1]) <= SEARCH_METRES + 0.5),
    _test: { fight, traps, ambushes, S },
  };
}
