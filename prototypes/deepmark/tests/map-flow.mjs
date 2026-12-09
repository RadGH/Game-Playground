// Deepmark #285 + #286 in a browser: the place's map (the corner map and the large one) in a cellar, Millbridge and the
// Mill Fields, and Millbridge's bridge from where the owner stood. Fails on any console error.
//   * the corner map shows you, the way in, and grows as you walk (the cellar's fog); Tab / a tap opens the large map,
//     which never covers the frames, the skill bar or the phone's sticks; Tab / a tap closes it
//   * Millbridge (world seed 74996, #285): the high street runs onto the bridge, the deck is whole in front of the hero
// Pictures in shots/map/, numbers in shots/map/flow-<dev>.json.
//   node prototypes/deepmark/tests/map-flow.mjs [--desktop|--phone]
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
const devs = args.includes('--phone') ? ['phone'] : args.includes('--desktop') ? ['desktop'] : ['desktop', 'phone'];
const OUT = fileURLToPath(new URL('../shots/map/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const DEV = {
  desktop: { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const BASE = 'http://localhost:8401/prototypes/deepmark/index.html';
let bad = false;
const check = (r, ok, what) => { r.checks.push({ what, ok: !!ok }); console.log(ok ? 'ok  ' : 'FAIL', r.dev, what); if (!ok) bad = true; };
const meet = (a, b) => a && b && a.x < b.x + b.width - 1 && b.x < a.x + a.width - 1 && a.y < b.y + b.height - 1 && b.y < a.y + a.height - 1;

for (const dev of devs) {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(DEV[dev]);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
  const r = { dev, checks: [], numbers: {} };
  const shot = n => page.screenshot({ path: `${OUT}${dev}-${n}.png` });
  const play = () => page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });
  const map = () => page.evaluate(() => window.gameEye.state().map);
  const safe = () => page.evaluate(() => { const h = window.deepmark.play.hero; h.safeUntil = 1e9; h.hp = h.maxHp; for (const u of window.deepmark.play.world.units.values()) if (u.kind === 'monster') u.aggroRange = 0; });
  const walkTo = (x, z, ms = 30000) => page.evaluate(([x, z, ms]) => new Promise(done => {
    const P = window.deepmark.play; P.input.moveTo = { x, z }; const t0 = performance.now();
    const f = () => { const d = Math.hypot(P.hero.x - x, P.hero.z - z); if (d < 1.2 || performance.now() - t0 > ms) done(Math.round(d * 10) / 10); else requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }), [x, z, ms]);
  const rect = sel => page.evaluate(sel => { const e = document.querySelector(sel); if (!e || e.hidden || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const b = e.getBoundingClientRect(); return b.width && b.height ? { x: b.x, y: b.y, width: b.width, height: b.height } : null; }, sel);
  const toggle = async () => { if (dev === 'phone') await page.tap('.dm-mm-btn'); else await page.keyboard.press('Tab'); await page.waitForTimeout(500); };
  /** The large map's box: inside the screen, clear of the frames, the bottom bar, the phone's sticks and buttons. */
  async function bigClear(where) {
    const am = await rect('.dm-am');
    check(r, !!am, `${where}: the large map opens`);
    if (!am) return;
    const W = DEV[dev].viewport.width, H = DEV[dev].viewport.height;
    check(r, am.x >= 0 && am.y >= 0 && am.x + am.width <= W && am.y + am.height <= H, `${where}: the large map fits the screen (${Math.round(am.width)}×${Math.round(am.height)})`);
    for (const sel of ['.dm-frame.dm-me', '.dm-corner', '.dm-skills', '.dm-potion', '.dm-mm-btn', '.dm-stick-l', '.dm-stick-r', '.dm-tbtns']) {
      const b = await rect(sel); if (b) check(r, !meet(am, b), `${where}: the large map keeps off ${sel}`);
    }
  }

  // ---------------------------------------------------------------- a cellar: fog, markers, the large map
  await page.goto(`${BASE}?go=1&cls=mage&seed=38218`);
  await play(); await safe();
  await page.waitForTimeout(800);
  const m0 = await map();
  check(r, m0?.on && m0.kind === 'dungeon', 'the cellar has a corner map');
  check(r, m0?.markers.includes('you') && m0.markers.includes('exit'), `you and the way in are on it (${m0?.markers.join(', ')})`);
  check(r, m0?.seen > 20 && m0.seen < m0.floor * 0.6, `only what you have seen (${m0?.seen} of ${m0?.floor} tiles)`);
  const mm = await rect('.dm-mm-btn'), corner = await rect('.dm-corner'), me = await rect('.dm-frame.dm-me');
  check(r, mm && !meet(mm, corner) && !meet(mm, me), 'the corner map sits under the corner buttons, clear of the frames');
  await shot('01-cellar-corner');
  // walk on through the cellar: what is seen grows
  const far = await page.evaluate(() => { const P = window.deepmark.play, g = P.place.D.plan, r = g.rooms[Math.min(2, g.rooms.length - 1)]; return r.heart; });
  await walkTo(far[0], far[1]);
  await page.waitForTimeout(600);
  const m1 = await map();
  check(r, m1.seen > m0.seen + 20, `the map grows as you walk (${m0.seen} → ${m1.seen} tiles)`);
  await shot('02-cellar-walked');
  await toggle();
  check(r, (await map()).big, 'Tab / a tap opens the large map');
  await bigClear('cellar');
  await shot('03-cellar-large');
  await toggle();
  check(r, !(await map()).big, 'Tab / a tap closes it again');

  // ---------------------------------------------------------------- Millbridge: the bridge (#285) and the town on the map
  await page.goto(`${BASE}?go=town&cls=mage&town=74996`);
  await play(); await safe();
  const t0 = await map();
  check(r, t0?.on && t0.kind === 'outdoor', 'Millbridge has a corner map');
  check(r, ['you', 'door', 'stone', 'quest'].every(k => t0.markers.includes(k)) || ['you', 'door', 'stone'].every(k => t0.markers.includes(k)), `the cellar door, the waystone and you on it (${t0?.markers.join(', ')})`);
  await walkTo(15, 0.8, 40000);
  await page.waitForTimeout(1200);
  const at = await page.evaluate(() => { const h = window.deepmark.play.hero; return [Math.round(h.x * 10) / 10, Math.round(h.z * 10) / 10, Math.round(window.deepmark.play.walk.y(h.x, h.z) * 100) / 100]; });
  r.numbers.bridgeHero = at;
  check(r, Math.hypot(at[0] - 15, at[1] - 0.8) < 2, `stood where the owner stood (${at})`);
  await shot('04-town-bridge');
  await toggle();
  await bigClear('Millbridge');
  await shot('05-town-large');
  await toggle();

  // ---------------------------------------------------------------- the Mill Fields
  await page.goto(`${BASE}?go=fields&cls=mage&town=7`);
  await play(); await safe();
  const f0 = await map();
  check(r, f0?.on && f0.markers.includes('exit') && f0.markers.includes('stone'), `the fields' map: the way back and the waystone (${f0?.markers.join(', ')})`);
  const br = await page.evaluate(() => { const b = window.deepmark.play.place.plan.layout.bridges[0]; return [b.deck[0][0] - 3, b.deck[0][2]]; });
  await walkTo(br[0], br[1], 60000);
  await page.waitForTimeout(1000);
  await shot('06-fields-bridge');
  await toggle();
  await bigClear('the Mill Fields');
  await shot('07-fields-large');
  await toggle();

  r.errors = errors;
  check(r, errors.length === 0, `no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
  writeFileSync(`${OUT}flow-${dev}.json`, JSON.stringify(r, null, 2));
  await browser.close();
}
process.exit(bad ? 1 : 0);
