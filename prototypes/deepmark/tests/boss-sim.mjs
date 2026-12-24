// Deepmark round D7 — the boss balance sim (game-standards §13.4: balance with a sim per class). Every dungeon boss of
// act 1 — the Rook Caves' troll, the Drowned Hold's Sir Corvin, the Old Pass Mine's Quarry King and Lord Hadric in the
// Broken Keep — is fought by a hero of every class at the level a player reaches him (`hero`) in the gear a player has by
// then: a magic piece the class wants in every open slot, made at the hero's level (Deepmark's own maker: tiers and
// +skills), skill points spent like a player (the starter first, a point in each skill as it opens), attribute points on
// the class's main attributes.
//
// The fight is the game's own: the dungeon is generated (js/rules/sim-place.js simDungeon, same seed = same dungeon),
// the boss and his escort are spawned as the game spawns them (js/rules/spawns.js planSpawns: packScale shares, levels),
// his designed fight runs beside Oathwild's sim (js/rules/bossfight.js: phases, specials with their warning shapes,
// adds), and the hero is Oathwild's own bot (js/rules/hero-ai.js botInput): it closes to its reach, casts every ranked
// skill it knows (heals when hurt), drinks the flask under 40 %, and rolls out of `dodge` of the marked specials (0.6:
// a player who sees most warnings, not all). Open ground: no walls (the boss room is open in the game too).
//
// Reports per boss and class: wins of N fights, time to kill (s), deaths (fights lost), flask sips, health left.
//   node prototypes/deepmark/tests/boss-sim.mjs [fights=6] [--boss mire_lord] [--dodge 0.6] [--act first|2|2b|3|3b|all]   (boss-sim.test.mjs holds the bounds)
import { readFileSync } from 'node:fs';
import { bootDeepmark } from '../js/rules/boot.js';
import { createHero, gainXp, CLASS_ORDER } from '../js/rules/hero.js';
import { rankUp, starterOf, pointsLeft, allSkills, isPassive, skillSpot, autoSpend } from '../js/rules/ranks.js';
import { simDungeon, spawnPlaced, placeAdds } from '../js/rules/sim-place.js';
import { planSpawns, limitReach } from '../js/rules/spawns.js';
import { runBossFight } from '../js/rules/bossfight.js';
import { basesBySlot, goodBases, makePiece, fitsHero, wantsBase } from '../js/rules/shop.js';
import { createWorld, addPlayer, spawnMonster, step, castRefusal } from '../../oathwild/js/rules/combat.js';
import { castRow, classDef } from '../../oathwild/js/rules/classes.js';
import { attrPointsLeft, spendAttrPoint } from '../../oathwild/js/rules/attributes.js';
import { botInput } from '../../oathwild/js/rules/hero-ai.js';
import { equip } from '../../oathwild/js/game/gear.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';

const purposes = JSON.parse(readFileSync(new URL('../../../dungeonkit/data/purposes.json', import.meta.url), 'utf8'));

/** The bosses of act 1 and the hero level a player meets each at (one under the boss's dungeon's deepest floor + its step). */
export const BOSSES = [
  { id: 'rootcaves', zone: 'rookwood', hero: 6, name: 'The Rook Caves' },
  { id: 'mirehold', zone: 'bleakmoor', hero: 7, name: 'The Drowned Hold' },
  { id: 'cragdeep', zone: 'cragpass', hero: 8, name: 'The Old Pass Mine' },
  { id: 'brokenkeep', zone: 'broken-keep', hero: 10, name: 'The Broken Keep' },
];
/** Round D16: the two bosses before the Rook Caves that no sim had fought — the granary cellar's master (the game's first boss,
 *  met about level 3) and the barrow's Sexton (about 4). `--act first`. */
export const BOSSES_FIRST = [
  { id: 'cellar', zone: 'millbridge', hero: 3, name: 'The granary cellar' },
  { id: 'barrow', zone: 'mill-fields', hero: 4, name: 'The barrow' },
];
/** Round D9: act 2's first half — the Duskwater's three dungeon bosses (the Drowned Abbey's abbot is the act's middle boss). */
export const BOSSES_ACT2 = [
  { id: 'sunkenchapel', zone: 'reedwater', hero: 13, name: 'The Sunken Chapel' },
  { id: 'rothollow', zone: 'mirewood', hero: 14, name: 'The Rotting Hollow' },
  { id: 'drownedabbey', zone: 'greymere', hero: 15, name: 'The Drowned Abbey' },
];
/** Round D10: act 2's second half — the wreckers' captain and the act boss, Morrowmaw (met at 20, two under him, as Lord Hadric at 10). */
export const BOSSES_ACT2B = [
  { id: 'saltcaves', zone: 'saltreach', hero: 18, name: "The Wreckers' Caves" },
  { id: 'wyrmdeep', zone: 'duskmouth', hero: 20, name: 'The Sunken Cathedral' },
];

