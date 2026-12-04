#!/usr/bin/env node
// Tabard art review: bring an artist's returned review kit into the repo (docs: review/README.md, docs/ART-REVIEW.md on
// the art-review branch).
//
//   node tools/review-import.mjs <returned.zip> [--dry] [--force] [--no-qa] [--here] [--credit '<json>']
//   node tools/review-import.mjs --reapply [--dry]      after a body or prop rebuild: put every hand-painted file back
//   node tools/review-import.mjs --approved [--no-qa]   every approved, not yet applied art submission from games.radgh.com
//   node tools/review-import.mjs --submission <id>      one submission (approved or not: a look on the branch first)
//        [--api http://127.0.0.1:8600]   a local rgs-api instead of the droplet (needs RGS_ADMIN_SECRET in the env)
//        [--no-commit] [--no-mark]       leave the changes uncommitted / don't tell the server they are applied
// Submissions come through the API's /internal/art/* routes ON THE DROPLET (ssh rgs + curl to 127.0.0.1:8600 with the
// x-rgs-admin secret read there from /etc/rgs/api.env: the secret never leaves the droplet). Each one is applied and
// committed with the artist as the commit author (name + GitHub noreply address, or a placeholder on games.radgh.com;
// "Anonymous artist" when he asked not to be named), the committer stays as usual, the message says
// "Art by <name> (submission #id)" and carries a Co-authored-by trailer when he gave a GitHub name. Approved + public
// sends are added to data/art-credits.json and the Tabard README's "Art credits" list.
//
// What it does, per changed file (compared with the kit's manifest by sha1; unchanged files are skipped). Kit v2 paths
// (v1 paths body-paintings/… and props/<id>.png work the same way, by the manifest's kinds):
//   paint-sheets/<name>.jpg|.png (a PAINT SHEET) → written as PNG over its Codex sheet (ref/prop_<id>/paint.png or
//        ref/<body>/<outfit>.png), then the projection bake runs for that piece (tools/review-rebake.sh: align + tb_prop.py
//        bake + the trimmed copies, or align + tb_bake.py + head_clean / robe_paint / seam_clean + that outfit's WebP), so
//        the game texture is rebuilt from HIS sheet. A sheet whose pixels match the original (a re-save) is skipped.
//        --no-bake writes the sheet only and prints the command to bake it later. The build/ files a bake needs are
//        copied from the main checkout when this tree (a worktree) has none.
//   textures/bodies/<body>/<outfit>.png → models/<body>/<outfit>.webp (WebP q88, the original size — like tools/publish.py)
//   textures/props/<id>.png (a prop's texture) → re-embedded in models/props/<id>.glb as WebP q85, alpha kept
//   props/<id>.glb (a reshaped prop)   → models/props/<id>.glb, its pictures embedded as WebP (from the zip, else the old one)
//   bodies/<body>.glb                  → models/<body>.glb (bone names must match; see the warning it prints)
//   *_outline.png (a sheet's guide layer) and the .blend are only for looking: never applied.
// Both a sheet AND a texture / model of the same piece changed: the SHEET wins (the texture is made again from it); the
// others are listed under "overridden" with a warning.
// Each artist file is also kept as is in ref/handpainted/ (tracked), listed in ref/handpainted/applied.json, because the
// pipeline re-bakes paintings from the Codex sheets (tools/rebuild-body.sh, tools/bake-props.sh) and would undo the
// repaint; --reapply puts them back after such a rebuild.
// A target that changed in the repo since the kit was made is refused (someone repainted it meanwhile) unless --force.
// Writes into the tree this script is in. It refuses to write on chibi26 / main / stable unless --here: apply returned
// art on the art-review branch (its own worktree), look, then merge.
// At the end it runs tools/qa.sh (≈6 min, takes the machine lock, needs the dev server on 8401) unless --no-qa / --dry.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { parseGlb, buildGlb, glbImages, setImage, embedImages, glbStats, sniffMime } from '../js/glb.js';
import { T, REPO, sha1, pyImages, zipFiles, readJSON } from './review-lib.mjs';
const PROPS_JSON = root => readJSON(path.join(root, 'data/props.json')).props;

const HAND = path.join(T, 'ref/handpainted');
const LOG = path.join(HAND, 'applied.json');
const PROTECTED = new Set(['chibi26', 'main', 'master', 'stable', 'gh-pages']);

/** Pick the manifest: the zip's own, else the kit copy kept beside the zips (by version, else the newest). */
export function pickManifest(files, kitDir = path.join(T, 'review-kit')) {
  const own = files.get('manifest.json');
  if (own) { try { return JSON.parse(Buffer.from(own).toString('utf8')); } catch { /* fall through */ } }
  const latest = readJSON(path.join(kitDir, 'latest.json'));
  return readJSON(path.join(kitDir, latest.file.replace(/\.zip$/, '.manifest.json')));
}

