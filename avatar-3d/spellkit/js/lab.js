// Spell Lab — review page for the Spell Kit: a Tabard caster, three training dummies on bumpy ground (so ground
// decals visibly drape over hills), every visual in data/visuals.json (with Oathwild's spell names from its mapping), phase by phase.
import * as THREE from 'three';
import { loadVisualsDoc } from './visuals-data.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { createSpellKit } from './spellkit.js';
import { ELEMENT_PALETTE, elementName } from '../../js/spellfx.js';
import { fmt } from '../../../shared/format.js';
import { currentHeader } from '../../../shared/tool-header.js';
import { adoptStage } from '../../../shared/tool-stage.js';

const Q = new URLSearchParams(location.search);
const BARE = Q.has('bare');
const VISUALS_URL = new URL('../../../prototypes/oathwild/data/spell-visuals.json', import.meta.url);
const NAMES_URL = new URL('../data/oathwild-spells.json', import.meta.url);
const $ = id => document.getElementById(id);
const lab = window.__lab = { ready: false, errors: [], events: [] };
addEventListener('error', e => lab.errors.push(String(e.message)));
addEventListener('unhandledrejection', e => lab.errors.push(String(e.reason?.message || e.reason)));

// ---------------------------------------------------------------------------------------------- the ground
/** bumpy ground: rolling hills + a mound under the far dummies (decals must drape over it) */
export function heightAt(x, z) {
  return 0.32 * Math.sin(x * 0.45) * Math.cos(z * 0.38) + 0.16 * Math.sin(x * 1.1 + z * 0.7)
    + 0.55 * Math.exp(-((x - 1.5) ** 2 + (z - 7.5) ** 2) / 7) - 0.25 * Math.exp(-((x + 3) ** 2 + (z - 3) ** 2) / 4);
}

const stage = $('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a2131);
scene.fog = new THREE.Fog(0x1a2131, 18, 46);
const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
camera.position.set(-6.8, 4.4, -2.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1, 3.8); controls.enableDamping = true; controls.maxPolarAngle = 1.45; controls.minDistance = 3; controls.maxDistance = 30;
controls.update();
const camBase = new THREE.Vector3();

scene.add(new THREE.HemisphereLight(0x8090c0, 0x30281c, 1.1));
const sun = new THREE.DirectionalLight(0xffd8b0, 1.4); sun.position.set(-8, 12, -4); scene.add(sun);
// T3: the shared stage — a night-blue sky dome fading to the haze, a little environment light, Reset view, the readout
// in a small pill, Picture quality and Full screen in ☰ (no shadows here: the stage leaves them off)
const toolStage = adoptStage({ THREE, renderer, scene, camera, controls, el: stage.parentElement, stats: $('hud'), env: 0.25, shadows: false });

function terrain() {
  const g = new THREE.PlaneGeometry(44, 44, 160, 160); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  const a = new THREE.Color(0x3c5a2c), b = new THREE.Color(0x5a6a34), dirt = new THREE.Color(0x6a5638), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), y = heightAt(x, z); p.setY(i, y);
    const n = 0.5 + 0.5 * Math.sin(x * 2.3 + Math.sin(z * 1.7) * 2) * Math.cos(z * 1.9 + x * 0.4);
    c.copy(a).lerp(b, n);
    const path = Math.exp(-((x * 0.9 - Math.sin(z * 0.3) * 1.2) ** 2) / 1.6);   // a worn path toward the dummies
    c.lerp(dirt, Math.min(0.85, path * 0.9 + (y > 0.45 ? 0.15 : 0)));
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }));
  m.name = 'ground';
  scene.add(m);
  // a few stones for scale
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x7a7468, roughness: 0.9, flatShading: true });
  for (const [x, z, s] of [[-4, 6, 0.6], [4.5, 3, 0.45], [-2.5, 11, 0.8], [5, 10, 0.7], [-5.5, 1, 0.4]]) {
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), stoneMat);
    r.position.set(x, heightAt(x, z) + s * 0.4, z); r.rotation.set(x, z, 0.3); r.scale.y = 0.7; scene.add(r);
  }
  return m;
}
const ground = terrain();

