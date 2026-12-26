// Girderfall — the stacked shipping containers round a site (the backdrop's storage yard). Pure: the page draws them
// (render/props.js) and a node test checks them (tests/r5.test.mjs).
// Bug #331 (12-25, "some of the decorations storage crates are floating"): a container picked to stand on top was put
// 2.6 m up whether or not one stood under it. Now every top container stands on a bottom one at the same spot (turned a
// little on it), and every bottom one stands on the ground. The random draws are the same as before, so every site's
// city is unchanged.
export const rnd = seed => { let s = seed >>> 0 || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
export const CONTAINER = [6.1, 2.6, 2.44];                         // a 20 ft container (game-standards §16.2)
/** -> [{ at: [x, y (middle), z], size, ry, hue (index), on: index of the one under it or -1 }] */
export function containerSpots(half, R, hues = 6) {
  const out = [], [L, H, W] = CONTAINER;
  for (let i = 0; i < 12; i++) {
    const side = i % 4, off = half + 5 + R() * 4, along = (R() - 0.5) * half * 1.5, x = side === 0 ? along : side === 1 ? -along : side === 2 ? off : -off, z = side === 0 ? -off : side === 1 ? off : along, ry = side < 2 ? 0 : Math.PI / 2;
    const top = R() < 0.3, jitter = (R() - 0.5) * 0.1, hue = Math.floor(R() * hues);
    if (top) { out.push({ at: [x, H / 2, z], size: [L, H, W], ry, hue: (hue + 2) % hues, on: -1 }); out.push({ at: [x, H * 1.5, z], size: [L, H, W], ry: ry + jitter, hue, on: out.length - 1 }); }
    else out.push({ at: [x, H / 2, z], size: [L, H, W], ry: ry + jitter, hue, on: -1 });
  }
  return out;
}
