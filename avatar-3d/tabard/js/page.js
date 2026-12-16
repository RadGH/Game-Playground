// Tabard review page: dressing room (one character, every slot), comparison (today's Chibi 2.6, the Quaternius
// original, the new bodies), crowd test. See index.html for the URL options and the test hook.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { createScene } from '../../js/scene.js';
import { adoptStage } from '../../../shared/tool-stage.js';
import { createTabard, loadTabardData, CLIPS, CLIP_NAMES, TEXTURE_SHARING, sharedTextureStats, MATERIALS, ARMOUR_SLOTS, setMaterials, faceCoverOf } from './tabard.js';
import { FACE_OPTIONS, defaultLook, marksOf, withMark } from './face.js';
import { migratePreset, normalizePreset, resolvePreset, presetFromTabard, presetJSON, TRAVELLER_KEY, displayOf } from './preset.js';
import { fmt } from '../../../shared/format.js';
import { bannerPage } from './banner-page.js';
import { avatarPage } from './avatar-page.js';
import { farmPage } from './farm-page.js';
import { tradesPage } from './trades-page.js';
import { tiersPage } from './tiers-page.js';
import { loadTrades, dressFor } from './trades.js';
import { getTextureFilter, setTextureFilter, trackTextureFilter } from '../../../shared/texfilter.js';
import { addAnims } from './anims-extra.js';
import { CLOTH_STYLE, setClothWind } from './cloth.js';
import { EXTRA, GROUP_ORDER, LIBRARY_GROUPS, attacksFor, weaponKind } from './anims-catalog.js';

const q = new URLSearchParams(location.search);
const $ = s => document.querySelector(s);
const T = window.__tabard = { ready: false, tab: null, actors: [], errors: [] };
window.addEventListener('error', e => T.errors.push(String(e.message)));
window.addEventListener('unhandledrejection', e => T.errors.push(String(e.reason?.message || e.reason)));

const D = await loadTabardData();
// unfinished work (items.json / outfits.json "wip": true — sets still being painted or baked) stays out of every list
// until it is done; ?wip=1 shows it (review shots while building)
if (new URLSearchParams(location.search).get('wip') !== '1') {
  for (const k of ['items', 'sets']) for (const [id, x] of Object.entries(D.items[k])) if (x.wip) delete D.items[k][id];
}
T.data = D;   // tests/qa-props.mjs lists items from it
const view = createScene($('#stage'), { background: 0x1c2029, ground: false });
T.view = view;   // tests/qa-shots.mjs drives the camera
view.renderer.toneMapping = THREE.NoToneMapping;
// painted textures carry their own shading: a soft, even fill so they read as painted, with a gentle key light
view.scene.add(new THREE.AmbientLight(0xfff4e6, 1.1));
// T3: the shared stage, studio look — no tone mapping (painted textures carry their own shading), a soft-edged floor
// that fades into the backdrop instead of a hard-edged disc, a gentle backdrop gradient, a little environment light,
// Reset view, a stats pill, Picture quality and Full screen in ☰
const toolStage = adoptStage({ THREE, renderer: view.renderer, scene: view.scene, camera: view.camera, controls: view.controls, el: $('#stage'), tone: false, env: 0.2, ground: { radius: 7, color: '#2d323c' }, pillAt: 'left' });
T.stage = toolStage;
const BODY_NAMES = { male: 'Man', female: 'Woman' };
// Motion picker (animation round 2026-12-03): every clip, grouped by kind; 'Fits what you hold' first. Library names
// (js/tabard.js CLIP_NAMES) and the extras (js/anims-catalog.js EXTRA) side by side; one-shots repeat after a short pause.
const LIB_LABEL = { ...CLIP_NAMES, run: 'Run', runOld: 'Old run (library)', walk: 'Walk', walkOld: 'Old walk (library)' };
const clipLabel = id => EXTRA[id]?.label || LIB_LABEL[id] || id;
const groupClips = g => [...(LIBRARY_GROUPS[g] || []), ...Object.keys(EXTRA).filter(k => EXTRA[k].group === g)];
const SPEEDS = [[1, 'Normal'], [0.5, 'Half'], [0.25, 'Quarter']];
// Cape cloth (F4 2026-12-03): the new cloth on the fine grid (the player's own character in a game), on the crowd grid,
// or the old stiff sheet; moving about so the cape trails, swings on turns and settles when stopping; the wind.
const CLOTHS = [['high', 'New'], ['low', 'New, crowd grid'], ['old', 'Old']];
const ROAMS = [['stand', 'Standing'], ['circle', 'Run a circle'], ['runstop', 'Run, stop, turn']];
const WINDS = [['calm', 'Calm', 0], ['breeze', 'Breeze', 0.12], ['windy', 'Windy', 0.5], ['gale', 'Gale', 1]];
const SLOT_ORDER = ['head', 'hair', 'eyes', 'neck', 'shoulders', 'back', 'chest', 'tabard', 'belt', 'hands', 'bracers', 'legs', 'feet', 'mainhand', 'offhand'];

function chip(label, on, onClick) {
  const b = document.createElement('button'); b.className = 'tb-chip' + (on ? ' on' : ''); b.textContent = label;
  b.addEventListener('click', onClick); return b;
}
function chipsInto(el, list, isOn, pick) {
  el.replaceChildren(...list.map(([id, label]) => chip(label, isOn(id), () => { pick(id); chipsInto(el, list, isOn, pick); })));
}
function statsInto(el, rows) {
  el.replaceChildren(...rows.flatMap(([k, v]) => { const dt = document.createElement('dt'), dd = document.createElement('dd'); dt.textContent = k; dd.textContent = v; return [dt, dd]; }));
}
function clearStage() {
  for (const a of T.actors) { view.scene.remove(a.group); a.dispose?.(); }
  T.actors = [];
  for (const o of [...view.scene.children]) if (o.userData.tbExtra) view.scene.remove(o);
}
const loading = (on, text = 'Loading characters…') => { $('#loading').textContent = text; $('#loading').classList.toggle('done', !on); };
let tick = null;
view.addTicker(dt => { if (T.__freeze) return; for (const a of T.actors) a.update(dt); tick?.(dt); });   // __freeze: tests/look.mjs holds a pose
// Display → Textures (owner O9 2026-12-05): Crisp (each painted pixel a sharp square up close; the default) or Smooth
// (the old soft blend). Shared with the games (shared/texfilter.js, kept on this device); ?tex=smooth|crisp for shots.
if (q.get('tex')) try { setTextureFilter(q.get('tex'), { store: false }); } catch { /* unknown value: keep the stored one */ }
const texKeep = trackTextureFilter(view.scene, { every: 1000 });
view.addTicker(() => texKeep.tick());
const TEX_MODES = [['crisp', 'Crisp'], ['smooth', 'Smooth']];
const TEX_NOTE = { crisp: 'Crisp: every painted pixel stays a sharp square up close, like classic games. Far away it still blends, so nothing sparkles.', smooth: 'Smooth: painted pixels blend softly into each other up close.' };
const texNote = () => { $('#d-texfilter-note').textContent = TEX_NOTE[getTextureFilter()]; };
chipsInto($('#d-texfilter'), TEX_MODES, k => k === getTextureFilter(), k => { setTextureFilter(k); texNote(); });
texNote();
T.texFilter = { get: getTextureFilter, set: setTextureFilter };   // tests/crisp-shots.mjs

// ------------------------------------------------------------------ dressing room
// hair colours offered on the page (any colour works: the layer tints one shared picture)
const HAIR_COLORS = [['Black', '#1d1714'], ['Dark brown', '#3b2618'], ['Brown', '#5a3a22'], ['Chestnut', '#7a4a2a'], ['Auburn', '#8a3a20'],
  ['Ginger', '#b4602c'], ['Honey', '#b8894a'], ['Blonde', '#d8b878'], ['Ash', '#9a8f80'], ['Grey', '#8a8a8a'], ['White', '#e8e4dc'],
  ['Teal', '#2f7f7a'], ['Violet', '#6a3f8f'], ['Rose', '#b04a6a']];