/** a training dummy: post, straw body, sack head, cross-bar arms (a real object, not a stand-in blob) */
function dummy(x, z, s = 1) {
  const g = new THREE.Group(); g.position.set(x, heightAt(x, z), z);
  const wood = new THREE.MeshStandardMaterial({ color: 0x6a4a2c, roughness: 0.9 });
  const straw = new THREE.MeshStandardMaterial({ color: 0xc8a860, roughness: 1 });
  const sack = new THREE.MeshStandardMaterial({ color: 0xb09a78, roughness: 1 });
  const rope = new THREE.MeshStandardMaterial({ color: 0x5a4a30, roughness: 1 });
  const add = (geo, mat, y, sx = 1, sy = 1, sz = 1) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.scale.set(sx, sy, sz); g.add(m); return m; };
  add(new THREE.CylinderGeometry(0.06, 0.08, 1.9, 8), wood, 0.95);
  add(new THREE.CapsuleGeometry(0.3, 0.55, 4, 12), straw, 1.15, 1, 1, 0.8);
  add(new THREE.SphereGeometry(0.2, 14, 10), sack, 1.72);
  add(new THREE.BoxGeometry(1.2, 0.07, 0.07), wood, 1.38);
  for (const y of [0.92, 1.38]) add(new THREE.TorusGeometry(0.29, 0.025, 6, 20), rope, y).rotation.x = Math.PI / 2;
  g.scale.setScalar(s);
  scene.add(g);
  return g;
}
const dummies = [dummy(0, 7.5), dummy(2.6, 10, 0.9), dummy(-2.6, 10.6, 0.9)];

// ---------------------------------------------------------------------------------------------- caster
let tabard = null, bones = {}, caster;
async function makeCaster() {
  if (BARE) { caster = new THREE.Group(); caster.position.set(0, heightAt(0, 0), 0); scene.add(caster); return; }
  const { createTabard } = await import('../../tabard/js/tabard.js');
  tabard = await createTabard({ body: 'male', items: [], clip: 'idle', calm: 0.6 });
  try { await tabard.wearSet?.('wizard'); await matchHat(); } catch (e) { console.warn('wizard set', e); }
  caster = tabard.group; caster.position.set(0, heightAt(0, 0), 0);
  // Tabard bodies face +z, like the dummies (2026-11-30: the old turn by pi had him casting with his back to them)
  caster.rotation.y = Math.atan2(dummies[0].position.x, dummies[0].position.z);
  scene.add(caster);
  bones = tabard.bones;
}
/**
 * The Starweaver hat is painted purple; the Starweaver robe is deep blue (owner 2026-11-30: "his hat doesn't match his
 * robes"). Re-tint the hat's painting: purple and magenta felt turns the robe's blue, the gold band and silver stars stay.
 */
async function matchHat() {
  const head = bones.Head || tabard.bones?.Head; if (!head) return;
  const hatMeshes = [];
  head.traverse(o => { if (o.isMesh && o.material?.map?.image && /hat/i.test((o.name || '') + (o.parent?.name || '') + (o.material.name || '') + (o.material.map.name || '')) ) hatMeshes.push(o); });
  if (!hatMeshes.length) head.traverse(o => { if (o.isMesh && o.material?.map?.image && !/hair|face|brow|beard/i.test(o.name + (o.material.name || ''))) hatMeshes.push(o); });
  const done = new Map();
  for (const m of hatMeshes) {
    const src = m.material.map;
    if (!done.has(src)) {
      const img = src.image, w = img.width, h = img.height;
      const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, w, h), d = px.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] / 255, gg = d[i + 1] / 255, b = d[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), c = mx - mn;
        if (c < 0.08) continue;                                   // greys, silver stars
        let hue = mx === r ? ((gg - b) / c) % 6 : mx === gg ? (b - r) / c + 2 : (r - gg) / c + 4; hue *= 60; if (hue < 0) hue += 360;
        if (hue < 250 && hue > 20) continue;                      // gold band, buckle: keep
        // purple / magenta / crimson felt → the robe's deep blue (hue 222), a touch darker
        const v = mx * 0.92, sat = Math.min(1, c / mx * 1.05), H = 222 / 60, X = v * sat * (1 - Math.abs((H % 2) - 1)), C = v * sat, mm = v - C;
        const [rr, g2, bb] = [mm + 0, mm + X, mm + C];            // H in [3, 4): (0, X, C)
        d[i] = rr * 255; d[i + 1] = g2 * 255; d[i + 2] = bb * 255;
      }
      g.putImageData(px, 0, 0);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = src.colorSpace; t.flipY = src.flipY; t.wrapS = src.wrapS; t.wrapT = src.wrapT; t.anisotropy = src.anisotropy;
      done.set(src, t);
    }
    m.material = m.material.clone(); m.material.map = done.get(src); m.material.needsUpdate = true;
  }
  lab.hatRecoloured = hatMeshes.length;
}
const hands = () => (bones.hand_l && bones.hand_r ? [bones.hand_l, bones.hand_r] : null);
const play = (clip, back = 0) => { if (!tabard) return; tabard.play(clip); if (back) kitWait(back).then(() => tabard.play('idle')); };

