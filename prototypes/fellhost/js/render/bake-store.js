// Fellhost — keep baked troop types between visits (2026-12-17, for Crownmarch R3: "bake each unit kind only when it
// first appears + keep bakes in IndexedDB"). A bake (vat-bake.js: the vertex-animation textures, the simplified
// geometry, the painted atlas; army-far.js: the far cards' pictures and their mips) is turned into plain typed arrays,
// gzipped (the browser's own CompressionStream), and stored in IndexedDB under a key that names everything it was made
// from (troop look, faction, triangle budget, card size, the game's stamp). The next visit reads it back in ~0.1 s
// instead of baking for 1–3 s. Anything that fails (private window, no IndexedDB, quota) just bakes as before.
//
//   const store = createBakeStore({ name: 'crownmarch-bakes', stamp: 'r3-1' })
//   await store.get(key) → { vat, imp } | null        await store.put(key, { vat, imp })     store.clear()
//   bakeKey(troop, faction, budget, cellW) → the key string
import * as THREE from 'three';
import { markPainted } from '../../../../shared/texfilter.js';

/** Bumped when the stored form changes (old entries are then never read). */
export const BAKE_FORMAT = 1;
export const bakeKey = (troop, faction, budget, cellW) => JSON.stringify([BAKE_FORMAT, troop.id, troop.look || null, troop.mount || null, troop.monster || null, faction, budget, cellW]);

async function gz(buf) {
  if (typeof CompressionStream === 'undefined') return { raw: true, data: buf };
  const s = new Blob([buf]).stream().pipeThrough(new CompressionStream('gzip'));
  return { raw: false, data: await new Response(s).arrayBuffer() };
}
async function gunz(o) {
  if (o.raw) return o.data;
  const s = new Blob([o.data]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(s).arrayBuffer();
}
const TYPES = { Float32Array, Uint16Array, Uint32Array, Uint8Array, Uint8ClampedArray };
/** typed arrays → one packed buffer + a table of where each sits */
function pack(arrays) {
  let n = 0; const table = [];
  for (const [name, a] of arrays) { table.push({ name, type: a.constructor.name, at: n, len: a.length }); n += a.byteLength; n = (n + 3) & ~3; }
  const out = new Uint8Array(n);
  for (const t of table) { const a = arrays.find(q => q[0] === t.name)[1]; out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), t.at); }
  return { table, buf: out.buffer };
}
function unpack({ table }, buf) {
  const m = {};
  for (const t of table) { const T = TYPES[t.type]; m[t.name] = new T(buf.slice(t.at, t.at + t.len * T.BYTES_PER_ELEMENT)); }
  return m;
}

/** A bake → a plain record (null when it cannot be stored, e.g. the atlas canvas is tainted). */
export async function serialiseBake({ vat, imp, troop }) {
  const g = vat.geometry, A = n => g.getAttribute(n).array;
  const cv = vat.atlas.image;
  const atlasPx = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
  const arrays = [['position', A('position')], ['normal', A('normal')], ['uv', A('uv')], ['color', A('color')], ['team', A('team')], ['vid', A('vid')], ['index', g.index.array],
    ['pos', vat.pos.image.data], ['nrm', vat.nrm.image.data], ['atlas', atlasPx]];
  imp.colour.texture.mipmaps.forEach((m, i) => arrays.push(['col' + i, m.data]));
  imp.normal.texture.mipmaps.forEach((m, i) => arrays.push(['nrmi' + i, m.data]));
  const p = pack(arrays);
  const z = await gz(p.buf);
  const meta = {
    vat: { clips: vat.clips, frames: vat.frames, width: vat.width, rows: vat.rows, height: vat.height, reach: vat.reach, deadBox: vat.deadBox, stats: vat.stats, texW: vat.pos.image.width, texH: vat.pos.image.height, atlasW: cv.width, atlasH: cv.height },
    imp: { cols: imp.cols, cellW: imp.cellW, cellH: imp.cellH, width: imp.width, height: imp.height, worldW: imp.worldW, worldH: imp.worldH, base: imp.base, columns: imp.columns, deadCard: imp.deadCard, mips: imp.mips, teamGrey: imp.teamGrey,
      levels: imp.colour.texture.mipmaps.map(m => [m.width, m.height]) },
    troop, table: p.table,
  };
  return { meta, z };
}