const dress = { hair: q.get('hair') ? { id: q.get('hair'), color: q.get('hairColor') || '#3b2618' } : null, body: q.get('body') || 'male', set: q.get('set') || 'plate', clip: q.get('clip') || 'idle', group: q.get('group') || null, speed: 1, cloth: q.get('cloth') || 'high', roam: q.get('roam') || 'stand', wind: q.get('wind') || 'calm', calm: 60, spin: false, actor: null, preset: null, missing: [],
  // F12 display toggles (?helm=0 ?cape=0 ?face=1; a saved look brings its own) and F13 gear filters (?mat= ?q= ?open=)
  display: { showHelm: q.get('helm') !== '0', showCape: q.get('cape') !== '0', faceOpen: q.get('face') === '1' },
  mat: MATERIALS.includes(q.get('mat')) ? q.get('mat') : 'all', find: (q.get('q') || '').slice(0, 40), kinds: { mainhand: 'all', offhand: 'all' },
  open: new Set((q.get('open') || '').split(',').filter(Boolean)) };
// The traveller's look is kept as a shared appearance preset (js/preset.js) — the same JSON Oathwild and Wyrmroad read.
// ?look=<preset JSON> loads one; with no ?set / ?hair / ?look the last look made here comes back (this browser only).
const LOOK_KEY = TRAVELLER_KEY;   // 'tabard.look': the traveller Oathwild's and Wyrmroad's creators offer
const storeGet = () => { try { return localStorage.getItem(LOOK_KEY); } catch { return null; } };
const storeSet = v => { try { if (v == null) localStorage.removeItem(LOOK_KEY); else localStorage.setItem(LOOK_KEY, v); } catch { /* private window: not kept */ } };
{
  const saved = q.get('look') || (!q.get('set') && !q.get('hair') && !q.get('body') ? storeGet() : null);
  if (saved) { dress.preset = migratePreset(saved, D); dress.body = dress.preset.body; dress.set = null; if (!['helm', 'cape', 'face'].some(k => q.has(k))) dress.display = displayOf(dress.preset); }
}
async function showDress() {
  clearStage(); loading(true);
  CLOTH_STYLE.v = dress.cloth === 'old' ? 1 : 2; setClothWind({ strength: (WINDS.find(w => w[0] === dress.wind) || WINDS[0])[2] });
  const set = D.items.sets[dress.set];
  const r = dress.preset ? resolvePreset({ ...dress.preset, body: dress.body }, { data: D }) : null;
  dress.missing = r ? r.missing : [];
  const a = await createTabard({ body: dress.body, items: r ? r.items : set ? set.items : [], look: r ? r.look : null, clip: 'idle', calm: dress.calm / 100, keepCanvas: true, clothDetail: dress.cloth === 'low' ? 'low' : 'high',
    banner: r ? r.banner : dress.preset?.banner ?? null, bannerOn: r ? r.bannerOn : null, ...dress.display });   // the atlas preview shows its live canvas; the look's banner
  if (dress.hair && !r) await a.setLook({ ...(a.look || defaultLook(a.body)), hair: dress.hair });
  await addAnims(a);                                  // the extra clips (js/anims-extra.js): t.play knows them now
  a._mixer.timeScale = dress.speed;
  a.play(dress.clip, 0);
  view.scene.add(a.group); T.actors = [a]; dress.actor = a;
  view.controls.target.set(0, 1.0, 0); view.camera.position.set(0.9, 1.5, 3.6); view.controls.update();
  let waitAgain = 0;
  const roam = { t: 0, x: 0, z: 0, yaw: 0, phase: 'run', left: 2.2, clip: null };
  tick = dt => {
    if (dress.spin) a.group.rotation.y += dt * 0.5;
    if (dress.roam !== 'stand' && roamStep(a, roam, dt)) return;
    // a one-shot that has finished plays again after a short pause, so a picked attack keeps showing
    const act = a._mixer._actions.find(x => x.isRunning() || (x.enabled && x.getEffectiveWeight() > 0.99));
    // (a one-shot that settled back into the idle by itself — js/anims-extra.js — counts as finished)
    if (a._extra?.settled === dress.clip || (act && act.loop === THREE.LoopOnce && act.time >= act.getClip().duration - 1e-3)) { waitAgain += dt; if (waitAgain > 0.8) { waitAgain = 0; a.play(dress.clip, 0.2); } } else waitAgain = 0;
  };
  const atlas = $('#d-atlas'); atlas.replaceChildren(a.canvas);
  loading(false); drawDress(); if (!r) keepLook(); else drawLookNote();
}
/** After every change: the look as a preset, kept for next time (and window.__tabard.preset for tests). */
function keepLook(a = dress.actor) {
  if (!a) return;
  dress.preset = presetFromTabard(a, { colors: dress.preset?.colors, name: dress.preset?.name });
  for (const [slot, e] of Object.entries(dress.preset.slots)) { const old = T.preset?.slots?.[slot]; if (old?.ref && old.item === e.item) e.ref = old.ref; }
  for (const [slot, e] of Object.entries(T.preset?.slots || {})) if (!(slot in dress.preset.slots) && !D.items.slots[slot]) dress.preset.slots[slot] = e;   // slots Tabard does not draw (a game's tool) stay
  dress.missing = dress.missing.filter(m => a.worn[m.slot] === m.standIn && m.standIn);
  for (const m of dress.missing) if (T.preset?.slots?.[m.slot]) dress.preset.slots[m.slot] = T.preset.slots[m.slot];   // a stand-in is not saved over the gear it stands in for
  T.preset = dress.preset; storeSet(presetJSON(dress.preset)); drawLookNote();
}
function drawLookNote() {
  T.preset = dress.preset;
  const el = $('#d-look-note'); if (!el) return;
  el.textContent = dress.missing.length
    ? `Some saved gear was not found, so plain stand-ins are worn: ${dress.missing.map(m => D.items.slots[m.slot]?.name || m.slot).join(', ')}.`
    : 'This look is kept for next time. Games that use Tabard characters load the same look.';
  el.classList.toggle('tb-warn', dress.missing.length > 0);
}
function drawDress() {
  const a = dress.actor; if (!a) return;
  chipsInto($('#d-body'), Object.entries(BODY_NAMES), id => id === dress.body, id => { dress.body = id; if (dress.actor) { dress.preset = presetFromTabard(dress.actor, { colors: dress.preset?.colors }); dress.preset.body = id; dress.preset.face = normalizePreset({ body: id }).face; } showDress(); });   // gear, skin and hair stay; the face starts from that body's own
  drawShow(a); drawGear(a);
  drawHair(a); drawFace(a);
  drawMotion(a); drawCloth(a);
  $('#d-calm').value = dress.calm; $('#d-calm-out').textContent = `${fmt(dress.calm, { decimals: 0 })}%`;
  drawDressStats(a);
}
const setDressQ = (k, v) => { const u = new URL(location.href); if (v == null || v === '') u.searchParams.delete(k); else u.searchParams.set(k, v); history.replaceState(null, '', u); };
/** A section header's "current pick": a name, and a colour square when the pick has one (hair colour, skin). */
function pickLabel(el, text, color = null, mat = null) {
  if (!el) return;
  const parts = [];
  if (color) { const i = document.createElement('i'); i.style.background = color; parts.push(i); }   // dynamic colour: inline on purpose
  const t = document.createElement('span'); t.textContent = text; parts.push(t);
  if (mat) { const m = document.createElement('i'); m.className = `tb-mat-tag ${mat}`; m.textContent = MAT_NAMES[mat]; parts.push(m); }
  el.replaceChildren(...parts);
}
/**
 * Sections (<details class="tb-acc" data-acc>) in `root`: open ones are kept in `openSet` (redraws keep them open, ?open=
 * keeps them in the link); on a phone opening one closes the others, so the list you are in stays on screen.
 */
