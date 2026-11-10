// Expansion 1 M4 in a real browser: the phone (js/client/ui/phone.js) and the town shops (js/client/ui/shop.js) on the
// screens' stand-in page (dev.html, County solo through the page's own room), at 1280 x 800, 402 x 780 and 360 x 740:
// the phone button beside the gold (not in the top bar), every app, the phone filling a phone, a Dealer buy taking gold,
// an upgrade, the Wardrobe offering only owned clothes, hidden jobs obscured, keyboard + controller reaching every app —
// and the real game page (?view=simple) summoning the owned jeep beside you. Zero console errors. Pictures:
// tests/shots/phone-*.png. Run (from the playground root, never two suites at once on this VM):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/phone.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const GAME = fileURLToPath(new URL('..', import.meta.url));
const PORT = 8557, ROOT = `http://127.0.0.1:${PORT}/`, PAGE = ROOT + 'prototypes/roverlands/js/client/ui/dev.html';
const SHOTS = join(GAME, 'tests/shots');
test.use({ launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 300_000 });

let proc, dir;
test.beforeAll(async () => {
  mkdirSync(SHOTS, { recursive: true });
  dir = mkdtempSync(join(tmpdir(), 'roverlands-phone-'));
  proc = spawn(process.execPath, [join(GAME, 'server/main.mjs'), '--port', String(PORT), '--host', '127.0.0.1', '--data', dir, '--build', 'phonetest'], { stdio: ['ignore', 'pipe', 'pipe'] });
  let out = ''; proc.stdout.on('data', d => { out += d; }); proc.stderr.on('data', d => { out += d; });
  for (let i = 0; i < 100 && !out.includes('roverlands phonetest on'); i++) await new Promise(r => setTimeout(r, 80));
});
test.afterAll(() => { proc?.kill('SIGTERM'); try { rmSync(dir, { recursive: true, force: true }); } catch { /* tmp */ } });

