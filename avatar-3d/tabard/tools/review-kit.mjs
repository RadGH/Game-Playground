#!/usr/bin/env node
// Tabard art review kit: a small zip of bodies, armour and paintings for an artist to look at and repaint in Blender
// and Photoshop. See review/README.md (owner) and the README.txt inside the zip (artist).
//
//   node tools/review-kit.mjs [--warrior highmoor] [--weapon wpn_gsword_highland_2h] [--sets stonereach,nightjar,bellflower]
//                             [--out review-kit/tabard-review-kit-<date>.zip] [--limit 5000000] [--no-blend] [--skin]
//
// What goes in, in this order, while it fits under --limit bytes (the example warrior always goes in, or the build fails):
//   1. both bodies (rigged, skinned .glb) + the warrior: the --warrior set's armour with the --weapon instead of its
//      sword and shield. Its body paintings (both bodies) as PNG, each prop's .glb with its painting as a PNG next to it.
//   2. a ready Blender scene (warrior.blend: the man in the warrior set holding the weapon, idle clip) — built by
//      tools/blender/tb_review_scene.py, textures linked relatively.
//   3. each --sets set, whole, in the order given (a set that does not fit is left out and listed).
//   4. --skin: the bare skin paintings.
// Prop .glb files in the kit point at their PNG (an image file next to them) instead of carrying a WebP inside, so a
// repaint in Photoshop shows in Blender straight away and the picture is not in the zip twice.
// Writes the zip, review-kit/latest.json (what the compare page links to) and prints the size.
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
const WARRIOR = opt('warrior', 'highmoor');
const WEAPON = opt('weapon', 'wpn_gsword_highland_2h');
const EXTRA = (opt('sets', 'stonereach,nightjar,bellflower') || '').split(',').filter(Boolean);
const LIMIT = +opt('limit', 5_000_000);
const OUT = path.resolve(T, opt('out', `review-kit/tabard-review-kit-${DATE}.zip`));
const NO_BLEND = flag('no-blend');
const ROOT = `tabard-review-kit-${DATE}`;      // the folder inside the zip
const STAGE = path.join(T, 'build', 'review-kit', ROOT);

const items = JSON.parse(fs.readFileSync(path.join(T, 'data/items.json'), 'utf8'));
const props = JSON.parse(fs.readFileSync(path.join(T, 'data/props.json'), 'utf8')).props;
// ------------------------------------------------------------------ what each set needs
const SLOT_ORDER = ['head', 'shoulders', 'back', 'chest', 'tabard', 'belt', 'bracers', 'hands', 'legs', 'feet', 'mainhand', 'offhand'];
function kitSet(id, { weapon } = {}) {
  const s = items.sets[id]; if (!s) throw new Error(`no set "${id}" in data/items.json`);
  let list = s.items.filter(i => items.items[i]);
  if (weapon) {
    if (!items.items[weapon]) throw new Error(`no item "${weapon}"`);
    list = list.filter(i => !['mainhand', 'offhand'].includes(items.items[i].slot)).concat(weapon);
  }
  list.sort((a, b) => SLOT_ORDER.indexOf(items.items[a].slot) - SLOT_ORDER.indexOf(items.items[b].slot));
  const paints = [...new Set(list.map(i => items.items[i].paint).filter(Boolean))];
  const propIds = [...new Set(list.flatMap(i => [].concat(items.items[i].attach || [])))];
  const skipped = list.filter(i => items.items[i].fal);   // fal.ai items live outside Tabard: not in the kit
  return { id, name: s.name.replace(/\s*\(.*\)$/, ''), type: s.type || s.pilot || '', items: list, paints, props: propIds, skipped };
}

