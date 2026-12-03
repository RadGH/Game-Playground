// Larkfield — delta snapshots (PLAN §6.3, Wyrmroad's snap.js idea). Pure. The sim builds a whole snapshot `d` per
// player (world.snapshot); this turns a run of them into small `s` messages: only the top-level parts that changed, and
// in the entity lists (players, people, animals, pets, vehicles, trailers, crates) only the entities that changed plus `gone` ids.
// applyDelta() on the client rebuilds exactly the sim's snapshot (snap.test checks it over a scripted session).
//
//   createSnapper({ fullEvery })   → { next(d) → { full, d } }  (one per player; a full one first and every fullEvery)
//   diff(prev, next)               → a delta d (null = nothing changed)
//   applyDelta(state, d, full)     → the new state (state is not changed)
export const LISTS = Object.freeze(['players', 'people', 'animals', 'pets', 'vehicles', 'trailers', 'crates']);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function diff(prev, next) {
  const d = {};
  let any = false;
  for (const [k, v] of Object.entries(next)) {
    if (k === 'gone') continue;
    if (LISTS.includes(k)) {
      const before = new Map((prev[k] || []).map(e => [e.id, e]));
      const changed = (v || []).filter(e => !same(before.get(e.id), e));
      const now = new Set((v || []).map(e => e.id));
      const gone = [...before.keys()].filter(id => !now.has(id));
      if (changed.length) { d[k] = changed; any = true; }
      if (gone.length) { d.gone = [...(d.gone || []), ...gone.map(id => `${k}:${id}`)]; any = true; }
    } else if (!same(prev[k], v)) { d[k] = v; any = true; }
  }
  return any ? d : null;
}

export function applyDelta(state, d, full = false) {
  if (full || !state) { const s = structuredClone(d); delete s.gone; for (const k of LISTS) s[k] ||= []; return s; }
  const s = structuredClone(state);
  for (const [k, v] of Object.entries(d)) {
    if (k === 'gone') continue;
    if (LISTS.includes(k)) {
      const list = s[k] || (s[k] = []);
      for (const e of v) { const i = list.findIndex(x => x.id === e.id); if (i >= 0) list[i] = e; else list.push(e); }
    } else s[k] = v;
  }
  for (const g of d.gone || []) { const [k, id] = [g.slice(0, g.indexOf(':')), g.slice(g.indexOf(':') + 1)]; if (s[k]) s[k] = s[k].filter(e => e.id !== id); }
  return s;
}

export function createSnapper({ fullEvery = 200 } = {}) {
  let last = null, n = 0;
  return {
    next(d) {
      n++;
      if (!last || n % fullEvery === 0) { last = structuredClone(d); return { full: true, d: last }; }
      const delta = diff(last, d);
      last = structuredClone(d);
      return { full: false, d: delta || {} };
    },
    reset() { last = null; },
  };
}
