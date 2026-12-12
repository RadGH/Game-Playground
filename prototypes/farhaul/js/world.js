// Farhaul — the realm on screen: Realm Kit's createRealmView (realmkit/js/view.js: the world to the horizon, towns,
// Tree Kit trees with felling, Biome Kit grass and rocks, the walker, the corner map and the full map) with the game's
// choices — the realm's size, the settler's look, the walker's speeds from tuning, no travel from the map — and the
// start spot.
//
//   const world = await createWorld({ canvas, seed, treeEdits, tune, onStage, onMapGo, onMapClose })
//   everything createRealmView gives (realm, ctl, trees, detail, towns, maps, hero, edits, ready, frame, placeWalker,
//   addColliders, screenshot…), plus:
//   world.landingFace(at)        → [x, z] the Landing's middle when `at` is within 400 m of it (face the town), else null
//   world.landing()              → [x, y, z] the start spot: just outside the Landing's gate (Realm Kit's start-town slot,
//                                  within 300 m of the middle — H0)
//   world.swingBody(x, z)        the settler turns to (x, z) and swings (the chop / pick swing)
//   world.setSpeeds()            the walker's speeds again from tuning (the tuning panel)
import { createRealmView, STAGES as RK_STAGES } from '../../../realmkit/js/view.js';

/** The realm's size in metres (8 km since H0): set in js/sim/world.js, so the worker and a co-op server read the same. */
import { REALM_SIZE } from './sim/world.js';
export { REALM_SIZE };
/** The realm's brief: 8 km takes Realm Kit's small-realm defaults (rings of provinces from the middle, the fantasy
 *  provinces past 3 km, two villages, an outpost, four farmsteads) and names its start-town slot the Landing. */
export const REALM_BRIEF = { size: REALM_SIZE, start: { name: 'The Landing' } };

/** The settler's look: a plain work suit (coveralls, gloves, boots) with a wood axe. No medieval gear (design §0). */
export const SETTLER_LOOK = { body: 'male', items: ['farm_coveralls', 'farm_coverall_gloves', 'farm_coverall_legs', 'farm_black_boots', 'tool_axe'] };

export const STAGES = { ...RK_STAGES, traveller: 'Your settler' };

export async function createWorld({ canvas, seed, treeEdits = null, tune, quality = null, onStage = () => {}, onMapGo = () => {}, onMapClose = () => {} }) {
  const speeds = () => ({ run: tune('walk.runSpeed'), walk: tune('walk.walkSpeed') });
  const view = await createRealmView({ canvas, seed, brief: REALM_BRIEF, quality, treeEdits, hero: { look: SETTLER_LOOK }, speeds: speeds(), travel: false, onStage, onMapGo, onMapClose });
  const { realm } = view;

  /** Just outside the Landing's gate (Realm Kit's start-town slot; else the town nearest the middle), on dry, gentle ground. */
  function landing() {
    const mid = realm.size / 2;
    const towns0 = (realm.settlements?.() || []).slice().sort((a, b) => Math.hypot(a.x - mid, a.z - mid) - Math.hypot(b.x - mid, b.z - mid));
    const t = realm.startTown?.() || towns0[0];
    let x = mid, z = mid;
    if (t) {
      const g = t.gates?.[0];
      if (g) { const l = Math.hypot(g.ox || 0, g.oz || 0) || 1; x = g.x + (g.ox || 0) / l * 14; z = g.z + (g.oz || 0) / l * 14; }
      else { x = t.x + (t.R || 60) + 12; z = t.z; }
    }
    // spiral out to the first dry spot that isn't steep
    for (let r = 0; r < 600; r += 6) {
      for (let a = 0; a < (r ? 12 : 1); a++) {
        const px = x + Math.cos(a / 12 * Math.PI * 2) * r, pz = z + Math.sin(a / 12 * Math.PI * 2) * r;
        if (realm.waterAt(px, pz) !== null) continue;
        const h = realm.groundAt(px, pz), s = Math.abs(realm.groundAt(px + 2, pz) - h) + Math.abs(realm.groundAt(px, pz + 2) - h);
        if (s < 0.8) return [Math.round(px * 100) / 100, Math.round(h * 100) / 100, Math.round(pz * 100) / 100];
      }
    }
    return [x, realm.groundAt(x, z), z];
  }

  /** Where the Landing's middle is ([x, z]) when `at` is near it (within 400 m), so the settler starts facing the town. */
  function landingFace(at) {
    const t = realm.startTown?.(); if (!t) return null;
    return Math.hypot(t.x - at[0], t.z - at[2]) < 400 ? [t.x, t.z] : null;
  }

  return Object.assign(view, { landing, landingFace, swingBody: view.swing, setSpeeds: () => view.ctl.setSpeeds(speeds()) });
}