// ------------------------------------------------------------------ staging
fs.rmSync(path.join(T, 'build', 'review-kit'), { recursive: true, force: true });
fs.mkdirSync(STAGE, { recursive: true });
const files = new Map();     // kit path → { path, kind, source, sourceSha1, sets: Set, items: Set, ... }
const deflated = p => zlib.deflateRawSync(fs.readFileSync(path.join(STAGE, p)), { level: 9 }).length;
function addFile(kp, rec) {
  if (files.has(kp)) { const f = files.get(kp); rec.sets?.forEach(s => f.sets.add(s)); rec.items?.forEach(s => f.items.add(s)); return f; }
  const f = { path: kp, ...rec, sets: new Set(rec.sets || []), items: new Set(rec.items || []) };
  files.set(kp, f); return f;
}
const zipCost = list => list.reduce((s, kp) => s + Math.min(deflated(kp), fs.statSync(path.join(STAGE, kp)).size) + 30 + 46 + 2 * kp.length + ROOT.length * 2 + 2, 22);

function stageBodies() {
  const out = [];
  for (const body of ['male', 'female']) {
    const src = path.join(T, 'models', body + '.glb'), kp = `bodies/${body}.glb`;
    fs.mkdirSync(path.join(STAGE, 'bodies'), { recursive: true });
    fs.copyFileSync(src, path.join(STAGE, kp));
    const st = glbStats(parseGlb(fs.readFileSync(src)));
    addFile(kp, { kind: 'body', body, source: rel(src), sourceSha1: sha1(fs.readFileSync(src)), what: `${body === 'male' ? 'Man' : 'Woman'} body: rigged and skinned, ${st.bones.length} bones, ${st.triangles} triangles (all swap-in pieces included)` });
    out.push(kp);
  }
  return out;
}

function stagePainting(body, outfit, setId) {
  const src = path.join(T, 'models', body, outfit + '.webp');
  const kp = `body-paintings/${body}/${outfit}.png`;
  if (!files.has(kp)) {
    const [r] = pyImages([{ op: 'png', in: src, out: path.join(STAGE, kp) }]);
    addFile(kp, { kind: 'body-painting', body, outfit, size: r.size, source: rel(src), sourceSha1: sha1(fs.readFileSync(src)),
      what: `${body === 'male' ? 'Man' : 'Woman'}'s ${outfit === 'skin' ? 'bare skin' : outfit.replace(/_/g, ' ')} painting (${r.size.join('×')})` });
  }
  return files.get(kp);
}

function stageProp(pid) {
  const src = path.join(T, 'models/props', pid + '.glb');
  if (!fs.existsSync(src)) throw new Error(`missing ${rel(src)}`);
  const kp = `props/${pid}.glb`;
  if (files.has(kp)) return [kp, ...files.get(kp).images];
  const g = parseGlb(fs.readFileSync(src));
  const st = glbStats(g);
  const imgs = externalImages(g, (i) => `${pid}${i ? '_' + (i + 1) : ''}.png`);
  fs.mkdirSync(path.join(STAGE, 'props'), { recursive: true });
  const tmp = [];
  for (const im of imgs) {
    const t = path.join(STAGE, 'props', `_src_${im.uri}.${im.mime.split('/')[1]}`); fs.writeFileSync(t, im.bytes); tmp.push(t);
  }
  const res = pyImages(imgs.map((im, k) => ({ op: 'png', in: tmp[k], out: path.join(STAGE, 'props', im.uri) })));
  tmp.forEach(t => fs.rmSync(t));
  fs.writeFileSync(path.join(STAGE, kp), buildGlb(g));
  const name = props[pid]?.name || pid;
  addFile(kp, { kind: 'prop', prop: pid, source: rel(src), sourceSha1: sha1(fs.readFileSync(src)), triangles: st.triangles, vertices: st.vertices,
    what: `${name}: 3D piece (${st.triangles} triangles), its painting is ${imgs.map(i => i.uri).join(', ')}`, images: imgs.map(i => `props/${i.uri}`) });
  imgs.forEach((im, k) => addFile(`props/${im.uri}`, { kind: 'prop-painting', prop: pid, image: im.index, size: res[k].size, alpha: res[k].alpha,
    source: `${rel(src)}#image${im.index}`, sourceSha1: sha1(im.bytes), sourceMime: im.mime, of: kp,
    what: `${name}: painting (${res[k].size.join('×')}${res[k].alpha ? ', see-through parts in the alpha' : ''})` }));
  return [kp, ...imgs.map(i => `props/${i.uri}`)];
}

