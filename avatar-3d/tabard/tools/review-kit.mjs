#!/usr/bin/env node
// Tabard art review kit (v2): a zip of bodies, armour sets, their textures AND their paint sheets, for an artist to look
// at and repaint in Photoshop and Blender. See review/README.md (owner) and the README.txt inside the zip (artist).
//
//   node tools/review-kit.mjs [--warrior highmoor] [--weapon wpn_gsword_highland_2h]
//                             [--sets stonereach,nightjar:wpn_dagger_fang:male,bellflower]   (id[:weapon[:male|female]])
//                             [--out review-kit/tabard-review-kit-<date>.zip] [--limit <bytes>] [--no-blend] [--no-skin]
//
// Why v2 (artist feedback 2026-12-03): a final texture is a camera projection of a painted view sheet — a jumble of UV
// islands with mirrored, ragged panels — so it is a poor thing to paint on. The kit now carries each piece's PAINT
// SHEET (the 4-view picture that looks like the object, ref/prop_<id>/paint.png or ref/<body>/<outfit>.png) with its
// clay guide layer, and plain names everywhere (paint-sheets/helmet_sallet_highmoor.jpg …, CONTENTS.txt). The importer
// projects a changed sheet back onto the model with the usual bake (tools/review-rebake.sh).
//
// Inside the zip (folder tabard-review-kit-<date>/):
//   README.txt, CONTENTS.txt (every piece by what it is), manifest.json (every file: sha1, kind, what it is, sets, items)
//   sets.blend                        the four characters in their sets, idle (tools/blender/tb_review_scene.py)
//   paint-sheets/<slot>_<piece>.jpg   the sheet (JPEG q93, no colour subsampling: the PNGs would be ~47 MB for 40 sheets)
//   paint-sheets/<slot>_<piece>_outline.png   the clay render moved onto the painted figures (guide layer, grey + alpha)
//   textures/bodies/<body>/<outfit>.png, textures/props/<id>.png   the final textures (lossless PNG of the game's WebP)
//   bodies/male.glb, female.glb; props/<id>.glb (each links ../textures/props/<id>.png by name)
// A sheet may come back as .jpg (same name) or .png (the manifest has a row for the .png name too, `alt`).
// --limit (default none): the first set always goes in (or the build fails); later sets go in whole or not at all.
// Writes the zip, its .manifest.json copy next to it, review-kit/latest.json (what the compare page links to).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync, spawnSync } from 'node:child_process';
import { writeZip } from '../js/zip.js';
import { T, REPO, sha1, rel, pyImages } from './review-lib.mjs';
import { parseGlb, buildGlb, externalImages, glbStats } from '../js/glb.js';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const flag = k => args.includes('--' + k);
const now = new Date(), DATE = opt('date', `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
const VERSION = opt('version', DATE);
// the four sets (owner 2026-12-03: one complete set per material, each with its helmet and a weapon; man / woman mix)
const DEFAULTS = { highmoor: ['wpn_gsword_highland_2h', 'male'], stonereach: ['wpn_mace_sixfold', 'female'], nightjar: ['wpn_dagger_fang', 'male'], bellflower: ['staff_oak', 'female'] };
const spec = (s, i) => { const [id, w, b] = s.split(':'); return { id, weapon: w || DEFAULTS[id]?.[0] || null, body: b || DEFAULTS[id]?.[1] || (i % 2 ? 'female' : 'male') }; };
const FIRST = { ...spec(opt('warrior', 'highmoor'), 0), body: 'male' };
if (opt('weapon')) FIRST.weapon = opt('weapon');
const EXTRA = (opt('sets', 'stonereach,nightjar,bellflower') || '').split(',').filter(Boolean).map((s, i) => spec(s, i + 1));
const LIMIT = opt('limit') ? +opt('limit') : Infinity;
const OUT = path.resolve(T, opt('out', `review-kit/tabard-review-kit-${VERSION}.zip`));
const NO_BLEND = flag('no-blend');
const ROOT = `tabard-review-kit-${VERSION}`;   // the folder inside the zip
const STAGE = path.join(T, 'build', 'review-kit', ROOT);
const BLEND = 'sets.blend';

const items = JSON.parse(fs.readFileSync(path.join(T, 'data/items.json'), 'utf8'));
const props = JSON.parse(fs.readFileSync(path.join(T, 'data/props.json'), 'utf8')).props;
const regions = JSON.parse(fs.readFileSync(path.join(T, 'data/regions.json'), 'utf8'));

// ------------------------------------------------------------------ plain words
const SLOT_ORDER = ['head', 'shoulders', 'back', 'chest', 'tabard', 'belt', 'bracers', 'hands', 'legs', 'feet', 'mainhand', 'offhand'];
// the sheet's file name starts with what the piece is (owner: "sallet means nothing to him")
const SLOT_WORD = { head: 'helmet', shoulders: 'shoulders', back: 'cape', tabard: 'tabard', chest: 'chest', belt: 'belt', bracers: 'bracers', hands: 'gloves-cuff', legs: 'legs', feet: 'boots-cuff', mainhand: 'weapon', offhand: 'shield' };
const SLOT_PLAIN = { head: 'Helmet', shoulders: 'Shoulder guards', back: 'Cape', tabard: 'Tabard', chest: 'Chest piece', belt: 'Belt', bracers: 'Bracers', hands: 'Glove cuffs', legs: 'Leg piece', feet: 'Boot cuffs', mainhand: 'Weapon', offhand: 'Shield' };
const PAINT_AREA = { chest: 'chest and upper arms', legs: 'hips and thighs', hands: 'forearms and hands', feet: 'shins and feet' };
const BODY_WORD = { male: 'man', female: 'woman' };
const MATERIAL = s => (/\((\w+)\)/.exec(items.sets[s]?.name || '') || [])[1] || '';
const setPlain = s => `${items.sets[s].name.replace(/\s*\(.*\)$/, '')}${MATERIAL(s) ? ' ' + MATERIAL(s) : ''}`;   // "Highmoor plate"

// ------------------------------------------------------------------ what each set needs
function kitSet({ id, weapon, body }) {
  const s = items.sets[id]; if (!s) throw new Error(`no set "${id}" in data/items.json`);
  let list = s.items.filter(i => items.items[i]);
  if (weapon) {
    if (!items.items[weapon]) throw new Error(`no item "${weapon}"`);
    list = list.filter(i => !['mainhand', 'offhand'].includes(items.items[i].slot)).concat(weapon);
  }
  const skipped = list.filter(i => items.items[i].fal);   // fal.ai items live outside Tabard: not in the kit
  list = list.filter(i => !items.items[i].fal);
  list.sort((a, b) => SLOT_ORDER.indexOf(items.items[a].slot) - SLOT_ORDER.indexOf(items.items[b].slot));
  const paints = [...new Set(list.map(i => items.items[i].paint).filter(Boolean))];
  const propIds = [...new Set(list.flatMap(i => [].concat(items.items[i].attach || [])))];
  const weaponName = weapon ? items.items[weapon].name : null;
  return { id, body, weapon, name: setPlain(id) + (weaponName ? ` + ${weaponName}` : ''), plain: setPlain(id), material: MATERIAL(id), items: list, paints, props: propIds, skipped };
}

// ------------------------------------------------------------------ staging
fs.rmSync(path.join(T, 'build', 'review-kit'), { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });
const files = new Map();     // kit path → record
const deflated = p => zlib.deflateRawSync(fs.readFileSync(path.join(STAGE, p)), { level: 9 }).length;
function addFile(kp, rec) {
  if (files.has(kp)) { const f = files.get(kp); rec.sets?.forEach(s => f.sets.add(s)); rec.items?.forEach(s => f.items.add(s)); return f; }
  const f = { path: kp, ...rec, sets: new Set(rec.sets || []), items: new Set(rec.items || []) };
  files.set(kp, f); return f;
}
const onDisk = kp => !files.get(kp)?.alt;
const zipCost = list => list.filter(onDisk).reduce((s, kp) => s + Math.min(deflated(kp), fs.statSync(path.join(STAGE, kp)).size) + 30 + 46 + 2 * kp.length + ROOT.length * 2 + 2, 22);

function stageBodies() {
  const out = [];
  for (const body of ['male', 'female']) {
    const src = path.join(T, 'models', body + '.glb'), kp = `bodies/${body}.glb`;
    fs.mkdirSync(path.join(STAGE, 'bodies'), { recursive: true });
    fs.copyFileSync(src, path.join(STAGE, kp));
    const st = glbStats(parseGlb(fs.readFileSync(src)));
    addFile(kp, { kind: 'body', body, source: rel(src), sourceSha1: sha1(fs.readFileSync(src)), piece: `Body (${BODY_WORD[body]})`,
      what: `${body === 'male' ? 'Man' : 'Woman'} body: rigged and skinned, ${st.bones.length} bones, ${st.triangles} triangles (all swap-in pieces included)` });
    out.push(kp);
  }
  return out;
}

/** A paint sheet + its outline (guide layer); the .png name is listed too (`alt`), so either comes back. */
function stageSheet(name, { src, base, mask, views, rec }) {
  const kp = `paint-sheets/${name}.jpg`, ol = `paint-sheets/${name}_outline.png`;
  if (files.has(kp)) return [kp, ol];
  const [r] = pyImages([{ op: 'sheet', paint: src, base, mask, views, out: path.join(STAGE, kp), outline: path.join(STAGE, ol) }]);
  const srcBytes = fs.readFileSync(src);
  addFile(kp, { kind: 'paint-sheet', ...rec, source: rel(src), sourceSha1: sha1(srcBytes), size: r.size, outline: ol, png: `paint-sheets/${name}.png`,
    what: `${rec.piece}: paint sheet (front, side, back, other side; ${r.size.join('×')})` });
  addFile(`paint-sheets/${name}.png`, { kind: 'paint-sheet', ...rec, alt: kp, source: rel(src), sourceSha1: sha1(srcBytes), size: r.size, outline: ol,
    sha1: sha1(srcBytes), bytes: srcBytes.length, what: `${rec.piece}: paint sheet saved as PNG (the same sheet as ${name}.jpg)` });
  addFile(ol, { kind: 'sheet-outline', of: kp, piece: rec.piece, source: rel(base), warped: r.warped,
    what: `${rec.piece}: clay outline of the paint sheet (a guide layer, lined up with the sheet)` });
  return [kp, ol];
}

function stagePainting(body, outfit, ks) {
  const src = path.join(T, 'models', body, outfit + '.webp');
  const kp = `textures/bodies/${body}/${outfit}.png`;
  const used = ks ? ks.items.filter(i => items.items[i].paint === outfit).map(i => items.items[i].slot) : [];
  const areas = used.map(s => PAINT_AREA[s]).filter(Boolean);
  const piece = outfit === 'skin' ? `Bare skin (${BODY_WORD[body]})`
    : `Body painting: ${ks.plain}${/_robe$/.test(outfit) ? ' robe' : ''}, ${BODY_WORD[body]}${areas.length ? ` (${areas.join(', ')})` : ''}`;
  const out = [kp];
  if (!files.has(kp)) {
    const [r] = pyImages([{ op: 'png', in: src, out: path.join(STAGE, kp) }]);
    addFile(kp, { kind: 'body-painting', body, outfit, size: r.size, source: rel(src), sourceSha1: sha1(fs.readFileSync(src)), piece,
      what: `${piece}: final texture (${r.size.join('×')}, a projected layout)` });
  }
  const sheetSrc = path.join(T, 'ref', body, outfit + '.png');
  if (fs.existsSync(sheetSrc)) {
    const name = `body_${outfit}_${body}`;
    out.push(...stageSheet(name, { src: sheetSrc, base: path.join(T, 'ref', body, 'base.png'), mask: path.join(T, 'build', `${body}_mask.png`),
      views: path.join(T, 'build', `${body}_views.json`), rec: { piece: files.get(kp).piece, sheetOf: 'body', body, outfit, textures: [kp], sets: ks ? [ks.id] : [] } }));
    files.get(kp).sheet = `paint-sheets/${name}.jpg`;
  }
  return out;
}

function stageProp(pid, slot, itemId) {
  const src = path.join(T, 'models/props', pid + '.glb');
  if (!fs.existsSync(src)) throw new Error(`missing ${rel(src)}`);
  const kp = `props/${pid}.glb`;
  const name = props[pid]?.name || pid;
  const piece = slot === 'hands' || slot === 'feet' ? `${SLOT_PLAIN[slot]} (${items.items[itemId]?.name || name})` : `${SLOT_PLAIN[slot] || slot} (${name})`;
  if (!files.has(kp)) {
    const g = parseGlb(fs.readFileSync(src));
    const st = glbStats(g);
    const imgs = externalImages(g, (i) => `../textures/props/${pid}${i ? '_' + (i + 1) : ''}.png`);
    fs.mkdirSync(path.join(STAGE, 'textures/props'), { recursive: true }); fs.mkdirSync(path.join(STAGE, 'props'), { recursive: true });
    const tmp = imgs.map(im => { const t = path.join(STAGE, 'textures/props', `_src_${path.basename(im.uri)}.${im.mime.split('/')[1]}`); fs.writeFileSync(t, im.bytes); return t; });
    const tex = imgs.map(im => `textures/props/${path.basename(im.uri)}`);
    const res = pyImages(imgs.map((im, k) => ({ op: 'png', in: tmp[k], out: path.join(STAGE, tex[k]) })));
    tmp.forEach(t => fs.rmSync(t));
    fs.writeFileSync(path.join(STAGE, kp), buildGlb(g));
    addFile(kp, { kind: 'prop', prop: pid, slot, source: rel(src), sourceSha1: sha1(fs.readFileSync(src)), triangles: st.triangles, vertices: st.vertices, piece,
      what: `${piece}: 3D model (${st.triangles} triangles); its texture is ${tex.join(', ')}`, images: tex });
    imgs.forEach((im, k) => addFile(tex[k], { kind: 'prop-painting', prop: pid, image: im.index, size: res[k].size, alpha: res[k].alpha, piece,
      source: `${rel(src)}#image${im.index}`, sourceSha1: sha1(im.bytes), sourceMime: im.mime, of: kp,
      what: `${piece}: final texture (${res[k].size.join('×')}${res[k].alpha ? ', see-through parts in the alpha' : ''}, a projected layout)` }));
  }
  const out = [kp, ...files.get(kp).images];
  // its paint sheet: the prop's own, or the painted original a trimmed copy was made from (props.json trimOf)
  const from = props[pid]?.trimOf?.from || pid;
  const sheetSrc = path.join(T, 'ref', `prop_${from}`, 'paint.png');
  if (fs.existsSync(sheetSrc)) {
    const name = `${SLOT_WORD[slot] || slot}_${from.replace(/^(wpn|belt|bracers|glovecuff|bootcuff)_/, '')}`;   // helmet_sallet_highmoor, belt_highmoor
    const rebuilds = [from, ...Object.entries(props).filter(([, p]) => p.trimOf?.from === from).map(([k]) => k)];
    out.push(...stageSheet(name, { src: sheetSrc, base: path.join(T, 'ref', `prop_${from}`, 'base.png'), mask: path.join(T, 'build', `prop_${from}_mask.png`),
      views: path.join(T, 'build', `prop_${from}_views.json`), rec: { piece, sheetOf: 'prop', prop: from, rebuilds, textures: files.get(kp).images } }));
    for (const t of files.get(kp).images) files.get(t).sheet = `paint-sheets/${name}.jpg`;
    files.get(kp).sheet = `paint-sheets/${name}.jpg`;
  } else notes.push(`${piece}: no paint sheet (ref/prop_${from}/paint.png missing)`);
  return out;
}

