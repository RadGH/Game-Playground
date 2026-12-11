// Tree Kit — the world-edits list (V2 felling, 2026-12-10, owner: "If modifying terrain or something ideally they hide
// LOD too and not disappear when you get close"). Pure: no three.js, no DOM — a game's server can run it.
//
// A generated world plants its trees again every time it loads; this list says what has happened to them since: which
// were felled, knocked down or cleared, which way they fell and what is left lying. Every place a game draws or touches
// a tree (near meshes, far pictures, colliders, shadows) asks this list first, so a felled tree is gone at every distance
// and never stands up again, and a stump of the same species and trunk size shows where it stood.
//
//   treeId(x, z, species) → 'oak@12345_-678'     a tree's stable id: species + position to 10 cm (planting order and
//                                                tile numbers can change; the spot and the species do not)
//   parseTreeId(id) → { species, x, z }
//   const edits = createTreeEdits(json?)         json = an earlier edits.toJSON() (a save, a server message)
//   edits.set({ id, sp, x, z, h, state, fall, lie, cause, y? })    state: 'stump' | 'stump_broken' | 'gone'
//                                                fall: the direction it fell (radians, atan2(dx, dz): 0 = toward +z)
//                                                lie: what is left lying — 'felled' (the trunk with its broken limbs),
//                                                'log' (a cut log), 'none' (nothing)
//   edits.get(id) · edits.match(x, z, species, tol = 0.5) · edits.near(x, z, r) · edits.list() · edits.remove(id)
//   edits.on(fn) → off()                         fn({ type: 'set' | 'remove' | 'load', rec, tiles(size) })
//   edits.toJSON() → { format: 'treekit-edits/1', trees: [[id, state, fall, lie, h, cause, t]] }
//   edits.merge(json)                            add another list's records (multiplayer: a message from the server)
//   edits.filterList(list) → { standing, extras }   for a game that keeps its trees as [{ id, x, z, h, … }]
//   edits.cutPacked(trees, speciesOf, stride = 6) → Uint8Array (1 = edited) for packed [x, y, z, …] tiles (Realm Kit)
//
// A match is within `tol` metres (default 0.5) and the same species, so a small change to the planting (as T1 made)
// still finds the felled tree, and a different tree that happens to grow near the old stump is not taken for it.

export const EDITS_FORMAT = 'treekit-edits/1';
export const STATES_EDIT = Object.freeze(['stump', 'stump_broken', 'gone']);
export const LIE = Object.freeze(['felled', 'log', 'none']);
const CELL = 2;                                   // the lookup grid (metres)

export const treeId = (x, z, species) => `${species}@${Math.round(x * 10)}_${Math.round(z * 10)}`;
export function parseTreeId(id) {
  const at = id.lastIndexOf('@'), us = id.lastIndexOf('_');
  if (at < 0 || us < at) return null;
  return { species: id.slice(0, at), x: +id.slice(at + 1, us) / 10, z: +id.slice(us + 1) / 10 };
}
const cellOf = (x, z) => Math.floor(x / CELL) + ',' + Math.floor(z / CELL);
const round = (v, k = 1000) => Math.round(v * k) / k;

/** The tile keys ('i:j' at `size` metres) a record touches: the stump's tile and, when something lies there, the tiles
 *  under the lying trunk (it reaches ~0.75 × the tree's height along its fall). */
export function tilesOf(rec, size = 128) {
  const out = new Set([Math.floor(rec.x / size) + ':' + Math.floor(rec.z / size)]);
  if (rec.lie && rec.lie !== 'none') {
    const L = (rec.h || 10) * 0.8, dx = Math.sin(rec.fall || 0), dz = Math.cos(rec.fall || 0);
    for (let s = 0; s <= L; s += size / 2) out.add(Math.floor((rec.x + dx * s) / size) + ':' + Math.floor((rec.z + dz * s) / size));
    out.add(Math.floor((rec.x + dx * L) / size) + ':' + Math.floor((rec.z + dz * L) / size));
  }
  return [...out];
}

