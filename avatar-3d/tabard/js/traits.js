// Tabard item traits (F12 + F13, 2026-12-03): materials and face covers, from data/item-traits.json. Plain data work, no
// three.js: js/tabard.js (loadTabardData), the dressing room and node tests use it.
// Each armour piece's material (the dressing room's
// Cloth / Leather / Mail / Plate filter) and each head prop's face cover (a visor that tips up, a mask pulled down, or a
// closed face that stays shut). Written onto the items / props once, at load; an item's own field wins.
export const MATERIALS = ['cloth', 'leather', 'mail', 'plate'];
export const ARMOUR_SLOTS = ['head', 'shoulders', 'chest', 'belt', 'hands', 'bracers', 'legs', 'feet'];
/** items.json + props.json + item-traits.json → item.material on armour, prop.face on head props (exported for node tests). */
export function applyTraits(items, props, traits = {}) {
  const sets = traits.sets || {}, own = traits.items || {}, covers = traits.faceCovers || {};
  const viaToken = s => { for (const t of String(s || '').split(/[_:]/)) if (sets[t]) return sets[t]; return null; };
  const memo = new Map();
  const matOf = (id, depth = 0) => {
    const it = items.items[id]; if (!it || depth > 4) return null;
    if (memo.has(id)) return memo.get(id);
    let m = MATERIALS.includes(it.material) ? it.material : own[id] || (it.reskinOf ? matOf(it.reskinOf, depth + 1) : null) || viaToken(it.paint);
    if (!m) { const pr = props[[].concat(it.attach || [])[0]]; m = (pr?.set && sets[pr.set]) || viaToken(id); }
    memo.set(id, m || null); return m || null;
  };
  for (const [id, it] of Object.entries(items.items)) {
    if (!ARMOUR_SLOTS.includes(it.slot)) continue;
    const m = matOf(id); if (m) it.material = m;
  }
  for (const [pid, pr] of Object.entries(props)) {
    const c = covers[pid] || (pr.reskinOf && covers[pr.reskinOf]);
    if (c && !pr.face) pr.face = c;
  }
  for (const it of Object.values(items.items)) {   // an item may name its own cover kind ('fixed') or a full spec
    if (it.face && typeof it.face === 'string') it.face = { kind: it.face };
  }
  return items;
}
/** The materials an outfit (items.json set) is made of: its armour pieces' materials, most used first. */
export function setMaterials(D, setId) {
  const n = {};
  for (const id of D.items.sets[setId]?.items || []) { const m = D.items.items[id]?.material; if (m) n[m] = (n[m] || 0) + 1; }
  return Object.keys(n).sort((a, b) => n[b] - n[a]);
}
/** A head item's face cover: { kind: 'visor' | 'mask' | 'fixed', canOpen } or null (an open face). */
export function faceCoverOf(D, id) {
  const it = id && D.items.items[id]; if (!it) return null;
  const c = it.face || D.props[[].concat(it.attach || [])[0]]?.face;
  return c ? { kind: c.kind, canOpen: c.kind !== 'fixed' && !!(c.open && c.part) } : null;
}

