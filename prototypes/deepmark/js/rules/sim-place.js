// Deepmark — a place as the sim sees it (round D6): the ground you walk (walk: y, walkable, settle, standAt, sees,
// towards), where you arrive, and who stands where. Pure (Node + browser): the page builds its places on these (solo play
// unchanged), and the co-op room server (js/net/room.js) builds the SAME places from the same seed, so every client and
// the server stand on the same tiles, fences and trees.
//
//   simDungeon(D, purposes, { zone, n, seed, depth })               → { kind: 'dungeon', made, row, Z, Dg, walk, main, arrive, firstZone, deep, mods, sees, towards }
//   simFields(D, { fields, styles }, { zone, worldSeed, open, arrive }) → { kind: 'fields', F, walk, where, st, Z, seed, sees, towards }
//   simTown(TOWN, styles, { worldSeed, arrive, town })                  → { kind: 'town', plan, walk, where, st, seed, sees, towards }
//   populateDungeon(world, D, S, { heroLevel, party })             → { bossId, monsters, named }
//   populateFields(world, D, S, { heroLevel, party, named })       → { bossId: null, monsters, named }
//   partyScale(D, n)                                               → { hp, dmg }   monsters' health / damage for a party of n (data/world.json party)
//   arrivalSpots(walk, at, n, facing)                             → n spots round `at` (a party arrives side by side)
//   heroCurve(D, Z) / spawnPlaced(world, D, Z, id, level, at, opts) / placeAdds(world, D, Z, scale)   round D9: an act's monster curve
import { spawnMonster } from '../../../oathwild/js/rules/combat.js';
import { buildKitDungeon } from '../../../oathwild/js/world/dungeon/kit.js';
import { dungeonAI } from '../../../oathwild/js/world/dungeon/place.js';
import { lineOfSight } from '../../../oathwild/js/world/dungeon/sight.js';
import { buildDungeon, compactPlan } from '../../../../dungeonkit/js/dungeon.js';
import { validateDungeon } from '../../../../dungeonkit/js/validate.js';
import { makeDungeon } from './briefs.js';
import { dungeonOf, placeOf, zoneOf } from './zones.js';
import { depthScale, deepRow, modifiersOf, modsTotal, spawnDeep } from './deep.js';
import { actOf } from './zones.js';
import { planSpawns, limitReach } from './spawns.js';
import { planFields } from './fields.js';
import { planTown } from './town.js';
import { createTownWalk } from './townwalk.js';

/**
 * Round D9: an act whose monsters grow with the hero's measured growth past the first act (world.json act `heroCurve`, act 2):
 * Oathwild's curve adds 32 % health a level while a hero grows ~12-16 %, so a level-16 monster on Oathwild's own numbers had
 * five times a level-10 one's health (the depths have done this since D8: deep.js unitScale). Act 1 keeps Oathwild's curve
 * (its bosses are tuned on it).
 */
export const heroCurve = (D, Z) => !!Z && !!D.world.acts.find(a => a.id === (Z.act || actOf(D, Z.id)))?.heroCurve;
/** A monster of a place: on the act's curve (spawnDeep's stat level + growth) or Oathwild's (spawnMonster). */
export function spawnPlaced(world, D, Z, id, level, at, opts = {}) {
  if (heroCurve(D, Z)) return spawnDeep(world, D, id, level, at, opts);
  const u = spawnMonster(world, id, level, at, opts);
  if (u) limitReach(D, u);
  return u;
}
/** A boss fight's adds for a place on the hero curve (bossfight.js spawnAdd: already scaled), else null (the default). */
export function placeAdds(world, D, Z, scale) {
  if (!heroCurve(D, Z)) return null;
  return (monster, level, at, o) => spawnDeep(world, D, monster, level, at, { ...o, hpK: scale.hp, dmgK: scale.dmg });
}

/** Monsters' health and damage for a party of n heroes (1 → exactly 1: solo play is unchanged). */
export function partyScale(D, n = 1) {
  const P = D.world.party || {}, k = Math.max(0, Math.min((P.max ?? 4) - 1, Math.round(n || 1) - 1));
  return { hp: 1 + (P.hpPerPlayer ?? 0.7) * k, dmg: 1 + (P.dmgPerPlayer ?? 0.15) * k };
}

