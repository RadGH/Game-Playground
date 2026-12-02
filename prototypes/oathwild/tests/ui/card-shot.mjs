// The games.radgh.com card picture, taken from real play (docs/rgs.md: a real in-game screenshot, mid-fight, HUD
// visible, 1280x720): make a hero, walk from Larkford to the West Meadow boars, fight, and keep the busiest frames.
//   node prototypes/oathwild/tests/ui/card-shot.mjs [--cls warrior|mage] [--base http://localhost:8401] [--out dir]
//        [--server ws://localhost:8672/ws]   (a dev world server: node prototypes/oathwild/server/main.mjs --port 8672
//        --build dev --saves <dir>; with it the hero is lifted a few levels and starts next to the boars)
// A caster (mage) throws its first ability (Fireball, key 1) at the nearest foe, so the card shows spell effects.
// High quality; the browser draws on the GPU (tools/browser-guard.cjs), so the picture matches a real PC.
// Writes card-1.png … card-N.png into --out (default test-results/oathwild-card); pick one, convert to WebP.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), cls = arg('cls', 'warrior'), server = arg('server', '');
const out = arg('out', fileURLToPath(new URL('../../../../test-results/oathwild-card/', import.meta.url)));
mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
page.on('pageerror', e => console.log('page error', e.message));
const GOAL = [-420, -40];                                    // West Meadow boars (levels 1-2), open ground ~170 m west of Larkford
try {
  await page.goto(`${base}/prototypes/oathwild/?quality=high${server ? '&server=' + encodeURIComponent(server) : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
  await page.evaluate(async cls => {
    const app = window.app;
    const attributes = cls === 'mage' ? { str: 8, dex: 12, con: 14, int: 15, wis: 12, cha: 10 } : { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 };
    const made = await app.net.request({ t: 'charNew', name: 'Bryn Ashdown', cls, background: 'farmhand', attributes, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Card', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = made.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: made.made }); });
    app.go('play', { enter: e });
  }, cls);
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
  await page.waitForTimeout(3000);
  if (server) {                                              // dev server: a few levels for health, clear sky, start near the boars
    await page.evaluate(goal => { const n = window.app.net; n.send({ t: 'devXp', levels: 3 }); n.send({ t: 'devWeather', key: 'clear' }); n.send({ t: 'devTp', x: goal[0] + 28, z: goal[1] }); }, GOAL);
    await page.waitForTimeout(4000);
  }
  await page.mouse.click(640, 360);                          // pointer "lock" (pretend under automation)
  // steer: face the goal (or the nearest boar once one is close) and hold W; swing when in reach
  const look = () => page.evaluate(goal => {
    const me = window.gameEye.state().me, units = window.app.play.unitsState();
    const foe = units.filter(u => u.hostile && u.hp > 0).map(u => ({ ...u, d: Math.hypot(u.x - me.x, u.z - me.z) })).sort((a, b) => a.d - b.d)[0];
    const to = foe && foe.d < 35 ? [foe.x, foe.z] : goal;
    window.app.play.cam.setYaw(Math.atan2(to[0] - me.x, to[1] - me.z));
    return { x: me.x | 0, z: me.z | 0, hp: me.hp, foe: foe ? { name: foe.name, d: Math.round(foe.d), hp: foe.hp } : null };
  }, GOAL);
  await page.keyboard.down('KeyW');
  let shots = 0, last = null, still = 0;
  for (let i = 0; i < 160 && shots < 24; i++) {
    const s = await look();
    // stuck on a fence or a wall: step sideways for a moment, then carry on
    still = last && Math.hypot(s.x - last.x, s.z - last.z) < 0.5 && !(s.foe && s.foe.d < 4) ? still + 1 : 0; last = s;
    if (still >= 3) { const k = i % 2 ? 'KeyA' : 'KeyD'; await page.keyboard.down(k); await page.waitForTimeout(1500); await page.keyboard.up(k); still = 0; }
    if (i % 5 === 0) console.log(JSON.stringify(s));
    if (cls !== 'warrior' && s.foe && s.foe.d < 22) { await page.keyboard.up('KeyW'); await page.keyboard.press('Digit1'); await page.waitForTimeout(500); }
    else if (s.foe && s.foe.d < 4) { await page.keyboard.up('KeyW'); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up(); }
    else await page.keyboard.down('KeyW');
    if (s.foe && s.foe.d < (cls === 'warrior' ? 9 : 22)) { shots++; await page.screenshot({ path: `${out}card-${shots}.png` }); }
    if (s.hp <= 0) break;
    await page.waitForTimeout(400);
  }
  await page.keyboard.up('KeyW');
  console.log(`${shots} frames in ${out}`);
} catch (e) { console.log('FAILED', e.message); await page.screenshot({ path: `${out}fail.png` }).catch(() => {}); }
await browser.close();
