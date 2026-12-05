// Balance probe: every class ability cast once into a 300-strong army in a battle line → killed / wounded / hit.
// node prototypes/fellhost/tools/balance-probe.mjs        (prints a table; tests/balance.test.mjs checks the caps)
import { setup } from '../tests/helpers.mjs';
import { createBattle, SIDE_FOE, SIDE_PLAYER } from '../js/sim/battle.js';
import { createHero } from '../js/sim/hero.js';
import { newCompany, heroStats } from '../js/sim/company.js';

export async function castInto(clsId, slot, { level = 1, foes = 300, troop = 'reaver', gap = 2.5 } = {}) {
  const { R, T, troops } = await setup();
  const c = newCompany({ T, cls: clsId }); c.hero.xp = 0; for (let l = 1; l < level; l++) c.hero.xp += T.heroXpPerLevel * l; const stats = heroStats(c, T);
  // a 300-strong line, 5 ranks deep, 8 m ahead of the hero; and 300 of our own behind him
  const b = createBattle({ seed: 7, troops, groups: [
    { side: SIDE_FOE, troop, count: foes, x: 0, z: gap + 5, facing: Math.PI, order: 'hold', ai: false },
    { side: SIDE_PLAYER, troop: 'militia', count: foes, x: 0, z: -12, facing: 0, order: 'hold', ai: false },
  ], hero: { x: 0, z: 0, yaw: 0, hp: stats.hp, def: stats.armor }, field: { w: 300, h: 300 } });
  const h = createHero(b, { cls: R.byClass[clsId], stats, T, overlay: R.overlay });
  const foesOf = () => b.soldiers.filter(s => s.side === SIDE_FOE);
  h.step({ cast: slot, yaw: 0 });
  // only the hero's kills count (the two armies are kept apart but scattered soldiers can still bump into a fight)
  const killed = new Set(), hurt = new Set();
  const read = () => { for (const e of b.drain()) { if (e.by !== b.hero.i || b.soldiers[e.i].side !== SIDE_FOE) continue; if (e.k === 'die') killed.add(e.i); else if (e.k === 'hit') hurt.add(e.i); } };
  read();
  for (let k = 0; k < 8 / 0.05; k++) { h.step({}); b.step(); read(); }
  for (const i of killed) hurt.delete(i);
  return { dead: killed.size, hurt: hurt.size, foes, a: R.byClass[clsId].abilities[slot] };
}

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL(process.argv[1]).href) {
  const { R } = await setup();
  const lvl = +(process.argv[2] || 1);
  console.log('level', lvl, '— one cast into 300 reavers in a line (5 deep), 8 s of after-effects');
  for (const cls of R.classes) for (let k = 0; k < 3; k++) {
    // the worst of three spots: just in front of their line, in the middle of it, and 8 m back
    let r = null; for (const gap of [1.5, -3, 8]) { const q = await castInto(cls.id, k, { level: lvl, gap }); if (!r || q.dead > r.dead) r = q; }
    const a = r.a;
    console.log((cls.id + ' ' + a.id).padEnd(34), 'kind', a.kind.padEnd(7), 'cd', String(a.cooldown).padEnd(5), 'killed', String(r.dead).padStart(3), '(' + (r.dead / r.foes * 100).toFixed(1) + '%)', 'wounded', String(r.hurt).padStart(3));
  }
}
