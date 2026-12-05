// Crisp or smooth texture pixels — one setting shared by Tabard, the kits and the games (owner O9, 2026-12-05:
// "I do like the crisp pixels more than the blur"). Crisp = each painted texel is drawn as a sharp square when the
// camera is close (magFilter Nearest, like the classic "texture filtering off" look); Smooth = the old soft blend.
// Far away nothing changes: the shrinking filter stays mipmapped and blended (LinearMipmapLinear — measured in
// avatar-3d/tabard/tests/crisp-shimmer.mjs, the nearest-mip variant sparkled more on a slow pan), so distant walls and
// rocks don't shimmer.
//
// Which textures count as "painted": a loaded picture (a model's own texture, a painted .webp / .png) in the colour slot
// (`map`, `emissiveMap`) of an ordinary solid material — characters, armour, props, items — plus everything a maker
// marks with markPainted(tex): Tabard's painted canvases, the kits' painted atlases (also when a kit feeds one to its
// own shader). Left smooth on purpose: anything in a normal / rough / ao / alpha / bump slot, data textures (VAT,
// masks, noise), render targets and shadow maps, video and cube maps, shader materials (water, sky, clouds, impostor
// atlases), sprites (labels, text), unmarked canvas textures (glows, gradients, soft shadows, labels — a game's own
// code draws those), and glowing / see-through effect materials (additive, or transparent without depth writes:
// spell decals, flames). markSmooth(tex | material) keeps anything else smooth.
//
//   import { applyTextureFilter, getTextureFilter, setTextureFilter, onTextureFilter, markPainted, markSmooth,
//            trackTextureFilter } from '…/shared/texfilter.js';
//   markPainted(tex);                       // a kit atlas: follows the setting from now on, live
//   const keep = trackTextureFilter(scene); // a game: in the frame loop keep.tick(now) — new textures pick it up
//   setTextureFilter('smooth');             // the Settings toggle: stored on this device, applied live everywhere
//
// No three.js import (numbers below are three's filter constants), so it runs in Node tests and never loads a second
// copy of three next to a game's own.

export const CRISP = 'crisp';
export const SMOOTH = 'smooth';
export const MODES = Object.freeze([CRISP, SMOOTH]);
export const DEFAULT_MODE = CRISP;

/** three.js filter constants (stable since r1xx). */
export const F = Object.freeze({ NEAREST: 1003, NEAREST_MIP_NEAREST: 1004, NEAREST_MIP_LINEAR: 1005, LINEAR: 1006, LINEAR_MIP_NEAREST: 1007, LINEAR_MIP_LINEAR: 1008 });
/** The shrinking (far away) filter used while Crisp is on. Mipmapped + blended between mips = no sparkle. */
export const CRISP_MIN = F.LINEAR_MIP_LINEAR;

/** Material slots that hold a colour picture (the only ones that go crisp). */
export const COLOR_SLOTS = Object.freeze(['map', 'emissiveMap']);
const STORE_KEY = 'playground:texfilter:v1:mode';
const TAG = 'texfilter';   // texture.userData.texfilter / material.userData.texfilter: 'painted' | 'smooth'

let mode = null;
const listeners = new Set();
const painted = new Set();   // WeakRefs (or textures where WeakRef is missing) marked painted: re-filtered on a change
let marked = new WeakSet();  // (membership: marking the same cached prop texture again costs nothing)

const clean = m => (m === SMOOTH ? SMOOTH : m === CRISP ? CRISP : null);

/** The stored mode on this device (Crisp until someone picks Smooth). */
export function getTextureFilter() {
  if (mode) return mode;
  let v = null;
  try { v = clean(JSON.parse(globalThis.localStorage?.getItem(STORE_KEY) ?? 'null')); } catch { v = null; }
  return (mode = v || DEFAULT_MODE);
}

