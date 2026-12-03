// Larkfield — fog must never wash the picture out (lessons rule 75; owner's phone screenshot 2026-12-02: fog turned the
// whole screen flat teal-grey, the farmhouse a pale pink blob, the farmer barely readable). From the playground folder,
// with the dev server on 8401 (one browser, through the machine-wide lock):
//   node prototypes/larkfield/tests/ui/fog.mjs                 phone portrait 390×844 (LF_SIZES=desktop,phone,landscape)
// A new farm on its porch; a clear morning at 06:30 for comparison, then a forced fog day at 06:30, 08:00, 09:00 and
// 10:00 (the fog lifts by late morning: the Biome Kit's fog day turns cloudy at 11:00). For each picture:
//   (a) the farmer's own pixels stand out from the ground round him by at least MIN_CONTRAST (the 90th percentile of
//       each farmer-box pixel's distance to the ground's median colour, 0..441 RGB units),
//   (b) at most MAX_TEAL of the near-ground cells (a ring 40–150 CSS px round him) land on the palette's teal shades,
//   (c) the near ground keeps some spread (its luminance standard deviation ≥ MIN_SPREAD).
// Screenshots: test-results/larkfield/fog/<size>-<name>.png. Prints PASS / FAIL; exits 1 on any FAIL.
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.env.LF_URL || 'http://localhost:8401/prototypes/larkfield/?dev=1';
const OUT = 'test-results/larkfield/fog';
fs.mkdirSync(OUT, { recursive: true });
const ALL = { desktop: { width: 1280, height: 800, touch: false }, phone: { width: 390, height: 844, touch: true }, landscape: { width: 844, height: 390, touch: true } };
const sizes = (process.env.LF_SIZES || 'phone').split(',').filter(k => ALL[k]);
const MIN_CONTRAST = 70, MAX_TEAL = 0.12, MIN_SPREAD = 9;
const TEAL = ['#16323d', '#245a6b', '#3d8a96', '#7cc1c4'];
let fails = 0;

async function run(tag) {
  const V = ALL[tag];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: V.width, height: V.height }, ...(V.touch ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}) });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'} ${tag}: ${what}`); if (!ok) fails++; return ok; };
  const eye = () => page.evaluate(() => window.gameEye?.state());
  const dev = m => page.evaluate(x => window.gameEye.dev(x), m);
  const nap = ms => page.waitForTimeout(ms);
  const waitEye = (fn, ms) => page.waitForFunction(src => { const s = window.gameEye?.state(); return !!s && new Function('s', `return (${src})(s)`)(s); }, fn.toString(), { timeout: ms, polling: 250 });
  const tap = async sel => { const l = page.locator(sel).first(); if (V.touch) await l.tap(); else await l.click(); };
  try {
    await page.goto(BASE);
    await waitEye(s => s.screen === 'title', 120000);
    await page.waitForFunction(() => !document.querySelector('.lf-front-title.is-bare'), null, { timeout: 120000 });
    await tap('.lf-front-title [data-act="new"]');
    await waitEye(s => s.screen === 'creator', 20000);
    await waitEye(s => s.stage?.drawn, 60000);
    await tap('.lf-cre-val'); await nap(400);
    await tap('[data-act="next"]');
    await waitEye(s => s.screen === 'naming', 10000);
    await page.locator('input[name="you"]').fill('Robin');
    await tap('[data-act="start"]');
    await waitEye(s => s.play && s.me, 180000);
    await nap(2500);
    // a picture, measured in the page (the screenshot decoded on a 2D canvas)
    async function look(name) {
      const png = await page.screenshot({ path: `${OUT}/${tag}-${name}.png` });
      const s = await eye();
      return page.evaluate(async ([b64, me, teal]) => {
        const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const k = img.width / innerWidth, px = g.getImageData(0, 0, c.width, c.height).data;
        const at = (x, y) => { const i = (Math.round(y * k) * c.width + Math.round(x * k)) * 4; return [px[i], px[i + 1], px[i + 2]]; };
        const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const T = teal.map(hex), lum = p => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
        const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        // the farmer: a box over his drawn body (feet at screenOfMe, ~1.9 m tall); the ground: a ring round him
        const [fx, fy] = me, body = [], ground = [];
        for (let y = fy - 46; y <= fy + 2; y += 1) for (let x = fx - 10; x <= fx + 10; x += 1) body.push(at(x, y));
        for (let r = 40; r <= 150; r += 4) for (let a = 0; a < Math.PI * 2; a += 0.12) { const x = fx + Math.cos(a) * r, y = fy + Math.sin(a) * r; if (x > 4 && y > 90 && x < innerWidth - 4 && y < innerHeight - 140) ground.push(at(x, y)); }
        const med = [0, 1, 2].map(ch => { const v = ground.map(p => p[ch]).sort((a, b) => a - b); return v[v.length >> 1]; });
        const dist = body.map(p => d(p, med)).sort((a, b) => a - b);
        const contrast = dist[Math.floor(dist.length * 0.9)];
        const tealShare = ground.filter(p => T.some(t => d(p, t) < 18)).length / ground.length;
        const L = ground.map(lum), m = L.reduce((a, b) => a + b, 0) / L.length, spread = Math.sqrt(L.reduce((a, b) => a + (b - m) ** 2, 0) / L.length);
        return { contrast: Math.round(contrast), teal: +tealShare.toFixed(3), spread: +spread.toFixed(1), median: med };
      }, [png.toString('base64'), s.screenOfMe, TEAL]);
    }
    const judge = (name, m, s) => {
      check(m.contrast >= MIN_CONTRAST, `${name}: the farmer stands out from the ground (contrast ${m.contrast} ≥ ${MIN_CONTRAST}; weather ${s.weather}, ${Math.floor(s.clock.minute / 60)}:${String(s.clock.minute % 60).padStart(2, '0')})`);
      check(m.teal <= MAX_TEAL, `${name}: near ground on teal ${Math.round(m.teal * 100)} % ≤ ${MAX_TEAL * 100} % (ground median rgb(${m.median}))`);
      check(m.spread >= MIN_SPREAD, `${name}: the near ground keeps its detail (luminance spread ${m.spread} ≥ ${MIN_SPREAD})`);
    };
    // a clear morning at 06:30 for comparison
    await dev({ op: 'weather', kind: 'clear', when: 'today' });
    await dev({ op: 'minute', minute: 6 * 60 + 30 });
    await nap(8000);
    let s = await eye();
    const clear = await look('clear-0630');
    judge('clear 06:30', clear, s);
    // the fog day
    await dev({ op: 'weather', kind: 'fog', when: 'today' });
    for (const [hh, mm] of [[6, 5], [6, 23], [6, 30], [8, 0], [9, 0], [10, 0]]) {
      await dev({ op: 'minute', minute: hh * 60 + mm });
      await nap(8000);
      s = await eye();
      const m = await look(`fog-${String(hh).padStart(2, '0')}${String(mm).padStart(2, '0')}`);
      judge(`fog ${hh}:${String(mm).padStart(2, '0')}`, m, s);
    }
    check(!errors.length, `zero page errors${errors.length ? ': ' + errors.slice(0, 2).join(' | ') : ''}`);
  } catch (e) {
    check(false, `stopped: ${e.message.split('\n')[0]}`);
  } finally { await ctx.close(); await browser.close(); }
}

for (const tag of sizes) await run(tag);
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
