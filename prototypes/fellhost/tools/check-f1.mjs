// Fellhost round F1 browser check (owner feedback 2026-12-05): the whole loop the owner never saw — a new company
// rides out, the first-ride hint points at a town, the town's Hire-and-train tree hires troops, a battle on horseback
// (dodge refused in the saddle, chain lightning cast with its animation + jumping bolts, the horse never vanishing,
// and if it does the captain gets down), a won fight with its loot list, the camp (rest, troops, gear: wear a spoil,
// see it on the captain), the next battle with the hired troops and the worn gear. Zero console errors.
//   node prototypes/fellhost/tools/check-f1.mjs [--only desktop|phone]
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const only = arg('only', null), base = arg('base', 'http://localhost:8401/prototypes/fellhost/index.html');
const OUT = new URL('../shots/f1/', import.meta.url); mkdirSync(OUT, { recursive: true });
const path = n => new URL(n, OUT).pathname.replace(/^\/([A-Z]:)/, '$1');
const DEVICES = [
  { name: 'desktop', viewport: { width: 1366, height: 860 }, dpr: 1 },
  { name: 'phone', viewport: { width: 402, height: 780 }, dpr: 3, mobile: true },
].filter(d => !only || d.name === only);
const IGNORE = [/api\/(report|inbox)/, /Failed to load resource/, /rgs\.|games\.radgh\.com/, /ERR_CONNECTION/];