/** Round D11: act 3's first half — the High Barrens' three dungeon bosses (the Shardbound Colossus is the act's middle boss). */
export const BOSSES_ACT3 = [
  { id: 'dusttombs', zone: 'windscour', hero: 23, name: "The Dust Kings' Tombs" },
  { id: 'rimehalls', zone: 'rimewood', hero: 24, name: 'The Rime Halls' },
  { id: 'glassvault', zone: 'glassbarrens', hero: 25, name: 'The Glassfall Vault' },
];
/** Round D12: act 3's second half — the Ashmark warchief and the act boss, Ordrun the Star-Called (met at the cap, 30, two under him). */
export const BOSSES_ACT3B = [
  { id: 'stoneroot', zone: 'stonewood', hero: 28, name: 'The Stoneroot Deep' },
  { id: 'crownfire', zone: 'cinderscar', hero: 30, name: 'The Crownfire Deep' },
];

/** A hero of `cls` at `level` as a player has them by then (see the top of this file). */
export function expectedHero(rules, D, cls, level, seed = 1, { gearLevel = level, rarity = 'magic', reqIlvl = null, attrs = 'player' } = {}) {
  const rng = makeRng(seed * 977 + level);
  const char = createHero(rules, D, { cls, name: 'Sim' }, rng);
  // attribute points (round D8b): a player alternates the class's main attribute and Constitution — health is mostly
  // Constitution (about 45 health a point at level 30), and a mage, rogue or bard starts with none of its own; the old sim
  // put every point into the main attribute (attrs 'main'), which left those classes at a quarter of a player's health
  char.dm.attrsByHand = attrs === 'main' ? false : true;
  gainXp(rules, D, char, xpToReach(rules, level) - (char.xp || 0));
  if (attrs !== 'main') {
    const prim = (classDef(rules, char.dm.cls)?.primary || ['str']).filter(k => k !== 'con');
    for (let i = 0; i < 60 && attrPointsLeft(rules, char) > 0; i++) {
      const k = i % 2 === 1 || !prim.length ? 'con' : prim[0];
      if (!spendAttrPoint(rules, char, k).ok && !spendAttrPoint(rules, char, k === 'con' ? prim[0] || 'str' : 'con').ok) break;
    }
  }
  // skill points: a point in every skill as it opens (tree order), the rest into the starter (what most players do)
  const cls0 = char.dm.cls, starter = starterOf(D, cls0);
  const actives = allSkills(D, cls0).filter(s => !isPassive(D, cls0, s)).sort((a, b) => (skillSpot(D, cls0, a).level - skillSpot(D, cls0, b).level));
  // (round D8b) and like a player, the ranked passives too: once the starter is at rank 8, every other point goes to a
  // passive (they raise every skill; the old sim never ranked one)
  const passives = allSkills(D, cls0).filter(s => isPassive(D, cls0, s)).sort((a, b) => (skillSpot(D, cls0, a).level - skillSpot(D, cls0, b).level));
  for (let g = 0; g < 80 && pointsLeft(D, char) > 0; g++) {
    const fresh = actives.find(s => !(char.dm.ranks[s] > 0) && rankUp(rules, D, char, s).ok);
    if (fresh) continue;
    if (attrs !== 'main' && (char.dm.ranks[starter] || 0) >= 8 && g % 2 === 0) {
      const low = [...passives].sort((a, b) => (char.dm.ranks[a] || 0) - (char.dm.ranks[b] || 0));
      if (low.some(s => rankUp(rules, D, char, s).ok)) continue;
    }
    if (!rankUp(rules, D, char, starter).ok && !actives.some(s => rankUp(rules, D, char, s).ok) && !passives.some(s => rankUp(rules, D, char, s).ok)) break;
  }
  // gear: a magic piece the class wants in every open slot, at the hero's level (round D8, the depths: `gearLevel` /
  // `rarity` for what a player has by a depth — its item level may pass the cap, asking at most `reqIlvl`)
  const by = basesBySlot(rules, D, gearLevel, level);
  const kindOf = key => rules.data.items.weaponBases[key]?.subtype || null, startKind = kindOf(char.gear.weapon?.baseKey);
  let n = 0;
  for (const [slot, list] of Object.entries(by)) {
    let use = goodBases(rules, D, char, list, Math.min(gearLevel, level + 2));
    // the weapon: the kind the class started with (a ranger keeps a bow, a mage a wand) — what a player looks for
    if (slot === 'weapon' && startKind && use.some(k => kindOf(k) === startKind)) use = use.filter(k => kindOf(k) === startKind);
    if (slot === 'offhand' && char.gear.offhand && !use.includes(char.gear.offhand.baseKey)) continue;
    for (let t = 0; t < 8 && use.length; t++) {
      const key = use[Math.floor(rng() * use.length)];
      const it = makePiece(rules, D, char, key, rarity, gearLevel, rng, `sim-${slot}-${n++}`);
      if (it && reqIlvl && it.ilvl > reqIlvl) it.reqIlvl = reqIlvl;
      if (!it || !fitsHero(rules, D, char, it) || !wantsBase(rules, D, char, it.baseKey)) continue;
      (char.bag ||= []).push(it);
      if (equip(rules, char, it.id, slot === 'ring2' ? 'ring2' : slot).ok) break;
      char.bag = char.bag.filter(x => x !== it);
    }
  }
  return char;
}

