// R8 as pictures (owner 2026-12-16: "Add more to the story utilizing our new biome assets and other kits" · "Choices
// could effect outcome or grant benefits for trade off" · "Expand the whole game"). Desktop + phone, the real screens:
// Glowroot Hollow and Gallows Moor (street, mid-fight, boss scene, boss), the glowcap's card, each side path's entry on
// the map, a fight, its mini-boss and the reward pick, and the three act maps. Fails on any console error.
// Pictures in tests/shots/<out>/ (git-ignored).
//   node prototypes/wyrmroad/tests/r8-shots.mjs [desktop|phone|both] [--base http://localhost:8401] [--out r3-r8] [--part chapters,sides,maps]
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
const pickV = args.find(a => ['desktop', 'phone', 'both'].includes(a)) || 'both';
const views = pickV === 'both' ? ['desktop', 'phone'] : [pickV];
const BASE = (arg('--base') || 'http://localhost:8401').replace(/\/$/, '');
const OUT = join(HERE, 'shots', arg('--out') || 'r3-r8'); mkdirSync(OUT, { recursive: true });
const PARTS = (arg('--part') || 'chapters,sides,maps').split(',');
const ONLY = arg('--only') ? arg('--only').split(',') : null;
const data = loadData();
const ACT1 = data.acts.routes.act1;

function makeSave() {
  const s = freshSave();
  const mk = (name, cls, lv, tier) => { const h = newHero(data, { name, cls }); h.level = lv; h.xp = data.classes.levels[lv - 1]; h.gold = 600; h.gear = chapterGear(data.items, cls, tier, 'rare'); return h; };
  const a = mk('Brannock', 'vanguard', 14, 7), b = mk('Odile', 'arcanist', 13, 6);
  a.story.done = [...ACT1, 'brokenreach', 'underway']; a.story.choices = { act1: 'free' }; a.story.ending = 'free';
  a.story.flags = { grell_fate: 'spare', maud_fate: 'spare', blood_bell: 'ring' };
  b.story.done = [...ACT1, 'kingsway']; b.story.choices = { act1: 'hold' }; b.story.ending = 'hold';
  s.heroes.push(a, b); s.lastHero = a.id; s.playedAt = 1;
  return s;
}

