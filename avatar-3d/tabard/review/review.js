// Tabard art review page (README.md here): drop a returned review kit, see each change beside the original and on two
// Tabard characters (left: the site's files, right: the same look with the returned files swapped in, changes glowing).
import * as THREE from 'three';
import { createScene } from '../../js/scene.js';
import { createTabard, loadTabardData, CLIP_NAMES } from '../js/tabard.js';
import { addAnims } from '../js/anims-extra.js';
import { writeZip } from '../js/zip.js';
import { openZip, compareSource, buildOverrides, maskCanvas, SHEET_NOTE } from './compare.js';
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { setupSubmit, changedZip, loadSubmission, reviewSubmission } from './submit.js';

stopPageZoom();   // pinch zooms the 3D view, not the page (iPhone)

const TAB = new URL('../', import.meta.url);
const at = p => new URL(p, TAB).href;
const $ = s => document.querySelector(s);
const R = window.__review = { ready: false, errors: [], kit: null, changes: null, state: null, report: null };
window.addEventListener('error', e => R.errors.push(String(e.message)));
window.addEventListener('unhandledrejection', e => R.errors.push(String(e.reason?.message || e.reason)));

const BODY_NAMES = { male: 'Man', female: 'Woman' };
const CLIPS = ['idle', 'walk', 'run', 'attack', 'ready', 'cast', 'talk'];
const KIND_NAMES = { 'paint-sheet': 'Paint sheet', 'sheet-outline': 'Sheet outline (guide)', 'body-painting': 'Body painting', 'prop-painting': 'Piece painting', prop: '3D piece', body: 'Body model', scene: 'Blender scene', picture: 'Picture', model: 'Model', other: 'Other file' };
const state = R.state = { body: 'male', set: null, clip: 'idle', mode: 'side', ab: 'b', highlight: true, only: false, turn: 0, selected: null };
let D = null, src = null, report = null, view = null, actors = [], built = null, buildTurn = 0;

// ------------------------------------------------------------------ the kit on the site
(async () => {
  try {
    const latest = await fetch(at('review-kit/latest.json')).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    R.kit = latest;
    const a = $('#kit-link'); a.href = at('review-kit/' + latest.file); a.textContent = `Download the review kit (${(latest.bytes / 1e6).toFixed(1)} MB)`;
    $('#kit-note').textContent = `Newest kit: ${latest.version} — ${latest.sets.join('; ')}${latest.sheets ? `, ${latest.sheets} paint sheets` : ''}${latest.blend ? ', with a ready Blender scene' : ''}.`;
  } catch { $('#kit-link').hidden = true; }
  drawCredits();
  try { R.submitUi = setupSubmit({ nav: document.querySelector('.rv-links'), listSlot: $('#submit-slot'), cardSlot: $('#send-slot'),
    getZip: () => report && src && !src.submission ? changedZip(report, (report.manifest.root || 'tabard-review-kit') + '-changes') : null }); }
  catch (e) { R.errors.push('accounts: ' + e.message); }
  const qp = new URLSearchParams(location.search), zq = qp.get('zip'), sub = qp.get('submission');
  if (zq) { try { await loadBytes(new Uint8Array(await fetch(zq).then(r => r.arrayBuffer())), zq.split('/').pop()); } catch (e) { fail(e); } }
  if (sub) { try { $('#kit-note').textContent = 'Loading the send from the server…'; await showSource(await loadSubmission(sub)); ownerCard(); } catch (e) { fail(new Error(`Could not open send #${sub}: ${e.message}`)); } }
  R.ready = true;
})();

// ------------------------------------------------------------------ dropping a zip
const drop = $('#drop'), input = $('#zip-input');
for (const ev of ['dragenter', 'dragover']) drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); });
for (const ev of ['dragleave', 'drop']) drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); });
drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) loadFile(f); });
input.addEventListener('change', () => { const f = input.files[0]; if (f) loadFile(f); input.value = ''; });
$('#another').addEventListener('click', () => input.click());
async function loadFile(f) {
  if (!/\.zip$/i.test(f.name) && f.type !== 'application/zip' && f.type !== 'application/x-zip-compressed') return fail(new Error('Please pick a .zip file.'));
  try { await loadBytes(new Uint8Array(await f.arrayBuffer()), f.name); } catch (e) { fail(e); }
}
function fail(e) { $('#kit-note').textContent = e.message; $('#kit-note').classList.add('tb-warn'); R.errors.push('load: ' + e.message); }