// ---------------------------------------------------------------------------------------------- kit
let kit, data, names = {};
let quality = Q.get('quality') === 'low' ? 'low' : 'high';
let speed = 1, loop = false, manual = false;
const kitWait = s => kit.wait(s);

async function makeKit() {
  if (kit) { kit.dispose(); kit = null; }
  kit = await createSpellKit({ THREE, scene, camera, renderer, visuals: data, heightAt, quality });
  lab.kit = kit;
  lab.warmPrograms = kit.warm();
}

// ---------------------------------------------------------------------------------------------- picking
const GROUPS = [
  ['Bolts and missiles', ['fire_bolt', 'frost_bolt', 'arcane_missile', 'shadow_bolt', 'nature_bolt', 'bolt_generic', 'arrow']],
  ['Ground', ['fireball', 'ring_of_dawn', 'poison_cloud', 'blizzard', 'meteor', 'thunder_strike', 'fire_wall', 'flask_throw', 'arrow_rain', 'ground_generic', 'summon_circle']],
  ['Area spells (placed on the ground)', ['hailstorm', 'fire_pillar', 'meteor_shower', 'toxic_fog', 'sacred_circle', 'thunderstorm', 'ground_fissures']],
  ['Emitters (shoot smaller spells)', ['frost_orb', 'fire_wheel', 'storm_totem', 'arcane_pulse']],
  ['Around the caster', ['ground_slam', 'leap_slam', 'whirlwind', 'frost_nova', 'nova_generic', 'whirl_slash', 'war_cry', 'battle_shout']],
  ['Beams, lines and cones', ['line_wave', 'ice_spikes', 'earthquake', 'chain_lightning', 'beam_generic', 'breath_cone']],
  ['Weapons', ['cleave_arc', 'shield_bash', 'melee_slash', 'elemental_slash', 'charge_rush', 'dash_generic']],
  ['On the body', ['nature_heal', 'heal_generic', 'buff_generic', 'shapeshift_puff', 'aura_burning', 'aura_frozen', 'aura_blessed', 'aura_poisoned', 'aura_haste', 'aura_warded', 'aura_cursed']],
];
let cur = Q.get('spell') || 'fire_bolt', curSchool = null, curScale = 1, curName = null;
currentHeader()?.setState(() => ({ spell: cur, quality: quality === 'low' ? 'low' : null }));   // Share (the tool header): the spell on the stage
const ref = () => ({ visual: cur, ...(curSchool ? { school: curSchool } : {}), ...(curScale !== 1 ? { scale: curScale } : {}) });
const def = () => data.visuals[cur];

function schoolHex(school) {
  const p = ELEMENT_PALETTE[elementName(school)];
  return '#' + (p ? p.mid : 0xffffff).toString(16).padStart(6, '0');
}

