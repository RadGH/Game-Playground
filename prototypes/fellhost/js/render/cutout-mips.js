// Fellhost — a mip chain for cut-out picture atlases (the far tier's impostor cards, js/render/army-far.js; #274).
// Pure (no three.js): tests/far-tier.test.mjs checks it in node.

export const MIP_MIN = 8;            // the smallest cell side a mip level may have (smaller levels would mix neighbours)

/**
 * Our own mip chain for a cut-out atlas: coverage is kept (alpha ×2 per level, so a one-pixel spear is still one pixel
 * on screen far away) and colour / facing are averaged over the FILLED pixels only (no dark halo from the empty ones).
 * col, nrm: Uint8 RGBA of W × H. → [{ col, nrm, width, height }] from level 0, until a cell would drop below MIP_MIN.
 */
export function cutoutMips(col, nrm, W, H, cellW, cellH) {
  const out = [{ col, nrm, width: W, height: H }];
  let w = W, h = H, cw = cellW, ch = cellH, c0 = col, n0 = nrm;
  while (cw % 2 === 0 && ch % 2 === 0 && cw / 2 >= MIP_MIN && ch / 2 >= MIP_MIN) {
    const w2 = w >> 1, h2 = h >> 1, c1 = new Uint8Array(w2 * h2 * 4), n1 = new Uint8Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      let a = 0, r = 0, g = 0, b = 0, nr = 0, ng = 0, nb = 0, nm = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const i = ((y * 2 + dy) * w + (x * 2 + dx)) * 4, wa = c0[i + 3];
        a += wa; r += c0[i] * wa; g += c0[i + 1] * wa; b += c0[i + 2] * wa;
        nr += n0[i] * wa; ng += n0[i + 1] * wa; nb += n0[i + 2] * wa; nm += n0[i + 3] * wa;
      }
      const o = (y * w2 + x) * 4;
      if (a > 0) {
        c1[o] = Math.round(r / a); c1[o + 1] = Math.round(g / a); c1[o + 2] = Math.round(b / a); c1[o + 3] = Math.min(255, Math.round(a / 4 * 2));
        n1[o] = Math.round(nr / a); n1[o + 1] = Math.round(ng / a); n1[o + 2] = Math.round(nb / a); n1[o + 3] = Math.round(nm / a);
      }
    }
    out.push({ col: c1, nrm: n1, width: w2, height: h2 });
    w = w2; h = h2; cw /= 2; ch /= 2; c0 = c1; n0 = n1;
  }
  return out;
}

