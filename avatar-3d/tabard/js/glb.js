// Tabard art review: read and rewrite .glb files without three.js (browser + Node). Used by the review kit builder
// (pull the painting out of a prop), the compare page (swap a returned painting into the site's prop, compare meshes)
// and the importer (put a repainted picture back into a prop).
//   parseGlb(u8) → { json, bin }             buildGlb({ json, bin }) → u8
//   glbImages(g) → [{ index, name, mime, bytes | null, uri | null }]
//   setImage(g, index, bytes, mime)            the image's data replaced in place (buffer re-packed); webp ↔ png handled
//   externalImages(g, nameOf)                  every embedded image becomes a file next to the .glb (uri), returns them
//   embedImages(g, read)                       the reverse: every uri image read (read(uri) → u8) and stored inside
//   glbStats(g) → { meshes, vertices, triangles, bbox: { min, max }, bones: [...], skinned, images }

const MAGIC = 0x46546c67, JSON_CHUNK = 0x4e4f534a, BIN_CHUNK = 0x004e4942;
const dec = new TextDecoder(), enc = new TextEncoder();

export function parseGlb(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8.length < 20 || dv.getUint32(0, true) !== MAGIC) throw new Error('not a .glb file');
  let p = 12, json = null, bin = new Uint8Array(0);
  while (p + 8 <= u8.length) {
    const len = dv.getUint32(p, true), type = dv.getUint32(p + 4, true), body = u8.subarray(p + 8, p + 8 + len);
    if (type === JSON_CHUNK) json = JSON.parse(dec.decode(body));
    else if (type === BIN_CHUNK && !bin.length) bin = body.slice();
    p += 8 + len;
  }
  if (!json) throw new Error('the .glb has no JSON part');
  return { json, bin };
}

const pad4 = n => (n + 3) & ~3;
export function buildGlb({ json, bin }) {
  if (json.buffers?.[0]) json.buffers[0].byteLength = bin.length;
  if (!bin.length && json.buffers?.length === 1 && !json.buffers[0].uri) delete json.buffers;
  let js = enc.encode(JSON.stringify(json));
  const jl = pad4(js.length), bl = pad4(bin.length);
  const total = 12 + 8 + jl + (bin.length ? 8 + bl : 0);
  const out = new Uint8Array(total), dv = new DataView(out.buffer);
  dv.setUint32(0, MAGIC, true); dv.setUint32(4, 2, true); dv.setUint32(8, total, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, JSON_CHUNK, true); out.set(js, 20); out.fill(0x20, 20 + js.length, 20 + jl);
  if (bin.length) { const q = 20 + jl; dv.setUint32(q, bl, true); dv.setUint32(q + 4, BIN_CHUNK, true); out.set(bin, q + 8); }
  return out;
}

function viewBytes(g, bvi) {
  const bv = g.json.bufferViews[bvi]; const o = bv.byteOffset || 0;
  return g.bin.subarray(o, o + bv.byteLength);
}

/** Re-pack the binary buffer from the bufferViews (after one changed), keeping 4-byte alignment. */
function repack(g, replace) {
  const views = g.json.bufferViews || [];
  const chunks = views.map((bv, i) => replace.has(i) ? replace.get(i) : viewBytes(g, i));
  let size = 0; for (const c of chunks) size = pad4(size) + c.length;
  const bin = new Uint8Array(pad4(size)); let o = 0;
  chunks.forEach((c, i) => { o = pad4(o); bin.set(c, o); views[i].byteOffset = o; views[i].byteLength = c.length; views[i].buffer = 0; o += c.length; });
  g.bin = bin;
  if (!g.json.buffers?.length) g.json.buffers = [{ byteLength: bin.length }];
  else g.json.buffers[0] = { ...g.json.buffers[0], byteLength: bin.length };
  delete g.json.buffers[0].uri;
}

export const sniffMime = u8 => u8[0] === 0x89 && u8[1] === 0x50 ? 'image/png'
  : u8[0] === 0xff && u8[1] === 0xd8 ? 'image/jpeg'
  : u8[0] === 0x52 && u8[1] === 0x49 && u8[8] === 0x57 && u8[9] === 0x45 ? 'image/webp' : 'application/octet-stream';

export function glbImages(g) {
  return (g.json.images || []).map((im, index) => ({
    index, name: im.name || null, uri: im.uri || null,
    bytes: im.bufferView != null ? viewBytes(g, im.bufferView) : null,
    mime: im.mimeType || (im.uri ? (/\.png$/i.test(im.uri) ? 'image/png' : /\.webp$/i.test(im.uri) ? 'image/webp' : 'image/jpeg') : null),
  }));
}