function buildPicker() {
  const host = $('spell-groups'); host.textContent = '';
  for (const [title, ids] of GROUPS) {
    const sec = document.createElement('div'); sec.className = 'sl-group';
    const h = document.createElement('h3'); h.textContent = title; sec.append(h);
    const chips = document.createElement('div'); chips.className = 'sl-chips';
    for (const id of ids) {
      const v = data.visuals[id]; if (!v) continue;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sl-chip'; b.dataset.id = id;
      const dot = document.createElement('i'); dot.style.color = dot.style.background = schoolHex(v.school);
      b.append(dot, document.createTextNode(v.label || id));
      b.addEventListener('click', () => { pick(id); castAll(); });   // owner 2026-11-30: a click casts, no scrolling to a button
      chips.append(b);
    }
    sec.append(chips); host.append(sec);
  }
  const sel = $('game-spell');
  const opt = (v, t) => { const o = document.createElement('option'); o.value = v; o.textContent = t; return o; };
  sel.append(opt('', 'Choose a spell…'));
  for (const [id, [name]] of Object.entries(names).sort((a, b) => a[1][0].localeCompare(b[1][0]))) sel.append(opt(id, name));
  sel.addEventListener('change', () => { if (sel.value) { pickSpell(sel.value); castAll(); } });
}

function pick(id, school = null, scale = 1, name = null) {
  stopAll();
  cur = id; curSchool = school; curScale = scale; curName = name;
  for (const b of document.querySelectorAll('.sl-chip')) b.setAttribute('aria-pressed', String(b.dataset.id === id));
  if (!name) $('game-spell').value = '';
  const v = def();
  const used = Object.entries(data.spells).filter(([, m]) => (typeof m === 'string' ? m : m.visual) === id).map(([s]) => names[s]?.[0] || s);
  $('now-name').textContent = name || v.label || id;
  refreshAim();
  const p = $('picked'); p.textContent = '';
  const b = document.createElement('b'); b.textContent = name || v.label || id; p.append(b);
  p.append(document.createTextNode(name ? ` uses “${v.label}”${school ? ' in ' + school : ''}${scale !== 1 ? ' at ' + fmt(scale) + '×' : ''}.`
    : used.length ? ` — used by ${used.length} Oathwild spell${used.length > 1 ? 's' : ''}: ${used.slice(0, 6).join(', ')}${used.length > 6 ? '…' : ''}` : ' — not used by an Oathwild spell yet.'));
  buildPhases();
}
function pickSpell(spellId) {
  const m = kit.visualFor(spellId, { kind: names[spellId]?.[1], element: names[spellId]?.[2] });
  pick(m.visual, m.school && m.school !== data.visuals[m.visual].school ? m.school : null, m.scale || 1, names[spellId]?.[0] || spellId);
}

// ---------------------------------------------------------------------------------------------- phases
let held = null, aim = null, aura = null;
const aimAt = new THREE.Vector3(0, 0, 7.5);
const target = () => dummies[0];
/** melee lands on a point just in front of the caster (the dummies stand too far for a sword) */
const meleeAt = () => caster.position.clone().addScaledVector(dirTo(), 1.3).add(new THREE.Vector3(0, 1.1, 0));
const dirTo = () => new THREE.Vector3().subVectors(target().position, caster.position).setY(0).normalize();
const handPos = () => { const out = new THREE.Vector3(); if (bones.hand_r) bones.hand_r.getWorldPosition(out); else out.copy(caster.position).add(new THREE.Vector3(-0.3, 1.2, 0.3)); return out; };
const aimShape = () => def().aim?.shape || ({ ground: 'circle', summon: 'circle', area: 'circle', line: 'line', cone: 'cone' }[def().kind]) || 'none';
const aimRadius = () => (def().aim?.radius || def().storm?.radius || def().linger?.radius || 4) * curScale;
/** circle spells (ground, area, a totem): the circle follows the mouse / finger all the time; a click there casts */
let liveAim = null;
function refreshAim() {
  liveAim?.stop(); liveAim = null;
  if (aimShape() !== 'circle' || !kit) return;
  liveAim = kit.indicator('circle', { at: aimAt, radius: aimRadius(), kind: def().aim?.kind || 'valid' });
}
const isSelf = () => ['self', 'shift', 'nova', 'aura'].includes(def().kind);