const NARROW = matchMedia('(max-width: 899px)');
function wireSections(root, openSet, changed) {
  root.addEventListener('toggle', e => {
    const d = e.target; if (!d.matches?.('details.tb-acc[data-acc]')) return;
    const k = d.dataset.acc;
    if (d.open && !openSet.has(k)) {
      openSet.add(k);
      if (NARROW.matches) for (const o of root.querySelectorAll('details.tb-acc[data-acc][open]')) if (o !== d) { openSet.delete(o.dataset.acc); o.open = false; }
      changed(k);
    } else if (!d.open && openSet.has(k)) { openSet.delete(k); changed(k); }
  }, true);
  for (const d of root.querySelectorAll('details.tb-acc[data-acc]')) d.open = openSet.has(d.dataset.acc);
}
const MAT_NAMES = { cloth: 'Cloth', leather: 'Leather', mail: 'Mail', plate: 'Plate' };
// weapon kinds for the hands' filter (anims-catalog.js weaponKind), in the order they are offered
const KIND_NAMES = { sword: 'Swords', haft: 'Axes and maces', dagger: 'Daggers', spear: 'Spears', staff: 'Staffs', wand: 'Wands', bow: 'Bows',
  crossbow: 'Crossbows', twohander: 'Two-handed', massive: 'Massive', shield: 'Shields', orb: 'Orbs', tome: 'Books', lantern: 'Lanterns', quiver: 'Quivers', tool: 'Farm tools' };
