// D9 in a real page (owner 2026-11-29: "I feel like I have mastered the game already … more advanced combat systems,
// more penalties"): an elite's name with its affixes and the target frame's chips (+ one chip's numbers), a shield
// bearer blocking a blow from the front (the word + the flash), and the healing draught's cooldown on its button after a
// sip. Zero console errors.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/foe-shots.mjs [--phone] [--base http://localhost:8401]
//   Pictures: prototypes/oathwild/shots/foes/<desktop|phone>-*.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), phone = process.argv.includes('--phone');
const tag = phone ? 'phone' : 'desktop';
const OUT = fileURLToPath(new URL('../../shots/foes/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png`, timeout: 120000 });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);
const fail = s => { errors.push(s); log('FAIL ' + s); };

await page.goto(`${base}/prototypes/oathwild/?quality=medium`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Foe Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Foes', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
  app.on('err', m => (window.__ev = window.__ev || []).push({ t: 'refused', why: m.msg }));   // a refusal comes to me alone, as words
  app.on('s', m => { for (const ev of m.ev || []) if (['hit', 'potion', 'refused', 'heal'].includes(ev.t)) (window.__ev = window.__ev || []).push(ev); });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -330, z: -30 }));
await page.waitForTimeout(6000);
await page.evaluate(() => { window.app.play.cam.setYaw(0); });
await page.waitForTimeout(800);
log('in the world');
// the monster devFoe just put in front: the nearest hostile of that kind (wild ones further off may share its kind)
const target = def => page.evaluate(d => { const S = window.app.play.S, me = S.drawnMe || { x: 0, z: 0 }; const m = [...S.units.values()].filter(u => u.hostile && (!d || u.info.def === d)).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0]; if (m) S.target = m.id; return m ? { id: m.id, name: m.info.n, ax: m.info.ax || null, tr: m.info.tr || null } : null; }, def);

// 1) an elite: its name with its affixes, the target frame's chips; then one chip's numbers
await page.evaluate(() => window.app.net.send({ t: 'devFoe', id: 'bristleback', ax: ['fast', 'vampiric', 'fire'], still: true, r: 5, face: 0 }));
await page.waitForTimeout(4000);
const el = await target('bristleback');
if (!el || !/Fast .*Vampiric .*Bristleback/.test(el.name)) fail(`elite name: ${JSON.stringify(el)}`);
await page.waitForTimeout(600);
await shot('elite');
log(`elite: ${el?.name}`);
const chip = await page.$('.hud-tg-foe .hud-foe-chip.fire');
if (!chip) fail('no Fire Enchanted chip on the target frame');
else {
  if (phone) await chip.tap(); else await chip.hover();
  await page.waitForTimeout(500);
  const tipText = await page.evaluate(() => document.querySelector('.tipbox.show, #tipbox:not([hidden])')?.textContent || '');
  if (!/\d/.test(tipText)) fail(`the chip's tip has no numbers: "${tipText.slice(0, 120)}"`);
  await shot('elite-tip');
  log(`tip: ${tipText.slice(0, 90)}`);
}

// 2) a shield bearer facing me: my blow from the front is blocked (the word + the flash on its shield)
await page.evaluate(() => { window.__ev = []; window.app.net.send({ t: 'devFoe', id: 'skeleton_warrior', still: true, r: 2.3, face: 0 }); });
await page.waitForTimeout(4000);
const sk = await target('skeleton_warrior');
if (!sk?.tr?.includes('shield')) fail(`shield bearer: ${JSON.stringify(sk)}`);
await page.evaluate(() => window.app.input.touch.held.add('attack'));
await page.waitForFunction(() => (window.__ev || []).some(e => e.t === 'hit' && e.shield), null, { timeout: 15000 }).catch(() => fail('no blocked hit came back'));
await page.waitForTimeout(120);
await shot('shield-block');
await page.waitForTimeout(260);
await shot('shield-block-2');
await page.evaluate(() => window.app.input.touch.held.delete('attack'));
log(`shield: ${JSON.stringify((await page.evaluate(() => (window.__ev || []).find(e => e.t === 'hit' && e.shield))) || null)}`);

// 3) the healing draught: hurt (dev `hurt`), then a sip — the flask shows its cooldown and the sips left
// two presses a few frames apart, then wait for both answers: on a software-drawn page the server's news arrives up to a
// minute late, so a press made "after the sip showed" can reach the server after the 30 s cooldown has really ended
await page.evaluate(async () => {
  window.__ev = []; const T = window.app.input.touch, frame = () => new Promise(r => requestAnimationFrame(r));
  // hurt in the same breath as the press (dev `hurt`: my health to 40%): what the page sends reaches the server at once,
  // what it hears is late — waiting to *see* the hurt let health come back out of a fight before the sip arrived
  window.app.net.send({ t: 'devFoe', id: 'road_thug', ax: ['strong'], still: true, r: 6, face: 0, hurt: 0.4 });
  await frame();
  T.presses.add('potion'); while (T.presses.has('potion')) await frame();
  const t = performance.now(); while (performance.now() - t < 300) await frame();   // past the next 20-a-second step, so the presses stay two
  T.presses.add('potion');
});
await page.waitForFunction(() => (window.__ev || []).some(e => e.t === 'potion'), null, { timeout: 90000 }).catch(() => fail('no sip'));
// the flask is read the moment the refusal comes (later, the cooldown may already have run out on this slow page)
const got = await page.waitForFunction(() => {
  const r = (window.__ev || []).find(e => e.t === 'refused'); if (!r) return null;
  const b = [...document.querySelectorAll('#hud [data-potion]')].find(n => n.offsetParent);
  return { ref: r, pt: b ? { cd: b.querySelector('.hud-cd-t').textContent, n: b.querySelector('.hud-potion-n').textContent, h: b.querySelector('.hud-cd').style.height } : null };
}, null, { timeout: 90000, polling: 50 }).then(h => h.jsonValue()).catch(() => null);
const ref = got?.ref, pt = got?.pt;
if (!ref || !/not ready/.test(ref.why)) fail(`no refusal on cooldown: ${JSON.stringify(ref)} — ${JSON.stringify(await page.evaluate(() => ({ potion: window.app.play.S.potion, ev: (window.__ev || []).map(e => e.t + (e.why ? ':' + e.why : '')) })))}`);
await shot('potion-refused');
if (!pt || !pt.cd || !/^\d+\/\d+$/.test(pt.n) || pt.n.split('/')[0] === pt.n.split('/')[1]) fail(`flask: ${JSON.stringify(pt)}`);
log(`flask: ${JSON.stringify(pt)}; refused: ${ref?.why}`);

await browser.close();
if (errors.length) { console.log('ERRORS\n' + errors.join('\n')); process.exit(1); }
console.log(`ok — ${OUT}${tag}-*.png`);
