// Farhaul H0 — the 8 km realm in the browser: (1) a world saved on H1's 32 km realm (a copy of the H1 browser profile)
// continues and wakes at the new Landing with its bag; (2) a new world starts at the Landing, within 300 m of the
// middle (the start town) — shots of both, page ready times, 0 console errors. Desktop 1366 × 860, phone 390 × 664.
//   node prototypes/farhaul/tools/h0-check.mjs [--phone] [--seed 4242]
// → prototypes/farhaul/shots/h0/<device>-{moved,start,start-map}.png + h0-<device>.json. Takes the heavy-job lock.
import { chromium } from 'playwright';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const opt = k => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : null; };
const phone = has('phone'), tag = phone ? 'phone' : 'desktop', out = process.env.OUT_DIR || 'prototypes/farhaul/shots/h0';   // OUT_DIR: another folder (the H2 fixes' after shots)
mkdirSync(out, { recursive: true });
const results = [], times = {}, errors = [];
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', name, detail); };

async function run(profile, fn) {
  const ctx = await chromium.launchPersistentContext(profile, phone
    ? { viewport: { width: 390, height: 664 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
    : { viewport: { width: 1366, height: 860 } });
  const page = ctx.pages()[0] || await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('PAGEERROR ' + e.message));
  try { await fn(page); } catch (e) { log('FAILED', e.message); await page.screenshot({ path: `${out}/${tag}-failed.png` }).catch(() => {}); }
  await ctx.close();
}
const S = page => page.evaluate(() => window.gameEye.state());
const tap = async (page, sel) => { const l = page.locator(sel).first(); if (phone) await l.tap(); else await l.click(); };
const play = async (page, key) => {
  const t = Date.now();
  await page.waitForFunction(() => ['play', 'failed'].includes(window.gameEye?.state().mode), null, { timeout: 500000, polling: 500 });
  times[key] = +((Date.now() - t) / 1000).toFixed(1);
  for (let k = 0; k < 40 && !(await S(page)).settled; k++) await page.waitForTimeout(500);
  await page.waitForTimeout(2000);
};
const where = page => page.evaluate(() => {
  const w = window.gameEye.app.world, R = w.realm, st = R.startTown(), W = w.ctl.walker, mid = R.size / 2;
  return { size: R.size, at: [Math.round(W.x), Math.round(W.z)], fromMid: Math.round(Math.hypot(W.x - mid, W.z - mid)), start: st && { R: Math.round(st.R), name: R.features.find(f => f.kind === 'town' && f.start)?.name, fromMid: Math.round(Math.hypot(st.x - mid, st.z - mid)), fromYou: Math.round(Math.hypot(st.x - W.x, st.z - W.z)) }, landing: window.gameEye.app.link.view.world.landing };
});

// (1) an H1 world (32 km) moves onto the 8 km realm
const h1 = `test-results/farhaul/profile-${tag}`, moved = `test-results/farhaul/profile-h0-moved-${tag}`;
if (existsSync(h1)) {
  rmSync(moved, { recursive: true, force: true }); cpSync(h1, moved, { recursive: true });
  await run(moved, async page => {
    await page.goto('http://localhost:8401/prototypes/farhaul/');
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
    if (!await page.evaluate(() => !!document.querySelector('[data-act=continue]'))) { log('no H1 save in the profile: skipped'); return; }
    const before = await page.evaluate(async () => { const r = await window.gameEye.store.get(); const s = JSON.parse(r.text).state; return { size: s.world.realmSize ?? null, bag: s.players.p1.bag.filter(Boolean).length, landing: s.world.landing }; });
    await tap(page, '[data-act=continue]'); await play(page, 'moved');
    const st = await S(page), w = await where(page);
    check('an H1 (32 km) world continues on the 8 km realm', st.mode === 'play' && w.size === 8192, JSON.stringify({ before, w }));
    check('it wakes at the Landing with its bag', w.start && w.start.fromYou <= w.start.R + 40 && st.bag.filter(Boolean).length === before.bag, `bag ${st.bag.filter(Boolean).length}/${before.bag}, ${w.start?.fromYou} m from the Landing`);
    await page.screenshot({ path: `${out}/${tag}-moved.png` });
  });
}
// (2) a new world starts at the Landing (twice: first visit makes the realm, the second reads it from the store)
const fresh = `test-results/farhaul/profile-h0-${tag}`;
rmSync(fresh, { recursive: true, force: true });
for (const visit of ['first', 'again']) await run(fresh, async page => {
  await page.goto('http://localhost:8401/prototypes/farhaul/');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await page.waitForTimeout(600);
  if (visit === 'first') {
    await tap(page, '[data-act=new]'); await page.waitForSelector('.fa-new');
    await page.locator('.fa-new input').fill(opt('seed') || '4242');
    await tap(page, '[data-act=start]');
  } else await tap(page, '[data-act=continue]');
  await play(page, 'new-' + visit);
  const st = await S(page), w = await where(page);
  log(visit, JSON.stringify(w));
  if (visit === 'first') {
    check('a new world plays on the 8 km realm', st.mode === 'play' && w.size === 8192);
    check('the Landing (start town) is within 300 m of the middle', w.start && w.start.fromMid <= 300, JSON.stringify(w.start));
    check('the settler starts beside the Landing (at its gate)', w.start && w.start.fromYou <= w.start.R + 40 && w.fromMid < 500, `${w.start?.fromYou} m from its middle (town radius ${w.start?.R} m), ${w.fromMid} m from the middle`);
    await page.screenshot({ path: `${out}/${tag}-start.png` });
    // turn round to face the town and look again
    await page.evaluate(() => { const w = window.gameEye.app.world, st = w.realm.startTown(), W = w.ctl.walker; W.yaw = Math.atan2(-(st.x - W.x), -(st.z - W.z)); });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${out}/${tag}-start-town.png` });
    await page.keyboard.press('KeyM').catch(() => {}); await page.waitForTimeout(2500);
    if ((await S(page)).map) await page.screenshot({ path: `${out}/${tag}-start-map.png` });
  } else check('it continues from the store', st.mode === 'play' && w.size === 8192);
  await page.evaluate(() => window.gameEye.saveNow?.());
});
check('0 console errors', errors.length === 0, errors.slice(0, 3).join(' | '));
writeFileSync(`${out}/h0-${tag}.json`, JSON.stringify({ results, times, errors }, null, 1));
log('ready times (s)', JSON.stringify(times));
log(results.filter(r => r.ok).length + ' / ' + results.length + ' pass');
