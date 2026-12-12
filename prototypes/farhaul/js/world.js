// Farhaul — the realm on screen: Realm Kit's createRealmView (realmkit/js/view.js: the world to the horizon, towns,
// Tree Kit trees with felling, Biome Kit grass and rocks, the walker, the corner map and the full map) with the game's
// choices — the realm's size, the settler's look, the walker's speeds from tuning, no travel from the map — and the
// start spot.
//
//   const world = await createWorld({ canvas, seed, treeEdits, tune, onStage, onMapGo, onMapClose })
//   everything createRealmView gives (realm, ctl, trees, detail, towns, maps, hero, edits, ready, frame, placeWalker,
//   addColliders, screenshot…), plus:
//   world.landing()              → [x, y, z] the start spot (beside the town nearest the middle; H0 adds the Landing)
//   world.swingBody(x, z)        the settler turns to (x, z) and swings (the chop / pick swing)
//   world.setSpeeds()            the walker's speeds again from tuning (the tuning panel)
import { createRealmView, STAGES as RK_STAGES } from '../../../realmkit/js/view.js';

/** The realm's size in metres. 32 km for now; H0 (Realm Kit small realms) brings it to 8 km (8192). The one place it is set. */
export const REALM_SIZE = 32768;

/** The settler's look: a plain work suit (coveralls, gloves, boots) with a wood axe. No medieval gear (design §0). */
export const SETTLER_LOOK = { body: 'male', items: ['farm_coveralls', 'farm_coverall_gloves', 'farm_coverall_legs', 'farm_black_boots', 'tool_axe'] };

export const STAGES = { ...RK_STAGES, traveller: 'Your settler' };

export async function createWorld({ canvas, seed, treeEdits = null, tune, quality = null, onStage = () => {}, onMapGo = () => {}, onMapClose = () => {} }) {
  const speeds = () => ({ run: tune('walk.runSpeed'), walk: tune('walk.walkSpeed') });
  const view = await createRealmView({ canvas, seed, brief: { size: REALM_SIZE }, quality, treeEdits, hero: { look: SETTLER_LOOK }, speeds: speeds(), travel: false, onStage, onMapGo, onMapClose });
  const { realm } = view;

  /** Beside the town nearest the middle (a placeholder for the Landing, H0), on dry, gentle ground. */
  function landing() {
    const mid = realm.size / 2;
    const towns0 = (realm.settlements?.() || []).slice().sort((a, b) => Math.hypot(a.x - mid, a.z - mid) - Math.hypot(b.x - mid, b.z - mid));
    const t = towns0[0];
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

  return Object.assign(view, { landing, swingBody: view.swing, setSpeeds: () => view.ctl.setSpeeds(speeds()) });
}
