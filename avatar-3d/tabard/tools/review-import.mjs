#!/usr/bin/env node
// Tabard art review: bring an artist's returned review kit into the repo (docs: review/README.md, docs/ART-REVIEW.md on
// the art-review branch).
//
//   node tools/review-import.mjs <returned.zip> [--dry] [--force] [--no-qa] [--here] [--credit '<json>']
//   node tools/review-import.mjs --reapply [--dry]      after a body or prop rebuild: put every hand-painted file back
//
// What it does, per changed file (compared with the kit's manifest by sha1; unchanged files are skipped):
//   body-paintings/<body>/<outfit>.png → models/<body>/<outfit>.webp (WebP q88, the original size — like tools/publish.py)
//   props/<id>.png (a prop's painting) → re-embedded in models/props/<id>.glb as WebP q85, alpha kept (like tb_prop.py bake)
//   props/<id>.glb (a reshaped prop)   → models/props/<id>.glb, its pictures embedded as WebP (from the zip, else the old one)
//   bodies/<body>.glb                  → models/<body>.glb (bone names must match; see the warning it prints)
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
    if (/(^|\/)(README\.(txt|md)|manifest\.json)$/i.test(p)) continue;
    const rec = rows.get(p);
    if (!rec) { other.push(p); continue; }
    if (sha1(b) !== rec.sha1) changed.push({ path: p, rec, bytes: b });
  }
  return { changed, other };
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
export function applyReturn(files, { manifest = pickManifest(files), dry = false, force = false, root = T, credit = null, source = 'zip' } = {}) {
  const { changed, other } = changedFiles(files, manifest);
  const steps = [], refused = [];
  const P = p => path.join(root, p);
  const write = (target, bytes) => { if (!dry) { fs.mkdirSync(path.dirname(P(target)), { recursive: true }); fs.writeFileSync(P(target), bytes); } };
  const keep = (rel, bytes) => { if (!dry) { fs.mkdirSync(path.dirname(path.join(root, 'ref/handpainted', rel)), { recursive: true }); fs.writeFileSync(path.join(root, 'ref/handpainted', rel), bytes); } };
  const moved = (target, wantSha, label) => {
    if (!fs.existsSync(P(target))) return `${target} no longer exists in the repo`;
    const now = label === 'image' ? null : sha1(fs.readFileSync(P(target)));
    return now && now !== wantSha ? `${target} changed in the repo since the kit was made` : null;
  };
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
      const fromZip = u => files.get('props/' + u.split('/').pop());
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
  const skipped = changed.filter(c => !['body-painting', 'prop', 'prop-painting', 'body'].includes(c.rec.kind)).map(c => c.path);
  if (!dry && steps.length) {
    const log = fs.existsSync(path.join(root, 'ref/handpainted/applied.json')) ? readJSON(path.join(root, 'ref/handpainted/applied.json')) : { _doc: 'Hand-painted files applied by tools/review-import.mjs; --reapply puts them back after a rebuild.', applied: [] };
    for (const s of steps) log.applied.push({ ...s, kit: manifest.version, source, at: new Date().toISOString(), ...(credit ? { credit } : {}) });
    fs.writeFileSync(path.join(root, 'ref/handpainted/applied.json'), JSON.stringify(log, null, 1) + '\n');
  }
  return { steps, refused, other, skipped, changed: changed.map(c => c.path) };
}

/** After a rebuild: every kept hand-painted file applied again (newest wins per target). */
export function reapply({ dry = false, root = T } = {}) {
  const log = readJSON(path.join(root, 'ref/handpainted/applied.json'));
  const last = new Map(); for (const a of log.applied) last.set(a.target, a);
  const out = [];
  for (const a of last.values()) {
    const P = p => path.join(root, p);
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
  const zipPath = args.find(a => !a.startsWith('--') && a !== opt('credit'));
  if (!zipPath && !flag('approved') && !opt('submission')) { console.error('usage: node tools/review-import.mjs <returned.zip> [--dry] [--force] [--no-qa] [--here]'); process.exit(1); }
  const credit = opt('credit') ? JSON.parse(opt('credit')) : null;
  const files = await zipFiles(fs.readFileSync(zipPath));
  const r = applyReturn(files, { dry, force: flag('force'), credit, source: path.basename(zipPath) });
  printResult(r, dry);
  if (!dry && r.steps.length && !flag('no-qa')) runQa();
}

export function printResult(r, dry) {
  console.log(`${dry ? 'Would change' : 'Changed'} ${r.steps.length} file(s):`);
  for (const s of r.steps) console.log(`  ${s.target}  ← ${s.file}  (${s.action}${s.notes.length ? '; ' + s.notes.join('; ') : ''})`);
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