const PADS = () => {
  const pads = [];
  const mk = i => ({ index: i, id: 'Test pad ' + i, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
  window.__pad = (i, { buttons = {}, axes = [0, 0, 0, 0] } = {}) => {
    pads[i] = pads[i] || mk(i);
    pads[i].buttons.forEach((b, n) => { const v = buttons[n] ?? 0; b.pressed = !!v; b.value = +v; });
    pads[i].axes = [axes[0] || 0, axes[1] || 0, axes[2] || 0, axes[3] || 0];
  };
  navigator.getGamepads = () => pads.map(p => p || null);
};
const SIZES = [['desktop', { viewport: { width: 1280, height: 800 } }], ['phone402', { viewport: { width: 402, height: 780 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }],
  ['phone360', { viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }]];
const shot = (page, name) => page.screenshot({ path: join(SHOTS, 'phone-' + name + '.png') });
const state = page => page.evaluate(() => window.rlui.state());

/** dev.html, County solo, with a saved profile (gold etc.) put in place first. */
async function county(browser, opts, profile = null) {
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript(PADS);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(PAGE);
  await page.waitForFunction(() => window.rlui?.screen === 'title', null, { timeout: 30_000 });
  await page.evaluate(p => { localStorage.setItem('roverlands.soloMode', '"county"'); if (p) localStorage.setItem('roverlands.profile', JSON.stringify(p)); else localStorage.removeItem('roverlands.profile'); }, profile);
  await page.click('[data-solo]');
  await page.waitForFunction(() => window.rlui.screen === 'game' && window.rlui.profile(), null, { timeout: 30_000 });
  await page.waitForTimeout(4000);                 // the start banner goes
  return { ctx, page, errors };
}
const RICH = { v: 1, gold: 5000, owned: { vehicles: ['trail_jeep'], clothes: ['top:tshirt', 'bottom:jeans', 'shoes:sneakers', 'hat:ball_cap'], items: [], kits: [] }, look: null, jobs: {}, ach: {}, stats: {}, seen: { jobs: [] } };

for (const [label, opts] of SIZES) {
  test(`${label}: the phone button, every app, the phone fills a phone, shops`, async ({ browser }) => {
    const { ctx, page, errors } = await county(browser, opts);
    // the phone button sits beside the gold on the row under the flag box — never in the top bar, never on anything
    const btn = page.locator('.rl-phone-btn');
    await expect(btn).toBeVisible();
    const boxes = await page.evaluate(() => ['.rl-flagbox', '.rl-gold', '.rl-phone-btn', '.rl-minimap', '.rl-menu-btn'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return { s, l: r.left, t: r.top, r: r.right, b: r.bottom }; }));
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j];
      expect(a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1, `${a.s} overlaps ${b.s}`).toBe(false);
    }
    const B = boxes.find(x => x.s === '.rl-phone-btn'), F = boxes.find(x => x.s === '.rl-flagbox');
    expect(B.t).toBeGreaterThanOrEqual(F.b - 1);                        // below the top bar's flag box
    expect(B.r - B.l).toBeGreaterThanOrEqual(44);
    await shot(page, `${label}-hud`);
    await btn.click();
    await expect(page.locator('.rl-phone')).toBeVisible();
    expect((await state(page)).phone).toBe('home');
    // the phone: fills a phone; a phone-shaped panel on a desktop; nothing scrolls sideways
    const pr = await page.evaluate(() => { const r = document.querySelector('.rl-phone').getBoundingClientRect(); return { w: r.width, h: r.height, sw: document.querySelector('.rl-phonelayer').scrollWidth, cw: document.querySelector('.rl-phonelayer').clientWidth, iw: innerWidth }; });
    if (label === 'desktop') { expect(pr.w).toBeLessThanOrEqual(400); expect(pr.h).toBeGreaterThan(pr.w * 1.6); }
    else expect(pr.w).toBe(pr.iw);
    expect(pr.sw).toBeLessThanOrEqual(pr.cw);
    // no box inside the layer scrolls (the layer itself is the scroller)
    expect(await page.evaluate(() => [...document.querySelectorAll('.rl-phonelayer *')].filter(e => /(auto|scroll)/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).length)).toBe(0);
    await shot(page, `${label}-home`);
    for (const app of ['garage', 'wardrobe', 'items', 'jobs', 'ach']) {
      await page.click(`[data-app=${app}]`);
      expect((await state(page)).phone).toBe(app);
      await page.waitForTimeout(250);
      await shot(page, `${label}-${app}`);
      await page.click('.rl-ph-head [data-back]');
      expect((await state(page)).phone).toBe('home');
    }
    // Garage: the starting jeep; Items: nothing yet, says where to buy
    await page.click('[data-app=garage]');
    await expect(page.locator('[data-summon=trail_jeep]')).toBeVisible();
    await expect(page.locator('.rl-phone')).toContainText('Buy more at a Dealer');
    await page.click('.rl-ph-head [data-back]'); await page.click('[data-app=items]');
    await expect(page.locator('.rl-phone')).toContainText('Supply store');
    // Jobs: hidden ones obscured; the checklist too
    await page.click('.rl-ph-head [data-back]'); await page.click('[data-app=jobs]');
    await expect(page.locator('.rl-ph-job.locked')).toHaveCount(2);
    await expect(page.locator('.rl-ph-job.locked').first()).toContainText('???');
    await expect(page.locator('.rl-ph-job.locked').first()).toContainText('Requires: launch the rocket');
    await expect(page.locator('.rl-phone')).not.toContainText('Moon Work');
    await page.click('[data-job=farming]');
    await expect(page.locator('.rl-ph-level.open')).toHaveCount(1);
    await expect(page.locator('.rl-ph-level.locked')).toHaveCount(4);
    await shot(page, `${label}-job`);
    await page.click('[data-start]');                                     // Start: a pin at the market
    await expect.poll(() => page.evaluate(() => Object.keys(window.rlui.net.last.pins).length)).toBe(1);
    await page.click('.rl-ph-head [data-back]'); await page.click('.rl-ph-head [data-back]'); await page.click('[data-app=ach]');
    await expect(page.locator('.rl-ph-ach.locked').first()).toContainText('Requires: launch the rocket');
    await page.click('[data-achtab=jobs]');
    await expect(page.locator('.rl-ph-check.locked')).toHaveCount(2);
    await shot(page, `${label}-checklist`);
    // Map + Settings open the game's own screens
    await page.click('.rl-ph-head [data-back]'); await page.click('[data-app=map]');
    await expect(page.locator('.rl-mapscreen')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.rlui.openPhone()); await page.click('[data-app=settings]');
    await expect(page.locator('.rl-modal h2', { hasText: 'Settings' })).toBeVisible();
    await page.keyboard.press('Escape');
    // the shops
    for (const kind of ['dealer', 'outfitter', 'supply']) {
      await page.evaluate(k => window.rlui.openShop({ dealer: { id: 'mf_garage', kind: 'dealer', city: 'mf', name: 'Marrow Flats Garage' }, outfitter: { id: 'mf_out', kind: 'outfitter', city: 'mf', name: 'Marrow Flats Outfitter' }, supply: { id: 'mf_sup', kind: 'supply', city: 'mf', name: 'Marrow Flats Supply Store' } }[k]), kind);
      await expect(page.locator('.rl-shop')).toBeVisible();
      await page.waitForTimeout(400);
      await shot(page, `${label}-${kind}`);
      expect(await page.evaluate(() => document.querySelector('.rl-shoplayer').scrollWidth <= document.querySelector('.rl-shoplayer').clientWidth)).toBe(true);
      await page.keyboard.press('Escape');
      await expect(page.locator('.rl-shop')).toHaveCount(0);
    }
    expect(errors).toEqual([]);
    await ctx.close();
  });
}

