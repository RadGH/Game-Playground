// Saves kept in this browser: a list of settlements, each in its own key (localStorage, wrapped: private mode and a
// full store never break the game). Cloud saves come in R2 (docs/PLAN.md).
//   const saves = createSaves() · saves.list() · saves.latest() · saves.newSlot(name) · saves.read(slot) · saves.write(slot, data, meta) · saves.remove(slot)
//   describe(meta) → { playedAt, lines }   (what the Load list shows; the game's own times, never "now")
const LIST = 'cairnhollow.saves', KEY = s => `cairnhollow.save.${s}`;
const safe = (f, d = null) => { try { return f(); } catch { return d; } };

export function describe(meta) {
  if (!meta) return { playedAt: null, lines: [] };
  const day = Math.floor(meta.day || 0);
  return { playedAt: meta.when || null, lines: [`${meta.pop ?? '?'} people`, `Day ${day + 1}`, ({ dwarf: 'Dwarves', elf: 'Elves', human: 'Humans' })[meta.race] || ''] .filter(Boolean) };
}

export function createSaves(store = globalThis.localStorage) {
  const list = () => safe(() => JSON.parse(store.getItem(LIST) || '[]'), []);
  const put = l => safe(() => store.setItem(LIST, JSON.stringify(l)));
  return {
    list: () => list().sort((a, b) => (b.when || 0) - (a.when || 0)),
    latest() { return this.list()[0] || null; },
    newSlot(name) { const slot = 's' + Date.now().toString(36); const l = list(); l.push({ slot, name, when: Date.now(), day: 0, pop: 0 }); put(l); return slot; },
    read: slot => safe(() => JSON.parse(store.getItem(KEY(slot)) || 'null')),
    write(slot, data, meta = {}) {
      const ok = safe(() => { store.setItem(KEY(slot), JSON.stringify(data)); return true; }, false);
      const l = list(); const e = l.find(x => x.slot === slot) || (l.push({ slot }), l[l.length - 1]);
      Object.assign(e, meta, { when: data.savedAt || Date.now() }); put(l);
      return ok;
    },
    remove(slot) { safe(() => store.removeItem(KEY(slot))); put(list().filter(x => x.slot !== slot)); },
  };
}
