// Deepmark — gear slots that open with the character's level (data/slots.json). Pure. The ONE reader of slots.json.
//
//   slotOpen(D, slot, level)    → true when that slot exists for a hero of `level` (future slots: never yet)
//   openSlots(D, level)         → slot ids open at `level`, in paper-doll order
//   slotLevel(D, slot)          → the level a slot opens at (null: unknown slot)
//   nextSlot(D, level)          → { slot, name, level } the next slot to open, or null
//   openedAt(D, level)          → slots that open exactly at `level` (the level-up card names them)
//   itemSlot(item)              → the slot an item would go in ('ring' for either ring)

export const slotRow = (D, slot) => D.slots.slots[slot] || null;
export const slotLevel = (D, slot) => slotRow(D, slot)?.level ?? null;

export function slotOpen(D, slot, level) {
  const row = slotRow(D, slot);
  return !!row && !row.future && level >= row.level;
}

export function openSlots(D, level) {
  return D.slots.order.filter(s => slotOpen(D, s, level));
}

export function nextSlot(D, level) {
  let best = null;
  for (const s of D.slots.order) {
    const row = slotRow(D, s);
    if (!row || row.level <= level) continue;
    if (!best || row.level < best.level) best = { slot: s, name: row.name, level: row.level, future: !!row.future };
  }
  return best;
}

export function openedAt(D, level) {
  return D.slots.order.filter(s => !slotRow(D, s)?.future && slotLevel(D, s) === level);
}

/** Where an item is worn: weapons in the main hand (an orb or focus in the off hand), the item's own slot otherwise. */
export function itemSlot(item) {
  if (!item) return null;
  if (item.type === 'weapon') return item.subtype === 'orb' || item.baseKey === 'orb' ? 'offhand' : 'weapon';
  return item.slot || null;
}

/** Can a hero of `level` ever use this kind of item now? (a ring drops once the first ring slot is open) */
export function itemSlotOpen(D, item, level) {
  const s = itemSlot(item);
  if (!s) return true;                    // trophies, potions: always
  return slotOpen(D, s, level);
}
