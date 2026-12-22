// Transit Kit — code-painted textures (lessons rule 77: no untextured models). Canvas pictures only, no files.
// Each painter draws into a 2D context; textures.js turns them into cached three.js textures.

export function rng(seed) { let s = (seed >>> 0) || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

export function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
}

/** Grainy fill: n specks of random shade around a base colour. */
export function speckle(ctx, w, h, base, { n = 4000, spread = 26, size = 2, seed = 1, alpha = 0.5 } = {}) {
  const r = rng(seed);
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < n; i++) {
    const d = (r() - 0.5) * 2 * spread, s = size * (0.5 + r());
    ctx.fillStyle = d > 0 ? `rgba(255,255,255,${alpha * d / spread})` : `rgba(0,0,0,${alpha * -d / spread})`;
    ctx.fillRect(r() * w, r() * h, s, s);
  }
}

/** Ballast + sleepers for a double track. Across (x) covers lateral −0.34..+0.34 tiles; along (y) one repeat = 0.5 tile. */
export function paintBallast(ctx, w, h, { sleeper = '#5d4a3a', concrete = false } = {}) {
  speckle(ctx, w, h, '#7d776e', { n: 9000, spread: 40, size: 2.4, seed: 7 });
  const lat = x => (x + 0.34) / 0.68 * w;
  const n = 13, step = h / n;
  for (const c of [-0.12, 0.12]) {
    // sleepers across each track (2.6 m long, 0.25 m wide)
    for (let i = 0; i < n; i++) {
      const y = i * step + step * 0.25;
      ctx.fillStyle = concrete ? '#9c9a94' : sleeper;
      ctx.fillRect(lat(c - 0.082), y, lat(c + 0.082) - lat(c - 0.082), step * 0.42);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.fillRect(lat(c - 0.082), y + step * 0.38, lat(c + 0.082) - lat(c - 0.082), step * 0.06);
    }
    // rust under the rails
    for (const rr of [-0.045, 0.045]) { ctx.fillStyle = 'rgba(92,52,30,0.45)'; ctx.fillRect(lat(c + rr - 0.012), 0, lat(c + rr + 0.012) - lat(c + rr - 0.012), h); }
  }
  // edges darker where the ballast falls away
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, 'rgba(40,36,30,0.55)'); g.addColorStop(0.1, 'rgba(0,0,0,0)'); g.addColorStop(0.9, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(40,36,30,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

/** Tram street: stone setts with the rails' grooves. Across = −0.3..+0.3 tiles. */
export function paintPaving(ctx, w, h) {
  speckle(ctx, w, h, '#8a8580', { n: 3000, spread: 20, seed: 9 });
  const r = rng(3);
  const rows = 16, cols = 22;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const off = (j % 2) * 0.5, x = (i + off) * w / cols, y = j * h / rows;
    const v = 120 + Math.floor(r() * 30);
    ctx.fillStyle = `rgb(${v},${v - 4},${v - 10})`;
    ctx.fillRect(x + 1, y + 1, w / cols - 2, h / rows - 2);
  }
  const lat = x => (x + 0.3) / 0.6 * w;
  for (const c of [-0.12, 0.12]) for (const rr of [-0.045, 0.045]) { ctx.fillStyle = '#2b2a28'; ctx.fillRect(lat(c + rr - 0.01), 0, lat(c + rr + 0.01) - lat(c + rr - 0.01), h); }
  // painted edge lines (yellow): the tram's lane
  ctx.fillStyle = '#d9b23d';
  ctx.fillRect(lat(-0.29), 0, w * 0.012, h); ctx.fillRect(lat(0.29) - w * 0.012, 0, w * 0.012, h);
}

export function paintConcrete(ctx, w, h, { base = '#b9b6ae', seed = 2, joints = true } = {}) {
  speckle(ctx, w, h, base, { n: 6000, spread: 18, size: 1.6, seed });
  const r = rng(seed + 5);
  for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(80,70,60,${0.05 + r() * 0.06})`; ctx.beginPath(); ctx.ellipse(r() * w, r() * h, 10 + r() * 40, 4 + r() * 18, r() * 3, 0, 7); ctx.fill(); }
  if (joints) { ctx.fillStyle = 'rgba(0,0,0,0.22)'; for (let x = 0; x < w; x += w / 4) ctx.fillRect(x, 0, 2, h); for (let y = 0; y < h; y += h / 2) ctx.fillRect(0, y, w, 2); }
}

export function paintStone(ctx, w, h) {
  speckle(ctx, w, h, '#6d665c', { n: 2000, seed: 4 });
  const r = rng(8), rows = 8;
  for (let j = 0; j < rows; j++) {
    let x = -(j % 2) * 20;
    while (x < w) {
      const bw = 34 + r() * 40, v = 120 + Math.floor(r() * 45);
      ctx.fillStyle = `rgb(${v},${v - 6},${v - 16})`;
      ctx.fillRect(x + 2, j * h / rows + 2, bw - 4, h / rows - 4);
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(x + 2, j * h / rows + 2, bw - 4, 3);
      x += bw;
    }
  }
}

export function paintSteel(ctx, w, h, { base = '#4c5b66' } = {}) {
  speckle(ctx, w, h, base, { n: 3000, spread: 16, size: 1.5, seed: 12 });
  const r = rng(13);
  ctx.fillStyle = 'rgba(120,70,40,0.25)';
  for (let i = 0; i < 40; i++) ctx.fillRect(r() * w, r() * h, 2 + r() * 6, 8 + r() * 30);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  for (let y = 6; y < h; y += 16) for (let x = 6; x < w; x += 16) ctx.fillRect(x, y, 2, 2);
}

export function paintRail(ctx, w, h) {
  speckle(ctx, w, h, '#8f9296', { n: 800, spread: 30, size: 1, seed: 21 });
  ctx.fillStyle = 'rgba(230,232,236,0.6)'; ctx.fillRect(0, 0, w, h * 0.3);
}

export function paintTube(ctx, w, h, accent = '#b16cf0') {
  speckle(ctx, w, h, '#d6dbe2', { n: 1500, spread: 10, size: 1.4, seed: 31 });
  ctx.fillStyle = 'rgba(60,70,90,0.35)';
  for (let y = 0; y < h; y += h / 4) ctx.fillRect(0, y, w, 3);       // ring joints along the tube
  ctx.fillStyle = accent; ctx.globalAlpha = 0.7; ctx.fillRect(0, h * 0.5 - 3, w, 6); ctx.globalAlpha = 1;
}

export function paintDark(ctx, w, h) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, '#1a1c20'); g.addColorStop(1, '#050506');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

export function paintRoof(ctx, w, h, { base = '#5f666e', accent = '#3f8fd2', glass = true } = {}) {
  speckle(ctx, w, h, base, { n: 2500, spread: 14, size: 1.5, seed: 41 });
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let x = 0; x < w; x += w / 16) ctx.fillRect(x, 0, 2, h);       // ribs
  if (glass) { ctx.fillStyle = 'rgba(150,200,230,0.55)'; ctx.fillRect(0, h * 0.42, w, h * 0.16); }
  ctx.fillStyle = accent; ctx.fillRect(0, 0, w, h * 0.06); ctx.fillRect(0, h * 0.94, w, h * 0.06);
}

/** Station building walls: windows rows on a facade colour. */
export function paintFacade(ctx, w, h, { base = '#c9bfae', window = '#2b3a46', accent = '#3f8fd2' } = {}) {
  speckle(ctx, w, h, base, { n: 2500, spread: 14, seed: 51 });
  for (let j = 0; j < 2; j++) for (let i = 0; i < 8; i++) {
    ctx.fillStyle = window; ctx.fillRect(i * w / 8 + w / 40, h * (0.18 + j * 0.4), w / 8 - w / 20, h * 0.24);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(i * w / 8 + w / 40, h * (0.18 + j * 0.4), w / 8 - w / 20, h * 0.04);
  }
  ctx.fillStyle = accent; ctx.fillRect(0, h * 0.04, w, h * 0.06);
}

/** Water ripples (tileable). */
export function paintWater(ctx, w, h) {
  ctx.fillStyle = '#2f6f8f'; ctx.fillRect(0, 0, w, h);
  const r = rng(61);
  for (let i = 0; i < 260; i++) {
    const x = r() * w, y = r() * h, l = 6 + r() * 22;
    ctx.strokeStyle = `rgba(200,235,250,${0.08 + r() * 0.18})`; ctx.lineWidth = 1 + r();
    for (const dx of [0, -w, w]) for (const dy of [0, -h, h]) { ctx.beginPath(); ctx.moveTo(x + dx, y + dy); ctx.quadraticCurveTo(x + dx + l / 2, y + dy - 2, x + dx + l, y + dy); ctx.stroke(); }
  }
}

/** Ground detail (grass / earth grain), tileable, grey-ish so vertex colours tint it. */
export function paintGround(ctx, w, h) {
  speckle(ctx, w, h, '#c8c8c8', { n: 14000, spread: 40, size: 2, seed: 71, alpha: 0.35 });
  const r = rng(72);
  for (let i = 0; i < 400; i++) { ctx.strokeStyle = `rgba(0,0,0,${0.05 + r() * 0.08})`; ctx.beginPath(); const x = r() * w, y = r() * h; ctx.moveTo(x, y); ctx.lineTo(x + (r() - 0.5) * 4, y - 3 - r() * 5); ctx.stroke(); }
}