function stageSet(ks) {
  const paths = [];
  for (const id of ks.items) {
    const it = items.items[id];
    for (const p of [].concat(it.attach || [])) paths.push(...stageProp(p, it.slot, id));
  }
  for (const body of ['male', 'female']) for (const o of ks.paints) paths.push(...stagePainting(body, o, ks));
  const all = [...new Set(paths)];
  for (const kp of all) { files.get(kp).sets.add(ks.id); const png = files.get(kp).png; if (png) files.get(png).sets.add(ks.id); }
  for (const id of ks.items) {
    const it = items.items[id];
    const mine = [...[].concat(it.attach || []).flatMap(p => [`props/${p}.glb`, ...(files.get(`props/${p}.glb`)?.images || [])]),
      ...(it.paint ? ['male', 'female'].map(b => `textures/bodies/${b}/${it.paint}.png`) : [])];
    for (const kp of mine) { const f = files.get(kp); if (!f) continue; f.items.add(id); if (f.sheet) { files.get(f.sheet).items.add(id); files.get(f.sheet.replace(/\.jpg$/, '.png')).items.add(id); } }
  }
  return all;
}

// ------------------------------------------------------------------ build
const notes = [];
const sets = [];
const first = kitSet(FIRST); first.warrior = true; first.name += ' (the warrior)';
const must = [...stageBodies(), ...stageSet(first)];
if (!flag('no-skin')) for (const body of ['male', 'female']) must.push(...stagePainting(body, 'skin', null));
sets.push(first);
let used = zipCost(must) + 30_000;               // README + CONTENTS + manifest
if (used > LIMIT) throw new Error(`the first set alone is ${used} bytes, over the ${LIMIT} limit`);
for (const sp of EXTRA) {
  const before = new Set(files.keys());
  const ks = kitSet(sp);
  const paths = stageSet(ks);
  const fresh = [...files.keys()].filter(p => !before.has(p));
  const cost = zipCost(fresh);
  if (used + cost <= LIMIT) { used += cost; sets.push(ks); }
  else {
    for (const p of fresh) { files.delete(p); fs.rmSync(path.join(STAGE, p), { force: true }); }
    for (const f of files.values()) { f.sets.delete(ks.id); ks.items.forEach(i => f.items.delete(i)); }
    notes.push(`set ${ks.id} left out (needs ${cost} more bytes)`); void paths;
  }
}

