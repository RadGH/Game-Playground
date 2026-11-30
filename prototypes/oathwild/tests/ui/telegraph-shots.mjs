// D5 marks in a real page (owner 2026-11-29: "better-communicated void zones … add variety, and reduce those indicators
// to only what is significantly strong"): each special's mark — cone, charge line, circle on you, ring safe inside,
// pool — photographed mid-fill (dev `devTell` stretches the windup to 4 s), then the flash as it lands and a pool
// ticking after; plus the arena board's locked brackets (D1). Zero console errors.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/telegraph-shots.mjs [--phone] [--base http://localhost:8401]
//   Pictures: prototypes/oathwild/shots/telegraphs/<desktop|phone>-*.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), phone = process.argv.includes('--phone');
const tag = phone ? 'phone' : 'desktop';
const OUT = fileURLToPath(new URL('../../shots/telegraphs/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const KINDS = [['cleave', 'cone'], ['charge', 'line'], ['slam', 'circle'], ['quake', 'ring'], ['poison_pool', 'pool'], ['volley', 'circle-far'], ['aimed_shot', 'line-shot']];
const only = arg('kinds', null)?.split(',');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext(phone ? { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } : { viewport: { width: 1280, height: 800 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600|games\.radgh/.test(m.text())) errors.push(m.text()); });
const shot = n => page.screenshot({ path: `${OUT}${tag}-${n}.png`, timeout: 120000 });
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

await page.goto(`${base}/prototypes/oathwild/?quality=medium`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Mark Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Marks', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
  app.on('s', m => { for (const ev of m.ev || []) if (['windup', 'zone', 'zoneEnd', 'hit', 'miss'].includes(ev.t)) (window.__ev = window.__ev || []).push(ev); });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -330, z: -30 }));
await page.waitForTimeout(6000);
await page.evaluate(() => { window.app.play.cam.setYaw(0); });
await page.waitForTimeout(800);
log('in the world');

for (const [kind, label] of KINDS) {
  if (only && !only.includes(kind)) continue;
  await page.evaluate(() => { window.__ev = []; });
  await page.evaluate(k => window.app.net.send({ t: 'devTell', kind: k, seconds: 4, face: 0 }), kind);
  // the monster's body loads, then its windup starts: wait for the windup event, then half its 4 s
  await page.waitForFunction(() => (window.__ev || []).some(e => e.t === 'windup' && e.special), null, { timeout: 30000 }).catch(() => null);
  const up = await page.evaluate(() => (window.__ev || []).find(e => e.t === 'windup' && e.special));
  if (!up) { errors.push(`${kind}: no special started`); continue; }
  await page.waitForTimeout(1700);
  await shot(`${label}-mid`);
  log(`${kind}: ${up.tg?.shape} mid-fill`);
  if (kind === 'slam' || kind === 'poison_pool') {
    await page.waitForTimeout(2150);           // the fill reaches the edge: the flash
    await shot(`${label}-flash`);
    if (kind === 'poison_pool') { await page.waitForTimeout(1500); await shot(`${label}-ticking`); }
  } else await page.waitForTimeout(2600);
}

// the arena board: locked brackets (D1), as a new hero sees it (the walk's own view of it)
await page.evaluate(async () => {
  const app = window.app, A = await import(new URL('js/rules/arena.js', location.href.replace(/\?.*$/, '')).href);
  const c = { ...app.me.char, arena: { clears: { b1: 1, b2: 1 } } };
  await app.openWindow('arena', { kind: 'arena', level: c.level, wins: 2, busy: null, next: 'garran', brackets: A.brackets(app.rules).map(b => ({ id: b.id, name: b.name, levels: b.levels, mark: A.bracketMark(app.rules, c, b), clears: c.arena.clears[b.id] || 0, first: !c.arena.clears[b.id], locked: A.bracketRefusal(app.rules, c, b.id), kinds: A.rosterFor(app.rules, b).normals.length, bosses: A.rosterFor(app.rules, b).bosses.map(id => app.rules.data.monsters.monsters[id].name).slice(0, 4) })) });
});
await page.waitForSelector('.win-arena .ar-card.locked');
await shot('arena-board');
await page.click('.win-arena .ar-card.locked');
await page.waitForTimeout(400);
await shot('arena-board-locked-pick');
const startOff = await page.evaluate(() => document.querySelector('.win-arena [data-act="start"]')?.disabled);
if (!startOff) errors.push('Start is not off on a locked bracket');

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
process.exit(errors.length ? 1 : 0);
