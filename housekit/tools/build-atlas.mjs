// House Kit: build the texture atlas from the Codex paintings (Node + Playwright's Chromium — no Python needed).
//
//   node housekit/tools/build-atlas.mjs
//
// The Node port of the old tools/build-atlas.py (2026-11-30: the PC has no Python; the .py is gone). For every texture in tools/textures.json:
// take ref/<id>/painted.png|webp (Codex) — or, if Codex has not painted it yet, a plain stand-in (printed as MISSING so it
// is never mistaken for finished art) — make it repeat without a seam (the half-offset blend, only where its own edges do
// not already meet), shrink it into its atlas square and wrap a gutter of its own pixels round it so mipmaps never bleed
// into a neighbour. The atlas is 4 squares of 512 px across and as many rows as the slots need (6 since the stone styles,
// 2026-11-30: 2048 x 3072). Writes textures/atlas.webp, textures/atlas-1024.webp (half size, phones on Low) and
// data/atlas.json (each texture's rectangle as fractions of the atlas width / height, metres per repeat, how it is laid on).
//
// The picture work runs inside a headless Chromium page (canvas decode / resize / blur / WebP encode); the arithmetic is
// the same as the Python version's.
import { readFileSync, writeFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPEC = JSON.parse(readFileSync(join(ROOT, 'tools', 'textures.json'), 'utf8'));
const W = 2048, SLOT = 512, GUT = 32, COLS = W / SLOT;
const LIGHT = { plaster: 0.86, cloth: 0.88 };          // these are tinted per house: keep them light and even
const STANDIN = {
  plaster: [235, 225, 205], timber: [140, 100, 62], planks: [150, 110, 70], stone: [170, 160, 145], fieldstone: [140, 135, 125],
  shingles: [125, 90, 60], slate: [95, 105, 120], clay: [180, 85, 60], thatch: [200, 160, 80], cobbles: [140, 135, 125],
  door: [100, 55, 40], window: [110, 150, 150], ivy: [70, 120, 50], flowers: [180, 90, 120], signs: [150, 110, 70],
  iron: [70, 72, 78], cloth: [230, 222, 205], 'ashlar-grey': [150, 152, 156], granite: [90, 96, 108], 'mossy-stone': [120, 125, 100],
  'cobble-river': [140, 138, 132], limestone: [220, 214, 200], 'basalt-block': [55, 56, 62], dressed: [200, 200, 200], flagstones: [150, 148, 142],
};

const rows = 1 + Math.max(...Object.values(SPEC.textures).map(t => t.slot[1]));
const H = rows * SLOT;
const jobs = [];
for (const [id, t] of Object.entries(SPEC.textures)) {
  const src = t.from || id;
  let file = join(ROOT, 'ref', src, 'painted.png');
  if (!existsSync(file)) file = file.slice(0, -4) + '.webp';           // (kept in git as webp)
  const ok = existsSync(file) && statSync(file).size > 1000;
  jobs.push({ id, t, data: ok ? `data:image/${file.endsWith('.png') ? 'png' : 'webp'};base64,` + readFileSync(file).toString('base64') : null, standin: STANDIN[id] || [128, 128, 128] });
}

const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', m => console.log('  page:', m.text()));
const res = await page.evaluate(async ({ jobs, W, H, SLOT, GUT, LIGHT }) => {
  const atlas = new Float32Array(W * H * 3);
  const meta = { tiles: {}, missing: [] };
  const canvas = (w, h) => { const c = new OffscreenCanvas(w, h); return [c, c.getContext('2d', { willReadFrequently: true })]; };
  const toArr = (ctx, n) => { const d = ctx.getImageData(0, 0, n, n).data, a = new Float32Array(n * n * 3); for (let i = 0; i < n * n; i++) { a[i * 3] = d[i * 4] / 255; a[i * 3 + 1] = d[i * 4 + 1] / 255; a[i * 3 + 2] = d[i * 4 + 2] / 255; } return a; };
  /** shrink a picture region to n x n in halving steps (a soft, even resample like LANCZOS) */
  function shrink(bmp, sx, sy, sw, sh, n) {
    let src = bmp, w = sw, h = sh, x = sx, y = sy;
    while (w / 2 >= n * 1.0001 && h / 2 >= n * 1.0001) {
      const nw = Math.round(w / 2), nh = Math.round(h / 2), [c, g] = canvas(nw, nh);
      g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, nw, nh);
      src = c; w = nw; h = nh; x = 0; y = 0;
    }
    const [c, g] = canvas(n, n); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(src, x, y, w, h, 0, 0, n, n);
    return toArr(g, n);
  }
  const seamErr = (a, n, axis) => { let s = 0; for (let k = 0; k < n; k++) for (let c = 0; c < 3; c++) s += axis === 1 ? Math.abs(a[(k * n) * 3 + c] - a[(k * n + n - 1) * 3 + c]) : Math.abs(a[k * 3 + c] - a[((n - 1) * n + k) * 3 + c]); return s / (n * 3); };
  /** blend with a copy rolled by half, using the roll only near the edges (where the original would seam) */
  function seamless(a, n, x, y) {
    let out = a.slice();
    const mask = i => { const t = Math.abs(-1 + 2 * i / (n - 1)); return Math.pow(Math.min(1, Math.max(0, (t - 0.55) / 0.45)), 1.5); };
    if (x && seamErr(a, n, 1) > 0.035) {
      const o = out.slice();
      for (let r = 0; r < n; r++) for (let cI = 0; cI < n; cI++) { const m = mask(cI), sc = (cI - (n >> 1) + n) % n; for (let c = 0; c < 3; c++) out[(r * n + cI) * 3 + c] = o[(r * n + cI) * 3 + c] * (1 - m) + a[(r * n + sc) * 3 + c] * m; }
    }
    if (y && seamErr(out, n, 0) > 0.035) {
      const o = out.slice();
      for (let r = 0; r < n; r++) { const m = mask(r), sr = (r - (n >> 1) + n) % n; for (let cI = 0; cI < n; cI++) for (let c = 0; c < 3; c++) out[(r * n + cI) * 3 + c] = o[(r * n + cI) * 3 + c] * (1 - m) + o[(sr * n + cI) * 3 + c] * m; }
    }
    return out;
  }
  const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
  for (const { id, t, data, standin } of jobs) {
    const slot = t.slot, sub = slot.length === 3, cell = sub ? SLOT / 2 : SLOT, n = cell - 2 * GUT;
    const x0 = slot[0] * SLOT + (sub ? (slot[2] % 2) * cell : 0), y0 = slot[1] * SLOT + (sub ? Math.floor(slot[2] / 2) * cell : 0);
    let a, src;
    let bmp = null;
    if (data) { bmp = await createImageBitmap(await (await fetch(data)).blob()); src = t.painter || 'codex'; }
    else { src = 'stand-in'; meta.missing.push(id); }
    const mode = t.tile;
    if (!bmp) {
      a = new Float32Array(n * n * 3);
      let s = 0; const R = () => (s = (s * 1103515245 + 12345 + id.length) % 2147483648) / 2147483648;
      for (let i = 0; i < n * n; i++) { const k = 0.9 + 0.1 * R(); for (let c = 0; c < 3; c++) a[i * 3 + c] = standin[c] / 255 * k; }
    } else if (mode === 'cells') a = shrink(bmp, 0, 0, bmp.width, bmp.height, n);
    else { const s = Math.min(bmp.width, bmp.height); a = shrink(bmp, (bmp.width - s) >> 1, (bmp.height - s) >> 1, s, s, n); }
    if (mode !== 'cells') {
      a = seamless(a, n, true, mode === 'wrap');
      if (t.sat || t.gain) for (let i = 0; i < n * n; i++) { const g = (a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2]) / 3; for (let c = 0; c < 3; c++) a[i * 3 + c] = clamp((g + (a[i * 3 + c] - g) * (t.sat ?? 1)) * (t.gain ?? 1)); }
      if (t.light) {                                                    // a derived, paintable copy: grey, light, contrast kept
        let m = 0; const G = new Float32Array(n * n); for (let i = 0; i < n * n; i++) { G[i] = (a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2]) / 3; m += G[i]; } m /= n * n;
        for (let i = 0; i < n * n; i++) { const v = clamp((G[i] - m) * 1.15 + t.light); a[i * 3] = a[i * 3 + 1] = a[i * 3 + 2] = v; }
      }
      if (LIGHT[id]) {
        let m = 0; for (const v of a) m += v; m /= a.length;
        const k = LIGHT[id] / Math.max(m, 0.05); for (let i = 0; i < a.length; i++) a[i] = clamp(a[i] * k);
        // even the big blotches out a little (a tinted wall should read as one colour)
        const [c, g] = canvas(n, n), img = g.createImageData(n, n); let lm = 0;
        for (let i = 0; i < n * n; i++) { const l = (a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2]) / 3; lm += l; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = Math.round(l * 255); img.data[i * 4 + 3] = 255; }
        lm /= n * n; g.putImageData(img, 0, 0);
        const [c2, g2] = canvas(n, n); g2.filter = `blur(${n / 10}px)`; g2.drawImage(c, 0, 0); const B = g2.getImageData(0, 0, n, n).data;
        for (let i = 0; i < n * n; i++) { const d = (B[i * 4] / 255 - lm) * 0.5; for (let ch = 0; ch < 3; ch++) a[i * 3 + ch] = clamp(a[i * 3 + ch] - d); }
      }
    }
    // gutter: wrap squares take their own opposite edge; bands wrap along x and repeat their top / bottom rows; cells repeat edges
    const wrapX = mode !== 'cells', wrapY = mode === 'wrap';
    for (let r = -GUT; r < n + GUT; r++) for (let cI = -GUT; cI < n + GUT; cI++) {
      const sr = wrapY ? (r + n) % n : Math.min(n - 1, Math.max(0, r)), sc = wrapX ? (cI + n) % n : Math.min(n - 1, Math.max(0, cI));
      const o = ((y0 + GUT + r) * W + (x0 + GUT + cI)) * 3, s = (sr * n + sc) * 3;
      atlas[o] = a[s]; atlas[o + 1] = a[s + 1]; atlas[o + 2] = a[s + 2];
    }
    const r6 = v => Math.round(v * 1e6) / 1e6;
    meta.tiles[id] = { rect: [r6((x0 + GUT) / W), r6((y0 + GUT) / H), r6(n / W), r6(n / H)], metres: t.metres ?? 1, tile: mode, source: src, ...(t.cells ? { cells: t.cells } : {}) };
    console.log(`${id.padEnd(13)} ${src.padEnd(9)} slot ${JSON.stringify(slot)}`);
  }
  const [c, g] = canvas(W, H), img = g.createImageData(W, H);
  for (let i = 0; i < W * H; i++) { img.data[i * 4] = Math.round(clamp(atlas[i * 3]) * 255); img.data[i * 4 + 1] = Math.round(clamp(atlas[i * 3 + 1]) * 255); img.data[i * 4 + 2] = Math.round(clamp(atlas[i * 3 + 2]) * 255); img.data[i * 4 + 3] = 255; }
  g.putImageData(img, 0, 0);
  const [s, sg] = canvas(W / 2, H / 2); sg.imageSmoothingEnabled = true; sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, W / 2, H / 2);
  const b64 = async (cv, q) => { const b = await cv.convertToBlob({ type: 'image/webp', quality: q }); const u = new Uint8Array(await b.arrayBuffer()); let str = ''; for (let i = 0; i < u.length; i += 0x8000) str += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(str); };
  return { meta, big: await b64(c, 0.9), small: await b64(s, 0.88) };
}, { jobs, W, H, SLOT, GUT, LIGHT });
await browser.close();

