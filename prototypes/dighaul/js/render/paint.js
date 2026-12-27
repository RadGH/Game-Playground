// Dig and Haul: every rock, ore and lump painted in code (no picture files). Each rock is one seamless picture four
// tiles square, with its own grain: pebbly soil, jointed stone, round gravel, thin-bedded shale, wet clay, blocky
// bluestone, columned basalt, cracked glowing hot rock, faceted crystal rock. Lumps are small outlined shapes with a
// lit side: rocks, nuggets and gems.
import { rng } from '../sim/defs.js';

export const TEX_TILES = 4;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const mix = (a, b, t) => { const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16); const ch = s => Math.round(((pa >> s) & 255) + (((pb >> s) & 255) - ((pa >> s) & 255)) * t); return `rgb(${ch(16)},${ch(8)},${ch(0)})`; };
export { mix };

/** Draw something at a place and at its wrapped copies, so the picture tiles without a seam. */
function wrap(ctx, S, x, y, r, fn) { for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) { if (x + ox + r < 0 || x + ox - r > S || y + oy + r < 0 || y + oy - r > S) continue; ctx.save(); ctx.translate(x + ox, y + oy); fn(); ctx.restore(); } }
function blob(ctx, r, R, n = 7, jag = 0.3) { ctx.beginPath(); for (let i = 0; i < n; i++) { const a = i / n * 6.283, q = r * (1 - jag + R() * jag * 2); ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } ctx.closePath(); }