// Massive weapons (owner G11 2026-12-03: the big-headed two-handers, items.json `massive`) have their own chip; they still
// animate as two-handers (weaponKind)
const kindOf = (id, it) => it?.massive ? 'massive' : weaponKind(id, it?.name);
/** Show: helmet, cape, face cover (F12). Live on the character (setDisplay), kept in the look. */
function drawShow(a) {
  const d = dress.display, cover = faceCoverOf(D, a.worn.head);
  const sw = (key, label, help, on, disabled, flip) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'tb-switch'; b.dataset.k = key;
    b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(on)); b.disabled = !!disabled;
    const t = document.createElement('span'); t.textContent = label;
    if (help) { const sm = document.createElement('small'); sm.textContent = help; t.append(sm); }
    b.append(t); b.addEventListener('click', flip); return b;
  };
  const set = async patch => {
    Object.assign(dress.display, patch);
    setDressQ('helm', dress.display.showHelm ? null : '0'); setDressQ('cape', dress.display.showCape ? null : '0'); setDressQ('face', dress.display.faceOpen ? '1' : null);
    await a.setDisplay(dress.display); drawShow(a); drawDressStats(a); keepLook();
  };
  const coverHelp = !cover ? 'This headpiece leaves the face open'
    : !cover.canOpen ? 'This helmet is closed all round: it stays shut'
    : cover.kind === 'mask' ? (d.faceOpen ? 'Mask pulled down to the neck' : 'Mask over the nose and mouth') : (d.faceOpen ? 'Visor raised' : 'Visor down over the face');
  const rows = [
    sw('helm', 'Show helmet', a.worn.head ? null : 'Nothing worn on the head', d.showHelm, false, () => set({ showHelm: !d.showHelm })),
    sw('cape', 'Show cape', a.worn.back ? null : 'No cape worn', d.showCape, false, () => set({ showCape: !d.showCape })),
  ];
  if (d.showHelm) rows.push(sw('face', 'Face cover open', coverHelp, d.faceOpen, !cover?.canOpen, () => set({ faceOpen: !d.faceOpen })));
  $('#d-show').replaceChildren(...rows);
  $('#d-show-note').textContent = d.showHelm ? '' : 'The helmet is still worn, just not shown: the hair shows instead.';
}
/** Does an item pass the gear filters? (material on armour slots + outfits, weapon kind on the hands, words in the name) */
function passes(id, slot) {
  const it = D.items.items[id];
  if (dress.mat !== 'all' && ARMOUR_SLOTS.includes(slot) && it.material !== dress.mat) return false;
  const k = dress.kinds[slot]; if (k && k !== 'all' && kindOf(id, it) !== k) return false;
  return words(it.name);
}
const words = name => !dress.find.trim() || dress.find.toLowerCase().split(/\s+/).filter(Boolean).every(w => name.toLowerCase().includes(w));
/** Gear: material chips, the Outfit section and one section per slot (current pick in its header). */
function drawGear(a) {
  if (!a) return;
  const keepFocus = document.activeElement?.closest?.('.tb-gear') ? [document.activeElement.closest('details')?.dataset.acc, document.activeElement.dataset.k] : null;
  chipsInto($('#d-mat'), [['all', 'All'], ...MATERIALS.map(m => [m, MAT_NAMES[m]])], id => id === dress.mat, id => { dress.mat = id; setDressQ('mat', id === 'all' ? null : id); drawGear(a); });
  const searching = !!dress.find.trim();
  let shownSections = 0;
  // Outfit
  // (the farm & town outfits have their own tab: js/farm-page.js)
  const sets = Object.entries(D.items.sets).filter(([id, st]) => (!['farm', 'trade', 'town'].includes(st.category) || id === dress.set) && (dress.mat === 'all' || setMaterials(D, id).includes(dress.mat) || id === dress.set) && (words(st.name) || id === dress.set));
  const outfit = $('details[data-acc="outfit"]');
  chipsInto($('#d-sets'), sets.map(([id, st]) => [id, st.name]), id => id === dress.set, async id => { dress.set = id; await a.wearSet(id); drawDress(); keepLook(); });
  pickLabel($('#d-sets-pick'), D.items.sets[dress.set]?.name || 'Mixed pieces', null, dress.set ? setMaterials(D, dress.set)[0] : null);
  $('#d-sets-n').textContent = fmt(sets.length, { decimals: 0 });
  outfit.hidden = searching && !sets.some(([, st]) => words(st.name));
  if (!outfit.hidden) shownSections++;
  // one section per slot
  const worn = a.worn;
  $('#d-slots').replaceChildren(...SLOT_ORDER.map(slot => {
    const all = Object.entries(D.items.items).filter(([, it]) => it.slot === slot);
    const list = all.filter(([id]) => passes(id, slot) || id === worn[slot]);
    const det = document.createElement('details'); det.className = 'tb-acc'; det.dataset.acc = slot;
    const sum = document.createElement('summary');
    const nm = document.createElement('span'); nm.className = 'tb-acc-name'; nm.textContent = D.items.slots[slot].name;
    const pk = document.createElement('span'); pk.className = 'tb-acc-pick';
    const cur = worn[slot] && D.items.items[worn[slot]];
    pickLabel(pk, cur ? cur.name : 'None', null, cur?.material || null);
    const n = document.createElement('span'); n.className = 'tb-acc-n'; n.textContent = fmt(list.filter(([id]) => passes(id, slot)).length, { decimals: 0 });
    sum.append(nm, pk, n); det.append(sum);
    const body = document.createElement('div'); body.className = 'tb-acc-body';
    if (slot === 'mainhand' || slot === 'offhand') {   // weapon kinds present in this hand
      const kinds = [...new Set(all.map(([id, it]) => kindOf(id, it)).filter(Boolean))].sort((x, y) => Object.keys(KIND_NAMES).indexOf(x) - Object.keys(KIND_NAMES).indexOf(y));
      if (kinds.length > 1) {
        const row = document.createElement('div'); row.className = 'tb-chips tb-kinds'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', `${D.items.slots[slot].name}: kind`);
        chipsInto(row, [['all', 'All'], ...kinds.map(k => [k, KIND_NAMES[k] || k])], k => k === dress.kinds[slot], k => { dress.kinds[slot] = k; drawGear(a); });
        body.append(row);
      }
    }
    const chips = document.createElement('div'); chips.className = 'tb-chips';
    for (const [id, label] of [[null, 'None'], ...list.map(([id, it]) => [id, it.name])]) {
      const c = chip(label, (worn[slot] || null) === id, async () => { dress.set = null; await a.equip(slot, id); drawDress(); keepLook(); });
      c.dataset.k = id || 'none'; chips.append(c);
    }
    if (!list.length) { const p = document.createElement('p'); p.className = 'tb-acc-empty'; p.textContent = 'Nothing here matches the filter.'; body.append(p); }
    body.append(chips); det.append(body);
    const matches = list.some(([id]) => passes(id, slot));
    det.hidden = searching && !matches;
    if (!det.hidden) shownSections++;
    det.open = dress.open.has(slot);
    return det;
  }));
  // a search opens what it found (on a phone, the first section only)
  if (searching) {
    const hits = [...$('#d-gear').querySelectorAll('details.tb-acc[data-acc]')].filter(d => !d.hidden);
    for (const d of NARROW.matches ? hits.slice(0, 1) : hits) if (!d.open) { dress.open.add(d.dataset.acc); d.open = true; }
  }
  const note = $('#d-find-note');
  note.hidden = !searching && dress.mat === 'all';
  note.textContent = searching && !shownSections ? `No gear is called “${dress.find.trim()}”.` : dress.mat !== 'all' ? `Showing ${MAT_NAMES[dress.mat].toLowerCase()} armour: outfits and the armour pieces. Weapons, capes and hair are not filtered.` : '';
  if (keepFocus) $(`#d-gear details[data-acc="${keepFocus[0]}"] [data-k="${keepFocus[1]}"]`)?.focus();
}
/** Moving about for the cape: run a 3 m circle, or run 2.2 s, stop 1.4 s, turn round; the camera follows. true = it moved. */
function roamStep(a, R, dt) {
  const x = a._extra, v = x?.runSpeed || 3.1;
  let want = 'run', speed = 0;
  if (dress.roam === 'circle') { speed = v; R.yaw += dt * v / 3; }
  else {
    R.left -= dt;
    if (R.left <= 0) { R.phase = R.phase === 'run' ? 'stop' : 'run'; R.left = R.phase === 'run' ? 2.2 : 1.4; if (R.phase === 'run') R.yaw += Math.PI; }
    if (R.phase === 'run') speed = v; else want = 'idle';
  }
  if (R.clip !== want) { a.play(want, 0.2); R.clip = want; }
  R.x += Math.sin(R.yaw) * speed * dt; R.z += Math.cos(R.yaw) * speed * dt;
  a.group.position.set(R.x, 0, R.z); a.group.rotation.y = R.yaw;
  const c = view.controls, dx = R.x - c.target.x, dz = R.z - c.target.z;
  c.target.x += dx; c.target.z += dz; view.camera.position.x += dx; view.camera.position.z += dz; c.update();
  return true;
}
/** Cape cloth chips (new fine / new crowd grid / old), moving about, wind. */
function drawCloth(a) {
  const setQ = (k, v) => { const u = new URL(location.href); u.searchParams.set(k, v); history.replaceState(null, '', u); };
  chipsInto($('#d-cloth'), CLOTHS, id => id === dress.cloth, async id => {
    dress.cloth = id; setQ('cloth', id); CLOTH_STYLE.v = id === 'old' ? 1 : 2;
    await a.setClothDetail(id === 'low' ? 'low' : 'high'); drawCloth(a);
  });
  chipsInto($('#d-roam'), ROAMS.map(([k, l]) => [k, l]), id => id === dress.roam, id => {
    dress.roam = id; setQ('roam', id);
    if (id === 'stand') { a.group.position.set(0, 0, 0); a.group.rotation.y = 0; view.controls.target.set(0, 1.0, 0); view.camera.position.set(0.9, 1.5, 3.6); view.controls.update(); a.play(dress.clip, 0.2); }
    drawCloth(a);
  });
  chipsInto($('#d-wind'), WINDS.map(([k, l]) => [k, l]), id => id === dress.wind, id => { dress.wind = id; setQ('wind', id); setClothWind({ strength: WINDS.find(w => w[0] === id)[2] }); drawCloth(a); });
  $('#d-cloth-pick').textContent = `${CLOTHS.find(c => c[0] === dress.cloth)?.[1] || ''} · ${WINDS.find(w => w[0] === dress.wind)?.[1] || ''}`;
}
/** Motion: group chips, the group's clips, speed. */
function drawMotion(a) {
  const fits = attacksFor(a.worn.mainhand, a.worn.offhand, D.items.items);
  const groups = [['fits', 'Fits what you hold'], ...GROUP_ORDER.map(g => [g, g])];
  if (!dress.group) dress.group = Object.keys(EXTRA).includes(dress.clip) ? EXTRA[dress.clip].group : 'Move';
  const pickClip = id => { dress.clip = id; a.play(id); const u = new URL(location.href); u.searchParams.set('clip', id); u.searchParams.set('group', dress.group); history.replaceState(null, '', u); };
  chipsInto($('#d-clip-groups'), groups, id => id === dress.group, id => { dress.group = id; drawMotion(a); });
  const list = dress.group === 'fits' ? fits : groupClips(dress.group);
  chipsInto($('#d-clips'), list.map(c => [c, clipLabel(c)]), id => id === dress.clip, pickClip);
  chipsInto($('#d-speed'), SPEEDS, k => k === dress.speed, k => { dress.speed = k; a._mixer.timeScale = k; });
  $('#d-clip-now').textContent = clipLabel(dress.clip);
}
/** Hair: the style chips in three groups + colour swatches, driving the look's hair (api.setLook keeps the rest of the look). */
const HAIR_GROUPS = [['masculine', 'Masculine'], ['feminine', 'Feminine'], ['neutral', 'Neutral']];
function drawHair(a) {
  const H = a.layers.hair; if (!H) return;
  const cur = () => dress.hair || a.look?.hair || { id: H.id || 'bald', color: '#3b2618' };
  const pick = async h => {
    dress.hair = h; await a.setLook({ ...(a.look || defaultLook(a.body)), hair: h });
    const u = new URL(location.href); u.searchParams.set('hair', h.id); u.searchParams.set('hairColor', h.color); history.replaceState(null, '', u);
    drawHair(a); drawDressStats(a); keepLook();
  };
  // round G (G14): the styles in three lists — Masculine / Feminine / Neutral (data/hair.json `group`); any style fits
  // either body, the groups only help finding one
  const on = id => id === (H.id || 'bald');
  $('#d-hair').replaceChildren(...HAIR_GROUPS.flatMap(([g, title]) => {
    const list = Object.entries(H.styles).filter(([, st]) => (st.group || 'neutral') === g).map(([id, st]) => [id, st.name]);
    if (!list.length) return [];
    const h = document.createElement('h3'); h.className = 'tb-hair-h'; h.textContent = title;
    const chips = document.createElement('div'); chips.className = 'tb-chips tb-hair'; chips.dataset.group = g;
    chipsInto(chips, list, on, id => pick({ ...cur(), id }));
    return [h, chips];
  }), ...hairExtras(a));
  $('#d-hair-note').textContent = `Its own layer: ${Object.keys(H.styles).length} styles, any colour, on either body. Tails and long hair swing; under a hat the hair tucks in.`;
  pickLabel($('#d-hair-pick'), H.styles[H.id || 'bald']?.name || 'None', cur().color);
  $('#d-hair-color').replaceChildren(...HAIR_COLORS.map(([name, hex]) => {
    const b = document.createElement('button'); b.className = 'tb-swatch' + (cur().color === hex ? ' on' : '');
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(cur().color === hex));
    const sw = document.createElement('i'); sw.style.background = hex;   // dynamic colour: inline on purpose
    const label = document.createElement('span'); label.textContent = name;
    b.append(sw, label); b.addEventListener('click', () => pick({ ...cur(), color: hex })); return b;
  }));
}
/** O15c: Hair extras — ribbon, beads, flower, headband, braid rings — and their colour (look.hairExtra { id, color }). */
function hairExtras(a) {
  const L0 = () => a.look || defaultLook(a.body), curX = () => L0().hairExtra || { id: 'none', color: FACE_OPTIONS.hairExtraColor[0][0] };
  const put = async x => { await a.setLook({ ...L0(), hairExtra: x }); drawHair(a); keepLook(); };
  const h = document.createElement('h3'); h.className = 'tb-hair-h'; h.textContent = 'Hair extras';
  const chips = document.createElement('div'); chips.className = 'tb-chips tb-hair-extra';
  chipsInto(chips, FACE_OPTIONS.hairExtra, id => id === curX().id, id => put({ ...curX(), id }));
  const sw = document.createElement('div'); sw.className = 'tb-swatches'; sw.setAttribute('role', 'radiogroup'); sw.setAttribute('aria-label', 'Hair extra colour');
  sw.replaceChildren(...FACE_OPTIONS.hairExtraColor.map(([hex, name]) => {
    const b = document.createElement('button'); b.className = 'tb-swatch' + (curX().color === hex ? ' on' : '');
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(curX().color === hex));
    const i = document.createElement('i'); i.style.background = hex;   // dynamic colour: inline on purpose
    const t = document.createElement('span'); t.textContent = name; b.append(i, t);
    b.addEventListener('click', () => put({ ...curX(), color: hex })); return b;
  }));
  return curX().id === 'none' ? [h, chips] : [h, chips, sw];
}
/** Face: skin, eye shape + colour, brows, face marks, beard — each a row of chips (colours as swatches). */
// O16a: face marks are several at once (chips toggle; kinds that clash replace each other), and the new rows: face paint
// + its colour, lips, eye paint + its colour, age. A colour row shows only while its paint is on.
const FACE_ROWS = [['skin', 'Skin', 'color', true], ['eyes', 'Eyes', 'id'], ['eyeColor', 'Eye colour', null, true], ['brows', 'Brows', 'id'],
  ['extras', 'Face marks (up to 3)', 'marks'], ['facialHair', 'Beard', 'id'], ['paint', 'Face paint', 'id'], ['paintColor', 'Paint colour', null, true],
  ['lips', 'Lips', null, true], ['eyePaint', 'Eye paint', 'id'], ['eyePaintColor', 'Eye paint colour', null, true], ['age', 'Age', 'id']];