/** Compare any source (a zip here; the submissions page hands one from the server) and show it. */
export async function showSource(source) {
  src = source;
  $('#kit-note').classList.remove('tb-warn'); $('#kit-note').textContent = 'Reading the zip…';
  report = R.report = await compareSource(src, { at });
  R.changes = report.changes.map(c => ({ path: c.path, kind: c.kind, status: c.status, warnings: c.warnings, info: c.info || [], share: c.texture?.diff?.share ?? null }));
  D = D || await loadTabardData();
  const sets = report.manifest.sets || [];
  state.set = sets[0]?.id || null;
  // the body with changes first
  const bodyCh = report.changes.find(c => c.rec?.body);
  if (bodyCh) state.body = bodyCh.rec.body;
  $('#result').hidden = false; $('#drop-wrap').classList.add('compact');
  $('#kit-note').textContent = `${src.name}: compared with kit ${report.manifest.version}.`;
  drawSummary(); drawControls(); R.submitUi?.refresh();
  if (!view) setupView();
  await rebuild();
  const first = report.changes.find(c => c.status === 'changed'); if (first) select(first);
}
async function loadBytes(bytes, name) { await showSource(openZip(bytes, name)); }
R.showSource = showSource;

// ------------------------------------------------------------------ summary + files
function drawSummary() {
  const ch = report.changes.filter(c => c.status === 'changed'), added = report.changes.filter(c => c.status !== 'changed');
  const probs = report.changes.filter(c => c.warnings.some(w => !/only for looking/.test(w)));
  $('#summary').textContent = `${ch.length} changed file${ch.length === 1 ? '' : 's'}${added.length ? `, ${added.length} other file${added.length === 1 ? '' : 's'}` : ''}; ${report.unchanged.length} unchanged, ${report.notSent.length} not sent (that's fine).`
    + (probs.length ? ` ${probs.length} need a look.` : '') + (report.warnings.length ? ' ' + report.warnings.join(' ') : '');
  const sheets = ch.filter(c => c.kind === 'paint-sheet');
  $('#sheet-note').hidden = !sheets.length;
  $('#sheet-note').textContent = sheets.length ? `${sheets.length} paint sheet${sheets.length === 1 ? '' : 's'} changed. ${SHEET_NOTE}` : '';
  const ul = $('#files'); ul.replaceChildren();
  for (const c of report.changes) {
    const li = document.createElement('li'), b = document.createElement('button');
    const badge = document.createElement('span'); badge.className = 'rv-badge';
    const bad = c.warnings.length && c.status !== 'ignored' && !(c.kind === 'scene');
    badge.textContent = c.status === 'changed' ? (bad ? 'check' : c.texture ? pct(c.texture.diff.share) : 'changed') : c.status === 'ignored' ? 'not used' : 'unknown';
    if (bad || c.status === 'unknown') badge.classList.add('warn'); else if (c.status !== 'changed') badge.classList.add('same');
    const what = document.createElement('span'); what.className = 'rv-what'; what.textContent = c.rec?.what || KIND_NAMES[c.kind] || c.path;
    const p = document.createElement('span'); p.className = 'rv-path'; p.textContent = c.path;
    b.append(badge, what, p); b.addEventListener('click', () => select(c)); c._btn = b;
    li.append(b); ul.append(li);
  }
  if (!report.changes.length) { const li = document.createElement('li'); li.className = 'tb-note'; li.textContent = 'Nothing changed: every file matches the kit.'; ul.append(li); }
}
const pct = s => s >= 0.1 ? Math.round(s * 100) + '%' : s >= 0.001 ? (s * 100).toFixed(1) + '%' : s > 0 ? '<0.1%' : '0%';

