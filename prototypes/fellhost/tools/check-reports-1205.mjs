// Owner reports 2026-12-05 (#272 #273 #276) in a real page, desktop + phone-sized, zero console errors:
//   #272 the dragon FLIES (the 'fly' pose with wing beats, banked turns, never the run cycle in the air); a hit on it
//        floats a number and makes it flinch; the hero's basic attack reaches it in the air;
//   #273 it comes down near the army on its own, fights on the ground, rears up (the tell) and takes off again;
//   #276 a battle whose last foes are all running is won at once (results screen).
// Screenshots shots/reports-1205/.   node prototypes/fellhost/tools/check-reports-1205.mjs [--only desktop|phone]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', null), base = arg('base', 'http://localhost:8401/prototypes/fellhost/index.html');
const OUT = new URL('../shots/reports-1205/', import.meta.url); mkdirSync(OUT, { recursive: true });
const path = n => new URL(n, OUT).pathname.replace(/^\/([A-Z]:)/, '$1');
const DEVICES = [{ name: 'desktop', viewport: { width: 1366, height: 860 }, dpr: 1 }, { name: 'phone', viewport: { width: 402, height: 780 }, dpr: 3, mobile: true }].filter(d => !only || d.name === only);
const IGNORE = [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/, /ERR_CONNECTION/];
const fails = [];
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const check = (ok, what) => { log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };

