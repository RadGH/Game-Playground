// Cairnhollow — trade caravans (R2): now and then a caravan stops at the market for a day. Each brings its own prices
// (a home town's surplus is cheap, its shortages dear) and its own stock; the town sells what it has spare and buys
// what it lacks. Pure: prices come from a seed, every trade is checked here.
//   newCaravan(S, rng) → caravan · price(cv, good, side) · trade(S, good, qty) → { ok, why?, coins }
export const GOODS = {
  wood: { name: 'Wood', base: 2 }, stone: { name: 'Stone', base: 1 }, ore: { name: 'Ore', base: 4 }, crops: { name: 'Mushrooms and grain', base: 1 },
  meals: { name: 'Meals', base: 3 }, drink: { name: 'Ale', base: 3 }, goods: { name: 'Crafted goods', base: 6 }, gems: { name: 'Gems', base: 30 },
  gold: { name: 'Gold', base: 25 }, gear: { name: 'Weapons and armour', base: 22 },
};
const HOMES = [
  { from: 'the river towns', cheap: ['crops', 'meals', 'drink'], dear: ['ore', 'stone'] },
  { from: 'the iron hills', cheap: ['ore', 'gear', 'stone'], dear: ['crops', 'meals'] },
  { from: 'the salt coast', cheap: ['meals', 'goods'], dear: ['wood', 'gems'] },
  { from: 'the high pass', cheap: ['wood', 'stone'], dear: ['drink', 'goods'] },
  { from: 'the southern farms', cheap: ['crops', 'drink', 'wood'], dear: ['gear', 'gold'] },
  { from: 'the old capital', cheap: ['goods', 'gear'], dear: ['gems', 'gold', 'goods'] },
];

export function newCaravan(S, rng) {
  const home = rng.pick(HOMES);
  const mult = {}, stock = {};
  for (const k of Object.keys(GOODS)) {
    let m = 0.85 + rng.next() * 0.3;
    if (home.cheap.includes(k)) m *= 0.7; if (home.dear.includes(k)) m *= 1.4;
    mult[k] = Math.round(m * 100) / 100;
    stock[k] = home.cheap.includes(k) ? rng.int(20, 45) : k === 'gold' || k === 'gems' ? rng.int(0, 3) : rng.int(4, 16);
  }
  return { from: home.from, mult, stock, until: S.day + (S.rooms.some(r => r.kind === 'market' && r.works) ? 2 : 1), coins: 150 + Math.round(S.fame * 3) };
}
/** side 'sell' = what the caravan pays the town for one; 'buy' = what it asks for one. Fame gets the town a better deal. */
export function price(S, cv, good, side) {
  const g = GOODS[good]; if (!g) return 0;
  const fame = Math.min(0.15, (S.fame || 0) / 400) + (S.charter ? 0.05 : 0);
  const p = g.base * cv.mult[good] * (side === 'sell' ? 0.8 + fame : 1.25 - fame);
  return Math.max(1, Math.round(p));
}
export function trade(S, good, qty) {
  const cv = S.caravan; if (!cv || S.day > cv.until) return { ok: false, why: 'No caravan at the market' };
  if (!GOODS[good] || !qty) return { ok: false, why: 'Nothing to trade' };
  if (qty > 0) {   // the town buys
    const p = price(S, cv, good, 'buy') * qty;
    if ((cv.stock[good] || 0) < qty) return { ok: false, why: `They have only ${cv.stock[good] || 0}` };
    if (S.stock.coins < p) return { ok: false, why: `That costs ${p} coins` };
    S.stock.coins -= p; cv.coins += p; cv.stock[good] -= qty; S.stock[good] = (S.stock[good] || 0) + qty;
    return { ok: true, coins: -p };
  }
  const n = -qty, p = price(S, cv, good, 'sell') * n;   // the town sells
  if ((S.stock[good] || 0) < n) return { ok: false, why: `The stores have only ${S.stock[good] || 0}` };
  if (cv.coins < p) return { ok: false, why: 'The caravan has run out of coins' };
  S.stock[good] -= n; S.stock.coins += p; cv.coins -= p; cv.stock[good] = (cv.stock[good] || 0) + n; S.income.trade += p;
  return { ok: true, coins: p };
}
