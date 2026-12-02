// Larkfield — the round-1 player path in a real browser (PLAN §7 L6 / L8), one viewport at a time through the machine-wide
// browser lock (tools/browser-guard.cjs, automatic). From the playground folder, with the dev server on 8401:
//   node prototypes/larkfield/tests/ui/player-path.mjs                 desktop 1280×800, phone 390×844, phone 844×390
//   LF_SIZES=desktop node prototypes/larkfield/tests/ui/player-path.mjs   (desktop | phone | landscape, comma-separated)
// The path: title → New farm → Your look (live farmer drawn) → Names → Loading → the farm; W / the stick moves the
// farmer UP the screen; till, plant, water with the context action; the TV forecast; a resume point is saved, edited
// to 18:02 and loaded with Continue (the real resume path) → Sleep → the summary (saved first) → the radish is a stage
// further; the lane to town on foot → the Feed & Seed: buy seeds (basket → Buy); talk to the nearest townsperson
// (the 3D portrait drawn in the dialog's hole); zero console errors. Screenshots: test-results/larkfield/path/.
// Prints PASS / FAIL lines; exits 1 on any FAIL.
import { chromium } from '@playwright/test';
import fs from 'node:fs';

const BASE = process.env.LF_URL || 'http://localhost:8401/prototypes/larkfield/';
const OUT = 'test-results/larkfield/path';
fs.mkdirSync(OUT, { recursive: true });
const ALL = {
  desktop: { width: 1280, height: 800, touch: false },
  phone: { width: 390, height: 844, touch: true },
  landscape: { width: 844, height: 390, touch: true },
};
const sizes = (process.env.LF_SIZES || 'desktop,phone,landscape').split(',').filter(k => ALL[k]);
let fails = 0;
const results = [];