const PHASES = [
  ['windup', 'Wind-up', () => !!def().windup],
  ['aim', 'Aim', () => aimShape() !== 'none'],
  ['release', 'Release', () => !!(def().release || def().windup)],
  ['travel', 'Travel', () => !!def().travel],
  ['beam', 'Beam', () => !!def().beam],
  ['sweep', 'Swing', () => !!def().sweep],
  ['impact', 'Impact', () => !!def().impact],
  ['linger', 'Ground', () => !!def().linger],
  ['storm', 'Area', () => !!def().storm],
  ['emit', 'Emitter', () => !!def().emit],
  ['aura', 'On body', () => !!def().aura],
];
const actions = {
  windup() {
    if (held) { held.stop(); held = null; play('idle'); return; }
    held = kit.windup(caster, ref(), { hands: hands() }); play('channel');
  },
  aim() {
    if (aim) { aim.stop(); aim = null; return; }
    const d = def().aim || {};
    const shape = aimShape();
    if (shape === 'circle' && liveAim) return;   // the live circle is already showing where it lands
    const o = shape === 'circle' ? { at: aimAt, radius: aimRadius(), kind: d.kind || 'valid' }
      : { at: caster.position, dir: dirTo(), length: d.length || def().linger?.length || 8, width: d.width || 1.6, angle: d.angle || 1.2, kind: d.kind || 'hostile' };
    aim = kit.indicator(shape, o);
  },
  release() {
    if (held) { kit.release(held); held = null; }
    else kit.release({ visual: kit.resolve(ref()), caster, hands: hands(), height: 1.8 });
    play('cast', 0.7);
  },
  travel() {
    const d = def();
    if (d.travel?.from === 'sky') return kit.missile(aimAt.clone().add(new THREE.Vector3(-3, 14, -2)), aimAt.clone(), ref());
    if (d.kind === 'ground') return kit.missile(handPos(), aimAt.clone(), ref());
    const n = d.travel?.count || 1;
    const seed = Math.floor(Math.random() * 1e6);
    for (let i = 0; i < n; i++) kit.missile(handPos(), target(), ref(), { delay: i * (d.travel?.every ?? 0.12), bend: kit.bendFor(d, i, seed) });
  },
  beam() { kit.beam(bones.hand_r || handPos(), dummies, ref()); },
  sweep() { play('attack', 0.9); kit.trail(bones.hand_r || caster, ref(), { base: swordTip(0.25), tip: swordTip(), seconds: def().sweepTime ?? 0.4 }); },
  impact() {
    const k = def().kind;
    const at = isSelf() ? caster.position.clone() : k === 'ground' || k === 'summon' ? aimAt.clone() : k === 'cone' ? handPos()
      : k === 'melee' ? meleeAt() : target().position.clone().add(new THREE.Vector3(0, 1.08, 0));
    kit.impact(at, ref(), { dir: dirTo(), radius: def().linger?.radius ?? 2, target: isSelf() ? caster : target() });
  },
  storm() { kit.area(aimAt.clone(), ref(), { dir: dirTo() }); },
  emit() { kit.emitter(handPos(), ref(), { dir: dirTo(), at: aimAt.clone(), targets: dummies }); },
  linger() { kit.ground(isSelf() ? caster.position : (def().kind === 'line' ? caster.position.clone().addScaledVector(dirTo(), 1.2) : aimAt), ref(), { dir: dirTo() }); },
  aura() {
    if (aura) { aura.stop(); aura = null; return; }
    aura = kit.aura(def().kind === 'aura' ? target() : caster, ref(), {});
  },
};

/** the blade tip in the hand bone's own frame: out along the forearm by 0.9 m */
function swordTip(len = 1.1) {
  const h = bones.hand_r, la = bones.lowerarm_r;
  if (!h || !la) return [0, 0.9, 0];
  const hw = new THREE.Vector3(), lw = new THREE.Vector3(); h.getWorldPosition(hw); la.getWorldPosition(lw);
  const tipW = hw.clone().addScaledVector(hw.clone().sub(lw).normalize(), len);
  const t = h.worldToLocal(tipW); return [t.x, t.y, t.z];
}

