// Deepmark — a designed boss fight (round D5: act 1's lord in the Broken Keep), pure: the page runs it beside its own sim
// (js/client/bossfight.js draws the bar and says the words) and the co-op room server runs it beside the room's sim
// (js/net/room.js sends the same moments to every player). The blows are Oathwild's own: its sim winds up each marked
// special, draws the warning shape on the ground and lands it where the shape was (data/specials.json); this only changes
// WHICH specials the boss uses as its health falls (data/bosses.json phases), calls in its adds round it (never on a
// hero; at the boss's level + the fight's `addLevel`, round D7: the deepest floor's level), steps its speed and damage, pauses it for a
// breath while it shouts.
//
//   const F = runBossFight({ world, rules, D, walk, bossId, heroes: () => [units], scale, on, spawnAdd })   → null when no designed fight
//   spawnAdd(monster, level, at, opts) → a unit already scaled (round D8: a depth's guardian), else spawnMonster × scale
//   on = { start(fight), phase({ n, P, say }), bar({ name, hp, max, notches, phase, n, of }), over() }
//   F.tick()  after every sim step     F.state() → { phase, of, name, adds, seen, over }
import { spawnMonster } from '../../../oathwild/js/rules/combat.js';
import { fightOf, phaseIndex, phaseSpecials, addSpots } from './bosses.js';
import { limitReach } from './spawns.js';

/** A phase's words: one of its `says` picked by the boss's own name (round D8b: each depth's guardian, named anew, says
 *  its own), else its one `say`. */
export function sayOf(P, name = '') {
  if (!P.says?.length) return P.say;
  let h = 2166136261; for (const ch of String(name)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return P.says[h % P.says.length];
}

export function runBossFight({ world, rules, D, walk, bossId, heroes = () => [], scale = { hp: 0.35, dmg: 0.45 }, on = {}, spawnAdd = null }) {
  const boss = world.units.get(bossId);
  const fight = boss && fightOf(D, boss.defId);
  if (!fight) return null;
  const base = { speed: boss.speed, dmg: [...boss.dmg] };
  let phase = 0, adds = 0, seen = false, over = false;
  const notches = fight.phases.slice(1).map(p => p.from);
  const bar = () => { if (!over) on.bar?.({ name: boss.name, hp: boss.hp, max: boss.maxHp, notches, phase: fight.phases[phase].name, n: phase + 1, of: fight.phases.length }); };
  function enter(n) {
    const P = fight.phases[n];
    phase = n;
    boss.specials = phaseSpecials(rules, fight, n);
    boss.specialNo = 0;
    boss.speed = base.speed * (P.speed ?? 1);
    boss.dmg = base.dmg.map(v => Math.max(1, Math.round(v * (P.dmg ?? 1))));
    // a breath: it stands and shouts (the words over its bar), then its next special comes sooner than usual
    const pause = fight.pause ?? 1.5;
    boss.swingAt = Math.max(boss.swingAt || 0, world.t + pause);
    boss.specialAt = world.t + pause + 0.6;
    if (boss.windup) boss.windup = null;
    const hs = heroes().filter(Boolean), near = hs[0] || { x: boss.x + 5, z: boss.z };
    let k = 0;
    for (const [monster, count] of P.adds || []) {
      for (const at of addSpots([boss.x, boss.z], count, fight.addRing ?? 7, adds + k)) {
        k++;
        // never on (or right beside) a hero: an add whose spot is within 3.5 m of one stands on the far side of the boss
        let [x, z] = at;
        if (hs.some(h => Math.hypot(x - h.x, z - h.z) < 3.5)) { x = boss.x * 2 - x; z = boss.z * 2 - z; }
        const p = walk.standAt(x, z);
        const lv = Math.max(1, boss.level + (fight.addLevel ?? 0)), o = { rank: 'normal', camp: boss.camp, home: [boss.x, boss.z] };
        // (round D8) a depth's guardian calls its adds in the depth's own way (deep.js spawnDeep: stat level, the depth's shares)
        const u = spawnAdd ? spawnAdd(monster, lv, [p.x, p.z], o) : spawnMonster(world, monster, lv, [p.x, p.z], o);
        if (!u) continue;
        if (!spawnAdd) { limitReach(D, u); u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * scale.hp)); u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * scale.dmg))); }
        u.facing = Math.atan2(near.x - p.x, near.z - p.z);
        u.swingAt = world.t + 1.2;               // they get up first (a moment to see them)
      }
    }
    adds += k;
    on.phase?.({ n, P, say: n > 0 ? `${boss.name}: "${sayOf(P, boss.name)}"` : null });
    bar();
  }
  return {
    tick() {
      if (over || !boss) return;
      if (!boss.alive || boss.hp <= 0) { over = true; on.over?.(); return; }
      // the fight starts when the boss first notices a hero (its bar comes up, its first words)
      if (!seen) {
        if (!(boss.threat?.size > 0) && boss.hp >= boss.maxHp) return;
        seen = true;
        on.start?.({ say: `${boss.name}: "${sayOf(fight.phases[0], boss.name)}"` });
        enter(0);
      }
      const n = phaseIndex(fight, boss.hp / Math.max(1, boss.maxHp), phase);
      if (n !== phase) enter(n);
      bar();
    },
    state: () => ({ phase: phase + 1, of: fight.phases.length, name: fight.phases[phase].name, adds, seen, over }),
  };
}