mkdirSync(join(ROOT, 'textures'), { recursive: true });
writeFileSync(join(ROOT, 'textures', 'atlas.webp'), Buffer.from(res.big, 'base64'));
writeFileSync(join(ROOT, 'textures', 'atlas-1024.webp'), Buffer.from(res.small, 'base64'));
const meta = {
  _doc: 'written by tools/build-atlas.mjs — do not edit by hand. rect = [u, v, w, h] of the painted area as fractions of the atlas width (u, w) and height (v, h) (v 0 = top row); metres = world size of one repeat. size = width (kept for older readers); the atlas is width x height (4 squares of 512 across, 6 rows since the stone styles 2026-11-30); the small one is half of each.',
  file: 'atlas.webp', small: 'atlas-1024.webp', size: W, width: W, height: H, slot: SLOT, gutter: GUT, tiles: res.meta.tiles, missing: res.meta.missing,
};
writeFileSync(join(ROOT, 'data', 'atlas.json'), JSON.stringify(meta, null, 1) + '\n');
console.log(`atlas ${W} x ${H}: ${Math.round(Buffer.from(res.big, 'base64').length / 1024)} KB, small ${W / 2} x ${H / 2}: ${Math.round(Buffer.from(res.small, 'base64').length / 1024)} KB`);
if (meta.missing.length) console.log('MISSING (stand-ins, run tools/codex-textures.mjs):', meta.missing.join(' '));
