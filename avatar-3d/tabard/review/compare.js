// Tabard art review: compare an artist's returned files with the files on the site (browser).
//   openZip(bytes) → source            a returned zip as { name, files: Map(path → { size, bytes() }), manifest? }
//   compareSource(source, { at }) → report   { kit, manifest, changes: [...], unchanged, notSent, warnings, overrides(body), masks }
// A "source" can also come from somewhere else (the art submissions page loads one from the server): any object with
// `files` (a Map of kit paths → { size, bytes: async () => Uint8Array }) and optionally `manifest`.
import { readZip, stripRoot } from '../js/zip.js';
import { parseGlb, buildGlb, glbImages, setImage, embedImages, glbStats, sniffMime } from '../js/glb.js';

const dec = new TextDecoder();
export async function sha1(u8) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-1', u8));
  return [...h].map(b => b.toString(16).padStart(2, '0')).join('');
}

const IGNORE = /(^|\/)(README\.(txt|md)|CONTENTS\.txt|manifest\.json)$/i;
/** Shown on every changed paint sheet (kit v2) and once above the list. */
export const SHEET_NOTE = 'Paint sheets are projected onto the model after the owner approves; the 3D view shows the old texture for those pieces until then.';
const NOT_GAME = /\.(psd|psb|kra|xcf|blend\d*|tif?f|bak|tmp|spp|txt|md)$/i;

/** A returned zip as a source. */
export function openZip(bytes, name = 'zip') {
  const entries = stripRoot(readZip(bytes));
  const files = new Map(entries.map(e => [e.path, { size: e.size, bytes: e.bytes }]));
  return { name, files };
}

async function loadImageFrom(bytes, mime) {
  const blob = new Blob([bytes], { type: mime || 'image/png' });
  return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
}
function pixels(bmp, w = bmp.width, h = bmp.height) {
  const c = new OffscreenCanvas(w, h); const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0, w, h); return g.getImageData(0, 0, w, h);
}

/** Pixels that differ by more than `tol` in any channel (webp vs png decoding differs by a few levels). */
export function diffImages(a, b, tol = 12) {
  const w = a.width, h = a.height, A = a.data, B = b.data;
  const mask = new Uint8Array(w * h); let n = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0, p = 0; p < w * h; p++, i += 4) {
    const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]), Math.abs(A[i + 3] - B[i + 3]));
    if (d > tol) { mask[p] = 1; n++; const x = p % w, y = (p / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return { mask, w, h, changed: n, share: n / (w * h), box: n ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : null };
}

/** The mask as a picture: white where changed, grown by `grow` pixels so thin strokes still show on the model. */
export function maskCanvas(d, grow = 2, clip = null) {
  const c = document.createElement('canvas'); c.width = d.w; c.height = d.h;
  const g = c.getContext('2d'); const im = g.createImageData(d.w, d.h);
  const inClip = clip ? (() => { const m = new Uint8Array(d.w * d.h); for (const [x, y, w, h] of clip) for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) m[yy * d.w + xx] = 1; return m; })() : null;
  for (let p = 0; p < d.w * d.h; p++) {
    if (!d.mask[p] || (inClip && !inClip[p])) continue;
    const x = p % d.w, y = (p / d.w) | 0;
    for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) {
      const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= d.w || yy >= d.h) continue;
      const q = (yy * d.w + xx) * 4; im.data[q] = im.data[q + 1] = im.data[q + 2] = im.data[q + 3] = 255;
    }
  }
  g.putImageData(im, 0, 0); return c;
}

async function fetchBytes(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} for ${url}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** Read the kit's manifest from the source, else the copy kept on the site (review-kit/<zip>.manifest.json). */
async function findManifest(src, at) {
  if (src.manifest) return { manifest: src.manifest, from: 'given' };
  const m = src.files.get('manifest.json');
  if (m) { try { return { manifest: JSON.parse(dec.decode(await m.bytes())), from: 'zip' }; } catch { /* broken: use the site's */ } }
  try {
    const latest = await fetch(at('review-kit/latest.json')).then(r => r.json());
    const mf = await fetch(at('review-kit/' + latest.file.replace(/\.zip$/, '.manifest.json'))).then(r => r.json());
    return { manifest: mf, from: 'site' };
  } catch { return { manifest: null, from: null }; }
}

/**
 * Compare a source with the site. `at(path)` turns a path inside avatar-3d/tabard/ into a URL.
 * Each change: { path, kind, status: 'changed' | 'added' | 'unknown' | 'ignored', rec (manifest row), bytes, warnings: [], info: [],
 *   texture?: { orig, mine, diff, size, origSize }, mesh?: { orig, mine } }.
 * Kit v2: a paint sheet (kind 'paint-sheet') is compared with the Codex sheet on the site (ref/…png) like a texture; it may
 * come back as .jpg (its kit name) or .png (the manifest's `alt` row). Its outline ('sheet-outline') is only a guide.
 */
