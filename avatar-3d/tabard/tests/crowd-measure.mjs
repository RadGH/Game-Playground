// Crowd memory + frame time, before / after shared NPC textures (2026-12-03, codex-recommendations "Tabard fit and memory").
// A phone-sized browser (390 × 844, touch, 3× pixels: Tabard's phone rules apply, 512² textures) opens the crowd test with
// 48 characters in four repeated outfits (?tab=crowd&n=48&outfits=repeat), once with one texture per character (share=0,
// as before) and once shared, each in a fresh browser. Measures: textures on the graphics card and their size (every
// distinct map in the scene), the browser's memory (all its processes, private bytes, Windows), JS heap, time to dress,
// and frame time over 10 s (mean, 95th percentile). This is a desktop GPU pretending to be a phone — the owner's
// physical iPhone measurement is still to do (same URL on the phone).
//   node avatar-3d/tabard/tests/crowd-measure.mjs [--base http://localhost:8401] [--n 48] [--runs 2]
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';

const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), N = +arg('n', 48), RUNS = +arg('runs', 2);
// O15: --o15 compares beards with volume + hair extras off (before) and on (after), textures shared both times, with the
// men in beards and everyone in a hair extra (&beards=1)
const O15 = process.argv.includes('--o15');
// O16b: --o16 compares the same worst-case crowd (men in beards, everyone in a hair extra, textures shared) on the code
// before (--before, default the stable server 8400 = the commit before O16) and after (--base, the dev server 8401);
// the crowd page now tells each person the camera distance like a game does (the old code ignores it)
const O16 = process.argv.includes('--o16'), BEFORE = arg('before', 'http://localhost:8400');
// P3b: --p3b compares the crowd drawn with Tabard's far LOD from 8 m (&lod=8: nearly everyone far) with the far capes /
// hair sway off (&sway=0, before) and on (after), same code, textures shared
const P3B = process.argv.includes('--p3b');
// O19: --o19 compares the same worst-case crowd on the dev server with the cape cloth rules off (window.__tabardO19Off,
// before) and on (after), alternated, textures shared
const O19 = process.argv.includes('--o19');

/** Chrome-family processes now: pid → private bytes (Windows). The browser's own are the ones that appear after launch. */
function chromeProcs() {
  if (process.platform !== 'win32') return new Map();
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Process | Where-Object { $_.ProcessName -like "*chrom*" } | ForEach-Object { "$($_.Id) $($_.PrivateMemorySize64)" }'], { encoding: 'utf8' });
    return new Map(out.trim().split(/\r?\n/).filter(Boolean).map(l => l.trim().split(' ').map(Number)));
  } catch { return new Map(); }
}
const treeMB = before => { const now = chromeProcs(); let b = 0, any = false; for (const [pid, bytes] of now) if (!before.has(pid)) { b += bytes; any = true; } return any ? Math.round(b / 1048576) : null; };

