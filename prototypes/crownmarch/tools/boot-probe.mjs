#!/usr/bin/env node
// Load the page and print the loading text, console messages and page errors as they come (a boot that stalls).
//   node prototypes/crownmarch/tools/boot-probe.mjs [--secs 90] [--q low] [--w 1366 --h 820]
import { chromium } from 'playwright';
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SECS = +flag('--secs', 90), W = +flag('--w', 1366), H = +flag('--h', 820), Q = flag('--q', '');
const browser = await chromium.launch();
try {
  const page = await (await browser.newContext({ viewport: { width: W, height: H } })).newPage();
  const t0 = Date.now(), log = s => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), s);
  page.on('console', m => log(`[${m.type()}] ${m.text().slice(0, 300)}`));
  page.on('pageerror', e => log(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
  page.on('requestfailed', r => log(`[failed] ${r.url()} ${r.failure()?.errorText}`));
  page.goto(`http://localhost:8401/prototypes/crownmarch/${Q ? '?q=' + Q : ''}`).catch(e => log('goto ' + e.message));
  let last = '';
  for (let s = 0; s < SECS; s++) {
    await new Promise(r => setTimeout(r, 1000));
    const t = await Promise.race([page.evaluate(() => (document.getElementById('boot-text')?.textContent || '') + ' | mode ' + (window.gameEye?.state().mode || '-')).catch(e => 'eval: ' + e.message), new Promise(r => setTimeout(() => r('(page busy)'), 3000))]);
    if (t !== last) { log('boot: ' + t); last = t; }
    if (/mode title|mode play/.test(t)) break;
  }
} finally { await browser.close(); }
