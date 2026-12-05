// Fellhost — the NEAR tier: a small pool of full Tabard characters (real skeletons, the real clips, cloth capes) per
// troop type, handed to the soldiers nearest the camera. Each pooled character fades in / out with the same screen
// dither as the mid tier (complementary pixels), so a soldier changes tier without a pop.
import * as THREE from 'three';
import { DITHER_GLSL } from './army-mid.js';
import { troopCharacter } from './troop-look.js';

const patched = new WeakSet();
/** Give every material of a character the dither fade; the fade is set per character right before it is drawn. */
export function addDitherFade(group, fadeRef) {
  group.traverse(o => {
    if (!o.isMesh) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of mats) {
      if (!patched.has(m)) {
        patched.add(m);
        const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey.bind(m);
        m.userData.fhFade = { value: 1 };
        m.onBeforeCompile = function (sh, r) {
          if (prev) prev.call(this, sh, r);
          sh.uniforms.uFhFade = m.userData.fhFade;
          sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform float uFhFade;\n${DITHER_GLSL}\nvoid main() {\n  if (uFhFade < 0.999 && fhHash(gl_FragCoord.xy) < 1.0 - uFhFade) discard;`);
        };
        m.customProgramCacheKey = () => prevKey() + '|fh-near';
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
