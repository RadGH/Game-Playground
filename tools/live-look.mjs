#!/usr/bin/env node
// live-look.mjs <url|slug> [more…] [--phone] — open a page in headless Chromium, wait for it to settle, and report
// page errors + failed requests, with a screenshot in test-results/live-look/. The fast "check it in a browser" after
// tools/go-live.sh (a 200 from curl does not catch a blank screen). A slug means https://games.radgh.com/<slug>/.
// With --phone it also plays an iPhone that leaves for another app and returns: the sound must come back (tools/sound-wake.mjs).
// Exit 1 when a page throws or a script/module fails to load.
import { chromium } from '@playwright/test';
import { checkSoundWake } from './sound-wake.mjs';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2), phone = args.includes('--phone');
const targets = args.filter(a => !a.startsWith('--')).map(a => /^https?:/.test(a) ? a : `https://games.radgh.com/${a}/`);
if (!targets.length) { console.error('usage: node tools/live-look.mjs <url|slug>… [--phone]'); process.exit(2); }
const out = join(ROOT, 'test-results', 'live-look'); mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
for (const url of targets) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [], failed = [];
  page.on('pageerror', e => errors.push(String(e.message || e).split('\n')[0]));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text().split('\n')[0]); });
  page.on('requestfailed', r => { if (/\.(m?js|css|json|html)(\?|$)/.test(r.url())) failed.push(`${r.failure()?.errorText} ${r.url()}`); });
  page.on('response', r => { if (r.status() >= 400 && /\.(m?js|css|json)(\?|$)/.test(r.url())) failed.push(`${r.status()} ${r.url()}`); });
  const t0 = Date.now();
  try { await page.goto(url, { waitUntil: 'load', timeout: 60000 }); await page.waitForTimeout(4000); }
  catch (e) { errors.push('load: ' + e.message.split('\n')[0]); }
  const name = url.replace(/^https?:\/\//, '').replace(/[^a-z0-9]+/gi, '-').replace(/-$/, '') + (phone ? '-phone' : '');
  const shot = join(out, name + '.png');
  await page.screenshot({ path: shot }).catch(() => {});
  const title = await page.title().catch(() => '?');
  const fatal = errors.filter(e => !/favicon|ResizeObserver loop/i.test(e)).length + failed.length;
  if (fatal) bad++;
  console.log(`${fatal ? '!!' : 'ok'} ${url}  "${title}"  ${((Date.now() - t0) / 1000).toFixed(1)} s  ${shot.replace(ROOT + '\\', '').replace(/\\/g, '/')}`);
  for (const e of [...errors, ...failed].slice(0, 12)) console.log('     ' + e);
  await ctx.close();
  if (phone) { let r; try { r = await checkSoundWake(browser, url); } catch (e) { r = { ok: false, text: 'sound check failed: ' + String(e.message).split('\n')[0] }; } if (!r.ok) bad++; console.log(`     ${r.ok ? 'ok' : '!!'} phone sound: ${r.text}`); }
}
await browser.close();
process.exit(bad ? 1 : 0);