export async function compareSource(src, { at }) {
  const { manifest, from } = await findManifest(src, at);
  const warnings = [];
  if (!manifest) throw new Error('This zip has no manifest.json and the site has no kit list to compare with.');
  if (from === 'site') warnings.push('The zip has no manifest.json, so it was compared with the newest kit on the site.');
  const rows = new Map(manifest.files.map(f => [f.path, f]));
  const changes = [], unchanged = [], notSent = [];
  for (const [path, f] of src.files) {
    if (IGNORE.test(path)) continue;
    const rec = rows.get(path);
    if (!rec) {
      const bytes = await f.bytes();
      changes.push({ path, kind: NOT_GAME.test(path) ? 'other' : /\.png$/i.test(path) ? 'picture' : /\.glb$/i.test(path) ? 'model' : 'other',
        status: NOT_GAME.test(path) ? 'ignored' : 'unknown', bytes, warnings: NOT_GAME.test(path) ? [] : ['The game has no file by this name. Was it renamed? Keep the original names.'] });
      continue;
    }
    const bytes = await f.bytes();
    if (await sha1(bytes) === rec.sha1) { unchanged.push(path); continue; }
    changes.push({ path, kind: rec.kind, status: 'changed', rec, bytes, warnings: [], info: [] });
  }
  for (const r of manifest.files) if (!r.alt && !src.files.has(r.path) && !manifest.files.some(a => a.alt === r.path && src.files.has(a.path))) notSent.push(r.path);
  // the same piece changed as a sheet AND as a texture / model: the sheet wins on import
  const sheetsChanged = new Map(changes.filter(c => c.kind === 'paint-sheet').map(c => [c.rec.alt || c.path, c]));
  for (const c of changes) {
    if (c.kind === 'paint-sheet') {
      c.info.push(SHEET_NOTE);
      const both = changes.filter(o => o.rec?.sheet === (c.rec.alt || c.path) && o.kind !== 'paint-sheet');
      if (both.length) c.warnings.push(`You also changed ${both.map(o => o.path).join(', ')}. The sheet wins: that file will be made again from this sheet.`);
      if (c.rec.alt && sheetsChanged.has(c.rec.alt) && src.files.has(c.rec.alt)) c.warnings.push(`Sent as ${c.rec.alt.split('/').pop()} too; the .png is the one used.`);
    } else if (c.rec?.sheet && sheetsChanged.has(c.rec.sheet)) c.warnings.push(`Its paint sheet (${c.rec.sheet.split('/').pop()}) changed too. The sheet wins: this file will be made again from the sheet, so these changes are not used.`);
    if (c.kind === 'sheet-outline') c.info.push('The outline is only a guide layer for painting the sheet; it is not used by the game.');
  }
  // details
  for (const c of changes) {
    try {
      if (c.kind === 'body-painting' || c.kind === 'prop-painting' || c.kind === 'paint-sheet') await textureDetail(c, at);
      else if (c.kind === 'prop' || c.kind === 'body') await meshDetail(c, at, src);
      else if (c.kind === 'scene') c.warnings.push('The Blender scene is only for looking; the game does not use it. Fine to send.');
    } catch (e) { c.warnings.push('Could not read this file: ' + e.message); c.broken = true; }
  }
  return { manifest, kitFrom: from, changes, unchanged, notSent, warnings };
}

async function siteImage(rec, at) {
  const [file, frag] = rec.source.split('#');
  const bytes = await fetchBytes(at(file));
  if (!frag) return { bytes, mime: sniffMime(bytes) || 'image/webp' };
  const im = glbImages(parseGlb(bytes))[+frag.replace('image', '')];
  return { bytes: im.bytes, mime: im.mime };
}

async function textureDetail(c, at) {
  const o = await siteImage(c.rec, at);
  const ob = await loadImageFrom(o.bytes, o.mime);
  let mb;
  try { mb = await loadImageFrom(c.bytes, sniffMime(c.bytes) || 'image/png'); } catch { throw new Error(`it is not a picture this browser can open (save it as ${c.kind === 'paint-sheet' ? 'JPEG or PNG' : 'PNG'})`); }
  if (mb.width !== ob.width || mb.height !== ob.height) c.warnings.push(`Size changed: ${ob.width}×${ob.height} → ${mb.width}×${mb.height}. Keep the original size; it will be scaled back.`);
  const op = pixels(ob), mp = pixels(mb, ob.width, ob.height);
  c.texture = { orig: op, mine: mp, diff: diffImages(op, mp), origSize: [ob.width, ob.height], size: [mb.width, mb.height] };
  if (!c.texture.diff.changed) c.warnings.push(c.kind === 'paint-sheet' ? 'The file changed but the picture looks the same (a save again?). It is skipped on import.' : 'The file changed but the picture looks the same (only tiny colour shifts).');
  if (c.rec.alpha) {   // a see-through piece: did the alpha survive?
    let opaque = true; for (let i = 3; i < mp.data.length; i += 4) if (mp.data[i] < 250) { opaque = false; break; }
    if (opaque) c.warnings.push('The see-through parts are gone (no alpha in the PNG). Save it with transparency.');
  }
}

