// Painted glow (R6.7, 2026-12-16): every tint the renderer puts on a body — the hit flash, the orange wind-up tell, a
// burn, the calm gold, the ice blue, a giant ghost's hint — is an emissive colour. three.js ADDS the emissive as one flat
// colour over the whole body. The fal / Model Library / Tabard paintings are dark in linear light (a leather coat is
// ~0.03), so on a night street a 0.26 white flash or a 0.5 orange burn was ten times brighter than the painting under
// it: the body read as a flat tan / grey / white cut-out (R5's burning Rook Thug, R0's flat Halvenhold and Saltmere
// foes). The cause was actors.js `tint` adding flat emissive; the cure is here, at the material: the emissive is
// multiplied by the body's own painted colour (after the map and any recolour) — the painting lit in that colour, so
// a light part glows brighter than a dark one and the painting always reads through the tint.
//
//   paintedGlow(material)  → the same material, patched once (chained with any onBeforeCompile already on it, e.g. a
//                            recolour; its own program-cache key, so it is compiled with the body behind the loading cover)
//   glowRgb(albedo, emissive, light) → the same maths in plain JS: one painted colour lit by `light` with that emissive
//                            (tests check every tint keeps a painting's contrast on a night street)
//
// GLOW.floor keeps a little of the colour on black paint (a tell still shows on a black cloak); GLOW.k scales the rest.
export const GLOW = { floor: 0.12, k: 2.4 };

const LINE = `#include <emissivemap_fragment>
  totalEmissiveRadiance *= ${GLOW.floor.toFixed(3)} + ${GLOW.k.toFixed(3)} * diffuseColor.rgb;   // wr painted glow (R6.7)`;

/** Patch a body material so its emissive lights its painting instead of covering it. Safe to call again. */
export function paintedGlow(m) {
  // (a material with its own emissive map already glows through a picture: left as it is)
  if (!m || m.userData?.wrGlow || m.isShaderMaterial || !m.emissive || m.emissiveMap) return m;
  const prev = m.onBeforeCompile;
  const own = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
  const prevKey = own ? m.customProgramCacheKey.bind(m) : null;
  const prevSrc = prev ? prev.toString() : '';
  m.onBeforeCompile = function (shader, renderer) {
    prev?.call(this, shader, renderer);
    if (!shader.fragmentShader.includes('wr painted glow')) shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', LINE);
  };
  m.customProgramCacheKey = () => `${prevKey ? prevKey() : prevSrc}|wrGlow`;
  m.userData.wrGlow = true;
  m.needsUpdate = true;
  return m;
}

/**
 * One painted colour on screen-side terms (linear RGB, before tone mapping): lit diffuse + emissive. `glow` true = the
 * painted glow above, false = three's flat add (what R5 drew). albedo / emissive [r, g, b] (emissive already × intensity).
 */
export function glowRgb(albedo, emissive, light = 1, glow = true) {
  return albedo.map((a, i) => a * light + emissive[i] * (glow ? GLOW.floor + GLOW.k * a : 1));
}
