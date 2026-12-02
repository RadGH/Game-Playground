// Larkfield L7 sound check (dev page): footsteps, the hoe and the beds play through the Sound Lab on the right buses
// (effects = sfx, ambience, ui) and nothing loops but the beds. Run from the playground folder:
//   node prototypes/larkfield/dev/sound-check.mjs → PASS / FAIL lines
import { chromium } from '@playwright/test';

const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let fail = 0;
const check = (ok, what) => { console.log(ok ? 'PASS' : 'FAIL', what); if (!ok) fail++; };
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('http://localhost:8401/prototypes/larkfield/dev/render.html?people=0&hour=11');
  await page.waitForFunction(() => window.lfDev?.ready, null, { timeout: 120000 });
  await page.evaluate(() => {
    const s = window.lfDev.snd(), log = window.__played = [];
    const orig = s.sfx.play.bind(s.sfx);
    s.sfx.play = (id, o = {}) => { log.push({ id, bus: s.sfx.busFor(id), loop: !!(o.loop ?? s.sfx.entry(id)?.loop) }); return orig(id, o); };
  });
  await page.mouse.click(500, 300);                      // the first gesture wakes the sound
  await page.keyboard.press('KeyE');                     // on the field: the hoe
  await page.waitForTimeout(300);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(2000); await page.keyboard.up('KeyW');
  await page.evaluate(() => window.lfDev.set({ weather: 'rain' }));
  await page.waitForTimeout(3500);
  const r = await page.evaluate(() => ({ played: window.__played, stats: window.lfDev.sound(), rows: window.lfDev.snd().rows }));
  const ids = r.played.map(p => p.id);
  check(ids.includes('travel.step.soft') || ids.includes('travel.step'), `footsteps played (${ids.filter(i => i.startsWith('travel')).length})`);
  check(ids.includes('build.place'), 'the hoe played on Use');
  const bedSfx = new Set(Object.values(r.rows).filter(x => x.bed).map(x => x.sfx));
  check(r.played.filter(p => p.loop).every(p => bedSfx.has(p.id)), 'only beds loop: ' + [...new Set(r.played.filter(p => p.loop).map(p => p.id))].join(', '));
  check(r.stats.loops.every(id => bedSfx.has(id)), 'looping now: ' + r.stats.loops.join(', '));
  check((r.stats.beds.bed_rain ?? 0) > 0.05, `the rain bed came in (${JSON.stringify(r.stats.beds)})`);
  check(r.played.filter(p => !p.loop).every(p => p.bus === 'sfx' || p.bus === 'ui'), 'one-shots on the effects / ui buses');
  check(r.played.filter(p => p.loop).every(p => p.bus === 'ambience'), 'beds on the ambience bus');
  check(!errors.length, 'no page errors ' + errors.slice(0, 2).join(' | '));
} finally { await browser.close(); }
process.exit(fail ? 1 : 0);