// the Blender scene: the warrior in front with his two-hander, the others beside him (each with the body set for it)
let blend = null;
if (!NO_BLEND) {
  const guard = path.join(REPO, 'tools/browser-guard.cjs');
  // saved by the OLDEST Blender here (2.93), so it opens in every Blender from 2.93 on: a file saved by Blender 5.x has a
  // new header that 4.x and older call 'not a blend file' (an artist hit this 2026-12-03)
  const OLD = 'C:/Program Files/Blender Foundation/Blender 2.93/blender.exe';
  const exe = process.env.BLENDER || (fs.existsSync(OLD) ? OLD : null) || fs.readdirSync('D:/blender').filter(d => /^blender-5/.test(d)).sort().reverse().map(d => `D:/blender/${d}/blender.exe`).find(f => fs.existsSync(f));
  const spots = [[-0.65, -0.55], [-2.0, 0.25], [0.65, 0.25], [2.0, 0.25]];   // the warrior a step in front
  const order = [sets[0], ...sets.slice(1)];
  const characters = order.map((ks, i) => {
    const layers = [];
    for (const id of ks.items) {
      const it = items.items[id]; if (!it.paint) continue;
      const boxes = (regions.slots[it.slot] || []).map(r => regions.regions[r].rect).concat((it.geosets || []).map(g => regions.geosets[g].rect));
      let L = layers.find(l => l.paint === it.paint);
      if (!L) layers.push(L = { paint: it.paint, image: `textures/bodies/${ks.body}/${it.paint}.png`, boxes: [] });
      L.boxes.push(...boxes);
    }
    const skin = `textures/bodies/${ks.body}/skin.png`;
    return { name: `${ks.plain.replace(/\s+/g, '_')}_${BODY_WORD[ks.body]}`, body: ks.body, at: spots[i] || [i * 1.35, 0.25], items: ks.items, props: ks.props,
      base: files.has(skin) ? skin : layers[0]?.image, layers: files.has(skin) ? layers : layers.slice(1) };
  });
  const job = { stage: STAGE, out: path.join(STAGE, BLEND), characters, sockets: path.join(T, 'models/props/sockets.json'), anims: path.join(T, 'models/anims.glb'),
    itemsJson: path.join(T, 'data/items.json'), propsJson: path.join(T, 'data/props.json'), clip: 'Idle_Loop' };
  const jf = path.join(T, 'build', 'review-kit', 'scene-job.json'); fs.writeFileSync(jf, JSON.stringify(job, null, 1));
  console.log(`building ${BLEND} with ${path.basename(path.dirname(exe))} (takes the machine-wide lock) …`);
  const r = spawnSync('node', [guard, 'run', '--', exe, '-b', '-t', '4', '--factory-startup', '--python', path.join(T, 'tools/blender/tb_review_scene.py'), '--', jf], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const lines = (r.stdout + r.stderr).split('\n').filter(l => /^RES|Error|Traceback|line \d+/.test(l));
  lines.forEach(l => console.log('  ' + l));
  if (fs.existsSync(job.out)) {
    const cost = zipCost([BLEND].filter(() => true));
    if (used + cost <= LIMIT) { blend = BLEND; used += cost; addFile(BLEND, { kind: 'scene', piece: 'Blender scene', sets: sets.map(s => s.id),
      what: `Blender scene: ${characters.map((c, i) => `${sets[i].plain} (${BODY_WORD[c.body]})`).join(', ')}, idle; textures linked from the folders here` }); }
    else { fs.rmSync(job.out); notes.push(`${BLEND} left out (${cost} bytes would pass the limit)`); }
  } else notes.push(`${BLEND} could not be built (see the Blender output above)`);
}

// ------------------------------------------------------------------ manifest, README, CONTENTS
let commit = 'unknown', dirty = [];
try {
  commit = execFileSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const srcs = [...files.values()].map(f => f.source?.split('#')[0]).filter(Boolean).map(s => 'avatar-3d/tabard/' + s);
  dirty = execFileSync('git', ['-C', REPO, 'status', '--porcelain', '--', ...new Set(srcs)], { encoding: 'utf8' }).split('\n').filter(Boolean).map(l => l.slice(3));
} catch { /* no git */ }
const list = [...files.values()].sort((a, b) => a.path.localeCompare(b.path)).map(f => {
  const { sets: s, items: its, images, ...rest } = f;
  if (f.alt) return { ...rest, sets: [...s], items: [...its] };
  const b = fs.readFileSync(path.join(STAGE, f.path));
  return { ...rest, sha1: sha1(b), bytes: b.length, sets: [...s], items: [...its], ...(images ? { images } : {}) };
});
const manifest = {
  format: 'tabard-review-kit/2', version: VERSION, created: new Date().toISOString(), commit, uncommittedSources: dirty,
  root: ROOT, blend, limit: Number.isFinite(LIMIT) ? LIMIT : null,
  sets: sets.map(s => ({ id: s.id, name: s.name, plain: s.plain, material: s.material, body: s.body, warrior: !!s.warrior, weapon: s.weapon,
    items: s.items.map(i => ({ id: i, slot: items.items[i].slot, name: items.items[i].name })) })),
  left: notes,
  files: list,
};
fs.writeFileSync(path.join(STAGE, 'manifest.json'), JSON.stringify(manifest, null, 1));
fs.writeFileSync(path.join(STAGE, 'CONTENTS.txt'), contents(manifest).replace(/\n/g, '\r\n'));
fs.writeFileSync(path.join(STAGE, 'README.txt'), readme(manifest).replace(/\n/g, '\r\n'));

/** Every piece by what it is: its sheet, outline, texture and model (CONTENTS.txt and the README's index). */
function pieceIndex(m) {
  const byPath = new Map(m.files.map(f => [f.path, f]));
  const out = [];
  for (const s of m.sets) {
    const rows = [];
    const seen = new Set();
    for (const it of s.items) {
      for (const f of m.files.filter(f => f.kind === 'prop' && f.items.includes(it.id))) {
        if (seen.has(f.path)) continue; seen.add(f.path);
        rows.push({ piece: f.piece, sheet: f.sheet || null, outline: f.sheet ? byPath.get(f.sheet)?.outline : null, textures: f.images || [], model: f.path });
      }
    }
    for (const f of m.files.filter(f => f.kind === 'body-painting' && f.sets.includes(s.id)).sort((a, b) => a.body.localeCompare(b.body) * -1 || a.outfit.localeCompare(b.outfit))) {
      if (seen.has(f.path)) continue; seen.add(f.path);
      rows.push({ piece: f.piece, sheet: f.sheet || null, outline: f.sheet ? byPath.get(f.sheet)?.outline : null, textures: [f.path], model: `bodies/${f.body}.glb` });
    }
    out.push({ set: s, rows });
  }
  const skin = m.files.filter(f => f.kind === 'body-painting' && f.outfit === 'skin').map(f => ({ piece: f.piece, sheet: f.sheet || null, outline: f.sheet ? byPath.get(f.sheet)?.outline : null, textures: [f.path], model: `bodies/${f.body}.glb` }));
  if (skin.length) out.push({ set: { name: 'Bare skin (under every outfit)' }, rows: skin });
  return out;
}

function contents(m) {
  const idx = pieceIndex(m);
  const L = [`TABARD ART REVIEW KIT ${m.version}: CONTENTS`, '='.repeat(48), '',
    'Every piece by what it is. For each one:',
    '  paint sheet  the 4-view picture to paint on (recommended; see README.txt, way A)',
    '  outline      its clay guide layer, lined up with the sheet',
    '  texture      the final texture the game uses (a projected layout; way B, small touch-ups)',
    '  model        the 3D file it belongs to', ''];
  for (const { set, rows } of idx) {
    L.push(set.name.toUpperCase() + (set.body ? `   (worn by the ${BODY_WORD[set.body]} in ${m.blend || 'the scene'})` : ''), '-'.repeat(48));
    for (const r of rows) {
      L.push(`  ${r.piece}`);
      if (r.sheet) L.push(`      paint sheet:  ${r.sheet}`, `      outline:      ${r.outline}`);
      else L.push('      paint sheet:  (none for this piece)');
      for (const t of r.textures) L.push(`      texture:      ${t}`);
      L.push(`      model:        ${r.model}`);
    }
    L.push('');
  }
  L.push('OTHER FILES', '-'.repeat(48));
  if (m.blend) L.push(`  ${m.blend}     the ready Blender scene (all the sets above, idle)`);
  L.push('  bodies/male.glb, bodies/female.glb   the two rigged bodies (every body painting wraps one of these)',
    '  manifest.json   the file list with fingerprints (used by the review page; please leave it as is)', '');
  return L.join('\n');
}

function readme(m) {
  const setLines = m.sets.map(s => `  - ${s.name}, worn by the ${BODY_WORD[s.body]}: ${s.items.map(i => i.name).join(', ')}`).join('\n');
  const idx = pieceIndex(m).map(({ set, rows }) => `  ${set.name}\n` + rows.map(r => `    ${r.piece}:\n      ${[r.sheet, r.textures.join(', '), r.model.startsWith('bodies/') ? null : 'model ' + r.model].filter(Boolean).join(', ')}`).join('\n')).join('\n');
  const ex = m.files.find(f => f.kind === 'paint-sheet' && !f.alt && f.sheetOf === 'prop' && /^Helmet/.test(f.piece)) || m.files.find(f => f.kind === 'paint-sheet' && !f.alt);
  const exName = ex ? ex.path.split('/').pop() : 'helmet_sallet_highmoor.jpg';
  return `TABARD ART REVIEW KIT  (${m.version})
==================================================

Hi! These are the low-poly characters from our games: four armour sets (plate, mail,
leather, cloth), each with its helmet and a weapon, on a man and a woman, with the
hand-painted textures. Thank you for looking them over.

TWO WAYS TO PAINT
-----------------
  A) RECOMMENDED: paint on the PAINT SHEETS in paint-sheets/

     A paint sheet is a picture that looks like the object: the same piece shown
     four times (front, left side, back, right side), the way it was painted in the
     first place. For example ${exName} is the helmet.
     The game's texture is made FROM this sheet: each of the four views is projected
     back onto the 3D model, like a slide projector from four sides, and then baked
     into the texture. So a sheet is easy to read and easy to paint.

     Every sheet comes with its clay outline: <name>_outline.png. It is the plain
     grey 3D model, lined up pixel for pixel with the sheet, see-through around it.
     Open the sheet in Photoshop, drag the outline in as a layer on top (it lands
     exactly in place, same size), and set it to Multiply or about 40% opacity, or
     hide it and switch it on when you need it.

     The one rule: keep every figure where it is and the size it is. The silhouette
     must stay inside its outline, because each view is projected onto the model by
     position. Painting outside the outline paints nothing (there is no model there),
     and changing the outline does not change the model: a longer spike, a wider
     brim, a bigger pommel only shows up as paint smeared onto whatever is behind it.
     Want a different shape? Change the model (see "Meshes" below) and tell us.
     Inside the outline, anything goes: colours, trim, patterns, wear, light and shade.

     A few things to know:
       - The side views paint the sides, the front view the front, and so on. Where
         two views meet (a corner) the bake blends them, so keep the colours of a
         detail the same in the views that both show it.
       - Keep the light grey background flat; it is how the bake finds the figure.
       - Body sheets: the head is always redrawn as plain skin by the game (hair,
         eyes, brows and beards are separate layers in the game), so paint the head
         if you like, but it will not show. Everything from the neck down is used.
       - A body sheet paints the whole outfit, but each armour slot only copies its
         own area from it (chest = torso and upper arms, legs = hips and thighs,
         gloves = forearms and hands, boots = shins and feet).

     Save it back with the SAME name, best as PNG: helmet_sallet_highmoor.jpg comes back
     as helmet_sallet_highmoor.png (lossless). JPEG with the same .jpg name (quality 10
     or more in Photoshop) works too when you send the zip yourself. We project your
     sheet onto the model after the owner has looked at it; the review page shows your
     sheet beside the old one until then.

  B) Paint directly on the model in Blender (Texture Paint mode), or on the final
     texture PNGs in textures/. Fine for SMALL touch-ups.

     These textures are a projected layout: the bake unfolds the model into flat
     pieces ("UV islands") and packs them into a square, so a piece looks cut up,
     mirrored, doubled, with ragged edges. That is normal, not a mistake, but it makes
     them hard to paint on in Photoshop. Every spot in the picture belongs to a fixed
     spot on the model: paint in Blender's Texture Paint mode where you can see the
     model, or use the UV Editing tab to see which island is which.
     Keep the same pixel size and file name, save as PNG (RGB, or RGBA where the
     original has see-through parts).
     Note: if you change both a piece's paint sheet AND its texture, the sheet wins
     (the texture is made again from your sheet), so pick one way per piece.

WHERE EVERYTHING IS (full list in CONTENTS.txt)
-----------------------------------------------
${idx}

  paint-sheets/   the sheets (way A) and their _outline.png guide layers
  textures/       the final textures (way B): textures/props/ for the 3D pieces,
                  textures/bodies/<man or woman>/ for the body paintings
  props/          each 3D piece as a .glb; it links its texture from textures/props/
                  by name, so a texture you save shows in Blender when you reload
  bodies/         male.glb and female.glb: the two bodies, rigged (65 bones) and
                  skinned. They carry no texture of their own.
${m.blend ? `  ${m.blend}       Open this first (below).\n` : ''}  CONTENTS.txt    every piece by what it is: its sheet, outline, texture and model
  manifest.json   the list of every file with a fingerprint. The review page uses it
                  to see what you changed. Please leave it as is.

Sets in this kit:
${setLines}
${m.left.length ? `\n(Left out: ${m.left.join('; ')}.)\n` : ''}
OPENING IT IN BLENDER (any version from 2.93 on)
-----------------------------------------------
${m.blend ? `  Double-click ${m.blend}: the plate warrior with his two-handed sword a step in
  front, the mail, leather and cloth sets beside him, all playing the idle loop
  (press Space). The textures load from the folders here, so a texture you save in
  Photoshop shows when you reload it in Blender (Image editor > Image > Reload, or
  reopen the file). If a piece shows pink, Blender lost a texture: File > External
  Data > Find Missing Files, and pick this folder.
  The body paint is put together the way the game does it: the bare skin, with each
  armour slot's area taken from its outfit texture (you can see the boxes in the
  Shading tab).

  To look at a single piece:` : ' '} File > Import > glTF 2.0 (.glb/.gltf), pick a file from
  bodies/ or props/. Props come in at the middle of the scene, not on the body; that
  is fine for looking and painting. In the game each one is fixed to a bone.

WHAT ELSE YOU MAY CHANGE
------------------------
  Meshes (allowed, with care)
    - You may reshape a prop or a body, but keep every bone name and the skinning
      (vertex groups) the way they are, or it will not animate in the game.
    - Keep the piece roughly where it was; it is placed on its bone by numbers we keep.
    - A reshaped piece needs its paint sheet painted again by us, so say what you
      changed in a note.
    - Export: File > Export > glTF 2.0, Format "glTF Binary (.glb)", same file name,
      same folder. Under Include: "Selected Objects" (only that piece). Under Data >
      Armature keep "Export Deformation Bones Only" OFF for bodies. Under Mesh: Apply
      Modifiers ON, UVs ON, Normals ON. Under Animation: OFF (we keep our own clips).

PLEASE DON'T CHANGE
-------------------
  - File names and the folder layout (a .psd of your own next to a file is fine).
  - manifest.json.
  - Bone names, the UV layout of a texture, or where a figure stands on a sheet.

SENDING IT BACK
---------------
  Zip the folder (right-click > Send to > Compressed (zipped) folder on Windows,
  Compress on a Mac, or zip -r on Linux). Only the files you changed are needed,
  plus manifest.json. The whole folder is fine too: unchanged files are skipped.
  Easiest: sign in on the review page below (a free games.radgh.com account), drop your
  zip, and press "Send to the owner". You can say how you'd like to be credited (a name,
  your GitHub username if you have one, or no name at all) and see when it's approved.
  Or just send the zip the way you got this one.

SEE YOUR CHANGES FIRST
----------------------
  Open https://games.radgh.com/playground/avatar-3d/tabard/review/ and drop your zip
  on the page. It shows each changed sheet or texture beside the original (with the
  changed pixels marked) and, for textures, both characters side by side in 3D.
  Comparing happens in your browser: nothing is uploaded unless you press Send.

Thank you!
`;
}

