// House Kit — the review page's place views as plain descriptions (the same ones js/page.js and js/page-walls.js
// build), so node tests can check them without a browser. Keep in step with the page.
export const CULTURE_OF_WALLS = { palisade: 'timber-village', town: 'stone-town', castle: 'market-town', ruin: 'vale-town' };
export const views = {
  street: ({ seed, culture }) => ({
    ground: (x, z) => x * 0.05 + Math.max(0, Math.abs(z) - 3) * 0.1,
    desc: { seed, culture, streets: [{ from: [-42, 0], to: [42, 0], width: 5.5 }], bounds: [-50, -30, 50, 30] },
  }),
  market: ({ seed, culture }) => ({
    ground: (x, z) => x * 0.02 + z * 0.03,
    desc: {
      seed, culture,
      markets: [{ at: [0, 0], size: [26, 20], yaw: 0, shops: ['back', 'left', 'right'] }],
      streets: [{ from: [-40, -14.5], to: [40, -14.5], market: true, sides: 'right' }, { from: [-40, 33], to: [40, 33], width: 5.5, sides: 'right' }, { from: [-34, -14.5], to: [-34, 33], tier: 'lane' }],
      bounds: [-50, -36, 50, 48],
    },
  }),
  village: ({ seed, culture }) => {
    const brook = x => 2.6 * Math.exp(-(((x - 43) / 3.2) ** 2)), g = (x, z) => x * 0.035 + Math.max(0, Math.abs(z) - 3) * 0.09 - brook(x);
    return { ground: g, desc: {
      seed, culture,
      streets: [{ from: [-34, 0], to: [35.6, 0], width: 5.5 }],
      markets: [{ at: [10, 10.25], size: [22, 15], yaw: 0, shops: ['back', 'left', 'right'] }],
      farms: [{ at: [-22, 40], size: [26, 14], yaw: 0.05 }],
      bridges: [{ a: [35.6, 0], b: [50.4, 0], y: 0.05, kind: 'stone', width: 4.2, spans: 1 }],
      bounds: [-44, -26, 60, 50],
    } };
  },
  walls: ({ seed, culture, size = 'town' }) => {
    const n = { hamlet: 1, village: 2, town: 3 }[size], half = size === 'town' ? 44 : 36, streets = [];
    for (let i = 0; i < n; i++) streets.push({ from: [-half, -i * 44], to: [half, -i * 44], width: 5, ...(i === 0 ? { sides: 'right' } : {}) });
    if (n > 1) streets.push({ from: [0, 0], to: [0, -(n - 1) * 44], width: 4.2, tier: 'lane' });
    return { ground: (x, z) => 7.5 * Math.exp(-((x - 8) ** 2 + (z - 52) ** 2) / (2 * 24 ** 2)) + 0.025 * x - 0.012 * z + 0.6 * Math.sin(x / 13) * Math.cos(z / 17), desc: { seed, culture, streets, bounds: [-half - 70, -(n - 1) * 44 - 48, half + 70, 120] } };
  },
};

/** The City tab: planTown at a size (x the Market demo's area) and density. */
export const cityView = (planTown, S, { seed = 1, culture = 'market-town', size = 8, density = 0.6 } = {}) => {
  const T = planTown({ size, density, seed, culture }, S);
  return { ground: (x, z) => 0.012 * x + 0.008 * z + 0.8 * Math.sin(x / 37) * Math.cos(z / 41), desc: T.desc, town: T };
};
