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

export const SAVE_FAILED_TEXT = "Couldn't save: this browser's storage is full or blocked. Your progress is safe while this tab stays open.";
/** Says when to tell the player a save failed: once, until a save works again. Not counted while the page is out of sight. */
export function createSaveWarning() {
  let told = false;
  return (ok, visible = true) => { if (ok) { told = false; return false; } if (told || !visible) return false; told = true; return true; };
}

export function createSaves(store = globalThis.localStorage) {
  const list = () => safe(() => JSON.parse(store.getItem(LIST) || '[]'), []);
  const put = l => safe(() => { store.setItem(LIST, JSON.stringify(l)); return true; }, false);
  const unsaved = new Map();   // slot → { data, entry } that would not write: still listed and loadable while the page is open
  return {
    list: () => [...list().filter(x => !unsaved.has(x.slot)), ...[...unsaved.values()].map(u => u.entry)].sort((a, b) => (b.when || 0) - (a.when || 0)),
    latest() { return this.list()[0] || null; },
    newSlot(name) { const slot = 's' + Date.now().toString(36); const l = list(); l.push({ slot, name, when: Date.now(), day: 0, pop: 0 }); put(l); return slot; },
    read: slot => unsaved.get(slot)?.data ?? safe(() => JSON.parse(store.getItem(KEY(slot)) || 'null')),
    write(slot, data, meta = {}) {
      const ok = safe(() => { store.setItem(KEY(slot), JSON.stringify(data)); return true; }, false);
      const l = list(); const e = l.find(x => x.slot === slot) || (l.push({ slot }), l[l.length - 1]);
      Object.assign(e, meta, { when: data.savedAt || Date.now() });
      const done = put(l) && ok;
      if (done) unsaved.delete(slot); else unsaved.set(slot, { data, entry: { ...e } });
      return done;
    },
    remove(slot) { unsaved.delete(slot); safe(() => store.removeItem(KEY(slot))); put(list().filter(x => x.slot !== slot)); },
  };
}