async function meshDetail(c, at, src) {
  const orig = parseGlb(await fetchBytes(at(c.rec.source)));
  let mine;
  try { mine = parseGlb(c.bytes); } catch { throw new Error('it is not a .glb file (export as glTF Binary)'); }
  const so = glbStats(orig), sm = glbStats(mine);
  c.mesh = { orig: so, mine: sm };
  if (c.kind === 'body') {
    const lost = so.bones.filter(b => !sm.bones.includes(b)), extra = sm.bones.filter(b => !so.bones.includes(b));
    if (!sm.skinned) c.warnings.push('The body is no longer skinned to its bones: it will not animate.');
    if (lost.length) c.warnings.push(`Bones renamed or removed: ${lost.slice(0, 8).join(', ')}${lost.length > 8 ? '…' : ''}. This won't animate.`);
    if (extra.length) c.warnings.push(`New bones: ${extra.slice(0, 8).join(', ')}. The game's animations do not move them.`);
    const names = n => (n.json.nodes || []).filter(x => x.mesh != null).map(x => x.name);
    const lostParts = names(orig).filter(n => !names(mine).includes(n));
    if (lostParts.length) c.warnings.push(`Parts missing or renamed: ${lostParts.join(', ')} (the game turns these on and off by name).`);
  } else if (sm.skinned && !so.skinned) c.warnings.push('This piece now has its own skeleton. Export only the piece (Selected Objects).');
  if (!sm.triangles) c.warnings.push('No mesh found in this file.');
  const dim = s => s.bbox.max.map((v, k) => v - s.bbox.min[k]);
  const dO = dim(so), dM = dim(sm);
  if (dO.some((v, k) => Math.abs(dM[k] - v) > Math.max(0.05, v * 0.25))) c.warnings.push('The size changed a lot. It is placed on its bone by numbers we keep, so it may sit in the wrong spot.');
  if (sm.animations) c.warnings.push('The file carries animations; they are ignored (turn Animation off when exporting).');
  void src;
}

/**
 * The asset overrides for createTabard (js/asset-overrides.js) for one body: body paintings as PNG blobs, props as
 * .glb blobs with the new painting inside (or the new mesh with its painting). Returned with the masks per key.
 */
export async function buildOverrides(report, src, at, body) {
  const out = {}, masks = {}, changedProps = new Set(), changedPaint = new Set();
  const url = (b, type) => URL.createObjectURL(new Blob([b], { type }));
  for (const c of report.changes) {
    if (c.status !== 'changed' || c.broken) continue;
    if (c.kind === 'body-painting' && c.rec.body === body) {
      const key = `models/${body}/${c.rec.outfit}.webp`;
      out[key] = url(c.bytes, 'image/png'); masks[key] = c.texture?.diff; changedPaint.add(c.rec.outfit);
    }
    if (c.kind === 'body' && c.rec.body === body) { out[`models/${body}.glb`] = url(c.bytes, 'model/gltf-binary'); masks[`models/${body}.glb`] = 'mesh'; }
    if (c.kind === 'prop' || c.kind === 'prop-painting') changedProps.add(c.rec.prop);
  }
  for (const pid of changedProps) {
    const meshC = report.changes.find(c => c.kind === 'prop' && c.rec.prop === pid && c.status === 'changed' && !c.broken);
    const paints = report.changes.filter(c => c.kind === 'prop-painting' && c.rec.prop === pid && c.status === 'changed' && !c.broken);
    const site = parseGlb(await fetchBytes(at(`models/props/${pid}.glb`)));
    const siteImgs = glbImages(site);
    let g = meshC ? parseGlb(meshC.bytes) : site;
    if (meshC) {   // his model: pictures he linked by name come from his zip, else the site's painting
      const byName = new Map(paints.map(p => [p.path.split('/').pop(), p.bytes]));
      await embedImages(g, async uri => byName.get(uri.split('/').pop()) || (await src.files.get('props/' + uri.split('/').pop())?.bytes()) || siteImgs[0]?.bytes || null);
    }
    for (const p of paints) if (g.json.images?.[p.rec.image]) setImage(g, p.rec.image, p.bytes, 'image/png');
    const key = `models/props/${pid}.glb`;
    out[key] = url(buildGlb(g), 'model/gltf-binary');
    masks[key] = meshC ? 'mesh' : (paints[0]?.texture?.diff || 'mesh');
  }
  return { overrides: out, masks, changedProps, changedPaint };
}