/** A stored record → { vat, imp, troop } with fresh three.js textures and geometry. */
export async function restoreBake(rec) {
  const buf = await gunz(rec.z), m = unpack(rec.meta, buf), V = rec.meta.vat, I = rec.meta.imp;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(m.uv, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(m.color, 3));
  geometry.setAttribute('team', new THREE.BufferAttribute(m.team, 1));
  geometry.setAttribute('vid', new THREE.BufferAttribute(m.vid, 1));
  geometry.setIndex(new THREE.BufferAttribute(m.index, 1));
  geometry.computeBoundingBox();
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3.5);
  const dt = data => { const t = new THREE.DataTexture(data, V.texW, V.texH, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  const cv = document.createElement('canvas'); cv.width = V.atlasW; cv.height = V.atlasH;
  cv.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(m.atlas.buffer), V.atlasW, V.atlasH), 0, 0);
  const atlas = new THREE.CanvasTexture(cv);
  atlas.flipY = false; atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 2; atlas.generateMipmaps = true; atlas.minFilter = THREE.LinearMipmapLinearFilter;
  markPainted(atlas);
  const vat = { geometry, pos: dt(m.pos), nrm: dt(m.nrm), atlas, clips: V.clips, frames: V.frames, width: V.width, rows: V.rows, height: V.height, reach: V.reach, deadBox: V.deadBox, stats: { ...V.stats, restored: true } };
  const tex = (prefix, srgb) => {
    const lv = I.levels.map(([w, h], i) => ({ data: m[prefix + i], width: w, height: h }));
    const t = new THREE.DataTexture(lv[0].data, lv[0].width, lv[0].height, THREE.RGBAFormat);
    t.mipmaps = lv; if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.generateMipmaps = false; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
    return t;
  };
  const imp = { colour: { texture: tex('col', true) }, normal: { texture: tex('nrmi', false) }, cols: I.cols, cellW: I.cellW, cellH: I.cellH, width: I.width, height: I.height, worldW: I.worldW, worldH: I.worldH, base: I.base, columns: I.columns, deadCard: I.deadCard, mips: I.mips, teamGrey: I.teamGrey };
  return { vat, imp, troop: rec.meta.troop };
}

export function createBakeStore({ name = 'fellhost-bakes', stamp = '' } = {}) {
  let dbp = null;
  const open = () => (dbp ||= new Promise((res, rej) => {
    if (typeof indexedDB === 'undefined') { rej(new Error('no IndexedDB')); return; }
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => r.result.createObjectStore('bakes');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  }));
  const tx = async (mode, f) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction('bakes', mode), s = t.objectStore('bakes'); const q = f(s); t.oncomplete = () => res(q?.result); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
  const full = key => stamp + '|' + key;
  const stats = { hits: 0, misses: 0, puts: 0, failed: 0, readMs: 0 };
  return {
    stats,
    async get(key) {
      try {
        const t0 = performance.now();
        const rec = await tx('readonly', s => s.get(full(key)));
        if (!rec) { stats.misses++; return null; }
        const out = await restoreBake(rec);
        stats.hits++; stats.readMs += performance.now() - t0;
        return out;
      } catch (e) { stats.failed++; return null; }
    },
    async put(key, baked) {
      try { const rec = await serialiseBake(baked); await tx('readwrite', s => s.put(rec, full(key))); stats.puts++; return true; } catch (e) { stats.failed++; return false; }
    },
    async clear() { try { await tx('readwrite', s => s.clear()); return true; } catch { return false; } },
    /** Drop entries from older stamps (another version of the game). */
    async prune() {
      try { const db = await open(); await new Promise((res) => { const t = db.transaction('bakes', 'readwrite'), s = t.objectStore('bakes'); const c = s.openCursor(); c.onsuccess = () => { const cur = c.result; if (!cur) return; if (!String(cur.key).startsWith(stamp + '|')) cur.delete(); cur.continue(); }; t.oncomplete = res; t.onerror = res; }); } catch { /* fine */ }
    },
  };
}