test('Dealer + Outfitter: a buy takes gold, owned shows ✓, the Garage + Wardrobe list it; an upgrade; refusals say why', async ({ browser }) => {
  const { ctx, page, errors } = await county(browser, SIZES[0][1], { ...RICH, gold: 600 });
  await page.evaluate(() => window.rlui.openShop({ id: 'mf_garage', kind: 'dealer', city: 'mf', name: 'Marrow Flats Garage' }));
  // the bicycle: 60 gold, one press
  await page.click('[data-buy=bicycle]');
  await expect.poll(() => state(page).then(s => s.gold)).toBe(540);
  await expect(page.locator('.rl-shop .rl-ph-row', { hasText: 'Pedalpush Bicycle' })).toContainText('Owned ✓');
  // the sedan: 400, asks twice
  await page.click('[data-buy=sedan]');
  await expect(page.locator('[data-buy=sedan]')).toContainText('Buy?');
  expect((await state(page)).gold).toBe(540);
  await page.click('[data-buy=sedan]');
  await expect.poll(() => state(page).then(s => s.gold)).toBe(140);
  // too expensive: listed with its price, a press says how much more
  await expect(page.locator('[data-buy=tank]')).toContainText('20,000');
  await page.click('[data-buy=tank]', { force: true });          // aria-disabled on purpose: a press says how much more
  await expect(page.locator('.rl-toast', { hasText: 'more gold' })).toBeVisible();
  await expect(page.locator('.rl-shop .rl-ph-row', { hasText: 'Skyreach Rocket' })).toContainText('250,000');      // M11: for sale, the dearest thing
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('roverlands.profile')).owned.vehicles)).toEqual(['trail_jeep', 'bicycle', 'sedan']);
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.rlui.openPhone('garage'));
  await expect(page.locator('[data-summon]')).toHaveCount(3);
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // the Outfitter: a beanie (25 gold, one press), then it is in the Wardrobe
  await page.evaluate(() => window.rlui.openShop({ id: 'mf_out', kind: 'outfitter', city: 'mf', name: 'Marrow Flats Outfitter' }));
  await page.click('[data-filter=hat]');
  await page.click('[data-buy="hat:beanie"]');
  await expect.poll(() => state(page).then(s => s.gold)).toBe(115);
  await expect(page.locator('.rl-toast', { hasText: 'Achievement: Looking sharp' })).toBeVisible();
  await shot(page, 'outfitter-bought');
  await page.keyboard.press('Escape');
  await page.evaluate(() => window.rlui.openPhone('wardrobe'));
  await expect(page.locator('.rl-ph-chip', { hasText: 'Beanie' })).toBeVisible();
  await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
  // an upgrade from the Jobs app (gold first: the room pays it like a job)
  await page.evaluate(() => window.rlui.net.send({ t: 'buy', item: 'bottom:joggers' }));      // 35: gold 80
  await expect.poll(() => state(page).then(s => s.gold)).toBe(80);
  await page.evaluate(() => window.rlui.openPhone('jobs')); await page.click('[data-job=farming]');
  await page.click('[data-upgrade=farm_tall_sides]', { force: true });
  await expect(page.locator('.rl-toast', { hasText: 'need 520 more gold' })).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test('an upgrade bought on the job page (asks twice, gold taken, Owned ✓)', async ({ browser }) => {
  const { ctx, page, errors } = await county(browser, SIZES[1][1], RICH);
  await page.evaluate(() => window.rlui.openPhone('jobs')); await page.click('[data-job=farming]');
  await page.click('[data-upgrade=farm_tall_sides]');
  await expect(page.locator('[data-upgrade=farm_tall_sides]')).toContainText('Buy?');
  await page.click('[data-upgrade=farm_tall_sides]');
  await expect.poll(() => state(page).then(s => s.gold)).toBe(4400);
  await expect(page.locator('.rl-ph-row', { hasText: 'Tall trailer sides' })).toContainText('Owned ✓');
  await expect(page.locator('.rl-toast', { hasText: 'Upgrade bought: Tall trailer sides' })).toBeVisible();
  await shot(page, 'upgrade-bought');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('roverlands.profile')).jobs.farming.upgrades)).toEqual(['farm_tall_sides']);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('Wardrobe: only owned clothes in the clothing slots; free face choices; the room strips what is not owned', async ({ browser }) => {
  const { ctx, page, errors } = await county(browser, SIZES[0][1], { ...RICH, owned: { ...RICH.owned, clothes: [...RICH.owned.clothes, 'hat:beanie', 'top:hoodie'] } });
  // a look made on the title with a wizard hat: the room swaps it for nothing (never a refusal)
  await page.evaluate(() => window.rlui.net.send({ t: 'me', look: { race: 'human', seed: 5, v: 1, wear: { hat: { id: 'wizard' }, top: { id: 'robe' }, bottom: { id: 'jeans' }, shoes: { id: 'sneakers' } } } }));
  await expect.poll(() => page.evaluate(() => window.rlui.net.last.look?.stripped?.sort().join())).toBe('hat:wizard,top:robe');
  await page.evaluate(() => window.rlui.openPhone('wardrobe'));
  await page.click('[data-wardrobe]');
  await expect(page.locator('.rl-looked .bsheet')).toBeVisible();
  await page.waitForTimeout(2000);
  await expect(page.locator('.rl-looked [data-preset]')).toHaveCount(0);                 // no whole costumes
  await expect(page.locator('.rl-looked [data-random]')).toHaveCount(0);                 // no "Surprise me"
  const cycle = async slot => {
    const seen = [];
    for (let i = 0; i < 6; i++) { await page.click(`.rl-looked [data-wear=${slot}][data-d="1"]`); seen.push(await page.locator(`.rl-looked .b-row:has([data-wear=${slot}]) .sv`).textContent()); }
    return [...new Set(seen)].sort();
  };
  expect(await cycle('hat')).toEqual(['Ball cap', 'Beanie', 'None']);
  expect(await cycle('top')).toEqual(['Hoodie', 'T-shirt']);
  expect(await cycle('shoes')).toEqual(['Sneakers']);
  expect(await page.locator('.rl-looked [data-wear=cape]').count()).toBeGreaterThan(0);
  await shot(page, 'wardrobe');
  // the face tab is all there (free); Roverlands is humans only (owner 2026-11-09), so there is no People row
  await page.click('.rl-looked [data-tab=face]');
  await expect(page.locator('.rl-looked [data-skin]').first()).toBeVisible();
  await expect(page.locator('.rl-looked [data-race]')).toHaveCount(0);
  await page.click('.rl-looked [data-done]');
  await expect(page.locator('.rl-looked')).toHaveCount(0);
  const worn = await page.evaluate(() => window.rlui.net.room.players.find(p => p.pid === window.rlui.net.you).look.wear);
  expect(['none', 'ball_cap', 'beanie']).toContain(worn.hat.id);
  expect(['tshirt', 'hoodie']).toContain(worn.top.id);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('keyboard and controller reach every app: P / LB open, arrows / d-pad move, Enter / A open, Esc / B back', async ({ browser }) => {
  const { ctx, page, errors } = await county(browser, SIZES[0][1]);
  // keyboard
  await page.keyboard.press('KeyP');
  expect((await state(page)).phone).toBe('home');
  const reached = new Set();
  for (const app of ['garage', 'wardrobe', 'items', 'jobs', 'map', 'ach', 'settings']) {
    // walk the focus ring to the app's icon with the arrows only
    for (let i = 0; i < 12; i++) {
      const step = await page.evaluate(want => {
        const cur = document.querySelector('.nav-focus'), tgt = document.querySelector(`[data-app=${want}]`);
        if (cur === tgt) return null;
        const a = cur.getBoundingClientRect(), b = tgt.getBoundingClientRect(), dx = b.x - a.x, dy = b.y - a.y;
        return Math.abs(dy) > 10 ? (dy > 0 ? 'ArrowDown' : 'ArrowUp') : (dx > 0 ? 'ArrowRight' : 'ArrowLeft');
      }, app);
      if (!step) break;
      await page.keyboard.press(step);
    }
    expect(await page.evaluate(() => document.querySelector('.nav-focus')?.dataset.app)).toBe(app);
    await page.keyboard.press('Enter');
    const s = await state(page);
    if (app === 'map') { expect(s.layers).toContain('map'); await page.keyboard.press('Escape'); await page.keyboard.press('KeyP'); }
    else if (app === 'settings') { expect(s.layers).toContain('settings'); await page.keyboard.press('Escape'); await page.keyboard.press('KeyP'); }
    else { expect(s.phone).toBe(app); await page.keyboard.press('Escape'); expect((await state(page)).phone).toBe('home'); }
    reached.add(app);
  }
  expect(reached.size).toBe(7);
  await page.keyboard.press('Escape');
  expect((await state(page)).phone).toBe(null);
  // controller: LB opens, the d-pad moves, A opens an app, B goes back, LB closes
  const tap = async (n) => { await page.evaluate(n => window.__pad(0, { buttons: { [n]: 1 } }), n); await page.waitForTimeout(80); await page.evaluate(() => window.__pad(0, {})); await page.waitForTimeout(80); };
  await page.evaluate(() => window.__pad(0, {})); await page.waitForTimeout(100);
  await tap(4);
  expect((await state(page)).phone).toBe('home');
  // steer the ring with the d-pad only, by where the target is on screen (12 d-pad up, 13 down, 14 left, 15 right)
  for (const want of ['wardrobe', 'map', 'jobs', 'ach']) {
    for (let i = 0; i < 10; i++) {
      const dir = await page.evaluate(w => {
        const cur = document.querySelector('.nav-focus'), tgt = document.querySelector(`[data-app=${w}]`);
        if (cur === tgt) return null;
        const a = cur.getBoundingClientRect(), b = tgt.getBoundingClientRect(), dx = b.x - a.x, dy = b.y - a.y;
        return Math.abs(dy) > 10 ? (dy > 0 ? 13 : 12) : (dx > 0 ? 15 : 14);
      }, want);
      if (dir == null) break;
      await tap(dir);
    }
    expect(await page.evaluate(() => document.querySelector('.nav-focus')?.dataset.app)).toBe(want);
  }
  await tap(0);                                                               // A
  expect((await state(page)).phone).toBe('ach');
  await tap(1);                                                               // B: back home
  expect((await state(page)).phone).toBe('home');
  await tap(4);                                                               // LB: put it away
  expect((await state(page)).phone).toBe(null);
  expect(errors).toEqual([]);
  await ctx.close();
});

test('dev page: Summon from the Garage puts the owned jeep down near you; the last summoned one goes back', async ({ browser }) => {
  const { ctx, page, errors } = await county(browser, SIZES[0][1]);
  await page.evaluate(() => window.rlui.openPhone('garage'));
  await page.click('[data-summon=trail_jeep]');
  await expect.poll(() => page.evaluate(() => (window.rlui.net.last.ents?.list || []).filter(e => e.sum === window.rlui.net.you).length)).toBe(1);
  expect((await state(page)).phone).toBe(null);
  await expect(page.locator('.rl-toast', { hasText: 'Achievement: Ring ring' })).toBeVisible();
  expect(errors).toEqual([]);
  await ctx.close();
});

test('the real game: Summon puts the owned jeep on the ground beside you (County, ?view=simple)', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', m => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(ROOT + 'prototypes/roverlands/index.html?view=simple');
  await page.waitForFunction(() => window.roverlands?.world && !document.getElementById('boot'), null, { timeout: 120_000 });
  await page.evaluate(() => { localStorage.removeItem('roverlands.profile'); localStorage.setItem('roverlands.soloMode', '"county"'); });
  await page.getByRole('button', { name: 'Play solo' }).click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'game' && window.roverlands.session?.walker && window.roverlands.ui.profile(), null, { timeout: 150_000 });
  await page.waitForTimeout(4500);
  const before = await page.evaluate(() => window.roverlands.session.debug().ents.length);
  await page.evaluate(() => window.roverlands.ui.openPhone('garage'));
  await page.click('[data-summon=trail_jeep]');
  await page.waitForFunction(n => window.roverlands.session.debug().ents.length > n, before, { timeout: 30_000 });
  await page.waitForTimeout(2500);                                            // it settles on its wheels
  const r = await page.evaluate(() => {
    const s = window.roverlands.session, me = window.roverlands.ui.net.you;
    const row = window.roverlands.ui.net.last.ents.list.find(e => e.sum === me);
    const e = s.debug().ents.find(x => x.id === row.id), f = s.walker.feet, w = window.roverlands.world;
    return { kind: e.kind, d: Math.hypot(e.p[0] - f[0], e.p[2] - f[2]), up: e.up, above: e.p[1] - w.heightAt(e.p[0], e.p[2]), wet: w.waterAt?.(e.p[0], e.p[2]) ?? null };
  });
  expect(r.kind).toBe('trail_jeep');
  expect(r.d).toBeLessThanOrEqual(25); expect(r.d).toBeGreaterThan(3);
  expect(r.up).toBeGreaterThan(0.85);                                         // on its wheels
  expect(r.above).toBeGreaterThan(0); expect(r.above).toBeLessThan(2.5);      // on the ground, not in it or in the air
  expect(r.wet).toBe(null);
  await page.screenshot({ path: join(SHOTS, 'phone-summon-game.png') });
  expect(errors).toEqual([]);
  await ctx.close();
});