function select(c) {
  state.selected = c.path;
  for (const x of report.changes) x._btn?.classList.toggle('on', x === c);
  $('#detail-card').hidden = false; $('#detail-title').textContent = c.rec?.what || c.path;
  const el = $('#detail'); el.replaceChildren();
  for (const w of c.warnings) { const p = document.createElement('p'); p.className = 'rv-warn'; p.textContent = w; el.append(p); }
  for (const w of c.info || []) { const p = document.createElement('p'); p.className = 'tb-note rv-info'; p.textContent = w; el.append(p); }
  if (c.texture) textureView(el, c);
  if (c.mesh) meshView(el, c);
  // jump the 3D view to the body / a set that shows it
  const body = c.rec?.body; let redo = false;
  if (body && body !== state.body) { state.body = body; redo = true; }
  if (c.rec?.sets?.length && !c.rec.sets.includes(state.set)) { state.set = c.rec.sets[0]; redo = true; }
  if (redo) { drawControls(); rebuild(); }
}

// ------------------------------------------------------------------ texture view: side by side, changes, wipe
function textureView(el, c) {
  const { orig, mine, diff } = c.texture;
  const modes = document.createElement('div'); modes.className = 'tb-chips rv-tex-modes';
  const zoomRow = document.createElement('div'); zoomRow.className = 'tb-chips rv-tex-modes';
  const box = document.createElement('div');
  const info = document.createElement('p'); info.className = 'tb-note';
  info.textContent = `${diff.changed.toLocaleString()} of ${(diff.w * diff.h).toLocaleString()} pixels changed (${pct(diff.share)}).` + outsideNote(c);
  let mode = 'pair', crop = diff.box ? 'changes' : 'all';
  const area = () => {
    if (crop === 'all' || !diff.box) return [0, 0, diff.w, diff.h];
    const [x, y, w, h] = diff.box, pad = Math.max(16, Math.round(Math.max(w, h) * 0.15));
    const x0 = Math.max(0, x - pad), y0 = Math.max(0, y - pad);
    return [x0, y0, Math.min(diff.w, x + w + pad) - x0, Math.min(diff.h, y + h + pad) - y0];
  };
  const canvasOf = (im, a) => { const cv = document.createElement('canvas'); cv.width = a[2]; cv.height = a[3]; cv.getContext('2d').putImageData(im, -a[0], -a[1], a[0], a[1], a[2], a[3]); return cv; };
  const draw = () => {
    box.replaceChildren(); const a = area();
    if (mode === 'pair') {
      const pair = document.createElement('div'); pair.className = 'rv-pair';
      for (const [im, cap] of [[orig, 'As it is now'], [mine, 'Yours']]) { const f = document.createElement('figure'); const cv = canvasOf(im, a); cv.dataset.role = cap === 'Yours' ? 'mine' : 'orig'; const fc = document.createElement('figcaption'); fc.textContent = cap; f.append(cv, fc); pair.append(f); }
      box.append(pair);
    } else if (mode === 'diff') {
      const im = new ImageData(diff.w, diff.h);
      for (let p = 0, i = 0; p < diff.w * diff.h; p++, i += 4) {
        const l = (orig.data[i] * 0.3 + orig.data[i + 1] * 0.59 + orig.data[i + 2] * 0.11) * 0.45;
        if (diff.mask[p]) { im.data[i] = 255; im.data[i + 1] = 60; im.data[i + 2] = 40; } else { im.data[i] = im.data[i + 1] = im.data[i + 2] = l; }
        im.data[i + 3] = 255;
      }
      const f = document.createElement('figure'); f.className = 'rv-one'; const cv = canvasOf(im, a); cv.dataset.role = 'diff';
      const fc = document.createElement('figcaption'); fc.textContent = 'Changed pixels in red, the rest dimmed'; f.append(cv, fc); box.append(f);
    } else {
      const f = document.createElement('figure'); f.className = 'rv-one'; const cv = document.createElement('canvas'); cv.width = a[2]; cv.height = a[3]; cv.dataset.role = 'wipe';
      const co = canvasOf(orig, a), cm = canvasOf(mine, a);
      const slider = document.createElement('input'); slider.type = 'range'; slider.min = 0; slider.max = 100; slider.value = 50; slider.className = 'rv-wipe'; slider.setAttribute('aria-label', 'Wipe between the original and yours');
      const paint = () => { const g = cv.getContext('2d'), x = Math.round(a[2] * slider.value / 100); g.clearRect(0, 0, a[2], a[3]); g.drawImage(co, 0, 0); g.drawImage(cm, 0, 0, x, a[3], 0, 0, x, a[3]); g.fillStyle = '#ffcf7a'; g.fillRect(Math.max(0, x - 1), 0, 2, a[3]); };
      slider.addEventListener('input', paint); paint();
      const fc = document.createElement('figcaption'); fc.textContent = 'Left of the line: yours. Right: as it is now.'; f.append(cv, slider, fc); box.append(f);
    }
  };
  const chips = (row, list, get, set) => { row.replaceChildren(...list.map(([id, label]) => { const b = document.createElement('button'); b.className = 'tb-chip' + (get() === id ? ' on' : ''); b.textContent = label; b.dataset.mode = id; b.addEventListener('click', () => { set(id); chips(row, list, get, set); draw(); }); return b; })); };
  chips(modes, [['pair', 'Side by side'], ['diff', 'Changes'], ['wipe', 'Wipe']], () => mode, v => { mode = v; });
  if (diff.box) chips(zoomRow, [['changes', 'Close up on the changes'], ['all', 'Whole picture']], () => crop, v => { crop = v; });
  el.append(info, modes, zoomRow, box); draw();
}
/** Body paintings: the game copies only the armour boxes of each slot; changes outside them never show. */
function outsideNote(c) {
  if (c.kind !== 'body-painting' || !D) return '';
  const boxes = boxesForPaint(c.rec.outfit); if (!boxes.length) return '';
  const d = c.texture.diff; let out = 0;
  const inside = new Uint8Array(d.w * d.h);
  for (const [x, y, w, h] of boxes) for (let yy = y; yy < y + h; yy++) inside.fill(1, yy * d.w + x, yy * d.w + x + w);
  for (let p = 0; p < d.mask.length; p++) if (d.mask[p] && !inside[p]) out++;
  return out ? ` ${pct(out / (d.w * d.h))} of the picture changed outside the armour areas this painting is used for; those spots never show in the game.` : '';
}
function boxesForPaint(outfit, onlyWorn = null) {
  const out = [];
  for (const [id, it] of Object.entries(D.items.items)) {
    if (it.paint !== outfit || (onlyWorn && !onlyWorn.includes(id))) continue;
    for (const r of D.regions.slots[it.slot] || []) out.push(D.regions.regions[r].rect);
    for (const g of it.geosets || []) out.push(D.regions.geosets[g].rect);
  }
  return out;
}

