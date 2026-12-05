// Planet Kit — the hook for the Water Kit's sea (waterkit/ is not committed yet, 2026-12-04, so nothing is wired).
//
// Today the sea is drawn by the ground shader (flat at sea level, coloured by the true depth kept per vertex, sun glint
// and sky sheen), and the ship treats sea level as solid ground (it floats there).
//
// When the Water Kit lands, this is where the near sea goes (PLAN.md §2.3, M3):
//   * a tangent-plane patch of water (~2 km round the camera, bent to the planet's curve: y = −d²/2R) drawn with
//     `waterMaterial` from waterkit/js/kit.js, style `styleFor('sea', biomeAt(here))`, faded into the far sea of the
//     ground shader by distance (so there is one sea, never two);
//   * `seaAt(dir)` → the water height and depth for the ship (floating, splashes: `waterRing`) and for walkers (wading,
//     swimming: the Water Kit's own `inWater`).
//
//   createSea({ THREE, scene, gen }) → { update(camPos, sunDir, t), seaAt(dir) }

export function createSea() {
  return {
    available: false,
    update() {},
    /** Water height above sea level here (0) and the depth below it, from the planet generator's true height. */
    seaAt(dir, gen) { const h = gen.heightAt(dir, 0.5); return { level: 0, depth: Math.max(0, -h) }; },
  };
}
