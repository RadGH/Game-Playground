// Far Wilds — fights in Oathwild's own sim, no page (game-standards §13.4, lessons 81): a hero of every class at a
// level, wearing gear rolled at that level from the game's own loot (what a player of that level has found), against
// 1, 2 and 3 monsters of that level from the ring a hero of that level walks in. The bot plays the three buttons the
// way the page does: swings, the finisher on every third swing, the quick spell on cooldown, the big spell now and
// then, a dodge out of some wind-ups (an average player, not a perfect one). The tuning goal (data/tuning.json numbers
// are what they are; this checks the FEEL): one same-level monster is a sure win, two is a real fight, three is dangerous.
//   node prototypes/farwilds/tools/sim-fights.mjs [--levels 1,10,25,50] [--classes warrior,mage] [--runs 4]
import { bootFarWilds } from '../js/rules/boot.js';
import { createHero, gainXp, loadoutOf } from '../js/rules/hero.js';
import { ringAt, levelAt } from '../js/rules/bands.js';
import { spawnScaled } from '../js/rules/scale.js';
import { rollLoot, wearable } from '../js/rules/loot.js';
import { createWorld, addPlayer, step, castRefusal } from '../../oathwild/js/rules/combat.js';
import { classIds } from '../../oathwild/js/rules/classes.js';
import { xpToReach } from '../../oathwild/js/rules/levels.js';
import { makeRng } from '../../oathwild/js/rules/farhold.js';
import { equip, slotFor } from '../../oathwild/js/game/gear.js';
import { letWalk, manaBack } from '../js/rules/casting.js';
import { sheetOf } from '../../oathwild/js/rules/sheet.js';

/** The distance where monsters are `level` (the ring a hero of that level fights in). */
export function distanceFor(T, level) { return T.safeRadius + (level - 1) * T.metresPerLevel + T.metresPerLevel / 2; }

/** A hero of `cls` at `level` in gear found at that level (each slot: the first wearable piece of a few drops). */
export function heroAt(rules, D, cls, level, seed = 1) {
  const rng = makeRng(seed * 31 + level);
  const char = createHero(rules, D, { cls, name: 'Sim' }, rng);
  if (level > 1) gainXp(rules, char, xpToReach(rules, level) - char.xp);
  if (level > 1) {
    const score = it => sheetOf(rules, { ...char, gear: { ...char.gear, [slotFor(it, char)]: it } }).maxHp + sheetOf(rules, { ...char, gear: { ...char.gear, [slotFor(it, char)]: it } }).melee?.[1] * 3;
    for (let k = 0; k < 60; k++) {
      const r = rollLoot(rules, char, { level: Math.max(1, level - 1), table: 'humanoid', rng, steer: 1 });
      for (const it of r.items) {
        if (!wearable(rules, char, it)) continue;
        const slot = slotFor(it, char);
        if (slot === 'weapon' && char.gear.weapon && it.weaponCategory !== char.gear.weapon.weaponCategory) continue;   // keep the class's kind of weapon
        const cur = char.gear[slot];
        if (cur && score(cur) >= score(it)) continue;
        char.bag.push(it); equip(rules, char, it.id, slot);
      }
    }
    char.bag = [];
  }
  return char;
}

