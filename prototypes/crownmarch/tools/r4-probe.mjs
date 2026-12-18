#!/usr/bin/env node
// R4: a quick look at playing together in a real browser (two pages in one game): the lobby, a new game, a friend joining
// by its link, both pages' units and numbers, console errors. Pictures in tests/shots/r4/probe-*. Takes the heavy lock.
//   node prototypes/crownmarch/tools/r4-probe.mjs [--base http://localhost:8401] [--server ws://localhost:8730/ws]
import { chromium } from 'playwright';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url)), OUT = join(HERE, '..', 'tests', 'shots', 'r4');
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const BASE = flag('--base', 'http://localhost:8401'), SERVER = flag('--server', 'ws://localhost:8730/ws');
const browser = await chromium.launch();
const errors = [];
async function open(q, view = { width: 1366, height: 820 }, mobile = false) {
  const ctx = await browser.newContext({ viewport: view, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('page: ' + e.message + ' ' + String(e.stack || '').split(String.fromCharCode(10)).slice(1, 4).join(' | ')));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|rgs\.|games\.radgh/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${BASE}/prototypes/crownmarch/${q}${q.includes('?') ? '&' : '?'}server=${encodeURIComponent(SERVER)}`);
  await page.waitForFunction(() => ['title', 'play', 'lobby'].includes(window.gameEye?.state().mode), null, { timeout: 300000 });
  return { ctx, page };
}
try {
  const A = await open('?together&q=medium');
  await A.page.waitForSelector('[data-tg=new]:not([disabled])', { timeout: 20000 });
  await A.page.fill('[data-tg-f=name]', 'Ann');
  await A.page.screenshot({ path: join(OUT, 'probe-lobby.png') });
  await A.page.click('[data-tg=new]');
  await A.page.waitForSelector('[data-ng=go]');
  await A.page.screenshot({ path: join(OUT, 'probe-newgame.png') });
  await A.page.click('[data-ng=go]');
  await A.page.waitForFunction(() => window.gameEye.state().mode === 'play' && window.crownmarch.together.room, null, { timeout: 30000 });
  await A.page.waitForTimeout(4000);
  const code = await A.page.evaluate(() => window.crownmarch.together.room.code);
  console.log('code', code, await A.page.evaluate(() => ({ seat: window.crownmarch.seat, units: window.gameEye.state().units, emp: !!window.crownmarch.empire, hero: window.crownmarch.heroId })));
  await A.page.screenshot({ path: join(OUT, 'probe-a-play.png') });
  const B = await open(`?join=${code}&q=low`, { width: 390, height: 844 }, true);
  await B.page.waitForFunction(() => window.gameEye.state().mode === 'play' && window.crownmarch.together.room, null, { timeout: 60000 });
  await B.page.waitForTimeout(4000);
  console.log('B', await B.page.evaluate(() => ({ seat: window.crownmarch.seat, units: window.gameEye.state().units, emp: !!window.crownmarch.empire, hero: window.crownmarch.heroId, room: window.crownmarch.together.room.seats.length })));
  await B.page.screenshot({ path: join(OUT, 'probe-b-play.png') });
  await A.page.click('.cm-net-pill');
  await A.page.waitForTimeout(800);
  await A.page.screenshot({ path: join(OUT, 'probe-a-players.png') });
} catch (e) { console.log('ERR', e.message); }
console.log('errors', errors.slice(0, 20));
await browser.close();