export function createTreeEdits(json = null) {
  const recs = new Map();                         // id → record
  const grid = new Map();                         // cell → Set(id)
  const fns = new Set();
  let version = 0;
  const index = rec => { const c = cellOf(rec.x, rec.z); (grid.get(c) || grid.set(c, new Set()).get(c)).add(rec.id); };
  const unindex = rec => { const s = grid.get(cellOf(rec.x, rec.z)); if (s) { s.delete(rec.id); if (!s.size) grid.delete(cellOf(rec.x, rec.z)); } };
  const emit = ev => { version++; ev.tiles = size => tilesOf(ev.rec, size); for (const f of [...fns]) { try { f(ev); } catch (e) { console.warn('treekit edits listener', e); } } };

  function clean(r) {
    const p = parseTreeId(r.id) || {};
    const rec = {
      id: r.id, sp: r.sp || p.species, x: r.x ?? p.x, z: r.z ?? p.z, h: +(r.h || 0),
      state: STATES_EDIT.includes(r.state) ? r.state : 'stump',
      fall: +(r.fall || 0), lie: LIE.includes(r.lie) ? r.lie : 'none', cause: r.cause || 'chop', t: r.t || 0,
    };
    if (r.y != null) rec.y = +r.y;
    if (!rec.sp || !isFinite(rec.x) || !isFinite(rec.z)) throw new Error('treekit edits: a record needs an id from treeId(x, z, species)');
    return rec;
  }
  function put(r, quiet) {
    const rec = clean(r), old = recs.get(rec.id);
    if (old) unindex(old);
    recs.set(rec.id, rec); index(rec);
    if (!quiet) emit({ type: 'set', rec, old });
    return rec;
  }

  const api = {
    get version() { return version; },
    get size() { return recs.size; },
    get: id => recs.get(id) || null,
    has: id => recs.has(id),
    list: () => [...recs.values()],
    set: r => put(r, false),
    remove(id) { const rec = recs.get(id); if (!rec) return false; unindex(rec); recs.delete(id); emit({ type: 'remove', rec }); return true; },
    /** The record for a tree of this species standing at (x, z), within tol metres; null when it was never touched. */
    match(x, z, species, tol = 0.5) {
      if (!recs.size) return null;
      const exact = recs.get(treeId(x, z, species)); if (exact) return exact;
      const i0 = Math.floor((x - tol) / CELL), i1 = Math.floor((x + tol) / CELL), j0 = Math.floor((z - tol) / CELL), j1 = Math.floor((z + tol) / CELL);
      let best = null, bd = tol * tol;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const s = grid.get(i + ',' + j); if (!s) continue;
        for (const id of s) { const r = recs.get(id); if (r.sp !== species) continue; const d = (r.x - x) ** 2 + (r.z - z) ** 2; if (d <= bd) { bd = d; best = r; } }
      }
      return best;
    },
    /** Every record within r metres of (x, z) (stumps and lying trunks to draw near the camera). */
    near(x, z, r) {
      const out = [];
      if (!recs.size) return out;
      if (recs.size < 64 || r > 400) { for (const rec of recs.values()) if ((rec.x - x) ** 2 + (rec.z - z) ** 2 <= r * r) out.push(rec); return out; }
      const i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const s = grid.get(i + ',' + j); if (!s) continue;
        for (const id of s) { const rec = recs.get(id); if ((rec.x - x) ** 2 + (rec.z - z) ** 2 <= r * r) out.push(rec); }
      }
      return out;
    },
    on(f) { fns.add(f); return () => fns.delete(f); },
    /** Compact and JSON-safe: [id, state, fall, lie, h, cause, t] per tree (position and species are in the id). */
    toJSON() {
      return { format: EDITS_FORMAT, trees: [...recs.values()].map(r => [r.id, r.state, round(r.fall), r.lie, round(r.h, 100), r.cause, r.t]) };
    },
    /** Add (or replace) records from another list's toJSON(); one 'load' event. */
    merge(j) {
      if (!j) return 0;
      if (j.format && j.format !== EDITS_FORMAT) throw new Error('treekit edits: unknown format ' + j.format);
      let n = 0;
      for (const row of j.trees || []) {
        const [id, state, fall, lie, h, cause, t] = Array.isArray(row) ? row : [row.id, row.state, row.fall, row.lie, row.h, row.cause, row.t];
        put({ id, state, fall, lie, h, cause, t }, true); n++;
      }
      if (n) { version++; for (const f of [...fns]) { try { f({ type: 'load', rec: null, tiles: () => [] }); } catch (e) { console.warn(e); } } }
      return n;
    },
    clear() { recs.clear(); grid.clear(); version++; for (const f of [...fns]) f({ type: 'load', rec: null, tiles: () => [] }); },
    /**
     * A game's own tree list through the edits: `list` = [{ id (species), x, z, h, … }]. → { standing (the untouched
     * trees, unchanged objects), extras: [{ id, state, x, z, h, rot, of }] } — stumps (state 'stump' / 'stump_broken'),
     * and what lies there ('felled' / 'log', rot = the turn that lays Tree Kit's lying piece along the fall).
     */
    filterList(list, { tol = 0.5 } = {}) {
      if (!recs.size) return { standing: list, extras: [] };
      const standing = [], extras = [];
      for (const t of list) {
        const rec = api.match(t.x, t.z, t.id, tol);
        if (!rec) { standing.push(t); continue; }
        extras.push(...piecesOf(rec, t));
      }
      return { standing, extras };
    },
    /** Packed tiles (stride floats per tree, x at 0 and z at 2): which trees have a record. speciesOf(i) → species id. */
    cutPacked(trees, speciesOf, stride = 6, tol = 0.5) {
      const n = trees.length / stride, cut = new Uint8Array(n);
      if (!recs.size) return cut;
      for (let i = 0; i < n; i++) if (api.match(trees[i * stride], trees[i * stride + 2], speciesOf(i), tol)) cut[i] = 1;
      return cut;
    },
  };
  if (json) api.merge(json);
  return api;
}

/** What a record leaves to draw: the stump (unless gone) and the lying piece. `t` (optional) = the tree as the game
 *  planted it ({ h, y, season … } carried over). The lying piece carries `fall` (the way it points) and rot = the turn
 *  about y for Tree Kit's 'felled' piece (built lying along +x from the cut, so fall − π/2). Any other lying piece
 *  ('log'): turn it by fall − built.lie (buildStoryTree returns `lie`, the direction it was built lying in). */
export function piecesOf(rec, t = {}) {
  const base = { ...t, id: rec.sp, x: rec.x, z: rec.z, h: rec.h || t.h, of: rec.id };
  const out = [];
  if (rec.state !== 'gone') out.push({ ...base, state: rec.state, rot: t.rot ?? 0 });
  if (rec.lie && rec.lie !== 'none') out.push({ ...base, state: rec.lie, rot: rec.fall - Math.PI / 2, fall: rec.fall, lying: true });
  return out;
}
