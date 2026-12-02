// Larkfield — hand tools and their tiers (PLAN §2.5, data/tools.json). PURE. Three tiers change HOW you work (area,
// can size); upgrades take one night and you keep a loaner Basic, so nothing is ever blocked.
//
//   TIERS                                 ['basic', 'sturdy', 'master']
//   tierOf(player, tool) / tierRow(data, tool, tier)
//   toolEnergy(data, tool, tier)          energy a use (Basic from tuning energy.<tool>; the rest from tools.json)
//   area(data, tool, tier, narrow)        [across, ahead] tiles (Narrow → 1 × 1)
//   canHolds(data, tier)                  tuning tools.canSize.<tier>
//   upgradePrice(data, tool, tier)        tuning tools.sturdyPrice / masterPrice (tools.json price as a fallback)
//   startTools()                          a new farmer's set
import { tune } from './clock.js';

export const TIERS = Object.freeze(['basic', 'sturdy', 'master']);
const ENERGY_KEY = { hoe: 'energy.hoe', watering_can: 'energy.water', axe: 'energy.axe', maul: 'energy.maul', fishing_rod: 'energy.cast', scythe: 'energy.scythe' };
export const startTools = () => ({ hoe: 'basic', watering_can: 'basic', axe: 'basic', scythe: 'basic' });
export const tierOf = (p, tool) => p?.tools?.[tool] || null;
export const tierRow = (data, tool, tier) => data?.tools?.[tool]?.tiers?.find(t => t.id === tier) || null;

export function toolEnergy(data, tool, tier = 'basic') {
  const key = ENERGY_KEY[tool];
  const basic = key ? tune(data, key, tierRow(data, tool, 'basic')?.energy ?? 1) : (tierRow(data, tool, 'basic')?.energy ?? 0);
  if (tier === 'basic') return basic;
  const row = tierRow(data, tool, tier), rowBasic = tierRow(data, tool, 'basic');
  // a tuned Basic moves the higher tiers with it (rule 33: one place sets the scale)
  return row?.energy != null && rowBasic?.energy ? Math.round(row.energy * (basic / rowBasic.energy) * 10) / 10 : basic;
}

export function area(data, tool, tier = 'basic', narrow = false) {
  if (narrow) return [1, 1];
  return tierRow(data, tool, tier)?.area || [1, 1];
}

const CAN_KEY = { basic: 'tools.canSize.basic', sturdy: 'tools.canSize.sturdy', master: 'tools.canSize.master' };
export const canHolds = (data, tier = 'basic') => tune(data, CAN_KEY[tier] || CAN_KEY.basic, tierRow(data, 'watering_can', tier)?.holds ?? 30);

export function upgradePrice(data, tool, tier) {
  const own = tierRow(data, tool, tier)?.price;
  if (tier === 'sturdy') return tune(data, 'tools.sturdyPrice', own ?? 2000);
  if (tier === 'master') return tune(data, 'tools.masterPrice', own ?? 10000);
  return 0;
}
