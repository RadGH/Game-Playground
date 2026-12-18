#!/usr/bin/env node
// R3: how long the page takes to show its title — a first visit (every troop type baked) and a second one (the bakes read
// back from IndexedDB, Fellhost's bake-store.js) in the SAME browser profile, phone-sized (390 × 844, Low) by default.
// Optional --cpu N slows the processor (the phone frame checks use 4). Writes tests/shots/r3/load-<label>.json.
//   node prototypes/crownmarch/tools/load-time.mjs [--runs 2] [--cpu 1] [--w 390 --h 844] [--q low] [--label phone]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), flag = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const RUNS = +flag('--runs', 2), CPU = +flag('--cpu', 1), W = +flag('--w', 390), H = +flag('--h', 844), Q = flag('--q', 'low'), LABEL = flag('--label', null);
const BASE = flag('--base', 'http://localhost:8401');
const dir = mkdtempSync(join(tmpdir(), 'cm-load-'));
const out = { size: [W, H], quality: Q, cpu: CPU, runs: [] };
try {
  const ctx = await chromium.launchPersistentContext(dir, { viewport: { width: W, height: H }, isMobile: W < 700, hasTouch: W < 700, deviceScaleFactor: W < 700 ? 2 : 1 });
  for (let r = 0; r < RUNS; r++) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    if (CPU > 1) { const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU }); }
    const t0 = Date.now();
    await page.goto(`${BASE}/prototypes/crownmarch/?q=${Q}`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 300000, polling: 100 });
    const secs = (Date.now() - t0) / 1000;
    const st = await page.evaluate(() => { const s = window.gameEye.stats(); return { bakes: s.bakes, baked: (s.bake || []).map(b => ({ troop: b.troop, stored: !!b.stored, ms: b.ms })) }; });
    out.runs.push({ run: r + 1, secs, ...st, errors });
    console.log(`run ${r + 1}: title after ${secs.toFixed(1)} s`, JSON.stringify(st.bakes), st.baked.map(b => `${b.troop}${b.stored ? ' (kept)' : ''}`).join(', '), errors.length ? 'ERRORS ' + errors.join(' | ') : '');
    // let the bakes finish writing before the next visit
    await page.waitForTimeout(r === 0 ? 4000 : 500);
    await page.close();
  }
  await ctx.close();
} finally { try { rmSync(dir, { recursive: true, force: true }); } catch { /* the profile folder may be busy a moment */ } }
if (LABEL) { mkdirSync(join(HERE, '../tests/shots/r3'), { recursive: true }); writeFileSync(join(HERE, `../tests/shots/r3/load-${LABEL}.json`), JSON.stringify(out, null, 1)); }
