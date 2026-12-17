// R4 squads as pictures (owner 2026-12-16: "fights with 12 enemies … specific attack patterns and behaviors"). Desktop +
// phone, in the real play screen: a squad marching in in its shape, the officer's banner + bar, a 12-foe fight, the KO
// count, a volley being aimed (the lanes on the ground), and a co-op fight of 16 with four heroes. Fails on any console
// error. Pictures in tests/shots/<out>/ (git-ignored).
//   node prototypes/wyrmroad/tests/squad-shots.mjs [desktop|phone|both] [--base http://localhost:8401] [--out r3-r4]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../tools/botrun.mjs';
import { newHero, freshSave, SAVE_KEY } from '../js/save.js';
import { chapterGear } from '../js/sim/items.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const pick = args.find(a => ['desktop', 'phone', 'both'].includes(a)) || 'both';
const views = pick === 'both' ? ['desktop', 'phone'] : [pick];
const BASE = (arg('--base') || 'http://localhost:8401').replace(/\/$/, '');
const OUT = join(HERE, 'shots', arg('--out') || 'r3-r4'); mkdirSync(OUT, { recursive: true });
const data = loadData();

function makeSave() {
  const s = freshSave();
  const mk = (name, cls) => { const h = newHero(data, { name, cls }); h.level = 7; h.xp = data.classes.levels[6]; h.story.done = ['millbrook', 'thornwood', 'saltmere']; h.story.reached = 3; h.gear = chapterGear(data.items, cls, 2, 'rare'); return h; };
  s.heroes.push(mk('Brannock', 'vanguard'), mk('Odile', 'arcanist'), mk('Corra', 'duelist'), mk('Hollis', 'warden'));
  s.lastHero = s.heroes[0].id; s.playedAt = 1;
  return s;
}

const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const view of views) {
  const phone = view === 'phone';
  const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 780 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${view} page: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)/.test(m.text())) errors.push(`${view} console: ${m.text().slice(0, 300)}`); });
  let n = 0;
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); const f = join(OUT, `${view}-${String(++n).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f); };
  const save = makeSave();
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('squadShots')) { localStorage.clear(); localStorage.setItem(k, v); sessionStorage.setItem('squadShots', '1'); } }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto(`${BASE}/prototypes/wyrmroad/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  /** Into a chapter's first fight (n heroes: the rest are bots beside the first), the street cleared for the shot. */
  const inPlay = async (chapter, nHeroes = 1) => {
    await page.evaluate(async ([ch, k]) => {
      const app = window.gameEye.app, { soloParty, COLORS } = await import('./js/ui/party.js');
      const hs = app.save.heroes; for (const h of hs) h.story.done = [...new Set([...h.story.done, ch])];
      const party = soloParty(hs[0]);
      for (let i = 1; i < k; i++) party.push({ pid: 'p' + (i + 1), device: 'bot', heroId: null, color: COLORS[i], bot: hs[i] });
      app.party = party; app.go('play', { chapter: ch, party, leadId: hs[0].id });
    }, [chapter, nHeroes]);
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().phase, null, { timeout: 90000 });
    await page.waitForFunction(() => { const c = document.querySelector('.wr-stage-cover'); return c && c.hidden; }, null, { timeout: 180000 });
    await page.waitForTimeout(2000);
    if ((await page.evaluate(() => window.gameEye.state().view)) !== 'ready') errors.push(`${view}: the 3D view did not load`);
  };
  /** Lock the screen where the heroes stand and bring squads on (each { officer?, troops, from, form }). */
  // (through the stage, inside a step — so the officer's banner and the HUD see the squad's events as in play)
  const squads = (list, o = {}) => page.evaluate(async ([L, O]) => {
    const G = window.gameEye.app.session.G;
    if (!O.keep) { G.foes = G.foes.filter(f => f.team === 0); G.phase = 'fight'; G.sqList = []; G.waveI = 0; G.secI = Math.min(G.secI, G.ch.sections.length - 2); G.camX = G.ch.sections[G.secI].at; }
    G.T = { ...G.T, squadNext: 99 }; G.waveTime = 99; G.sqList = [...(G.sqList || []).slice(0, G.waveI), ...L]; G.waveI = Math.min(G.waveI, G.sqList.length - L.length);
    G.heroes.forEach((h, i) => { if (!O.keep) { h.x = G.camX - 1.5 - i * 0.8; h.z = [0.4, -0.8, 1.4, -1.8][i]; h.dir = 1; } if (O.bots) h.ctrl = 'bot'; if (O.tough) h.max = h.hp = 1e6; });
    if (O.tough) { let k = 0; const t = setInterval(() => { for (const f of G.foes) if (f.team === 1 && !f.toughened) { f.toughened = true; f.max = f.hp = Math.max(f.hp, 400); } if (++k > 40) clearInterval(t); }, 50); }
  }, [list, o]);
  const set = (fn, a = null) => page.evaluate(fn, a);
  const rook = { officer: { kind: 'thug', name: 'Brask the Lamp-Breaker', title: 'Rook Gang heavy' }, troops: { footpad: 5, knifer: 1, thug: 1 }, from: 'r', form: 'wedge' };
  const rook2 = { officer: { kind: 'bruiser', name: 'Rafe', title: 'Rook Gang sergeant' }, troops: { footpad: 4, thug: 1 }, from: 'l', form: 'box' };
  const guards = { officer: { kind: 'guard', name: 'Sergeant Pell', title: 'Lantern Order dock watch' }, troops: { guard: 3, acolyte: 4 }, from: 'r', form: 'line' };
  const bows = { troops: { crossbow: 3, archer: 1 }, from: 'l', form: 'column' };

  // 1. a squad marching in, in its shape, its officer announced (banner) with his own bar
  await inPlay('thornwood');
  await squads([rook]);
  await shot('squad-marching-in-officer-banner', 1300);
  await shot('squad-in-shape-officer-bar', 900);
  // 2. a twelve-foe fight (two squads, the hero fighting, the KO count running)
  await squads([rook2], { keep: true, bots: true, tough: true });
  await set(() => { window.gameEye.app.session.G.heroes[0].kills = 37; });
  await shot('twelve-foe-fight-ko-count', 3500);
  await shot('twelve-foe-fight-ring', 1800);
  // 3. a shield line + a column of crossbows; the volley aimed (lanes glowing on the ground)
  await inPlay('saltmere');
  await squads([guards, bows], { tough: true });
  await page.waitForTimeout(4200);
  await set(() => { const G = window.gameEye.app.session.G; G.volleyAt = G.t + 0.05; });
  await shot('volley-tell', 650);
  // 4. the officer falls: his squad breaks, the fodder run
  await set(async () => { const { deal } = await import('./js/sim/brawl.js'); const G = window.gameEye.app.session.G; const o = G.foes.find(f => f.officer && f.state !== 'dead'); if (o) deal(G, G.heroes[0], o, { dmg: 1, guardBreak: true, pierce: true }, { pw: 1e7 }); });
  await shot('officer-defeated-squad-breaks', 1200);
  // 5. co-op: four heroes against sixteen
  {
    await inPlay('saltmere', 4);
    await squads([rook, guards], { bots: true, tough: true });
    await shot('coop-four-heroes-sixteen-foes', 4200);
    const count = await set(() => window.gameEye.app.session.G.foes.filter(f => f.team === 1 && f.state !== 'dead').length);
    console.log(view, 'co-op foes on the street:', count);
  }
  const wide = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
  if (wide) errors.push(`${view}: the page scrolls sideways`);
  await ctx.close();
}
await b.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('no console errors');
