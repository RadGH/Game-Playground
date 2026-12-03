// Fauna Kit — young farm animals (three.js; Larkfield round 3, F3). A calf is NOT a small cow: its head is big for its
// body, its legs long, and it has no horns. Two ways, best first:
//   1. its OWN model (calf, kid, foal — fal.ai, 2026-12-03): the adult's picture redrawn as its young (FLUX Kontext edit:
//      no horns, floppy ears, short fuzzy mane, long thin legs), modelled by Tripo P1 and rigged with our four-leg rig
//      (faunakit/tools/young-models.mjs). A row of data/rigs.json "models" (YOUNG[kind].model).
//   2. bone scale on the adult's own rigged model (the fallback, and the only way for lamb and piglet, which read right):
//      shrink the whole body, grow the head bone and the leg chains back up (Larkfield PLAN §4.5: head × 1.3, legs ×
//      1.15, body × 0.55), stand it on its feet again. Used when the young model is missing or fails to load, or on ask.
// Either way it walks on the same four-leg gait.
//
//   import { loadYoung, YOUNG } from '<playground>/faunakit/js/young.js';
//   const calf = await loadYoung('calf', { groundAt });      // = loadAnimal('fa_calf'), else loadAnimal('fa_cow', { young })
//   const old = await loadYoung('calf', { bones: true });     // force the bone-scaled adult
//   scene.add(calf.group);  every frame: move calf.group, then calf.update(dt)     calf.how → 'model' | 'bones'
//   chick / duckling are birds: makeBird('chick') / makeBird('duckling') (js/birds.js)
//
//   youngBones(model, rig, { head, legs, body, neck }) — the bone scaling on any rigged model already in the scene
import { loadAnimal, youngBones, reground, RIGS } from './models.js';
export { youngBones, reground };

export const YOUNG_DEFAULT = Object.freeze({ head: 1.3, legs: 1.15, body: 0.55, neck: 1 });
/** Each young one: its own model (if any), the adult it is scaled from otherwise, its scale numbers, true size note. */
export const YOUNG = Object.freeze({
  calf:   { label: 'Calf',   model: 'fa_calf', adult: 'fa_cow',   kind: 'cow',   scale: { head: 1.3, legs: 1.15, body: 0.55 }, real: 'about 0.8 m at the shoulder at a few weeks' },
  lamb:   { label: 'Lamb',                     adult: 'fa_sheep', kind: 'sheep', scale: { head: 1.3, legs: 1.2, body: 0.5 }, real: 'about 0.45 m at the shoulder' },
  piglet: { label: 'Piglet',                   adult: 'fa_pig',   kind: 'pig',   scale: { head: 1.3, legs: 1.1, body: 0.4 }, real: 'about 0.25 m at the shoulder' },
  kid:    { label: 'Kid',    model: 'fa_kid',  adult: 'fa_goat',  kind: 'goat',  scale: { head: 1.3, legs: 1.2, body: 0.5 }, real: 'about 0.4 m at the shoulder' },
  foal:   { label: 'Foal',   model: 'fa_foal', adult: 'fa_pony',  kind: 'horse', scale: { head: 1.25, legs: 1.3, body: 0.6 }, real: 'a foal is mostly legs: about 1 m at the withers' },
});

/** A young one of a farm kind (calf, lamb, piglet, kid, foal), walking on the gait. opts.bones = true skips its own model. */
export async function loadYoung(name, opts = {}) {
  const Y = YOUNG[name]; if (!Y) throw new Error('faunakit: unknown young animal ' + name);
  const { bones = false, scale, ...rest } = opts;
  if (Y.model && !bones && !scale && RIGS.models[Y.model]) {
    try { const a = await loadAnimal(Y.model, rest); a.how = 'model'; return a; }
    catch (e) { console.warn(`faunakit: ${Y.model} did not load (${e.message}) — using the bone-scaled ${Y.adult}`); }
  }
  const a = await loadAnimal(Y.adult, { ...rest, young: { ...YOUNG_DEFAULT, ...Y.scale, ...(scale || {}) } });
  a.how = 'bones'; return a;
}