function meshView(el, c) {
  const { orig, mine } = c.mesh;
  const dim = s => s.bbox.max.map((v, k) => ((v - s.bbox.min[k]) * 100).toFixed(1)).join(' × ') + ' cm';
  const t = document.createElement('div'); t.className = 'rv-stats';
  const rows = [['', 'Now', 'Yours'], ['Triangles', orig.triangles, mine.triangles], ['Points', orig.vertices, mine.vertices], ['Size', dim(orig), dim(mine)], ['Parts', orig.meshes, mine.meshes]];
  if (orig.skinned || mine.skinned) rows.push(['Bones', orig.bones.length, mine.bones.length]);
  for (const [k, a, b] of rows) { const x = document.createElement('b'); x.textContent = k; const y = document.createElement('span'); y.textContent = a; const z = document.createElement('span'); z.textContent = b; if (k && String(a) !== String(b)) z.className = 'diff'; t.append(x, y, z); }
  el.append(t);
  if (orig.skinned && !c.warnings.some(w => /Bones|skinned/.test(w))) { const p = document.createElement('p'); p.className = 'rv-ok'; p.textContent = 'Bone names match: it will animate.'; el.append(p); }
}

// ------------------------------------------------------------------ 3D view
function chipsInto(el, listOf, isOn, pick) {   // listOf: a list or a function giving it (redrawn after each pick)
  const list = typeof listOf === 'function' ? listOf() : listOf;
  el.replaceChildren(...list.map(([id, label]) => { const b = document.createElement('button'); b.className = 'tb-chip' + (isOn(id) ? ' on' : ''); b.textContent = label; b.dataset.id = id; b.addEventListener('click', () => { pick(id); chipsInto(el, listOf, isOn, pick); }); return b; }));
}
function drawControls() {
  chipsInto($('#c-body'), Object.entries(BODY_NAMES), id => id === state.body, id => { state.body = id; rebuild(); });
  chipsInto($('#c-set'), (report.manifest.sets || []).map(s => [s.id, s.name.replace(/^Warrior: /, '')]), id => id === state.set, id => { state.set = id; rebuild(); });
  chipsInto($('#c-clip'), CLIPS.map(k => [k, CLIP_NAMES[k] || k]), id => id === state.clip, id => { state.clip = id; for (const a of actors) a.play(id, 0.2); });
  const modes = () => [['side', 'Side by side'], ['ab', 'A / B']].concat(state.mode === 'ab' ? [['flip', state.ab === 'b' ? 'Showing yours: switch' : 'Showing now: switch']] : []);
  chipsInto($('#c-mode'), modes, id => id === state.mode, id => { if (id === 'flip') state.ab = state.ab === 'b' ? 'a' : 'b'; else state.mode = id; layout(); });
  chipsInto($('#c-mark'), [['glow', 'Glow changes'], ['only', 'Only changed pieces']], id => (id === 'glow' ? state.highlight : state.only), id => { if (id === 'glow') state.highlight = !state.highlight; else state.only = !state.only; applyMarks(true); });
}
$('#c-turn').addEventListener('input', e => { state.turn = +e.target.value; for (const a of actors) a.group.rotation.y = state.turn * Math.PI / 180; });