/** Point each texture at its image the right way for its format: webp through EXT_texture_webp, png/jpeg as `source`. */
function fixTextures(g) {
  const imgs = g.json.images || []; let webp = false;
  for (const t of g.json.textures || []) {
    const src = t.extensions?.EXT_texture_webp?.source ?? t.source;
    if (src == null) continue;
    const isWebp = imgs[src]?.mimeType === 'image/webp' || /\.webp$/i.test(imgs[src]?.uri || '');
    if (isWebp) { t.extensions = { ...(t.extensions || {}), EXT_texture_webp: { source: src } }; delete t.source; webp = true; }
    else { t.source = src; if (t.extensions) { delete t.extensions.EXT_texture_webp; if (!Object.keys(t.extensions).length) delete t.extensions; } }
  }
  const fix = (k) => {
    const l = (g.json[k] || []).filter(x => x !== 'EXT_texture_webp');
    if (webp) l.push('EXT_texture_webp');
    if (l.length) g.json[k] = l; else delete g.json[k];
  };
  fix('extensionsUsed');
  if (g.json.extensionsRequired) { const r = g.json.extensionsRequired.filter(x => x !== 'EXT_texture_webp'); if (r.length) g.json.extensionsRequired = r; else delete g.json.extensionsRequired; }
}

/** Replace image `index` with new picture bytes (png, webp or jpeg), stored inside the .glb. */
export function setImage(g, index, bytes, mime = sniffMime(bytes)) {
  const im = g.json.images[index];
  const views = g.json.bufferViews || (g.json.bufferViews = []);
  let bvi = im.bufferView;
  if (bvi == null) { bvi = views.length; views.push({ buffer: 0, byteOffset: 0, byteLength: 0 }); }
  repack(g, new Map([[bvi, bytes]]));
  delete im.uri; im.bufferView = bvi; im.mimeType = mime;
  fixTextures(g);
  return g;
}

/** Take every embedded image out to a file next to the .glb (`nameOf(i, image) → file name`). Returns [{ uri, bytes, mime }]. */
export function externalImages(g, nameOf) {
  const out = [], drop = new Set();
  (g.json.images || []).forEach((im, i) => {
    if (im.bufferView == null) return;
    const bytes = viewBytes(g, im.bufferView).slice(); const mime = im.mimeType || sniffMime(bytes);
    const uri = nameOf(i, im, mime);
    drop.add(im.bufferView); delete im.bufferView; im.uri = uri; delete im.mimeType;
    out.push({ index: i, uri, bytes, mime });
  });
  if (drop.size) {   // remove the image views (renumber the rest)
    const keep = g.json.bufferViews.map((_, i) => !drop.has(i)), remap = []; let n = 0;
    keep.forEach((k, i) => { remap[i] = k ? n++ : -1; });
    const chunks = g.json.bufferViews.map((_, i) => viewBytes(g, i).slice());
    g.json.bufferViews = g.json.bufferViews.filter((_, i) => keep[i]);
    const newChunks = chunks.filter((_, i) => keep[i]);
    for (const a of g.json.accessors || []) if (a.bufferView != null) a.bufferView = remap[a.bufferView];
    for (const im of g.json.images || []) if (im.bufferView != null) im.bufferView = remap[im.bufferView];
    g.bin = new Uint8Array(0); repack(g, new Map(newChunks.map((c, i) => [i, c])));
  }
  fixTextures(g);
  return out;
}

/** Put every image that is a file next to the .glb (uri) back inside it. `read(uri)` → Uint8Array (or null: left alone). */
export async function embedImages(g, read) {
  for (const [i, im] of (g.json.images || []).entries()) {
    if (!im.uri || /^data:/.test(im.uri)) continue;
    const b = await read(decodeURIComponent(im.uri)); if (b) setImage(g, i, b);
  }
  return g;
}

const COMP = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const NCOMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

/** Counts and size of a .glb, for "did the mesh change?" (bbox from the POSITION min / max with node transforms ignored). */
export function glbStats(g) {
  const J = g.json; let vertices = 0, triangles = 0; const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const m of J.meshes || []) for (const p of m.primitives || []) {
    const pa = J.accessors?.[p.attributes?.POSITION]; if (!pa) continue;
    vertices += pa.count;
    if ((p.mode ?? 4) === 4) triangles += Math.floor((p.indices != null ? J.accessors[p.indices].count : pa.count) / 3);
    if (pa.min && pa.max) for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], pa.min[k]); max[k] = Math.max(max[k], pa.max[k]); }
  }
  const bones = [...new Set((J.skins || []).flatMap(s => s.joints.map(j => J.nodes[j]?.name || `#${j}`)))];
  return { meshes: (J.meshes || []).length, vertices, triangles, bbox: { min, max }, bones, skinned: !!(J.skins || []).length,
    images: (J.images || []).length, animations: (J.animations || []).length };
}

/** An accessor's values as a typed array (float / int; normalized ints are left as stored). For the Blender-less checks. */
export function readAccessor(g, ai) {
  const a = g.json.accessors[ai], bv = g.json.bufferViews[a.bufferView];
  const n = NCOMP[a.type], cs = COMP[a.componentType], stride = bv.byteStride || n * cs;
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0);
  const dv = new DataView(g.bin.buffer, g.bin.byteOffset, g.bin.byteLength);
  const out = new Float64Array(a.count * n);
  const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
  for (let i = 0; i < a.count; i++) for (let k = 0; k < n; k++) out[i * n + k] = dv[get](base + i * stride + k * cs, true);
  return out;
}
