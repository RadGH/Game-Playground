// Fellhost — the NEAR tier: a small pool of full Tabard characters (real skeletons, the real clips, cloth capes) per
// troop type, handed to the soldiers nearest the camera. Each pooled character fades in / out with the same screen
// dither as the mid tier (complementary pixels), so a soldier changes tier without a pop.
import * as THREE from 'three';
import { DITHER_GLSL } from './army-mid.js';
import { troopCharacter } from './troop-look.js';

const patched = new WeakSet();
const ownerOf = new WeakMap();      // material → the actor whose fade it carries
const unpatched = new WeakMap();     // material → its own onBeforeCompile / cache key from before the dither patch
/** A copy of a material for one actor: same textures, same shader program (same cache key), its own uniforms. */
function ownCopy(m) {
  const c = m.clone();
  const b = unpatched.get(m);         // the copy is patched on its own (never twice)
  c.onBeforeCompile = b ? b.prev : m.onBeforeCompile; c.customProgramCacheKey = b ? b.prevKey : m.customProgramCacheKey;
  const { fhFade, ...rest } = m.userData; void fhFade; c.userData = rest;
  return c;
}
/**
 * Give every material of a character the dither fade; the fade is set per character right before it is drawn.
 * F1.3 (owner 2026-12-05: "your own troops turn TRANSPARENT at about 30 ft"): Tabard soldiers of one troop type SHARE
 * their materials (shared body paint), and three.js uploads a material's uniforms only when the material changes
 * between two draws — so every near soldier drawn after the first used the FIRST one's fade. A soldier fading out
 * (0.3) made all its pool-mates draw 30 % of their pixels while their baked copies were already switched off: see-
 * through soldiers around the near / mid boundary. Each actor now owns its materials (clones: same textures and
 * program, no new shader compile).
 */
export function addDitherFade(group, fadeRef) {
  group.traverse(o => {
    if (!o.isMesh) return;
    let mats = Array.isArray(o.material) ? o.material : [o.material];
    // (globalThis.FH_SHARED_NEAR_MATS: the old shared-material behaviour, for tools/check-tiers.mjs --old)
    if (!globalThis.FH_SHARED_NEAR_MATS && mats.some(m => ownerOf.has(m) && ownerOf.get(m) !== fadeRef)) {
      mats = mats.map(m => (ownerOf.has(m) && ownerOf.get(m) !== fadeRef ? ownCopy(m) : m));
      o.material = Array.isArray(o.material) ? mats : mats[0];
    }
    for (const m of mats) ownerOf.set(m, fadeRef);
    for (const m of mats) {
      if (!patched.has(m)) {
        patched.add(m);
        const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
        unpatched.set(m, { prev, prevKey });
        m.userData.fhFade = { value: 1 };
        m.onBeforeCompile = function (sh, r) {
          if (prev) prev.call(this, sh, r);
          sh.uniforms.uFhFade = m.userData.fhFade;
          sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float uFhFade;\n${DITHER_GLSL}\nvoid main() {\n  if (uFhFade < 0.999 && fhHash(gl_FragCoord.xy) < 1.0 - uFhFade) discard;`);
        };
        m.customProgramCacheKey = function () { return prevKey.call(this) + '|fh-near'; };
        m.needsUpdate = true;
      }
    }
    const before = o.onBeforeRender;
    o.onBeforeRender = function (...a) {
      if (before) before.apply(this, a);
      for (const m of mats) { m.userData.fhFade.value = fadeRef.fade; m.uniformsNeedUpdate = true; }
    };
  });
}

/** A pool of `size` near characters for one troop type. */
export async function createNearPool(troop, { faction, size, scene, onBuilt, texSize = 512 }) {
  const actors = [];
  for (let k = 0; k < size; k++) {
    const c = await troopCharacter(troop, { faction, texSize, body: troop.look?.body === 'mixed' ? (k % 3 === 2 ? 'female' : 'male') : null });
    const a = { c, fade: 0, soldier: -1, leaving: false, act: -1, actT: -1 };
    addDitherFade(c.group, a);
    c.group.visible = false;
    scene.add(c.group);
    actors.push(a);
    onBuilt?.(k + 1, size);
  }
  return { troop, actors };
}

export const NEAR_ACT = ['idle', 'walk', 'run', 'attack', 'hit', 'die', 'attack'];   // battle ACT index → clip
