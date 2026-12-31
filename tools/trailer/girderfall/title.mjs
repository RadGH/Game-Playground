// The title as a thing on the site: GIRDERFALL in painted concrete blocks, ten metres high.
const H = 10, S = 1.7, W = 5.4, GAP = 1.05, D = 2;             // height, stroke, letter width, gap, depth
// strokes in units of the letter box: [x0, y0, x1, y1] in metres
const L = { l: [0, 0, S, H], r: [W - S, 0, W, H], top: [S, H - S, W - S, H], bot: [S, 0, W - S, S], mid: [S, 4.4, W - S, 4.4 + S] };
const GLYPH = {
  G: [L.l, [S, H - S, W, H], [S, 0, W - S, S], [W - S, 0, W, 5.1], [W - S - 1.1, 3.4, W - S, 5.1]],
  I: [[0, 0, S, H]],
  R: [L.l, [S, H - S, W - 0.7, H], [W - S, 6.1, W, H - S], [S, 4.4, W - 0.7, 6.1], [W - S, 0, W, 4.4]],
  D: [L.l, [S, H - S, W - 0.8, H], [W - S, S, W, H - S], [S, 0, W - 0.8, S]],
  E: [L.l, [S, H - S, W, H], [S, 4.3, W - 0.9, 4.3 + S], [S, 0, W, S]],
  F: [L.l, [S, H - S, W, H], [S, 4.3, W - 0.9, 4.3 + S]],
  A: [L.l, L.r, L.top, [S, 3.6, W - S, 3.6 + S]],
  L: [L.l, [S, 0, W, S]],
};
const parts = [], word = 'GIRDERFALL', wide = c => (c === 'I' ? S : W), total = [...word].reduce((n, c) => n + wide(c) + GAP, -GAP);
let x = -total / 2;
[...word].forEach((c, i) => {
  const paint = i < 6 ? [1, 0.98, 0.93] : [1, 0.5, 0.06];       // GIRDER white, FALL amber
  for (const [x0, y0, x1, y1] of GLYPH[c]) {
    const tall = y1 - y0 > x1 - x0, n = Math.max(1, Math.round((tall ? y1 - y0 : x1 - x0) / 1.7));
    for (let k = 0; k < n; k++) { const a = k / n, b = (k + 1) / n, [ax, bx, ay, by] = tall ? [x0, x1, y0 + (y1 - y0) * a, y0 + (y1 - y0) * b] : [x0 + (x1 - x0) * a, x0 + (x1 - x0) * b, y0, y1];
      parts.push({ m: 'concrete', at: [x + (ax + bx) / 2, (ay + by) / 2, 0], size: [bx - ax, by - ay, D], tag: 'block', keep: 5, paint }); }
  }
  x += wide(c) + GAP;
});
export const titleSite = { id: 'title', name: 'Title', look: 'dusk', half: 60, tall: 0, goals: [{ type: 'below', building: 'title', line: 3 }], tools: {}, budget: 1e9, par: [1, 1], site: { buildings: [{ id: 'title', name: 'the title', role: 'target', strength: 1.6, modules: [{ kind: 'parts', parts }] }] } };