async function run(share, o15off = false, at = base, extra = '') {
  const before = chromeProcs();
  // uncapped frames (no vsync, no 60 fps limit), so the frame time shows the real cost, not the screen's refresh
  const browser = await chromium.launch({ args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  if (o15off) await page.addInitScript(() => { globalThis.__tabardO15Off = 1; });
  if (O19 && !extra.includes('o19on')) await page.addInitScript(() => { globalThis.__tabardO19Off = 1; });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`${at}/avatar-3d/tabard/index.html?tab=crowd&n=${N}&outfits=repeat&share=${share ? 1 : 0}${O15 || O16 || O19 ? '&beards=1' : ''}${extra}`);
  await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.tab === 'crowd' && window.__tabard.crowdMs > 0 && window.__tabard.actors.length > 0, null, { timeout: 240000 });
  await page.waitForTimeout(3000);
  const m = await page.evaluate(async () => {
    const T = window.__tabard;
    // frame times over 10 s
    const dts = [];
    await new Promise(res => { let last = performance.now(); const t0 = last; const f = now => { dts.push(now - last); last = now; if (now - t0 < 10000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
    dts.shift(); dts.sort((a, b) => a - b);
    const mean = dts.reduce((a, b) => a + b, 0) / dts.length, p95 = dts[Math.floor(dts.length * 0.95)];
    // distinct textures the crowd shows (body paint, face, hair, props), their pixels
    const maps = new Set();
    for (const a of T.actors) a.group.traverse(o => { if (o.isMesh) for (const mat of [].concat(o.material)) for (const k of ['map', 'alphaMap', 'normalMap']) if (mat?.[k]?.image) maps.add(mat[k]); });
    let bytes = 0, paintBytes = 0, nPaint = 0;
    for (const t of maps) { const w = t.image.width || 0, h = t.image.height || 0; const b = w * h * 4 * (t.generateMipmaps === false ? 1 : 4 / 3); bytes += b; if (w >= 256 && h >= 256 && w === h) { paintBytes += b; nPaint++; } }
    const big = [...maps].filter(t => (t.image.width || 0) >= 256).map(t => t.image.width);
    return { ...T.crowdStats, meanMs: mean, p95Ms: p95, frames: dts.length, distinctMaps: maps.size, mapMB: bytes / 1048576, bigMaps: nPaint, bigMapMB: paintBytes / 1048576, bigSizes: [...new Set(big)],
      heapMB: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null };
  });
  m.browserMB = treeMB(before);
  m.errors = errors.length;
  await browser.close();
  return m;
}

const rows = [];
for (let r = 0; r < RUNS; r++) for (const share of [false, true]) { const m = O19 ? await run(true, false, base, share ? '&o19on=1' : '') : P3B ? await run(true, false, base, share ? '&lod=8&sway=1' : '&lod=8&sway=0') : O16 ? await run(true, false, share ? base : BEFORE) : O15 ? await run(true, !share) : await run(share); rows.push({ share, ...m }); console.log(JSON.stringify({ share, run: r + 1, dressS: +(m.dressMs / 1000).toFixed(1), meanMs: +m.meanMs.toFixed(2), p95Ms: +m.p95Ms.toFixed(2), gpuTextures: m.gpuTextures, distinctMaps: m.distinctMaps, mapMB: +m.mapMB.toFixed(1), bigMaps: m.bigMaps, bigMapMB: +m.bigMapMB.toFixed(1), bigSizes: m.bigSizes, shared: m.shared, browserMB: m.browserMB, heapMB: m.heapMB && +m.heapMB.toFixed(0), errors: m.errors })); }
const avg = (share, k) => { const xs = rows.filter(x => x.share === share).map(x => x[k]).filter(v => v != null); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null; };
console.log(O19 ? '\nsummary (mean of runs)          O19 off (before)    O19 on (after)' : P3B ? '\nsummary (mean of runs)          far, no sway        far, sway (P3b)' : O16 ? '\nsummary (mean of runs)          before (O15 code)   after (O16)' : O15 ? '\nsummary (mean of runs)          before (no beards)  after (beards + extras)' : '\nsummary (mean of runs)          before (one each)   after (shared)');
for (const [k, label] of [['triangles', 'triangles in the crowd'], ['draws', 'draw calls']]) { const b = avg(false, k), a = avg(true, k); console.log(label.padEnd(33) + String(b ?? '-').padStart(12) + String(a ?? '-').padStart(18)); }
for (const [k, label, d] of [['gpuTextures', 'textures on the graphics card', 0], ['bigMaps', 'body + face pictures (≥256 px)', 0], ['bigMapMB', 'their size, MB (with mipmaps)', 1], ['mapMB', 'all crowd textures, MB', 1], ['browserMB', 'browser memory, MB (private)', 0], ['heapMB', 'JS heap, MB', 0], ['dressMs', 'time to dress, ms', 0], ['meanMs', 'frame time mean, ms', 2], ['p95Ms', 'frame time 95th pct, ms', 2]]) {
  const b = avg(false, k), a = avg(true, k);
  console.log(`${label.padEnd(33)}${String(b == null ? '-' : b.toFixed(d)).padStart(12)}${String(a == null ? '-' : a.toFixed(d)).padStart(18)}`);
}
process.exit(rows.some(r => r.errors) ? 1 : 0);