function setupView() {
  view = createScene($('#stage'), { background: 0x1c2029, ground: false });
  view.renderer.toneMapping = THREE.NoToneMapping;
  view.scene.add(new THREE.AmbientLight(0xfff4e6, 1.1));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshLambertMaterial({ color: 0x2b3039 }));
  floor.rotation.x = -Math.PI / 2; view.scene.add(floor);
  view.controls.target.set(0, 1.0, 0); view.camera.position.set(0, 1.35, 4.6); view.controls.update();
  view.addTicker((dt, t) => { for (const a of actors) a.update(dt); pulse(t); });
}

async function rebuild() {
  const turn = ++buildTurn;
  $('#loading').classList.remove('done');
  const set = (report.manifest.sets || []).find(s => s.id === state.set);
  const items = set ? set.items.map(i => i.id).filter(id => D.items.items[id]) : [];
  built = await buildOverrides(report, src, at, state.body);
  const [a, b] = await Promise.all([
    createTabard({ body: state.body, items, clip: 'idle' }),
    createTabard({ body: state.body, items, clip: 'idle', assetOverrides: built.overrides }),
  ]);
  await Promise.all([addAnims(a), addAnims(b)]);
  if (turn !== buildTurn) { a.dispose?.(); b.dispose?.(); return; }
  for (const x of actors) { view.scene.remove(x.group); x.dispose?.(); }
  actors = [a, b]; a.side = 'a'; b.side = 'b';
  for (const x of actors) { x.play(state.clip, 0); x.group.rotation.y = state.turn * Math.PI / 180; view.scene.add(x.group); }
  R.actors = actors; R.items = items;
  layout(); marks = null; applyMarks(true);
  $('#loading').classList.add('done');
}
function layout() {
  const [a, b] = actors; if (!a) return;
  document.body.classList.toggle('rv-ab', state.mode === 'ab');
  if (state.mode === 'side') { a.group.position.x = -0.6; b.group.position.x = 0.6; a.group.visible = b.group.visible = true; }
  else { a.group.position.x = b.group.position.x = 0; a.group.visible = state.ab === 'a'; b.group.visible = state.ab === 'b'; }
  $('#label-a').hidden = state.mode === 'ab' && state.ab !== 'a'; $('#label-b').hidden = state.mode === 'ab' && state.ab !== 'b';
}

