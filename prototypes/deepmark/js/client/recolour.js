// Deepmark — a monster drawn in other colours on an existing body (round D11). The owner's D10 note: Morrowmaw the
// Duskwater Wyrm wore the Cinder Wyrm's orange — a sea wyrm should be sea-green. A monster row (data/bosses.json
// `monsters`, Oathwild's rows or Deepmark's variants laid over them in memory) may carry
//   "recolour": { "hue": "#1f8f86", "mix": 0.9, "sat": 1, "val": 1 }
// and every body drawn for it gets its colours turned to that hue. Drawing only; the rules are unchanged.
//
// The hook itself moved to the Model Library on 2026-12-11 so every game and kit can use it (and name variants from
// its data/recolours.json): model-library/js/recolour.js. This door keeps Deepmark's imports working unchanged.
//   recolourOf(rules, defId)      → the row's recolour spec or null
//   recolourBody(group, spec)     → materials cloned for this body and patched (safe to call again: done once a material)
export { recolourOf, recolourBody } from '../../../../model-library/js/recolour.js';
