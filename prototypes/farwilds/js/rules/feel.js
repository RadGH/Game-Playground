// Far Wilds F4 — the numbers of how a hit feels (pure; js/client/impact.js draws it): how far a body flies for a metre of
// push by its size and rank, which blows throw a dying body, the Ultimate's ring of force.
//
//   weightK(height, rank)   → push multiplier (small bodies fly, big ones slide, bosses barely move)
//   throwsBody({ big, ult }, k, boss) → true when a killing blow throws the body (a tumble)
//   ultimatePush(R, d)      → metres of push at distance d from an Ultimate whose ring reaches R
//   bigBlow({ crit, spell, mult, amount, maxHp }) → a heavy blow (debris, a shove, a pause)

/** A body's height in metres (drawn) and its rank → how far it flies for a metre of push. */
export function weightK(height = 1.8, rank = 'normal') {
  if (rank === 'boss') return 0.15;
  const h = Number(height) || 1.8;
  let k = h < 1 ? 1.7 : h < 1.4 ? 1.35 : h < 2.1 ? 1 : h < 3 ? 0.6 : 0.35;
  if (rank === 'champion' || rank === 'elite') k *= 0.7;
  return Math.round(k * 1000) / 1000;
}
/** A killing blow throws the body when it was big (a spell, a crit, a quarter of its health) or the Ultimate, the body
 *  is not heavy, and it is not a boss. */
export const throwsBody = (blow, k, boss = false) => !!blow && !!(blow.big || blow.ult) && k >= 1 && !boss;
/** The Ultimate's ring: strongest at its middle, nothing past its edge, never more than 4 m before weight. */
export const ultimatePush = (R, d) => (d > R ? 0 : Math.min(4, Math.max(0.4, (R - d) * 0.55)));
/** A heavy blow: a crit, a spell worth most of a normal blow, or a quarter of the body's health at once. */
export const bigBlow = ({ crit = false, spell = null, mult = 0, amount = 0, maxHp = 1e9 } = {}) => !!(crit || (spell && mult >= 0.9) || amount >= maxHp * 0.25);
