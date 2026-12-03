// Fauna Kit — young farm animals by bone scale (three.js; Larkfield round 3, F3). A calf is NOT a small cow: its head is
// big for its body and its legs long. So we take the adult's own rigged model, shrink the whole body, then grow the head
// bone and the leg chains back up (Larkfield PLAN §4.5: head × 1.3, legs × 1.15, body × 0.55), stand it on its feet
// again and walk it on the same four-leg gait. No new model, no cost. If one reads wrong, the fal fix is listed in the
// README ("Young animals") for the owner — nothing is bought here.
//
//   import { loadYoung, YOUNG } from '<playground>/faunakit/js/young.js';
//   const calf = await loadYoung('calf', { groundAt });      // = loadAnimal('fa_cow', { young: YOUNG.calf.scale })
//   scene.add(calf.group);  every frame: move calf.group, then calf.update(dt)
//   chick / duckling are birds: makeBird('chick') / makeBird('duckling') (js/birds.js)
//
//   youngBones(model, rig, { head, legs, body, neck }) — the bone scaling on any rigged model already in the scene
import { loadAnimal, youngBones, reground } from './models.js';
export { youngBones, reground };

export const YOUNG_DEFAULT = Object.freeze({ head: 1.3, legs: 1.15, body: 0.55, neck: 1 });
/** Each young one: the adult model it is made from, its scale numbers (tuned per kind after a look), true size note. */
export const YOUNG = Object.freeze({
  calf:   { label: 'Calf',   adult: 'fa_cow',   kind: 'cow',   scale: { head: 1.3, legs: 1.15, body: 0.55 }, real: 'about 0.8 m at the shoulder at a few weeks' },
  lamb:   { label: 'Lamb',   adult: 'fa_sheep', kind: 'sheep', scale: { head: 1.3, legs: 1.2, body: 0.5 }, real: 'about 0.45 m at the shoulder' },
  piglet: { label: 'Piglet', adult: 'fa_pig',   kind: 'pig',   scale: { head: 1.3, legs: 1.1, body: 0.4 }, real: 'about 0.25 m at the shoulder' },
  kid:    { label: 'Kid',    adult: 'fa_goat',  kind: 'goat',  scale: { head: 1.3, legs: 1.2, body: 0.5 }, real: 'about 0.4 m at the shoulder' },
  foal:   { label: 'Foal',   adult: 'fa_pony',  kind: 'horse', scale: { head: 1.25, legs: 1.3, body: 0.6 }, real: 'a foal is mostly legs: about 1 m at the withers' },
});

/** A young one of a farm kind (calf, lamb, piglet, kid, foal), walking on the gait. */
export function loadYoung(name, opts = {}) {
  const Y = YOUNG[name]; if (!Y) throw new Error('faunakit: unknown young animal ' + name);
  return loadAnimal(Y.adult, { ...opts, young: { ...YOUNG_DEFAULT, ...Y.scale, ...(opts.scale || {}) } });
}
