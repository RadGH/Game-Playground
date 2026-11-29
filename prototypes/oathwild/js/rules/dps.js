// Oathwild — weapon damage per second, measured by the world sim itself (owner 2026-11-29, D7: "the item compare shows
// the change in damage per second, not only stat lines"). Pure.
//
//   weaponDps(rules, char, { seconds, seed })   → damage a second of the hero's weapon attacks (swings, shots, a magic
//                                                 weapon's own attack) against a still monster of their level, or null
//
// No formula to drift from the game: a copy of the hero stands in a tiny world and attacks for `seconds`, and every
// 'hit' and 'tick' they cause is counted — so enhanced damage, added fire, attack speed, crushing blow, a unique's chain
// lightning and anything added later all show, the way they land in a real fight. The monster is a road thug of the
// hero's level that never moves or swings; it is put back on its spot every step and a fresh one stands in if it falls
// (a crushing blow is worth a share of a fresh monster's health). Same seed for every item, so two items differ only by
// what they do. Cached by the gear worn (a hover asks twice: now and with the item on).

import { createWorld, addPlayer, spawnMonster, step } from './combat.js';

const MAX_CACHE = 64;
const keyOf = char => [
  char.id, char.level, JSON.stringify(char.classLevels || {}), JSON.stringify(char.nodes || {}), JSON.stringify(char.attrSpent || {}), JSON.stringify(char.talents || {}),
  Object.entries(char.gear || {}).map(([k, v]) => `${k}:${v?.id || ''}:${v?.durability ?? ''}`).join(','),
].join('|');

export function weaponDps(rules, char, { seconds = 16, seed = 11 } = {}) {
  if (!char) return null;
  const cache = rules._dpsCache || (rules._dpsCache = new Map());
  const key = `${keyOf(char)}|${seconds}|${seed}`;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  try { out = measure(rules, char, seconds, seed); } catch { out = null; }
  cache.set(key, out);
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);
  return out;
}

function measure(rules, char, seconds, seed) {
  const world = createWorld(rules, { seed });
  const c = structuredClone(char);
  const u = addPlayer(world, c, { at: [0, 0] });
  if (!u) return null;
  const w = u.sheet.weapon;
  const far = !!(w?.ranged || w?.weaponCategory === 'magic');
  const spot = { x: 0, z: far ? 8 : 1.6 };
  const dummy = () => {
    const m = spawnMonster(world, 'road_thug', c.level || 1, [spot.x, spot.z]);
    m.speed = 0; m.attackEvery = 1e6; m.aggroRange = 0; m.home = { ...spot }; m.facing = Math.PI;
    return m;
  };
  let m = dummy();
  const dt = 1 / rules.data.combat.tickHz;
  let dmg = 0;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps; i++) {
    const ev = step(world, dt, { [u.id]: { attack: true, aim: { origin: [u.x, 1.2, u.z], dir: [spot.x - u.x, 0, spot.z - u.z] } } });
    for (const e of ev) {
      if (e.t === 'hit' && e.from === u.id && e.to !== u.id) dmg += e.amount;
      else if (e.t === 'tick' && e.to !== u.id && world.units.get(e.to)?.kind !== 'player') dmg += e.amount;
    }
    // the hero stays put and full; the monster stays on its spot (knockback) and a fresh one replaces a fallen one
    u.x = 0; u.z = 0; u.hp = u.maxHp; u.mp = u.maxMp;
    if (!world.units.has(m.id)) m = dummy();
    m.x = spot.x; m.z = spot.z; m.flight = null;
    for (const p of [...world.units.values()]) if (p !== m && p.kind === 'monster') world.units.delete(p.id);
  }
  return dmg / seconds;
}
