// House Kit — fill a town's decoration slots (js/decor.js) from the Biome Kit and Tree Kit, so the town fits its biome:
// a desert town gets palms and cacti, a taiga town spruces, a broadleaf village oaks (owner 2026-11-30: "tie that into our
// new biome/tree kit system so they can automatically fit the biome"). The kit stands on its own (it imports only
// three.js and itself), so the caller hands it the Biome Kit:
//
//   import { fillDecor, planDecor } from '<path>/housekit/js/decor-biome.js';
//   import * as biomekit from '<path>/biomekit/js/kit.js';                               // (planBiome, buildBiome)
//   const plan = planDecor(res.decor, { biomekit, biome: 'boreal_taiga', seed, groundAt });   // plain data (Biome Kit plan)
//   const group = await fillDecor(res.decor, { biomekit, biome, seed, groundAt, quality });   // → THREE.Group (stats, dispose)
//
// What goes where: yard and street trees are the biome's own trees (its most common species first), sized to the room
// the slot has (canopy = room before a roof); planters get one of its bushes; greens a light planting of its trees,
// bushes, flowers and stones; copses its full planting; the foot of a wall bushes and stones. Same slots + biome + seed
// = the same planting.


const r2 = v => Math.round(v * 100) / 100;
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The decoration as a Biome Kit plan (trees, shrubs, rocks, props) — plain data, no three.js. */
export function planDecor(slots, { biomekit, biome = 'temperate_deciduous', seed = 1, groundAt = () => 0, density = 1 } = {}) {
  const { planBiome } = biomekit;
  const r = rng(seed * 613 + 11);
  // the biome's own planting on a sample patch: its trees (by how common they are), bushes, rocks and props
  const sample = planBiome(biome, { size: 90, seed, density: 1.2 });
  const plan = { id: biome, season: sample.season, trees: [], shrubs: [], deadwood: [], piles: [], rocks: [], props: [], colliders: [] };
  const trees = sample.trees.filter(t => t.state !== 'dead' && t.state !== 'bare'), shrubs = sample.shrubs, rocks = sample.rocks.filter(x => !x.solid || x.size < 1.4), small = sample.props.filter(p => !p.solid);
  const pick = list => list.length ? list[Math.floor(r() * list.length)] : null;
  const at = (s, x, z) => ({ x, z, y: groundAt(x, z) });
  for (const s of slots) {
    const [x, z] = s.at;
    if (s.kind === 'yard tree' || s.kind === 'street tree') {
      const t = pick(trees) || pick(shrubs); if (!t) continue;
      // smaller where the roof is close: canopy room ~ a third of the tree's height
      const room = Math.max(1.2, (s.canopy ?? 6) + 1.5), h = Math.min(t.h, room * 3, s.kind === 'street tree' ? 9 : 11);
      (trees.includes(t) ? plan.trees : plan.shrubs).push({ ...t, ...at(s, x, z), h: r2(h), state: t.state === 'ancient' ? 'mature' : t.state, b: biome });
    } else if (s.kind === 'planter' || s.kind === 'wall foot') {
      const b = pick(shrubs);
      if (b && (s.kind === 'planter' || r() < 0.6)) plan.shrubs.push({ ...b, ...at(s, x, z), b: biome });
      else { const k = pick(rocks) || pick(small); if (k) plan.rocks.push({ ...k, ...at(s, x, z), b: biome }); }
    } else if (s.kind === 'green' || s.kind === 'copse') {
      const half = s.cell / 2, cells = new Set(s.cells.map(([cx, cz]) => `${Math.round(cx * 10)},${Math.round(cz * 10)}`));
      const xs = s.cells.map(c => c[0]), zs = s.cells.map(c => c[1]);
      const x0 = Math.min(...xs) - half, x1 = Math.max(...xs) + half, z0 = Math.min(...zs) - half, z1 = Math.max(...zs) + half;
      const size = Math.max(x1 - x0, z1 - z0), centre = [(x0 + x1) / 2, (z0 + z1) / 2];
      // only on this patch's own cells (a metre in from their edge)
      const inPatch = (px, pz) => { const cx = Math.floor((px - (s.cells[0][0] - half)) / s.cell) * s.cell + s.cells[0][0], cz = Math.floor((pz - (s.cells[0][1] - half)) / s.cell) * s.cell + s.cells[0][1]; return cells.has(`${Math.round(cx * 10)},${Math.round(cz * 10)}`); };
      const keep = (px, pz) => inPatch(px, pz) && inPatch(px + 1, pz) && inPatch(px - 1, pz) && inPatch(px, pz + 1) && inPatch(px, pz - 1);
      const P = planBiome(biome, { size, center: centre, seed: seed * 31 + Math.round(centre[0] * 7 + centre[1] * 13), groundAt, keep, density: (s.kind === 'green' ? 0.35 : 1) * density });
      plan.trees.push(...(s.kind === 'green' ? P.trees.filter(() => r() < 0.5) : P.trees));
      plan.shrubs.push(...P.shrubs); plan.rocks.push(...P.rocks); plan.props.push(...P.props);
      if (s.kind === 'copse') plan.deadwood.push(...P.deadwood);
      plan.colliders.push(...P.colliders);
    }
  }
  return plan;
}

/** Plan and draw the decoration. → THREE.Group with userData.stats / dispose (the Biome Kit's buildBiome, no ground). */
export async function fillDecor(slots, { biomekit, biome = 'temperate_deciduous', seed = 1, groundAt = () => 0, quality = 'medium', wind = null, density = 1 } = {}) {
  const plan = planDecor(slots, { biomekit, biome, seed, groundAt, density });
  const g = await biomekit.buildBiome(plan, { quality, wind, groundAt, ground: false, grass: false });
  g.userData.plan = plan;
  return g;
}
