// Far Wilds — Realm Kit draws to the horizon with a logarithmic depth buffer (realmkit/js/view.js), and every built-in
// three.js material follows it by itself. The Spell Kit's and Oathwild's own effect shaders (ShaderMaterial) were written
// for a plain depth buffer, so in the realm their pieces would hide behind the ground or show through hills. This lays the
// same log depth into any ShaderMaterial that has none of its own: the vertex shader passes w on, the fragment shader
// writes the log depth first thing (so an early return or discard still has it). Once, before anything compiles.
// (Programs are keyed by their shader text, so the patched shaders are built once like any other.)
import * as THREE from 'three';

// (C2, owner 12-28 "the spells have basically no effects": three r186 renamed USE_LOGDEPTHBUF to
// USE_LOGARITHMIC_DEPTH_BUFFER, so this patch compiled itself out and every effect was hidden behind the ground by the
// depth test — it now follows either name)
const LD_IF = '#if defined(USE_LOGDEPTHBUF) || defined(USE_LOGARITHMIC_DEPTH_BUFFER)\n';
const V_DECL = 'varying float fwLogDepth;\n';
const F_DECL = 'uniform float logDepthBufFC;\nvarying float fwLogDepth;\n';

/** Put `body` just inside `void main() {` (first) or just before the closing brace of main (last). */
function intoMain(src, body, where) {
  const m = /void\s+main\s*\(\s*(void)?\s*\)\s*\{/.exec(src);
  if (!m) return null;
  if (where === 'first') { const i = m.index + m[0].length; return src.slice(0, i) + '\n' + body + '\n' + src.slice(i); }
  // the brace that closes main: walk from its opening brace
  let depth = 0;
  for (let i = m.index + m[0].length - 1; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(0, i) + '\n' + body + '\n' + src.slice(i);
  }
  return null;
}

export function patchShader(shader) {
  if (/logdepthbuf|gl_FragDepth|fwLogDepth/.test(shader.vertexShader + shader.fragmentShader)) return false;
  const v = intoMain(shader.vertexShader, '  fwLogDepth = 1.0 + gl_Position.w;', 'last');
  const f = intoMain(shader.fragmentShader, '  gl_FragDepth = log2(fwLogDepth) * logDepthBufFC * 0.5;', 'first');
  if (!v || !f) return false;
  shader.vertexShader = LD_IF + V_DECL + '#endif\n' + v.replace('  fwLogDepth = 1.0 + gl_Position.w;', LD_IF + '  fwLogDepth = 1.0 + gl_Position.w;\n#endif');
  shader.fragmentShader = LD_IF + F_DECL + '#endif\n' + f.replace('  gl_FragDepth = log2(fwLogDepth) * logDepthBufFC * 0.5;', LD_IF + '  gl_FragDepth = log2(fwLogDepth) * logDepthBufFC * 0.5;\n#endif');
  return true;
}

let installed = false;
export function installLogDepth() {
  if (installed) return; installed = true;
  const base = THREE.ShaderMaterial.prototype.onBeforeCompile;
  // a material that sets its own onBeforeCompile keeps it (that one is its own business); every other ShaderMaterial
  // (not RawShaderMaterial: no defines are added to those) goes through the patch
  THREE.ShaderMaterial.prototype.onBeforeCompile = function fwLogDepthPatch(shader, renderer) {
    if (!this.isRawShaderMaterial && renderer?.capabilities?.logarithmicDepthBuffer) patchShader(shader);
    return base?.call(this, shader, renderer);
  };
}
