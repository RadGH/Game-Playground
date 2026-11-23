#!/usr/bin/env node
// The games.radgh.com card picture: a real in-game frame mid-fight with the HUD (owner 2026-11-11: never art or a
// mock-up). node prototypes/wyrmroad/tests/card-shot.mjs [base] → tests/shots/card.png (1280×720)
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { chooseModels } from './models-choice.mjs';
const BASE = process.argv[2] || 'http://192.168.1.34:8401';
const OUT = resolve(dirname(fileURLToPath(import.meta.url)), 'shots/card.png');
const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 1280, height: 720 } }); await chooseModels(page);
const st = () => page.evaluate(() => window.gameEye.state());
await page.goto(`${BASE}/prototypes/wyrmroad/`); await page.evaluate(() => { try { localStorage.clear(); } catch { } }); await page.reload();
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
await page.click('[data-act="new"]'); await page.waitForFunction(() => window.gameEye.state().screen === 'creator');
await page.click('[data-cls="vanguard"]'); await page.waitForTimeout(500);
await page.click('[data-act="create"]'); await page.waitForFunction(() => window.gameEye.state().screen === 'map');
await page.click('[data-act="start"]'); await page.waitForFunction(() => window.gameEye.state().screen === 'story');
await page.click('[data-act="skip"]');
await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().players.length > 0, null, { timeout: 60000 });
await page.evaluate(() => { window.app.session.G.heroes[0].ctrl = 'bot'; window.app.speed = 2; });
let best = 0;
for (let i = 0; i < 400; i++) {
  const s = await st();
  if (s.phase === 'fight' && s.foes >= 3 && s.section >= 2) { await page.evaluate(() => { window.app.speed = 1; }); await page.waitForTimeout(1600); await page.screenshot({ path: OUT }); best = s.foes; break; }
  await page.waitForTimeout(250);
}
await b.close();
console.log(best ? `card shot with ${best} foes → ${OUT}` : 'no busy fight found'); if (!best) process.exitCode = 1;