/** Pick Crisp or Smooth: stored, every marked painted texture re-filtered now, listeners told (games sweep scenes). */
export function setTextureFilter(next, { store = true } = {}) {
  const m = clean(next); if (!m) throw new Error(`texfilter: unknown mode ${next}`);
  const changed = m !== getTextureFilter();
  mode = m;
  if (store) { try { globalThis.localStorage?.setItem(STORE_KEY, JSON.stringify(m)); } catch { /* private mode */ } }
  if (changed) {
    for (const ref of [...painted]) {
      const t = typeof ref.deref === 'function' ? ref.deref() : ref;
      if (!t) { painted.delete(ref); continue; }
      filterTexture(t, m, true);
    }
    for (const fn of [...listeners]) { try { fn(m); } catch (e) { console.warn('texfilter listener', e); } }
  }
  return m;
}

/** Called with the new mode after every change. Returns an unsubscribe function. */
export function onTextureFilter(fn) { listeners.add(fn); return () => listeners.delete(fn); }

/** A painted texture outside the usual slots (a kit atlas in its own shader): follows the setting, live. */
export function markPainted(tex, m = getTextureFilter()) {
  if (!tex) return tex;
  tex.userData ??= {}; tex.userData[TAG] = 'painted';
  remember(tex);
  filterTexture(tex, m, true);
  return tex;
}
function remember(tex) { if (!marked.has(tex)) { marked.add(tex); painted.add(typeof WeakRef === 'function' ? new WeakRef(tex) : tex); } }
function alive() { const out = []; for (const ref of [...painted]) { const t = typeof ref.deref === 'function' ? ref.deref() : ref; if (t) out.push(t); else painted.delete(ref); } return out; }
/** Every texture the setting has reached (marked or swept) that is still alive, and how many are crisp — for checks. */
export function textureFilterStats() {
  const list = alive();
  return { mode: getTextureFilter(), textures: list.length, crisp: list.filter(t => t.magFilter === F.NEAREST).length, smooth: list.filter(t => t.magFilter !== F.NEAREST).length };
}
/** Never touched (text, UI, noise, impostor atlases drawn on ordinary materials). Works on a texture or a material. */
export function markSmooth(texOrMat) {
  if (!texOrMat) return texOrMat;
  texOrMat.userData ??= {}; texOrMat.userData[TAG] = 'smooth';
  return texOrMat;
}

/** Is this texture a painted colour picture we may make crisp? (slot = where a material holds it; null = asked directly) */
export function isPaintedTexture(tex, material = null, slot = null) {
  if (!tex || !tex.isTexture) return false;
  const tag = tex.userData?.[TAG];
  if (tag === 'smooth') return false;
  if (tag === 'painted') return true;
  if (material?.userData?.[TAG] === 'smooth') return false;
  if (tex.isRenderTargetTexture || tex.isDepthTexture || tex.isFramebufferTexture || tex.isVideoTexture || tex.isCubeTexture
    || tex.isDataTexture || tex.isData3DTexture || tex.isDataArrayTexture || tex.isCompressedTexture || tex.isCompressedArrayTexture) return false;
  if (material && (material.isShaderMaterial || material.isRawShaderMaterial || material.isSpriteMaterial || material.isPointsMaterial
    || material.isLineBasicMaterial || material.isMeshMatcapMaterial || material.isShadowMaterial || material.isMeshDepthMaterial || material.isMeshDistanceMaterial)) return false;
  if (material && ((material.blending ?? 1) !== 1 || (material.transparent && material.depthWrite === false))) return false;
  if (slot != null && !COLOR_SLOTS.includes(slot)) return false;
  if (isCanvas(tex)) return false;   // drawn by code (gradients, labels): only its maker knows — markPainted opts in
  // a texture authored crisp already (pixel-art post, a nearest data atlas) is someone's choice: leave it as it came
  const orig = tex.userData?.texfilterOrig?.mag ?? tex.magFilter;
  if (orig === F.NEAREST && tag !== 'painted') return false;
  return true;
}

/**
 * Set one texture's filters for a mode. Returns true when something changed. A texture already on the GPU is re-sent
 * (three only sets filters at upload) — only when it still has its picture.
 */