function drawFace(a) {
  const look = () => a.look || defaultLook(a.body);
  const get = key => key === 'eyeColor' ? look().eyes?.color : key === 'skin' ? look().skin?.color : key === 'paintColor' ? (look().paint?.color || FACE_OPTIONS.paintColor[0][0])
    : key === 'eyePaintColor' ? (look().eyePaint?.color || FACE_OPTIONS.eyePaintColor[0][0]) : key === 'lips' ? (look().lips?.color || 'none') : (look()[key]?.id || 'none');
  const set = async (key, v) => {
    let L = structuredClone(look());
    if (key === 'eyeColor') L.eyes = { ...(L.eyes || {}), color: v };
    else if (key === 'skin') L.skin = { color: v };
    else if (key === 'eyes') L.eyes = { ...(L.eyes || {}), id: v };
    else if (key === 'extras') L = withMark(L, v);
    else if (key === 'paint') { if (v === 'none') delete L.paint; else L.paint = { color: get('paintColor'), ...(L.paint || {}), id: v }; }
    else if (key === 'paintColor') L.paint = { ...(L.paint || { id: 'none' }), color: v };
    else if (key === 'eyePaint') { if (v === 'none') delete L.eyePaint; else L.eyePaint = { color: get('eyePaintColor'), ...(L.eyePaint || {}), id: v }; }
    else if (key === 'eyePaintColor') L.eyePaint = { ...(L.eyePaint || { id: 'none' }), color: v };
    else if (key === 'lips') { if (v === 'none') delete L.lips; else L.lips = { color: v }; }
    else if (key === 'age') { if (v === 'none') delete L.age; else L.age = { id: v }; }
    else L[key] = { id: v };
    await a.setLook(L); drawFace(a); keepLook();
  };
  const marksOn = marksOf(look());
  const rows = FACE_ROWS.filter(([key]) => !(key === 'paintColor' && get('paint') === 'none') && !(key === 'eyePaintColor' && get('eyePaint') === 'none'));
  $('#d-face').replaceChildren(...rows.map(([key, label, kind, swatch]) => {
    const row = document.createElement('div'); row.className = 'tb-slot';
    const name = document.createElement('span'); name.textContent = label;
    const box = document.createElement('div'); box.className = swatch ? 'tb-swatches' : 'tb-chips';
    if (kind === 'marks') {   // several at once: each chip toggles; None clears them
      for (const [v, n] of FACE_OPTIONS.extras) box.append(chip(n, v === 'none' ? !marksOn.length : marksOn.includes(v), () => set('extras', v)));
      row.append(name, box); return row;
    }
    for (const [v, n] of FACE_OPTIONS[key]) {
      if (swatch && v === 'none') { box.append(chip(n, get(key) === v, () => set(key, v))); continue; }   // Lips: Natural
      if (swatch) {
        const b = document.createElement('button'); b.className = 'tb-swatch' + (get(key) === v ? ' on' : '');
        b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(get(key) === v));
        const sw = document.createElement('i'); sw.style.background = v;   // dynamic colour: inline on purpose
        const t = document.createElement('span'); t.textContent = n; b.append(sw, t);
        b.addEventListener('click', () => set(key, v)); box.append(b);
      } else box.append(chip(n, get(key) === v, () => set(key, v)));
    }
    row.append(name, box); return row;
  }));
  const L = look(), eyes = FACE_OPTIONS.eyes.find(([v]) => v === L.eyes?.id)?.[1];
  pickLabel($('#d-face-pick'), [eyes && `${eyes} eyes`, FACE_OPTIONS.facialHair.find(([v]) => v === L.facialHair?.id && v !== 'none')?.[1]].filter(Boolean).join(', ') || 'Skin, eyes, brows', L.skin?.color);
}
function drawDressStats(a) {
  const s = a.stats();
  statsInto($('#d-stats'), [['Triangles', fmt(s.triangles, { decimals: 0 })], ['Draw calls', fmt(s.draws, { decimals: 0 })],
    ['Bones', fmt(s.bones, { decimals: 0 })], ['Body texture', s.texture + ' px']]);
}
$('#d-calm').addEventListener('input', e => { dress.calm = +e.target.value; if (dress.actor) dress.actor.calm = dress.calm / 100; $('#d-calm-out').textContent = `${fmt(dress.calm, { decimals: 0 })}%`; });
$('#d-spin').addEventListener('change', e => { dress.spin = e.target.checked; });
$('#d-look-copy')?.addEventListener('click', async () => {
  const b = $('#d-look-copy');
  try { await navigator.clipboard.writeText(presetJSON(dress.preset)); b.textContent = 'Copied'; } catch { b.textContent = 'Copy failed'; }
  setTimeout(() => { b.textContent = 'Copy look'; }, 1600);
});
$('#d-look-reset')?.addEventListener('click', () => { storeSet(null); dress.preset = null; dress.missing = []; dress.set = 'plate'; dress.hair = null; dress.display = { showHelm: true, showCape: true, faceOpen: false }; showDress(); });
// find by name: redraw the gear lists as you type (sections with a match open)
$('#d-find').value = dress.find;
$('#d-find').addEventListener('input', e => { dress.find = e.target.value.slice(0, 40); setDressQ('q', dress.find || null); drawGear(dress.actor); });
// sections: remember which are open; on a phone one at a time
wireSections($('.tb-pane[data-pane="dress"]'), dress.open, key => setDressQ('open', [...dress.open].join(',') || null));

// ------------------------------------------------------------------ armour sets (armour pilot 2026-12-02)
// Each new set (items.json sets with `pilot`: the armour type, whose old set of the same id is the "before") on both
// bodies, from the front, side, back or turning; "Before and after" adds the old set beside each body. The old presets made
// complete (G17, tools/armour-sets-3.mjs) carry their old pieces as `before` instead of a `pilot` set.
const PILOT = Object.entries(D.items.sets).filter(([, s]) => s.pilot || s.before);
const oldOf = set => set.before ? { name: set.name.replace(/ \([^)]*\)$/, '') + ' before', items: set.before } : D.items.sets[set.pilot];
const sets = { id: PILOT.some(([id]) => id === q.get('pilot')) ? q.get('pilot') : PILOT[0]?.[0], mode: q.get('mode') === 'both' ? 'both' : 'after',
  view: ['front', 'side', 'back', 'turn'].includes(q.get('view')) ? q.get('view') : 'turn', clip: q.get('clip') || 'idle' };
