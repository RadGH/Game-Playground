// Tower City — frame time with a big tower, phone-sized, Chrome's CPU slowed 4x (an emulation: the desktop GPU still
// draws). City Block, the builder plays until about 50 pieces stand, then 6 s of frames are measured per quality.
// One browser (the machine-wide lock).   node prototypes/towercity/tools/frame-check.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const browser = await chromium.launch();
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage(); ctx.setDefaultTimeout(300000);
  await page.addInitScript(() => { localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'); localStorage.setItem('towercity.save', JSON.stringify({ helped: true, settings: { sound: 'off', quality: 'medium' } })); });
  await page.goto(`${arg('--base', 'http://localhost:8401')}/prototypes/towercity/`, { timeout: 120000, waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 180000 });
  await page.evaluate(() => window.gameEye.app.startRun({ level: 'block', mode: 'free', seed: 7 }));
  for (let i = 0; i < 12; i++) { await page.evaluate(() => window.gameEye.app.advance(40)); if ((await page.evaluate(() => window.gameEye.state().placed)) >= 50) break; }
  const cdp = await ctx.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  for (const q of ['high', 'medium', 'low']) {
    await page.evaluate(q => { window.gameEye.app.setSetting('quality', q); window.gameEye.app.save.settings.fps = 0; }, q); await page.waitForTimeout(2500);
    await page.evaluate(() => { window.gameEye.app.frames.length = 0; }); await page.waitForTimeout(6000);
    const r = await page.evaluate(() => { const f = [...window.gameEye.app.frames].sort((a, b) => a - b), s = window.gameEye.state(); return { median: +f[f.length >> 1].toFixed(1), p90: +f[Math.floor(f.length * 0.9)].toFixed(1), frames: f.length, draws: s.draws, placed: s.placed, width: s.width, top: s.top }; });
    console.log(q, JSON.stringify(r));
  }
} finally { await browser.close(); }