function stageSet(ks) {
  const paths = [];
  for (const p of ks.props) paths.push(...stageProp(p));
  for (const body of ['male', 'female']) for (const o of ks.paints) paths.push(stagePainting(body, o, ks.id).path);
  for (const kp of paths) { const f = files.get(kp); f.sets.add(ks.id); }
  for (const id of ks.items) {
    const it = items.items[id];
    for (const kp of [...[].concat(it.attach || []).flatMap(p => [`props/${p}.glb`, ...(files.get(`props/${p}.glb`)?.images || [])]),
      ...(it.paint ? ['male', 'female'].map(b => `body-paintings/${b}/${it.paint}.png`) : [])]) files.get(kp)?.items.add(id);
  }
  return [...new Set(paths)];
}

// ------------------------------------------------------------------ build
const warrior = kitSet(WARRIOR, { weapon: WEAPON });
warrior.id = 'warrior'; warrior.name = `Warrior: ${warrior.name} plate + ${items.items[WEAPON].name}`; warrior.base = WARRIOR;
const included = [warrior];
const must = [...stageBodies(), ...stageSet(warrior)];
const docs = ['README.txt', 'manifest.json'];
let used = zipCost(must) + 7_000;               // README + manifest (about 5 KB deflated; the final size check below is the real guard)
if (used > LIMIT) throw new Error(`the example warrior alone is ${used} bytes, over the ${LIMIT} limit`);
const notes = [];