function buildPhases() {
  const host = $('phases'); host.textContent = '';
  for (const [id, label, ok] of PHASES) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.phase = id;
    b.disabled = !ok();
    if (id === 'windup' || id === 'aim' || id === 'aura') b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => {
      actions[id]();
      if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', String(id === 'windup' ? !!held : id === 'aim' ? !!aim : !!aura));
      if (id === 'release') host.querySelector('[data-phase=windup]')?.setAttribute('aria-pressed', 'false');
      showPhase(label);
    });
    host.append(b);
  }
}

let phaseTimer = 0;
function showPhase(name) {
  const el = $('phase-now'); el.textContent = name; el.classList.add('on');
  clearTimeout(phaseTimer); phaseTimer = setTimeout(() => el.classList.remove('on'), 1400);
}
const PHASE_LABEL = { windup: 'Wind-up', release: 'Release', travel: 'Travel', impact: 'Impact', linger: 'Ground', beam: 'Beam', sweep: 'Swing', aura: 'On body', area: 'Area', emit: 'Emitter' };

// ---------------------------------------------------------------------------------------------- whole cast
let castRun = 0;
async function castAll() {
  const run = ++castRun;
  stopAll(true);
  liveAim?.stop(); liveAim = null;   // the spell's own marks take over; the circle comes back when the mouse moves
  const d = def();
  const showAim = aimShape() !== 'none' && !manual;
  if (showAim) actions.aim();
  lab.events = [];
  await kit.cast(ref(), {
    caster, hands: hands(), target: isSelf() ? caster : d.kind === 'melee' ? meleeAt() : target(), chainTargets: dummies,
    // a totem stands a few steps short of the dummies (not inside one) unless the spot was clicked
    at: isSelf() ? caster.position.clone() : (d.kind === 'line' ? caster.position.clone().addScaledVector(dirTo(), 1.2) : d.kind === 'emitter' && aimAt.distanceTo(target().position) < 1 ? aimAt.clone().addScaledVector(dirTo(), -3.5) : aimAt.clone()),
    dir: dirTo(), chain: dummies, weapon: bones.hand_r || caster, tip: swordTip(), base: swordTip(0.25),
    onPhase: p => {
      lab.events.push({ phase: p, t: kit.time });
      showPhase(PHASE_LABEL[p] || p);
      if (p === 'windup') play('channel');
      if (p === 'release') { play('cast', 0.7); if (aim) { aim.stop(); aim = null; } }
      if (p === 'sweep') play('attack', 0.9);
    },
  });
  if (aim) { aim.stop(); aim = null; }
  if (loop && run === castRun) { await kit.wait(Math.max(1.6, (d.linger?.seconds ?? 0) * 0.6)); if (loop && run === castRun) castAll(); }
}
lab.castAll = castAll;

function stopAll(keepLoop = false) {
  if (!keepLoop) castRun++;
  if (held) { held.stop(); held = null; }
  if (aim) { aim.stop(); aim = null; }
  if (aura) { aura.stop(); aura = null; }
  document.querySelectorAll('.sl-phases [aria-pressed]').forEach(b => b.setAttribute('aria-pressed', 'false'));
}

// ---------------------------------------------------------------------------------------------- storm
const STORM_SPELLS = ['fire_bolt', 'frost_bolt', 'arcane_missile', 'shadow_bolt', 'chain_lightning', 'ring_of_dawn', 'poison_cloud', 'frost_nova', 'meteor', 'nature_heal', 'melee_slash', 'blizzard', 'thunder_strike', 'summon_circle', 'breath_cone'];
let stormOn = false;
async function storm(seconds = 10, n = 10) {
  if (stormOn) return; stormOn = true;
  stopAll();
  const casters = [];
  for (let i = 0; i < n; i++) {
    const a = -1.2 + (i / (n - 1)) * 2.4, r = 7;
    const g = new THREE.Group(); g.position.set(Math.sin(a) * r, 0, 5 - Math.cos(a) * r); g.position.y = heightAt(g.position.x, g.position.z);
    g.lookAt(0, g.position.y, 6); scene.add(g); casters.push(g);
  }
  const end = kit.time + seconds;
  const auras = [];
  ['aura_burning', 'aura_frozen', 'aura_blessed', 'aura_poisoned', 'aura_haste'].forEach((id, i) => auras.push(kit.aura(i < 3 ? dummies[i] : casters[i], id)));
  await Promise.all(casters.map(async (c, i) => {
    await kit.wait(i * 0.17);
    while (kit.time < end) {
      const id = STORM_SPELLS[(Math.random() * STORM_SPELLS.length) | 0];
      const t = dummies[(Math.random() * 3) | 0];
      const at = new THREE.Vector3(t.position.x + (Math.random() - 0.5) * 5, 0, t.position.z + (Math.random() - 0.5) * 4);
      await kit.cast(id, { caster: c, target: t, at, dir: new THREE.Vector3().subVectors(t.position, c.position).setY(0).normalize(), chain: dummies, weapon: c, tip: [0, 1.4, 0.8], windup: 0.5, seconds: 3 });
      await kit.wait(0.25 + Math.random() * 0.4);
    }
  }));
  auras.forEach(a => a.stop());
  casters.forEach(c => scene.remove(c));
  stormOn = false;
}
lab.storm = storm;