/** The boss pack of a generated dungeon, as the game spawns it: [{ monster, level, rank, hpK, dmgK, at:[x,z] }] round (0, 0). */
/** Round D16: a hero as a NEW player really is at the first boss — the starter kit, the points placed by the game (ranks.js autoSpend). */
export function starterHero(rules, D, cls, level, seed = 1) {
  const c = createHero(rules, D, { cls, name: 'New' }, makeRng(seed));
  if (level > 1) gainXp(rules, D, c, xpToReach(rules, level) - (c.xp || 0));
  autoSpend(rules, D, c);
  return c;
}
export function bossPack(D, b, seed) {
  const S = simDungeon(D, purposes, { zone: b.zone, n: 0, seed });
  const packs = S.Dg.encounters.packs.filter(p => p.kind === 'boss');
  const spawns = planSpawns(D, packs, { arrive: { x: 1e6, z: 1e6 }, heroLevel: b.hero, firstZone: false, sees: () => false, firstDungeon: !!S.firstDungeon });   // (round D16: the first cellar's own boss share)
  const home = packs[0].home;
  return { name: S.made.plan.name, Z: S.Z, members: spawns.map(s => ({ monster: s.member.monster, level: s.level, rank: s.rank, hpK: s.hpK, dmgK: s.dmgK, name: s.member.name || null, at: [s.member.at[0] - home[0], s.member.at[1] - home[1]] })) };
}

/**
 * The player's input: Oathwild's balance bot (dodges marked specials, walks out of pools, heals, drinks) — and for a
 * class that fights from range (its weapon shoots, or its first skill reaches 15 m or more) what a player of it does
 * and the bot does not: stand off, step back from a melee foe in its face, cast from there (never walks into reach
 * to swing a wand).
 */
