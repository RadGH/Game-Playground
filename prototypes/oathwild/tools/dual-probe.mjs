// node prototypes/oathwild/tools/dual-probe.mjs — report #270: hits a second, damage a second and swing events a second
// for one hand, two blades and a two-hander, against a still dummy (no armour, crits off). Prints a table.
import { bootRules } from '../js/rules/boot.js';
import { buildCharacter } from '../js/rules/hero-ai.js';
import { createWorld, addPlayer, spawnMonster, step } from '../js/rules/combat.js';
import { makeRng } from '../js/rules/farhold.js';

export const rules = await bootRules({ seed: 7 });
const rep = (c, n) => Array(n).fill(c);
const DT = 1 / rules.data.combat.tickHz;
export const weaponOf = (base, lvl) => rules.rpg.loot.generate(base, 'normal', 'mid', { rng: makeRng(5), ilvl: lvl, level: lvl, raw: true });

export function measure(plan, gear, { seconds = 30, haste = 0 } = {}) {
  const char = buildCharacter(rules, plan, { seed: 3 });
  for (const k of ['weapon', 'offhand']) delete char.gear[k];
  Object.assign(char.gear, gear);
  const world = createWorld(rules, { seed: 3 });
  const u = addPlayer(world, char, { at: [0, 0] });
  u.safeUntil = 1e9; u.derived.critChance = 0;
  if (haste) u.sheet.hastePct = (u.sheet.hastePct || 0) + haste;
  const m = spawnMonster(world, 'vale_wolf', 3, [0, 1.6]);
  m.hp = m.maxHp = 1e8; m.armor = 0; m.speed = 0; m.aggroRange = 0; m.attackEvery = 1e6;
  if (m.derived) { m.derived.armor = 0; m.derived.dodge = 0; m.derived.resistAll = 0; m.derived.blockChance = 0; }
  const input = { aim: { origin: [0, 1.5, 0], dir: [0, 0, 1] }, attack: true };
  let dmg = 0, hits = 0, swings = 0; const hands = {}, list = [];
  for (let t = 0; t < seconds; t += DT) {
    m.x = 0; m.z = 1.6; m.knock = null; m.rush = null; m.hp = m.maxHp;
    for (const e of step(world, DT, { [u.id]: input })) {
      if (e.t === 'hit' && e.from === u.id) { dmg += e.amount; hits++; }
      if (e.t === 'swing' && e.who === u.id) { swings++; list.push({ t: world.t, hand: e.hand || 'main' }); hands[e.hand || 'main'] = (hands[e.hand || 'main'] || 0) + 1; }
    }
  }
  return { swings: list, dps: dmg / seconds, hitsPerSec: hits / seconds, swingsPerSec: swings / seconds, hands, melee: u.sheet.melee, off: u.sheet.offhand };
}

if (process.argv[1]?.endsWith('dual-probe.mjs')) {
  const L = 10;
  const rows = {
    'rogue dagger': [rep('rogue', L), { weapon: weaponOf('dagger', L) }],
    'rogue dagger+dagger': [rep('rogue', L), { weapon: weaponOf('dagger', L), offhand: weaponOf('dagger', L) }],
    'rogue sword+sword': [rep('rogue', L), { weapon: weaponOf('sword', L), offhand: weaponOf('sword', L) }],
    'warrior sword': [rep('warrior', L), { weapon: weaponOf('sword', L) }],
    'warrior sword+sword': [rep('warrior', L), { weapon: weaponOf('sword', L), offhand: weaponOf('sword', L) }],
    'warrior axe+axe': [rep('warrior', L), { weapon: weaponOf('battleaxe', L), offhand: weaponOf('battleaxe', L) }],
    'warrior sword2h': [rep('warrior', L), { weapon: weaponOf('sword2h', L) }],
    'warrior greatsword': [rep('warrior', L), { weapon: weaponOf('greatsword', L) }],
    'warrior axe2h': [rep('warrior', L), { weapon: weaponOf('axe2h', L) }],
  };
  for (const [k, [plan, gear]] of Object.entries(rows)) {
    try { const r = measure(plan, gear); console.log(k.padEnd(22), 'dps', r.dps.toFixed(1).padStart(7), 'hits/s', r.hitsPerSec.toFixed(2), 'swings/s', r.swingsPerSec.toFixed(2), JSON.stringify(r.hands), 'melee', r.melee, 'off', r.off); }
    catch (e) { console.log(k, 'ERR', e.message); }
  }
}