// ---------------------------------------------------------------------------------------------- frame
const clock = new THREE.Clock();
let fps = 60, fpsAcc = 0, fpsN = 0, statT = 0;
function resize() {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);

function step(dt) {
  kit.update(dt);
  tabard?.update(dt);
}
function render() {
  camBase.copy(camera.position);
  camera.position.add(kit.shakeOffset);
  renderer.render(scene, camera);
  camera.position.copy(camBase);
}
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, clock.getDelta());
  controls.update();
  if (kit && !manual) step(dt * speed);
  if (kit && !manual) render();   // manual (tests, shots): advance() renders
  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { fps = fpsN / fpsAcc; fpsAcc = 0; fpsN = 0; }
  statT -= dt;
  if (kit && statT <= 0) { statT = 0.25; drawStats(); }
}

function drawStats() {
  const s = kit.stats(), info = renderer.info;
  $('hud').textContent = `${fmt(Math.round(fps), { decimals: 0 })} fps · ${fmt(s.particles, { decimals: 0 })} particles`;
  const rows = [
    ['Particles', `${fmt(s.particles, { decimals: 0 })} of ${fmt(s.budget, { decimals: 0 })}`, s.particles > s.budget * 0.8],
    ['Glowing / smoky', `${fmt(s.glow, { decimals: 0 })} / ${fmt(s.smoke, { decimals: 0 })}`],
    ['Effects running', fmt(s.effects, { decimals: 0 })],
    ['Draw calls (whole frame)', fmt(info.render.calls, { decimals: 0 })],
    ['Draw calls (spells)', fmt(s.draws, { decimals: 0 })],
    ['Shader programs', fmt(info.programs?.length ?? 0, { decimals: 0 })],
    ['Lights lit / pooled', `${fmt(s.lightsOn, { decimals: 0 })} / ${fmt(s.lights, { decimals: 0 })}`],
    ['Births refused (budget)', fmt(s.refused, { decimals: 0 }), s.refused > 0],
    ['Frame rate', `${fmt(Math.round(fps), { decimals: 0 })} fps`, fps < 40],
  ];
  const dl = $('stats'); dl.textContent = '';
  for (const [k, v, warn] of rows) {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v; if (warn) dd.className = 'warn';
    dl.append(dt, dd);
  }
}

// ---------------------------------------------------------------------------------------------- inputs
function seg(id, value, on) {
  const host = $(id);
  const set = v => { for (const b of host.querySelectorAll('button')) b.setAttribute('aria-checked', String(b.dataset.v === String(v))); };
  for (const b of host.querySelectorAll('button')) { b.setAttribute('role', 'radio'); b.addEventListener('click', () => { set(b.dataset.v); on(b.dataset.v); }); }
  set(value);
}

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function groundHit(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray.intersectObject(ground)[0] || null;
}
const inRange = p => p.distanceTo(caster.position) < 16;
renderer.domElement.addEventListener('pointermove', e => {
  if (!liveAim && aimShape() === 'circle') refreshAim();
  if (!aim && !liveAim) return;
  const hit = groundHit(e);
  if (!hit) return;
  if (aimShape() === 'circle') {
    if (inRange(hit.point)) aimAt.copy(hit.point);
    liveAim?.set({ at: hit.point, valid: inRange(hit.point) });
    aim?.set({ at: aimAt, valid: inRange(hit.point) });
  } else aim?.set({ dir: hit.point.clone().sub(caster.position).setY(0).normalize() });
});
let downAt = null;
renderer.domElement.addEventListener('pointerdown', e => { downAt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
renderer.domElement.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 8 || performance.now() - downAt.t > 450) { downAt = null; return; }
  downAt = null;
  if (aimShape() === 'circle') { const hit = groundHit(e); if (hit && inRange(hit.point)) { aimAt.copy(hit.point); liveAim?.set({ at: aimAt, valid: true }); } }
  castAll();
});

