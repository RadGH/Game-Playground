// Helper A's combat reports in a real page (owner 2026-11-29..12-01: #192 abilities over auto attack, #209 killing-blow
// number, #214 weapons put away out of combat, #215 the blow lands on the swing's contact, #201 holy on undead): a new
// paladin-in-making (warrior) joins a dev world, a still skeleton stands in front; out of combat the weapon is on the
// body (sheathed), Z draws it (desktop), the attack swings (a 'swing' event, then its hit 0.2-0.5 s later), Cleave
// pressed while the attack is held goes off at once, a weak skeleton dies and its killing blow shows a number.
//   node prototypes/oathwild/tests/ui/combat-flow.mjs [--phone] [--base http://localhost:8401] [--server ws://localhost:8672/ws]
//   (a dev world server: node prototypes/oathwild/server/main.mjs --port 8672 --build dev --saves <dir>)
//   Pictures: prototypes/oathwild/shots/combat-flow/<desktop|phone>-*.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), server = arg('server', 'ws://localhost:8672/ws'), phone = process.argv.includes('--phone');
const tag = phone ? 'phone' : 'desktop';
const OUT = fileURLToPath(new URL('../../shots/combat-flow/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [], fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png`, timeout: 300000 });

await page.goto(`${base}/prototypes/oathwild/?quality=low&server=${encodeURIComponent(server)}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 240000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Flow Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 12, con: 14, int: 8, wis: 10, cha: 10 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Combat flow', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
  window.__ev = [];
  app.on('s', m => { for (const ev of m.ev || []) if (['swing', 'hit', 'cast', 'death', 'refused', 'miss'].includes(ev.t)) window.__ev.push({ ...ev, ms: Math.round(performance.now()) }); });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 180000 });
await page.waitForFunction(() => window.app.actors?.shown?.(window.app.play?.S?.meId), null, { timeout: 240000, polling: 500 }).catch(() => errors.push('my hero never drew'));
// the chapter's title card plays over the start: let it go first (it holds the keys while it shows)
await page.waitForFunction(() => !document.querySelector('.ow-chap'), null, { timeout: 60000, polling: 250 }).catch(() => {});
await page.waitForTimeout(1500);
const me = () => page.evaluate(() => { const S = window.app.play.S, a = window.app.actors.get(S.meId); return { sheathed: a?.body?.sheathed, id: S.meId }; });

// #214: out of combat the sword is on the hip
check((await me()).sheathed === true, 'out of combat: weapon sheathed');
await shot('1-sheathed');
if (!phone) { await page.mouse.click(640, 110); await page.waitForTimeout(300); }   // the mouse takes the camera (as a player's first click)
if (!phone) {
  await page.keyboard.down('KeyZ'); await page.waitForTimeout(250); await page.keyboard.up('KeyZ'); await page.waitForTimeout(1500);
  check((await me()).sheathed === false, 'Z draws the weapon (desktop)');
  await page.keyboard.down('KeyZ'); await page.waitForTimeout(250); await page.keyboard.up('KeyZ'); await page.waitForTimeout(1500);
  check((await me()).sheathed === true, 'Z puts it away again');
}

// a still skeleton 2.2 m in front
const spawn = async still => { for (let k = 0; k < 5; k++) { await page.evaluate(still => window.app.net.send({ t: 'devFoe', id: 'skeleton_warrior', r: 2.2, face: 0, ...(still ? { still: true } : {}) }), still); if (await page.waitForFunction(() => window.app.play.unitsState().some(u => u.hostile && /Skeleton/.test(u.name || '')), null, { timeout: 6000, polling: 200 }).then(() => true, () => false)) return true; } return false; };
check(await spawn(true), 'a skeleton stands in front (dev world)');
// face it: aim the camera at it (the game's own look-at for a target)
await page.evaluate(() => { const p = window.app.play, me = p.meState(); const f = p.unitsState().filter(u => u.hostile && /Skeleton/.test(u.name || '')).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; if (f) { p.S.target = f.id; p.cam.setYaw(Math.atan2(f.x - me.x, f.z - me.z)); } });
const attackDown = async () => { if (phone) { const b = await page.$('[data-tb="attack"]'); const bx = await b?.boundingBox(); if (bx) await page.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); } else { await page.mouse.move(640, 110); await page.mouse.down(); } };
const attackUp = async () => { if (!phone) await page.mouse.up(); };
await page.evaluate(() => { window.__ev = []; });
await attackDown();
if (phone) { await page.waitForTimeout(1200); check((await me()).sheathed === false, '#214 attacking draws the weapon'); }
await page.waitForTimeout(phone ? 3800 : 5000);   // (a software-drawn page steps slowly: give it time)
const ev1 = await page.evaluate(() => window.__ev);
console.log('events:', ev1.length, [...new Set(ev1.map(e => e.t))].join(','), 'me', JSON.stringify(await page.evaluate(() => window.app.play.meState())), 'foes', JSON.stringify(await page.evaluate(() => window.app.play.unitsState().filter(u => u.hostile).map(u => [u.name, Math.round(u.x), Math.round(u.z), u.hp]).slice(0, 4))));
const myId = (await me()).id;
const sw = ev1.find(e => e.t === 'swing' && e.who === myId), hit = ev1.find(e => (e.t === 'hit' || e.t === 'miss') && (e.from === myId || e.who === myId) && e.ms >= (sw?.ms ?? 0));
check(!!sw, `#215 a swing event (lands in ${sw?.hitIn} s)`);
check(!!hit, `#215 its blow follows (${hit ? hit.ms - sw.ms : '?'} ms after the swing event)`);
if (!phone) check((await me()).sheathed === false, '#214 attacking draws the weapon');
await shot('2-swing');
// #192: Cleave pressed while the attack is held goes off at once
await page.evaluate(() => { window.__ev = []; });
if (phone) { const b = await page.$('.hud-slot[data-slot="0"]'); const bx = await b.boundingBox(); await page.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); }
else await page.keyboard.press('Digit1');
await page.waitForTimeout(4000);
const ev2 = await page.evaluate(() => window.__ev);
const cast = ev2.find(e => e.t === 'cast' && e.who === myId);
check(!!cast, `#192 the ability goes off while attacking (${cast?.spell || 'none'}; refused: ${ev2.filter(e => e.t === 'refused').map(e => e.why).join(' | ') || 'no'})`);
await shot('3-ability');
await attackUp();
// #209: a weak skeleton dies to the next blows and the killing blow shows its number
await page.evaluate(() => { window.__ev = []; window.__nums = []; const h = window.app.play.hud, n = h.number; h.number = (x, y, z, text, kind) => { window.__nums.push(String(text)); return n(x, y, z, text, kind); }; });
await spawn(false);
await page.evaluate(() => { const p = window.app.play, me = p.meState(); const f = p.unitsState().filter(u => u.hostile && /Skeleton/.test(u.name || '')).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; if (f) { p.S.target = f.id; p.cam.setYaw(Math.atan2(f.x - me.x, f.z - me.z)); } });
await attackDown();
// (a phone's Attack button is a tap a swing: keep tapping as a player would)
for (let k = 0; phone && k < 60 && !(await page.evaluate(() => window.__ev.some(e => e.t === 'death'))); k++) { await attackDown(); await page.waitForTimeout(700); }
await page.waitForFunction(() => window.__ev.some(e => e.t === 'death'), null, { timeout: 90000, polling: 100 }).catch(() => {});
await attackUp();
await page.waitForTimeout(300);
const ev3 = await page.evaluate(() => ({ ev: window.__ev, nums: window.__nums }));
const death = ev3.ev.find(e => e.t === 'death');
const last = death && ev3.ev.filter(e => e.t === 'hit' && e.to === death.who).pop();
check(!!death, 'the skeleton dies');
check(!!last && ev3.nums.includes(String(last.amount).replace(/\B(?=(\d{3})+(?!\d))/g, ',')) || ev3.nums.some(n => n.startsWith(String(last?.amount))), `#209 the killing blow (${last?.amount}) shows a number (numbers shown: ${ev3.nums.slice(-4).join(', ')})`);
await shot('4-kill');
check(!errors.length, `no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
console.log(fails.length ? `${fails.length} FAILED` : 'all passed', '— pictures in', OUT);
await browser.close();
console.log(fails.length ? `${fails.length} FAILED` : 'all passed', '— pictures in', OUT);
process.exit(fails.length ? 1 : 0);