const b = await chromium.launch({ args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const report = [];
try {
  for (const d of DEVICES) {
    const ctx = await b.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: !!d.mobile, hasTouch: !!d.mobile });
    const page = await ctx.newPage();
    const errors = [], rec = { device: d.name, steps: {} };
    page.on('console', m => { if (m.type() === 'error' && !IGNORE.some(r => r.test(m.text()))) errors.push(m.text()); });
    page.on('pageerror', e => errors.push(String(e)));
    page.on('dialog', dl => { errors.push('browser popup: ' + dl.message()); dl.dismiss(); });
    const shot = n => page.screenshot({ path: path(`${d.name}-${n}.png`) });
    const step = (k, v) => { rec.steps[k] = v; console.log(d.name, k, JSON.stringify(v)); };
    const mode = m => page.waitForFunction(m2 => window.gameEye?.state().mode === m2, m, { timeout: 300000 });
    const click = async sel => { const l = page.locator(sel).first(); if (d.mobile) await l.tap(); else await l.click(); };
    const closeWins = async () => { for (let i = 0; i < 4 && await page.evaluate(() => !!document.querySelector('.uk-shade')); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };

    await page.goto(base);
    await mode('title');
    // a fresh company: a mounted Stormcaller, items guaranteed after a win (for the check)
    await page.evaluate(async () => { localStorage.clear(); const a = window.gameEye.app; a.T.itemChance = 1; await a.beginCompany({ name: 'Tester', cls: 'stormcaller', banner: 'redmarch', mount: true }); });
    await mode('map'); await page.waitForTimeout(2500); await closeWins();
    step('first-ride hint', await page.evaluate(() => { const h = document.querySelector('.fh-map-hint'); return h && !h.hidden ? h.textContent.trim() : null; }));
    await shot('01-map-hint');
    // the town: Hire and train — the tree
    await page.evaluate(() => { const a = window.gameEye.app; a.enterTown(a.world.lastTown || a.map.towns[0].id); });
    await page.waitForTimeout(800); await shot('02-town-troops');
    await click('[data-hire="10"]'); await page.waitForTimeout(400);
    await click('[data-hire="10"]'); await page.waitForTimeout(400);
    step('hired', await page.evaluate(() => window.gameEye.app.company.roster));
    await page.evaluate(() => { const c = window.gameEye.app.company; c.roster.militia.xp = 2000; c.silver += 600; window.gameEye.app.screens; });
    await click('.uk-tab[data-tab=company]'); await page.waitForTimeout(200); await click('.uk-tab[data-tab=troops]'); await page.waitForTimeout(400);
    await click('[data-step="militia>bowman"] [data-train-militia-bowman="5"]'); await page.waitForTimeout(400);
    await click('[data-step="militia>spearman"] [data-train-militia-spearman="max"]'); await page.waitForTimeout(400);
    step('trained', await page.evaluate(() => window.gameEye.app.company.roster));
    await shot('03-town-trained');
    if (d.mobile) { await page.evaluate(() => document.querySelector('.uk-win-body, .uk-body')?.scrollBy(0, 900)); await page.waitForTimeout(300); await shot('03b-town-tree-scrolled'); }
    await closeWins(); await page.waitForTimeout(300);
    // a battle on horseback against a band
    await page.evaluate(() => { const a = window.gameEye.app; const p = a.world.parties[0]; p.troops = { reaver: 30, reaver_bow: 10 }; a.meet(p.id, false); });
    await page.waitForTimeout(500); await click('[data-act=fight]');
    await mode('battle'); await page.waitForTimeout(2500);
    const horse = await page.evaluate(async () => {
      const B = window.gameEye.battle(); let bad = 0;
      for (let k = 0; k < 120; k++) { await new Promise(r => requestAnimationFrame(r)); if (B.look.horse && !B.look.horseOk()) bad++; }
      B.input.dodge = true; await new Promise(r => setTimeout(r, 120));
      // F1.7's cause: the near tier's dither fade patched the horse model's SHARED materials, so a fading cavalryman
      // made the captain's horse vanish; his horse must carry no near-tier fade
      let patched = 0; B.look.horse?.group.traverse(o => { if (o.isMesh && [].concat(o.material).some(m => m.userData?.fhFade)) patched++; });
      return { mounted: B.look.mounted, framesWithoutHorse: bad, horseMeshesWithNearFade: patched, dodgeRefusedText: document.querySelector('.fh-ab-dodge .fh-dodge-tip')?.textContent || null, simMounted: !!B.battle.hero.def.mount };
    });
    step('horse', horse);
    await shot('04-battle-mounted');
    // chain lightning: walk up to the foe, cast, catch it mid-cast (wind-up) and mid-jump
    await page.evaluate(async () => {
      const B = window.gameEye.battle(), b = B.battle, me = b.hero;
      const foes = b.soldiers.filter(s => s.side === 1 && s.alive); const fx = foes.reduce((a, s) => a + s.x, 0) / foes.length, fz = foes.reduce((a, s) => a + s.z, 0) / foes.length;
      b.moveHero(fx, fz - 16, 0); B.input.camYaw = 0;
      for (let k = 0; k < 20; k++) await new Promise(r => requestAnimationFrame(r));
      B.input.cast = 0;
    });
    await page.waitForTimeout(140); await shot('05-chain-windup');
    await page.waitForTimeout(260); await shot('06-chain-midcast');
    await page.waitForTimeout(250); await shot('07-chain-jumps');
    step('after chain', await page.evaluate(() => { const s = window.gameEye.state().battle; return { foes: s.foes, mana: Math.round(s.hero.mana), cd: s.hero.cds.map(x => Math.round(x * 10) / 10) }; }));
    // F1.7: the horse vanishes (as if culled / lost): the captain must get down, never sit on air
    const down = await page.evaluate(async () => {
      const B = window.gameEye.battle(); const h = B.look.horse; if (!h) return { skipped: true };
      h.group.visible = false;
      for (let k = 0; k < 40; k++) await new Promise(r => requestAnimationFrame(r));
      const y = B.look.tabard.group.position.y;
      B.input.dodge = true; await new Promise(r => setTimeout(r, 200));
      return { mounted: B.look.mounted, riderY: Math.round(y * 100) / 100, simMounted: !!B.battle.hero.def.mount, dodgeTip: document.querySelector('.fh-ab-dodge .fh-dodge-tip')?.textContent || '' };
    });
    step('horse gone → dismount', down);
    await shot('08-dismounted');
    // win the fight (every foe falls) → results with the loot list
    await page.evaluate(() => { const b = window.gameEye.battle().battle; for (const s of b.soldiers) if (s.side === 1 && s.alive) b.damage(s.i, 9999, 'melee', b.hero.i); });
    await mode('results'); await page.waitForTimeout(900);
    step('loot', await page.evaluate(() => ({ items: [...document.querySelectorAll('.fh-res .fh-items li')].map(li => li.textContent.trim().slice(0, 80)), icons: document.querySelectorAll('.fh-res .fh-items .fh-ico').length, silver: document.querySelector('.fh-loot-silver')?.textContent.trim() })));
    await shot('09-results-loot');
    // wear it now → the camp's gear tab, the 3D captain wearing it
    await click('[data-act=gear]'); await page.waitForTimeout(600);
    // make sure there is a chest piece to wear (the loot roll is random): roll Oathwild loot until one comes up
    await page.evaluate(() => { const a = window.gameEye.app; let r = 7; const rng = () => { r = (r * 16807) % 2147483647; return r / 2147483647; }; for (let k = 0; k < 60; k++) { const it = a.R.rollLoot(rng, 2, ['road_thug'], 1)[0]; if (it && it.slot === 'chest') { a.company.spoils.push(it); break; } } window.gameEye.app.screens.campWin('gear'); });
    await page.waitForTimeout(500); await closeWins(); await click('[data-act=gear]'); await page.waitForTimeout(600);
    const worn = await page.evaluate(async () => { const btns = [...document.querySelectorAll('[data-wear]:not([disabled])')]; const all = [];
      for (const b of btns) { b.click(); await new Promise(r => setTimeout(r, 300)); } void all;
      const btn = null; void btn; const c = window.gameEye.app.company; return Object.fromEntries(Object.entries(c.hero.gear || {}).map(([k, v]) => [k, v.name])); });
    step('worn', worn);
    await page.waitForTimeout(6000); await shot('10-gear-worn');
    await closeWins();
    await click('[data-act=go]'); await mode('map'); await page.waitForTimeout(1500); await closeWins();
    // camp: set up, the camp window, rest until the wounded are fit
    await page.evaluate(() => { const c = window.gameEye.app.company; for (const s of Object.values(c.roster)) s.wounded = Math.floor(s.n / 2); });
    await click('[data-act=camp]'); await page.waitForTimeout(700); await shot('11-camp-rest');
    await click('.uk-tab[data-tab=troops]'); await page.waitForTimeout(400); await shot('12-camp-troops');
    await click('.uk-tab[data-tab=gear]'); await page.waitForTimeout(4000); await shot('13-camp-gear');
    await click('.uk-tab[data-tab=rest]'); await page.waitForTimeout(300);
    const w0 = await page.evaluate(() => Object.values(window.gameEye.app.company.roster).reduce((a, s) => a + s.wounded, 0));
    const h0 = await page.evaluate(() => window.gameEye.app.world.day * 24 + window.gameEye.app.world.hour);
    await click('[data-rest="8"]'); await page.waitForTimeout(5000);
    const w1 = await page.evaluate(() => Object.values(window.gameEye.app.company.roster).reduce((a, s) => a + s.wounded, 0));
    const h1 = await page.evaluate(() => window.gameEye.app.world.day * 24 + window.gameEye.app.world.hour);
    step('camp rest', { wounded: [w0, w1], hours: Math.round((h1 - h0) * 10) / 10, line: await page.evaluate(() => window.gameEye.app.campState()) });
    await shot('14-camp-map');
    await click('[data-act=camp]'); await page.waitForTimeout(300); await closeWins();
    // the next battle: the hired + trained troops take the field, the captain wears the spoil
    await page.evaluate(() => { const a = window.gameEye.app; a.breakCamp(); for (const s of Object.values(a.company.roster)) s.wounded = 0; const p = a.world.parties[1] || a.world.parties[0]; a.meet(p.id, false); });
    await page.waitForTimeout(500); await click('[data-act=fight]'); await mode('battle'); await page.waitForTimeout(2500);
    step('next battle', await page.evaluate(async () => { const B = window.gameEye.battle(), a = window.gameEye.app; const { tabardGear } = await import('./js/sim/gear.js'); const want = tabardGear(a.R.rules, a.company); return { field: B.F.field, wearing: Object.keys(a.company.hero.gear || {}), tabardPieces: want, onHero: want.filter(id => (B.look.tabard.worn ? Object.values(B.look.tabard.worn).includes(id) : false)) }; }));
    await shot('15-next-battle');
    await page.evaluate(() => window.gameEye.battle().leave()); await mode('results');
    rec.errors = errors; report.push(rec);
    console.log(d.name, 'errors', errors.length, errors.slice(0, 5));
    await ctx.close();
  }
} finally { await b.close(); }
writeFileSync(path('check-f1.json'), JSON.stringify(report, null, 1));