export function rockTexture(rock, res) {
  const S = res * TEX_TILES, c = mk(S, S), ctx = c.getContext('2d'), R = rng(rock.id * 7919 + 13), [base, lite, dark] = rock.col, u = res / 64;
  ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
  // soft mottling under everything
  for (let i = 0; i < 46; i++) { const x = R() * S, y = R() * S, r = (18 + R() * 46) * u; ctx.globalAlpha = 0.08 + R() * 0.1; ctx.fillStyle = R() < 0.5 ? lite : dark; wrap(ctx, S, x, y, r, () => { blob(ctx, r, R, 9, 0.25); ctx.fill(); }); }
  ctx.globalAlpha = 1;
  const speck = (n, a, lo, hi) => { for (let i = 0; i < n; i++) { ctx.globalAlpha = a * (0.5 + R() * 0.5); ctx.fillStyle = R() < 0.5 ? lite : dark; const r = (lo + R() * (hi - lo)) * u; ctx.fillRect(R() * S, R() * S, r, r); } ctx.globalAlpha = 1; };
  const line = (x0, y0, x1, y1, w, col, a = 1) => { ctx.globalAlpha = a; ctx.strokeStyle = col; ctx.lineWidth = w * u; ctx.lineCap = 'round'; for (const ox of [0, -S, S]) for (const oy of [0, -S, S]) { ctx.beginPath(); ctx.moveTo(x0 + ox, y0 + oy); ctx.lineTo(x1 + ox, y1 + oy); ctx.stroke(); } ctx.globalAlpha = 1; };
  switch (rock.key) {
    case 'soil': {
      for (let i = 0; i < 9; i++) { const y = R() * S; ctx.globalAlpha = 0.16; ctx.strokeStyle = dark; ctx.lineWidth = (5 + R() * 7) * u; ctx.beginPath(); for (let x = -8; x <= S + 8; x += 16 * u) ctx.lineTo(x, y + Math.sin(x / S * 6.283 * 2 + i) * 7 * u); ctx.stroke(); }
      ctx.globalAlpha = 1; speck(900, 0.35, 1, 3);
      for (let i = 0; i < 34; i++) { const x = R() * S, y = R() * S, r = (3 + R() * 6) * u; wrap(ctx, S, x, y, r + 2, () => { blob(ctx, r, R, 7, 0.2); ctx.fillStyle = mix(lite, '#c9b28f', 0.5); ctx.fill(); ctx.strokeStyle = dark; ctx.lineWidth = 1.2 * u; ctx.stroke(); }); }
      for (let i = 0; i < 12; i++) { let x = R() * S, y = R() * S; ctx.strokeStyle = dark; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.6 * u; ctx.beginPath(); ctx.moveTo(x, y); for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 16 * u; y += (4 + R() * 9) * u; ctx.lineTo(x, y); } ctx.stroke(); }
      break;
    }
    case 'stone': case 'bluestone': {
      const cell = rock.key === 'stone' ? 46 * u : 58 * u, n = Math.round(S / cell), pts = [];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) pts.push([(i % n) * cell + (R() - 0.5) * cell * 0.55, (j % n) * cell + (R() - 0.5) * cell * 0.55]);
      const P = (i, j) => { const p = pts[(j % n) * (n + 1) + (i % n)]; return [p[0] + (i >= n ? S : 0), p[1] + (j >= n ? S : 0)]; };
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const a = P(i, j), b = P(i + 1, j), d = P(i + 1, j + 1), e = P(i, j + 1), t = R();
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.lineTo(...d); ctx.lineTo(...e); ctx.closePath();
        ctx.fillStyle = t < 0.33 ? lite : t < 0.66 ? base : dark; ctx.globalAlpha = 0.5; ctx.fill(); ctx.globalAlpha = 1;
        line(a[0], a[1], b[0], b[1], 2.4, dark, 0.8); line(a[0], a[1], e[0], e[1], 2.4, dark, 0.8);
        line(a[0] + 3 * u, a[1] + 3 * u, b[0] - 3 * u, b[1] + 3 * u, 1.3, lite, 0.55);
      }
      speck(500, 0.25, 1, 2.5);
      break;
    }
    case 'gravel': {
      ctx.fillStyle = dark; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 330; i++) { const x = R() * S, y = R() * S, r = (4 + R() * R() * 13) * u, t = R(); wrap(ctx, S, x, y, r + 2, () => { blob(ctx, r, R, 8, 0.16); ctx.fillStyle = t < 0.3 ? lite : t < 0.7 ? base : mix(base, dark, 0.5); ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 1.5 * u; ctx.stroke(); ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.3, r * 0.3, 0, 6.3); ctx.fillStyle = 'rgba(255,255,255,.18)'; ctx.fill(); }); }
      break;
    }
    case 'shale': {
      for (let y = 0, i = 0; y < S; i++) { const h = (3 + R() * 7) * u, t = R(); ctx.fillStyle = t < 0.3 ? lite : t < 0.6 ? base : dark; ctx.globalAlpha = 0.6; ctx.fillRect(0, y, S, h); y += h; ctx.globalAlpha = 0.7; ctx.fillStyle = dark; ctx.fillRect(0, y, S, 1.2 * u); y += 1.2 * u; }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, h = (14 + R() * 40) * u; line(x, y, x + (R() - 0.5) * 8 * u, y + h, 1.8, dark, 0.7); }
      speck(400, 0.2, 1, 2);
      break;
    }
    case 'clay': {
      for (let i = 0; i < 40; i++) { const x = R() * S, y = R() * S, w = (30 + R() * 60) * u, h = (5 + R() * 9) * u; ctx.globalAlpha = 0.25; ctx.fillStyle = R() < 0.5 ? lite : dark; wrap(ctx, S, x, y, w, () => { ctx.beginPath(); ctx.ellipse(0, 0, w, h, (R() - 0.5) * 0.3, 0, 6.3); ctx.fill(); }); }
      ctx.globalAlpha = 1;
      for (let i = 0; i < 46; i++) { const x = R() * S, y = R() * S, w = (8 + R() * 20) * u; wrap(ctx, S, x, y, w, () => { ctx.beginPath(); ctx.ellipse(0, 0, w, 2.2 * u, 0, 0, 6.3); ctx.fillStyle = 'rgba(235,245,220,.22)'; ctx.fill(); }); }   // wet shine
      for (let i = 0; i < 30; i++) { const x = R() * S, y = R() * S, r = (2 + R() * 3) * u; wrap(ctx, S, x, y, r * 3, () => { ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.3); ctx.fillStyle = 'rgba(20,30,10,.4)'; ctx.fill(); ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.3, r * 0.35, 0, 6.3); ctx.fillStyle = 'rgba(240,255,230,.5)'; ctx.fill(); }); }
      break;
    }
    case 'basalt': {
      for (let x = 0, i = 0; x < S; i++) { const w = (16 + R() * 20) * u, t = R(); ctx.fillStyle = t < 0.35 ? lite : t < 0.7 ? base : dark; ctx.globalAlpha = 0.7; ctx.fillRect(x, 0, w, S); ctx.globalAlpha = 1; ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(x + w - 1.5 * u, 0, 2.4 * u, S); ctx.fillStyle = 'rgba(255,255,255,.07)'; ctx.fillRect(x, 0, 2 * u, S);
        for (let k = 0; k < 5; k++) { const y = R() * S; ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(x, y, w, 2 * u); ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(x, y + 2 * u, w, 1.5 * u); } x += w; }
      speck(300, 0.2, 1, 2);
      break;
    }
    case 'hotrock': {
      speck(500, 0.3, 1, 3);
      for (let i = 0; i < 20; i++) { let x = R() * S, y = R() * S; const seg = []; for (let k = 0; k < 6; k++) { const nx = x + (R() - 0.5) * 44 * u, ny = y + (R() - 0.5) * 44 * u; seg.push([x, y, nx, ny]); x = nx; y = ny; }
        for (const s of seg) line(s[0], s[1], s[2], s[3], 7, '#ff5a14', 0.22); for (const s of seg) line(s[0], s[1], s[2], s[3], 3, '#ff9a2a', 0.9); for (const s of seg) line(s[0], s[1], s[2], s[3], 1.2, '#ffe9a0', 0.95); }
      break;
    }
    case 'crystal': {
      for (let i = 0; i < 70; i++) { const x = R() * S, y = R() * S, r = (10 + R() * 26) * u, a = R() * 6.283, t = R(); wrap(ctx, S, x, y, r * 1.5, () => { ctx.rotate(a); ctx.beginPath(); ctx.moveTo(0, -r * 1.4); ctx.lineTo(r * 0.5, 0); ctx.lineTo(0, r * 0.6); ctx.lineTo(-r * 0.5, 0); ctx.closePath(); ctx.fillStyle = t < 0.4 ? lite : t < 0.75 ? base : dark; ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1; ctx.strokeStyle = 'rgba(8,24,30,.55)'; ctx.lineWidth = 1.4 * u; ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, -r * 1.4); ctx.lineTo(0, r * 0.6); ctx.strokeStyle = 'rgba(190,255,250,.3)'; ctx.stroke(); }); }
      break;
    }
    case 'bedrock': {
      for (let i = 0; i < 60; i++) { const x = R() * S, y = R() * S; line(x, y, x + (R() - 0.5) * 70 * u, y + (R() - 0.5) * 70 * u, 2.5, i % 3 ? '#0b0a0d' : '#38343f', 0.8); }
      speck(700, 0.3, 1, 3);
      break;
    }
    default: {   // foundation: cast panels with bolts
      const p = S / 4; for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { ctx.strokeStyle = dark; ctx.lineWidth = 3 * u; ctx.strokeRect(i * p + 1.5 * u, j * p + 1.5 * u, p - 3 * u, p - 3 * u); ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(i * p + 4 * u, j * p + 4 * u, p - 8 * u, 3 * u); for (const [bx, by] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.86], [0.86, 0.86]]) { ctx.beginPath(); ctx.arc(i * p + bx * p, j * p + by * p, 3 * u, 0, 6.3); ctx.fillStyle = dark; ctx.fill(); ctx.beginPath(); ctx.arc(i * p + bx * p - u, j * p + by * p - u, 1.3 * u, 0, 6.3); ctx.fillStyle = lite; ctx.fill(); } }
      speck(300, 0.15, 1, 2);
    }
  }
  return c;
}