/** n standing spots round `at` (the first one is `at` itself): a party arrives side by side, never inside each other. */
export function arrivalSpots(walk, at, n = 1, facing = 0) {
  const out = [{ x: at.x, z: at.z }];
  const rx = Math.cos(facing), rz = -Math.sin(facing);         // the arrival's own right-hand side
  const offs = [[1.6, 0], [-1.6, 0], [0, -1.6], [1.6, -1.6], [-1.6, -1.6]];
  for (let i = 1; i < n; i++) {
    const [a, b] = offs[(i - 1) % offs.length];
    const fx = Math.sin(facing), fz = Math.cos(facing);
    const p = walk.standAt(at.x + rx * a + fx * b, at.z + rz * a + fz * b);
    out.push({ x: p.x, z: p.z });
  }
  return out;
}

// ------------------------------------------------------------------ a dungeon
export function simDungeon(D, purposes, { zone = 'mill-fields', n = 0, seed = 1, depth = null } = {}) {
  // a depth of the endless deep (round D8, js/rules/deep.js): the same generator, a template per floor, levels and shares
  // from depthScale with no ceiling, the depth's modifiers (same seed + depth = the same place on every page and the room)
  const deep = depth ? depthScale(D, depth) : null;
  const row = deep ? deepRow(D, deep.depth, seed) : dungeonOf(D, zone, n);
  const Z = deep ? { id: 'deep', name: D.world.endless.name } : placeOf(D, zone);
  const made = makeDungeon(D, { buildDungeon, validateDungeon, purposes }, row.template, { seed, levels: row.levels, floors: row.floors, rooms: row.rooms, bossStep: D.world.bossStep, actBoss: !!row.actBoss, mix: row.mix || null });
  if (deep) made.plan.name = `${D.world.endless.name}, depth ${deep.depth}`;
  const Dg = buildKitDungeon(compactPlan(made.plan));
  const walk = Dg.walk;
  const main = Dg.plan.entrances.find(e => !e.collapsed) || Dg.plan.entrances[0];
  const arrive = walk.standAt(main.at[0] + Math.sin(main.facing || 0) * 6, main.at[1] + Math.cos(main.facing || 0) * 6);
  const firstZone = !deep && (Z?.index ?? 0) === 0;
  // (round D15) the first town's own cellar: the forgiving one (world.json firstCellar, spawns.js)
  const firstDungeon = !deep && zone === D.world.acts[0].hub.id && n === 0;
  const sees = (p, q) => lineOfSight(walk, p, q);
  return {
    kind: 'dungeon', made, row, Z, Dg, walk, main, arrive: { x: arrive.x, z: arrive.z }, facing: (main.facing || 0), firstZone, firstDungeon, deep, sees, mods: deep ? modifiersOf(D, deep.depth) : [],
    // (round D16: straight there only when a hero's WIDTH of floor is clear — the sight line alone passed a door's corner and the
    // hero walked into the jamb for good, 23 m from the way out with the arrow pointing at it)
    towards(u, p) {
      const dx = p.x - u.x, dz = p.z - u.z, l = Math.hypot(dx, dz) || 1, ox = -dz / l * 0.55, oz = dx / l * 0.55;
      if (sees(u, p) && sees({ x: u.x + ox, z: u.z + oz }, { x: p.x + ox, z: p.z + oz }) && sees({ x: u.x - ox, z: u.z - oz }, { x: p.x - ox, z: p.z - oz })) return p;
      const f = Dg.pather.flowTo(p);
      return (f && Dg.pather.nextStep(f, u)) || p;
    },
  };
}

/** The dungeon's monsters (spawns.js: nobody at or in sight of the way in, elites capped over a new hero, packScale shares;
 *  × partyScale for a party). Monsters see and path round walls (Oathwild's dungeonAI). */
export function populateDungeon(world, D, S, { heroLevel = 1, party = 1 } = {}) {
  Object.assign(world, dungeonAI({ dungeon: S.Dg }));
  world.walkable = (x, z) => S.walk.walkable(x, z);
  const PK = partyScale(D, party);
  let bossId = null, monsters = 0;
  const K = S.deep ? modsTotal(S.mods) : null;
  for (const sp of planSpawns(D, S.Dg.encounters.packs, { arrive: S.arrive, heroLevel, firstZone: S.firstZone, firstDungeon: S.firstDungeon, sees: S.sees, deep: S.deep })) {
    const { pack: pk, member: m } = sp;
    const p = S.walk.standAt(m.at[0], m.at[1]);
    if (S.deep) {
      // a depth (round D8): no boss waits in the plan's boss room — the guardian rises when the bar is full (deep.js)
      if (sp.rank === 'boss') continue;
      const elite = sp.rank === 'champion';
      const u = spawnDeep(world, D, m.monster, sp.level, [p.x, p.z], { rank: sp.rank, camp: pk.id, home: pk.home, hpK: sp.hpK * PK.hp * K.hp * (elite ? K.eliteHp : 1), dmgK: sp.dmgK * PK.dmg * K.dmg });
      if (!u) continue;
      if (m.name) { u.name = m.name; u.dmNamed = true; }
      u.facing = m.facing || 0;
      monsters++;
      continue;
    }
    const u = spawnPlaced(world, D, S.Z, m.monster, sp.level, [p.x, p.z], { rank: sp.rank, camp: pk.id, home: pk.home });   // (limitReach: notices and shoots only from about what the screen shows, owner 2026-12-06)
    if (!u) continue;
    if (m.name) u.name = m.name;
    u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * sp.hpK * PK.hp)); u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * sp.dmgK * PK.dmg)));
    u.facing = m.facing || 0;
    if (pk.kind === 'boss' && m.rank === 'boss') bossId = u.id;
    monsters++;
  }
  return { bossId, monsters, named: new Map() };
}