export function playerInput(w, u, { dodge, ranged }) {
  const inp = botInput(w, u, { dodge: dodge > 0, dodgeSkill: dodge, keepIn: { x: 0, z: 0, r: 16 } });
  if (!ranged || inp.dodge || u.downed || !inp.target) return inp;
  if (w.zones.some(z => z.place?.hostile && Math.hypot(u.x - z.x, u.z - z.z) < z.radius + 0.5)) return inp;   // walking out of a pool
  if (u.casting || u.channel) return inp;
  let near = null, nd = 1e9;
  for (const m of w.units.values()) if (m.kind === 'monster' && m.alive && !m.ranged) { const d = Math.hypot(m.x - u.x, m.z - u.z); if (d < nd) { nd = d; near = m; } }
  const t = inp.target, d = Math.hypot(t.x - u.x, t.z - u.z);
  if (near && nd < (near.reach || 2.2) + 2.5) {
    let ax = (u.x - near.x) / (nd || 1), az = (u.z - near.z) / (nd || 1);
    if (Math.hypot(u.x + ax * 3, u.z + az * 3) > 17) { const tx = -az, tz = ax, k = Math.sign(tx * -u.x + tz * -u.z) || 1; ax = tx * k * 0.85 + ax * 0.15; az = tz * k * 0.85 + az * 0.15; }
    inp.move = { x: ax, z: az }; inp.attack = false;
    if (nd < (near.reach || 2.2) + 1.2 && !u.dash) { inp.dodge = true; inp.cast = null; return inp; }   // a roll out of its reach (the stamina bar says when)
    if (inp.cast && !(castRow(w.rules, u.char, inp.cast.spell)?.cast > 0)) return inp;   // an instant one still goes
    // (round D8b) backing off, a player fires what needs no casting time: a nova round them, a blast, a blink — the old sim
    // cast nothing while a blade was near, so a mage spent whole fights walking backwards
    const inst = (u.char.bar || []).map(id => castRow(w.rules, u.char, id)).filter(r => r?.mult && !(r.cast > 0) && !castRefusal(w, u, r.id) && ((r.radius && nd <= r.radius) || (r.range && nd <= r.range) || (!r.radius && !r.range && nd <= (near.reach || 2.2) + 3)))
      .sort((a, b) => (b.mult || 0) - (a.mult || 0));
    inp.cast = inst[0] ? { spell: inst[0].id, at: [near.x, 0, near.z], held: false } : null;
    return inp;
  }
  inp.move = d > 12 ? { x: (t.x - u.x) / d, z: (t.z - u.z) / d } : null;
  if (!inp.cast) {
    // the bot holds a long cast back while a blade is near; a player at range casts
    const ready = (u.char.bar || []).map(id => castRow(w.rules, u.char, id)).filter(r => r?.mult && (r.range || r.reach || r.radius || 6) + 1 >= d && !castRefusal(w, u, r.id)).sort((a, b) => (b.cooldown || 0) - (a.cooldown || 0));
    if (ready[0]) inp.cast = { spell: ready[0].id, at: [t.x, 0, t.z], held: true };
  }
  return inp;
}
const fromRange = (rules, char, u) => !u.form && (!!u.sheet.holdsRanged || (castRow(rules, char, char.bar?.[0])?.range || 0) >= 25);   // (a bow, or a long-range first skill: the mage's bolt; a cleric's or a druid's staff fights close, as the bot does)

export function fightBoss(rules, D, b, cls, { seed = 1, dodge = 0.6, pack = null, limit = 300, char: given = null } = {}) {
  const char = given || expectedHero(rules, D, cls, b.hero, seed);   // (round D16: `char` — a hero as he really is, e.g. still in the starter kit)
  const P = pack || bossPack(D, b, seed);
  const w = createWorld(rules, { seed: seed * 7919 });
  const u = addPlayer(w, char, { at: [0, -16] });
  let bossId = null;
  for (const m of P.members) {
    const f = spawnPlaced(w, D, P.Z, m.monster, m.level, m.at, { rank: m.rank, camp: 'boss', home: [0, 0] });   // (round D9: act 2's curve)
    if (!f) continue;
    if (m.name) f.name = m.name;
    f.maxHp = f.hp = Math.max(1, Math.round(f.maxHp * m.hpK)); f.dmg = f.dmg.map(v => Math.max(1, Math.round(v * m.dmgK)));
    if (m.rank === 'boss') bossId = f.id;
  }
  const boss = w.units.get(bossId);
  const fight = runBossFight({ world: w, rules, D, walk: { standAt: (x, z) => ({ x, z }) }, bossId, heroes: () => [u], scale: D.world.packScale.normal, spawnAdd: placeAdds(w, D, P.Z, D.world.packScale.normal) });
  const sips0 = u.potion?.left ?? 0, maxHp = boss.maxHp, ranged = fromRange(rules, char, u);
  let t = 0, seen = null; const taken = {};
  while (t < limit && !u.downed && boss.alive && boss.hp > 0) {
    if (seen == null && (boss.threat?.size > 0 || boss.hp < maxHp)) seen = t;
    const inp = playerInput(w, u, { dodge, ranged });
    const evs = step(w, 0.05, { [u.id]: inp }) || [];
    for (const e of evs) if (e.t === 'hit' && e.to === u.id) { const m = w.units.get(e.from); const k = `${m?.defId || 'zone'}${m?.rank === 'boss' ? '' : ''}${e.ek || m?.windup?.special ? ' (special)' : ''}`; taken[k] = (taken[k] || 0) + (e.amount || 0); }
    fight?.tick();
    t += 0.05;
  }
  const won = !u.downed && !(boss.alive && boss.hp > 0);
  return {
    cls, boss: boss.defId, bossName: boss.name, bossLevel: boss.level, bossHp: maxHp, heroLevel: char.level,
    won, ttk: won ? Math.round((t - (seen ?? 0)) * 10) / 10 : null, died: !!u.downed, timeout: !won && !u.downed,
    sips: sips0 - (u.potion?.left ?? 0), hpLeft: won ? Math.round(Math.max(0, u.hp) / u.maxHp * 100) : 0,
    bossLeft: Math.round(Math.max(0, boss.hp) / maxHp * 100), phase: fight?.state().phase ?? 1, heroHp: u.maxHp,
    taken: Object.fromEntries(Object.entries(taken).map(([k, v]) => [k, Math.round(v)]).sort((a, b) => b[1] - a[1])),
  };
}

