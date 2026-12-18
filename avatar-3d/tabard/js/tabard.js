// Tabard runtime — low-poly painted characters with armour swappable per slot, in three.js.
//
//   const t = await createTabard({ body: 'male', items: ['jerkin_trail', 'sword_arming'] });
//   scene.add(t.group); t.play('Walk_Loop'); ... t.update(dt);
//   t.equip('chest', 'cuirass_bulwark'); t.equip('head', null); t.wearSet('plate');
//
// Three layers, as in the 2004 MMO this style comes from:
//   1. paint   — the body has ONE 1024² texture split into fixed boxes (data/regions.json). This module paints it on a
//                canvas: the bare skin first, then, for each worn item, the boxes of its slot copied from its outfit
//                painting (models/<body>/<outfit>.webp). Swapping a chest piece = re-copying three boxes. No new mesh.
//   2. geosets — swap-in mesh pieces inside the body file (robe skirt, boot cuffs, gauntlet cuffs), turned on by items
//                (`geosets`) and forced off by others (`hides`). They share the body's painted texture.
//   3. attach  — separate small models (helm, pauldrons, cape, weapons, shield, belt, bracers, glove + boot cuffs) on
//                bones (data/props.json sockets).
//                Also every fal.ai weapon: equip('mainhand', 'fal:sword') (see loadTabardData / falItems).
// Body + geosets = one material, one texture; each prop is one more draw call.
//
// Animation: the CC0 Universal Animation Library on the same 65-bone skeleton (models/anims.glb). Only rotations and
// the pelvis height are used, so the clips fit any body built on that skeleton. `calm` (0..1) softens the library's
// athletic posture at run time: arms closer to the body, chest let down toward neutral, hands relaxed open.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { blendTo } from '../../js/anim-blend.js';
import { loadBrandAreas, prepareProp, prepareBody, crestLayout, brandMaterial, brandItem, applyBanner, fieldLight } from './brand.js';

// ---- O7 (2026-12-05): glow on a prop's stones / glass. props.json `glow: { hue, range, sat, val, colour, strength }`:
// the pixels of the prop's own painting with that hue (± range degrees), at least that colourfulness (sat, HSV 0-1) and
// brightness (val) are copied into an emissive map — the rest black — so only the painted gems, glass and glowing
// trims light up, whatever the scene's lights. One small canvas pass per painting (cached), no extra file, no shader.
const glowCache = new Map();
export function glowMask(tex, g) {
  const img = tex?.image;
  if (!img || typeof document === 'undefined' || !img.width) return null;
  const key = `${tex.uuid}|${g.hue}|${g.range}|${g.sat}|${g.val}`;
  if (glowCache.has(key)) return glowCache.get(key);
  let out = null;
  try {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data, R = g.range ?? 20;
    const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
    let lit = 0;
    for (let i = 0; i < p.length; i += 4) {
      const r = p[i] / 255, gg = p[i + 1] / 255, b = p[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), dl = mx - mn;
      let w = 0;
      if (dl > 0.0001) {
        let h = mx === r ? ((gg - b) / dl) % 6 : mx === gg ? (b - r) / dl + 2 : (r - gg) / dl + 4; h *= 60; if (h < 0) h += 360;
        const dh = Math.min(Math.abs(h - g.hue), 360 - Math.abs(h - g.hue));
        w = clamp(1 - (dh - R * 0.6) / (R * 0.4)) * clamp((dl / mx - (g.sat ?? 0.4)) / 0.12) * clamp((mx - (g.val ?? 0.6)) / 0.1);
      }
      if (w > 0.02) lit++;
      p[i] *= w; p[i + 1] *= w; p[i + 2] *= w;
    }
    if (lit) {
      x.putImageData(d, 0, 0);
      out = new THREE.CanvasTexture(c);
      out.colorSpace = THREE.SRGBColorSpace; out.flipY = tex.flipY; out.wrapS = tex.wrapS; out.wrapT = tex.wrapT; out.channel = tex.channel;
      out.userData.lit = lit / (p.length / 4);   // share of the painting that shines (tests, tuning)
      markPainted(out);
    }
  } catch { out = null; }
  glowCache.set(key, out);
  return out;
}
function glowMaterial(mat, g) {
  const em = glowMask(mat.map, g);
  if (!em) return;
  mat.emissive = new THREE.Color(g.colour || '#ffffff'); mat.emissiveMap = em; mat.emissiveIntensity = g.strength ?? 0.9;
  mat.userData.glow = true;
}
import { normalizeBanner } from './banner.js';
import { applyTraits, faceCoverOf } from './traits.js';
import { overrideResolver, overrideTag } from './asset-overrides.js';
import { weaponKind } from './anims-catalog.js';
import { markPainted } from '../../../shared/texfilter.js';   // O9: painted pictures follow the Crisp / Smooth setting
import { napeRoom, napeFrame, napeFlare, hemMargin, envelopeOf, drapeHem, crownRoom, crownLift } from './hat-nape.js';   // O10: room for the nape at the back of head items; O12: draped over the shoulders
import { bootGeometry, coversToes } from './boot-toes.js';   // O11: boots and shoes smooth the body's toes into a boot toe
import { beltSeat, seatHolder } from './waist-seat.js';
import { throatMap, paintThroat } from './throat.js';   // O17: the worn collar carried up the throat (the neck is in the always-skin head box)
import { fitShapes, placeShapes, stackOf, unstack, planStack, mayClash, pushOutMesh, o18Off, o19Off, O19_TUNE, exitAlong, s5Off, S5_TUNE, rigidPointsWorld, fitSlab, SLAB_BINS } from './worn-fit.js';   // O18: worn pieces as shapes the swinging layers keep out of; rigid stacking
import { createLod, lodOptions } from './lod.js';                 // P2: far-away people cost less         // O11: the belt sits on the painted waistline
const DEG = Math.PI / 180;

const ROOT = new URL('../', import.meta.url);
const at = p => new URL(p, ROOT).href;
const loader = new GLTFLoader();
const glbs = new Map(), images = new Map();
let DATA = null, ANIMS = null;

// fal.ai weapons (avatar-3d/fal): any held item in its catalog can be worn here — same skeleton; the grips for the
// Tabard bodies are in models/props/sockets.json `_grips` (tools/blender/tb_prop.py sockets, fal's own rule).
const FAL = new URL('../fal/', ROOT);
const GRIP_SLOT = { palm_r: 'mainhand', palm_l: 'mainhand', forearm_l: 'offhand' };

export async function loadTabardData() {
  if (!DATA) DATA = (async () => {
    const [regions, items, props, sockets, brands, traits, gripFit, waistSeat] = await Promise.all(['data/regions.json', 'data/items.json', 'data/props.json', 'models/props/sockets.json']
      .map(p => fetch(at(p)).then(r => r.json())).concat(loadBrandAreas().catch(() => ({ props: {}, chest: {} })),
        fetch(at('data/item-traits.json')).then(r => r.json()).catch(() => ({})), fetch(at('data/grip-fit.json')).then(r => r.json()).catch(() => ({})),
        fetch(at('data/waist-seat.json')).then(r => r.json()).catch(() => ({}))));
    applyTraits(items, props.props, traits);
    for (const id of traits.softHems?.props || []) if (props.props[id]) props.props[id].softHem = true;   // O18b: soft below the skull (item-traits.json softHems)
    // every held fal item becomes a Tabard item 'fal:<id>' (new fal weapons show up with no change here); an item in
    // data/items.json with `fal: '<id>'` names one explicitly (its own name / slot win). A missing catalog is fine.
    let fal = { items: {} };
    try {
      const cat = await fetch(new URL('data/catalog.json', FAL)).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
      for (const it of cat.items || []) if (it.kind === 'held' && it.file && GRIP_SLOT[it.grip]) fal.items[it.id] = it;
    } catch (e) { console.warn('Tabard: no fal catalog —', e.message); }
    const named = new Set(Object.values(items.items).map(it => it.fal).filter(Boolean));
    for (const [id, f] of Object.entries(fal.items)) {
      if (!named.has(id)) items.items['fal:' + id] = { slot: GRIP_SLOT[f.grip], name: f.name, fal: id, auto: true };
    }
    addOffhandItems(items.items);
    return { regions, items, props: props.props, sockets, fal, brands, gripFit, waistSeat };
  })();
  return DATA;
}

// ---- off-hand weapons (P1a, 2026-12-03): every one-handed sword, dagger, axe or mace (Tabard props and fal items) is also
// an off-hand item 'off:<id>' — the same model held in the LEFT fist, placed as the mirror image of the right-hand grip
// (attach(): offhandSockets). Massive / two-handed / noDualWield weapons are not. The dual-wield clips aim it as the
// off-hand blade (js/anims-extra.js, hands 'dual'); a game equips 'off:<its main-hand id>' in the offhand slot.
export const OFFHAND_KINDS = new Set(['sword', 'dagger', 'haft']);
export const offhandId = id => (id ? 'off:' + id : null);
export function canOffhand(id, it) {
  if (!it || it.slot !== 'mainhand' || it.massive || it.noDualWield || it.hold === 'pole' || it.hairStyle) return false;
  return OFFHAND_KINDS.has(weaponKind(id, it.name));
}
function addOffhandItems(items) {
  for (const [id, it] of Object.entries(items)) {
    if (!canOffhand(id, it) || items['off:' + id]) continue;
    items['off:' + id] = { slot: 'offhand', name: it.name, offOf: id, auto: true, ...(it.attach ? { attach: it.attach } : {}), ...(it.fal ? { fal: it.fal } : {}),
      ...(it.gripShift != null ? { gripShift: it.gripShift } : {}), ...(it.shrinkAbove ? { shrinkAbove: it.shrinkAbove } : {}), ...(it.wip ? { wip: true } : {}), ...(it.material ? { material: it.material } : {}) };
  }
}

// item traits (materials, face covers): js/traits.js (no three.js, node tests read it)
export { MATERIALS, ARMOUR_SLOTS, applyTraits, setMaterials, faceCoverOf } from './traits.js';