/** One lump: `shape` rock / nugget / gem, in its three colours, with a dark outline and a lit top-left. */
export function lumpSprite(lump, variant, px) {
  const c = mk(px, px), ctx = c.getContext('2d'), R = rng(lump.id * 101 + variant * 17 + 5), [base, lite, dark] = lump.col, r = px * 0.43;
  ctx.translate(px / 2, px / 2); ctx.rotate((variant - 1.5) * 0.5);
  const outline = () => { ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(12,10,8,.85)'; ctx.lineWidth = Math.max(1.5, px * 0.075); ctx.stroke(); };
  if (lump.shape === 'gem') {
    const n = 6, pts = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.3, q = r * (0.82 + R() * 0.2) * (i % 3 === 0 ? 1.08 : 0.92); pts.push([Math.cos(a) * q, Math.sin(a) * q]); }
    ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); ctx.closePath(); ctx.fillStyle = base; ctx.fill(); outline();
    for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n]; ctx.beginPath(); ctx.moveTo(0, -r * 0.08); ctx.lineTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.closePath(); ctx.fillStyle = i >= 3 && i <= 4 ? lite : i === 5 || i === 2 ? base : dark; ctx.globalAlpha = 0.85; ctx.fill(); ctx.globalAlpha = 1; }
    ctx.beginPath(); ctx.moveTo(-r * 0.5, -r * 0.42); ctx.lineTo(-r * 0.12, -r * 0.58); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = px * 0.06; ctx.lineCap = 'round'; ctx.stroke();
  } else {
    const n = lump.shape === 'nugget' ? 9 : 7, jag = lump.shape === 'nugget' ? 0.12 : 0.24;
    blob(ctx, r * 0.96, R, n, jag); ctx.fillStyle = base; ctx.fill(); outline();
    ctx.save(); ctx.clip(); ctx.fillStyle = dark; ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.ellipse(r * 0.3, r * 0.45, r * 1.05, r * 0.62, -0.5, 0, 6.3); ctx.fill();
    ctx.globalAlpha = 0.9; ctx.fillStyle = lite; ctx.beginPath(); ctx.ellipse(-r * 0.3, -r * 0.36, r * 0.42, r * 0.26, -0.6, 0, 6.3); ctx.fill();
    if (lump.shape === 'rock') { ctx.globalAlpha = 0.5; ctx.strokeStyle = dark; ctx.lineWidth = px * 0.04; ctx.beginPath(); ctx.moveTo(-r * 0.1, -r * 0.1); ctx.lineTo(r * 0.3, r * 0.15); ctx.lineTo(r * 0.15, r * 0.5); ctx.stroke(); }
    else { ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(-r * 0.36, -r * 0.4, r * 0.12, 0, 6.3); ctx.fill(); }
    ctx.restore();
  }
  return c;
}