// ------------------------------------------------------------------ marking the changed pieces
let marks = null;     // [{ mesh, mat, kind: 'paint' | 'mesh', side }]
const maskTex = new Map();
function texOf(key, d, clip) {
  const k = key + (clip ? '|' + JSON.stringify(clip) : '');
  if (!maskTex.has(k)) { const t = new THREE.CanvasTexture(maskCanvas(d, 2, clip)); t.flipY = false; maskTex.set(k, t); }
  return maskTex.get(k);
}
const propOf = o => { for (let p = o; p; p = p.parent) { const m = /^([^@:]+)@/.exec(p.name || ''); if (m) return { pid: m[1], holder: p }; } return null; };
function applyMarks(force) {
  if (!actors.length || !built) return;
  if (force || !marks) {
    marks = [];
    const [a, b] = actors;
    const worn = R.items || [];
    for (const actor of actors) actor.group.traverse(o => {
      if (!o.isMesh) return;
      const pr = propOf(o);
      if (pr) {
        const key = `models/props/${pr.pid}.glb`, m = built.masks[key];
        pr.holder.visible = !state.only || !!m;
        if (actor === b && m) marks.push({ mat: o.material, map: m === 'mesh' ? null : texOf(key, m) });
        return;
      }
      if (/^face_layer|hair/i.test(o.name) || o.material?.map?.isCanvasTexture === false && !o.isSkinnedMesh) return;
      if (!o.isSkinnedMesh) return;
      // the body: its paint glows where a worn piece's painting changed (only inside the boxes that piece paints)
      const bodyKey = `models/${state.body}.glb`;
      const keys = Object.keys(built.masks).filter(k => k.startsWith(`models/${state.body}/`));
      const anyBody = keys.some(k => boxesForPaint(k.split('/').pop().replace('.webp', ''), worn).length) || built.masks[bodyKey];
      o.material.transparent = state.only && !anyBody; o.material.opacity = state.only && !anyBody ? 0.22 : 1; o.material.depthWrite = !(state.only && !anyBody);
      if (actor !== b) return;
      if (built.masks[bodyKey]) { marks.push({ mat: o.material, map: null }); return; }
      for (const k of keys) {
        const clip = boxesForPaint(k.split('/').pop().replace('.webp', ''), worn);
        if (clip.length && built.masks[k]?.mask) marks.push({ mat: o.material, map: texOf(k, built.masks[k], clip) });
      }
    });
    // one mark per material (the body's pieces share one); several masks on one material: the first wins
    const seen = new Set(); marks = marks.filter(m => !seen.has(m.mat) && seen.add(m.mat));
    for (const m of marks) { m.mat.emissiveMap = m.map; m.mat.needsUpdate = true; }
    R.marked = marks.length;
  }
}
function pulse(t) {
  if (!marks) return;
  const k = state.highlight ? 0.32 + 0.3 * Math.sin(t * 4.5) : 0;
  for (const m of marks) m.mat.emissive.setRGB(k, k * 0.62, k * 0.12);
}
R.highlighted = () => (marks || []).length;
setInterval(() => { if (actors.length && marks && actors[1]) { let n = 0; actors[1].group.traverse(o => { if (o.isMesh && propOf(o)) n++; }); if (n !== R._meshes) { R._meshes = n; applyMarks(true); } } }, 700);   // late-loading pieces get marked too