const b = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const report = [];
try {
  for (const d of DEVICES) {
    const ctx = await b.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: !!d.mobile, hasTouch: !!d.mobile });
    const page = await ctx.newPage(), errors = [];
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    const shot = n => page.screenshot({ path: path(`${d.name}-${n}.png`) });
    const mode = (m, ms = 300000) => page.waitForFunction(x => window.gameEye?.state().mode === x, m, { timeout: ms });
    const dragon = () => page.evaluate(() => window.gameEye.state().battle?.dragon);
    const rec = { device: d.name };

    // ---- the dragon battle
    await page.goto(base + '?battle=600&band=dragon'); await mode('battle');
    await page.waitForTimeout(1500);
    // follow it from under its track: the camera looks at the dragon, the hero stands still
    const watch = () => page.evaluate(() => { const B = window.gameEye.battle(), D = B.dragon, me = B.hero.me; B.input.camYaw = Math.atan2(D.x - me.x, D.z - me.z); B.input.camPitch = 0.05; });
    // #272 flight: sample the drawn pose for 6 s
    const fl = { clips: new Set(), maxBank: 0, flaps: [], states: new Set() };
    for (let k = 0; k < 30; k++) {
      await watch(); await page.waitForTimeout(200);
      const D = await dragon();
      fl.states.add(D.state); if (D.pose) { fl.clips.add(D.pose.clip); fl.maxBank = Math.max(fl.maxBank, Math.abs(D.pose.bank)); fl.flaps.push(D.flap); }
      if (k === 12) await shot('272-flying');
    }
    const airClips = [...fl.clips];
    check(airClips.includes('fly') && !airClips.includes('run') && !airClips.includes('walk'), `#272 ${d.name}: in the air it plays the flying pose, never a run (${airClips.join(', ')})`);
    check(fl.maxBank > 0.12, `#272 ${d.name}: it banks into its turns (${fl.maxBank.toFixed(2)} rad)`);
    check(Math.max(...fl.flaps) - Math.min(...fl.flaps) > 0.05, `#272 ${d.name}: its wing beat changes with its flight (${Math.min(...fl.flaps).toFixed(2)}-${Math.max(...fl.flaps).toFixed(2)})`);
    // a breath pass (warned)
    await page.waitForFunction(() => { const D = window.gameEye.state().battle?.dragon; return D && D.state === 'approach' && window.gameEye.battle().dragon.pass?.at > 0; }, null, { timeout: 60000 }).catch(() => {});
    await watch(); await page.waitForTimeout(400); await shot('272-warn');
    await page.waitForFunction(() => window.gameEye.state().battle?.dragon?.state === 'breathe', null, { timeout: 20000 }).catch(() => {});
    await watch(); await page.waitForTimeout(300); await shot('272-breath');
    // #272 a hit in the air: the hero's basic shot reaches it; numbers float up
    // stand under its path so it is in reach, face it, hold the attack key for 3 s (the real key: Space)
    const hp0 = (await dragon()).hp; let floats = 0;
    await page.keyboard.down('Space');
    for (let k = 0; k < 30; k++) {
      floats = Math.max(floats, await page.evaluate(() => {
        const B = window.gameEye.battle(), D = B.dragon, me = B.hero.me;
        if (D.y > 2) { me.x = D.x - Math.sin(D.yaw) * 12; me.z = D.z - Math.cos(D.yaw) * 12; }
        B.input.camYaw = Math.atan2(D.x - me.x, D.z - me.z);
        return [...document.querySelectorAll('.fh-float')].filter(e => !e.hidden).length;
      }));
      await page.waitForTimeout(100);
    }
    await page.keyboard.up('Space');
    const air = { hp0, hp1: (await dragon()).hp, floats };
    await shot('272-air-hits');
    check(air.hp1 < air.hp0, `#272 ${d.name}: the hero's attacks hurt it in the air (${Math.round(air.hp0)} → ${Math.round(air.hp1)})`);
    check(air.floats > 0, `#272 ${d.name}: hit numbers float off it (${air.floats} at once)`);
    // #273: it comes down by itself (its timer, made short here), lands, fights, rears up, takes off
    await page.evaluate(() => { const D = window.gameEye.battle().dragon; D.landNext = Math.min(D.landNext, D.airT + 1); });
    await page.waitForFunction(() => ['land'].includes(window.gameEye.state().battle?.dragon?.state), null, { timeout: 60000 }).catch(() => {});
    rec.landClip = (await dragon())?.pose?.clip;
    await page.waitForFunction(() => window.gameEye.state().battle?.dragon?.state === 'ground', null, { timeout: 40000 }).catch(() => {});
    await page.evaluate(() => { const B = window.gameEye.battle(), D = B.dragon, me = B.hero.me; me.x = D.x - 9; me.z = D.z - 9; B.input.camPitch = 0.2; window.gameEye.app.giveOrder('charge'); B.input.cast = 0; if (D.hp < D.max * 0.6) D.hp = D.max * 0.9;   /* plenty left to see it rise */ });
    const g = { hp0: (await dragon()).hp, flinch: 0 };
    await page.keyboard.down('Space');
    for (let k = 0; k < 40; k++) {
      const p = await page.evaluate(() => { const B = window.gameEye.battle(), D = B.dragon; if (D.hp < D.max * 0.3) D.hp = D.max * 0.5; const me = B.hero.me; B.input.camYaw = Math.atan2(D.x - me.x, D.z - me.z); return window.gameEye.state().battle.dragon; });
      if (p.pose?.flash > 0.2) g.flinch++;
      if (k === 20) await page.evaluate(() => { window.gameEye.battle().input.cast = 2; });
      await page.waitForTimeout(100);
    }
    await page.keyboard.up('Space');
    Object.assign(g, await page.evaluate(() => { const D = window.gameEye.battle().dragon; return { hp1: D.hp, state: D.state, grounded: D.grounded }; }));
    await shot('273-landed');
    check(g.grounded || g.state === 'rise', `#273 ${d.name}: it came down and stands on the ground (${g.state})`);
    check(g.hp1 < g.hp0 && g.flinch > 0, `#273 ${d.name}: on the ground it takes hits and flinches (${Math.round(g.hp0)} → ${Math.round(g.hp1)}, flinch frames ${g.flinch})`);
    await page.waitForFunction(() => window.gameEye.state().battle?.dragon?.state === 'rise', null, { timeout: 20000 }).catch(() => {});
    const rise = await dragon();
    await page.waitForTimeout(400); await shot('273-rise');
    check(rise?.state === 'rise' && rise?.pose?.clip === 'rear', `#273 ${d.name}: before take-off it rears up, wings raised (${rise?.state}, ${rise?.pose?.clip})`);
    await page.waitForFunction(() => ['takeoff', 'circle'].includes(window.gameEye.state().battle?.dragon?.state), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(1200);
    const up = await dragon();
    check(up && up.y > 2 && up.pose?.clip === 'fly', `#273 ${d.name}: and takes off again flying (${up?.state}, y ${up?.y})`);
    rec.frames = await page.evaluate(() => window.gameEye.measure(3));
    await page.evaluate(() => { const P = window.gameEye.battle(); P.dragon?.hurt(1e7, 'test'); for (const s of P.battle.soldiers) if (s.side === 1 && s.alive) P.battle.damage(s.i, 1e6, 'test'); });
    await mode('results', 30000); await page.waitForTimeout(500); await shot('272-results');

    // ---- #276: every foe left running → won at once
    await page.goto(base + '?battle=600'); await mode('battle');
    await page.waitForTimeout(1500);
    const t1 = await page.evaluate(() => { const b = window.gameEye.battle().battle; for (const s of b.soldiers) if (s.side === 1 && s.alive && (s.i % 3)) b.damage(s.i, 1e6, 'test'); for (const g of b.groups) if (g.side === 1) g.morale = 0; return performance.now(); });
    await page.waitForTimeout(700); await shot('276-rout');
    await mode('results', 15000).catch(() => {});
    const res = await page.evaluate(t => ({ mode: window.gameEye.state().mode, ms: performance.now() - t, result: window.gameEye.state().result }), t1);
    await shot('276-results');
    check(res.mode === 'results' && res.result?.won, `#276 ${d.name}: all foes running → the field is won (${res.mode} after ${Math.round(res.ms)} ms)`);
    check(errors.length === 0, `${d.name}: zero console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
    report.push({ ...rec, fl: { ...fl, clips: airClips, states: [...fl.states] }, air, g, rise, up, res, errors });
    await ctx.close();
  }
} catch (e) { fails.push('crash: ' + e.message); console.error(e); }
finally { await b.close(); }
writeFileSync(path('check.json'), JSON.stringify(report, null, 1));
log(fails.length ? `FAILED ${fails.length}: ${fails.join('; ')}` : 'ALL OK');
process.exit(fails.length ? 1 : 0);