const VIEW_NAMES = { front: 'Front', side: 'Side', back: 'Back', turn: 'Turntable' };
function floorLabel(text, x, z, wide = 0.9) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d');
  g.fillStyle = '#1b1710e6'; g.strokeStyle = '#e2b45a'; g.lineWidth = 5; g.beginPath(); g.roundRect(4, 4, 504, 88, 30); g.fill(); g.stroke();
  g.fillStyle = '#f3d38c'; g.font = 'bold 44px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 50);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide * 96 / 512), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  m.position.set(x, 0.09, z); m.userData.tbExtra = true; view.scene.add(m);   // standing, facing the camera (it stays in front)
}
async function showSets() {
  clearStage(); loading(true, 'Dressing the armour sets…');
  const set = D.items.sets[sets.id], old = oldOf(set);
  const cols = sets.mode === 'both'
    ? [['male', old, 'Before'], ['male', set, 'After'], ['female', set, 'After'], ['female', old, 'Before']]
    : [['male', set, 'Man'], ['female', set, 'Woman']];
  const wide = view.renderer.domElement.clientWidth >= view.renderer.domElement.clientHeight * 0.9;
  const gap = wide ? 1.05 : 0.82, spots = cols.map((c, i) => [(i - (cols.length - 1) / 2) * gap, 0]);   // one row (a phone too)
  const actors = await Promise.all(cols.map(([body, s]) => createTabard({ body, items: s.items, clip: sets.clip, calm: 0.6 })));
  actors.forEach((a, i) => {
    a.group.position.set(spots[i][0], 0, spots[i][1]); view.scene.add(a.group); T.actors.push(a);
    floorLabel(cols[i][2], spots[i][0], spots[i][1] + 0.42, wide ? 0.62 : 0.56);
  });
  T.setsActors = actors.map((a, i) => ({ body: cols[i][0], set: cols[i][1] === set ? sets.id : set.pilot || sets.id + ':before' }));
  aimSets(actors.length, wide); loading(false); drawSets();
  tick = dt => { if (sets.view === 'turn') for (const a of T.actors) a.group.rotation.y += dt * 0.55; };
}
function aimSets(n, wide) {
  const yaw = { front: 0, side: Math.PI / 2, back: Math.PI, turn: null }[sets.view];
  for (const a of T.actors) if (yaw !== null) a.group.rotation.y = -yaw;
  const far = n > 2 ? (wide ? 5.6 : 8.2) : (wide ? 3.6 : 4.6);
  view.controls.target.set(0, 0.9, 0); view.camera.position.set(0, 1.3, far); view.controls.update();
}
function drawSets() {
  const set = D.items.sets[sets.id], old = oldOf(set);
  chipsInto($('#s-sets'), PILOT.map(([id, s]) => [id, s.name]), id => id === sets.id, id => { sets.id = id; setsURL(); showSets(); });
  chipsInto($('#s-mode'), [['after', 'New set'], ['both', 'Before and after']], id => id === sets.mode, id => { sets.mode = id; setsURL(); showSets(); });
  chipsInto($('#s-view'), Object.entries(VIEW_NAMES), id => id === sets.view, id => { sets.view = id; setsURL(); aimSets(T.actors.length, view.renderer.domElement.clientWidth >= view.renderer.domElement.clientHeight * 0.9); });
  chipsInto($('#s-clips'), ['idle', 'walk', 'run', 'attack'].map(c => [c, CLIP_NAMES[c]]), id => id === sets.clip, id => { sets.clip = id; setsURL(); for (const a of T.actors) a.play(id); });
  const leg = sets.mode === 'both'
    ? [['Before', set.before ? `${old.name}: the preset as it was (old base outfit)` : `${old.name}: the old set of this armour type`], ['After', set.name]]
    : [['Man', set.name], ['Woman', set.name]];
  $('#s-legend').replaceChildren(...leg.map(([k, v], i) => { const li = document.createElement('li'); const b = document.createElement('b'); b.textContent = i + 1; const sp = document.createElement('span'); sp.textContent = k; const sm = document.createElement('small'); sm.textContent = v; sp.append(sm); li.append(b, sp); return li; }));
  const order = ['head', 'shoulders', 'chest', 'belt', 'bracers', 'hands', 'legs', 'feet', 'mainhand', 'offhand'];
  const rows = set.items.map(id => [D.items.items[id].slot, D.items.items[id].name]).sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
  statsInto($('#s-pieces'), rows.map(([slot, name]) => [D.items.slots[slot].name, name]));
}
function setsURL() {
  const u = new URL(location.href); for (const [k, v] of Object.entries({ pilot: sets.id, mode: sets.mode, view: sets.view, clip: sets.clip })) u.searchParams.set(k, v);
  history.replaceState(null, '', u);
}

// ------------------------------------------------------------------ banners (js/banner-page.js): editor + faction soldiers
const BP = bannerPage({ D, view, T, $, chip, chipsInto, clearStage, loading,
  setTick: fn => { tick = fn; },
  getPreset: () => dress.preset || migratePreset({ body: dress.body, set: dress.set || 'plate' }, D),   // no saved look yet: the dressing room's outfit
  keepLookFrom: a => { dress.body = a.body; keepLook(a); },
  setBannerInLook: b => { if (!dress.preset) dress.preset = migratePreset(null, D); dress.preset = normalizePreset({ ...dress.preset, banner: b }); storeSet(presetJSON(dress.preset)); T.preset = dress.preset; },
  goTab: tab => setTab(tab),
});

// ------------------------------------------------------------------ avatar portraits (js/avatar-page.js, js/portrait.js)
const AV = avatarPage({ D, view, T, $, chipsInto, clearStage, loading, setTick: fn => { tick = fn; },
  getPreset: () => dress.preset || migratePreset({ body: dress.body, set: dress.set || 'plate' }, D) });

// ------------------------------------------------------------------ farm & town wardrobe (js/farm-page.js; Larkfield round 2)
const FP = farmPage({ D, view, T, $, chipsInto, clearStage, loading, setTick: fn => { tick = fn; } });
// town & trades wardrobe (js/trades-page.js; O6)
const TP = tradesPage({ D, view, T, $, chipsInto, clearStage, loading, setTick: fn => { tick = fn; } });
// civilian clothing tiers (js/tiers-page.js; O20)
const TI = tiersPage({ D, view, T, $, chipsInto, clearStage, loading, setTick: fn => { tick = fn; } });

