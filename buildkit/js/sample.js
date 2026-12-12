// Build Kit — a big sample base for measuring (the H2 acceptance: "a 2,000-piece base"): a street grid of two-storey
// houses in all three looks, each built piece by piece through the base's own rules (foundations, walls with doors and
// windows, an upper floor, upper walls, roofs; fences and light posts along the streets; a ramp to an upper deck now
// and then). Pure; same numbers → the same base.
//
//   sampleBase(base, { pieces: 2000, seed: 1 }) → { placed, refused: [reason…] }
const TIERS = ['timber', 'stone', 'alloy'];

export function sampleBase(base, { pieces: want = 2000, seed = 1 } = {}) {
  let s = seed >>> 0 || 1;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const refused = [];
  let placed = 0;
  const add = row => { if (placed >= want) return false; const r = base.add(row); if (r.ok) placed++; else refused.push(r.reason + ' ' + JSON.stringify(row)); return r.ok; };
  // houses 2 × 2 squares on a 4-square pitch (two street squares between them)
  for (let n = 0; placed < want && n < 400; n++) {
    const side = Math.ceil(Math.sqrt(want / 40)) + 1, hx = (n % side) * 4, hz = Math.floor(n / side) * 4, tier = TIERS[n % 3], up = TIERS[(n + 1 + (rnd() < 0.5 ? 1 : 0)) % 3];
    const cells = [[hx, hz], [hx + 1, hz], [hx, hz + 1], [hx + 1, hz + 1]];
    for (const [i, j] of cells) add([i, j, 0, 0, n % 4 === 3 ? 'foundation-mid' : 'foundation-low', tier]);
    // the outline's eight edges: [i, j, face]
    const ring = [[hx, hz, 0], [hx + 1, hz, 0], [hx + 1, hz, 1], [hx + 1, hz + 1, 1], [hx, hz + 1, 2], [hx + 1, hz + 1, 2], [hx, hz, 3], [hx, hz + 1, 3]];
    ring.forEach(([i, j, f], e) => add([i, j, 0, f, e === 4 ? 'wall-door' : e === 2 || e === 6 ? 'wall-window' : 'wall', tier]));
    for (const [i, j] of cells) add([i, j, 1, 0, 'floor', tier]);
    ring.forEach(([i, j, f], e) => add([i, j, 1, f, e % 3 === 0 ? 'wall-window' : 'wall', up]));
    // the roof: four sloped quarters rising to the middle, or flat with a half-wall parapet
    if (n % 2 === 0) cells.forEach(([i, j], q) => add([i, j, 2, [2, 3, 1, 0][q], 'roof-corner', up]));     // each rises to the middle
    else { for (const [i, j] of cells) add([i, j, 2, 0, 'roof-flat', up]); ring.forEach(([i, j, f]) => add([i, j, 2, f, 'wall-half', up])); }
    // the yard: a fence run and a light post in front
    add([hx, hz + 3, 0, 0, 'fence', tier]); add([hx + 1, hz + 3, 0, 0, 'gate', tier]); add([hx + 2, hz + 3, 0, 0, 'light', up]);
  }
  return { placed, refused };
}
