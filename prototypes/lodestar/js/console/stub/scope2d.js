// STAND-IN scope renderer (Canvas 2D) used until M1's WebGL2 js/render/scope.js lands. Same job, same inputs: it is
// fed §1.2 frames (chunks of §3.1 cells + quarter-res fields), keeps its own copy of every chunk it has seen, and draws
// the sensor picture for a view (centre + range) and a filter. Fog has three looks: never seen = crawling static, seen
// before = the last picture in grey, live = full colour with light. Smoke over a spot hides it (the fog field already
// says so — the renderer only draws what the field says, which is what tests/m2-fog.spec.js checks pixel by pixel).

import { chartClassGrid, paintChart } from '../../render/chart.js';

const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export function createStubScope({ canvas, materials }) {
  const ctx = canvas.getContext('2d', { willReadFrequently: false });
  let N = 0, qn = 0, chunks = new Map();
  let colour = null, grey = null, colourImg = null, greyImg = null;
  let chart = {}; // factor → { colour, grey }
  let liveMask = null, neverMask = null, smoke = null, dark = null, glowC = null;
  let fields = null, daylight = 255, dirty = true, cssW = 1, cssH = 1, dpr = 1;
  const tmp = mk(1, 1), tmp2 = mk(1, 1);
  const noise = mk(128, 128);
  let noiseAt = -1;
  // the stand-in list ({ rgb, chart }) or M1's materials.json ({ list: [{ colors, shade }] })
  const list = Array.isArray(materials) ? materials : (materials.list || []);
  const hex = h => { const v = parseInt(String(h || '#ff00ff').slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
  const SHADE_CHART = { plant: 'land', tree: 'forest', rock: 'rock', ore: 'ore', crystal: 'ore', shallow: 'shallow', deep: 'deep', ice: 'shallow', lava: 'lava', cliff: 'cliff', wall: 'cliff' };
  const pal = list.map(m => m.rgb || hex(m.colors?.[0]));
  const chartOf = i => list[i]?.chart || SHADE_CHART[list[i]?.shade] || 'land';

  function cellAt(x, y) {
    if (x < 0 || y < 0 || x >= N || y >= N) return 0;
    const ch = chunks.get((y >> 6) * (N >> 6) + (x >> 6));
    return ch ? ch[(y & 63) * 64 + (x & 63)] : 0;
  }
  function hash(x, y) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }

  function paintChunk(cx, cy, cells) {
    const d = colourImg.data, g = greyImg.data;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      const c = cells[y * 64 + x], gx = cx * 64 + x, gy = cy * 64 + y, i = (gy * N + gx) * 4;
      const m = c & 0xff;
      let [r, gg, b] = pal[m] || [255, 0, 255];
      // derived relief (PLAN §3.1: relief is never stored): a hash per cell + a sun-side rim on edges
      const j = (hash(gx, gy) - 0.5) * 18;
      r += j; gg += j; b += j;
      if (c & (1 << 30)) { const lit = hash(gx >> 1, gy >> 1) > 0.5 ? 24 : -18; r += lit; gg += lit; b += lit; }
      if (c & (1 << 24)) { const f = hash(gx * 3, gy * 5); r = 230 + f * 25; gg = 90 + f * 90; b = 20; }
      d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
      const l = Math.max(0, Math.min(255, Math.round((r * 0.3 + gg * 0.55 + b * 0.15) * 0.58)));
      g[i] = g[i + 1] = g[i + 2] = l; g[i + 3] = 255;
    }
  }
  function buildCharts() {
    for (const f of [2, 4]) {
      const gsz = N / f, grid = chartClassGrid(cellAt, N, f, chartOf);
      const c = mk(gsz, gsz), gc = mk(gsz, gsz);
      const ci = c.getContext('2d').createImageData(gsz, gsz), gi = gc.getContext('2d').createImageData(gsz, gsz);
      paintChart(ci, grid, gsz); paintChart(gi, grid, gsz, { grey: true });
      c.getContext('2d').putImageData(ci, 0, 0); gc.getContext('2d').putImageData(gi, 0, 0);
      chart[f] = { colour: c, grey: gc };
    }
  }
  function maskFog() {
    if (!fields.fog) return;
    const f = fields.fog, q = qn;
    const lm = liveMask.getContext('2d'), nm = neverMask.getContext('2d'), dm = dark.getContext('2d'), gm = glowC.getContext('2d');
    const li = lm.createImageData(q, q), ni = nm.createImageData(q, q), di = dm.createImageData(q, q), gi = gm.createImageData(q, q);
    const night = 1 - daylight / 255, light = fields.light;
    for (let k = 0; k < q * q; k++) {
      const o = k * 4;
      li.data[o + 3] = f[k] === 2 ? 255 : 0;
      ni.data[o + 3] = f[k] === 0 ? 255 : 0;
      const lt = light ? light[k] / 255 : 0;
      di.data[o] = 4; di.data[o + 1] = 8; di.data[o + 2] = 22; di.data[o + 3] = Math.round(255 * night * 0.88 * (1 - lt));
      gi.data[o] = 255; gi.data[o + 1] = 150; gi.data[o + 2] = 60; gi.data[o + 3] = Math.round(255 * lt * night * 0.35);
    }
    lm.putImageData(li, 0, 0); nm.putImageData(ni, 0, 0); dm.putImageData(di, 0, 0); gm.putImageData(gi, 0, 0);
  }
  function maskGas() {
    if (!fields.gas) return;
    const q = qn, sm = smoke.getContext('2d'), si = sm.createImageData(q, q), gas = fields.gas;
    for (let k = 0; k < q * q; k++) { const o = k * 4, v = gas[k]; if (!v) continue; si.data[o] = si.data[o + 1] = si.data[o + 2] = 150; si.data[o + 3] = Math.min(235, v * 1.1); }
    sm.putImageData(si, 0, 0);
  }

  function ingest(frame) {
    if (frame.size && frame.size[0] !== N) {
      N = frame.size[0]; qn = N / 4; chunks = new Map(); chart = {};
      colour = mk(N, N); grey = mk(N, N);
      colourImg = colour.getContext('2d').createImageData(N, N); greyImg = grey.getContext('2d').createImageData(N, N);
      liveMask = mk(qn, qn); neverMask = mk(qn, qn); smoke = mk(qn, qn); dark = mk(qn, qn); glowC = mk(qn, qn);
    }
    if (frame.chunks?.length) {
      for (const c of frame.chunks) { chunks.set(c.cy * (N >> 6) + c.cx, c.cells); paintChunk(c.cx, c.cy, c.cells); }
      colour.getContext('2d').putImageData(colourImg, 0, 0); grey.getContext('2d').putImageData(greyImg, 0, 0);
      buildCharts(); dirty = true;
    }
    let fogDirty = false;
    if (frame.fields) {
      fields = { ...(fields || {}), ...frame.fields };
      if (frame.fields.fog || frame.fields.light) fogDirty = true;
      if (frame.fields.gas) maskGas();
      dirty = true;
    }
    if (frame.hud && frame.hud.daylight !== daylight) { daylight = frame.hud.daylight; fogDirty = true; dirty = true; }
    if (fogDirty && fields) maskFog();
  }

  function resize(w, h, ratio) {
    cssW = Math.max(1, Math.round(w)); cssH = Math.max(1, Math.round(h)); dpr = ratio;
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    tmp.width = tmp2.width = canvas.width; tmp.height = tmp2.height = canvas.height;
    dirty = true;
  }

  function refreshNoise(t) {
    const step = Math.floor(t / 70);
    if (step === noiseAt) return; noiseAt = step;
    const nc = noise.getContext('2d'), im = nc.createImageData(128, 128);
    let s = (step * 2654435761) >>> 0;
    for (let i = 0; i < im.data.length; i += 4) {
      s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0;
      const v = 24 + (s & 63) + ((i >> 9) & 1 ? 8 : 0);       // faint banding, like a real untuned set
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255;
    }
    nc.putImageData(im, 0, 0);
  }

  /** Draw the picture. `filter`: sight | ore | flow | threat. Returns true when it actually drew. */
  function render({ view, filter = 'sight', chartMode = false, t = 0, force = false }) {
    if (!N || !fields?.fog) { ctx.fillStyle = '#050806'; ctx.fillRect(0, 0, canvas.width, canvas.height); return false; }
    const W = canvas.width, H = canvas.height;
    const [x0, y0, x1, y1] = view.rect();
    const f = chartMode ? (view.ppc <= 0.25 ? 4 : 2) : 1;
    const srcC = chartMode ? chart[f].colour : colour, srcG = chartMode ? chart[f].grey : grey;
    const sx = x0 / f, sy = y0 / f, sw = (x1 - x0) / f, sh = (y1 - y0) / f;
    const qx = x0 / 4, qy = y0 / 4, qw = (x1 - x0) / 4, qh = (y1 - y0) / 4;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    ctx.fillStyle = '#030504'; ctx.fillRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = false;
    // seen before: the grey picture everywhere (live and never-seen paint over it)
    ctx.drawImage(srcG, sx, sy, sw, sh, 0, 0, W, H);
    // live: the colour picture through the live mask
    const t1 = tmp.getContext('2d');
    t1.setTransform(1, 0, 0, 1, 0, 0); t1.globalCompositeOperation = 'source-over'; t1.globalAlpha = 1; t1.imageSmoothingEnabled = false;
    t1.clearRect(0, 0, W, H);
    t1.drawImage(srcC, sx, sy, sw, sh, 0, 0, W, H);
    if (filter !== 'sight') {
      // an empty layer: the same feed, re-painted in the filter's ink (no data in it until its milestone fills it)
      t1.globalCompositeOperation = 'saturation'; t1.fillStyle = '#808080'; t1.fillRect(0, 0, W, H);
      t1.globalCompositeOperation = 'multiply'; t1.fillStyle = filter === 'ore' ? '#5a74b8' : filter === 'flow' ? '#4fa59a' : '#b85a4a'; t1.fillRect(0, 0, W, H);
      t1.globalCompositeOperation = 'source-over'; t1.fillStyle = 'rgba(0,0,0,0.35)'; t1.fillRect(0, 0, W, H);
    }
    // night: darkness except where it is lit, then a warm glow around lamps and fires
    if (daylight < 250) {
      t1.imageSmoothingEnabled = true;
      t1.drawImage(dark, qx, qy, qw, qh, 0, 0, W, H);
      t1.globalCompositeOperation = 'lighter';
      t1.globalAlpha = 0.85 + Math.sin(t / 380) * 0.15;
      t1.drawImage(glowC, qx, qy, qw, qh, 0, 0, W, H);
      t1.globalAlpha = 1; t1.globalCompositeOperation = 'source-over';
    }
    t1.globalCompositeOperation = 'destination-in'; t1.imageSmoothingEnabled = true;
    t1.drawImage(liveMask, qx, qy, qw, qh, 0, 0, W, H);
    t1.globalCompositeOperation = 'source-over';
    ctx.drawImage(tmp, 0, 0);
    // smoke, steam and ash: soft grey over everything you can or could see
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(smoke, qx, qy, qw, qh, 0, 0, W, H);
    // never seen: crawling static through the never-seen mask
    refreshNoise(t);
    const t2 = tmp2.getContext('2d');
    t2.setTransform(1, 0, 0, 1, 0, 0); t2.globalCompositeOperation = 'source-over'; t2.clearRect(0, 0, W, H);
    t2.imageSmoothingEnabled = false;
    const pat = t2.createPattern(noise, 'repeat');
    const sc = Math.max(1, Math.round(dpr * 2));
    t2.setTransform(sc, 0, 0, sc, 0, 0); t2.fillStyle = pat; t2.fillRect(0, 0, W / sc + 1, H / sc + 1); t2.setTransform(1, 0, 0, 1, 0, 0);
    t2.globalCompositeOperation = 'destination-in'; t2.imageSmoothingEnabled = true;
    t2.drawImage(neverMask, qx, qy, qw, qh, 0, 0, W, H);
    t2.globalCompositeOperation = 'source-over';
    ctx.drawImage(tmp2, 0, 0);
    dirty = false;
    return true;
  }

  return {
    kind: 'stub-2d', canvas, ingest, resize, render, cellAt,
    get size() { return N; }, get dirty() { return dirty; },
    fogAt(x, y) { return fields ? fields.fog[(y >> 2) * qn + (x >> 2)] : 0; },
    gasAt(x, y) { return fields ? fields.gas[(y >> 2) * qn + (x >> 2)] : 0; },
    lightAt(x, y) { return fields ? fields.light[(y >> 2) * qn + (x >> 2)] : 0; },
    get daylight() { return daylight; },
    /** The drawn pixel at CSS (sx, sy) — for drawn == measured tests. */
    pixelAt(sx, sy) { const d = ctx.getImageData(Math.round(sx * dpr), Math.round(sy * dpr), 1, 1).data; return [d[0], d[1], d[2], d[3]]; },
  };
}