// The moving part of a face cover: its triangles split off the prop's mesh once per geometry (shared by every wearer),
// hung under a hinge group so opening is a turn / move of that group, no rebuild. Welded by position (UV seams split
// vertices) to find separate pieces.
const _coverSplit = new Map();
function splitCover(geo, part, hole = null) {
  const key = geo.uuid + JSON.stringify([part, hole]);
  if (_coverSplit.has(key)) return _coverSplit.get(key);
  const pos = geo.attributes.position, idx = geo.index ? geo.index.array : [...Array(pos.count).keys()];
  const nt = idx.length / 3, take = new Uint8Array(nt);
  if (part.all) take.fill(1);
  else if (part.front) {
    const weld = new Map(), id = new Int32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { const k = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`; if (!weld.has(k)) weld.set(k, i); id[i] = weld.get(k); }
    const par = Int32Array.from({ length: pos.count }, (_, i) => i), find = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
    for (let t = 0; t < nt; t++) { const a = find(id[idx[3 * t]]); par[find(id[idx[3 * t + 1]])] = a; par[find(id[idx[3 * t + 2]])] = a; }
    const front = new Map();
    for (let t = 0; t < nt; t++) { const r = find(id[idx[3 * t]]); for (let k = 0; k < 3; k++) front.set(r, Math.max(front.get(r) ?? -9, pos.getZ(idx[3 * t + k]))); }
    let best = null, bz = -9; for (const [r, z] of front) if (z > bz) { bz = z; best = r; }
    for (let t = 0; t < nt; t++) take[t] = find(id[idx[3 * t]]) === best ? 1 : 0;
  }
  // { below, within }: every triangle with all corners at or below y and within that many degrees of straight ahead
  const inCut = (c, t) => {
    const lim = (c.within ?? 90) * DEG;
    if (c.by === 'centre') {   // O17: by the triangle's middle (big end pieces that reach past the cut)
      let x = 0, y = 0, z = 0; for (let k = 0; k < 3; k++) { const v = idx[3 * t + k]; x += pos.getX(v); y += pos.getY(v); z += pos.getZ(v); }
      return y / 3 <= c.below + 1e-4 && Math.abs(Math.atan2(x, z)) <= lim + 1e-3;
    }
    for (let k = 0; k < 3; k++) { const v = idx[3 * t + k]; if (pos.getY(v) > c.below + 1e-4 || Math.abs(Math.atan2(pos.getX(v), pos.getZ(v))) > lim + 1e-3) return false; } return true; };
  if (part.below != null) for (let t = 0; t < nt; t++) take[t] = inCut(part, t) ? 1 : 0;
  // hole: the part of what stays that is left off while the cover is open (a bascinet's shell over the face, 2 = hole)
  // (O17: a list of cuts — the bascinet's lower side ends, painted with the face they lay on, showed as skin squares)
  if (hole) for (let t = 0; t < nt; t++) if (!take[t] && [].concat(hole).some(c => inCut(c, t))) take[t] = 2;
  const pick = want => { const out = []; for (let t = 0; t < nt; t++) if (take[t] === want) out.push(idx[3 * t], idx[3 * t + 1], idx[3 * t + 2]); return out; };
  const made = n => { const g = geo.clone(); g.setIndex(n); g.computeBoundingSphere(); return g; };
  const r = take.some(x => x === 1) ? { rest: made(pick(0)), cover: made(pick(1)), hole: take.some(x => x === 2) ? made(pick(2)) : null } : null;
  _coverSplit.set(key, r);
  return r;
}
/** Split the cover off a freshly cloned head prop; returns { set(open) } or null. */
function makeCover(inner, spec) {
  if (!spec || spec.kind === 'fixed' || !spec.part || !spec.open) return null;
  const meshes = []; inner.traverse(m => { if (m.isMesh) meshes.push(m); });
  const parts = [];
  for (const m of meshes) {
    const s = splitCover(m.geometry, spec.part, spec.hole || null); if (!s) continue;
    m.geometry = s.rest;
    let hm = null;
    if (s.hole) { hm = new THREE.Mesh(s.hole, m.material); hm.frustumCulled = false; hm.name = 'face_cover_hole'; m.add(hm); }
    const hinge = new THREE.Vector3(...(spec.open.hinge || [0, 0, 0]));
    const pivot = new THREE.Group(); pivot.name = 'face_cover';
    const cm = new THREE.Mesh(s.cover, m.material); cm.frustumCulled = false; cm.name = 'face_cover_mesh';
    pivot.add(cm); m.add(pivot);
    parts.push({ pivot, cm, hinge, hm });
  }
  if (!parts.length) return null;
  const o = spec.open;
  return {
    kind: spec.kind,
    set(open) {
      for (const { pivot, cm, hinge, hm } of parts) {
        cm.visible = !(open && o.hide);
        if (hm) hm.visible = !open;
        pivot.position.set(0, 0, 0); pivot.rotation.set(0, 0, 0); pivot.scale.set(1, 1, 1); cm.position.set(0, 0, 0);
        if (!open || o.hide) continue;
        cm.position.copy(hinge).negate();
        pivot.position.copy(hinge);
        if (o.move) pivot.position.add(new THREE.Vector3(...o.move));
        if (o.turn) pivot.rotation.x = o.turn * DEG;
        const g = o.grow ?? 1, sc = o.scale || [1, 1, 1];
        pivot.scale.set(sc[0] * g, sc[1] * g, sc[2] * g);
      }
    },
  };
}

/** The banner slots (js/brand.js): pieces that can carry a banner, in the order a page lists them. */
export const BANNER_SLOTS = ['offhand', 'back', 'tabard', 'chest'];
/** The prop files an item wears (its brand-area keys): props.json ids, or held_<fal id> for a rebuilt fal item. */
export function itemPropKeys(D, id) {
  const it = D.items.items[id]; if (!it) return [];
  if (it.fal) { const f = D.fal.items[it.fal]; const m = f && /([^/]+).glb$/.exec(f.file); return m ? [m[1]] : []; }
  return [].concat(it.attach || []);
}
/** Can this item show a banner? (a branded area on one of its props, or a chest crest) */
export function isBrandable(D, id) {
  return !!(D.brands?.chest?.[id] || itemPropKeys(D, id).some(k => D.brands?.props?.[k]));
}

/** Tabard item ids for every fal weapon/shield ('fal:<id>'), for games mapping their items onto Tabard. */
export async function falItems() {
  const D = await loadTabardData();
  return Object.entries(D.items.items).filter(([, it]) => it.fal).map(([id, it]) => ({ id, slot: it.slot, name: it.name, fal: it.fal }));
}

function glb(path) {   // a path inside tabard/, or a full URL (fal weapons)
  if (!glbs.has(path)) glbs.set(path, loader.loadAsync(/^[a-z]+:/.test(path) ? path : at(path)));
  return glbs.get(path);
}

function image(path) {
  if (!images.has(path)) images.set(path, new Promise((ok, fail) => {
    const im = new Image(); im.decoding = 'async';
    im.onload = () => ok(im); im.onerror = () => fail(new Error('missing ' + path)); im.src = at(path);
  }));
  return images.get(path);
}

/** The library clips, cleaned once: rotations for every bone, the pelvis position re-based per body later. */
async function anims() {
  if (!ANIMS) ANIMS = glb('models/anims.glb').then(g => {
    let pelvisRest = null;
    g.scene.traverse(o => { if (o.isBone && o.name === 'pelvis') pelvisRest = o.position.clone(); });
    const clips = g.animations.map(c => {
      const tracks = c.tracks.filter(t => t.name.endsWith('.quaternion') || t.name === 'pelvis.position');
      return new THREE.AnimationClip(c.name, c.duration, tracks);
    });
    return { clips, pelvisRest };
  });
  return ANIMS;
}

/** Clip names a page can offer (friendly label -> library clip). */
export const CLIPS = {
  idle: 'Idle_Loop', walk: 'Walk_Loop', run: 'Jog_Fwd_Loop', sprint: 'Sprint_Loop', attack: 'Sword_Attack',
  ready: 'Sword_Idle', cast: 'Spell_Simple_Shoot', channel: 'Spell_Simple_Idle_Loop', punch: 'Punch_Cross',
  hit: 'Hit_Chest', death: 'Death01', talk: 'Idle_Talking_Loop', sit: 'Sitting_Idle_Loop', dance: 'Dance_Loop',
  jump: 'Jump_Loop', roll: 'Roll', interact: 'Interact', formal: 'Walk_Formal_Loop', crouch: 'Crouch_Idle_Loop',
};
export const CLIP_NAMES = {
  idle: 'Idle', walk: 'Walk', run: 'Run', sprint: 'Sprint', attack: 'Sword swing', ready: 'Sword ready', cast: 'Cast',
  channel: 'Channel', punch: 'Punch', hit: 'Get hit', death: 'Death', talk: 'Talk', sit: 'Sit', dance: 'Dance',
  jump: 'Jump', roll: 'Roll', interact: 'Use', formal: 'Stroll', crouch: 'Crouch',
};

// ---- skin colour. A body has ONE painted skin; every outfit painting was made by editing that skin painting, so where
// an outfit pixel still matches the skin painting at the same spot, it IS bare skin (face, neck, arms, a sleeveless
// top). Those pixels — and only those — take the wanted tone: each channel scaled by wanted / PAINTED_SKIN, so all the
// painted light, shade and blush stay (a light/colour split measured from the torso turned faces green-pale). Fades out over a small colour difference so cloth edges don't get a hard rim.
const skinCache = new Map();
// A finished body paint (skin + painted gear, recoloured) per body + outfit + skin tone: villagers dressed alike share it
// instead of each reading its canvas back and recolouring a million pixels (seconds of stall walking into a town).
const THROAT = new Map();   // O17: body -> throat map (js/throat.js), set when a body loads
const paintCache = new Map(), PAINT_MAX = 4;     // 4 MB each at 1024²: a few, for the outfits a town repeats most
/** The skin painting's pixels and its average tone (bare torso box), measured once per body. */
export async function skinInfo(body, img) {
  if (!skinCache.has(body)) skinCache.set(body, (async () => {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const data = x.getImageData(0, 0, c.width, c.height).data;
    const D = await loadTabardData(), [rx, ry, rw, rh] = D.regions.regions.torso_upper.rect, k = c.width / D.regions.size;
    let r = 0, g = 0, b = 0, n = 0;
    for (let y = Math.round(ry * k); y < (ry + rh) * k; y += 3) for (let xx = Math.round(rx * k); xx < (rx + rw) * k; xx += 3) {
      const i = (y * c.width + xx) * 4; if (data[i + 3] < 200) continue; r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
    }
    return { data, tone: hexRgb(PAINTED_SKIN), measured: [r / n, g / n, b / n] };
  })());
  return skinCache.get(body);
}
/** The tone the skin paintings were painted in (= the games' 'Warm'): that look leaves them as painted. */
export const PAINTED_SKIN = '#e7b48f';
const hexRgb = h => { const n = parseInt(String(h).replace('#', ''), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/**
 * Recolour skin pixels of `px` (RGBA, same size as `skin`) from the painted tone to `hex`. Returns false when nothing
 * changes. `skin` null = every pixel is skin (the face layer's own base). Used by face.js for its texture too.
 */
export function tintSkin(px, skin, tone, hex, tol = 34) {
  const t = hexRgb(hex), f = [t[0] / tone[0], t[1] / tone[1], t[2] / tone[2]];
  if (Math.abs(f[0] - 1) + Math.abs(f[1] - 1) + Math.abs(f[2] - 1) < 0.03) return false;
  for (let i = 0; i < px.length; i += 4) {
    let w = 1;
    if (skin) {
      const d = Math.abs(px[i] - skin[i]) + Math.abs(px[i + 1] - skin[i + 1]) + Math.abs(px[i + 2] - skin[i + 2]); if (d >= tol) continue;
      w = d < tol * 0.5 ? 1 : 2 - (2 * d) / tol;
      // the skin painting itself also holds the plain under-clothes (cream shirt, linen shorts): real skin is warm
      // (red well above blue) and not near-black; greyish cloth is not, so it keeps its colour (2026-11-23)
      const r = skin[i], gg = skin[i + 1], b = skin[i + 2], warm = (r - b) / Math.max(1, r);
      w *= Math.max(0, Math.min(1, (warm - 0.22) / 0.08)) * Math.max(0, Math.min(1, (r - 70) / 30)) * (r >= gg ? 1 : 0);
      if (w <= 0) continue;
    }
    for (let c = 0; c < 3; c++) {
      const v = px[i + c]; let o = v * f[c];
      if (o > 215) o = 215 + (o - 215) / (1 + (o - 215) / 40);        // soft top: lit spots stay painted, never white
      px[i + c] = v + (o - v) * w;
    }
  }
  return true;
}

const _q = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _v = new THREE.Vector3(), _id = new THREE.Quaternion();
let O18_SEQ = 0;   // O18b: each character's stacking frames are staggered by its build order
const O18_BUDGET = { t: 0, n: 0 };   // O18b: solves this frame by people past 5 m (one shared)


/** A copy of a weapon's geometry with everything more than y0 up the weapon (file Y) shrunk by k toward y0: the shaft
 *  and head get smaller, the handle in the fist keeps its size (items.json shrinkAbove; owner 2026-11-23, the mace). */
const _shrunk = new Map();
function shrinkAbove(geo, y0, k) {
  const key = `${geo.uuid}|${y0.toFixed(3)}|${k}`;
  if (!_shrunk.has(key)) {
    const g = geo.clone(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i); if (y <= y0) continue;
      const t = Math.min(1, (y - y0) / 0.04), r = 1 + (k - 1) * t * t * (3 - 2 * t);   // thickness eases in over 4 cm
      p.setXYZ(i, p.getX(i) * r, y0 + (y - y0) * k, p.getZ(i) * r);
    }
    p.needsUpdate = true; g.computeBoundingBox(); g.computeBoundingSphere(); _shrunk.set(key, g);
  }
  return _shrunk.get(key);
}

// Clips where a staff / two-hander is simply carried (the holding pose applies); swings, casts, falls keep the clip's own arm.
const HOLD_CLIPS = /^(tbx_walk|Idle_Loop|Walk_Loop|Jog_Fwd_Loop|Sprint_Loop|Idle_Talking_Loop|Walk_Formal_Loop|Crouch_Idle_Loop|Crouch_Fwd_Loop)$/;
// Legs a tabard flap keeps clear of: [from bone, to bone, radius there, radius at the end]
const FLAP_LEGS = [['thigh_l', 'calf_l', 0.085, 0.06], ['calf_l', 'foot_l', 0.055, 0.04], ['thigh_r', 'calf_r', 0.085, 0.06], ['calf_r', 'foot_r', 0.055, 0.04]];

// ---- memory (owner 2026-11-30: the crowd test ran 24 characters at 60 fps on an iPhone 16 Pro, but 48 crashed the tab —
// "Can't open this page", iOS's out-of-memory kill). Each character used to keep two 1024² drawing canvases alive (body
// paint + face, 4 MB each, and iOS caps ALL canvas memory near 384 MB) plus a 4 MB skin-tinted face copy, on top of
// two 1024² textures on the graphics card. Now, once a paint is finished, its picture is handed to the texture as an
// ImageBitmap and the canvas is shrunk to 1×1 (a repaint wakes it), and on phones the textures go up at 512² (a quarter
// of the graphics memory — no visible loss at phone size). createTabard({ texSize: 1024 }) forces full size;
// { keepCanvas: true } keeps the live canvas (the dressing room shows it).
const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches && typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 820;
const wake = (cv, size) => { if (cv.width !== size) { cv.width = cv.height = size; } };
/** Hand a finished canvas to its texture as a (possibly smaller) ImageBitmap, then free the canvas. */
async function settle(cv, tex, size, isCurrent) {
  let src = cv;
  if (size < cv.width) {
    src = document.createElement('canvas'); src.width = src.height = size;
    const g = src.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(cv, 0, 0, size, size);
  }
  let img = src;
  if (typeof createImageBitmap === 'function') {
    try { img = await createImageBitmap(src, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { img = src; }
  }
  if (!isCurrent()) { if (img !== src) img.close?.(); return; }
  const old = tex.image;
  tex.image = img; tex.needsUpdate = true;
  if (old && old !== cv && old !== img && old !== src) { old.close?.(); if (old.width && !old.close) old.width = old.height = 1; }
  if (img !== src && src !== cv) src.width = src.height = 1;
  cv.width = cv.height = 1;                                   // the drawing surface is not needed until the next paint
}

// ---- shared textures (2026-12-03, "Tabard fit and memory"): characters dressed alike — same body, skin tone and painted
// gear — show ONE body texture, and the same face look ONE face texture, instead of each composing and uploading its
// own (a town's guards, a faction's soldiers, a crowd of villagers in a few outfits). Counted references: the last
// character to change or leave frees it. The dressing room (keepCanvas) keeps its own live canvas.
// TEXTURE_SHARING.on = false goes back to one texture per character (the crowd test's before / after).
export const TEXTURE_SHARING = { on: true };
const SHARED = new Map();                                       // key → { key, refs, tex, ready }
function sharedTex() { const t = new THREE.Texture(); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return markPainted(t); }
function releaseShared(e) {
  if (!e || --e.refs > 0) return;
  if (SHARED.get(e.key) === e) SHARED.delete(e.key);
  e.ready.catch(() => {}).finally(() => { if (e.refs > 0) return; const im = e.tex.image; e.tex.dispose(); im?.close?.(); });
}
/** How many textures are shared right now and by how many characters (tests and the crowd page read it). */
export function sharedTextureStats() {
  let paints = 0, faces = 0, users = 0;
  for (const e of SHARED.values()) { if (e.key.startsWith('paint|')) paints++; else faces++; users += e.refs; }
  return { paints, faces, users };
}
/** Paint skin + painted gear (+ skin tone) into `g`. isCurrent() false = stop (a newer paint wants the canvas). */
async function composePaint(D, body, S, list, want, pkey, g, isCurrent, res = p => p) {
  const pics = {};
  await Promise.all([...new Set(['skin', ...list.map(([, id]) => D.items.items[id].paint)])].map(async p => { pics[p] = await image(res(`models/${body}/${p}.webp`)); }));
  if (!isCurrent()) return false;                   // a newer equip arrived while pictures loaded
  const hit = paintCache.get(pkey);
  if (hit) { g.putImageData(hit, 0, 0); return true; }
  g.globalCompositeOperation = 'copy'; g.drawImage(pics.skin, 0, 0, S, S);
  g.globalCompositeOperation = 'source-over';
  // boxes (farm wardrobe 2026-12-03): an item may paint other body boxes than its slot's (a sweater its own sleeves down
  // to the wrist, work gloves only the hands, low shoes only the feet under long trousers). Two passes: first every box an
  // item borrows from another slot, then every slot's own boxes — so gauntlets still paint the forearms over a sweater's
  // sleeves, and tall boots the shins over trousers.
  const own = (slot, it) => (it.boxes || D.regions.slots[slot] || []).filter(r => (D.regions.slots[slot] || []).includes(r));
  const borrowed = (slot, it) => (it.boxes || []).filter(r => !(D.regions.slots[slot] || []).includes(r));
  for (const pass of [borrowed, own]) for (const [slot, id] of list) {
    const it = D.items.items[id];
    const boxes = pass(slot, it).map(r => D.regions.regions[r].rect)
      .concat(pass === own ? (it.geosets || []).map(gs => D.regions.geosets[gs].rect) : []);
    for (const [x, y, w, h] of boxes) g.drawImage(pics[it.paint], x, y, w, h, x, y, w, h);
  }
  // O17: a collar painted on the chest carries on up the throat (js/throat.js); window.__tabardO17Off = 1: before
  const tm = !globalThis.__tabardO17Off && list.some(([sl]) => sl === 'chest') ? THROAT.get(body) : null;
  if (want || tm) {                                // skin colour: recolour only the bare-skin pixels (skinTint)
    const sk = await skinInfo(body, pics.skin);
    if (!isCurrent()) return false;
    const im = g.getImageData(0, 0, S, S);
    const same = sk.data.length === im.data.length;
    let dirty = !!(tm && same && paintThroat(im.data, sk.data, S, tm));
    if (want && tintSkin(im.data, sk.data, sk.tone, want)) dirty = true;
    if (dirty) g.putImageData(im, 0, 0);
    if (paintCache.size >= PAINT_MAX) paintCache.delete(paintCache.keys().next().value);
    paintCache.set(pkey, im);
  }
  return true;
}
/** The shared body paint for this outfit (made by the first character that wears it; counted). */
function sharedPaint(D, body, S, OUT, list, want, pkey, res) {
  const key = `paint|${pkey}|${OUT}`;
  let e = SHARED.get(key);
  if (!e) {
    e = { key, refs: 0, tex: sharedTex() };
    e.ready = (async () => {
      const cv = document.createElement('canvas'); cv.width = cv.height = S;
      await composePaint(D, body, S, list, want, pkey, cv.getContext('2d', { willReadFrequently: true }), () => true, res);
      await settle(cv, e.tex, OUT, () => true);
    })();
    SHARED.set(key, e);
  }
  e.refs++;
  return e;
}
/** The face fields face.js paints from (the same look → the same face picture). */
const faceKey = L => JSON.stringify(['skin', 'hair', 'eyes', 'brows', 'extras', 'facialHair', 'paint', 'lips', 'eyePaint', 'age'].map(k => L?.[k] ?? null));   // O16a: + paint, lips, eye paint, age

export async function createTabard({ body = 'male', items = [], clip = 'idle', calm = 0.6, look = null, texSize = 'auto', keepCanvas = false, banner: banner0 = null, bannerOn: bannerOn0 = null, clothDetail = 'low', showHelm = true, showCape = true, faceOpen = false, assetOverrides = null, pace = null, lod = null } = {}) {
  // lod (P2, js/lod.js): far-away people drawn as two meshes — { far, band, fade, minProp, camera? } or a tier name
  // ('low' | 'medium' | 'high' → LOD_TIERS). The game tells the distance each frame (setLodDistance) or passes its camera.
  // Without it nothing changes (Wyrmroad, Fellhost, the dressing room).
  // pace (optional): an async function awaited between the build's heavy steps (clone, face + hair, paint + items) — a
  // game passes "wait for the next frame" so a crowd's bodies are built in small slices, not one long frame each
  // (Oathwild lag reports #261: 100-230 ms per body). Without it the build runs straight through as before.
  const step = pace ? async () => { try { await pace(); } catch { /* a pacing hiccup never breaks a build */ } } : () => null;
  const D = await loadTabardData();
  // assetOverrides (art review page, js/asset-overrides.js): { 'models/props/<id>.glb' | 'models/<body>/<outfit>.webp' |
  // 'models/<body>.glb': url } — those files load from the given URLs; shared paints are kept apart by their tag
  const res = overrideResolver(assetOverrides), ovPaint = overrideTag(assetOverrides, k => k.startsWith(`models/${body}/`));
  const [g, A] = await Promise.all([glb(res(`models/${body}.glb`)), anims()]);
  await step();
  const root = SkeletonUtils.clone(g.scene);
  const group = new THREE.Group(); group.add(root); group.name = 'tabard-' + body;

  // ---- paint layer: one canvas texture for the body and every swap-in piece
  const S = D.regions.size;
  const OUT = texSize === 'auto' ? (PHONE ? Math.min(512, S) : S) : Math.min(S, texSize);   // the size the textures go up at
  // its own canvas only for the dressing room (keepCanvas) or with TEXTURE_SHARING off; otherwise it stays 1×1 and the
  // character shows a shared paint (sharedPaint)
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = keepCanvas ? S : 1;
  let ctx = null;
  const ctxOf = () => ctx || (ctx = canvas.getContext('2d', { willReadFrequently: true }));   // the skin recolour reads it back: keep it in memory
  const tex = new THREE.CanvasTexture(canvas);
  tex.flipY = false; tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; markPainted(tex);
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  const matGeo = new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide });
  const geosets = {}; const bones = {}; let bodyMesh = null, faceMesh = null, bareGeo = null;
  // face layer (tools/blender/tb_face.py): its own mesh over the face with its own texture layout. Its canvas starts as
  // the clean painted face (models/<body>/face.webp); js/face.js draws eyes, brows, beards on top (ctxLayer.faceMesh,
  // .faceCanvas, .faceTex). polygonOffset keeps it drawn over the skin it sits 0.4 mm above.
  const faceCanvas = document.createElement('canvas'); faceCanvas.width = faceCanvas.height = 1024;
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.flipY = false; faceTex.colorSpace = THREE.SRGBColorSpace; faceTex.anisotropy = 4; markPainted(faceTex);
  const matFace = new THREE.MeshLambertMaterial({ map: faceTex, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  root.traverse(o => {
    if (o.isBone) bones[o.name] = o;
    if (o.isSkinnedMesh) {
      o.frustumCulled = false;
      if (o.name.startsWith('geo_')) { o.material = matGeo; geosets[o.name.slice(4)] = o; o.visible = false; }
      else if (o.name === 'face_layer') { o.material = matFace; faceMesh = o; }
      else { o.material = mat; bodyMesh = o; bareGeo = o.geometry; }
    }
  });
  // O17: where the throat takes the worn collar (once per body; js/throat.js)
  if (bodyMesh && !THROAT.has(body)) THROAT.set(body, throatMap(bareGeo, bodyMesh.skeleton.bones.findIndex(b => b.name === 'neck_01'), D.regions));

  // ---- banners (js/banner.js + js/brand.js): heraldry painted only over branded areas — shields, capes, tabards, a crest
  // on some chest armour. setBanner(b) repaints nothing; it swaps a small banner picture and a few shader numbers.
  let banner = normalizeBanner(banner0);
  const bannerOn = Object.fromEntries(BANNER_SLOTS.map(s => [s, bannerOn0 ? [].concat(bannerOn0).includes(s) : true]));
  const brandBy = {};                       // slot -> [brandItem] for the props worn there
  let bodyBrand = null, crestLight = null;  // the chest crest (body material)
  if (bodyMesh && D.brands && Object.keys(D.brands.chest || {}).length) { prepareBody(bodyMesh.geometry, D.regions); bodyBrand = brandMaterial(mat); }
  function crest() {
    if (!bodyBrand) return;
    const id = worn.chest, rec = id && D.brands.chest[id];
    applyBanner(bodyBrand, rec ? crestLayout(id, body, rec) : null, banner, { on: !!rec && bannerOn.chest, light: crestLight });
  }
  function brandProp(slot, key, inner) {
    const rec = D.brands?.props?.[key]; if (!rec) return;
    const L = prepareProp(key, inner, rec);
    const hides = [];
    inner.traverse(m => { if (m.name === 'banner_hide') hides.push(m); });   // raised studs / a ridge (tools/banner_hide.py)
    const hidden = m => { for (let p = m; p && p !== inner; p = p.parent) if (p.name === 'banner_hide') return true; return false; };
    inner.traverse(m => {
      if (!m.isMesh || !m.geometry.attributes.brandP || !m.material.map || hidden(m)) return;
      const e = brandItem(m.material, L, rec);
      (brandBy[slot] ||= []).push(e);
      e.set(banner, bannerOn[slot] !== false);
    });
    if (hides.length) {   // they stand out of a banner: hidden while one shows, back with none
      const e = { set(b, on) { const show = !(on && normalizeBanner(b)); for (const h of hides) h.visible = show; } };
      (brandBy[slot] ||= []).push(e);
      e.set(banner, bannerOn[slot] !== false);
    }
  }
  function setBanner(b, on) {
    banner = normalizeBanner(b);
    if (on) for (const s of BANNER_SLOTS) bannerOn[s] = [].concat(on).includes(s);
    for (const [slot, list] of Object.entries(brandBy)) for (const e of list) e.set(banner, bannerOn[slot] !== false);
    crest();
  }

  // ---- display (F12 2026-12-03): the helmet and the cape can be hidden, and a face cover opened (a visor tipped up, a
  // mask pulled down to the neck), live, without a rebuild — like setBanner. A hidden helmet or cape stays worn (worn,
  // presets and games keep it); only its model is left off: the hair draws as with no hat, a hidden cape runs no cloth.
  const display = { showHelm: showHelm !== false, showCape: showCape !== false, faceOpen: !!faceOpen };
  const shown = slot => !((slot === 'head' && !display.showHelm) || (slot === 'back' && !display.showCape));
  const covers = [];   // { holder, cover } for the worn head prop's face cover (makeCover)
  function applyCovers() { for (let i = covers.length - 1; i >= 0; i--) { if (!covers[i].holder.parent) { covers.splice(i, 1); continue; } covers[i].cover.set(display.faceOpen); } }
  async function setDisplay(d = {}) {
    const was = { ...display };
    for (const k of ['showHelm', 'showCape', 'faceOpen']) if (typeof d[k] === 'boolean') display[k] = d[k];
    const jobs = [];
    const paints = slot => { const it = D.items.items[worn[slot]]; return !!(it && (it.paint || it.geosets || it.hides)); };
    if (was.showHelm !== display.showHelm) { jobs.push(attach('head', worn.head || null)); if (paints('head')) jobs.push(paint()); }
    if (was.showCape !== display.showCape) { jobs.push(attach('back', worn.back || null)); if (paints('back')) jobs.push(paint()); }
    await Promise.all(jobs);
    o18.ver++; applyCovers(); hairRule(); capeRule();   // O15: covers first (the beard is fitted to the item with its cover as it is)
  }

  // ---- animation
  const fingers = Object.values(bones).filter(b => /^(index|middle|ring|pinky|thumb)_0[123]_/.test(b.name));
  // A hand that holds something closes round it (owner G5 2026-12-03, ref g-6 / g-7: the calm posture opened every hand,
  // so a mace handle ran past open fingers instead of through a fist): the library Sword_Idle fist (fingers only; the
  // left hand mirrored, as in anims-extra.js), put on after calm in update() for each hand holding an item (gripHands).
  const FIST = {};
  {
    const c = A.clips.find(x => x.name === 'Sword_Idle');
    for (const tr of c?.tracks || []) {
      const [bn, pr] = tr.name.split('.'); if (pr !== 'quaternion' || !/^(index|middle|ring|pinky|thumb)_0[123]_r$/.test(bn)) continue;
      const q = new THREE.Quaternion().fromArray(tr.values, 0); FIST[bn] = q; FIST[bn.slice(0, -1) + 'l'] = new THREE.Quaternion(q.x, -q.y, -q.z, q.w);
    }
  }
  function gripHands() {   // which hands hold an item now: a held prop's holder hangs on hand_r / hand_l (a shield on lowerarm_l)
    const h = { r: false, l: false };
    for (const slot of ['mainhand', 'offhand']) for (const o of attached[slot] || []) {
      const b = o.parent?.name || ''; if (/^hand_r$/.test(b)) h.r = true; else if (/^(hand_l|lowerarm_l)$/.test(b)) h.l = true;
    }
    return h;
  }
  const mixer = new THREE.AnimationMixer(root);
  const pelvisRest = bones.pelvis.position.clone();
  const clips = new Map();
  function clipFor(name) {
    const lib = CLIPS[name] || name;
    if (!clips.has(lib)) {
      const src = A.clips.find(c => c.name === lib);
      if (!src) return null;
      const c = src.clone();
      for (const t of c.tracks) if (t.name === 'pelvis.position') {
        const v = t.values; // re-base the hip height from the library's mannequin to this body
        for (let i = 0; i < v.length; i += 3) {
          v[i] += pelvisRest.x - A.pelvisRest.x; v[i + 1] += pelvisRest.y - A.pelvisRest.y; v[i + 2] += pelvisRest.z - A.pelvisRest.z;
        }
      }
      clips.set(lib, c);
    }
    return clips.get(lib);
  }
  let current = null, currentName = null;
  function play(name, fade = 0.25) {
    const c = clipFor(name); if (!c) return false;
    const once = /Death|Roll|Attack|Shoot|Hit|Punch|Interact|Jump_Start|Jump_Land|Spell_Simple_Enter|Spell_Simple_Exit/.test(c.name);   // Enter/Exit: a spell's wind-up and follow-through (Oathwild) play once
    blendTo(mixer, mixer.clipAction(c), fade, once);
    current = mixer.clipAction(c); currentName = name; return true;
  }

  // ---- equipment
  const worn = {};             // slot -> item id
  const attached = {};                              // slot -> [Object3D]
  const hangers = [];   // props with place.hang (capes): kept hanging toward the ground
  const cloths = [];    // props with place.cloth: { holder, cloth } (js/cloth.js)
  const riders = [];   // pauldron lames (socket follow): part way between the shoulder and the upper arm (rideAll)
  const flaps = [];     // tabard flaps (place.hang.clear): each swings about its top edge, out of the legs' way (flapAll)
  let holdPole = false; // the main hand holds a staff / spear / two-hander: the holding pose in update()
  let version = 0;
  let paintRef = null;  // the shared body paint this character shows (TEXTURE_SHARING)
  async function paint() {
    const v = ++version;
    const want = (curLook || null)?.skin?.color;
    const list = Object.entries(worn).filter(([sl, id]) => D.items.items[id]?.paint && shown(sl));
    const pkey = `${body}|${S}|${want || ''}|${list.map(([sl, id]) => sl + ':' + id).sort().join(',')}${ovPaint}`;
    const on = new Set(), off = new Set();
    for (const [sl, id] of Object.entries(worn)) { const it = shown(sl) && D.items.items[id]; if (it) { (it.geosets || []).forEach(x => on.add(x)); (it.hides || []).forEach(x => off.add(x)); } }
    const finish = img => {
      if (bodyBrand) {   // the crest's mean light, read from the finished paint
        const rec = D.brands.chest[worn.chest];
        crestLight = rec && img ? fieldLight(img, crestLayout(worn.chest, body, rec), [bodyMesh.geometry]) : null;
        crest();
      }
      for (const [k, m] of Object.entries(geosets)) m.visible = on.has(k) && !off.has(k); hairRule(); hideRule();
      seatBelts();
      if (bodyMesh) { const shod = coversToes(shown('feet') && D.items.items[worn.feet]); bodyMesh.geometry = shod ? bootGeometry(THREE, bodyMesh, bareGeo, body) : bareGeo; }   // O11 boot foot (O12: per body)
    };
    if (keepCanvas || !TEXTURE_SHARING.on) {         // its own paint: the dressing room (live canvas) or sharing switched off
      wake(canvas, S);                               // (freed after the last paint: settle)
      if (!await composePaint(D, body, S, list, want, pkey, ctxOf(), () => v === version, res)) return;
      finish(canvas);
      if (keepCanvas) { if (tex.image !== canvas) tex.image = canvas; tex.needsUpdate = true; return null; }
      if (mat.map !== tex) { mat.map = matGeo.map = tex; releaseShared(paintRef); paintRef = null; }
      return settle(canvas, tex, OUT, () => v === version);   // (createTabard resolves once settled)
    }
    const e = sharedPaint(D, body, S, OUT, list, want, pkey, res);
    try { await e.ready; } catch (err) { releaseShared(e); throw err; }
    if (v !== version) { releaseShared(e); return; }   // a newer equip arrived meanwhile
    const old = paintRef; paintRef = e; mat.map = matGeo.map = e.tex; releaseShared(old);
    finish(e.tex.image);
  }

  // O11: every belt (a prop on the waist anchor, whatever slot wears it) on the waistline the worn clothes paint (js/waist-seat.js)
  function seatBelts() { const st = beltSeat(D, body, worn); for (const l of Object.values(attached)) for (const h of l) if (h.userData.socket) seatHolder(THREE, h, st); }
  const attachTurn = {};   // the latest attach per slot wins (a quick hide / show while a model loads)
  async function attach(slot, id) {
    const turn = attachTurn[slot] = (attachTurn[slot] || 0) + 1;
    for (const o of attached[slot] || []) {
      o.parent?.remove(o); for (let i = hangers.length - 1; i >= 0; i--) if (hangers[i].holder === o) hangers.splice(i, 1);
      for (let i = cloths.length - 1; i >= 0; i--) if (cloths[i].holder === o) { cloths[i].cloth.dispose(); cloths.splice(i, 1); }
    }
    delete attached[slot]; delete brandBy[slot]; o18.ver++;   // O18b: the outfit changed: plan again
    if (slot === 'mainhand') holdPole = false;
    for (let i = flaps.length - 1; i >= 0; i--) if (!flaps[i].holder.parent) flaps.splice(i, 1);
    const it = id && shown(slot) && D.items.items[id];   // a hidden helmet / cape: nothing attached (and no cloth)
    if (!it?.attach && !it?.fal) { if (slot === 'head') hairRule(); if (slot === 'back') { capeRule(); if (sheathed) for (const h of attached.mainhand || []) if (h.userData.held) { drawOne(h); stowOne(h, 'mainhand'); } } return; }
    const fi = it.fal && D.fal.items[it.fal];
    if (it.fal && !fi) { console.warn('Tabard: no fal item', it.fal); return; }
    // one item may wear several props (the full tabard: chest panels + belt flaps): each is loaded and seated the same way
    const pids = fi ? [null] : [].concat(it.attach);
    const models = await Promise.all(pids.map(pid => glb(fi ? new URL(fi.file, FAL).href : res(`models/props/${pid}.glb`))
      .catch(() => { console.warn('Tabard: no model for', pid || it.fal); return null; })));
    if (worn[slot] !== id || !shown(slot) || attachTurn[slot] !== turn) return;   // changed again (or hidden) while loading
    const list = [];
    for (const [pi, pid] of pids.entries()) {
      const pg = models[pi]; if (!pg) continue;
      const pr = pid ? D.props[pid] : null;
      // fal one-handers (maces, axes) are made with their origin high on the handle: 10–17 cm of handle below the fist
      // lay along the forearm like a sleeve (2026-11-23 QA). When less than 30% of the weapon is below the grip, slide it
      // down so about 6 cm stays below the fist (capped at 10 cm). Staffs, spears and bows (held mid-shaft) are left as
      // they are. Measured from the file itself, so new fal weapons get it too; an item may set gripShift (metres).
      let shift = 0, pole = it.hold === 'pole';
      if (fi && fi.grip === 'palm_r') {
        const bb = new THREE.Box3().setFromObject(pg.scene);       // file is Y-up: Y = along the weapon
        const below = -bb.min.y, len = bb.max.y - bb.min.y;
        if (it.gripShift != null || fi.gripShift != null) shift = it.gripShift ?? fi.gripShift;
        else if (below > 0.07 && below / len < 0.3) shift = Math.min(0.1, below - 0.06);
        // staffs, spears, greatswords and great axes: long, or held well up the shaft (owner 2026-11-23: they lay along
        // the upper arm) — the pole grip and the holding pose (update), unless the item says otherwise
        if (it.hold == null && (len >= 1.2 || below / len >= 0.3)) pole = true;
      }
      let socks = fi ? D.sockets[body]?._grips?.[pole && fi.grip === 'palm_r' && D.sockets[body]?._grips?.pole_r ? 'pole_r' : fi.grip]
        : D.sockets[body]?.[pid];
      if (!socks) continue;
      if (it.offOf) { socks = offhandSockets(socks, pg.scene); pole = false; }   // P1a: the right-hand grip mirrored into the left fist
      if (slot === 'mainhand') holdPole = pole;
      for (const s of socks) {
        const bone = bones[s.bone]; if (!bone) continue;
        // socket: the prop's place in the bone's own frame (tools/blender/tb_prop.py "sockets"; bone frames are the same
        // in Blender and here). The prop file itself is Y-up, so it turns +90° about X back into its modelled frame.
        const holder = new THREE.Group(); holder.name = `${pid || 'fal:' + it.fal}@${s.bone}`;
        holder.matrixAutoUpdate = false; holder.matrix.fromArray(s.matrix);
        if (pr?.place?.anchor === 'waist') holder.userData.socket = holder.matrix.clone();   // O11: seatBelts() raises it to the painted waistline
        const inner = pg.scene.clone(true); inner.position.z = shift;   // up the weapon: its pommel end comes to the fist
        // a socket may carry one named node of the model (pauldron lames ride the upper arm: s.node = 'lames', 2026-12-03);
        // the sockets without one keep the rest
        const own = s.node, theirs = socks.filter(x => x.node).map(x => x.node);
        if (own || theirs.length) for (const c of [...inner.children]) if (own ? c.name !== own : theirs.includes(c.name)) inner.remove(c);
        // turn: about the item's own long axis first (the bow: string toward the archer), then the file's Y-up undone
        // fal bows (left-hand grip) come with the string on the file's +X: unturned, the string faced away from the
        // archer and the wood curved back at him (owner 2026-11-23 "the bow is held backwards") — half a turn by default
        inner.rotation.set(Math.PI / 2, (it.turn ?? (fi?.grip === 'palm_l' ? 180 : 0)) * DEG, 0);
        const sc = (pr || D.props[itemPropKeys(D, id)[0]])?.place?.scale;   // a held piece drawn bigger about its grip (lanterns, tomes: 2026-12-03;
        if (sc) inner.scale.setScalar(sc);                                     // a rebuilt fal item reads its Tabard prop row)
        if (it.only) {   // wear only the named parts (a tabard's front flap without the back one)
          const drop = []; inner.traverse(o => { if (o !== inner && o.name && /^(front|back)$/.test(o.name) && !it.only.includes(o.name)) drop.push(o); });
          for (const o of drop) o.parent.remove(o);
        }
        const nape = slot === 'head' && pid ? napeRoom(body, pid) : 0, crown = slot === 'head' && pid && !String(globalThis.__tabardO12Off || '').includes('crown') ? crownRoom(body, pid) : 0;
        const headMeshes = nape || crown ? (() => { const ms = []; inner.traverse(o => { if (o.isMesh) ms.push(o); }); return ms; })() : null, napeAt = nape ? napeFrame(headMeshes) : null;
        inner.traverse(m => { if (m.isMesh) {
          m.frustumCulled = false;
          if (nape) m.geometry = napeFlare(m.geometry, nape, napeAt);   // O10: the nape's room at the item's lower back (js/hat-nape.js)
          if (crown) m.geometry = crownLift(m.geometry, crown, headMeshes);   // O12: room at the crown
          const src = m.material;
          // fal files may keep their painting in the emissive slot (Rodin) and have no cut-out parts
          m.material = fi ? new THREE.MeshLambertMaterial({ map: src.map || src.emissiveMap || null, color: (src.map || src.emissiveMap) ? 0xffffff : src.color, side: THREE.DoubleSide })
            : new THREE.MeshLambertMaterial({ map: src.map, alphaTest: 0.5, side: THREE.DoubleSide });
          if (m.material.map) { m.material.map.colorSpace = THREE.SRGBColorSpace; markPainted(m.material.map); }
          if (!fi && pr?.glow) glowMaterial(m.material, pr.glow);   // O7: the endgame sets' stones shine
          if (pr?.livery) m.userData.livery = true;   // R9 (2026-12-18): this piece carries the wearer's side colour in games (Fellhost's baked tiers)
          if (it.shrinkAbove) m.geometry = shrinkAbove(m.geometry, -shift + it.shrinkAbove.from, it.shrinkAbove.k);
        } });
        brandProp(slot, pid || itemPropKeys(D, id)[0], inner);   // before cloth / flaps reseat the meshes (brand.js)
        if (slot === 'head') { const cv = makeCover(inner, it.face?.part ? it.face : pr?.face); if (cv) { covers.push({ holder, cover: cv }); cv.set(display.faceOpen); } }
        const hang = pr?.place?.hang, clothOpts = pr?.place?.cloth;
        if (clothOpts) {   // real cloth (js/cloth.js): a coarse grid over the sheet, top edge sewn to the holder
          const { createCloth, O19_CLOTH } = await import('./cloth.js'); O19_CLOTH.exit ||= exitAlong;   // O19: rays out of the gear under a cape
          const base = clothOpts === true ? {} : clothOpts;
          // tabard flaps: each flap ('front' / 'back' node) is its own sheet — one grid over both would average a front
          // and a back flap into one sheet through the legs. Own holder each, facing its own way.
          const parts = []; inner.traverse(o => { if (o !== inner && /^(front|back)$/.test(o.name)) parts.push(o); });
          if (!parts.length) {
            holder.add(inner); bone.add(holder); list.push(holder);
            cloths.push({ holder, opts: base, cloth: createCloth({ holder, bodyMesh, bones, opts: base, detail: clothDetail }) });
          } else for (const p of parts) {
            const h = new THREE.Group(); h.name = `${holder.name}:${p.name}`; h.matrixAutoUpdate = false; h.matrix.copy(holder.matrix);
            const w = new THREE.Group(); w.position.copy(inner.position); w.rotation.copy(inner.rotation);
            p.parent.remove(p); w.add(p); h.add(w); bone.add(h); list.push(h);
            const op = { ...base, out: p.name === 'front' ? [0, -1, 0] : [0, 1, 0] };
            cloths.push({ holder: h, opts: op, cloth: createCloth({ holder: h, bodyMesh, bones, opts: op, detail: clothDetail }) });
          }
          continue;
        }
        if (s.follow != null && s.from && bones[s.from.bone]) riders.push({ holder, bone, from: bones[s.from.bone], Mc: new THREE.Matrix4().fromArray(s.from.matrix), Du: holder.matrix.clone(), k: s.follow });
        if (hang?.clear) flapHang(holder, inner, hang);   // tabard flaps: each swings out of the legs' way (flapAll)
        else if (hang) {   // hangs from its top edge: a swing group turns it about its own side-to-side axis each frame (update)
          const swing = new THREE.Group(); swing.add(inner); holder.add(swing);
          hangers.push({ holder, swing, min: hang.min * DEG, max: hang.max * DEG });
        } else holder.add(inner);
        bone.add(holder); list.push(holder);
        if (slot === 'head' && pid && bodyMesh && !String(globalThis.__tabardO12Off || '').includes('neck')) drapeOn(holder, bone, pid, covers.at(-1));   // O12: the lower part draped over the shoulders
      }
    }
    if (slot === 'mainhand' && !list.length) holdPole = false;
    attached[slot] = list; o18.ver++; hairRule(); hideRule(); capeRule(); seatBelts();
    if (slot === 'back' && sheathed) for (const h of attached.mainhand || []) if (h.userData.held) { drawOne(h); stowOne(h, 'mainhand'); }   // O18: re-seated over / off the cape
    if (sheathed && (slot === 'mainhand' || (slot === 'offhand' && !isShieldItem(id)))) for (const h of list) stowOne(h, slot);   // #214: a weapon put on while sheathed goes to its sheath
  }

  // O12: a head item's lower part draped over the shoulders (js/hat-nape.js drapeHem: the body's baked clip envelope),
  // measured with its face cover closed; per mesh, from its place on the Head bone
  function drapeOn(holder, bone, pid, cov) {
    const E = envelopeOf(body); if (!E || bone.name !== 'Head') return;
    const reopen = cov && cov.holder === holder && display.faceOpen; if (reopen) cov.cover.set(false);
    holder.updateMatrixWorld(true);
    const boneInv = bone.matrixWorld.clone().invert(), extra = hemMargin(body, pid);
    holder.traverse(m => { if (m.isMesh) m.geometry = drapeHem(m.geometry, boneInv.clone().multiply(m.matrixWorld), E, extra, body); });
    if (reopen) cov.cover.set(true);
  }

  // ---- P1a: a one-handed weapon in the off hand. Its right-hand socket S (in hand_r's frame) mirrored into hand_l:
  //   L = Bl⁻¹ · Mx · Br · S · F · Rc
  // Br / Bl = the hands' REST frames (mirror images of each other, so the handle sits in the left fist exactly as in the
  // right one — the left fist is the right fist mirrored), Mx = the left-right mirror, F = a flip of the item's own
  // thickness axis (the blade, the axe's bit and the handle are the mirror image of the right hand's; the model itself is
  // not turned inside out), Rc = a turn about the grip point (the fist's middle, so the handle stays in the fist) that
  // makes the weapon stand as the mirror image of the right hand's in the library idle — the idle holds the left wrist
  // turned differently from the right, and a plain mirror laid the left blade across the chest. data/grip-fit.json
  // `<body>.offhand` (tests/qa-grip.mjs --fit) then moves the grip to the middle of the left fist.
  let offRig = null;
  function handFrames(pose) {
    const keep = new Map();
    for (const b of Object.values(bones)) keep.set(b, b.quaternion.clone());
    if (pose) for (const tr of pose.tracks) { const [bn, pr] = tr.name.split('.'); if (pr === 'quaternion' && bones[bn]) bones[bn].quaternion.fromArray(tr.values, 0).normalize(); }
    else bodyMesh.skeleton.pose();
    group.updateMatrixWorld(true);
    const G = group.matrixWorld.clone().invert(), out = { r: G.clone().multiply(bones.hand_r.matrixWorld), l: G.clone().multiply(bones.hand_l.matrixWorld) };
    for (const [b, q] of keep) b.quaternion.copy(q);
    group.updateMatrixWorld(true);
    return out;
  }
  function offhandSockets(socks, scene) {
    if (!offRig) {
      const mx = new THREE.Matrix4().makeScale(-1, 1, 1);
      offRig = { mx, rest: handFrames(null), idle: handFrames(A.clips.find(c => c.name === 'Idle_Loop')) };
    }
    const bb = new THREE.Box3().setFromObject(scene), sz = bb.getSize(new THREE.Vector3());   // file Y-up: X = holder X, Z = holder -Y
    const F = sz.x <= sz.z ? new THREE.Matrix4().makeScale(-1, 1, 1) : new THREE.Matrix4().makeScale(1, -1, 1);
    const fit = D.gripFit?.[body]?.offhand, T = fit ? new THREE.Matrix4().makeTranslation(fit[0], fit[1], 0) : null;
    const mirrorIn = (H, S) => H.l.clone().invert().multiply(offRig.mx).multiply(H.r).multiply(S).multiply(F);
    return socks.filter(s => s.bone === 'hand_r').map(s => {
      const S = new THREE.Matrix4().fromArray(s.matrix);
      const m = mirrorIn(offRig.rest, S), want = mirrorIn(offRig.idle, S);
      const q = new THREE.Quaternion().setFromRotationMatrix(m.clone().invert().multiply(want).extractRotation(new THREE.Matrix4().copy(m.clone().invert().multiply(want))));
      m.multiply(new THREE.Matrix4().makeRotationFromQuaternion(q));
      if (T) m.multiply(T);
      return { bone: 'hand_l', matrix: m.toArray() };
    });
  }

  // Capes slide over worn shoulder guards (capes 2026-12-03): each pauldron holder becomes a sphere collider for the
  // cloth: a sphere at the middle of its model's box (in the holder's frame), radius 0.9 × the mean half size — the box's
  // own bounding sphere (0.2 m) swallowed the cape's top and bunched it on the shoulders.
  const pSphere = new WeakMap(), _ps = new THREE.Vector3(), _pk = new THREE.Vector3();
  function shoulderSpheres() {
    const out = [];
    for (const h of attached.shoulders || []) {
      if (h.name.includes('@upperarm')) continue;      // pauldron lames on the arm: the dome's sphere covers them
      let sp = pSphere.get(h);
      if (!sp) {
        h.updateWorldMatrix(true, true); const inv = h.matrixWorld.clone().invert(), box = new THREE.Box3();
        h.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))); } });
        if (box.isEmpty()) continue;
        const sz = box.getSize(_pk); sp = { c: box.getCenter(new THREE.Vector3()), r: 0.9 * (sz.x + sz.y + sz.z) / 6 }; pSphere.set(h, sp);
      }
      _ps.copy(sp.c).applyMatrix4(h.matrixWorld);
      out.push({ a: [_ps.x, _ps.y, _ps.z], r: sp.r * h.matrixWorld.getMaxScaleOnAxis(), o18: true });   // o18: beard strands keep out of it too
    }
    return out;
  }

  // O18 (combo sweep, 2026-12-07; js/worn-fit.js, tests/qa-combos.mjs): the RIGID pieces worn together with the swinging
  // layers, as simple shapes, every frame — a quiver or a weapon sheathed on the back (a capsule), the scarf, a cloak's
  // rigid cowl / lowered hood and the shoulder guards (spheres). The cape cloth keeps out of the gear and the scarf, and
  // its sewn-on top rides over shoulder guards (a mantle crumpled through them); the hair, beard and hair extras keep out
  // of all of them. Then rigid stacking: a head item is pushed out of the shoulder guards, the scarf and a cowl under it,
  // the scarf out of the shoulder guards (a hood's drape, a coif, a helm's tail or a hat's brim was cut by them).
  const o18 = { cloth: [], hair: [], stacks: new Map(), line: [], ver: 0 };
  const LINE = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head'];
  const hasRigid = h => { let r = false; h.traverse(o => { if (o.name === 'rigid') r = true; }); return r; };
  function o18Shapes() {
    for (const k of ['cloth', 'hair']) o18[k].length = 0;
    if (o18Off()) return o18;
    // the hair's shapes only while it swings at full rate (hair.js SWING.near, 6 m); past that it keeps the body's own
    // colliders, as before O18 (a crowd paid ~5 µs a person a frame for shapes it barely used)
    const swings = !!layers.hair?._dyn?.() && lodDist <= 6;
    const capeOn = cloths.length && !o19Off() ? o19Cloth() : false;   // O19: the cape rides over the shoulder guards
    if (cloths.length) s5Straps(o18.cloth);   // S5: back gear straps the cape down (every distance: the cloth runs wherever it does)
    if (!swings) { if (cloths.length && !capeOn) o18.cloth.push(...shoulderSpheres()); return o18; }
    const sh = shoulderSpheres(), gear = [], neck = [], cowl = [], pads = [];
    for (const slot of ['mainhand', 'offhand']) for (const h of attached[slot] || []) if (/^(spine|pelvis)/.test(h.parent?.name || '')) {
      const n0 = gear.length; placeShapes(h, fitShapes(h, 'auto', { k: 3 }), gear);
      for (let i = n0; i < gear.length; i++) {   // one-sided: the cape and hair stay on the body's side of it (cloth.js collide)
        const c = gear[i], b = bones.spine_02 || bones.spine_01; b.getWorldPosition(_v);
        const mx = c.b ? (c.a[0] + c.b[0]) / 2 : c.a[0], my = c.b ? (c.a[1] + c.b[1]) / 2 : c.a[1], mz = c.b ? (c.a[2] + c.b[2]) / 2 : c.a[2];
        const ux = _v.x - mx, uz = _v.z - mz, l = Math.hypot(ux, uz) || 1; c.under ||= [0, 0, 0]; c.under[0] = ux / l; c.under[1] = 0; c.under[2] = uz / l; void my;
      }
    }
    for (const h of attached.neck || []) placeShapes(h, fitShapes(h, 'spheres', { k: 8, shrink: 0.9 }), neck);
    for (const h of attached.back || []) if (hasRigid(h)) placeShapes(h, fitShapes(h, 'spheres', { k: 4 }), cowl);
    for (const h of attached.shoulders || []) if (!h.name.includes('@upperarm')) placeShapes(h, fitShapes(h, 'spheres', { k: 1 }), pads);
    // the cape keeps exactly the colliders it was tuned on: giving it the back gear (two- or one-sided) or the scarf, or
    // pushing its sewn-on edge off the guards, made it worse in the sweep (pressed into the back and the helm, stretched)
    if (!capeOn) o18.cloth.push(...sh);
    if (swings) o18.hair.push(...pads, ...gear, ...neck, ...cowl);
    return o18;
  }
  // S5 (2026-12-11, back gear over capes; WORKFLOW §2ak): a quiver or a weapon on the back was seated where it sits on a
  // bare back, and the cape knew nothing of it — at rest it hung THROUGH the gear (every cloth rule tried in O18 / O19 then
  // fought that: kept under the gear the cape was pressed into the back, kept over it the cape wrapped and stretched). The
  // cause was the seat. Now, once per outfit (and when a weapon is sheathed or drawn), each piece is SEATED over the cape
  // as it hangs: the sheet settled against the body in the skeleton's rest pose (js/cloth.js hang(); the same seat
  // whatever the pose at that moment), its sewn-on top and a hood's rigid cowl count too; the piece is moved straight out
  // from the back until its strip (js/worn-fit.js fitSlab: slice by slice, so a crossguard or a quiver's lean count where
  // they are) clears all of them by seatM (at most seatMax). stowOne also lays flat pieces flat, keeps a long piece's low
  // end above the hips and puts a crossbow on the back. The STRAP (the gear holding the cape down when it swings out,
  // cloth.js collide `slab`) is a knob, off: it cut the whirl attack's crossings but pressed the cape into the body and
  // the hair (WORKFLOW §2ak). Knobs S5_TUNE; window.__tabardS5Off = 1 = before.
  const s5 = { ver: -1, pending: 0, fw: [0, 0, 1] };
  const _s5a = new THREE.Vector3(), _s5b = new THREE.Vector3(), _s5m = new THREE.Matrix4(), _s5q = new THREE.Quaternion();
  const backGear = () => { const l = []; for (const slot of ['mainhand', 'offhand']) for (const h of attached[slot] || []) if (/^(spine|pelvis)/.test(h.parent?.name || '')) l.push(h); return l; };
  const capeCloth = () => cloths.find(c => (attached.back || []).includes(c.holder));
  function s5Forward() { root.getWorldQuaternion(_s5q); _s5a.set(0, 0, 1).applyQuaternion(_s5q); s5.fw[0] = _s5a.x; s5.fw[1] = _s5a.y; s5.fw[2] = _s5a.z; return s5.fw; }
  /** a holder's slab (fitted at its seat) placed in the world this frame, as a cloth.js strap collider */
  function s5Place(h, sl, c) {
    const M = h.matrixWorld, sc = M.getMaxScaleOnAxis();
    _s5a.copy(sl.a).applyMatrix4(M); c.a[0] = _s5a.x; c.a[1] = _s5a.y; c.a[2] = _s5a.z;
    _s5a.copy(sl.d).transformDirection(M); c.d[0] = _s5a.x; c.d[1] = _s5a.y; c.d[2] = _s5a.z;
    _s5a.copy(sl.u).transformDirection(M); c.strap[0] = _s5a.x; c.strap[1] = _s5a.y; c.strap[2] = _s5a.z;
    _s5a.copy(sl.side).transformDirection(M); c.side[0] = _s5a.x; c.side[1] = _s5a.y; c.side[2] = _s5a.z;
    c.L = sl.L * sc; c.sc = sc; c.bins = sl.bins; c.r = 0;
    c.under = S5_TUNE.under; c.step = S5_TUNE.step; c.solid = S5_TUNE.solid;
    const nb = bones.neck_01, pb = bones.pelvis;
    if (nb && pb) {   // the strap's band along the spine: from NECK below the neck down to HIP above the pelvis (pelvis → neck)
      const e = nb.matrixWorld.elements, f = pb.matrixWorld.elements; let ux = e[12] - f[12], uy = e[13] - f[13], uz = e[14] - f[14]; const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
      const nk = S5_TUNE.neck ?? -1, hp = S5_TUNE.hip ?? -9;
      c.top ||= [0, 0, 0, 0, 0, 0, 0]; c.top[0] = e[12] - ux * nk; c.top[1] = e[13] - uy * nk; c.top[2] = e[14] - uz * nk; c.top[3] = ux; c.top[4] = uy; c.top[5] = uz; c.top[6] = l - nk - hp;
    } else c.top = null;
    return c;
  }
  const slabCollider = () => ({ slab: true, a: [0, 0, 0], d: [0, 0, 0], strap: [0, 0, 0], side: [0, 0, 0], L: 0, sc: 1, bins: null, r: 0, m: S5_TUNE.m, wide: S5_TUNE.wide, reach: S5_TUNE.reach, o18: true });
  /** per frame, before the cloth: notice a re-seated / new holder or a new outfit (measured after this frame's cloth), put
   *  the straps on the cloth's colliders */
  function s5Straps(out) {
    const off = s5Off(), gear = backGear(), cape = !off && capeCloth();
    for (const h of gear) {
      const u = h.userData.s5;
      if (!u || !h.matrix.equals(u.applied)) { h.userData.s5 = { base: h.matrix.clone(), applied: h.matrix.clone(), shift: 0, slab: null, c: slabCollider() }; s5.pending = 1; }
    }
    if (s5.ver !== o18.ver) { s5.ver = o18.ver; s5.pending = 1; }
    if (!cape || !gear.length) {   // no cape (or S5 off): every piece back on its own seat
      for (const h of gear) { const u = h.userData.s5; if (u.shift) { h.matrix.copy(u.base); u.applied.copy(u.base); u.shift = 0; h.updateWorldMatrix(false, true); } }
      s5.pending = 0; return;
    }
    if (!S5_TUNE.strap) return;
    for (const h of gear) { const u = h.userData.s5; if (u.slab) out.push(s5Place(h, u.slab, u.c)); }
  }
  /** after this frame's cloth: seat each piece of back gear over the cape as it hangs (once per outfit / re-seat) */
  function s5Seat() {
    if (!s5.pending) return;
    s5.pending = 0;
    const cape = capeCloth(), gear = backGear(); if (!cape || !gear.length) return;
    // measured in a fixed pose (put back after), so the seat is the same whatever the pose at that moment
    // (in the sweep, equipped at the end of an attack, the hang was measured with the spine twisted)
    const sk = S5_TUNE.restPose ? bodyMesh?.skeleton : null, keep = sk ? sk.bones.map(b => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]) : null;
    if (sk) {   // S5 lead review: the rest (bind) pose hangs the cape straight off spread arms — not how it hangs in play
      // (seated there, a quiver's foot stood 16 cm off the cape in idle). The reference pose is the idle clip's first
      // moment on top of the rest pose: the same every time, and the pose the gear is seen in most.
      sk.pose();
      const ic = clipFor('idle');
      if (ic) for (const tr of ic.tracks) {
        const [bn, prop] = tr.name.split('.'), b = bones[bn]; if (!b || !(prop in b)) continue;
        const r = tr.createInterpolant().evaluate(0);
        if (prop === 'quaternion') b.quaternion.fromArray(r); else if (prop === 'position') b.position.fromArray(r);
      }
      const k = api.calm;   // and the same calm update() lays over the clip (the spine straightened, the head up)
      if (k > 0) for (const n of ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']) { const b = bones[n]; if (b) b.quaternion.slerp(_id, (n === 'Head' ? 0.5 : 0.35) * k); }
      group.updateMatrixWorld(true);
    }
    try {
      const hang = cape.cloth.hang?.(!!sk); if (!hang) { s5.pending = 1; return; }
      s5SeatAll(cape, gear, Array.from(hang));
    } finally {
      if (sk) { sk.bones.forEach((b, i) => { b.position.copy(keep[i][0]); b.quaternion.copy(keep[i][1]); b.scale.copy(keep[i][2]); }); group.updateMatrixWorld(true); }
    }
  }
  function s5SeatAll(cape, gear, pts) {
    cape.holder.updateWorldMatrix(true, true); const cowlPts = rigidPointsWorld(cape.holder);   // a hood's cowl / a fur roll
    const guardPts = []; for (const g of attached.shoulders || []) guardPts.push(...rigidPointsWorld(g));
    const bodyPts = []; if (bodyMesh) { const P = bodyMesh.geometry.attributes.position; bodyMesh.updateMatrixWorld(true); for (let i = 0; i < P.count; i += 2) { bodyMesh.getVertexPosition(i, _s5a).applyMatrix4(bodyMesh.matrixWorld); bodyPts.push(_s5a.x, _s5a.y, _s5a.z); } }
    const fw = s5Forward(), m = S5_TUNE.seatM;
    for (const h of gear) {
      const u = h.userData.s5; h.matrix.copy(u.base); h.updateWorldMatrix(true, true);
      _s5m.copy(h.matrixWorld).invert(); _s5a.set(fw[0], fw[1], fw[2]).transformDirection(_s5m);
      u.slab = fitSlab(h, _s5a); if (!u.slab) continue;
      const c = s5Place(h, u.slab, u.c);
      // S5b lead review (2026-12-11: "the gear floats a hand's width off the cape"): lifting the whole piece to clear the
      // cape's furthest point left the rest of it in the air, and the sockets themselves lean a quiver's top out from the
      // back. Now the piece is SEATED on what is under it, slice by slice: per slice, how far out (+) or in (-) it must move
      // for its cape-facing side to lie seatM off the nearest surface under it (the hanging cape, a hood's cowl, or the back
      // itself where no cape is), then a straight line along its length through those (least squares: a turn about its
      // width + a move), raised only where a slice would go more than seatClip into what is under it. Shoulder guards are
      // never gone into. Turn at most seatTurn; the move kept within -seatIn .. seatMax.
      const per = new Array(SLAB_BINS).fill(-Infinity), hard = new Array(SLAB_BINS).fill(-Infinity), W = S5_TUNE.seatWin;
      const ask = (P, into, guard, give = 0) => {
        for (let i = 0; i < P.length; i += 3) {
          const dx = P[i] - c.a[0], dy = P[i + 1] - c.a[1], dz = P[i + 2] - c.a[2];
          const t = dx * c.d[0] + dy * c.d[1] + dz * c.d[2]; if (t < -0.01 || t > c.L + 0.01) continue;
          const k = Math.min(SLAB_BINS - 1, Math.max(0, Math.floor(t / c.L * SLAB_BINS))), b = c.bins[k];
          // the piece's core only (seatHalf either side of its middle): a greatsword's crossguard spans the cape's whole width and
          // its thin tips would lift the sword onto the cape's outermost folds — the tips may dip into them instead
          const sd = (dx * c.side[0] + dy * c.side[1] + dz * c.side[2]) / c.sc, mid = (b.lo + b.hi) / 2, hw = guard ? (b.hi - b.lo) / 2 + 0.02 : Math.min((b.hi - b.lo) / 2, S5_TUNE.seatHalf);   // a guard: the piece's whole width and a little more
          if (sd < mid - hw - 0.01 || sd > mid + hw + 0.01) continue;
          const dn = dx * c.strap[0] + dy * c.strap[1] + dz * c.strap[2], nd = b.T * c.sc + m - dn;   // + = must move out by this
          if (nd < -W || nd > S5_TUNE.seatReach) continue;   // far toward the body: not under it; far behind: flying
          into[k] = Math.max(into[k], nd - give); if (guard) hard[k] = Math.max(hard[k], nd - give);
        }
      };
      if (S5_TUNE.seat) { ask(pts, per, false); ask(cowlPts, per, false, S5_TUNE.cowlGive); ask(bodyPts, per, false); ask(guardPts, per, true, -S5_TUNE.guardM); }   // guardM: room over a shoulder guard (the arm moves it)   // cowlGive: a lowered hood's flap may lie over the gear's end (lifted clear of it, a quiver floated 10 cm off the cape below the flap; tucked under it, its fur rim shows through the hood)
      let n0 = 0, n1 = 0; u.per = per.map(v => v > -Infinity ? Math.round(v * 1000) : null);   // (tests: what each slice asked, mm)
      const ks = per.map((v, k) => v > -Infinity ? k : -1).filter(k => k >= 0);
      if (ks.length) {
        const sv = k => (k + 0.5) / SLAB_BINS;
        const hardOk = (a0, b0) => { let up = 0; for (let k = 0; k < SLAB_BINS; k++) if (hard[k] > -Infinity) up = Math.max(up, hard[k] - (a0 + b0 * sv(k))); return up; };
        if (S5_TUNE.seatFit && ks.length > 1) {   // the line that lies ON what is under it: for each turn (slope b), the lowest
          // start a that no slice goes more than seatClip into, then the one with the least gap left along the piece
          const lim = Math.tan(S5_TUNE.seatTurn * Math.PI / 180) * c.L; let best = Infinity;
          for (let j = 0; j <= 60; j++) {
            const b0 = -lim + 2 * lim * j / 60; let a0 = -Infinity; for (const k of ks) a0 = Math.max(a0, per[k] - S5_TUNE.seatClip - b0 * sv(k));
            a0 += hardOk(a0, b0); let cost = 0; for (const k of ks) cost += a0 + b0 * sv(k) - per[k];
            if (cost < best) { best = cost; n0 = a0; n1 = a0 + b0; }
          }
        } else { n0 = n1 = Math.max(...ks.map(k => per[k])) - S5_TUNE.seatClip; const up = hardOk(n0, 0); n0 += up; n1 += up; }
        n0 = Math.max(-S5_TUNE.seatIn, Math.min(S5_TUNE.seatMax, n0)); n1 = Math.max(-S5_TUNE.seatIn, Math.min(S5_TUNE.seatMax, n1));
      }
      const need = Math.max(Math.abs(n0), Math.abs(n1)); u.ends = [+n0.toFixed(3), +n1.toFixed(3)];   // (tests: the seat at the gear's start / end, m)
      if (need > 0.001) {   // out from the back by n0 at the start, n1 at the end (a turn about the gear's start, then a move), in world, then in the bone's frame
        const out = _s5b.set(-fw[0], -fw[1], -fw[2]), d = new THREE.Vector3(...c.d), pv = new THREE.Vector3(...c.a);
        const ax = new THREE.Vector3().crossVectors(d, out); const al = ax.length();
        const M = new THREE.Matrix4().makeTranslation(out.x * n0, out.y * n0, out.z * n0);
        if (al > 1e-6 && Math.abs(n1 - n0) > 1e-4) {
          const th = Math.atan2(n1 - n0, c.L);
          M.multiply(new THREE.Matrix4().makeTranslation(pv.x, pv.y, pv.z)).multiply(new THREE.Matrix4().makeRotationAxis(ax.divideScalar(al), th)).multiply(new THREE.Matrix4().makeTranslation(-pv.x, -pv.y, -pv.z));
        }
        h.matrix.copy(h.parent.matrixWorld).invert().multiply(M).multiply(h.matrixWorld);
      }
      u.applied.copy(h.matrix); u.shift = need;
      h.updateWorldMatrix(false, true);
    }
  }

  // O19 (cape cloth, 2026-12-08; WORKFLOW §2ai): a cape / cloak / mantle rides OVER the shoulder guards. Each guard =
  // `guardK` spheres round its shell (a long cape: 95th percentile + 3.5 cm; a mantle: 85th + 2 cm) handed to the cloth as
  // `out` colliders — pushed out over the guard, never toward the body (`inner` = that shoulder's line: neck → clavicle →
  // upper arm) — that also `lift` the cloth's rest shape over the guard's REAL shell (js/cloth.js rawRow: rays, one row a
  // frame, at most 7 cm, more out than up), and the neck becomes a ceiling. No guards worn: the cape runs exactly as
  // before. Not done (WORKFLOW §2ai): back gear (quivers, sheathed weapons — every cloth rule tried made it worse), the
  // cape's rigid cowl / fur roll (stacked over the guards it tore; widened it went into them).
  const o19 = { line: [], sh: { l: [], r: [] }, ver: -1, guards: [], flags: null };
  const SH_LINE = { l: ['neck_01', 'clavicle_l', 'upperarm_l'], r: ['neck_01', 'clavicle_r', 'upperarm_r'] };
  function o19Cloth() {
    const out = o18.cloth, n0 = out.length;
    if (!attached.shoulders?.length || !O19_TUNE.guards) return false;
    // the bones are posed this frame already: read their matrices (getWorldPosition re-walks every parent)
    const pt = (b, arr) => { const e = bones[b].matrixWorld.elements; arr[0] = e[12]; arr[1] = e[13]; arr[2] = e[14]; return arr; };
    for (let i = 0; i < LINE.length; i++) if (bones[LINE[i]]) pt(LINE[i], o19.line[i] ||= [0, 0, 0]);
    for (const s of ['l', 'r']) { const L = SH_LINE[s]; for (let i = 0; i < 3; i++) if (bones[L[i]]) pt(L[i], o19.sh[s][i] ||= [0, 0, 0]); }
    // the guards' shapes + flags are planned once per outfit (o18.ver); per frame only their places
    if (o19.ver !== o18.ver) {
      o19.ver = o18.ver;
      // a mantle (its whole short sheet held to its shape: pinRows 2) gets tight guard shapes — the bigger ones that suit
      // a long cape flipped a mantle up behind the head in idle
      const mantle = cloths.some(c => (c.opts?.pinRows || 1) >= 2), pct = mantle ? O19_TUNE.guardPct : O19_TUNE.capePct, gm = mantle ? O19_TUNE.guardM : O19_TUNE.capeM;
      o19.guards = attached.shoulders.filter(h => !h.name.includes('@upperarm')).map(h => ({ h, shapes: fitShapes(h, 'spheres', { k: O19_TUNE.guardK, pct }), side: /_r$/.test(h.parent?.name || '') ? 'r' : 'l' }));   // pauldron lames on the arm: the cape hangs behind them
      o19.flags = g => ({ out: true, lift: true, m: gm, lm: O19_TUNE.guardLift, inner: O19_TUNE.pushSpine ? o19.line : o19.sh[g.side], liftLine: o19.sh[g.side], liftInner: O19_TUNE.liftSpine ? o19.line : null, liftMix: O19_TUNE.liftMix, liftUp: O19_TUNE.liftUp, liftMax: O19_TUNE.liftMax });
    }
    for (const g of o19.guards) {
      const k = out.length; placeShapes(g.h, g.shapes, out, O19_TUNE.guardGrow);
      for (let i = k; i < out.length; i++) if (out[i].o19 !== o19.ver) { Object.assign(out[i], o19.flags(g), { key: g.h.uuid + (i - k), o19: o19.ver }); }
    }
    return out.length > n0;
  }

  // O18b (lead review): planned once per outfit — only a SOFT item (hood, coif, mail curtain, turban, bandana, the
  // scarf: data/item-traits.json softHems) near a piece under it gets its own geometry and per-frame work, and only its
  // points below the skull near that piece are tested (js/worn-fit.js planStack); a brim or a metal shell never bends.
  // Per frame: nothing while the pieces have not moved against each other (3 mm); every 2nd frame within 6 m, every 4th
  // to 12 m, held beyond.
  let o18n = O18_SEQ++ % 4;   // staggered (by build order, so a test run repeats): a crowd does not solve all on one frame
  const softItem = h => { const pr = D.props[h.name.split('@')[0]]; return !!pr && !!(pr.softHem || D.props[pr.reskinOf]?.softHem); };   // data/item-traits.json softHems
  function headFrame() {
    const sh = layers.hair?._shape; if (!sh) return null;
    const M = _o18m.copy(bones.Head.matrixWorld).multiply(sh.M), C = new THREE.Vector3().applyMatrix4(M), U = new THREE.Vector3(0, 1, 0).transformDirection(M);
    return { C: [C.x, C.y, C.z], U: [U.x, U.y, U.z] };
  }
  const _o18m = new THREE.Matrix4();
  function o18Plan(under) {
    const head = headFrame(), live = new Set();
    for (const slot of ['head', 'neck']) for (const h of attached[slot] || []) {
      const inners = under[slot], soft = softItem(h);
      let e = o18.stacks.get(h);
      if (soft && inners.length && mayClash(h, inners, slot === 'head' ? head : null)) {
        if (!e) o18.stacks.set(h, e = stackOf(h));
        planStack(e, true, inners, slot === 'head' ? head : null);
        if (e.plan.any) { live.add(h); continue; }
      }
      if (e) { unstack(e); o18.stacks.delete(h); }
    }
    for (const [h, e] of o18.stacks) if (!live.has(h)) { unstack(e); o18.stacks.delete(h); }
  }
  function o18Stack(dist = 0) {
    const off = o18Off();
    const key = off ? -1 : o18.ver;   // o18.ver: bumped by attach() / setDisplay() (no per-frame key string)
    if (key !== o18.planKey) {   // the outfit changed: what lies under what, and the plan (kept until it changes again)
      o18.planKey = key;
      const cowls = (attached.back || []).filter(hasRigid);
      o18.under = { head: off ? [] : [...(attached.shoulders || []), ...(attached.neck || []), ...cowls], neck: off ? [] : [...(attached.shoulders || [])] };
      group.updateMatrixWorld(true); o18Plan(o18.under);
    }
    const under = o18.under;
    // solved every 2nd frame near the camera (≤ 5 m), every 8th to 12 m within a shared budget, held past that (a frame's lag never shows: the pieces move
    // a few mm a frame); a character's frames are staggered by o18n's start
    if (!o18.stacks.size || dist > 12 || (++o18n % (dist > 5 ? 8 : 2))) return;
    if (dist > 5) {   // past 5 m everyone shares ONE solve a frame (a crowd costs the same as one person); within 5 m always
      const now = performance.now(); if (now - O18_BUDGET.t > 6) { O18_BUDGET.t = now; O18_BUDGET.n = 0; }
      if (O18_BUDGET.n >= 1) { o18n--; return; }   // try again next frame
      O18_BUDGET.n++;
    }
    for (let i = 0; i < LINE.length; i++) { const b = bones[LINE[i]]; if (!b) continue; b.getWorldPosition(_v); (o18.line[i] ||= [0, 0, 0]); o18.line[i][0] = _v.x; o18.line[i][1] = _v.y; o18.line[i][2] = _v.z; }
    for (const [h, e] of o18.stacks) {
      const neck = (attached.neck || []).includes(h);
      if (neck && o18n % 4) continue;   // the scarf sits close to the neck and moves little: half the rate again
      pushOutMesh(e, under[neck ? 'neck' : 'head'], o18.line);
    }
  }

  // Pauldron lames (2026-12-03): built hanging from the dome's rim over the arm as it hangs in idle. Fixed to the
  // shoulder, the arm came through them in a swing; fixed to the arm, they left the dome. Each frame they sit part way
  // (socket follow, 0..1) between the two places — the same place in idle.
  const _ra = new THREE.Matrix4(), _rb = new THREE.Matrix4(), _rpa = new THREE.Vector3(), _rpb = new THREE.Vector3(), _rs = new THREE.Vector3(), _rqa = new THREE.Quaternion(), _rqb = new THREE.Quaternion();
  function rideAll() {
    for (let i = riders.length - 1; i >= 0; i--) {
      const r = riders[i]; if (!r.holder.parent) { riders.splice(i, 1); continue; }
      _ra.multiplyMatrices(r.from.matrixWorld, r.Mc).decompose(_rpa, _rqa, _rs);
      _rb.multiplyMatrices(r.bone.matrixWorld, r.Du).decompose(_rpb, _rqb, _rs);
      _ra.compose(_rpa.lerp(_rpb, r.k), _rqa.slerp(_rqb, r.k), _rs);
      r.holder.matrix.copy(r.bone.matrixWorld).invert().multiply(_ra);
      r.holder.matrixWorldNeedsUpdate = true;
    }
    group.updateMatrixWorld(true);
  }

  // A cape is stiff (one piece on the upper back), so leaning forward would lift it out behind like a board. Each frame
  // its swing angle about its own side-to-side axis is set so the bottom edge hangs back from straight down by
  // between place.hang.min and .max degrees (min keeps it off the back and seat), eased so it sways instead of snapping.
  const _d = new THREE.Vector3(), _b = new THREE.Vector3(), _m3 = new THREE.Matrix3();
  function hangAll(dt) {
    group.updateMatrixWorld(true);
    for (const h of hangers) {
      _m3.setFromMatrix4(h.holder.matrixWorld);
      _d.set(0, 0, -1).applyMatrix3(_m3).normalize();      // the cape's 'down' (its top->bottom), without swing
      _b.set(0, 1, 0).applyMatrix3(_m3).normalize();       // its 'back' (away from the body)
      const now = Math.atan2(_d.dot(_b.set(_b.x, 0, _b.z).normalize()), -_d.y);   // how far the bottom is behind straight down
      const want = Math.min(h.max, Math.max(h.min, now)) - now;
      h.swing.rotation.x += (want - h.swing.rotation.x) * Math.min(1, dt * 8);
    }
  }

  // Tabard flaps (props.json place.hang.clear): each flap ('front' / 'back' node) gets its own hinge at its top edge.
  // Every frame it hangs toward the ground (within hang.min..max degrees out from its rest line) and swings further out
  // whenever a thigh or shin would come through it — the leg is sampled as a few spheres along each bone.
  function flapHang(holder, inner, hang) {
    inner.updateMatrixWorld(true);                       // inner has no parent yet: its world = the holder's frame
    const meshes = []; inner.traverse(o => { if (o.isMesh) meshes.push(o); });
    const v = new THREE.Vector3();
    for (const m of meshes) {
      for (let o = m; o && o !== inner; o = o.parent) if (/^(front|back)$/.test(o.name)) { m.userData.flapPart = o.name; break; }   // (capeRule)
      const pos = m.geometry.attributes.position, pts = [];
      for (let i = 0; i < pos.count; i++) pts.push(v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).clone());
      const top = Math.max(...pts.map(p => p.z)), bottom = Math.min(...pts.map(p => p.z)), tops = pts.filter(p => p.z > top - 0.01);
      const hinge = new THREE.Vector3(0, tops.reduce((a, p) => a + p.y, 0) / tops.length, top);
      const pivot = new THREE.Group(); pivot.position.copy(hinge);
      const swing = new THREE.Group(), off = new THREE.Group();
      off.matrixAutoUpdate = false; off.matrix.makeTranslation(-hinge.x, -hinge.y, -hinge.z).multiply(m.matrixWorld);
      m.parent.remove(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
      off.add(m); swing.add(off); pivot.add(swing); holder.add(pivot);
      flaps.push({ holder, swing, hinge, out: hinge.y < 0 ? -1 : 1, len: top - bottom, hw: Math.max(...pts.map(p => Math.abs(p.x))),
        min: (hang.min || 0) * DEG, max: (hang.max ?? 75) * DEG, phi: 0 });
    }
  }
  const _hi = new THREE.Matrix4(), _pa = new THREE.Vector3(), _pb = new THREE.Vector3(), _pp = new THREE.Vector3();
  function flapAll(dt) {
    for (const f of flaps) {
      _hi.copy(f.holder.matrixWorld).invert(); _m3.setFromMatrix4(_hi);
      _d.set(0, -1, 0).applyMatrix3(_m3).normalize();                    // straight down, in the holder's frame
      let want = Math.atan2(f.out * _d.y, -_d.z);                          // out from the rest line to straight down
      for (const [a, b, r0, r1] of FLAP_LEGS) {
        if (!bones[a] || !bones[b]) continue;
        bones[a].getWorldPosition(_pa); bones[b].getWorldPosition(_pb);
        for (let t = 0; t <= 1.001; t += 0.25) {
          _pp.lerpVectors(_pa, _pb, t).applyMatrix4(_hi);
          const rad = r0 + (r1 - r0) * t, ry = _pp.y - f.hinge.y, below = f.hinge.z - _pp.z;
          if (below < 0.02 || below > f.len + 0.12 || Math.abs(_pp.x) > f.hw + rad) continue;
          const dist = Math.hypot(ry, below);
          want = Math.max(want, Math.atan2(f.out * ry, below) + Math.asin(Math.min(1, (rad + 0.015) / dist)));
        }
      }
      want = Math.min(f.max, Math.max(f.min, want));
      f.phi += (want - f.phi) * Math.min(1, dt * (want > f.phi ? 30 : 7));   // out fast (a leg pushes), back slowly
      f.swing.rotation.x = f.out * f.phi;
    }
  }

  // Holding a staff / spear / two-hander (pole grip: the shaft through the fist at a right angle to the forearm): in the
  // carrying clips the elbow bends forward and the wrist turns so the shaft stands up beside the body instead of lying
  // along the arm (owner 2026-11-23). w = how much of the current pose comes from carrying clips (fades with the clips).
  const _ax = new THREE.Vector3(), _tg = new THREE.Vector3(), _fw = new THREE.Vector3(), _qh = new THREE.Quaternion(), _qp = new THREE.Quaternion();
  function poseHold(w) {
    const la = bones.lowerarm_r, hd = bones.hand_r, holder = attached.mainhand?.[0];
    if (!la || !hd || !holder) return;
    group.updateMatrixWorld(true);
    root.getWorldQuaternion(_qa); _fw.set(0, 0, 1).applyQuaternion(_qa);              // the body's forward
    // elbow: forearm forward 70°, turned about the BODY's side axis (down × forward). It used to be forearm × forward,
    // which flips sign when a jog swings the forearm out in front: the arm snapped back once a loop (owner 2026-11-29,
    // 1h spear: "suddenly snaps backward at the end of the loop"; 39° in one frame — tests/qa-pole-walk.mjs)
    _ax.set(0, -1, 0).applyQuaternion(_qa);
    _tg.crossVectors(_ax, _fw);
    if (_tg.lengthSq() > 1e-4) {
      la.getWorldQuaternion(_q); _tg.applyQuaternion(_q.invert()).normalize();
      la.quaternion.multiply(_qp.setFromAxisAngle(_tg, 70 * DEG * w));
      group.updateMatrixWorld(true);
    }
    // wrist: turn the shaft toward upright (8° forward), at most 60°
    _ax.set(0, 0, 1).transformDirection(holder.matrixWorld);
    _tg.set(0, 1, 0).applyQuaternion(_qa).multiplyScalar(Math.cos(8 * DEG)).addScaledVector(_fw, Math.sin(8 * DEG)).normalize();
    const ang = _ax.angleTo(_tg); if (ang < 1e-3) return;
    _qh.setFromUnitVectors(_ax, _tg); _qp.identity().slerp(_qh, w * Math.min(1, 60 * DEG / ang));
    hd.getWorldQuaternion(_q); _q.premultiply(_qp);                                    // the hand's new world turn
    hd.parent.getWorldQuaternion(_qh); hd.quaternion.copy(_qh.invert().multiply(_q));
  }

  // ---- sheathed weapons (Oathwild owner report #214, 2026-12-01: "separate in combat and not-in-combat stances so that
  // the character puts their weapons at their waist or on their back when not in use, and take them out when entering
  // combat"). api.sheathe(true) moves each held weapon's holder off the hand onto the body: a one-hander to the left hip
  // (point down and back, a cross-draw), an off-hand weapon to the right hip, a staff / spear / two-hander / bow across
  // the back (grip low on the left, head over the right shoulder). Shields stay on the arm. api.sheathe(false) puts
  // them back in the hand on their own sockets. The place is worked out in the BODY's frame (its forward and up) from
  // the spine / pelvis bones as they stand at that moment, then kept in that bone's frame, so it rides the body.
  let sheathed = false;
  const _sx = new THREE.Vector3(), _sy = new THREE.Vector3(), _sz = new THREE.Vector3(), _sp = new THREE.Vector3(), _ss = new THREE.Vector3(), _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion();
  const isShieldItem = id => { const it = D.items.items[id]; return /shield|buckler|aegis|bulwark/.test(`${id} ${it?.attach || ''}`); };
  function stowOne(h, slot) {
    if (!h.userData.held) h.userData.held = { parent: h.parent, matrix: h.matrix.clone() };
    const it = D.items.items[worn[slot]] || {}, fi = it.fal ? D.fal.items[it.fal] : null;
    // S5: a crossbow goes on the back too (at the hip it hung, stock down, to the knee: the legs swung a cape's hem through it)
    const back = slot === 'mainhand' && (holdPole || it.hold === 'pole' || fi?.grip === 'palm_l' || (!s5Off() && weaponKind(worn[slot], it.name) === 'crossbow'));
    const bone = back ? (bones.spine_02 || bones.spine_01) : (bones.pelvis || bones.spine_01);
    if (!bone) return;
    group.updateMatrixWorld(true);
    root.getWorldQuaternion(_sq);
    const fw = new THREE.Vector3(0, 0, 1).applyQuaternion(_sq), up = new THREE.Vector3(0, 1, 0).applyQuaternion(_sq);
    const left = new THREE.Vector3().crossVectors(up, fw).normalize();     // the body's own left (+X with +Z forward)
    h.updateMatrixWorld(true); h.matrixWorld.decompose(_sp, _sq, _ss);
    const ws = _ss.x;                                                      // keep the weapon its own size
    bone.getWorldPosition(_sp);
    if (back) {
      // O18: over a worn cape it sits further out (the combo sweep: a cape through a sheathed staff / sword / bow, and the
      // cape squeezed into the back between them)
      const overCape = !o18Off() && s5Off() && display.showCape && !!worn.back ? 0.045 : 0;   // S5: measured instead (s5Seat)
      _sp.addScaledVector(fw, -0.17 - overCape).addScaledVector(left, 0.1).addScaledVector(up, -0.12);
      _sz.copy(up).addScaledVector(left, -0.55).normalize();               // grip low left, head over the right shoulder
    } else {
      const side = slot === 'offhand' ? -1 : 1;                            // the main hand's weapon on the LEFT hip
      _sp.addScaledVector(left, 0.17 * side).addScaledVector(fw, 0.03).addScaledVector(up, 0.04);
      _sz.copy(up).multiplyScalar(-0.88).addScaledVector(fw, -0.42).addScaledVector(left, 0.03 * side).normalize();   // point down and back
    }
    _sx.crossVectors(fw, _sz); if (_sx.lengthSq() < 1e-4) _sx.crossVectors(up, _sz); _sx.normalize().multiplyScalar(back ? -1 : 1);
    _sy.crossVectors(_sz, _sx).normalize();
    // S5: a piece on the back lies FLAT on it — its wider cross direction along the back, not into the body (a crossbow's
    // prod stood 30 cm into the back and out of it): measured once per holder in its own frame (x = along the back,
    // y = into / out of it), turned a quarter about its length when it is deeper than wide
    if (back && !s5Off()) {
      if (h.userData.flatRoll == null) {
        h.updateWorldMatrix(true, true); const inv = h.matrixWorld.clone().invert(), bb = new THREE.Box3();
        h.traverse(m => { if (m.isMesh) { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox.clone().applyMatrix4(inv.clone().multiply(m.matrixWorld))); } });
        h.userData.flatRoll = !bb.isEmpty() && (bb.max.y - bb.min.y) > 1.3 * (bb.max.x - bb.min.x);
        h.userData.backBox = bb.isEmpty() ? null : bb;   // holder frame, unscaled
      }
      if (h.userData.flatRoll) { _ss.copy(_sx); _sx.copy(_sy); _sy.copy(_ss).negate(); }
      // ... and its low end stays above the hips: a staff, spear or bow held mid-shaft hung half its length down the back,
      // to the knees, where the legs swing it into a cape's hem (and into the legs themselves). Slid up along its length
      // until its lowest corner is at the pelvis.
      const bb = h.userData.backBox, pv = bones.pelvis;
      if (bb && pv) {
        pv.getWorldPosition(_ss); const floor = _ss.dot(up) + S5_TUNE.backFloor;
        let low = Infinity;
        for (const z of [bb.min.z, bb.max.z]) low = Math.min(low, _sz.dot(up) * z * ws);   // its ends along its length (a crossguard's tips do not count)
        const lowY = _sp.dot(up) + low, sy = _sz.dot(up);
        if (lowY < floor && sy > 0.2) _sp.addScaledVector(_sz, (floor - lowY) / sy);
      }
    }
    _sm.makeBasis(_sx.multiplyScalar(ws), _sy.multiplyScalar(ws), _sz.clone().multiplyScalar(ws)).setPosition(_sp);
    bone.updateMatrixWorld(true);
    h.matrix.copy(bone.matrixWorld).invert().multiply(_sm);
    bone.add(h);
  }
  function drawOne(h) {
    const held = h.userData.held; if (!held) return;
    held.parent.add(h); h.matrix.copy(held.matrix); delete h.userData.held;
  }
  function sheathe(on) {
    sheathed = !!on;
    for (const slot of ['mainhand', 'offhand']) {
      if (slot === 'offhand' && isShieldItem(worn.offhand)) continue;
      for (const h of attached[slot] || []) (sheathed ? stowOne(h, slot) : drawOne(h));
    }
  }

  // items.json hideWith: [geoset…] — an item's props are hidden while one of those swap-in pieces shows (armour pilot
  // 2026-12-02: a boot's 3D cuff under a robe, which covers the shins)
  function hideRule() {
    const showing = new Set(Object.entries(geosets).filter(([, m]) => m.visible).map(([k]) => k));
    for (const [slot, list] of Object.entries(attached)) {
      const hw = D.items.items[worn[slot]]?.hideWith; const hide = !!hw && hw.some(g => showing.has(g));
      for (const h of list) h.visible = !hide;
    }
  }
  // A cape worn over a tabard: the tabard's hanging BACK flap is left off (owner round G 2026-12-03, ref owner-g-5: the
  // Stag Herald cape and the back flap clipped through each other); the front flap and the chest panels stay. Works on
  // the flap's 'back' node, whether it hangs on a hinge (flapHang) or is a cloth sheet.
  function capeRule() {
    const cape = display.showCape && !!worn.back && (attached.back || []).length > 0;
    for (const h of attached.tabard || []) if (/flap/.test(h.name)) h.traverse(o => { if (o !== h && (o.name === 'back' || o.userData.flapPart === 'back')) o.visible = !cape; });
  }
  function hairRule() {   // a head item's `hair` rule: 'hide' | 'under' | 'keep' (old data: hidesHair = 'hide')
    const head = display.showHelm ? worn.head : null;   // a hidden helmet: the hair as with no hat (F12)
    const h = D.items.items[head], rule = h?.hair && typeof h.hair === 'object' ? h.hair[body] : h?.hair;   // may be per body
    const hide = h ? (rule ? rule === 'hide' : !!h.hidesHair) : false;
    for (const o of attached.hair || []) o.visible = !hide;
    // the hair layer picks its own version under that headwear (hair.js), fitted to the item as worn (O12: the signature
    // re-fits it once the meshes are on, with their nape flare / crown room / shoulder drape)
    const sig = head ? (attached.head || []).flatMap(hh => { const a = []; hh.traverse(o => { if (o.isMesh) a.push(o.geometry.uuid); }); return a; }).join(',') + (display.faceOpen ? '|open' : '') : '';
    layers.hair?.setHead(head || null, sig, beardRuleOf(head));
  }
  /** O15: what the worn head item does to a beard with volume: 'hide' under a closed face cover (a visor down, a mask up,
   *  a closed helm), else 'trim' (whatever would poke through the item is left out); an item may say `beard` itself
   *  (data/items.json, may be per body). No item: 'keep'. */
  function beardRuleOf(head) {
    const it = head && D.items.items[head]; if (!it) return 'keep';
    const own = it.beard && typeof it.beard === 'object' ? it.beard[body] : it.beard;
    if (own) return own;
    const c = faceCoverOf(D, head);
    return c && (c.kind === 'fixed' || !c.canOpen || !display.faceOpen) ? 'hide' : 'trim';
  }
  /** The hair the layer shows: the look's, unless the Hair slot wears a style item (items.json `hairStyle`). */
  function hairLook() {
    const L = curLook || faceMod.defaultLook(body), st = D.items.items[worn.hair]?.hairStyle;
    // O15: the beard (with volume) and the hair extra are built into the hair layer's one mesh
    const add = { beard: L.facialHair?.id || null, extra: L.hairExtra?.id && L.hairExtra.id !== 'none' ? L.hairExtra : null,
      grey: (L.age?.id ?? L.age) === 'older' ? 1 : 0 };   // O16a: an older look greys at the temples and in the beard
    return st ? { id: st, color: L.hair?.color || '#4a3020', ...add } : { ...(L.hair || { id: 'none', color: L.hair?.color || '#4a3020' }), ...add };
  }

  async function equip(slot, id) {
    if (id) { const it = D.items.items[id]; if (!it || it.slot !== slot) throw new Error(`${id} is not a ${slot} item`); worn[slot] = id; }
    else delete worn[slot];
    await Promise.all([paint(), attach(slot, id), slot === 'hair' && layers.hair?.set(hairLook())]);
  }

  async function wearSet(name) {
    const set = D.items.sets[name]; if (!set) return;
    for (const s of Object.keys(worn)) { delete worn[s]; attach(s, null); }
    for (const id of set.items) worn[D.items.items[id].slot] = id;
    await Promise.all([paint(), ...set.items.map(id => attach(D.items.items[id].slot, id)), layers.hair?.set(hairLook())]);
  }

  // ---- look layers (round 4): the face (js/face.js — its own mesh + texture: eyes, brows, beard, marks) and the hair
  // (js/hair.js — its own meshes, see-through strand edges, physics on tails). Both follow a Chibi 2.6 look, so a game's
  // old character builder drives them as is: { skin:{color}, hair:{id,color}, eyes:{id,color}, brows:{id}, extras:{id},
  // facialHair:{id} }. setLook() re-applies; skin colour is a paint-layer job (paint()).
  const layers = { face: null, hair: null };
  let curLook = look;
  if (faceMesh) {
    try { const im = await image(`models/${body}/face.webp`); faceCanvas.getContext('2d', { willReadFrequently: true }).drawImage(im, 0, 0, 1024, 1024); faceTex.needsUpdate = true; }   // the first getContext fixes the canvas's options: face.js reads it back, so keep it in memory
    catch (e) { console.warn('Tabard: no face painting —', e.message); }
  }
  // O12: the worn head prop's meshes and their place on the Head bone (hair.js fits hair under the item as worn)
  const wornHead = pid => {
    const hs = (attached.head || []).filter(h => h.name === `${pid}@Head`); if (!hs.length) return null;
    group.updateMatrixWorld(true);
    const inv = bones.Head.matrixWorld.clone().invert(), out = [];
    // O17: only what shows (a mask taken off with the face cover open is hidden, and the beard was trimmed against it)
    const shows = o => { for (let p = o; p; p = p.parent) { if (!p.visible) return false; if (p === hs[0].parent) return true; } return true; };
    for (const h of hs) h.traverse(o => { if (o.isMesh && shows(o)) out.push({ geo: o.geometry, toBone: inv.clone().multiply(o.matrixWorld) }); });
    return out.length ? out : null;
  };
  const ctxLayer = { THREE, D, body, bones, root, group, bodyMesh, faceMesh, faceCanvas, faceTex, geosets, at, wornHead };
  const [faceMod, hairMod] = await Promise.all([import('./face.js'), import('./hair.js')]);
  if (!String(globalThis.__tabardO12Off || '').includes('skull')) hairMod.rigidSkull(bodyMesh);   // O12: the back of the skull rides the Head bone like the hair shell and head items
  await step();
  [layers.face, layers.hair] = await Promise.all([faceMod.createFace(ctxLayer), hairMod.createHair(ctxLayer)]);
  let faceVersion = 0;
  async function setFace(L) {
    if (!layers.face) return;
    const fv = ++faceVersion;
    wake(faceCanvas, 1024);                          // face.js repaints the whole face from its shared clean picture
    await layers.face.set(L);
    if (fv !== faceVersion) return;
    if (keepCanvas || !faceMesh) { faceTex.needsUpdate = true; return; }
    if (!TEXTURE_SHARING.on) {
      if (matFace.map !== faceTex) { matFace.map = faceTex; releaseShared(faceRef); faceRef = null; }
      await settle(faceCanvas, faceTex, OUT, () => fv === faceVersion); return;
    }
    // the same face look shows one shared face picture: the first character with it hands over a copy at upload size
    const key = `face|${body}|${OUT}|${faceKey(L)}`;
    let e = SHARED.get(key);
    if (!e) {
      const cv = document.createElement('canvas'); cv.width = cv.height = OUT;
      const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(faceCanvas, 0, 0, OUT, OUT);
      e = { key, refs: 0, tex: sharedTex() }; e.ready = settle(cv, e.tex, OUT, () => true); SHARED.set(key, e);
    }
    e.refs++;
    faceCanvas.width = faceCanvas.height = 1;        // painted (eyes, lids and brows set): the drawing surface is not needed
    try { await e.ready; } catch (err) { releaseShared(e); throw err; }
    if (fv !== faceVersion) { releaseShared(e); return; }
    const old = faceRef; faceRef = e; matFace.map = e.tex; releaseShared(old);
  }
  let faceRef = null;   // the shared face picture this character shows (TEXTURE_SHARING)
  async function applyLook() {
    const L = curLook || faceMod.defaultLook(body);
    await Promise.all([paint(), setFace(L), layers.hair?.set(hairLook())]);
  }

  for (const id of items) { const it = D.items.items[id]; if (it) worn[it.slot] = id; }
  await step();
  if (pace) {
    // paced: the worn pieces, then the paint, the face and the hair, a frame apart (together they were ~150 ms in one
    // frame — Oathwild lag work 2026-12-04, tests/ui/body-slices.mjs)
    for (const id of items) { const it = D.items.items[id]; if (it) { await attach(it.slot, id); await step(); } }
    const L = curLook || faceMod.defaultLook(body);
    await paint(); await step();
    await setFace(L); await step();
    await layers.hair?.set(hairLook());
  } else await Promise.all([applyLook(), ...items.map(id => D.items.items[id] && attach(D.items.items[id].slot, id))]);
  await step();
  play(clip, 0);
  // bones the calm posture turns: their clean clip pose is kept so calm never stacks frame on frame (update)
  const calmClean = new Map(['spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'upperarm_l', 'upperarm_r', 'lowerarm_r', 'hand_r']
    .map(n => bones[n]).concat(fingers).filter(Boolean).map(b => [b, b.quaternion.clone()]));
  mixer.update(0);                                   // posed now: never drawn in the bind (T) pose for a frame
  for (const [b, q] of calmClean) q.copy(b.quaternion);

  // ---- P2 far LOD: two meshes past lod.far (js/lod.js); every look / gear change rebuilds it when next needed
  const lodO = lodOptions(lod), lodCam = lod && typeof lod === 'object' ? lod.camera || null : null;
  const lodCtl = lodO ? createLod({ group, root, bodyMesh: () => bodyMesh, geosets, faceMesh: () => faceMesh, hairMesh: () => layers.hair?.mesh || null,
    attached: () => attached, bodyMap: () => mat.map,
    swingers: () => [...cloths.map(c => c.holder), ...hangers.map(h => h.holder)] }, lodO) : null;   // P3b: capes and hanging pieces sway on the far mesh
  let lodDist = 0; const _lp = new THREE.Vector3();
  const lw = f => !lodCtl ? f : (...a) => {
    lodCtl.dirty(); const r = f(...a);
    if (r && typeof r.then === 'function') return r.finally(() => { lodCtl.dirty(); lodCtl.warm(); });   // new gear: its kinds of material warmed too
    lodCtl.dirty(); return r;
  };
  if (lodCtl) lodCtl.warm();

  // ---- calm: soften the library's athletic posture after the mixer has posed the bones
  const api = {
    group, root, bones, canvas, body, calm, _mixer: mixer, _flaps: flaps,   // _flaps: swing angles for tests
      // _mixer: tests/qa-anim.mjs reads blend weights
    get worn() { return { ...worn }; },
    get clip() { return currentName; },
    duration() { return current ? current.getClip().duration : 0; },
    play, equip: lw(equip), wearSet: lw(wearSet),
    /** P2 far LOD: the camera distance (m) this frame; 'near' | 'toFar' | 'far' | 'toNear'; the controller (tests).
     *  O16b: also without `lod`, the distance calms / holds the swinging hair past hair.js SWING.near / .far. */
    setLodDistance(d) { lodDist = d; }, get lodLevel() { return lodCtl ? lodCtl.level : 'near'; }, lod: lodCtl,
    /** Banners: setBanner(banner | code | null, [slots…]?) — the slots (BANNER_SLOTS) that show it; omitted = as before. */
    setBanner: lw(setBanner), get banner() { return banner; }, get bannerOn() { return BANNER_SLOTS.filter(s => bannerOn[s]); },
    /** Oathwild #214: weapons to the hip / back (true) or in the hands (false); see sheathe() above */
    sheathe: lw(sheathe), get sheathed() { return sheathed; },
    /** Display (F12): setDisplay({ showHelm, showCape, faceOpen }) — any of them; live, no rebuild. */
    setDisplay: lw(setDisplay), get display() { return { ...display }; },
    /** The worn helmet's face cover: { kind: 'visor' | 'mask' | 'fixed', canOpen } or null (an open face). */
    get faceCover() { return faceCoverOf(D, worn.head); },
    get look() { return curLook; },
    /** A Chibi 2.6 look (see above); null = the body's default look. */
    async setLook(look) { lodCtl?.dirty(); curLook = look; await applyLook(); lodCtl?.dirty(); lodCtl?.warm(); },
    /** Face expressions (P1c, js/face.js EXPRESSIONS): 'neutral' | 'smile' | 'angry' | 'surprised' | 'sad' | 'closed';
     *  { talk: true } opens and closes the mouth like speech until talk: false. Emotes set their own (anims-extra). */
    setExpression(name, opts = {}) { layers.face?.setExpression?.(name, opts); },
    setTalking(on) { layers.face?.setTalking?.(on); },
    get expression() { return layers.face?.expression || 'neutral'; },
    get talking() { return !!layers.face?.talking; },
    layers,
    update(dt) {
      let far = false;
      if (lodCtl) {   // P2: far: no hair / cloth / flaps, and the clip steps every second frame
        if (lodCam) { group.getWorldPosition(_lp); lodDist = Math.hypot(_lp.x - lodCam.position.x, _lp.z - lodCam.position.z); }
        far = !lodCtl.update(dt, lodDist);
        if (far) { dt = lodCtl.mixerStep(dt); if (dt === 0) return false; }   // false: nothing moved this frame (a game may skip the body's matrices)
      }
      // three.js only writes a bone when the blended clip value CHANGED since the last frame. A clip held on its last
      // frame (death, lying down) writes nothing, so the calm turn below landed on top of last frame's calm turn and the
      // arms spun round and round (owner 2026-11-23: "getting knocked down the character twirls their arms in
      // circles"). Put back the clean clip pose first, so calm is applied once per frame whatever the mixer does.
      for (const [b, q] of calmClean) b.quaternion.copy(q);
      mixer.update(dt);
      for (const [b, q] of calmClean) q.copy(b.quaternion);
      const k = api.calm;
      if (k > 0) {
        for (const n of ['spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head']) {   // Head: the library idles look at the floor
          const b = bones[n]; if (b) b.quaternion.slerp(_id, (n === 'Head' ? 0.5 : 0.35) * k);
        }
        // relaxed hands: fingers ease toward their rest (open, slightly curled by the blend), so no clenched fists
        for (const b of fingers) b.quaternion.slerp(_id, 0.7 * k);
        // O16b: no whole-character matrix pass here — getWorldQuaternion below brings each arm's own chain of parents up
        // to date (the full pass, every bone and prop, was a third of the crowd's matrix work: it runs again below and in
        // the renderer)
        for (const [n, sgn] of [['upperarm_l', 1], ['upperarm_r', -1]]) {
          const b = bones[n]; if (!b) continue;
          // the body's forward axis (+Z in the file), expressed in this bone's own frame
          b.getWorldQuaternion(_q); root.getWorldQuaternion(_qa);
          _v.set(0, 0, 1).applyQuaternion(_qa).applyQuaternion(_q.invert());
          b.quaternion.multiply(_qa.setFromAxisAngle(_v.normalize(), sgn * 0.24 * k));
        }
      }
      if (holdPole && !sheathed) {   // carrying a staff / two-hander: the holding pose (after calm, on the clean pose — see above)
        let w = 0;
        // every running action, not only the library's: the new walk (tbx_walk, js/anims-walk.js) is an extra clip (farm wardrobe
        // 2026-12-03: a hoe, a staff or a spear was carried level like a lance while walking)
        for (const a of mixer._actions) if (a.isRunning() && HOLD_CLIPS.test(a.getClip().name)) w += a.getEffectiveWeight();
        if (w > 0.001) poseHold(Math.min(1, w));
      }
      { const gh = gripHands(); for (const n in FIST) if (gh[n.at(-1)] && bones[n]) bones[n].quaternion.copy(FIST[n]); }   // G5: fists round held items
      if (far) return;
      if (hangers.length) hangAll(dt); else group.updateMatrixWorld(true);   // bones placed once for cloth + hair
      if (riders.length) rideAll();
      if (flaps.length) flapAll(dt);
      o18Shapes(); o18Stack(lodDist);
      if (cloths.length) { const ex = o18Off() ? shoulderSpheres() : o18.cloth; for (const c of cloths) c.cloth.update(dt, ex, lodDist); if (s5.pending) s5Seat(); }
      layers.hair?.update(dt, lodDist, o18.hair); layers.face?.update?.(dt);   // O16b: the hair swings fully only near the camera (hair.js SWING)
    },
    /** Cape cloth grid (F4 2026-12-03): 'high' (≈12×16: the player's own character) or 'low' (crowds); rebuilds worn capes. */
    async setClothDetail(d = 'low') {
      lodCtl?.dirty();
      clothDetail = d === 'high' ? 'high' : 'low';
      if (!cloths.length) return;
      const { createCloth } = await import('./cloth.js');
      for (const c of cloths) { c.cloth.dispose(); c.cloth = createCloth({ holder: c.holder, bodyMesh, bones, opts: c.opts, detail: clothDetail }); }
    },
    get clothDetail() { return clothDetail; },
    debugCloths: () => cloths.map(c => c.cloth), debugSpheres: () => shoulderSpheres(),   // tests (qa-cape-shots): the cloth sheets and their body colliders
    stats() {
      let triangles = 0, draws = 0;
      group.traverse(o => { if ((o.isMesh || o.isSkinnedMesh) && o.visible && o.parent?.visible !== false) {
        let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false;
        if (!vis) return;
        triangles += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; draws++;
      } });
      return { triangles: Math.round(triangles), draws, bones: Object.keys(bones).length, texture: `${S}×${S}` };
    },
    dispose() {
      releaseShared(paintRef); releaseShared(faceRef); paintRef = faceRef = null;
      mixer.stopAllAction(); tex.dispose(); mat.dispose(); matGeo.dispose(); faceTex.dispose(); matFace.dispose(); layers.hair?.dispose(); layers.face?.dispose();
      for (const c of cloths) c.cloth.dispose();
      lodCtl?.dispose();
    },
  };
  return api;
}
