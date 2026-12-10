// Which heroes are drawn with a hand-made model of their own (owner 2026-12-10; data/guest-models.json). Plain code (no
// three.js): the name table, the lookup and what such a hero shows. The drawing is js/client/render/guest-model.js.
export const ROOT = new URL('../../', import.meta.url);         // prototypes/oathwild/
let table = null, tableP = null;
/** The name table (data/guest-models.json). Resolves to it; a failed load is an empty table (nobody looks different). */
export function loadGuestModels() {
  return tableP ??= fetch(new URL('data/guest-models.json', ROOT)).then(r => r.json()).then(j => (table = j))
    .catch(e => { console.warn('guest models', e?.message || e); return (table = { models: [] }); });
}
/** Tests: a table given directly. */
export function setGuestModels(t) { table = t; tableP = Promise.resolve(t); }
/** The row for this hero name (trimmed, any case), or null. Before the table has loaded: null. */
export function guestFor(name) {
  if (!table || name == null) return null;
  const n = String(name).trim().toLowerCase();
  return n && (table.models || []).find(m => (m.names || []).some(x => String(x).toLowerCase() === n)) || null;
}
/** Tabard slots held in a hand: what he shows (armour, capes, hats and town clothes are not drawn on him). */
export const HELD_SLOTS = new Set(['mainhand', 'offhand']);
export function heldOnly(items, itemTable) { return (items || []).filter(id => HELD_SLOTS.has(itemTable?.items?.[id]?.slot)); }