// ------------------------------------------------------------------ an outdoor zone (the Mill Fields, Rookwood, …)
export function simFields(D, { fields, styles }, { zone = 'mill-fields', worldSeed = 1, open = {}, arrive = 'town' } = {}) {
  // the same fields every visit for this hero (their world seed); the packs come back each visit
  const seed = ((worldSeed || 1) * 31 + 7) >>> 0;
  const F = planFields(fields, D, zone, seed, styles, { open });
  const walk = createTownWalk({ bounds: F.walkBounds, boxes: F.layout.boxes, circles: [...F.biome.colliders, ...F.wood.colliders], groundAt: F.groundAt, water: F.wet, decks: F.layout.bridges });
  const where = F.arrive[arrive] || F.arrive.town;
  const st = walk.standAt(where.at[0], where.at[1]);
  const Z = zoneOf(D, zone);
  return { kind: 'fields', zone, F, walk, where, st, Z, seed, arrive: { x: st.x, z: st.z }, facing: where.facing || 0, sees: (p, q) => walk.sees(p, q), towards: (u, p) => walk.towards(u, p) };
}

/** The packs along the road (spawns.js; × partyScale for a party). Named elites go into `named` (unit id → name). */
export function populateFields(world, D, S, { heroLevel = 1, party = 1, named = new Map() } = {}) {
  const walk = S.walk;
  world.walkable = (x, z) => walk.walkable(x, z);
  world.sight = (m, t, r) => Math.hypot(t.x - m.x, t.z - m.z) <= r && walk.sees(m, t);
  world.steer = (u, p) => walk.towards(u, p);
  const PK = partyScale(D, party);
  let monsters = 0;
  const at = { x: S.st.x, z: S.st.z };
  for (const sp of planSpawns(D, S.F.packs, { arrive: at, heroLevel, firstZone: (S.Z?.index ?? 0) === 0, sees: (p, q2) => walk.sees(p, q2) })) {
    const { pack: pk, member: m } = sp;
    const p = walk.standAt(m.at[0], m.at[1]);
    const u = spawnPlaced(world, D, S.Z, m.monster, sp.level, [p.x, p.z], { rank: sp.rank, camp: pk.id, home: pk.home });
    if (!u) continue;
    if (m.name) { u.name = m.name; u.dmNamed = true; named.set(u.id, m.name); }       // (round D5: its fall is noted on the hero — the next zone, a quest)
    u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * sp.hpK * PK.hp)); u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * sp.dmgK * PK.dmg)));
    u.facing = Math.atan2(at.x - p.x, at.z - p.z);
    monsters++;
  }
  return { bossId: null, monsters, named };
}

// ------------------------------------------------------------------ a town (Millbridge; round D9 Stonecross: `town` = its id)
export function simTown(TOWN, styles, { worldSeed = 1, arrive = 'new', town = 'millbridge' } = {}) {
  const seed = worldSeed || 1;
  const plan = planTown(TOWN, seed, styles, { id: TOWN[town] ? town : 'millbridge' });
  const walk = createTownWalk({ bounds: plan.walkBounds, boxes: plan.layout.boxes, circles: plan.biome.colliders, groundAt: plan.groundAt, water: plan.wet, decks: plan.layout.bridges });
  const where = plan.arrive[arrive] || plan.arrive.new;
  const st = walk.standAt(where.at[0], where.at[1]);
  return { kind: 'town', town: plan.id, plan, walk, where, st, seed, arrive: { x: st.x, z: st.z }, facing: where.facing || 0, sees: (p, q) => walk.sees(p, q), towards: (u, p) => walk.towards(u, p) };
}
