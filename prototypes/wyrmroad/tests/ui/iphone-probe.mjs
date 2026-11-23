#!/usr/bin/env node
// iPhone-size check (owner 2026-11-21: "Can't get past this screen" — the creator's Set off button was out of reach on
// an iPhone). iPhone Chrome leaves about 390×664 for the page, smaller than our usual 402×780 phone size.
//   node prototypes/wyrmroad/tests/ui/iphone-probe.mjs [webkit|chromium] [base]
// For the creator and the online room: the main button is on screen without scrolling, can be tapped, and the rest of
// the screen is reachable by scrolling the ONE page scroller (no scroll box inside the page).
import { chromium, webkit, devices } from 'playwright';
import { mkdirSync } from 'node:fs';
import { chooseModels } from '../models-choice.mjs';
const ENGINE = process.argv[2] === 'chromium' ? chromium : webkit;
const BASE = process.argv[3] || 'http://192.168.1.34:8401';
mkdirSync('prototypes/wyrmroad/tests/shots/iphone', { recursive: true });
const fails = [];
const b = await ENGINE.launch();
for (const vp of [{ width: 390, height: 664 }, { width: 360, height: 600 }]) {
  const ctx = await b.newContext({ ...devices['iPhone 13'], viewport: vp, deviceScaleFactor: 2 });
  await chooseModels(ctx);
  const p = await ctx.newPage(); const tag = `${process.argv[2] || 'webkit'}-${vp.width}x${vp.height}`;
  p.on('pageerror', e => fails.push(`${tag}: ${e.message}`));
  await p.goto(`${BASE}/prototypes/wyrmroad/`); await p.evaluate(() => { try { localStorage.clear(); } catch { } }); await p.reload();
  await p.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
  await p.locator('[data-act="new"]').tap(); await p.waitForFunction(() => window.gameEye.state().screen === 'creator');
  await p.waitForTimeout(1200);
  const look = () => p.evaluate(() => {
    const btn = document.querySelector('[data-act="create"]').getBoundingClientRect();
    const nested = [...document.querySelectorAll('#ui *')].filter(e => { const s = getComputedStyle(e); return /auto|scroll/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2 && !e.closest('.wr-sheet'); }).map(e => e.className);
    return { btnTop: Math.round(btn.top), btnBottom: Math.round(btn.bottom), vh: innerHeight, nested };
  });
  const a = await look();
  if (a.btnBottom > a.vh || a.btnTop < 0) fails.push(`${tag}: Set off off screen (${a.btnTop}–${a.btnBottom} of ${a.vh})`);
  if (a.nested.length) fails.push(`${tag}: a scroll box inside the page: ${a.nested.join(', ')}`);
  for (const t of ['face', 'hair', 'body', 'class']) {
    await p.locator(`[data-tab="${t}"]`).tap(); await p.waitForTimeout(300);
    const c = await look(); if (c.btnBottom > c.vh) fails.push(`${tag}: Set off off screen on the ${t} tab`);
  }
  // the rest of the page is reachable: scroll the page to the bottom
  await p.evaluate(() => { const ui = document.getElementById('ui'); ui.scrollTop = ui.scrollHeight; });
  await p.waitForTimeout(300);
  const last = await p.evaluate(() => { const els = [...document.querySelectorAll('.wr-creator-panel .wr-tab-body > *')]; const r = els.at(-1)?.getBoundingClientRect(); return r ? Math.round(r.bottom) : 0; });
  if (last > (await look()).vh) fails.push(`${tag}: the last creator row stays below the screen after scrolling (${last})`);
  await p.screenshot({ path: `prototypes/wyrmroad/tests/shots/iphone/${tag}-creator.png` });
  await p.locator('[data-act="create"]').tap();
  try { await p.waitForFunction(() => window.gameEye.state().screen === 'map', null, { timeout: 15000 }); console.log(`ok   ${tag}: Set off reached the map`); }
  catch { fails.push(`${tag}: tapping Set off did not reach the map`); }
  await p.screenshot({ path: `prototypes/wyrmroad/tests/shots/iphone/${tag}-map.png` });
  await ctx.close();
}
await b.close();
if (fails.length) { for (const f of fails) console.error('FAIL', f); process.exitCode = 1; } else console.log('ok   every check passed');