// Space / Enter cast again (a focused button keeps its own Space / Enter: a spell chip casts that spell)
addEventListener('keydown', e => {
  if ((e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') && !/INPUT|SELECT|TEXTAREA|BUTTON/.test(document.activeElement?.tagName)) { e.preventDefault(); castAll(); }
});

// controller: A = cast (or press the highlighted control), LB/RB = previous/next spell
const allIds = () => GROUPS.flatMap(g => g[1]).filter(id => data.visuals[id]);
let padPrev = [];
function pollPad() {
  const p = navigator.getGamepads?.()[0];
  if (p) {
    const down = i => p.buttons[i]?.pressed && !padPrev[i];
    if (down(0) && !currentHeader()?.pad?.current) castAll();   // (A on a highlighted control presses it instead: the header's pad navigation)
    if (down(4) || down(5)) { const ids = allIds(), i = ids.indexOf(cur); pick(ids[(i + (down(5) ? 1 : ids.length - 1)) % ids.length]); }
    padPrev = p.buttons.map(b => b.pressed);
  }
  requestAnimationFrame(pollPad);
}

// ---------------------------------------------------------------------------------------------- tests + shots
Object.assign(lab, {
  THREE, scene, camera, renderer, dummies, heightAt,
  pick, pickSpell,
  stats: () => ({ ...kit.stats(), programs: renderer.info.programs?.length ?? 0, calls: renderer.info.render.calls }),
  /** deterministic stepping for screenshots and tests: manual(true) stops the clock; advance(s) steps at 60 Hz */
  manual(on) { manual = !!on; },
  advance(sec) { const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) step(1 / 60); render(); return kit.time; },
  /** start a whole cast (manual or live) and return the phase events list (filled as it plays) */
  begin(id) { pick(id); castAll(); return lab.events; },
  setSpeed(v) { speed = v; },
  async setQuality(q) { quality = q; liveAim = null; await makeKit(); pick(cur, curSchool, curScale, curName); },
  view(pos, look) { camera.position.set(...pos); controls.target.set(...look); controls.update(); },
});

// ---------------------------------------------------------------------------------------------- boot
(async () => {
  [data, names] = await Promise.all([loadVisualsDoc(VISUALS_URL), fetch(NAMES_URL).then(r => r.json()).then(j => j.spells)]);   // the kit's visuals + Oathwild's mapping (K10)
  await makeCaster();
  await makeKit();
  resize();
  buildPicker();
  if (!data.visuals[cur]) cur = 'fire_bolt';
  pick(cur);
  seg('speed', 1, v => { speed = Number(v); });
  seg('loop', 0, v => { loop = v === '1'; if (loop) castAll(); });
  seg('quality', quality, async v => { quality = v; liveAim = null; await makeKit(); pick(cur, curSchool, curScale, curName); });
  $('play-all').addEventListener('click', castAll);
  $('again').addEventListener('click', castAll);
  $('storm').addEventListener('click', () => storm(10, 10));
  $('clear').addEventListener('click', () => { stopAll(); kit.clear(); liveAim = null; refreshAim(); });
  $('loading').classList.add('gone'); setTimeout(() => { $('loading').hidden = true; }, 450);
  frame(); pollPad();
  lab.ready = true;
  document.body.dataset.ready = '1';
})().catch(e => { lab.errors.push(String(e.stack || e)); $('loading').textContent = 'Could not load: ' + e.message; console.error(e); });