// the Blender scene
let blend = null;
if (!NO_BLEND) {
  const guard = path.join(REPO, 'tools/browser-guard.cjs');
  // the scene is saved by the OLDEST Blender here (2.93), so it opens in every Blender from 2.93 on: a file saved by
  // Blender 5.x has a new header that 4.x and older call 'not a blend file' (an artist hit this 2026-12-03)
  const OLD = 'C:/Program Files/Blender Foundation/Blender 2.93/blender.exe';
  const exe = process.env.BLENDER || (fs.existsSync(OLD) ? OLD : null) || fs.readdirSync('D:/blender').filter(d => /^blender-5/.test(d)).sort().reverse().map(d => `D:/blender/${d}/blender.exe`).find(f => fs.existsSync(f));
  const job = { stage: STAGE, body: 'male', out: path.join(STAGE, 'warrior.blend'), props: warrior.props, items: warrior.items,
    painting: `body-paintings/male/${warrior.paints[0]}.png`, sockets: path.join(T, 'models/props/sockets.json'), anims: path.join(T, 'models/anims.glb'),
    itemsJson: path.join(T, 'data/items.json'), propsJson: path.join(T, 'data/props.json'), regions: path.join(T, 'data/regions.json'), clip: 'Idle_Loop' };
  const jf = path.join(T, 'build', 'review-kit', 'scene-job.json'); fs.writeFileSync(jf, JSON.stringify(job));
  console.log('building warrior.blend (Blender, takes the machine-wide lock) …');
  const r = spawnSync('node', [guard, 'run', '--', exe, '-b', '-t', '4', '--factory-startup', '--python', path.join(T, 'tools/blender/tb_review_scene.py'), '--', jf], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const lines = (r.stdout + r.stderr).split('\n').filter(l => /^RES|Error|Traceback/.test(l));
  lines.forEach(l => console.log('  ' + l));
  if (fs.existsSync(job.out)) {
    const cost = zipCost(['warrior.blend']);
    if (used + cost <= LIMIT) { blend = 'warrior.blend'; used += cost; addFile('warrior.blend', { kind: 'scene', what: `Blender scene: the man in the ${warrior.name.replace(/^Warrior: /, '')}, idle, textures linked from the folders here`, sets: ['warrior'] }); }
    else { fs.rmSync(job.out); notes.push(`warrior.blend left out (${cost} bytes would pass the limit)`); }
  } else notes.push('warrior.blend could not be built (see the Blender output above)');
}

// extra sets, whole or not at all
for (const id of EXTRA) {
  const before = new Set(files.keys());
  const ks = kitSet(id);
  const paths = stageSet(ks);
  const fresh = paths.filter(p => !before.has(p));
  const cost = zipCost(fresh);
  if (used + cost <= LIMIT) { used += cost; included.push(ks); }
  else {
    for (const p of fresh) { files.delete(p); fs.rmSync(path.join(STAGE, p), { force: true }); }
    for (const f of files.values()) { f.sets.delete(id); ks.items.forEach(i => f.items.delete(i)); }
    notes.push(`set ${id} left out (needs ${cost} more bytes)`);
  }
}
if (flag('skin')) for (const body of ['male', 'female']) {
  const f = stagePainting(body, 'skin'); const cost = zipCost([f.path]);
  if (used + cost <= LIMIT) used += cost; else { files.delete(f.path); fs.rmSync(path.join(STAGE, f.path)); notes.push(`${body} skin left out`); }
}

// ------------------------------------------------------------------ manifest + readme
let commit = 'unknown', dirty = [];
try {
  commit = execFileSync('git', ['-C', REPO, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const srcs = [...files.values()].map(f => f.source?.split('#')[0]).filter(Boolean).map(s => 'avatar-3d/tabard/' + s);
  dirty = execFileSync('git', ['-C', REPO, 'status', '--porcelain', '--', ...new Set(srcs)], { encoding: 'utf8' }).split('\n').filter(Boolean).map(l => l.slice(3));
} catch { /* no git */ }
const list = [...files.values()].sort((a, b) => a.path.localeCompare(b.path)).map(f => {
  const b = fs.readFileSync(path.join(STAGE, f.path));
  const { sets, items: its, images, ...rest } = f;
  return { ...rest, sha1: sha1(b), bytes: b.length, sets: [...sets], items: [...its], ...(images ? { images } : {}) };
});
const manifest = {
  format: 'tabard-review-kit/1', version: DATE, created: new Date().toISOString(), commit, uncommittedSources: dirty,
  root: ROOT, blend, limit: LIMIT,
  sets: included.map(s => ({ id: s.id, name: s.name, base: s.base || s.id, type: s.type, items: s.items.map(i => ({ id: i, slot: items.items[i].slot, name: items.items[i].name })) })),
  left: notes,
  files: list,
};
fs.writeFileSync(path.join(STAGE, 'manifest.json'), JSON.stringify(manifest, null, 1));
fs.writeFileSync(path.join(STAGE, 'README.txt'), readme(manifest).replace(/\n/g, '\r\n'));

function readme(m) {
  const setLines = m.sets.map(s => `  - ${s.name}${s.type ? ` (${s.type})` : ''}: ${s.items.map(i => i.name).join(', ')}`).join('\n');
  return `TABARD ART REVIEW KIT  (${m.version})
==================================================

Hi! These are the low-poly characters from our games, with their armour, one weapon
and the hand-painted textures. Please look them over in Blender, and paint over any
texture you want to improve in Photoshop. Then send the folder back as a zip.

WHAT'S INSIDE
-------------
${m.blend ? `  ${m.blend}            Open this first: the man wearing the example warrior set,
                           holding the two-handed sword, playing his idle loop.
                           Its textures load from the folders below, so a texture
                           you save in Photoshop shows up when you reload it in Blender
                           (Image editor > Image > Reload, or reopen the file).
                           If a piece shows pink, Blender lost a texture: File > External
                           Data > Find Missing Files, and pick this folder.
` : ''}  bodies/                  male.glb and female.glb: the two bodies, rigged (65 bones)
                           and skinned. The body carries no texture of its own.
  body-paintings/          One picture per outfit, per body. It wraps the whole body
                           (head, torso, arms, legs) in fixed boxes. In the game, each
                           armour slot copies only its own boxes from it: chest = torso
                           and upper arms, legs = hips and thighs, gloves = forearms and
                           hands, boots = shins and feet.
  props/                   Each 3D piece (helmet, shoulder guards, belt, bracers, cuffs,
                           weapon...) as a .glb, with its texture next to it under the
                           same name: sallet_highmoor.glb uses sallet_highmoor.png.
  manifest.json            The list of every file and a fingerprint of each one. The web
                           page uses it to see what you changed. Please leave it as is.

Sets in this kit:
${setLines}
${m.left.length ? `\n(Left out to keep the zip small: ${m.left.join('; ')}.)\n` : ''}
OPENING IT IN BLENDER (any version from 2.93 on)
-----------------------------------------------
${m.blend ? `  The easy way: double-click ${m.blend}.\n\n  To look at other pieces:` : '  '} File > Import > glTF 2.0 (.glb/.gltf), pick a file from bodies/ or props/.
  The props come in at the middle of the scene, not on the body; that is fine for
  looking and painting. In the game each one is fixed to a bone.
  To see a body with its paint: select the body, in the Shading tab add an Image
  Texture node, open a picture from body-paintings/, and plug it into Base Color.

WHAT YOU MAY CHANGE
-------------------
  Textures (the most useful thing!)
    - Paint over any PNG in body-paintings/ or props/ in Photoshop.
    - Keep the same pixel size and the same file name, and save as PNG
      (8 bits per channel, RGB, or RGBA where the original has see-through parts).
    - Keep the layout: every spot in the picture belongs to a fixed spot on the model.
      Painting a belt where the UV layout puts the back of the leg will put it there.
      Tip: in Blender's UV Editing tab you can see where each piece sits on the picture.
    - Flatten layers before saving PNG (a .psd next to it is fine to keep for yourself).
  Meshes (allowed, with care)
    - You may reshape a prop or a body, but keep every bone name and the skinning
      (vertex groups) the way they are, or it will not animate in the game.
    - Keep the piece roughly where it was; it is placed on its bone by numbers we keep.
    - Export: File > Export > glTF 2.0, Format "glTF Binary (.glb)", same file name,
      same folder. Under Include: "Selected Objects" (only that piece). Under Data >
      Armature keep "Export Deformation Bones Only" OFF for bodies. Under Mesh: Apply
      Modifiers ON, UVs ON, Normals ON. Under Animation: OFF (we keep our own clips).

PLEASE DON'T CHANGE
-------------------
  - File names and the folder layout.
  - manifest.json.
  - Bone names, or the UV layout of a painting.

SENDING IT BACK
---------------
  Zip the folder (right-click > Send to > Compressed (zipped) folder on Windows,
  or Compress on a Mac). Only the files you changed are needed, plus manifest.json.
  The whole folder is fine too: unchanged files are spotted and skipped.
  Easiest: sign in on the review page below (a free games.radgh.com account), drop your
  zip, and press "Send to the owner". You can say how you'd like to be credited (a name,
  your GitHub username if you have one, or no name at all) and see when it's approved.
  Or just send the zip the way you got this one.

SEE YOUR CHANGES FIRST
----------------------
  Open https://games.radgh.com/playground/avatar-3d/tabard/review/ and drop your zip
  on the page. It shows each changed texture beside the original (with the changed
  pixels marked) and both characters side by side, your version on the right.
  Comparing happens in your browser: nothing is uploaded unless you press Send.

Thank you!
`;
}

// ------------------------------------------------------------------ zip
const all = ['README.txt', 'manifest.json', ...list.map(f => f.path)];
const zip = writeZip(all.map(p => ({ name: `${ROOT}/${p}`, data: new Uint8Array(fs.readFileSync(path.join(STAGE, p))) })),
  { deflate: u8 => new Uint8Array(zlib.deflateRawSync(u8, { level: 9 })), date: new Date() });
if (zip.length > LIMIT) throw new Error(`the zip came out at ${zip.length} bytes, over the ${LIMIT} limit (estimate was ${used})`);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, zip);
const latest = { file: path.basename(OUT), bytes: zip.length, version: DATE, commit, sets: manifest.sets.map(s => s.name), blend: !!blend, left: notes };
if (path.dirname(OUT) === path.join(T, 'review-kit')) fs.writeFileSync(path.join(T, 'review-kit/latest.json'), JSON.stringify(latest, null, 1) + '\n');
// the manifest beside the zip too: the importer and the compare page can check a returned zip that left it out
fs.writeFileSync(OUT.replace(/\.zip$/, '.manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`RES ${rel(OUT)}  ${(zip.length / 1e6).toFixed(2)} MB (${zip.length} bytes, limit ${LIMIT})`);
console.log(`    sets: ${manifest.sets.map(s => s.id).join(', ')}${blend ? ' + warrior.blend' : ''}; ${list.length} files`);
for (const n of notes) console.log('    ' + n);
