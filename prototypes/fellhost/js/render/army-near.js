// Fellhost — the NEAR tier: a small pool of full Tabard characters (real skeletons, the real clips, cloth capes) per
// troop type, handed to the soldiers nearest the camera. Each pooled character fades in / out with the same screen
// dither as the mid tier (complementary pixels), so a soldier changes tier without a pop.
import * as THREE from 'three';
import { DITHER_GLSL } from './army-mid.js';
import { troopCharacter } from './troop-look.js';

const owned = new WeakMap();        // a material this file made → the actor it belongs to
/** A copy of a material for one actor: same textures, same shader program (same cache key), its own uniforms. */
function ownCopy(m) {
  const c = m.clone();
  c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.userData = { ...m.userData };
  return c;
}
/**
 * Give a character the dither fade; the fade is set per character right before it is drawn. Every material is first
 * COPIED for this character, and only the copies are patched — two owner reports came from patching shared ones:
 *  · F1.3 ("your own troops turn TRANSPARENT at about 30 ft"): Tabard soldiers of one troop type share materials, and
 *    three.js uploads a material's uniforms only when the material changes between two draws — so the near soldiers
 *    drawn after the first used the FIRST one's fade: see-through soldiers around the near / mid hand-over.
 *  · F1.7 ("his HORSE disappeared but the character kept the riding animation, floating"): the Fauna Kit horse's
 *    materials are shared by every clone of the model — the captain's horse too — so a near-tier rider fading out
 *    (fade 0) dithered the CAPTAIN's horse away, leaving him sitting on air.
 * The copies keep the same textures and the same shader program (same cache key): no new compile, no new texture.
 * (globalThis.FH_SHARED_NEAR_MATS = the old patch-in-place behaviour, for tools/check-tiers.mjs --old.)
 */
// (2026-12-22, Crownmarch R12: "the side's colour must show on every tier") the livery pieces — the same ones the bake
// marks for the mid / far tiers (vat-bake.js: capes, tabards, shields, banners, surcoats, mantles, and Tabard pieces flagged
// `livery`, the future sets' shoulder plates and hoods) — take the soldier's side colour in the near tier too, laid on from
// the cloth's brightness exactly as the mid tier's shader does. Before, a full Tabard soldier wore its faction's own colours
// (every seat's near soldiers in the shared look's red; a Vanguard's off-white shoulder plates with no side colour at all).
const TEAM_RX = /cape|tabard|shield|banner|surcoat|mantle/i;
const isLivery = o => TEAM_RX.test(o.name) || !!o.userData?.livery;
export function addDitherFade(group, fadeRef) {
  fadeRef.team ||= new THREE.Vector4(1, 1, 1, 0);            // rgb = the side's colour, w = 1 when set (setNearTeam)
  group.traverse(o => {
    if (!o.isMesh) return;
    const team = isLivery(o);
    const arr = Array.isArray(o.material) ? o.material : [o.material];
    const mats = arr.map(m => (globalThis.FH_SHARED_NEAR_MATS || owned.get(m) === fadeRef ? m : ownCopy(m)));
    o.material = Array.isArray(o.material) ? mats : mats[0];
    for (const m of mats) {
      if (m.userData.fhFade && (owned.get(m) === fadeRef || globalThis.FH_SHARED_NEAR_MATS)) continue;   // already patched
      owned.set(m, fadeRef);
      const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
      m.userData.fhFade = { value: 1 };
      if (team) m.userData.fhTeam = { value: fadeRef.team };
      m.onBeforeCompile = function (sh, r) {
        if (prev) prev.call(this, sh, r);
        sh.uniforms.uFhFade = m.userData.fhFade;
        sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float uFhFade;${team ? '\nuniform vec4 uFhTeam;' : ''}
${DITHER_GLSL}
void main() {
  if (uFhFade < 0.999 && fhHash(gl_FragCoord.xy) < 1.0 - uFhFade) discard;`);
        if (team) {
          sh.uniforms.uFhTeam = m.userData.fhTeam;
          const at = sh.fragmentShader.includes('#include <alphamap_fragment>') ? '#include <alphamap_fragment>' : '#include <emissivemap_fragment>';
          sh.fragmentShader = sh.fragmentShader.replace(at, `{ float fhL = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114));
  diffuseColor.rgb = mix(diffuseColor.rgb, uFhTeam.rgb * (0.45 + fhL * 2.1), uFhTeam.w * 0.9); }
  ${at}`);
        }
      };
      m.customProgramCacheKey = function () { return prevKey.call(this) + (team ? '|fh-near-team' : '|fh-near'); };
      m.needsUpdate = true;
    }
    const before = o.onBeforeRender;
    o.onBeforeRender = function (...a) {
      if (before) before.apply(this, a);
      for (const m of mats) { m.userData.fhFade.value = fadeRef.fade; m.uniformsNeedUpdate = true; }
    };
  });
}
/** The side colour a near character's livery pieces wear (a THREE.Color; null = its own colours). */
export function setNearTeam(fadeRef, color) { if (!fadeRef.team) return; if (color) fadeRef.team.set(color.r, color.g, color.b, 1); else fadeRef.team.w = 0; }

/** A pool of `size` near characters for one troop type. */
export async function createNearPool(troop, { faction, size, scene, onBuilt, texSize = 512, pace = null }) {
  const actors = [];
  for (let k = 0; k < size; k++) {
    if (k && pace) { try { await pace(); } catch { /* a pacing hiccup never breaks a build */ } }
    const c = await troopCharacter(troop, { faction, texSize, pace, body: troop.look?.body === 'mixed' ? (k % 3 === 2 ? 'female' : 'male') : null });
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