async function run(tag) {
  const V = ALL[tag];
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: V.width, height: V.height }, ...(V.touch ? { deviceScaleFactor: 2, isMobile: true, hasTouch: true } : {}) });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|rgs\.|games\.radgh\.com|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  const cdp = V.touch ? await ctx.newCDPSession(page) : null;
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
  const check = (ok, what) => { const line = `${ok ? 'PASS' : 'FAIL'} ${tag}: ${what}`; console.log(line); results.push(line); if (!ok) fails++; return ok; };
  const eye = () => page.evaluate(() => window.gameEye?.state());
  const shot = name => page.screenshot({ path: `${OUT}/${tag}-${name}.png` });
  const waitEye = (fn, ms = 60000, arg = null) => page.waitForFunction(([src, a]) => { const s = window.gameEye?.state(); return !!s && new Function('s', 'a', `return (${src})(s, a)`)(s, a); }, [fn.toString(), arg], { timeout: ms, polling: 200 });
  const tapEl = async sel => { const l = page.locator(sel).first(); if (V.touch) await l.tap(); else await l.click(); };
  // the context action: E on a keyboard, the big HUD button on a phone (a real touch at its centre)
  async function act(holdMs = 90) {
    if (!V.touch) { await page.keyboard.down('KeyE'); await page.waitForTimeout(holdMs); await page.keyboard.up('KeyE'); return; }
    const b = await page.locator('.lf-hud-act').boundingBox();
    const c = [b.x + b.width / 2, b.y + b.height / 2];
    await touch('touchStart', [c]); await page.waitForTimeout(holdMs); await touch('touchEnd', []);
  }
  // walk toward a point (or a moving person): keys on a desktop, the floating stick on a phone
  let held = new Set();
  async function steer(dir) {
    if (!V.touch) {
      const want = new Set();
      if (dir) { const [dx, dz] = dir; if (dx > 0.38) want.add('KeyD'); if (dx < -0.38) want.add('KeyA'); if (dz < -0.38) want.add('KeyW'); if (dz > 0.38) want.add('KeyS'); }
      for (const k of held) if (!want.has(k)) await page.keyboard.up(k);
      for (const k of want) if (!held.has(k)) await page.keyboard.down(k);
      held = want; return;
    }
    const o = [V.width * 0.22, V.height * 0.8];
    if (!dir) { if (held.size) { await touch('touchEnd', []); held = new Set(); } return; }
    if (!held.size) { await touch('touchStart', [o]); held = new Set(['stick']); }
    await touch('touchMove', [[o[0] + dir[0] * 48, o[1] + dir[1] * 48]]);
  }
  async function walkTo(target, reach = 1, ms = 240000) {
    const t0 = Date.now();
    let s = await eye();
    while (Date.now() - t0 < ms) {
      const at = typeof target === 'function' ? target(s) : target;
      if (!at) break;
      const dx = at[0] - s.me.pos[0], dz = at[1] - s.me.pos[2], d = Math.hypot(dx, dz);
      if (d <= reach) break;
      await steer([dx / d, dz / d]);
      await page.waitForTimeout(d > 12 ? 300 : 90);
      s = await eye();
    }
    await steer(null);
    await page.waitForTimeout(400);
    return eye();
  }

  try {
    // ---------------------------------------------------------------- 1. title → creator → names → loading → farm
    await page.goto(BASE);
    await waitEye(s => s.screen === 'title', 120000);
    await page.waitForFunction(() => !document.querySelector('.lf-front-title.is-bare'), null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    await shot('01-title');
    check(true, 'title over the live valley');
    await tapEl('.lf-front-title [data-act="new"]');
    await waitEye(s => s.screen === 'creator', 20000);
    await waitEye(s => s.stage?.drawn, 60000);
    await page.waitForTimeout(2500);
    await shot('02-creator');
    check((await eye()).stage?.drawn, 'the creator draws the live farmer in its stage');
    await tapEl('.lf-cre-val');                                     // a value grid opens (C's creator)
    await page.waitForTimeout(400);
    await tapEl('[data-act="next"]');
    await waitEye(s => s.screen === 'naming', 10000);
    await page.locator('input[name="you"]').fill('Robin');
    await shot('03-names');
    await tapEl('[data-act="start"]');
    await waitEye(s => s.screen === 'loading', 10000).catch(() => {});
    await page.waitForTimeout(300);
    await shot('04-loading');
    await waitEye(s => s.play && s.me, 180000);
    await page.waitForTimeout(2500);
    await shot('05-farm');
    let s = await eye();
    check(s.play && s.me?.name === 'Robin' && s.clock?.season === 'spring' && s.clock?.day === 1, `on the farm as Robin, spring 1 ${s.clock && Math.floor(s.clock.minute / 60)}:${s.clock && s.clock.minute % 60}`);
    check(V.touch ? await page.locator('.lf-hud-act').isVisible() : !(await page.locator('.lf-hud-act').isVisible()), `HUD for ${V.touch ? 'touch (context button shown)' : 'keys (no context button)'}`);
    if (V.touch) {                                                   // what a finger at the button's centre hits (rule: HUD over the touch layer)
      const b = await page.locator('.lf-hud-act').boundingBox();
      const hit = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('.lf-hud-act') != null, [b.x + b.width / 2, b.y + b.height / 2]);
      check(hit, 'elementFromPoint at the context button = the button');
    }

    // ---------------------------------------------------------------- 2. W / the stick moves the farmer UP the screen
    const p0 = s.me.pos;
    await steer([0, -1]); await page.waitForTimeout(800); await steer(null); await page.waitForTimeout(500);
    s = await eye();
    const up = await page.evaluate(p => { const a = window.gameEye.R.screenOf(p), b = window.gameEye.state().screenOfMe; return [a[1], b[1]]; }, p0);
    check(s.me.pos[2] < p0[2] - 1.5 && Math.abs(s.me.pos[0] - p0[0]) < 0.6 && up[1] < up[0] - 10, `${V.touch ? 'the stick pushed up' : 'W'} walks north, up the screen (Δz ${(s.me.pos[2] - p0[2]).toFixed(2)}, start now ${Math.round(up[0] - up[1])} px below the farmer)`);

    // ---------------------------------------------------------------- 3. till, plant, water
    // off the starter patch onto grass, then face north again
    await steer([-1, 0]); await page.waitForTimeout(900); await steer([0, -1]); await page.waitForTimeout(160); await steer(null); await page.waitForTimeout(600);
    const labels = [];
    let planted = null;
    const seeds0 = (s.me.bag.find(b => b.item === 'radish_seed') || {}).n || 0;
    for (let k = 0; k < 3; k++) {
      s = await eye();
      labels.push(s.context?.label);
      if (/Plant/.test(s.context?.label || '') && s.me.act?.tile) planted = s.me.act.tile;
      await act(); await page.waitForTimeout(900);
    }
    s = await eye(); labels.push(s.context?.label);
    const seeds1 = (s.me.bag.find(b => b.item === 'radish_seed') || {}).n || 0;
    const tileXZ = planted && await page.evaluate(t => { const f = window.gameEye.G.farmRect; return [f.x0 + t[0] + 0.5, f.z0 + t[1] + 0.5]; }, planted);
    const before = tileXZ && await page.evaluate(([x, z]) => window.gameEye.tileAt(x, z), tileXZ);
    check(/Till/.test(labels[0]) && /Plant/.test(labels[1]) && /Water/.test(labels[2]) && seeds1 === seeds0 - 1, `till → plant → water (${labels.join(' → ')}; seeds ${seeds0} → ${seeds1})`);
    check(!!before && before.c === 'radish' && before.w === 1, `the tile is planted and watered (${JSON.stringify(before && { c: before.c, w: before.w, s: before.s })})`);
    await page.waitForTimeout(600);
    await shot('06-planted');

    // ---------------------------------------------------------------- 4. the TV forecast in the farmhouse
    const things = await page.evaluate(() => window.gameEye.things());
    const tv = things.find(t => t.kind === 'tv'), bed = things.find(t => t.kind === 'bed');
    s = await walkTo(tv.at, 0.9, 60000);
    check(s.context?.kind === 'tv', `by the armchair the button says "${s.context?.label}"`);
    await act();
    await page.waitForSelector('.lf-tv', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(1500);
    await shot('07-tv');
    const tvText = await page.locator('.lf-tv').innerText().catch(() => '');
    check(/rain|sun|cloud|clear|fog|wind|snow|dry|fair|storm/i.test(tvText), `the TV shows the forecast (${tvText.replace(/\s+/g, ' ').slice(0, 90)}…)`);
    check((await eye()).clock?.paused === true, 'the clock is paused while the TV is on');
    if (V.touch) await page.locator('.lf-tv [data-off]').first().tap({ timeout: 5000 }).catch(() => page.keyboard.press('Escape'));   // Turn off
    else await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    check((await eye()).windows === 0, 'the TV closes');

    // ---------------------------------------------------------------- 5. a resume point → 18:02 → Continue → sleep → summary
    await page.evaluate(() => window.gameEye.saveNow());
    const id = (await page.evaluate(() => window.gameEye.farms()))[0]?.id;
    await page.evaluate(async fid => { const got = await window.gameEye.load(fid); const sv = got.save; sv.clock.minute = 18 * 60 + 2; await window.gameEye.putSave(sv); }, id);
    await page.reload();
    await waitEye(s => s.screen === 'title', 120000);
    await page.waitForFunction(() => !document.querySelector('.lf-front-title.is-bare'), null, { timeout: 120000 });
    check(await page.locator('.lf-front-title [data-act="continue"]').isVisible(), 'Continue is on the title after a reload');
    await tapEl('.lf-front-title [data-act="continue"]');
    await waitEye(s => s.play && s.me, 180000);
    await page.waitForTimeout(1500);
    s = await eye();
    check(s.clock.minute >= 18 * 60 && s.me.name === 'Robin', `the resume point loads where Robin stood at ${Math.floor(s.clock.minute / 60)}:${String(s.clock.minute % 60).padStart(2, '0')}`);
    s = await walkTo(bed.at, 0.9, 60000);
    check(s.context?.kind === 'bed', `by the bed the button says "${s.context?.label}"`);
    await act();
    await page.waitForSelector('.lf-sum', { timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await shot('08-summary');
    check(await page.locator('.lf-sum').isVisible(), 'sleep → the end-of-day summary');
    const saved = await page.evaluate(async fid => (await window.gameEye.load(fid))?.save?.clock, id);
    check(saved?.day === 2, `the day was saved before the sheet (saved clock: day ${saved?.day})`);
    await page.locator('.lf-sum').getByRole('button', { name: /Continue/ }).first().click().catch(() => page.keyboard.press('Escape'));
    await page.waitForTimeout(1200);
    s = await eye();
    const after = tileXZ && await page.evaluate(([x, z]) => window.gameEye.tileAt(x, z), tileXZ);
    check(s.windows === 0 && s.clock.day === 2, `morning of day 2 (${s.clock.minute} min)`);
    check(!!after && after.c === 'radish' && after.s > before.s, `the radish is a stage further (${before?.s} → ${after?.s})`);
    await shot('09-morning');

    // ---------------------------------------------------------------- 6. on foot to town: the Feed & Seed
    const shop = things.find(t => t.kind === 'shop' && t.id === 'feed_seed');
    const t0 = Date.now();
    s = await walkTo(shop.at, 1.2, 300000);
    check(s.context?.kind === 'shop' && s.context.id === 'feed_seed', `walked to the Feed & Seed in ${Math.round((Date.now() - t0) / 1000)} s; the button says "${s.context?.label}"`);
    const coins0 = s.money;
    await act();
    await page.waitForSelector('.lf-shop', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(1200);
    await shot('10-shop');
    await tapEl('.lf-shop .lf-shop-pick');
    await page.waitForTimeout(500);
    await tapEl('.lf-shop [data-add]');
    await page.waitForSelector('.lf-shop [data-buy]:not([disabled])', { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
    await shot('11-basket');
    await tapEl('.lf-shop [data-buy]');
    await page.waitForTimeout(1500);
    s = await eye();
    check(s.money < coins0, `bought seeds: ${coins0} → ${s.money} coins`);
    await shot('12-bought');
    if (V.touch) await page.locator('.lf-win [data-close]').first().tap().catch(() => {}); else await page.keyboard.press('Escape');
    await page.waitForTimeout(600);
    if ((await eye()).windows) { await page.keyboard.press('Escape'); await page.waitForTimeout(400); }

    // ---------------------------------------------------------------- 7. talk to the nearest townsperson
    s = await eye();
    const who = s.nearby.find(p => p.talkable !== false && p.activity !== 'sleep');
    check(!!who, `someone nearby to talk to (${who?.name}, ${who?.d} m, ${who?.activity})`);
    if (who) {
      s = await walkTo(st => st.nearby.find(p => p.id === who.id)?.pos && [st.nearby.find(p => p.id === who.id).pos[0], st.nearby.find(p => p.id === who.id).pos[2]], 2.0, 120000);
      check(s.context?.kind === 'person', `the button says "${s.context?.label}"`);
      await act();
      await page.waitForSelector('.lf-talk', { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(2500);
      await shot('13-talk');
      s = await eye();
      check(s.talk?.drawn, `the 3D portrait is drawn into the dialog (${JSON.stringify(s.talk?.rect)})`);
      const hole = await page.evaluate(r => { const e = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2); return e ? getComputedStyle(e).backgroundColor + ' ' + e.className : 'none'; }, s.talk?.rect || { x: 0, y: 0, w: 0, h: 0 });
      check(/rgba\(0, 0, 0, 0\)|transparent/.test(hole), `the portrait square is see-through (${hole})`);
    }
    check(!errors.length, `zero console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  } catch (e) {
    check(false, `stopped: ${e.message.split('\n')[0]}`);
    await shot('zz-stopped').catch(() => {});
    if (errors.length) console.log(errors.slice(0, 5).join('\n'));
  } finally {
    await ctx.close(); await browser.close();
  }
}

for (const tag of sizes) await run(tag);
fs.writeFileSync(`${OUT}/report.txt`, results.join('\n') + '\n');
console.log(fails ? `${fails} FAIL` : 'ALL PASS');
process.exit(fails ? 1 : 0);