// ------------------------------------------------------------------ hand-off: changed files, summary
function summaryText() {
  const lines = [`Tabard art review — ${src.name} (kit ${report.manifest.version}, ${report.manifest.commit?.slice(0, 8) || ''})`];
  for (const c of report.changes) {
    let s = `- ${c.path} — ${c.rec?.what || KIND_NAMES[c.kind]}: `;
    if (c.status === 'ignored') s += 'not used by the game';
    else if (c.status === 'unknown') s += 'NOT A KIT FILE';
    else if (c.texture) s += `${pct(c.texture.diff.share)} of pixels changed${c.kind === 'paint-sheet' ? ' (projected onto the model on import)' : ''}`;
    else if (c.mesh) s += `${c.mesh.orig.triangles} → ${c.mesh.mine.triangles} triangles`;
    else s += 'changed';
    if (c.warnings.length) s += ` [${c.warnings.join(' ')}]`;
    lines.push(s);
  }
  lines.push(`${report.unchanged.length} unchanged, ${report.notSent.length} not sent.`);
  lines.push('Import: node tools/review-import.mjs <zip>  (avatar-3d/tabard; see review/README.md)');
  return lines.join('\n');
}
R.summaryText = () => summaryText();
$('#copy').addEventListener('click', async () => {
  const t = summaryText();
  try { await navigator.clipboard.writeText(t); $('#copy-note').textContent = 'Summary copied.'; }
  catch { const ta = document.createElement('textarea'); ta.value = t; ta.rows = 8; ta.style.width = '100%'; $('#copy-note').replaceChildren(ta); ta.select(); }
});
$('#download').addEventListener('click', async () => {
  const enc = new TextEncoder(), root = (report.manifest.root || 'tabard-review-kit') + '-changes';
  const files = report.changes.filter(c => c.status === 'changed' || c.status === 'unknown').map(c => ({ name: `${root}/${c.path}`, data: c.bytes, store: true }));
  files.push({ name: `${root}/manifest.json`, data: enc.encode(JSON.stringify(report.manifest, null, 1)) });
  files.push({ name: `${root}/review-summary.txt`, data: enc.encode(summaryText()) });
  const z = writeZip(files);
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([z], { type: 'application/zip' })); a.download = root + '.zip'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

// ------------------------------------------------------------------ the owner: approve / reject a send opened from the admin page
function ownerCard() {
  const sub = src?.submission; if (!sub) return;
  const comment = document.createElement('textarea'); comment.rows = 2; comment.id = 'review-comment'; comment.placeholder = 'Comment for the artist (optional)'; comment.value = sub.review_comment || '';
  const msg = document.createElement('p'); msg.className = 'tb-note'; msg.id = 'review-msg';
  const btn = (status, label) => { const b = document.createElement('button'); b.className = 'tb-chip'; b.dataset.status = status; b.textContent = label;
    b.addEventListener('click', async () => { msg.textContent = 'Saving…'; try { await reviewSubmission(sub.id, status, comment.value); sub.status = status; msg.textContent = `Marked ${status}. The artist sees it in his menu.`; } catch (e) { msg.textContent = e.message; } }); return b; };
  const c = sub.credit || {};
  const card = document.createElement('div'); card.className = 'tb-card'; card.id = 'owner-card';
  const h2 = document.createElement('h2'); h2.textContent = `Send #${sub.id} from ${sub.who}`;
  const info = document.createElement('p'); info.className = 'tb-note';
  info.textContent = `${new Date(sub.created_at).toLocaleString()} · now: ${sub.status}${sub.note ? ' · "' + sub.note + '"' : ''} · credit: ${c.public === false ? 'Anonymous artist' : c.name || sub.who}${c.github ? ' (GitHub ' + c.github + ')' : ''}`;
  const row = document.createElement('div'); row.className = 'tb-chips'; row.append(btn('approved', 'Approve'), btn('rejected', 'Reject'));
  card.append(h2, info, comment, row, msg); $('#owner-slot').replaceChildren(card);
}

// ------------------------------------------------------------------ art credits (data/art-credits.json, written by tools/review-import.mjs)
async function drawCredits() {
  try {
    const d = await fetch(at('data/art-credits.json')).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
    const list = (d.credits || []).filter(c => c.public !== false);
    if (!list.length) return;
    $('#credit-list').replaceChildren(...list.map(c => { const li = document.createElement('li'); li.textContent = `${c.name} — ${c.what} (${c.date})`; return li; }));
    $('#credits').hidden = false;
  } catch { /* none yet */ }
}
