// Deepmark round D10 — is the Sunken Herald's dirge ring fair to a mage? (lead: "herald dirge ring vs the mage"; lessons 39
// / 92: a marked blow must be seen, dodgeable and never a one-shot). Fights the herald with the deep-sim hero at a few depths
// and records every dirge: its mark (inner / outer radius, wind-up), where the hero stood when it was marked and when it
// landed, whether it hit, and the hit as a share of the hero's full health.
//   node prototypes/deepmark/tests/dirge-sim.mjs [--cls mage] [--depths 21,30,40] [--fights 4] [--dodge 0.6]
import { bootDeepmark } from '../js/rules/boot.js';
import { depthScale, spawnGuardian, addSpawner, modifiersOf } from '../js/rules/deep.js';
import { runBossFight } from '../js/rules/bossfight.js';
import { createWorld, addPlayer, step } from '../../oathwild/js/rules/combat.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
import { playerInput } from './boss-sim.mjs';
import { depthHero } from './deep-sim.mjs';

/** One herald fight: → { won, seconds, dirges: [{ hit, share, from, to, inner, radius, windup }] , worst } */
export function dirgeFight(rules, D, depth, cls, { seed = 1, dodge = 0.6, limit = 300 } = {}) {
  const char = depthHero(rules, D, cls, depth, seed);
  const S = { deep: depthScale(D, depth), mods: modifiersOf(D, depth), walk: { walkable: () => true, standAt: (x, z) => ({ x, z }) }, sees: () => true };
  const w = createWorld(rules, { seed: seed * 7919 });
  const u = addPlayer(w, char, { at: [0, -14] });
  const g = spawnGuardian(w, D, S, { x: 0, z: -14 }, { seed: 100 + seed, id: 'deep_herald' });
  const F = runBossFight({ world: w, rules, D, walk: S.walk, bossId: g.id, heroes: () => [u], spawnAdd: addSpawner(w, D, S) });
  const ranged = !u.form && (!!u.sheet.holdsRanged || (castRow(rules, char, char.bar?.[0])?.range || 0) >= 25);
  const dirges = [];
  let cur = null, t = 0, prevW = null;
  const taken = {};
  while (t < limit && !u.downed && g.alive && g.hp > 0) {
    const evs = step(w, 0.05, { [u.id]: playerInput(w, u, { dodge, ranged }) }) || [];
    F?.tick();
    // every blow on the hero by where it came from (the herald's plain blows, each special by name, its pools, the adds)
    const landed = prevW && g.windup !== prevW && prevW.sp ? prevW.sp.id : null;
    for (const e of evs) if (e.t === 'hit' && e.to === u.id) {
      const k = e.from !== g.id ? (w.units.get(e.from)?.defId || 'pool / other') : e.spell ? e.spell : landed && landed !== 'poison_pool' ? landed : (w.zones.some(z => z.owner === g.id && Math.hypot(u.x - z.x, u.z - z.z) < z.radius + 0.6) ? 'poison_pool' : 'plain blow');
      taken[k] = (taken[k] || 0) + e.amount / u.maxHp;
    }
    prevW = g.windup;
    if (cur && g.windup !== cur.w) {
      // the fill ended this step: a hit from the herald with no spell in this step is the ring landing
      const dmg = evs.filter(e => e.t === 'hit' && e.from === g.id && e.to === u.id && !e.spell).reduce((n, e) => n + e.amount, 0);
      dirges.push({ from: cur.from, to: +Math.hypot(u.x - g.x, u.z - g.z).toFixed(1), inner: cur.inner, radius: cur.radius, windup: cur.windup, hit: dmg > 0, share: +(dmg / u.maxHp).toFixed(2), hpBefore: +(cur.hp0 / u.maxHp).toFixed(2) });
      cur = null;
    }
    if (!cur && g.windup?.sp?.id === 'dirge') cur = { w: g.windup, from: +Math.hypot(u.x - g.x, u.z - g.z).toFixed(1), inner: g.windup.tg.inner, radius: g.windup.tg.radius, windup: +(g.windup.until - g.windup.started).toFixed(2), hp0: u.hp };
    t += 0.05;
  }
  return { won: !u.downed && !(g.alive && g.hp > 0), died: !!u.downed, seconds: +t.toFixed(1), maxHp: u.maxHp, dirges, taken };
}

if (process.argv[1]?.endsWith('dirge-sim.mjs')) {
  const a = process.argv.slice(2), opt = (k, d) => a.includes(k) ? a[a.indexOf(k) + 1] : d;
  const { rules, D } = await bootDeepmark({ seed: 7 });
  for (const cls of opt('--cls', 'mage').split(',')) for (const depth of opt('--depths', '21,30,40').split(',').map(Number)) {
    const runs = Array.from({ length: Number(opt('--fights', 4)) }, (_, i) => dirgeFight(rules, D, depth, cls, { seed: i + 1, dodge: Number(opt('--dodge', 0.6)) }));
    const all = runs.flatMap(r => r.dirges), hits = all.filter(d => d.hit);
    console.log(`${cls} depth ${depth}: won ${runs.filter(r => r.won).length}/${runs.length}, dirges ${all.length}, hit ${hits.length}, worst ${Math.max(0, ...hits.map(d => d.share || 0))} of full health; died ${runs.filter(r => r.died).length}; taken (x full health, all fights) ${JSON.stringify(Object.fromEntries(Object.entries(runs.reduce((o, r) => { for (const [k, v] of Object.entries(r.taken)) o[k] = (o[k] || 0) + v; return o; }, {})).map(([k, v]) => [k, +v.toFixed(2)])))}; sample ${JSON.stringify(all.slice(0, 4))}`);
  }
}
