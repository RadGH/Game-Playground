// K6 music in a real Oathwild page: silent until the first tap, then the menu tune; joining a world brings the wilds /
// town music; a fight brings the battle music on the beat; zero errors. On the phone size it also measures what the
// music costs: frame time with the music on vs muted, and the engine's own tick time.
//   node prototypes/oathwild/tests/ui/music-check.mjs [--phone] [--base http://localhost:8401] [--server ws://localhost:8672/ws]
//   (a dev world server: node prototypes/oathwild/server/main.mjs --port 8672 --build dev --saves <dir>)
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), server = arg('server', 'ws://localhost:8672/ws'), phone = process.argv.includes('--phone');
const browser = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [], fails = [];
const check = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) fails.push(what); };
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
const ms = () => page.evaluate(() => window.app.music?.state() || null);

await page.goto(`${base}/prototypes/oathwild/?quality=low&server=${encodeURIComponent(server)}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title' && window.app.music, null, { timeout: 240000 });
let s = await ms();
check(!s.unlocked && !s.playing, 'silent before the first tap (phone autoplay rule)');
check(s.mood === 'menu', `the title asks for the menu mood (${s.mood})`);
// the first tap: on an empty bit of the title screen
if (phone) await page.touchscreen.tap(195, 30); else await page.mouse.click(640, 20);
await page.waitForFunction(() => { const m = window.app.music.state(); return m.playing === 'menu' && m.pos > 1 && !m.paused; }, null, { timeout: 20000 }).catch(() => {});
s = await ms();
check(s.unlocked && s.playing === 'menu' && s.pos > 1, `after the tap: the menu tune plays (${s.title}, ${s.pos} s)`);

// into a dev world
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Music Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 12, con: 14, int: 8, wis: 10, cha: 10 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Music check', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 180000 });
await page.waitForFunction(() => !document.querySelector('.ow-chap'), null, { timeout: 60000, polling: 250 }).catch(() => {});
await page.waitForFunction(() => ['explore', 'town'].includes(window.app.music.state().playing), null, { timeout: 20000 }).catch(() => {});
s = await ms();
check(['explore', 'town'].includes(s.playing), `in the world: ${s.playing} music (${s.title}); place request ${JSON.stringify(s.requests)}`);
const placeMood = s.playing;

// a fight: a skeleton next to me, attack it until the server says I am in combat
for (let k = 0; k < 4; k++) {
  await page.evaluate(() => window.app.net.send({ t: 'devFoe', id: 'skeleton_warrior', r: 2.2, face: 0 }));
  if (await page.waitForFunction(() => window.app.play.unitsState().some(u => u.hostile && /Skeleton/.test(u.name || '')), null, { timeout: 6000, polling: 200 }).then(() => true, () => false)) break;
}
await page.evaluate(() => { const p = window.app.play, me = p.meState(); const f = p.unitsState().filter(u => u.hostile).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; if (f) { p.S.target = f.id; p.cam.setYaw(Math.atan2(f.x - me.x, f.z - me.z)); } });
const attack = async () => { if (phone) { const b = await page.$('[data-tb="attack"]'); const bx = await b?.boundingBox(); if (bx) await page.touchscreen.tap(bx.x + bx.width / 2, bx.y + bx.height / 2); } else { await page.mouse.move(640, 110); await page.mouse.down(); await page.waitForTimeout(600); await page.mouse.up(); } };
let fought = false;
for (let k = 0; k < 10 && !fought; k++) { await attack(); fought = await page.waitForFunction(() => window.app.music.state().playing === 'combat', null, { timeout: 1500, polling: 100 }).then(() => true, () => false); }
s = await ms();
check(s.playing === 'combat', `a fight: the battle music (${s.title}); switch ${JSON.stringify(s.lastSwitch)}`);
check(!s.lastSwitch || s.lastSwitch.waited <= 0.75, 'it came in on the next beat (no more than 0.75 s wait)');

// what it costs (phone size): frame time with the music on, then muted
const frames = sec => page.evaluate(sec => new Promise(res => { const t = []; let last = performance.now(); const end = last + sec * 1000; const f = now => { t.push(now - last); last = now; if (now < end) requestAnimationFrame(f); else { t.sort((a, b) => a - b); res({ avg: +(t.reduce((a, b) => a + b, 0) / t.length).toFixed(2), p95: +t[Math.floor(t.length * 0.95)].toFixed(2), n: t.length }); } }; requestAnimationFrame(f); }), sec);
const on = await frames(6), tick = (await ms()).tickMs;
await page.evaluate(() => window.app.music.setMuted(true));
const off = await frames(6);
await page.evaluate(() => window.app.music.setMuted(false));
console.log(`frame time: music on ${on.avg} ms (95% ${on.p95}), muted ${off.avg} ms (95% ${off.p95}); engine tick ${tick} ms every 100 ms`);
check(tick < 0.5, `the engine's tick is light (${tick} ms)`);
console.log(`place mood was ${placeMood}`);
check(errors.length === 0, `no errors${errors.length ? ': ' + errors.slice(0, 4).join(' | ') : ''}`);
await page.screenshot({ path: `prototypes/oathwild/shots/music-${phone ? 'phone' : 'desktop'}.png` }).catch(() => {});
await browser.close();
console.log(fails.length ? `${fails.length} failed` : 'all ok');
process.exit(fails.length ? 1 : 0);
