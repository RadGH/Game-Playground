// Two-browser smoke test (desktop host + phone joiner + solo): node prototypes/rogueloot/tests/browser-smoke.mjs <shotDir>. Needs the dev server on 8581.
import { chromium } from 'playwright';
const SP = process.argv[2], BASE = process.argv[3] || 'http://localhost:8581';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
async function page(w, h, mobile) {
  const p = await b.newPage({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile });
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + '/prototypes/rogueloot/'); return p;
}
const a = await page(1280, 720, false);
await a.waitForTimeout(1500);
await a.screenshot({ path: SP + '/title.png' });
await a.waitForSelector('.create .nm'); await a.fill('.create .nm', 'Ana'); await a.click('[data-class="fighter"]'); await a.click('[data-make]'); await a.waitForSelector('.hero.on'); await a.click('#host');
await a.waitForFunction(() => window.gameEye.state().code, null, { timeout: 20000 });
const code = (await a.evaluate(() => gameEye.state())).code;
const bp = await page(402, 780, true);
await bp.waitForSelector('.create .nm'); await bp.fill('.create .nm', 'Bo'); await bp.click('[data-class="fighter"]'); await bp.click('[data-make]'); await bp.waitForSelector('.hero.on'); await bp.screenshot({ path: SP + '/title-phone.png' }); await bp.fill('#code', code); await bp.click('#join');
await bp.waitForFunction(() => window.gameEye.state().players.filter(x => !String(x.id).startsWith('npc:')).length === 2, null, { timeout: 20000 });
await a.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 30000 }).catch(() => console.log('body not ready'));
const s0 = await a.evaluate(() => gameEye.state().me);
await a.keyboard.down('KeyW'); await a.waitForTimeout(1200); await a.keyboard.up('KeyW');
await a.waitForTimeout(600);
const s1 = await a.evaluate(() => gameEye.state().me);
await bp.waitForTimeout(1500); const seenByB = await bp.evaluate(() => gameEye.state().players);
console.log('moved north', (s0.z - s1.z).toFixed(2), 'x drift', (s1.x - s0.x).toFixed(2));
console.log('B sees', JSON.stringify(seenByB), 'A me', JSON.stringify(s1));
console.log('server says (A view)', JSON.stringify(await a.evaluate(() => gameEye.state().server)), 'fps A', await a.evaluate(() => gameEye.state().fps), 'B state', JSON.stringify(await bp.evaluate(() => { const s = gameEye.state(); return { server: s.server, reconnecting: s.reconnecting, link: s.link, fps: s.fps }; })));
await a.screenshot({ path: SP + '/game-desktop.png' });
await bp.waitForTimeout(1500); await bp.screenshot({ path: SP + '/game-phone.png' });
// solo
const c = await page(1280, 720, false); await c.waitForSelector('.create .nm'); await c.fill('.create .nm', 'Cy'); await c.click('[data-class="fighter"]'); await c.click('[data-make]'); await c.waitForSelector('.hero.on'); await c.click('#solo');
await c.waitForFunction(() => gameEye.state().screen === 'game', null, { timeout: 20000 });
await c.keyboard.down('KeyD'); await c.waitForTimeout(800); await c.keyboard.up('KeyD');
console.log('solo', JSON.stringify(await c.evaluate(() => gameEye.state().me)));
console.log('errors', errs.length, errs.slice(0, 5));
await b.close();