/** The changed files of a returned kit: [{ path, rec, bytes }] + the ones not in the kit (ignored). */
export function changedFiles(files, manifest) {
  const rows = new Map(manifest.files.map(f => [f.path, f]));
  const changed = [], other = [];
  for (const [p, b] of files) {
    if (/(^|\/)(README\.(txt|md)|CONTENTS\.txt|manifest\.json)$/i.test(p)) continue;
    const rec = rows.get(p);
    if (!rec) { other.push(p); continue; }
    if (sha1(b) !== rec.sha1) changed.push({ path: p, rec, bytes: b });
  }
  // a sheet sent back under both names (.jpg and .png): the .png is used (lossless), the other listed
  const dup = [];
  for (const c of changed.filter(c => c.rec.kind === 'paint-sheet' && !c.rec.alt)) {
    if (changed.some(o => o.rec.alt === c.path)) dup.push(c);
  }
  return { changed: changed.filter(c => !dup.includes(c)), other, duplicate: dup.map(c => c.path) };
}

/** The kit's key of a sheet (its .jpg path), for a row of either name. */
const sheetKey = rec => rec.alt || rec.path;

/** build/ files a rebake needs, copied from the main checkout when this tree has none (a fresh worktree). */
export function ensureBuild(root, need) {
  const B = path.join(root, 'build');
  const missing = need.filter(n => !fs.existsSync(path.join(B, n)));
  if (!missing.length) return { copied: [], from: null };
  let main = null;
  try {
    const wt = execFileSync('git', ['-C', root, 'worktree', 'list', '--porcelain'], { encoding: 'utf8' }).split('\n').find(l => l.startsWith('worktree '));
    if (wt) main = path.join(wt.slice(9).trim(), 'avatar-3d/tabard/build');
  } catch { /* not a git tree */ }
  if (!main || path.resolve(main) === path.resolve(B)) return { copied: [], from: null, missing };
  const copied = [];
  fs.mkdirSync(B, { recursive: true });
  for (const n of missing) { const s = path.join(main, n); if (fs.existsSync(s)) { fs.copyFileSync(s, path.join(B, n)); copied.push(n); } }
  return { copied, from: main, missing: missing.filter(n => !copied.includes(n)) };
}
/** What a sheet's bake reads from build/ (see tools/review-rebake.sh). */
export function bakeNeeds(rec, root = T) {
  if (rec.sheetOf === 'prop') {
    const own = [`prop_${rec.prop}.blend`, `prop_${rec.prop}_views.json`, `prop_${rec.prop}_mask.png`];
    // G21: a prop in data/relayout.json is built again as a clean mesh after the bake; a head prop measures both heads
    let rl = {}, pr = {};
    try { rl = JSON.parse(fs.readFileSync(path.join(root, 'data/relayout.json'), 'utf8')).props || {}; pr = JSON.parse(fs.readFileSync(path.join(root, 'data/props.json'), 'utf8')).props || {}; } catch { /* no relayout list */ }
    if (rl[rec.prop] && ['head', 'head_back'].includes(pr[rec.prop]?.place?.anchor)) own.push('male_fit.blend', 'male_uv.blend', 'female_fit.blend', 'female_uv.blend');
    return own;
  }
  const b = rec.body;
  return [`${b}_fitpaint.blend`, `${b}_fit.blend`, `${b}_uv.blend`, `${b}_views.json`, `${b}_mask.png`, `${b}_facemap.json`, `${b}_skin_bake.png`,
    `${b}_skin_atlas.png`, `${b}_clay_shade.png`, `${b}_headpaint.png`, ...['front', 'back', 'left', 'right'].map(v => `${b}_view_${v}.png`)].filter(n => n !== `${b}_${rec.outfit}_atlas.png`);
}
/** The rebake command for one sheet: [script args], and the files it rebuilds. */
export function rebakePlan(rec, root = T) {
  if (rec.sheetOf === 'prop') {
    const P = PROPS_JSON(root), pid = rec.prop;
    const trims = Object.entries(P).filter(([, p]) => p.trimOf?.from === pid).map(([k]) => k);
    const flags = [...(P[pid]?.seeThrough ? ['--see-through'] : []), ...(P[pid]?.fitWidth ? ['--fit-width'] : [])];
    return { args: ['prop', pid, trims.length ? trims.join(',') : '-', ...flags], targets: [pid, ...trims].map(p => `models/props/${p}.glb`) };
  }
  return { args: ['body', rec.body, rec.outfit], targets: [`models/${rec.body}/${rec.outfit}.webp`] };
}
function runRebake(root, args) {
  const r = spawnSync('bash', [path.join(root, 'tools/review-rebake.sh'), ...args], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = (r.stdout || '') + (r.stderr || '');
  return { ok: r.status === 0 && /RES rebaked/.test(out) && !/Traceback|Error:/.test(out), out };
}

const tmpDir = () => { const d = path.join(T, 'build/review-import'); fs.mkdirSync(d, { recursive: true }); return d; };
function toWebp(pngBytes, { size, alpha, quality }) {
  const d = tmpDir(), i = path.join(d, `in_${Date.now()}_${Math.random().toString(36).slice(2)}.png`), o = i.replace(/\.png$/, '.webp');
  fs.writeFileSync(i, pngBytes);
  const [r] = pyImages([{ op: 'webp', in: i, out: o, quality, size, alpha }]);
  const out = new Uint8Array(fs.readFileSync(o)); fs.rmSync(i); fs.rmSync(o);
  return { bytes: out, resized: r.resized, size: r.size };
}
function imageSize(bytes) {
  const d = tmpDir(), i = path.join(d, `info_${Date.now()}.bin`); fs.writeFileSync(i, bytes);
  const [r] = pyImages([{ op: 'info', in: i }]); fs.rmSync(i); return r;
}

/**
 * Plan + apply. Returns { steps: [{ file, target, action, notes: [] }], refused: [...], other: [...] }.
 * `credit` (optional, phase 2 submissions) is kept in the log.
 */
export function applyReturn(files, { manifest = pickManifest(files), dry = false, force = false, root = T, credit = null, source = 'zip', bake = true, rebake = runRebake } = {}) {
  const found = changedFiles(files, manifest);
  let { changed } = found;
  const { other } = found;
  const steps = [], refused = [], overridden = [], rebaked = [], same = [];
  const P = p => path.join(root, p);
  const write = (target, bytes) => { if (!dry) { fs.mkdirSync(path.dirname(P(target)), { recursive: true }); fs.writeFileSync(P(target), bytes); } };
  const keep = (rel, bytes) => { if (!dry) { fs.mkdirSync(path.dirname(path.join(root, 'ref/handpainted', rel)), { recursive: true }); fs.writeFileSync(path.join(root, 'ref/handpainted', rel), bytes); } };
  const moved = (target, wantSha, label) => {
    if (!fs.existsSync(P(target))) return `${target} no longer exists in the repo`;
    const now = label === 'image' ? null : sha1(fs.readFileSync(P(target)));
    return now && now !== wantSha ? `${target} changed in the repo since the kit was made` : null;
  };
  // paint sheets first: a changed sheet rebuilds its piece, so a texture / model of the same piece he also changed is
  // overridden (the sheet wins, with a warning)
  const sheets = changed.filter(c => c.rec.kind === 'paint-sheet');
  for (const c of sheets) {
    const key = sheetKey(c.rec), target = c.rec.source;
    // a re-save with the same picture (a JPEG saved again, a PNG copy) is not a change
    const d = tmpDir(), a = path.join(d, `sheet_${Date.now()}_${Math.random().toString(36).slice(2)}`);
    fs.writeFileSync(a, c.bytes);
    try {
      const [df] = fs.existsSync(P(target)) ? pyImages([{ op: 'diff', a: P(target), b: a, tol: 14 }]) : [{ changed: 1 }];
      if (df.changed < 0.0005) { same.push(c.path); changed = changed.filter(x => x !== c); fs.rmSync(a); continue; }
    } catch { /* not a picture: the PNG step below says so */ }
    const why = moved(target, c.rec.sourceSha1);
    if (why && !force) { refused.push({ file: c.path, why }); fs.rmSync(a, { force: true }); continue; }
    const others = changed.filter(o => o !== c && o.rec.kind !== 'paint-sheet' && o.rec.sheet === key);
    for (const o of others) overridden.push({ file: o.path, by: c.path });
    changed = changed.filter(o => !others.includes(o));
    const png = path.join(d, path.basename(a) + '.png');
    let size;
    try { [size] = pyImages([{ op: 'topng', in: a, out: png }]); } catch (e) { refused.push({ file: c.path, why: 'not a picture (save it as JPEG or PNG): ' + e.message.slice(0, 80) }); fs.rmSync(a, { force: true }); continue; }
    const pngBytes = fs.readFileSync(png); fs.rmSync(a, { force: true }); fs.rmSync(png, { force: true });
    const notes = [why].filter(Boolean);
    if (c.rec.size && (size.size[0] !== c.rec.size[0] || size.size[1] !== c.rec.size[1])) notes.push(`size ${size.size.join('×')} (the sheet was ${c.rec.size.join('×')}; align.py scales it)`);
    if (others.length) notes.push(`the sheet wins over ${others.map(o => o.path).join(', ')}`);
    if (c.rec.sheetOf === 'body' && c.rec.outfit === 'skin') notes.push('the bare skin also gives every outfit its head: run tools/rebuild-body.sh ' + c.rec.body + ' to refresh the others');
    const name = key.split('/').pop().replace(/\.jpg$/, '.png');
    write(target, pngBytes); keep(`sheets/${name}`, pngBytes);
    steps.push({ file: c.path, target, action: 'paint sheet', kept: `ref/handpainted/sheets/${name}`, notes });
    const plan = rebakePlan(c.rec, root);
    if (dry) { rebaked.push({ sheet: c.path, targets: plan.targets, ok: null, cmd: 'tools/review-rebake.sh ' + plan.args.join(' ') }); continue; }
    if (!bake) { rebaked.push({ sheet: c.path, targets: plan.targets, ok: null, cmd: 'tools/review-rebake.sh ' + plan.args.join(' '), later: true }); continue; }
    const eb = ensureBuild(root, bakeNeeds(c.rec, root));
    if (eb.copied.length) notes.push(`copied ${eb.copied.length} build file(s) from ${eb.from}`);
    const before = new Map(plan.targets.map(t => [t, fs.existsSync(P(t)) ? sha1(fs.readFileSync(P(t))) : null]));
    const r = rebake(root, plan.args);
    const changedT = plan.targets.filter(t => fs.existsSync(P(t)) && sha1(fs.readFileSync(P(t))) !== before.get(t));
    rebaked.push({ sheet: c.path, targets: plan.targets, rebuilt: changedT, ok: r.ok && changedT.length > 0, cmd: 'tools/review-rebake.sh ' + plan.args.join(' '), log: r.out.split('\n').filter(l => /^(RES|WARN)|Error|Traceback/.test(l)).slice(-12) });
    for (const t of changedT) steps.push({ file: c.path, target: t, action: 'rebaked from paint sheet', notes: [] });
  }
  changed = changed.filter(c => c.rec.kind !== 'paint-sheet');
  // body paintings
  for (const c of changed.filter(c => c.rec.kind === 'body-painting')) {
    const target = c.rec.source, why = moved(target, c.rec.sourceSha1);
    if (why && !force) { refused.push({ file: c.path, why }); continue; }
    const orig = imageSize(fs.readFileSync(P(target)));
    const w = toWebp(c.bytes, { size: orig.size, alpha: false, quality: 88 });
    write(target, w.bytes); keep(`${c.rec.body}/${c.rec.outfit}.png`, c.bytes);
    steps.push({ file: c.path, target, action: 'body painting → WebP', kept: `ref/handpainted/${c.rec.body}/${c.rec.outfit}.png`, notes: [w.resized ? `scaled back to ${orig.size.join('×')}` : null, why].filter(Boolean) });
  }
  // props: a new mesh and / or new paintings, per prop
  const pids = [...new Set(changed.filter(c => c.rec.kind === 'prop' || c.rec.kind === 'prop-painting').map(c => c.rec.prop))];
  for (const pid of pids) {
    const target = `models/props/${pid}.glb`;
    const meshC = changed.find(c => c.rec.kind === 'prop' && c.rec.prop === pid);
    const paints = changed.filter(c => c.rec.kind === 'prop-painting' && c.rec.prop === pid);
    const rec = manifest.files.find(f => f.kind === 'prop' && f.prop === pid);
    const why = moved(target, rec?.sourceSha1);
    if (why && !force) { refused.push({ file: [meshC, ...paints].filter(Boolean).map(c => c.path).join(' + '), why }); continue; }
    const cur = parseGlb(fs.readFileSync(P(target)));
    const curImgs = glbImages(cur);
    const notes = [why].filter(Boolean);
    let g = cur;
    if (meshC) {
      g = parseGlb(meshC.bytes);
      const st = glbStats(g), so = glbStats(cur);
      if (!st.triangles) { refused.push({ file: meshC.path, why: 'no mesh in the file' }); continue; }
      notes.push(`mesh ${so.triangles} → ${st.triangles} triangles`);
      // pictures linked by name: his PNG from the zip, else the painting the prop has now
      const linked = (g.json.images || []).filter(im => im.uri).length;
      const fromZip = u => files.get('textures/props/' + u.split('/').pop()) || files.get('props/' + u.split('/').pop());
      // eslint-disable-next-line no-loop-func
      (g.json.images || []).forEach((im, i) => { if (im.uri) { const b = fromZip(decodeURIComponent(im.uri)) || curImgs[i]?.bytes || curImgs[0]?.bytes; if (b) setImage(g, i, b); } });
      if (linked) notes.push(`${linked} linked picture(s) embedded`);
      keep(`props/${pid}.glb`, meshC.bytes);
    }
    for (const p of paints) {
      if (!g.json.images?.[p.rec.image]) { notes.push(`${p.path}: the model has no picture #${p.rec.image}`); continue; }
      setImage(g, p.rec.image, p.bytes, 'image/png'); keep(`props/${p.path.split('/').pop()}`, p.bytes);
    }
    // every picture inside goes back to WebP at its old size (alpha where the piece is see-through)
    for (const im of glbImages(g)) {
      if (!im.bytes || im.mime === 'image/webp') continue;
      const old = curImgs[im.index]?.bytes ? imageSize(curImgs[im.index].bytes) : imageSize(im.bytes);
      const alpha = manifest.files.find(f => f.kind === 'prop-painting' && f.prop === pid && f.image === im.index)?.alpha ?? old.alpha;
      const w = toWebp(im.bytes, { size: old.size, alpha, quality: 85 });
      if (w.resized) notes.push(`picture #${im.index} scaled back to ${old.size.join('×')}`);
      setImage(g, im.index, w.bytes, 'image/webp');
    }
    write(target, buildGlb(g));
    steps.push({ file: [meshC, ...paints].filter(Boolean).map(c => c.path).join(' + '), target, action: meshC ? 'new mesh' + (paints.length ? ' + painting' : '') : 'painting re-embedded', kept: `ref/handpainted/props/`, notes });
  }
  // bodies
  for (const c of changed.filter(c => c.rec.kind === 'body')) {
    const target = c.rec.source, why = moved(target, c.rec.sourceSha1);
    if (why && !force) { refused.push({ file: c.path, why }); continue; }
    const so = glbStats(parseGlb(fs.readFileSync(P(target)))), sm = glbStats(parseGlb(c.bytes));
    const lost = so.bones.filter(b => !sm.bones.includes(b));
    if ((lost.length || !sm.skinned) && !force) { refused.push({ file: c.path, why: `bones missing or renamed (${lost.slice(0, 6).join(', ') || 'not skinned'}): it would not animate` }); continue; }
    write(target, c.bytes); keep(`bodies/${c.rec.body}.glb`, c.bytes);
    steps.push({ file: c.path, target, action: 'body model', notes: [`${so.triangles} → ${sm.triangles} triangles`, 'tools/rebuild-body.sh rebuilds this file from build/*.blend: run --reapply after any body rebuild, and tell the body pipeline owner (props are seated by numbers measured on the old body)', why].filter(Boolean) });
  }
  const skipped = changed.filter(c => !['body-painting', 'prop', 'prop-painting', 'body', 'paint-sheet'].includes(c.rec.kind)).map(c => c.path);
  if (!dry && steps.length) {
    const log = fs.existsSync(path.join(root, 'ref/handpainted/applied.json')) ? readJSON(path.join(root, 'ref/handpainted/applied.json')) : { _doc: 'Hand-painted files applied by tools/review-import.mjs; --reapply puts them back after a rebuild.', applied: [] };
    for (const s of steps) log.applied.push({ ...s, kit: manifest.version, source, at: new Date().toISOString(), ...(credit ? { credit } : {}) });
    fs.writeFileSync(path.join(root, 'ref/handpainted/applied.json'), JSON.stringify(log, null, 1) + '\n');
  }
  return { steps, refused, other, skipped, overridden, rebaked, same, duplicate: found.duplicate, changed: found.changed.map(c => c.path) };
}

/** After a rebuild: every kept hand-painted file applied again (newest wins per target). */
export function reapply({ dry = false, root = T } = {}) {
  const log = readJSON(path.join(root, 'ref/handpainted/applied.json'));
  const last = new Map(); for (const a of log.applied) last.set(a.target, a);
  const out = [];
  for (const a of last.values()) {
    const P = p => path.join(root, p);
    if (a.action === 'paint sheet' || a.action === 'rebaked from paint sheet') continue;   // his sheet IS the source now: any rebuild bakes it
    if (/^models\/(male|female)\/.+\.webp$/.test(a.target)) {
      const png = fs.readFileSync(P(a.kept)); const size = imageSize(fs.readFileSync(P(a.target))).size;
      if (!dry) fs.writeFileSync(P(a.target), toWebp(png, { size, alpha: false, quality: 88 }).bytes);
      out.push(a.target);
    } else if (/^models\/props\//.test(a.target)) {
      const pid = path.basename(a.target, '.glb');
      const files = new Map();
      const meshF = path.join(HAND, 'props', pid + '.glb'); const pngF = path.join(HAND, 'props', pid + '.png');
      let g = fs.existsSync(meshF) && /mesh/.test(a.action) ? parseGlb(fs.readFileSync(meshF)) : parseGlb(fs.readFileSync(P(a.target)));
      const cur = glbImages(parseGlb(fs.readFileSync(P(a.target))));
      (g.json.images || []).forEach((im, i) => { if (im.uri) { const f = path.join(HAND, 'props', decodeURIComponent(im.uri)); setImage(g, i, fs.existsSync(f) ? fs.readFileSync(f) : cur[i]?.bytes); } });
      if (fs.existsSync(pngF) && /painting/.test(a.action)) setImage(g, 0, fs.readFileSync(pngF), 'image/png');
      for (const im of glbImages(g)) if (im.bytes && im.mime !== 'image/webp') {
        const old = cur[im.index]?.bytes ? imageSize(cur[im.index].bytes) : imageSize(im.bytes);
        setImage(g, im.index, toWebp(im.bytes, { size: old.size, alpha: old.alpha, quality: 85 }).bytes, 'image/webp');
      }
      if (!dry) fs.writeFileSync(P(a.target), buildGlb(g));
      out.push(a.target); void files;
    } else if (/^models\/(male|female)\.glb$/.test(a.target)) {
      if (!dry) fs.copyFileSync(path.join(HAND, 'bodies', path.basename(a.target)), P(a.target));
      out.push(a.target);
    }
  }
  return out;
}

export function branchOf(root = T) {
  try { return execFileSync('git', ['-C', root, 'rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim(); } catch { return null; }
}

// ------------------------------------------------------------------ command line
const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(T, 'tools/review-import.mjs');
if (isMain) {
  const args = process.argv.slice(2);
  const flag = k => args.includes('--' + k);
  const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
  const dry = flag('dry');
  const branch = branchOf();
  if (!dry && PROTECTED.has(branch) && !flag('here')) {
    console.error(`This tree is on "${branch}". Apply returned art on the art-review branch (its own worktree, see review/README.md), or pass --here.`);
    process.exit(2);
  }
  if (flag('reapply')) {
    const out = reapply({ dry });
    console.log(`${dry ? 'Would put back' : 'Put back'} ${out.length} hand-painted file(s):\n  ` + out.join('\n  '));
    process.exit(0);
  }
  if (flag('approved') || opt('submission')) {
    const src = submissionSource({ api: opt('api') });
    const ids = opt('submission') ? [opt('submission')] : (await src.json('/submissions?status=approved&applied=0')).submissions.map(x => x.id).reverse();
    if (!ids.length) { console.log('No approved submissions waiting.'); process.exit(0); }
    let applied = 0; const failed = [];
    for (const id of ids) {
      try {   // one broken send (a file missing on the server, a refused file) does not stop the others
        const r = await applySubmission(src, id, { dry, force: flag('force'), commit: !flag('no-commit') && !dry, mark: !flag('no-mark') && !dry, bake: !flag('no-bake') });
        if (r.steps.length) applied++;
      } catch (e) { failed.push(id); console.log(`  submission #${id} NOT applied: ${e.message}`); }
    }
    if (failed.length) console.log(`Not applied: #${failed.join(', #')} — nothing of them was committed.`);
    if (!dry && applied && !flag('no-qa')) runQa();
    process.exit(failed.length ? 1 : 0);
  }
  const zipPath = args.find(a => !a.startsWith('--') && a !== opt('credit'));
  if (!zipPath) { console.error('usage: node tools/review-import.mjs <returned.zip> | --approved | --submission <id>  [--dry] [--force] [--no-qa] [--here]'); process.exit(1); }
  const credit = opt('credit') ? JSON.parse(opt('credit')) : null;
  const files = await zipFiles(fs.readFileSync(zipPath));
  const r = applyReturn(files, { dry, force: flag('force'), credit, source: path.basename(zipPath), bake: !flag('no-bake') });
  printResult(r, dry);
  if (!dry && r.steps.length && !flag('no-qa')) runQa();
}

export function printResult(r, dry) {
  console.log(`${dry ? 'Would change' : 'Changed'} ${r.steps.length} file(s):`);
  for (const s of r.steps) console.log(`  ${s.target}  ← ${s.file}  (${s.action}${s.notes.length ? '; ' + s.notes.join('; ') : ''})`);
  if (r.rebaked?.length) {
    console.log(dry ? 'Would rebake from his paint sheets:' : 'Rebaked from his paint sheets:');
    for (const x of r.rebaked) {
      const st = x.ok === null ? (x.later ? 'NOT baked yet (--no-bake): run ' + x.cmd : 'runs ' + x.cmd) : x.ok ? 'done: ' + x.rebuilt.join(', ') : 'FAILED (' + x.cmd + ')';
      console.log(`  ${x.sheet} → ${x.targets.join(', ')}  ${st}`);
      if (x.ok === false) for (const l of x.log || []) console.log('      ' + l);
    }
  }
  if (r.overridden?.length) { console.log('WARNING: both the paint sheet and the texture / model of a piece changed. The sheet wins; NOT used:'); for (const x of r.overridden) console.log(`  ${x.file}  (rebuilt from ${x.by} instead)`); }
  if (r.same?.length) console.log('Sheets saved again without a visible change (skipped): ' + r.same.join(', '));
  if (r.duplicate?.length) console.log('Sent under both names; the .png was used: ' + r.duplicate.join(', '));
  if (r.refused.length) { console.log('Refused (pass --force to apply anyway):'); for (const x of r.refused) console.log(`  ${x.file}: ${x.why}`); }
  if (r.skipped.length) console.log('Not used by the game: ' + r.skipped.join(', '));
  if (r.other.length) console.log('Not kit files (ignored): ' + r.other.join(', '));
  if (!r.steps.length && !r.refused.length) console.log('Nothing to apply: every kit file matches.');
}

export function runQa() {
  console.log('Running tools/qa.sh (≈6 min; waits for the machine lock; dev server 8401 must be up) …');
  const r = spawnSync('bash', [path.join(T, 'tools/qa.sh')], { stdio: 'inherit', cwd: T });
  if (r.status !== 0) console.log(`qa.sh finished with code ${r.status}: read its report (data/qa/report.json) before committing.`);
  return r.status;
}
void REPO; void sniffMime; void embedImages;

// ------------------------------------------------------------------ art submissions from games.radgh.com
// (function declarations: the command-line block above runs before any const down here exists)
/** GitHub usernames: letters, digits, single hyphens (not at either end), at most 39 characters. */
export function validGithub(s) { return typeof s === 'string' && /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/.test(s); }
function cleanName(s) { return String(s || '').replace(/[<>"\r\n\t\u0000-\u001f]/g, '').trim().slice(0, 60); }

/**
 * The commit credit for a submission. credit = { name, github, public } as the artist gave it; githubId = his numeric
 * GitHub id when known (gh api users/<name>). Only addresses he gave (a GitHub name → its noreply address) or a
 * placeholder on games.radgh.com are ever used.
 * → { name, email, author: 'Name <email>', line: 'Art by Name (submission #id)', trailer: 'Co-authored-by: …' | null }
 */
export function creditFor(credit, id, { githubId = null } = {}) {
  const c = credit || {};
  if (c.public === false) {
    const email = 'anonymous-artist@games.radgh.com';
    return { name: 'Anonymous artist', email, author: `Anonymous artist <${email}>`, line: `Art by Anonymous artist (submission #${id})`, trailer: null };
  }
  const gh = c.github && validGithub(String(c.github)) ? String(c.github) : null;
  const name = cleanName(c.name) || gh || 'Artist';
  const email = gh ? (githubId && /^\d+$/.test(String(githubId)) ? `${githubId}+${gh}@users.noreply.github.com` : `${gh}@users.noreply.github.com`)
    : `art-submission-${String(id).replace(/\D/g, '')}@games.radgh.com`;
  return { name, email, author: `${name} <${email}>`, line: `Art by ${name} (submission #${id})`, trailer: gh ? `Co-authored-by: ${name} <${email}>` : null };
}

/** The commit message for an applied submission. */
export function commitMessage(sub, cr, steps) {
  const what = [...new Set(steps.map(s => s.target))];
  return [`Tabard: art review — ${what.length} file${what.length === 1 ? '' : 's'} from submission #${sub.id}`, '',
    ...what.map(t => '- ' + t), '', cr.line + (sub.kit_version ? `, review kit ${sub.kit_version}` : '') + '.',
    ...(cr.trailer ? ['', cr.trailer] : [])].join('\n');
}

/** Where submissions come from: the droplet over ssh (default) or a local API (--api, tests). */
export function submissionSource({ api = null, ssh = 'rgs' } = {}) {
  const ok = p => /^\/[a-z0-9/?=&._-]+$/i.test(p);
  if (api) {
    const H = { 'x-rgs-admin': process.env.RGS_ADMIN_SECRET || '' };
    const get = async p => { const r = await fetch(api.replace(/\/api\/?$/, '') + '/internal/art' + p, { headers: H }); if (!r.ok) throw new Error(`${r.status} ${p}`); return r; };
    return {
      json: async p => (await get(p)).json(),
      bytes: async p => new Uint8Array(await (await get(p)).arrayBuffer()),
      post: async (p, body) => { const r = await fetch(api.replace(/\/api\/?$/, '') + '/internal/art' + p, { method: 'POST', headers: { ...H, 'content-type': 'application/json' }, body: JSON.stringify(body) }); if (!r.ok) throw new Error(`${r.status} ${p}`); return r.json(); },
    };
  }
  const run = (p, extra = '') => {
    if (!ok(p)) throw new Error('bad path ' + p);
    const cmd = `S=$(grep -m1 '^RGS_ADMIN_SECRET=' /etc/rgs/api.env | cut -d= -f2-); curl -fsS ${extra} -H "x-rgs-admin: $S" 'http://127.0.0.1:8600/internal/art${p}'`;
    const r = spawnSync('ssh', [ssh, cmd], { maxBuffer: 1 << 28 });
    if (r.status !== 0) throw new Error(`ssh ${ssh}: ${String(r.stderr).trim() || 'failed'} (${p})`);
    return r.stdout;
  };
  return {
    json: async p => JSON.parse(run(p).toString('utf8')),
    bytes: async p => new Uint8Array(run(p)),
    post: async (p, body) => JSON.parse(run(p, `-X POST -H 'content-type: application/json' -d '${JSON.stringify(body).replace(/'/g, '')}'`).toString('utf8')),
  };
}

/** The artist's numeric GitHub id (for the <id>+<name>@users.noreply.github.com address): `gh` when installed, else
 *  GitHub's public user lookup (no token). null when neither answers — the plain <name>@users.noreply… form is used. */
async function githubIdOf(user) {
  if (!validGithub(user)) return null;
  try { const r = spawnSync('gh', ['api', `users/${user}`, '--jq', '.id'], { encoding: 'utf8', timeout: 15000 }); if (r.status === 0 && /^\d+$/.test(r.stdout.trim())) return r.stdout.trim(); } catch { /* no gh */ }
  try {
    const r = await fetch(`https://api.github.com/users/${user}`, { headers: { accept: 'application/vnd.github+json', 'user-agent': 'tabard-review-import' }, signal: AbortSignal.timeout(15000) });
    const id = r.ok ? (await r.json()).id : null;
    return Number.isSafeInteger(id) ? String(id) : null;
  } catch { return null; }
}

/** Apply one submission to this tree (art-review), commit it with the artist's credit, mark it applied. */
export async function applySubmission(src, id, { dry = false, force = false, commit = true, mark = true, root = T, githubId, bake = true, rebake } = {}) {
  const sub = await src.json(`/submissions/${encodeURIComponent(id)}`);
  console.log(`Submission #${sub.id} from ${sub.who} (${sub.status}, ${sub.files.length} file${sub.files.length === 1 ? '' : 's'})${sub.note ? ': "' + sub.note + '"' : ''}`);
  if (sub.applied_at && !force) { console.log(`  already applied (${sub.applied_commit || 'no commit'}); --force applies it again`); return { steps: [], refused: [] }; }
  const files = new Map();
  for (const f of sub.files) files.set(f.path, await src.bytes(`/blob/${f.sha1}`));
  const cr = creditFor(sub.credit, sub.id, { githubId: githubId !== undefined ? githubId : (sub.credit?.github && sub.credit.public !== false ? await githubIdOf(sub.credit.github) : null) });
  const r = applyReturn(files, { manifest: sub.manifest, dry, force, root, credit: { name: cr.name, submission: sub.id }, source: `submission #${sub.id}`, bake, ...(rebake ? { rebake } : {}) });
  printResult(r, dry);
  if (dry || !r.steps.length) return r;
  const failed = (r.rebaked || []).filter(x => x.ok === false);
  if (failed.length) throw new Error(`the bake from ${failed.map(x => x.sheet).join(', ')} failed (see above); the files are written but nothing was committed`);
  const paths = [...new Set(r.steps.map(s => s.target)), 'ref/handpainted'];
  if (sub.status === 'approved' && sub.credit?.public !== false) { addCredit(root, sub, cr, r.steps); paths.push('data/art-credits.json', 'README.md'); }
  if (commit) {
    const g = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' });
    g('add', '--', ...paths);
    g('commit', '-q', `--author=${cr.author}`, '-m', commitMessage(sub, cr, r.steps), '--', ...paths);
    r.commit = g('rev-parse', 'HEAD').trim();
    console.log(`  committed ${r.commit.slice(0, 8)} as ${cr.author}`);
    if (mark && sub.status === 'approved') { await src.post(`/submissions/${sub.id}/applied`, { commit: r.commit }); console.log('  marked applied on the server'); }
  }
  return r;
}

/** data/art-credits.json + the "Art credits" list in the Tabard README (between its markers). Public, approved only. */
export function addCredit(root, sub, cr, steps) {
  const f = path.join(root, 'data/art-credits.json');
  const d = fs.existsSync(f) ? readJSON(f) : { _doc: 'Artists whose approved art review sends are in Tabard (tools/review-import.mjs). Public credits only.', credits: [] };
  const what = [...new Set(steps.map(s => s.target.replace(/^models\//, '').replace(/\.(webp|glb)$/, '')))].join(', ');
  d.credits = d.credits.filter(c => String(c.submission) !== String(sub.id));
  d.credits.push({ name: cr.name, ...(sub.credit?.github ? { github: sub.credit.github } : {}), what, date: new Date().toISOString().slice(0, 10), submission: String(sub.id), public: true });
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(d, null, 1) + '\n');
  const rm = path.join(root, 'README.md');
  if (fs.existsSync(rm)) {
    const txt = fs.readFileSync(rm, 'utf8'), a = '<!-- art-credits:start -->', b = '<!-- art-credits:end -->';
    const i = txt.indexOf(a), j = txt.indexOf(b);
    if (i >= 0 && j > i) {
      const list = d.credits.map(c => `- **${c.name}**${c.github ? ` ([@${c.github}](https://github.com/${c.github}))` : ''} — ${c.what} (${c.date}, send #${c.submission})`).join('\n');
      fs.writeFileSync(rm, txt.slice(0, i + a.length) + '\n' + list + '\n' + txt.slice(j));
    }
  }
}