/** One fight: the hero against `n` monsters of the ring at that level. → { won, seconds, hpLeft } */
export function fight(rules, D, cls, level, n, { seed = 1, monster = null } = {}) {
  const T = D.T, d = distanceFor(T, level), ring = ringAt(D, d), L = loadoutOf(D, cls);
  const char = heroAt(rules, D, cls, level, seed);
  const world = createWorld(rules, { seed: seed * 7 + n });
  const hero = addPlayer(world, char, { at: [0, 0] });
  const rng = makeRng(seed * 13 + n);
  const kinds = monster ? [monster] : ring.roster.filter(e => !e.with).map(e => e.monster);
  const foes = [];
  for (let i = 0; i < n; i++) { const id = kinds[Math.floor(rng() * kinds.length)]; const a = i * 2.1; const u = spawnScaled(world, T, id, levelAt(T, d), [Math.cos(a) * 9, Math.sin(a) * 9]); if (u) foes.push(u); }
  let t = 0, swings = 0, lastHold = -99; const stat = { casts: 0, low: 1 };
  const ranged = char.gear.weapon?.ranged || char.gear.weapon?.weaponCategory === 'magic';
  while (t < 120) {
    const alive = foes.filter(f => f.alive && world.units.has(f.id));
    if (!alive.length) return { won: true, seconds: t, hpLeft: hero.hp / hero.maxHp, ...stat };
    if (!hero.alive || hero.downed) return { won: false, seconds: t, hpLeft: 0 };
    const f = alive.sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z))[0];
    const dx = f.x - hero.x, dz = f.z - hero.z, dist = Math.hypot(dx, dz) || 1;
    const inp = { aim: { origin: [hero.x, 1.4, hero.z], dir: [dx / dist, 0, dz / dist] }, attack: true };
    const want = ranged ? 9 : 1.8;
    if (dist > want) inp.move = { x: dx / dist, z: dz / dist };
    const at = [f.x, 0, f.z];
    if (swings >= 2 && !castRefusal(world, hero, L.finisher)) { inp.cast = { spell: L.finisher, at }; swings = 0; }
    else if (!castRefusal(world, hero, L.tap)) inp.cast = { spell: L.tap, at };
    else if (t - lastHold > 8 && !castRefusal(world, hero, L.hold)) { inp.cast = { spell: L.hold, at }; lastHold = t; }
    // an average player rolls out of about a third of the wind-ups aimed at them
    if (alive.some(m => m.windup && m.windup.target === hero.id) && rng() < 0.35 / 6) inp.dodge = true;
    const before = hero.swingAt;
    letWalk(D, hero);
    const spells = inp.cast ? 1 : 0; if (spells) stat.casts++;
    manaBack(D, hero, step(world, 0.05, { [hero.id]: inp }));
    stat.low = Math.min(stat.low, hero.mp / Math.max(1, hero.maxMp));
    if (hero.swingAt !== before) swings++;
    t += 0.05;
  }
  return { won: false, seconds: t, hpLeft: hero.hp / hero.maxHp, timeout: true };
}

export function table(rules, D, { levels = [1, 10, 25, 50], classes = null, runs = 3, packs = [1, 2, 3] } = {}) {
  const out = [];
  for (const cls of classes || classIds(rules)) for (const level of levels) {
    const row = { cls, level };
    for (const n of packs) {
      const r = Array.from({ length: runs }, (_, i) => fight(rules, D, cls, level, n, { seed: i + 1 }));
      row[`v${n}`] = { win: r.filter(x => x.won).length / runs, seconds: Math.round(r.reduce((s, x) => s + x.seconds, 0) / runs), hpLeft: Math.round(r.reduce((s, x) => s + x.hpLeft, 0) / runs * 100) };
    }
    out.push(row);
  }
  return out;
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('sim-fights.mjs')) {
  const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
  const { rules, D } = await bootFarWilds({ seed: 5 });
  const levels = opt('levels', '1,10,25,50').split(',').map(Number);
  const classes = opt('classes', null)?.split(',') || null;
  const rows = table(rules, D, { levels, classes, runs: Number(opt('runs', 3)) });
  for (const r of rows) console.log(`${r.cls.padEnd(14)} L${String(r.level).padEnd(3)} 1v1 ${pct(r.v1)}  1v2 ${pct(r.v2)}  1v3 ${pct(r.v3)}`);
  const by = n => rows.reduce((s, r) => s + r[`v${n}`].win, 0) / rows.length;
  console.log(`win share: 1v1 ${Math.round(by(1) * 100)}%  1v2 ${Math.round(by(2) * 100)}%  1v3 ${Math.round(by(3) * 100)}%`);
}
function pct(v) { return `${String(Math.round(v.win * 100)).padStart(3)}% ${String(v.seconds).padStart(3)}s hp${String(v.hpLeft).padStart(3)}%`; }
