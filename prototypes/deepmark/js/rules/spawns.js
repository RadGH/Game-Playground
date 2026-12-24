// Deepmark — who stands where when a hero arrives (reports #277 / #278 / #279, 2026-12-06: "enemies shouldn't be at
// spawn", "a level 3 elite right at the start"). Pure. Reads data/world.json spawnSafety + packScale.
//
//   planSpawns(D, packs, { arrive: {x,z}, heroLevel, firstZone, sees(p, q), deep }) → [{ pack, member, level, rank, hpK, dmgK }]
//     packs = the kit's packs (Oathwild kit.js kitPacks: { id, kind, home, members: [{ monster, at:[x,z], level, rank?, name? }] })
//     sees(p, q) = line of sight on the dungeon's grid (the page passes Oathwild's lineOfSight)
//   Rules: a member within clearMetres of the arrival, or within sightMetres AND in sight of it, is left out; in the act's
//   first zone an elite / named member is at most heroLevel + eliteOverHero (the boss keeps its level); every member gets
//   its packScale share of health and damage (× the endless depth's on top; a boss × its own data/bosses.json `tune`).
export const rankOf = m => (m.rank === 'boss' ? 'boss' : m.rank === 'rare' ? 'champion' : 'normal');

export function planSpawns(D, packs, { arrive, heroLevel = 1, firstZone = false, sees = () => true, deep = null, firstDungeon = false } = {}) {
  const S = D.world.spawnSafety, out = [];
  for (const pack of packs) for (const member of pack.members) {
    // (round D7, tests/boss-sim.mjs) the boss's guards stand at the deepest floor's level, not his: the boss's own level
    // less his step (data/bosses.json addLevel for a designed fight, else world.json bossStep)
    const lead = pack.kind === 'boss' && member.rank !== 'boss' ? pack.members.find(m => m.rank === 'boss') : null;
    const d = Math.hypot(member.at[0] - arrive.x, member.at[1] - arrive.z);
    if (d < S.clearMetres) continue;
    if (d < S.sightMetres && sees({ x: member.at[0], z: member.at[1] }, arrive)) continue;
    const rank = rankOf(member);
    let level = member.level;
    if (lead) level = Math.max(1, Math.min(level, lead.level + (D.bosses?.fights?.[lead.monster]?.addLevel ?? -(D.world.bossStep ?? 1))));
    if (firstZone && rank === 'champion') level = Math.min(level, heroLevel + S.eliteOverHero);
    // (round D15, tests/masher-sim.mjs) the very first cellar is forgiving: nobody but its boss and his guards stands more
    // than firstCellar.overHero levels over the hero who walks in (an elite: eliteOverHero), and all of them hit a little softer
    const FC = firstDungeon && rank !== 'boss' && !lead ? D.world.firstCellar : null;
    // (round D16) …and never as if the hero were over FC.heroCap: a hero who fell and came back a level or two up in the same
    // kit met a HARDER cellar each time (tests/masher-sim.mjs --level 4: ranger 2 of 12, rogue and bard 0)
    if (FC) level = Math.max(1, Math.min(level, Math.min(heroLevel, FC.heroCap ?? Infinity) + (rank === 'champion' ? FC.eliteOverHero : FC.overHero)));
    // (round D16) …and its master and his guards carry firstCellar.boss of their share: the game's FIRST boss had no tune of his
    // own (every later one has, data/bosses.json) and was the hardest fight of the act for a new hero (tests/boss-sim.mjs --first)
    const FB = firstDungeon && (rank === 'boss' || lead) ? D.world.firstCellar?.boss : null;
    const K = D.world.packScale?.[rank] || D.world.packScale?.normal || { hp: 1, dmg: 1 };
    // a dungeon boss's own weight (round D7, tests/boss-sim.mjs: every class wins at the expected level and gear)
    const B = rank === 'boss' ? bossTune(D, member.monster) : null;
    // (round D10) a zone's own pack weight (fields.json packs.weight, tests/act2-pack-sim.mjs): late act-2 zones were walkovers
    const Wt = pack.weight || null;
    out.push({ pack, member, level, rank, hpK: K.hp * (B?.hp ?? 1) * (deep?.hp ?? 1) * (Wt?.hp ?? 1) * (FC?.hp ?? 1) * (FB?.hp ?? 1), dmgK: K.dmg * (B?.dmg ?? 1) * (deep?.dmg ?? 1) * (Wt?.dmg ?? 1) * (FC?.dmg ?? 1) * (FB?.dmg ?? 1) });
  }
  return out;
}

/** A boss's own health and damage share on top of packScale.boss (data/bosses.json `tune`, set by tests/boss-sim.mjs), or null. */
export const bossTune = (D, monster) => D.bosses?.tune?.[monster] || null;

/** The monster grace after an arrival: true while monsters notice nobody (world time). */
export const inGrace = (D, world, arrivedAt) => world.t < arrivedAt + D.world.spawnSafety.graceSeconds;

/**
 * Within the screen (owner 2026-12-06: "I was killed by something either off screen or invisible"): a spawned monster
 * notices a hero at most world.json foeReach.noticeMetres away and shoots from at most foeReach.shotMetres (its own
 * `ranged` is copied first — Oathwild's monster rows are shared); its marked specials too: an aimed shot's line is at
 * most shotMetres + 2 long, a thrown pool lands at most shotMetres away (Oathwild's are 26 m and 20 m). Returns the unit.
 */
export function limitReach(D, u) {
  const R = D.world.foeReach;
  if (!R || !u) return u;
  if (u.aggroRange > R.noticeMetres) u.aggroRange = R.noticeMetres;
  if (u.ranged && u.ranged.range > R.shotMetres) u.ranged = { ...u.ranged, range: R.shotMetres };
  if (u.specials) u.specials = u.specials.map(sp => {
    if (sp.shape === 'line' && sp.shot && sp.length > R.shotMetres + 2) return { ...sp, length: R.shotMetres + 2 };
    if ((sp.shape === 'pool' || sp.shape === 'circle') && sp.range > R.shotMetres) return { ...sp, range: R.shotMetres };
    return sp;
  });
  return u;
}
