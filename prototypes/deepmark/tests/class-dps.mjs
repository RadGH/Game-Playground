// Deepmark round D11 — each class's damage on a boss that never hits back (the mage question: is it her damage or her health?).
// A hero of every class at the level and in the gear the boss sim gives (tests/boss-sim.mjs expectedHero), the player's input
// (playerInput, no dodging needed), 60 s against a boss row on the act's curve with its damage taken away. Damage a second
// per class and seed, and which skills it came from.
//   node prototypes/deepmark/tests/class-dps.mjs [level=20] [class]        ZONE=duskmouth DUMMY=dusk_wyrm (the boss row and its place)
// Round D11 at level 20 before the mage fix: warrior 2530, ranger 2410, rogue 2310, shaman 2860, druid 1690, bard 1660,
// cleric 1070, mage 1040 a second; after (Fireball every 1 s): mage 1350.
import { bootDeepmark } from '../js/rules/boot.js';
import { CLASS_ORDER } from '../js/rules/hero.js';
import { expectedHero, playerInput } from './boss-sim.mjs';
import { createWorld, addPlayer, step } from '../../oathwild/js/rules/combat.js';
import { spawnPlaced } from '../js/rules/sim-place.js';
import { zoneOf } from '../js/rules/zones.js';
import { castRow } from '../../oathwild/js/rules/classes.js';
const { rules, D } = await bootDeepmark({ seed: 7 });
const lv = Number(process.argv[2] || 20), only = process.argv[3];
for (const cls of CLASS_ORDER) { if (only && cls !== only) continue; const dps = []; const by = {};
  for (let s = 1; s <= 4; s++) {
    const c = expectedHero(rules, D, cls, lv, s); const w = createWorld(rules, { seed: s }); const u = addPlayer(w, c, { at: [0, -10] });
    const m = spawnPlaced(w, D, zoneOf(D, process.env.ZONE || 'duskmouth'), process.env.DUMMY || 'dusk_wyrm', lv + 2, [0, 0], { rank: 'boss', camp: 'boss', home: [0, 0] }); m.maxHp = m.hp = 1e8; m.dmg = [0, 0];
    const ranged = !u.form && (!!u.sheet.holdsRanged || (castRow(rules, c, c.bar?.[0])?.range || 0) >= 25);
    let t = 0, dealt = 0;
    while (t < 60) { const evs = step(w, 0.05, { [u.id]: playerInput(w, u, { dodge: 0, ranged }) }) || []; for (const e of evs) if (e.t === 'hit' && e.from === u.id && e.to === m.id) { dealt += e.amount || 0; by[e.spell || 'swing'] = (by[e.spell || 'swing'] || 0) + (e.amount || 0); } t += 0.05; }
    dps.push(Math.round(dealt / 60)); }
  console.log(cls.padEnd(8), 'dps', dps.join(' '), 'avg', Math.round(dps.reduce((a, b) => a + b) / dps.length), JSON.stringify(Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round(v / 240)]).sort((a, b) => b[1] - a[1]))));
}