const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const view of views) {
  const phone = view === 'phone';
  const ctx = await br.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${view} page: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)/.test(m.text())) errors.push(`${view} console: ${m.text().slice(0, 300)}`); });
  let n = 0;
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); const f = join(OUT, `${view}-${String(++n).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f); };
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('r8Shots')) { localStorage.clear(); localStorage.setItem(k, v); sessionStorage.setItem('r8Shots', '1'); } }, [SAVE_KEY, JSON.stringify(makeSave())]);
  await page.goto(`${BASE}/prototypes/wyrmroad/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  const ev = (fn, a = null) => page.evaluate(fn, a);
  const waitCard = () => page.waitForSelector('.wr-cx .wr-cx-opt', { timeout: 30000 });

  async function inPlay(chapter, section = 0, k = 1, hero = 0) {
    await ev(async ([ch, sec, kk, hi]) => {
      const app = window.gameEye.app, { soloParty, COLORS } = await import('./js/ui/party.js');
      const hs = app.save.heroes, lead = hs[hi], party = soloParty(lead);
      for (let i = 1; i < kk; i++) party.push({ pid: 'p' + (i + 1), device: 'bot', heroId: null, color: COLORS[i], bot: hs[(hi + i) % hs.length] });
      app.party = party; app.save.lastHero = lead.id; app.go('play', { chapter: ch, party, leadId: lead.id, section: sec });
    }, [chapter, section, k, hero]);
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().phase, null, { timeout: 90000 });
    await page.waitForFunction(() => { const c = document.querySelector('.wr-stage-cover'); return c && c.hidden; }, null, { timeout: 180000 });
    await page.waitForTimeout(1500);
  }
  async function useSpot(choice) {
    await ev(c => { const G = window.gameEye.app.session.G, p = G.props.find(x => x.type === 'spot' && x.choice === c); G.camX = p.x - 2; const h = G.heroes[0]; h.x = h.px = p.x - 0.6; h.z = h.pz = p.z; h.dir = 1; }, choice);
    await page.waitForTimeout(700);
    await page.keyboard.press('KeyE');
    await waitCard();
  }
  const toStop = () => ev(() => { const G = window.gameEye.app.session.G, at = G.ch.sections[G.secI].at; G.camX = at - 3; for (const h of G.heroes) { h.x = h.px = at - 1.2; } });
  async function fight(sec) {
    await ev(() => { const G = window.gameEye.app.session.G; for (const h of G.heroes) { h.ctrl = 'bot'; h.max = h.hp = 1e6; } });
    await page.waitForTimeout(sec * 1000);
  }
  async function bossFight(id, withScene = true) {
    const ch = data.chapters.chapters.find(c => c.id === id), k = ch.sections.findIndex(s => s.boss);
    await inPlay(id, k, 1);
    await toStop();
    if (withScene) {
      await page.waitForSelector('.wr-bscene', { timeout: 30000 }).catch(() => {});
      await shot(`${id}-boss-scene`, 1400);
      await ev(() => window.gameEye.app.bossScene?.skip());
    }
    await shot(`${id}-boss-walks-in`, 2600);
    await fight(8); await shot(`${id}-boss-fight`, 200);
  }

  if (PARTS.includes('chapters')) {
    // Glowroot Hollow: the street, a fight, Old Pim's glowcap, the Rootmother
    await inPlay('glowroot', 0);
    await shot('glowroot-street', 1500);
    await fight(9); await shot('glowroot-mid-fight', 200);
    await inPlay('glowroot', 1);
    await useSpot('glowcap'); await shot('card-glowcap', 1500);
    await page.click('.wr-cx [data-pick="eat"]'); await shot('glowroot-glowcap-eaten-toast', 700);
    await bossFight('glowroot');
    // Gallows Moor (the hold-road hero): the street, a fight, Sir Aubel and his hounds
    await inPlay('gallows', 0, 1, 1);
    await shot('gallows-street', 1500);
    await fight(9); await shot('gallows-mid-fight', 200);
    const gk = data.chapters.chapters.find(c => c.id === 'gallows').sections.findIndex(s => s.boss);
    await inPlay('gallows', gk, 1, 1); await toStop();
    await page.waitForSelector('.wr-bscene', { timeout: 30000 }).catch(() => {});
    await shot('gallows-boss-scene', 1400);
    await ev(() => window.gameEye.app.bossScene?.skip());
    await shot('gallows-boss-walks-in', 2600);
    await fight(8); await shot('gallows-boss-fight', 200);
  }
  if (PARTS.includes('sides')) {
    // each side path: its fingerpost on its act's map, a fight, the mini-boss, the reward picked at the end
    const SIDES = { tidecaves: [1, 0], bonefields: [1, 0], petrified: [2, 0], frostwood: [3, 0] };
    for (const [id, [act, hero]] of Object.entries(SIDES)) {
      if (ONLY && !ONLY.includes(id)) continue;
      if (id === 'frostwood') await ev(() => { const h = window.gameEye.app.save.heroes[0]; h.story.done.push('glowroot', 'bellwater', 'ashfall'); h.story.choices.act2 = 'seal'; h.level = 17; });
      await ev(([a, hi]) => { const app = window.gameEye.app; app.party = null; app.go('map', { heroId: app.save.heroes[hi].id, act: a }); }, [act, hero]);
      await page.waitForSelector(`[data-ch="${id}"]`, { timeout: 20000 });
      await page.click(`[data-ch="${id}"]`);
      await shot(`side-${id}-on-the-map`, 1800);
      await inPlay(id, 0, 1, hero);
      await shot(`side-${id}-street`, 1200);
      await fight(8); await shot(`side-${id}-fight`, 200);
      await bossFight(id, false);
      // the end: the reward chooser on the results screen
      await ev(() => window.gameEye.test.win());
      await page.waitForSelector('.rw-overlay .rw-pick', { timeout: 60000 });
      // (clicked from the page: Playwright's own click scrolls the card's hidden overflow to reach a corner label)
      await ev(() => document.querySelector('.rw-overlay .rw-skip')?.click());
      await shot(`side-${id}-reward-pick`, 1500);
      await ev(() => document.querySelectorAll('.rw-overlay .rw-pick')[1]?.click()); await shot(`side-${id}-reward-picked`, 500);
      await ev(() => document.querySelector('.rw-overlay .rw-btn')?.click()); await shot(`side-${id}-results`, 1200);
    }
  }
  if (PARTS.includes('maps')) {
    for (const [act, hero, sel] of [[1, 0, 'tidecaves'], [2, 0, 'glowroot'], [2, 1, 'gallows'], [3, 0, 'frostwood']]) {
      await ev(([a, hi]) => { const app = window.gameEye.app; app.party = null; app.go('map', { heroId: app.save.heroes[hi].id, act: a }); }, [act, hero]);
      await page.waitForSelector('.wr-map-hit', { timeout: 20000 });
      await page.click(`[data-ch="${sel}"]`).catch(() => {});
      await shot(`map-act${act}-${sel}`, 1800);
    }
  }
  await ctx.close();
}
await br.close();
if (errors.length) { console.log('ERRORS'); for (const e of errors) console.log(' ', e); process.exitCode = 1; } else console.log('0 console errors');
