// The Catacombs in a real browser (render/dungeon-draw.js): the dungeon drawn on its own page (tests/ui/dungeon-view.html:
// the game's view, the dungeon place, the game's camera with the indoor boom) from fixed views — a pillared hall, a
// corridor, the ossuary, the boss hall, looking up at the vault, and more — on desktop and a 360×740 phone, with draw
// calls and triangles per view. Then (unless --no-game) the real game page: a new hero enters a world and the page
// swaps to the catacombs (js/client/place.js usePlace), a few frames run, zero console errors.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/dungeon-shots.mjs [--base http://localhost:8401] [--q medium] [--only desktop|phone] [--no-game]
// Pictures: prototypes/oathwild/shots/dungeon/<desktop|phone>-<q>-*.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const qs = (arg('q', 'medium')).split(',');
const only = arg('only', null);
const OUT = fileURLToPath(new URL('../../shots/dungeon/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [], report = [];
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

// the views: a room by id (or kind), a spot in it (fractions of its rect), where the camera looks
const VIEWS = [
  { name: 'pillared-hall', room: 'first-columns', at: [0.12, 0.5], face: 'E', pitch: 0.12, dist: 6 },
  { name: 'corridor', corridor: 'c-L1-crypt-1-L1-crypt-5', at: [0.15, 0.5], face: 'E', pitch: 0.1, dist: 5 },
  { name: 'ossuary', room: 'bone-hall', at: [0.5, 0.55], face: 'W', pitch: 0.12, dist: 6 },
  { name: 'boss-hall', room: 'throne', at: [0.1, 0.5], face: 'E', pitch: 0.1, dist: 6 },
  { name: 'vault', room: 'first-columns', at: [0.3, 0.5], face: 'E', pitch: -0.3, dist: 4, up: 0.85 },
  { name: 'vault-boss', room: 'throne', at: [0.35, 0.5], face: 'E', pitch: -0.2, dist: 5, up: 0.6 },
  { name: 'chasm', room: 'chasm-hall', at: [0.3, 0.6], face: 'E', pitch: 0.32, dist: 7 },
  { name: 'troll-pit', room: 'deep-hall', at: [0.25, 0.3], face: 'SE', pitch: 0.12, dist: 6 },
  { name: 'goblin-den', room: 'warren-chief', at: [0.75, 0.5], face: 'W', pitch: 0.2, dist: 6 },
  { name: 'crypt', room: 'L1-crypt-1', at: [0.5, 0.5], face: 'S', pitch: 0.15, dist: 5 },
  { name: 'entrance', room: 'crypt-gate', at: [0.6, 0.5], face: 'W', pitch: 0.1, dist: 5 },
  { name: 'fallen-grave', room: 'fallen-grave', at: [0.3, 0.5], face: 'E', pitch: 0.12, dist: 6 },
  { name: 'ramp', corridor: 'c-deep-ossuary-first-columns', at: [0.5, 0.2], face: 'S', pitch: 0.15, dist: 5 },
  { name: 'chapel', room: 'old-chapel', at: [0.2, 0.5], face: 'E', pitch: 0.1, dist: 5 },
  { name: 'wall-close', room: 'first-columns', at: [0.5, 0.06], face: 'N', pitch: 0.3, dist: 6 },
];
const FACE = { N: Math.PI, S: 0, E: Math.PI / 2, W: -Math.PI / 2, SE: Math.PI / 4 };

for (const q of qs) for (const dev of ['desktop', 'phone']) {
  if (only && only !== dev) continue;
  const ctx = await browser.newContext(dev === 'phone' ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`[${dev} ${q}] ${m.text()}`); });
  page.on('pageerror', e => errors.push(`[${dev} ${q}] pageerror: ${e.message}`));
  try {
    await page.goto(`${base}/prototypes/oathwild/tests/ui/dungeon-view.html?q=${q}`);
    await page.waitForFunction(() => document.title === 'ready' || document.title === 'failed', null, { timeout: 240000 });
    const st = await page.evaluate(() => window.dv.stats());
    log(`${dev} ${q}: built ${JSON.stringify(st)}`);
    if (dev === 'desktop') {
      const cp = await page.evaluate(() => window.dv.coplanar(400));
      log(`  rule 83 scan: ${cp.count} overlapping same-plane pairs in ${cp.triangles} triangles`);
      const places = new Map(); for (const h of cp.hits) { const k = h.at.map(v => Math.round(v)).join(','); if (!places.has(k)) places.set(k, h); }
      for (const h of [...places.values()].slice(0, 12)) log(`    ${h.mesh} (${h.plane}) A ${h.a.join(' ')} | B ${h.b.join(' ')}`);
      if (cp.count) errors.push(`[${dev} ${q}] ${cp.count} overlapping same-plane faces (lessons rule 83), first at ${cp.hits[0].at.join(', ')}`);
    }
    report.push({ dev, q, stats: st, views: [] });
    for (const v of VIEWS) {
      const r = await page.evaluate(v => {
        const P = window.dv.plan;
        const room = v.room ? P.rooms.find(r => r.id === v.room) : P.corridors.find(c => c.id === v.corridor);
        const [x0, z0, x1, z1] = room.rect;
        const x = x0 + (x1 - x0) * v.at[0], z = z0 + (z1 - z0) * v.at[1];
        const s = window.dv.walk.standAt(x, z);
        return window.dv.shot(s.x, s.z, v.yaw, v.pitch, v.dist, 40, v.up ?? null);
      }, { ...v, yaw: FACE[v.face] });
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${OUT}${dev}-${q}-${v.name}.png` });
      report.at(-1).views.push({ name: v.name, ...r });
      log(`  ${v.name}: ${r.calls} draw calls, ${r.triangles} triangles, boom ${r.dist.toFixed(2)} m`);
    }
  } catch (e) { errors.push(`[${dev} ${q}] FAILED ${e.message}`); await page.screenshot({ path: `${OUT}${dev}-${q}-fail.png` }).catch(() => {}); }
  await ctx.close();
}
writeFileSync(`${OUT}report.json`, JSON.stringify(report, null, 1));

// ---------------------------------------------------------------- the real page: enter a world, swap to the catacombs
if (!process.argv.includes('--no-game')) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(`[game] ${m.text()}`); });
  page.on('pageerror', e => errors.push(`[game] pageerror: ${e.message}`));
  const screen = n => page.waitForFunction(x => window.gameEye?.state().screen === x, n, { timeout: 120000 });
  try {
    await page.goto(`${base}/prototypes/oathwild/?lite`);
    await screen('title'); await page.locator('[data-act="play"]').first().click(); await screen('chars');
    await page.locator('[data-act="new"]').first().click(); await screen('creator');
    await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 120000 });
    await page.fill('#scr-creator-name-in', 'Deep' + Math.floor(Math.random() * 900));
    await page.locator('[data-go="attributes"]').first().click(); await page.waitForTimeout(400); await page.locator('[data-act="next"]').first().click(); await screen('worlds');
    await page.waitForTimeout(800); await page.locator('[data-act="join"]').first().click();
    await screen('play');
    await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
    await page.waitForTimeout(3000); log('game: in a world');
    await page.evaluate(async () => { const m = await import('./js/client/place.js'); await m.usePlace(window.app, 'catacombs'); await window.app.worldView.ready?.(); });
    await page.waitForTimeout(4000);
    const s = await page.evaluate(() => ({ place: window.app.place, dungeon: !!window.app.worldView?.dungeon, chunks: window.app.worldView?.chunks?.length, sky: window.app.view.sky.visible }));
    log('game: swapped ' + JSON.stringify(s));
    if (!s.dungeon) errors.push('[game] the swapped page does not draw the dungeon');
    await page.screenshot({ path: `${OUT}game-swapped.png` });
    // and back: the open world gets its sky and sun again
    await page.evaluate(async () => { const m = await import('./js/client/place.js'); await m.usePlace(window.app, 'world'); });
    await page.waitForTimeout(2500);
    const b = await page.evaluate(() => ({ place: window.app.place, sky: window.app.view.sky.visible, shadow: window.app.view.sun.castShadow, quality: window.app.view.quality }));
    log('game: back ' + JSON.stringify(b));
    if (!b.sky) errors.push('[game] the sky did not come back after leaving the dungeon');
    if (b.shadow !== (b.quality !== 'low')) errors.push(`[game] the sun's shadows did not come back (${b.quality})`);
    await page.screenshot({ path: `${OUT}game-back.png` });
  } catch (e) { errors.push('[game] FAILED ' + e.message); await page.screenshot({ path: `${OUT}game-fail.png` }).catch(() => {}); }
  await ctx.close();
}
console.log('console errors:', errors.length); for (const e of errors.slice(0, 20)) console.log('  ', e.slice(0, 400));
await browser.close();
process.exit(errors.length ? 1 : 0);
