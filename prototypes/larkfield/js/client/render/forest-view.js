// Larkfield — what the renderer remembers of the sim's forest (pure; helper B's `forest` snapshot, js/sim/forest.js
// forestView). The snapshot only lists felled trees, stumps and saplings within 80 m of the farmer, but the drawn chunk
// ring reaches further, so this keeps a memory: inside the snapshot's radius the snapshot is the truth, outside it the
// last thing seen stays (a felled tree does not stand up again because you walked away).
//
//   const F = createForestView()
//   F.merge(view, [x, z], r = 80) → Set of chunk keys 'cx,cz' whose trees changed (rebuild those)
//   F.tree(key, row) → row as it should be drawn ({ …, state }) or null (gone) — world-source.js asks per tree
//   F.felled() → keys that stop blocking the walk (felled without a sapling)  ·  F.size
const CHUNK = 64;
export const keyPos = key => { const m = /^t(-?\d+)_(-?\d+)$/.exec(key); return m ? [+m[1] / 10, +m[2] / 10] : null; };
const chunkOf = ([x, z]) => `${Math.floor(x / CHUNK)},${Math.floor(z / CHUNK)}`;
/** sim stages → Tree Kit states (a seed shows nothing yet) */
const STAGE = { seed: null, sprout: 'sapling', sapling: 'sapling', young: 'young', mature: 'mature', old: 'ancient', ancient: 'ancient' };

export function createForestView() {
  const mem = new Map();          // key → { kind: 'gone' | 'stump' | 'grow', stage?, size?, wood? }
  const sig = v => (v ? `${v.kind}:${v.stage || ''}:${v.size || ''}` : '');
  return {
    get size() { return mem.size; },
    merge(view, at, r = 80) {
      if (!view) return new Set();
      const now = new Map();
      for (const k of view.felled || []) now.set(k, { kind: 'gone' });
      for (const s of view.stumps || []) now.set(s.key, { kind: 'stump', size: s.size || 'small', wood: s.wood });
      for (const g of view.regrowing || []) now.set(g.key, { kind: 'grow', stage: g.stage, wood: g.wood });
      for (const p of view.planted || []) now.set(p.key, { kind: 'grow', stage: p.stage, wood: p.wood, planted: true, at: p.at });
      const changed = new Set();
      // inside the radius: exactly the snapshot (a cleared stump, a regrown tree go away)
      for (const [k, v] of mem) {
        const p = keyPos(k); if (!p || !at) continue;
        if (Math.hypot(p[0] - at[0], p[1] - at[1]) <= r - 1 && !now.has(k)) { mem.delete(k); changed.add(chunkOf(p)); }
      }
      for (const [k, v] of now) {
        if (sig(mem.get(k)) === sig(v)) continue;
        mem.set(k, v);
        const p = keyPos(k); if (p) changed.add(chunkOf(p));
      }
      return changed;
    },
    /** a tree row (Tree Kit list item) as it should be drawn now, or null when it is gone */
    tree(key, row) {
      const v = mem.get(key); if (!v) return row;
      if (v.kind === 'gone') return null;
      const { h, ...rest } = row;                                   // a stump / sapling takes its own height
      if (v.kind === 'stump') return { ...rest, state: 'stump' };
      const st = v.stage in STAGE ? STAGE[v.stage] : 'sapling';
      return st ? { ...rest, state: st } : null;
    },
    /** planted trees (not in the bake): rows to add, [{ key, wood, at, state }] */
    planted() { const out = []; for (const [k, v] of mem) if (v.planted && v.kind === 'grow' && STAGE[v.stage]) out.push({ key: k, wood: v.wood, at: v.at || keyPos(k), state: STAGE[v.stage] }); return out; },
    felled() { return [...mem].filter(([, v]) => v.kind === 'gone' || v.kind === 'stump').map(([k]) => k); },
    chunkOf: key => { const p = keyPos(key); return p ? chunkOf(p) : null; },
  };
}
