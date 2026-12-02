// When a sale is worth a second question (owner #222, 2026-12-01: "Reduce confirmation popups when selling items. Only
// show them for items that are significant upgrades (if we can determine such things). Add a 'remember for this
// session' checkbox that remembers until the shop window is closed."). Pure: reads the item and the one item model the
// card shows (js/rules/describe.js describeItem — its `compare` rows against what you wear), so the question and the
// green / red lines on the card can never disagree.
//
//   sellAsk(item, model) → null (sell at once) or { why } (the line the question shows)
//
// Asked for:
//   - a unique, set or legendary piece (rare finds; buy-back ends when the shop closes)
//   - a SIGNIFICANT UPGRADE over what you wear there: its damage per second (the card's lead row) at least 5 % higher,
//     or — for armour and jewellery — more of its compare rows better than worse, with at least one row +5 % or more
//   - something you can wear that fills an empty slot
// Not asked for: everything else, rares included (owner: fewer popups).
export const UPGRADE_SHARE = 0.05;
const RARE_FINDS = new Set(['unique', 'set', 'legendary']);

const num = s => { const n = parseFloat(String(s ?? '').replace(/[^0-9.+-]/g, '')); return Number.isFinite(n) ? n : null; };
/** How much better a compare row is, as a share of what you have now (0.12 = 12 % better; negative = worse). */
export function rowGain(row) {
  const a = num(row.now), b = num(row.then);
  if (a == null || b == null) return row.better ? 1 : -1;
  if (Math.abs(a) < 1e-9) return b > 0 ? 1 : b < 0 ? -1 : 0;
  return (b - a) / Math.abs(a);
}

export function sellAsk(item, model, { emptySlot = false } = {}) {
  if (!item) return null;
  if (RARE_FINDS.has(item.rarity) || item.uniqueId || item.setId) return { why: 'A rare find: you can buy it back only until you close the shop.' };
  const m = model || {};
  const wearable = m.ok !== false && !(m.needs?.length) && (m.reqs || []).every(r => r.ok);
  if (!wearable) return null;
  const rows = m.compare || [];
  if (emptySlot && rows.some(r => r.better)) return { why: 'You have nothing worn there: it would be an upgrade.' };
  const lead = rows.find(r => r.lead);
  if (lead) return lead.better && rowGain(lead) >= UPGRADE_SHARE ? { why: `It is an upgrade: ${lead.label.toLowerCase()} ${lead.now} → ${lead.then}.` } : null;
  const up = rows.filter(r => r.better), down = rows.filter(r => !r.better);
  if (up.length > down.length && up.some(r => rowGain(r) >= UPGRADE_SHARE)) {
    const best = up.reduce((a, b) => (rowGain(b) > rowGain(a) ? b : a));
    return { why: `It is an upgrade: ${best.label.toLowerCase()} ${best.now} → ${best.then}.` };
  }
  return null;
}