/** The ore showing in a tile of rock: a seam of nuggets, bigger and more of them the richer the tile. */
export function drawOre(ctx, lump, n, x, y, s, seed) {
  const R = rng(seed), [base, lite, dark] = lump.col, cnt = n + 2, gem = lump.shape === 'gem';
  const pts = []; for (let i = 0; i < cnt; i++) pts.push([x + s * (0.16 + R() * 0.68), y + s * (0.16 + R() * 0.68), s * (0.075 + R() * 0.06)]);
  ctx.lineCap = 'round'; ctx.strokeStyle = dark; ctx.globalAlpha = 0.55; ctx.lineWidth = s * 0.035; ctx.beginPath(); pts.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p[0], p[1])); ctx.stroke(); ctx.globalAlpha = 1;
  for (const [px, py, r] of pts) {
    ctx.save(); ctx.translate(px, py); ctx.rotate(R() * 3);
    if (gem) { ctx.beginPath(); ctx.moveTo(0, -r * 1.25); ctx.lineTo(r * 0.85, 0); ctx.lineTo(0, r * 1.05); ctx.lineTo(-r * 0.85, 0); ctx.closePath(); } else blob(ctx, r, R, 6, 0.25);
    ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.translate(s * 0.012, s * 0.016); ctx.fill(); ctx.translate(-s * 0.012, -s * 0.016);
    ctx.fillStyle = base; ctx.fill(); ctx.strokeStyle = 'rgba(10,8,6,.7)'; ctx.lineWidth = Math.max(1, s * 0.022); ctx.stroke();
    ctx.beginPath(); ctx.arc(-r * 0.25, -r * 0.3, r * 0.36, 0, 6.3); ctx.fillStyle = lite; ctx.globalAlpha = 0.9; ctx.fill(); ctx.globalAlpha = 1;
    ctx.restore();
  }
}