// ------------------------------------------------------------------ comparison
const loader = new GLTFLoader();
const cmp = { set: q.get('set') || 'leather', clip: q.get('clip') || 'idle' };
const COLS = [
  { id: 'chibi', title: 'Today: Chibi 2.6', note: 'Built from shapes in code; what Thousandvale and Rogueloot use now.' },
  { id: 'asis', title: 'Quaternius original', note: 'The free CC0 base body as downloaded: 12,566 triangles, very muscular.' },
  { id: 'lib', title: 'Tabard man, library motion', note: 'Reshaped, softened, 3,868 triangles, painted; animation exactly as the free library has it.' },
  { id: 'male', title: 'Tabard man, calmer posture', note: 'The same with the posture softened (arms closer, chest and shoulders let down).' },
  { id: 'female', title: 'Tabard woman', note: 'The second body, same layers and slots.' },
];
function numberDisc(n, x, z) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#3a2f1b'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = '#e2b45a'; g.stroke();
  g.fillStyle = '#f3d38c'; g.font = 'bold 70px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 64, 68);
  const m = new THREE.Mesh(new THREE.CircleGeometry(0.16, 32), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.005, z + 0.55); m.userData.tbExtra = true; view.scene.add(m);
}
async function plainGlb(path, clipName) {
  const g = await loader.loadAsync(new URL('../' + path, import.meta.url).href);
  const root = SkeletonUtils.clone(g.scene);
  root.traverse(o => { if (o.isSkinnedMesh) o.frustumCulled = false; });
  const lib = await loader.loadAsync(new URL('../models/anims.glb', import.meta.url).href);
  const mixer = new THREE.AnimationMixer(root);
  const group = new THREE.Group(); group.add(root);
  let cur = null;
  const api = {
    group, play(name) { const c = lib.animations.find(a => a.name === (CLIPS[name] || name)); if (!c) return; const a = mixer.clipAction(c); a.reset().play(); if (cur && cur !== a) a.crossFadeFrom(cur, 0.25, false); cur = a; },
    update(dt) { mixer.update(dt); },
    stats() { let t = 0, d = 0; root.traverse(o => { if (o.isSkinnedMesh) { t += o.geometry.index.count / 3; d++; } }); return { triangles: t, draws: d, texture: '2048×2048 + normal + roughness' }; },
  };
  api.play(clipName); return api;
}
async function chibiActor(clip) {
  const { createChibi26Character } = await import('../../js/chibi26.js');
  const { normalizeForChibi26 } = await import('../../js/chibi26-adapter.js');
  const look = normalizeForChibi26({ body: { race: 'human', form: 'masc', height: 0.5, width: 0.5, headSize: 0.5 } });
  const map = { idle: 'idle', walk: 'walk', run: 'run', attack: 'attack', cast: 'cast', ready: 'idle', talk: 'idle', dance: 'idle', hit: 'hit', death: 'death', channel: 'cast', sit: 'idle' };
  const a = await createChibi26Character(look, { anims: [...new Set(Object.values(map))] });
  return { group: a.group, play: n => a.setAnim(map[n] || 'idle', 0.2, true), update: dt => a.update(dt),
    stats: () => { const s = a.stats(); return { triangles: s.triangles, draws: s.meshes, texture: 'colours only' }; } };
}
async function showCompare() {
  clearStage(); loading(true, 'Loading the line-up…'); tick = null;
  const set = D.items.sets[cmp.set].items;
  const wide = view.renderer.domElement.clientWidth >= view.renderer.domElement.clientHeight;
  const spots = wide ? COLS.map((c, i) => [(i - 2) * 1.15, 0]) : [[-1.1, -0.8], [0, -0.8], [1.1, -0.8], [-0.6, 0.9], [0.6, 0.9]];
  const make = {
    chibi: () => chibiActor(cmp.clip).catch(e => { T.errors.push('chibi: ' + e.message); return null; }),
    asis: () => plainGlb('models/male_asis.glb', cmp.clip),
    lib: () => createTabard({ body: 'male', items: set, clip: cmp.clip, calm: 0 }),
    male: () => createTabard({ body: 'male', items: set, clip: cmp.clip, calm: 0.6 }),
    female: () => createTabard({ body: 'female', items: set, clip: cmp.clip, calm: 0.6 }),
  };
  const actors = await Promise.all(COLS.map(c => make[c.id]()));
  actors.forEach((a, i) => {
    if (!a) return;
    a.group.position.set(spots[i][0], 0, spots[i][1]); view.scene.add(a.group); T.actors.push(a); numberDisc(i + 1, spots[i][0], spots[i][1]);
    a.col = COLS[i];
  });
  if (wide) { view.controls.target.set(0, 0.95, 0); view.camera.position.set(0, 1.6, 7.6); }
  else { view.controls.target.set(0, 0.9, 0); view.camera.position.set(0, 2.6, 8.4); }
  view.controls.update(); loading(false); drawCompare(actors);
}
function drawCompare(actors) {
  $('#c-legend').replaceChildren(...COLS.map((c, i) => { const li = document.createElement('li'); li.innerHTML = `<b>${i + 1}</b><span></span>`; li.querySelector('span').textContent = c.title; const sm = document.createElement('small'); sm.textContent = c.note; li.querySelector('span').append(sm); return li; }));
  chipsInto($('#c-sets'), Object.entries(D.items.sets).map(([id, s]) => [id, s.name]), id => id === cmp.set, id => { cmp.set = id; showCompare(); });
  chipsInto($('#c-clips'), ['idle', 'walk', 'run', 'attack', 'cast', 'hit'].map(c => [c, CLIP_NAMES[c]]), id => id === cmp.clip, id => { cmp.clip = id; for (const a of T.actors) a.play(id); });
  const head = '<tr><th></th><th>Triangles</th><th>Draw calls</th><th>Texture</th></tr>';
  $('#c-table').innerHTML = head;
  actors.forEach((a, i) => {
    if (!a) return;
    const s = a.stats(); const tr = document.createElement('tr');
    for (const v of [`${i + 1}. ${COLS[i].title}`, fmt(Math.round(s.triangles), { decimals: 0 }), fmt(s.draws, { decimals: 0 }), s.texture]) { const td = document.createElement('td'); td.textContent = v; tr.append(td); }
    $('#c-table').append(tr);
  });
}

