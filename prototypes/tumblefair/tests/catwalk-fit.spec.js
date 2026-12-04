// Live report #51 (2026-11-22): "the Costume Catwalk results screen doesn't fit an iPhone screen". The reveal (every
// look's card with its dresser, the voters, the ribbon and the points) must fit portrait AND landscape phones: no
// sideways scroll, every card reachable by scrolling the page (never a scroller inside it), big tap targets, nothing
// under the corner buttons. One real 4-player match (the phone + 3 CPU fairgoers) against this game's own server; the
// reveal is held still (its updates are paused) while the page is checked at each size.
// Run from the playground root:  npx playwright test prototypes/tumblefair/tests/catwalk-fit.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url)), SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
let srv, port;
const free = () => new Promise(res => { const s = createServer(); s.listen(0, () => { const p = s.address().port; s.close(() => res(p)); }); });
const errors = [];
const S = (p, f, a) => p.evaluate(f, a);
const SIZES = [[360, 640], [375, 667], [390, 664], [390, 844], [402, 684], [414, 896], [430, 932], [667, 375], [844, 390], [932, 430], [640, 360]];

test.beforeAll(async () => {
  port = await free();
  srv = spawn(process.execPath, [join(HERE, '..', 'server', 'main.mjs'), '--port', String(port), '--host', '127.0.0.1', '--data', mkdtempSync(join(tmpdir(), 'tf-cw-'))], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/healthz`)).ok) break; } catch { /* starting */ } await new Promise(r => setTimeout(r, 200)); }
});
test.afterAll(() => srv?.kill());

test('#51 Costume Catwalk: the reveal fits every phone, portrait and landscape', async ({ browser }) => {
  test.setTimeout(240000);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/404|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  let frozen = false;                                 // hold the reveal still: the server's messages stop reaching the page
  await p.routeWebSocket(/\/ws/, ws => { const server = ws.connectToServer(); server.onMessage(m => { if (!frozen) ws.send(m); }); ws.onMessage(m => { if (!frozen) server.send(m); }); });
  await p.goto(`http://127.0.0.1:${port}/prototypes/tumblefair/?quality=low`);
  await p.waitForFunction(() => window.tumblefair?.S.me, null, { timeout: 60000 });
  await p.fill('#name', 'Rad'); await p.locator('#name').blur();
  await p.click('[data-act=host]');
  await p.waitForFunction(() => tumblefair.S.room?.code);
  await S(p, () => { const n = tumblefair.net; n.send({ t: 'opt', key: 'mode', value: 'marathon' }); n.send({ t: 'opt', key: 'rounds', value: 3 }); n.send({ t: 'opt', key: 'pool', value: ['costume-catwalk'] }); n.send({ t: 'opt', key: 'cpus', value: 3 }); n.send({ t: 'opt', key: 'cpuSkill', value: 'tricky' }); });
  await expect.poll(() => S(p, () => tumblefair.S.room.members.filter(m => m.cpu).length)).toBe(3);
  await p.click('[data-act=start]');
  await p.waitForFunction(() => tumblefair.S.phase === 'intro', null, { timeout: 30000 });
  await S(p, () => tumblefair.net.send({ t: 'skip' }));
  await p.waitForFunction(() => tumblefair.S.phase === 'game' && tumblefair.S.play, null, { timeout: 40000 });
  await p.waitForSelector('.ck-opt');
  await p.locator('.ck-opt').first().tap();
  await p.locator('.ck-done').tap();
  await p.waitForFunction(() => tumblefair.S.play?.state?.phase === 'vote', null, { timeout: 90000 });
  await p.locator('.ck-card:not(.mine)').first().tap();
  await p.waitForFunction(() => tumblefair.S.play?.state?.phase === 'reveal', null, { timeout: 40000 });
  await p.waitForTimeout(900);                        // the points pop in
  frozen = true;
  const out = [];
  for (const [w, h] of SIZES) {
    await p.setViewportSize({ width: w, height: h });
    await p.waitForTimeout(350);
    const r = await S(p, () => {
      const ui = document.querySelector('#game-ui .game-costume-catwalk'), R = e => e.getBoundingClientRect();
      const cards = [...ui.querySelectorAll('.ck-card')];
      ui.scrollTop = 0;
      const corner = ['.menu-btn', '.fb-btn', '.chat-btn', '.qr-btn'].map(s => document.querySelector(s)).filter(e => e && !e.hidden && R(e).width).map(R);
      const hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      // every card can be scrolled fully into view (the page scrolls, nothing inside it does)
      const reach = cards.map(c => { c.scrollIntoView({ block: 'nearest' }); const b = R(c); return b.top >= -1 && b.bottom <= innerHeight + 1; });
      ui.scrollTop = 0;
      const inner = [...ui.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return /(auto|scroll)/.test(s.overflowY) && e.scrollHeight > e.clientHeight + 2; }).map(e => e.className);
      const covered = cards.flatMap((c, i) => corner.filter(k => hits(R(c), k)).map(() => i));
      const topHit = ['.ck-theme', '.ck-top .clock'].map(q => ui.querySelector(q)).filter(e => e && corner.some(k => hits(R(e), k))).map(e => e.className);
      const tags = [...document.querySelectorAll('.tag.ck-lt')].filter(e => e.style.visibility !== 'hidden' && R(e).width).length;
      const fits = ui.scrollHeight <= ui.clientHeight + 1;
      return { vw: innerWidth, vh: innerHeight, docW: document.documentElement.scrollWidth, uiW: ui.scrollWidth, uiCW: ui.clientWidth, uiH: ui.scrollHeight, uiCH: ui.clientHeight, scrollY: getComputedStyle(ui).overflowY, pe: getComputedStyle(ui).pointerEvents,
        reach, inner, covered, topHit, tags, fits, cardH: cards.map(c => Math.round(R(c).height)), cardW: cards.map(c => Math.round(R(c).width)), n: cards.length };
    });
    out.push({ size: `${w}x${h}`, ...r });
    await p.screenshot({ path: join(SHOTS, `rep51-catwalk-reveal-${w}x${h}.png`) });
  }
  for (const r of out) console.log(r.size, 'fits without scrolling:', r.fits, `(${r.uiH}/${r.uiCH})`, 'cards', r.cardW.join(','), 'x', r.cardH.join(','));
  for (const r of out) {
    expect(r.n, r.size).toBe(4);
    expect(r.docW, `${r.size}: no sideways scroll on the page`).toBeLessThanOrEqual(r.vw);
    expect(r.uiW, `${r.size}: no sideways scroll in the game`).toBeLessThanOrEqual(r.uiCW);
    expect(r.reach.every(Boolean), `${r.size}: every card can be scrolled into view`).toBe(true);
    expect(r.inner, `${r.size}: nothing scrolls inside the page`).toEqual([]);
    expect(r.covered, `${r.size}: no card under a corner button at the top`).toEqual([]);
    expect(r.topHit, `${r.size}: the theme card and clock clear of the corner buttons`).toEqual([]);
    expect(r.tags, `${r.size}: no 3D name tags over the cards on a phone`).toBe(0);
    for (const hh of r.cardH) expect(hh, `${r.size}: card height`).toBeGreaterThanOrEqual(44);
  }
  expect(errors).toEqual([]);
  await ctx.close();
});