// ------------------------------------------------------------------ zip
const all = ['README.txt', 'CONTENTS.txt', 'manifest.json', ...list.filter(f => !f.alt).map(f => f.path)];
const zip = writeZip(all.map(p => ({ name: `${ROOT}/${p}`, data: new Uint8Array(fs.readFileSync(path.join(STAGE, p))) })),
  { deflate: u8 => new Uint8Array(zlib.deflateRawSync(u8, { level: 9 })), date: new Date() });
if (zip.length > LIMIT) throw new Error(`the zip came out at ${zip.length} bytes, over the ${LIMIT} limit (estimate was ${used})`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, zip);
const latest = { file: path.basename(OUT), bytes: zip.length, version: VERSION, format: manifest.format, commit, sets: manifest.sets.map(s => s.name), blend: !!blend,
  sheets: list.filter(f => f.kind === 'paint-sheet' && !f.alt).length, left: notes };
if (path.dirname(OUT) === path.join(T, 'review-kit')) fs.writeFileSync(path.join(T, 'review-kit/latest.json'), JSON.stringify(latest, null, 1) + '\n');
// the manifest beside the zip too: the importer and the compare page can check a returned zip that left it out
fs.writeFileSync(OUT.replace(/\.zip$/, '.manifest.json'), JSON.stringify(manifest, null, 1));
const byKind = {}; for (const f of list.filter(f => !f.alt)) { byKind[f.kind] = byKind[f.kind] || [0, 0]; byKind[f.kind][0]++; byKind[f.kind][1] += f.bytes; }
console.log(`RES ${rel(OUT)}  ${(zip.length / 1e6).toFixed(2)} MB (${zip.length} bytes${Number.isFinite(LIMIT) ? ', limit ' + LIMIT : ''})`);
console.log(`    sets: ${manifest.sets.map(s => `${s.id} (${s.body})`).join(', ')}${blend ? ' + ' + blend : ''}; ${all.length} files`);
for (const [k, [n, b]] of Object.entries(byKind)) console.log(`    ${k}: ${n} files, ${(b / 1e6).toFixed(2)} MB unpacked`);
for (const n of notes) console.log('    ' + n);
