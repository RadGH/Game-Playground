// Deepmark — a designed boss fight in the page (round D5: act 1's lord in the Broken Keep). The blows are Oathwild's own:
// its sim winds up each marked special, draws the warning shape on the ground and lands it where the shape was (data/
// specials.json); this only changes WHICH specials the boss uses as its health falls (data/bosses.json phases), calls in
// its adds round it (never on the hero), steps its speed and damage, pauses it for a breath while it shouts, and keeps the
// boss bar (name, health, the phase marks, the phase's name) up to date.
//
//   const F = createBossFight({ app, world, rules, D, walk, bossId, hero, scale })   → null when the boss has no designed fight
//   F.tick()   after every sim step          F.state()  → { phase, name, adds }          F.dispose()
import { spawnMonster } from '../../../oathwild/js/rules/combat.js';
import { fightOf, phaseIndex, phaseSpecials, addSpots } from '../rules/bosses.js';
import { limitReach } from '../rules/spawns.js';

export function createBossFight({ app, world, rules, D, walk, bossId, hero, scale = { hp: 0.35, dmg: 0.45 } }) {
  const boss = world.units.get(bossId);
  const fight = boss && fightOf(D, boss.defId);
  if (!fight) return null;
  const base = { speed: boss.speed, dmg: [...boss.dmg] };
  let phase = 0, adds = 0, seen = false, over = false;
  document.body.classList.remove('dm-bossfight');
  const notches = fight.phases.slice(1).map(p => p.from);
  function bar() {
    if (over) return;
    app.hud.boss({ name: boss.name, hp: boss.hp, max: boss.maxHp, notches, phase: fight.phases[phase].name, n: phase + 1, of: fight.phases.length });
  }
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
    let k = 0;
    for (const [monster, count] of P.adds || []) {
      for (const at of addSpots([boss.x, boss.z], count, fight.addRing ?? 7, adds + k)) {
        k++;
        // never on (or right beside) the hero: an add whose spot is within 3 m of him stands on the far side of the boss
        let [x, z] = at;
        if (Math.hypot(x - hero.x, z - hero.z) < 3.5) { x = boss.x * 2 - x; z = boss.z * 2 - z; }
        const p = walk.standAt(x, z);
        const u = spawnMonster(world, monster, boss.level, [p.x, p.z], { rank: 'normal', camp: boss.camp, home: [boss.x, boss.z] });
        if (!u) continue;
        limitReach(D, u);
        u.maxHp = u.hp = Math.max(1, Math.round(u.maxHp * scale.hp)); u.dmg = u.dmg.map(v => Math.max(1, Math.round(v * scale.dmg)));
        u.facing = Math.atan2(hero.x - p.x, hero.z - p.z);
        u.swingAt = world.t + 1.2;               // they get up first (a moment to see them)
      }
    }
    adds += k;
    if (n > 0) {
      app.toast(`${boss.name}: "${P.say}"`, 'bad', 4200);
      app.cue('kill.elite', { gain: 0.6 });
    }
    bar();
  }
  return {
    tick() {
      if (over || !boss) return;
      if (!boss.alive || boss.hp <= 0) { over = true; app.hud.boss(null); document.body.classList.remove('dm-bossfight'); return; }
      // the fight starts when the boss first notices the hero (its bar comes up, its first words)
      if (!seen) {
        if (!(boss.threat?.size > 0) && boss.hp >= boss.maxHp) return;
        seen = true; document.body.classList.add('dm-bossfight');
        app.toast(`${boss.name}: "${fight.phases[0].say}"`, 'bad', 4200);
        enter(0);
      }
      const n = phaseIndex(fight, boss.hp / Math.max(1, boss.maxHp), phase);
      if (n !== phase) enter(n);
      bar();
    },
    state: () => ({ phase: phase + 1, of: fight.phases.length, name: fight.phases[phase].name, adds, seen, over }),
    dispose() { app.hud.boss(null); document.body.classList.remove('dm-bossfight'); },
  };
}