export function filterTexture(tex, m = getTextureFilter(), force = false) {
  if (!tex || !tex.isTexture) return false;
  if (!force && !isPaintedTexture(tex)) return false;
  tex.userData ??= {};
  const orig = (tex.userData.texfilterOrig ??= { mag: tex.magFilter, min: tex.minFilter });
  let mag, min;
  if (m === CRISP) {
    mag = F.NEAREST;
    // keep a mip chain when the texture has one (or can make one); a texture with no mips keeps its own shrink filter
    min = (tex.generateMipmaps !== false || tex.mipmaps?.length > 1) && orig.min !== F.LINEAR && orig.min !== F.NEAREST ? CRISP_MIN : orig.min;
  } else {
    mag = orig.mag === F.NEAREST ? F.LINEAR : orig.mag;   // a crisp-authored painted atlas still blends in Smooth
    min = orig.min;
  }
  if (tex.magFilter === mag && tex.minFilter === min) { tex.userData.texfilterMode = m; return false; }
  tex.magFilter = mag; tex.minFilter = min; tex.userData.texfilterMode = m;
  const img = tex.image;
  const hasPicture = !!img && (img.width > 0 || img.data || img.videoWidth > 0);
  if (tex.version > 0 && hasPicture) tex.needsUpdate = true;
  return true;
}

function isCanvas(tex) {
  if (tex.isCanvasTexture) return true;
  const img = tex.image;
  return !!img && ((typeof HTMLCanvasElement !== 'undefined' && img instanceof HTMLCanvasElement) || (typeof OffscreenCanvas !== 'undefined' && img instanceof OffscreenCanvas));
}

function eachTexture(material, fn) {
  for (const slot of Object.keys(material)) {
    const t = material[slot];
    if (t && t.isTexture) fn(t, slot);
  }
}

/**
 * Apply a mode to a whole model / scene, one material, one texture, or a list of those. Painted colour pictures only
 * (see the top of the file). Returns how many textures changed.
 */
export function applyTextureFilter(target, m = getTextureFilter()) {
  if (!target) return 0;
  if (Array.isArray(target)) return target.reduce((n, t) => n + applyTextureFilter(t, m), 0);
  if (target.isTexture) { if (!isPaintedTexture(target)) return 0; remember(target); return filterTexture(target, m) ? 1 : 0; }
  const seen = new Set(); let n = 0;
  const doMaterial = mat => {
    if (!mat || seen.has(mat)) return; seen.add(mat);
    eachTexture(mat, (t, slot) => { if (isPaintedTexture(t, mat, slot)) { remember(t); if (filterTexture(t, m)) n++; } });
  };
  if (target.isMaterial) { doMaterial(target); return n; }
  if (typeof target.traverse === 'function') {
    target.traverse(o => { const ms = o.material; if (Array.isArray(ms)) ms.forEach(doMaterial); else doMaterial(ms); });
  }
  return n;
}

/**
 * Keep one or more roots (a game's scene, an overlay scene) on the current mode: tick(now) in the frame loop sweeps
 * every `every` ms (and at once after a change), so models that load later follow without each loader knowing.
 */
export function trackTextureFilter(roots, { every = 1500 } = {}) {
  const list = Array.isArray(roots) ? roots : [roots];
  let last = -Infinity, dirty = true;
  const off = onTextureFilter(() => { dirty = true; });
  const sweep = () => list.reduce((n, r) => n + applyTextureFilter(r), 0);
  return {
    sweep,
    tick(now = (globalThis.performance?.now?.() ?? Date.now())) {
      if (!dirty && now - last < every) return 0;
      last = now; dirty = false;
      return sweep();
    },
    add(root) { if (root && !list.includes(root)) { list.push(root); dirty = true; } },
    dispose() { off(); list.length = 0; },
  };
}

/** For tests: forget the cached mode and the marked textures. */
export function _resetTextureFilter() { mode = null; painted.clear(); marked = new WeakSet(); listeners.clear(); }
