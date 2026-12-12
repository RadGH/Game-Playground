// Farhaul — H1b check 7: save → reload → Continue keeps everything; Export → Import on a fresh browser profile gives the
// same world. Uses the desktop profile tools/h1-check.mjs made (run that first).
//   node prototypes/farhaul/tools/h1-save.mjs
import { chromium } from 'playwright';
import { rmSync } from 'node:fs';

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok }); console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const snap = page => page.evaluate(() => {
  const g = window.gameEye, v = g.app.link.view, w = g.app.world;
  return { bag: v.me.bag, belt: v.me.belt, held: v.me.held, at: v.me.at.map(n => Math.round(n * 10) / 10), clock: v.clock, piles: v.piles, trees: v.trees, felled: w.edits.list().map(r => r.id).sort(), settings: v.world.settings, seed: v.world.seed, homeReadyAt: v.me.homeReadyAt };
});
async function open(ctx, how) {
  const page = ctx.pages()[0] || await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto('http://localhost:8401/prototypes/farhaul/');
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await how(page);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 500000, polling: 1000 });
  await page.waitForTimeout(1500);
  return { page, errors };
}

// 1. continue, save, reload, continue
const ctx = await chromium.launchPersistentContext('test-results/farhaul/profile-desktop', { viewport: { width: 1366, height: 860 }, acceptDownloads: true });
let { page, errors } = await open(ctx, p => p.locator('[data-act=continue]').click());
await page.evaluate(() => window.gameEye.saveNow());
const a = await snap(page);
await page.reload();
await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
const line = await page.locator('[data-act=continue] small').textContent();
await page.locator('[data-act=continue]').click();
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 500000, polling: 1000 });
await page.waitForTimeout(1500);
const b = await snap(page);
check('7 Continue line on the title', /World 4242/.test(line), line);
for (const k of ['bag', 'belt', 'held', 'piles', 'trees', 'felled', 'settings', 'seed', 'homeReadyAt']) check(`7 reload keeps ${k}`, JSON.stringify(a[k]) === JSON.stringify(b[k]), JSON.stringify(a[k]).slice(0, 120));
check('7 reload keeps where you stood', Math.hypot(a.at[0] - b.at[0], a.at[2] - b.at[2]) < 0.6, `${a.at} → ${b.at}`);
check('7 play time goes on from where it was', b.clock >= a.clock && b.clock < a.clock + 15000, `${a.clock} → ${b.clock}`);
const stumpsDrawn = await page.evaluate(ids => ids.filter(id => window.gameEye.app.world.edits.get(id)).length, b.felled);
check('7 felled trees still felled', b.felled.length > 0 && stumpsDrawn === b.felled.length, `${b.felled.length}`);
// 2. Export from the menu
await page.keyboard.press('Escape'); await page.waitForSelector('.fa-menu-list');
const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-m=export]').click()]);
const file = 'test-results/farhaul/export.json';
await dl.saveAs(file);
check('7 Export downloads a file', /farhaul-world-4242\.json/.test(dl.suggestedFilename()), dl.suggestedFilename());
const c = await snap(page);
console.log('errors (first profile)', errors);
await ctx.close();

// 3. Import on a fresh profile
rmSync('test-results/farhaul/profile-import', { recursive: true, force: true });
const ctx2 = await chromium.launchPersistentContext('test-results/farhaul/profile-import', { viewport: { width: 1366, height: 860 } });
({ page, errors } = await open(ctx2, async p => {
  const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('[data-act=import]').click()]);
  await fc.setFiles(file);
}));
const d = await snap(page);
for (const k of ['bag', 'belt', 'piles', 'trees', 'felled', 'settings', 'seed']) check(`7 import keeps ${k}`, JSON.stringify(c[k]) === JSON.stringify(d[k]), JSON.stringify(d[k]).slice(0, 120));
check('7 import puts you where you stood', Math.hypot(c.at[0] - d.at[0], c.at[2] - d.at[2]) < 0.6);
console.log('errors (import profile)', errors);
await ctx2.close();
console.log(results.filter(r => !r.ok).length ? 'SOME FAILED' : 'ALL PASS');
