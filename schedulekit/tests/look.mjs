// Schedule Kit — browser look (takes the machine-wide heavy lock through the Playwright patch; one browser at a time):
// the review page on desktop + phone for every place (0 errors, no sideways scroll, no title tooltips) and its frame time
// with 100 and 200 people on a phone-sized page; Splat Town's villagers on their day; Oathwild's townsfolk in Larkford.
//   node schedulekit/tests/look.mjs [--base http://localhost:8401] [--only review|splat|oathwild]
//   → schedulekit/shots/*.png (LOOK at them) + a JSON report
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', '');
const out = fileURLToPath(new URL('../shots/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const errors = [], report = {};
const ignorable = t => (t.includes(':8600/api/auth') || t.includes('ERR_CONNECTION_REFUSED')) && !/schedulekit|splat-town/.test(t);
const DEV = { desktop: { viewport: { width: 1400, height: 860 } }, phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } };
async function open(dev, tag) {
  const page = await (await browser.newContext(DEV[dev])).newPage();
  page.on('pageerror', e => errors.push(`${tag} ${dev}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !(tag === 'oathwild' && ignorable(m.text()))) errors.push(`${tag} ${dev}: ${m.text()}`); });
  page.on('requestfailed', r => !(tag === 'oathwild' && ignorable(r.url() + ' ' + r.failure()?.errorText)) && errors.push(`${tag} ${dev}: request failed ${r.url()} (${r.failure()?.errorText})`));
  return page;
}

if (!only || only === 'review') {
  for (const dev of ['desktop', 'phone']) {
    const page = await open(dev, 'review');
    for (const place of ['farming-village', 'market-town', 'frontier-outpost', 'farmstead']) {
      await page.goto(`${base}/schedulekit/?place=${place}&n=100&hour=10.5&day=5&speed=10`);
      await page.waitForFunction(() => window.__sk?.ready, null, { timeout: 60000 });
      await page.waitForTimeout(2500);
      const shot = `${out}review-${dev}-${place}.png`;
      await page.screenshot({ path: shot });
      report[`review-${dev}-${place}`] = await page.evaluate(() => ({ ...window.__sk.stats(), titled: document.querySelectorAll('[title]').length, wide: document.documentElement.scrollWidth > innerWidth + 1, buildMs: Math.round(window.__sk.buildMs) }));
    }
    // a person's day: pick someone with a job, follow them
    await page.goto(`${base}/schedulekit/?place=farming-village&n=100&hour=12&day=2&speed=10`);
    await page.waitForFunction(() => window.__sk?.ready, null, { timeout: 60000 });
    await page.evaluate(() => { const p = window.__sk.life.people.find(q => q.npc.job === 'smith') || window.__sk.life.people[0]; window.__sk.select(p.npc.id); });
    await page.waitForTimeout(2000);
    if (dev === 'phone') await page.locator('#person-card').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}review-${dev}-person.png`, fullPage: dev === 'phone' });
    // frame time: 100 and 200 people at walking pace and at 60×
    for (const n of [100, 200]) for (const speed of [1, 60]) {
      await page.goto(`${base}/schedulekit/?place=market-town&n=${n}&hour=11&day=5&speed=${speed}`);
      await page.waitForFunction(() => window.__sk?.ready, null, { timeout: 60000 });
      await page.waitForTimeout(1500);
      await page.evaluate(() => window.__sk.resetPerf());
      await page.waitForTimeout(5000);
      const p = await page.evaluate(() => { const s = window.__sk.stats(); return { frameMs: +s.frameMs.toFixed(2), updateMs: +s.updateMs.toFixed(3), near: s.near, inside: s.inside, walking: s.walking }; });
      report[`frame-${dev}-${n}-x${speed}`] = p;
    }
    await page.context().close();
  }
}

if (!only || only === 'splat') {
  for (const dev of ['desktop', 'phone']) {
    const page = await open(dev, 'splat');
    await page.goto(`${base}/splat-town/?day=4&hour=10.5&clock=1`);
    await page.waitForFunction(() => window.splatTown?.ready, null, { timeout: 240000 });
    await page.waitForTimeout(6000);
    const s0 = await page.evaluate(() => window.splatTown.life.people.map(p => ({ id: p.npc.id, x: p.x, z: p.z })));
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${out}splat-${dev}.png` });
    report[`splat-${dev}`] = await page.evaluate(s0 => {
      const L = window.splatTown.life, st = L.stats();
      const moved = L.people.filter((p, i) => Math.hypot(p.x - s0[i].x, p.z - s0[i].z) > 0.5).length;
      return { clock: window.splatTown.clock, people: st.people, inside: st.inside, walking: st.walking, near: st.near, moved4s: moved, acts: L.people.map(p => `${p.npc.label}: ${p.label}${p.inside ? ' (in)' : ''}`), minGap: L.crowd.agents.length > 1 ? +L.crowd.minGap().toFixed(2) : null };
    }, s0);
    // the menu's Townsfolk list
    await page.locator('#menu-btn').click().catch(() => {});
    await page.waitForTimeout(800);
    await page.locator('#folk').scrollIntoViewIfNeeded().catch(() => {});
    await page.screenshot({ path: `${out}splat-${dev}-menu.png` });
    await page.context().close();
  }
}

if (!only || only === 'oathwild') for (const dev of ['desktop', 'phone']) {   // phone too since O6 (townsfolk dressed by job)
  const sfx = dev === 'phone' ? '-phone' : '';
  const page = await open(dev, 'oathwild');
  await page.goto(`${base}/prototypes/oathwild/?quality=high`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 240000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Day Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Townsfolk', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 180000 });
  await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -258, z: 4 }));
  await page.waitForFunction(() => window.app.play?.villagers?.ready && !document.querySelector('.ow-travelload'), null, { timeout: 180000 });
  await page.waitForTimeout(12000);                                  // townsfolk bodies are built one a frame
  await page.evaluate(() => { const c = window.app.play.cam; c.setYaw(Math.PI); c.state.pitch = 0.8; c.state.wantDist = 30; c.state.dist = 30; });
  const v0 = await page.evaluate(() => window.app.play.villagers.list());
  await page.waitForTimeout(4000);
  await page.screenshot({ path: `${out}oathwild-larkford${sfx}.png` });
  report['oathwild' + sfx] = await page.evaluate(v0 => {
    const v = window.app.play.villagers.list(), lark = v.filter(x => x.town === 'larkford');
    const moved = v.filter(x => { const a = v0.find(y => y.id === x.id); return a && Math.hypot(a.x - x.x, a.z - x.z) > 0.5; }).length;
    const bodies = [...window.app.actors.actors.values()].filter(a => a.npc?.villager && a.body).length;
    const dressed = [...window.app.actors.actors.values()].filter(a => a.npc?.villager && a.npc.body?.items).length;   // by job (Tabard trades)
    return { dressed, townsfolk: v.filter(x => x.town).length, travellers: v.filter(x => !x.town).length, larkford: lark.length, larkfordOut: lark.filter(x => !x.inside).length, drawn: v.filter(x => x.shown).length, bodies, moved4s: moved, acts: lark.map(x => x.act + (x.inside ? ' (in)' : '')) };
  }, v0);
  await page.context().close();
}

console.log(JSON.stringify(report, null, 1));
console.log('errors', errors.length, errors.slice(0, 10));
await browser.close();
process.exit(errors.length ? 1 : 0);
