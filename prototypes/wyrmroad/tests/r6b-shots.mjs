// R6b — the street pieces R6 left, in a browser, desktop + phone:
//   node prototypes/wyrmroad/tests/r6b-shots.mjs [--base http://localhost:8401] [--device desktop|phone|both] [--only saltmere,kingsway@3]
//        [--part streets,housekit] [--out r3-r6b]
// streets: every street R6b changed, mid-fight (the render demo, 2 heroes + 10 foes; `id@n` = section n, e.g. the Kingsway's
//   castle on its hill or Saltmere's lighthouse further along), plus the scenic camera on a few (no fight in the way);
// housekit: the House Kit review page, Trades & farm → Coast, camp & siege (every new piece, desktop + phone).
// Pictures: tests/shots/<out>/<device>-<name>.png + report.json (console errors, draw calls, triangles, the street's kit
// stats and weather). Takes the machine-wide heavy lock through the Playwright hook (browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), DEV = flag('--device', 'both'), OUT = flag('--out', 'r3-r6b'), PART = flag('--part', 'streets,housekit');
const DEVICES = { desktop: { w: 1280, h: 720, q: 'high', mobile: false }, phone: { w: 390, h: 844, q: 'low', mobile: true } };
const want = DEV === 'both' ? ['desktop', 'phone'] : DEV.split(',');
// the streets R6b changed: pieces (R6b.1/.2), weather light (R6b.3), spires / front plants / snow (R6b.4)
const STREETS = ['saltmere', 'saltmere@3', 'rookhaven', 'siege', 'siege@2', 'kingsway@3', 'homefront', 'spine', 'wyrmback', 'foundry', 'belltower', 'belltower@4', 'lanternvoid',
  'brokenreach', 'bellwater', 'crownhollow', 'burningcrown', 'undermaw', 'highpass', 'thornwood', 'wraithlight', 'gallows', 'fenmere', 'ashfall', 'wildwyrm', 'frostwood'];
const SCENIC = ['saltmere', 'kingsway', 'siege', 'spine'];
const list = flag('--only', '') ? flag('--only', '').split(',') : STREETS;
const dir = fileURLToPath(new URL(`./shots/${OUT}/`, import.meta.url)); mkdirSync(dir, { recursive: true });

const browser = await chromium.launch();
const report = [];
for (const dev of want) {
  const D = DEVICES[dev];
  const ctx = await browser.newContext({ viewport: { width: D.w, height: D.h }, isMobile: D.mobile, hasTouch: D.mobile, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  let errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' || /\[wyrmroad\]/.test(m.text())) errors.push(m.text()); });
  const shoot = async (name, url, wait = 4500) => {
    errors = [];
    const t0 = Date.now();
    await page.goto(url);
    try { await page.waitForFunction(() => window.demo?.ready, null, { timeout: 240000 }); } catch { errors.push('not ready in 240 s'); }
    await page.waitForTimeout(wait);
    const info = await page.evaluate(() => { const v = window.demo?.view; if (!v) return null; const st = v.stats(); return { calls: st.calls, triangles: st.triangles, kit: v.theme?.kit || null, weather: v.theme?.weather || null }; }).catch(() => null);
    await page.screenshot({ path: `${dir}${dev}-${name}.png` });
    report.push({ device: dev, name, secs: (Date.now() - t0) / 1000, ...info, errors: errors.slice(0, 6) });
    console.log(dev, name, info ? `${info.calls} calls ${Math.round(info.triangles / 1000)}k tris ${info.weather || ''}` : '', errors.length ? 'ERRORS ' + errors.slice(0, 2).join(' | ') : '');
  };
  if (PART.includes('streets')) {
    for (const s of list) {
      const [id, sec] = s.split('@');
      await shoot(sec ? `${id}-s${sec}` : id, `${BASE}/prototypes/wyrmroad/tests/render-demo.html?ch=${id}&n=2&skip=8&foes=10&q=${D.q}&tough=1&exact=1${sec ? `&sec=${sec}` : ''}`);
    }
    if (!flag('--only', '')) for (const id of SCENIC) await shoot(`${id}-scenic`, `${BASE}/prototypes/wyrmroad/tests/render-demo.html?ch=${id}&n=1&foes=0&q=${D.q}&scenic=1&exact=1`, 9000);
  }
  if (PART.includes('housekit')) {
    // the overview, then close-ups (&tfocus = a piece's number in the group): lighthouse, ship furled / set, stilt house,
    // the three tents, cook fire, the trebuchet cocked / loosed, the mantlet + stake barrier + shot pile
    const focus = dev === 'desktop' ? [null, 0, 2, 3, 4, 7, 9, 10, 11, 13] : [null, 2, 7, 10];
    for (const fi of focus) {
      errors = [];
      const name = fi == null ? 'housekit-camp' : `housekit-camp-${fi}`;
      await page.goto(`${BASE}/housekit/?mode=trades&tgroup=camp${fi == null ? '' : '&tfocus=' + fi}`);
      await page.waitForTimeout(fi == null ? 9000 : 6000);
      await page.screenshot({ path: `${dir}${dev}-${name}.png` });
      report.push({ device: dev, name, errors: errors.slice(0, 6) });
      console.log(dev, name, errors.length ? 'ERRORS ' + errors.slice(0, 2).join(' | ') : '');
    }
  }
  await ctx.close();
}
await browser.close();
writeFileSync(dir + 'report.json', JSON.stringify(report, null, 1));