/** Every boss × every class, `fights` seeds each (a new dungeon, a new hero roll, new gear each seed). */
export async function runBossSim({ fights = 6, only = null, dodge = 0.6, classes = CLASS_ORDER, tune = null, booted = null, act = 1 } = {}) {
  const { rules, D } = booted || await bootDeepmark({ seed: 7 });
  if (tune) D.bosses.tune = { ...(D.bosses.tune || {}), ...tune };     // (trying numbers before they go into data/bosses.json)
  const out = [];
  for (const b of act === 'first' ? BOSSES_FIRST : act === 2 ? BOSSES_ACT2 : act === '2b' ? BOSSES_ACT2B : act === 3 || act === '3' ? BOSSES_ACT3 : act === '3b' ? BOSSES_ACT3B : act === 'all' ? [...BOSSES, ...BOSSES_ACT2, ...BOSSES_ACT2B, ...BOSSES_ACT3, ...BOSSES_ACT3B] : BOSSES) {
    if (only && b.id !== only && b.zone !== only) continue;
    const packs = Array.from({ length: fights }, (_, i) => bossPack(D, b, 11 + i * 53));
    for (const cls of classes) {
      const runs = packs.map((pk, i) => fightBoss(rules, D, b, cls, { seed: i + 1, dodge, pack: pk }));
      const wins = runs.filter(r => r.won), avg = (a, k) => (a.length ? Math.round(a.reduce((s, r) => s + r[k], 0) / a.length * 10) / 10 : null);
      out.push({ dungeon: b.id, boss: runs[0].bossName, bossLevel: runs[0].bossLevel, bossHp: runs[0].bossHp, hero: b.hero, cls, won: wins.length, of: runs.length, deaths: runs.filter(r => r.died).length, timeouts: runs.filter(r => r.timeout).length, ttk: avg(wins, 'ttk'), sips: avg(runs, 'sips'), hpLeft: avg(wins, 'hpLeft'), bossLeft: avg(runs.filter(r => !r.won), 'bossLeft') });
    }
  }
  return out;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/').replace(/^\//, '')}`) {
  const a = process.argv.slice(2), opt = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const r = await runBossSim({ fights: Number(a.find(x => /^\d+$/.test(x))) || 6, only: opt('--boss'), dodge: opt('--dodge') != null ? Number(opt('--dodge')) : 0.6, act: ['all', '2b', '3', '3b', 'first'].includes(opt('--act')) ? opt('--act') : opt('--boss') && BOSSES_ACT3B.some(b => b.id === opt('--boss') || b.zone === opt('--boss')) ? '3b' : opt('--boss') && BOSSES_ACT3.some(b => b.id === opt('--boss') || b.zone === opt('--boss')) ? '3' : opt('--boss') && BOSSES_ACT2B.some(b => b.id === opt('--boss') || b.zone === opt('--boss')) ? '2b' : Number(opt('--act') || (opt('--boss') && BOSSES_ACT2.some(b => b.id === opt('--boss') || b.zone === opt('--boss')) ? 2 : 1)) });
  let last = '';
  for (const v of r) {
    if (v.dungeon !== last) { console.log(`\n${v.boss} (level ${v.bossLevel}, ${v.bossHp} health) — heroes at level ${v.hero}`); last = v.dungeon; }
    console.log(' ', v.cls.padEnd(8), `won ${v.won}/${v.of}`.padEnd(9), `deaths ${v.deaths}`.padEnd(9), `time to kill ${v.ttk ?? '-'} s`.padEnd(20), `sips ${v.sips}`.padEnd(9), `health left ${v.hpLeft ?? '-'}%`.padEnd(17), v.won < v.of ? `boss left at ${v.bossLeft}% when lost` : '');
  }
}