// ------------------------------------------------------------------ crowd
// ?n=12|24|48  ?outfits=mixed|repeat  ?share=0 (one texture per character, as before 2026-12-03)
const crowd = { n: +q.get('n') >= 1 && +q.get('n') <= 200 ? Math.round(+q.get('n')) : 24, outfits: ['repeat', 'town', 'wealth'].includes(q.get('outfits')) ? q.get('outfits') : 'mixed' };   // n: any 1-200 by address (the chips offer 12 / 24 / 48; O6 measured 100)
TEXTURE_SHARING.on = q.get('share') !== '0';
// P3b: the crowd with Tabard's far LOD (&lod=low|medium|high or a distance in m, e.g. &lod=8 makes most of it far) and the
// far capes / hair sway off (&sway=0: still copies, as before) — tests/crowd-measure.mjs --p3b
const crowdLod = q.get('lod') ? (Number(q.get('lod')) > 0 ? { far: Number(q.get('lod')) } : q.get('lod')) : null;
if (q.get('sway') === '0') import('./lod.js').then(m => { m.LOD_SWAY.on = false; });
// Repeated outfits (a town's guards and villagers): four outfits, two skin tones, three faces, the same every run
const REPEAT_SETS = ['plate', 'leather', 'cloth', 'mail'];
const REPEAT_SKIN = ['#e7b48f', '#a9714c'];
const REPEAT_FACE = [{ eyes: { id: 'round', color: '#5a3a22' }, brows: { id: 'straight' } }, { eyes: { id: 'almond', color: '#3a6a9a' }, brows: { id: 'arched' } }, { eyes: { id: 'sharp', color: '#4a7a4a' }, brows: { id: 'thick' } }];
async function showCrowd() {
  clearStage(); loading(true, 'Dressing the crowd…');
  const pool = Object.entries(D.items.items);
  const n = crowd.n, cols = Math.ceil(Math.sqrt(n * 1.5));
  // 'town' (O6): a Schedule Kit-like roster — one of every job, then residents by the kit's mix — dressed by js/trades.js
  const W = crowd.outfits === 'town' || crowd.outfits === 'wealth' ? await loadTrades() : null;
  // 'wealth' (O20): residents dressed by js/trades.js dressFor({ wealth }) — Splendid in the back rows down to Plain in front
  const WEALTH = crowd.outfits === 'wealth';
  T.crowdTiers = WEALTH ? {} : null;
  const TOWN_JOBS = ['smith', 'groom', 'carpenter', 'innkeeper', 'healer', 'watch', 'priest', 'clerk', 'farmer', 'shopkeeper', 'trader', 'guard'];
  const TOWN_LOTS = ['Forge', 'Stable', 'Sawmill', 'Inn', 'Herb shop', 'Gate tower', 'Chapel', 'Town hall', 'Farm', 'Bakery', 'Fish stall', 'East gate'];
  const RES = ['villager', 'villager', 'villager', 'villager', 'villager', 'labourer', 'labourer', 'labourer', 'elder', 'elder', 'child', 'child'];
  const made = [], t0 = performance.now();
  T.crowdMs = 0;
  for (let i = 0; i < n; i++) {
    const body = i % 2 ? 'female' : 'male';
    const items = [];
    let look = null;
    if (W && WEALTH) {
      const tier = 5 - Math.floor(i * 5 / n), d = dressFor({ id: 'w' + i, role: 'villager', seed: 101 + i * 7 }, W, D.items, { sex: body, tools: false, wealth: tier });
      items.push(...d.items); T.crowdTiers[d.tier] = (T.crowdTiers[d.tier] || 0) + 1;
      look = { ...defaultLook(body), ...REPEAT_FACE[i % REPEAT_FACE.length], skin: { color: REPEAT_SKIN[(i >> 1) % 2] } };
    } else if (W) {
      const npc = i < TOWN_JOBS.length * 2 ? { id: 'w' + i, role: 'worker', job: TOWN_JOBS[i % TOWN_JOBS.length], label: TOWN_LOTS[i % TOWN_JOBS.length], seed: 101 + i * 7 } : { id: 'r' + i, role: RES[i % RES.length], seed: 101 + i * 7 };
      items.push(...dressFor(npc, W, D.items, { sex: body, tools: i % 3 === 0 }).items);
      const f = REPEAT_FACE[i % REPEAT_FACE.length];
      look = { ...defaultLook(body), ...f, skin: { color: REPEAT_SKIN[i % 2] } };
    } else if (crowd.outfits === 'repeat') {
      items.push(...D.items.sets[REPEAT_SETS[Math.floor(i / 2) % REPEAT_SETS.length]].items);
      const f = REPEAT_FACE[Math.floor(i / 8) % REPEAT_FACE.length];
      look = { ...defaultLook(body), ...f, skin: { color: REPEAT_SKIN[Math.floor(i / 4) % 2] } };
      if (q.get('beards')) {   // O15 crowd cost: men in beards with volume (three of them swinging), everyone in a hair extra
        if (body === 'male') look.facialHair = { id: ['full', 'long_full', 'forked', 'short_boxed', 'braided', 'van_dyke'][Math.floor(i / 2) % 6] };
        look.hairExtra = { id: ['ribbon', 'beads', 'flower', 'headband', 'rings'][i % 5], color: '#b8323a' };
      }
    } else {
      // a random piece per slot (mixing sets is the point of the slot system)
      for (const slot of SLOT_ORDER) { const opts = pool.filter(([, it]) => it.slot === slot); if (Math.random() < 0.8) items.push(opts[Math.floor(Math.random() * opts.length)][0]); }
    }
    made.push(createTabard({ body, items, look, clip: i % 3 ? 'walk' : 'idle', calm: 0.6, lod: crowdLod }));
  }
  const actors = await Promise.all(made);
  T.crowdMs = performance.now() - t0;
  actors.forEach((a, i) => { const r = Math.floor(i / cols), c = i % cols; a.group.position.set((c - (cols - 1) / 2) * 0.9, 0, (r - n / cols / 2) * 1.1); view.scene.add(a.group); T.actors.push(a); });
  view.controls.target.set(0, 0.8, 0); view.camera.position.set(0, 4.2, 7.2); view.controls.update(); loading(false);
  let frames = 0, time = 0, fps = 0;
  // O16b: like a game, each person is told how far the camera is (swinging hair calms / holds past hair.js SWING)
  tick = dt => { for (const a of T.actors) a.setLodDistance?.(view.camera.position.distanceTo(a.group.position)); frames++; time += dt; if (time >= 1) { fps = frames / time; frames = 0; time = 0; drawCrowd(fps); } };
  drawCrowd(0);
}
function drawCrowd(fps) {
  chipsInto($('#r-count'), [12, 24, 48].map(n => [n, `${n} characters`]), id => id === crowd.n, id => { crowd.n = id; showCrowd(); });
  chipsInto($('#r-outfits'), [['mixed', 'Random outfits'], ['repeat', 'Repeated outfits'], ['town', 'Townsfolk by job'], ['wealth', 'Townsfolk by wealth']], id => id === crowd.outfits, id => { crowd.outfits = id; showCrowd(); });
  chipsInto($('#r-share'), [['on', 'Shared textures'], ['off', 'One texture each']], id => id === (TEXTURE_SHARING.on ? 'on' : 'off'), id => { TEXTURE_SHARING.on = id === 'on'; showCrowd(); });
  let tris = 0, draws = 0; for (const a of T.actors) { const s = a.stats(); tris += s.triangles; draws += s.draws; }
  const sh = sharedTextureStats(), gpuTex = view.renderer.info.memory.textures;
  T.crowdStats = { fps, characters: T.actors.length, triangles: tris, draws, gpuTextures: gpuTex, shared: sh, dressMs: T.crowdMs, sharing: TEXTURE_SHARING.on };
  statsInto($('#r-stats'), [['Frames per second', fps ? fmt(fps, { decimals: 0 }) : 'measuring…'], ['Characters', fmt(T.actors.length, { decimals: 0 })],
    ['Triangles drawn', fmt(tris, { decimals: 0 })], ['Draw calls', fmt(draws, { decimals: 0 })], ['Textures on the graphics card', fmt(gpuTex, { decimals: 0 })],
    ['Shared body / face pictures', TEXTURE_SHARING.on ? `${fmt(sh.paints, { decimals: 0 })} / ${fmt(sh.faces, { decimals: 0 })}` : 'off'], ['Time to dress', T.crowdMs ? `${fmt(T.crowdMs / 1000, { decimals: 1 })} s` : '…']]);
  T.fps = fps;
}

// ------------------------------------------------------------------ tabs
const SHOW = { dress: showDress, sets: showSets, farm: FP.showFarm, trades: TP.showTrades, tiers: TI.showTiers, banner: BP.showBanner, factions: BP.showFactions, compare: showCompare, crowd: showCrowd, avatar: AV.showAvatar };
async function setTab(tab) {
  T.ready = false; T.tab = tab;
  document.body.classList.toggle('av-on', tab === 'avatar');   // the portrait covers the 3D stage on the Avatar tab
  for (const b of document.querySelectorAll('.tb-tabs button')) b.setAttribute('aria-selected', String(b.dataset.tab === tab));
  for (const p of document.querySelectorAll('.tb-pane')) p.classList.toggle('on', p.dataset.pane === tab);
  const u = new URL(location.href); u.searchParams.set('tab', tab); history.replaceState(null, '', u);
  try { await SHOW[tab](); } catch (e) { T.errors.push(String(e.message || e)); loading(true, 'Could not load: ' + (e.message || e)); throw e; }
  T.ready = true;
}
for (const b of document.querySelectorAll('.tb-tabs button')) b.addEventListener('click', () => setTab(b.dataset.tab));
// the other tabs' long lists fold the same way; a header marked data-auto shows the list's chosen tile or chip
for (const pane of ['sets', 'farm', 'trades', 'tiers', 'banner', 'factions']) {   // open on a wide screen (few lists), folded on a phone
  const el = document.querySelector(`.tb-pane[data-pane="${pane}"]`);
  wireSections(el, new Set(NARROW.matches ? [] : [...el.querySelectorAll('details.tb-acc[data-acc]')].map(d => d.dataset.acc)), () => {});
}
function autoPicks() {
  for (const el of document.querySelectorAll('.tb-acc-pick[data-auto]')) {
    const on = el.closest('details').querySelector('.tb-acc-body .on, .tb-acc-body [aria-checked="true"]');
    const t = on ? on.textContent.trim() : '';
    if (el.textContent !== t) el.textContent = t;   // only on a change: this observer sees its own writes
  }
}
let autoQueued = false;
new MutationObserver(() => { if (!autoQueued) { autoQueued = true; requestAnimationFrame(() => { autoQueued = false; autoPicks(); }); } }).observe(document.querySelector('.tb-side'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
T.stats = () => T.actors.map(a => a.stats());
// Pause / Play (owner #268 add-on): every character on the stage holds its pose (the same hold tests/look.mjs uses);
// the camera still turns and zooms. ?pause=1 starts paused.
{
  const b = $('#stage-pause');
  const show = () => { const on = !!T.__freeze; b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Play' : 'Pause'; b.setAttribute('aria-label', on ? 'Play the animation' : 'Pause the animation'); };
  b.addEventListener('click', () => { T.__freeze = !T.__freeze; show(); });
  if (q.get('pause') === '1') T.__freeze = true;
  show();
}
// controller: the shared tool header runs UI Kit's pad navigation (sliders take left / right, LB / RB switch tabs)
await setTab(SHOW[q.get('tab')] ? q.get('tab') : 'dress');
