// R7 as pictures (owner 2026-12-16: "Choices could effect outcome or grant benefits for trade off" · "Add more to the
// story utilizing our new biome assets and other kits"). Desktop + phone, the real screens: every choice card (closing
// scenes and choices in the street), a gain / cost in the HUD and in the Bag, both new chapters mid-fight and at their
// bosses, the Act I map with the new places, and a later scene changed by a spare. Fails on any console error.
// Pictures in tests/shots/<out>/ (git-ignored).
//   node prototypes/wyrmroad/tests/r7-shots.mjs [desktop|phone|both] [--base http://localhost:8401] [--out r3-r7] [--part cards,spots,streets,map,bag,later]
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
const OUT = join(HERE, 'shots', arg('--out') || 'r3-r7'); mkdirSync(OUT, { recursive: true });
const PARTS = (arg('--part') || 'cards,spots,streets,map,bag,later').split(',');
const data = loadData();

function makeSave() {
  const s = freshSave();
  const mk = (name, cls, lv, tier) => { const h = newHero(data, { name, cls }); h.level = lv; h.xp = data.classes.levels[lv - 1]; h.gold = 400; h.gear = chapterGear(data.items, cls, tier, 'rare'); return h; };
  const a = mk('Brannock', 'vanguard', 8, 3), b = mk('Odile', 'arcanist', 8, 3);
  a.story.done = ['millbrook', 'thornwood', 'fenmere', 'saltmere', 'greyspire'];
  a.story.flags = { grell_fate: 'spare', millbrook_purse: 'take', maud_fate: 'spare', thorn_mark: 'take', fenmere_ferry: 'fight', vessa_fate: 'spare' };
  a.story.got = ['millbrook_purse:take'];
  b.story.done = [...a.story.done]; b.story.flags = { grell_fate: 'finish', millbrook_purse: 'leave', maud_fate: 'finish', vessa_fate: 'finish' };
  s.heroes.push(a, b); s.lastHero = a.id; s.playedAt = 1;
  return s;
}

const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const view of views) {
  const phone = view === 'phone';
  const ctx = await b.newContext({ viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${view} page: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)/.test(m.text())) errors.push(`${view} console: ${m.text().slice(0, 300)}`); });
  let n = 0;
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); const f = join(OUT, `${view}-${String(++n).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f); };
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('r7Shots')) { localStorage.clear(); localStorage.setItem(k, v); sessionStorage.setItem('r7Shots', '1'); } }, [SAVE_KEY, JSON.stringify(makeSave())]);
  await page.goto(`${BASE}/prototypes/wyrmroad/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  const ev = (fn, a = null) => page.evaluate(fn, a);
  const waitCard = () => page.waitForSelector('.wr-cx .wr-cx-opt', { timeout: 30000 });
  const pickCard = async id => { await page.click(`.wr-cx [data-pick="${id}"]`); await page.waitForTimeout(300); };

  /** A closing scene, played on its street; Skip goes to the next question (never past it). */
  async function scene(sceneId, chapter, answers, hero = 0) {
    await ev(([s, c, h]) => { const app = window.gameEye.app; app.save.lastHero = app.save.heroes[h].id; app.go('story', { scene: s, chapter: c, heroId: app.save.heroes[h].id, then: () => app.go('map', {}) }); }, [sceneId, chapter, hero]);
    await page.waitForSelector('.wr-story'); await page.waitForTimeout(2500);
    for (const [cid, pick] of answers) {
      await page.click('[data-act="skip"]'); await waitCard();
      await shot(`card-${cid}`, 1800);
      await pickCard(pick);
    }
  }
  async function inPlay(chapter, section = 0, k = 1) {
    await ev(async ([ch, sec, kk]) => {
      const app = window.gameEye.app, { soloParty, COLORS } = await import('./js/ui/party.js');
      const hs = app.save.heroes, party = soloParty(hs[0]);
      for (let i = 1; i < kk; i++) party.push({ pid: 'p' + (i + 1), device: 'bot', heroId: null, color: COLORS[i], bot: hs[i] });
      app.party = party; app.go('play', { chapter: ch, party, leadId: hs[0].id, section: sec });
    }, [chapter, section, k]);
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().phase, null, { timeout: 90000 });
    await page.waitForFunction(() => { const c = document.querySelector('.wr-stage-cover'); return c && c.hidden; }, null, { timeout: 180000 });
    await page.waitForTimeout(1500);
  }
  /** Walk the lead hero to the spot and press Spell/Action (E) — the card opens as in play. */
  async function useSpot(choice) {
    await ev(c => { const G = window.gameEye.app.session.G, p = G.props.find(x => x.type === 'spot' && x.choice === c); const h = G.heroes[0]; h.x = h.px = p.x - 0.6; h.z = h.pz = p.z; h.dir = 1; }, choice);
    await page.waitForTimeout(500);
    await page.keyboard.press('KeyE');
    await waitCard();
  }
  /** Everyone to the stop of the section they started in (its fight starts). */
  const toStop = () => ev(() => { const G = window.gameEye.app.session.G, at = G.ch.sections[G.secI].at; G.camX = at - 3; for (const h of G.heroes) { h.x = h.px = at - 1.2; } });
  /** Let the bots fight a while (tough heroes), for a mid-fight picture. */
  async function fight(sec) {
    await ev(() => { const G = window.gameEye.app.session.G; for (const h of G.heroes) { h.ctrl = 'bot'; h.max = h.hp = 1e6; } });
    await page.waitForTimeout(sec * 1000);
  }

  if (PARTS.includes('cards')) {
    await scene('ch1_outro', 'millbrook', [['grell_fate', 'spare'], ['millbrook_purse', 'take']]);
    await scene('ch2_outro', 'thornwood', [['maud_fate', 'spare'], ['thorn_mark', 'take']]);
    await scene('ch3_outro', 'saltmere', [['vessa_fate', 'spare']]);
    await scene('hp_outro', 'highpass', [['caravan', 'ropes']]);
    await scene('br_outro', 'brokenreach', [['marrow_fate', 'spare']]);
    await scene('kw_outro', 'kingsway', [['orsolya_fate', 'finish']]);
    await scene('kiln_outro', 'kiln', [['sabel_fate', 'spare']]);
    await shot('after-sabel-the-road-choice', 1500);
  }
  if (PARTS.includes('spots') || PARTS.includes('streets')) {
    // Fenmere Crossing: the street, a fight, the ferry's choice, the boss (Maud's wolves beside you: she was spared)
    await inPlay('fenmere', 0);
    await shot('fenmere-street', 800);
    await fight(9); await shot('fenmere-mid-fight', 200);
    await inPlay('fenmere', 2);
    await toStop();
    await page.waitForFunction(() => window.gameEye.app.session.G.waitSpot, null, { timeout: 30000 }).catch(() => {});
    await shot('fenmere-ferry-hint', 1200);
    await useSpot('fenmere_ferry'); await shot('card-fenmere_ferry', 1500);
    await pickCard('pay'); await shot('fenmere-paid-toast-gold', 700);
    await inPlay('fenmere', 4);
    await toStop();
    await page.waitForSelector('.wr-bscene', { timeout: 30000 }).catch(() => {});
    for (let i = 0; i < 3; i++) { await page.click('.wr-bscene [data-bs="next"]').catch(() => {}); await page.waitForTimeout(250); await page.click('.wr-bscene [data-bs="next"]').catch(() => {}); await page.waitForTimeout(400); }
    await shot('fenmere-boss-scene-maud-arrives', 900);
    await ev(() => window.gameEye.app.bossScene?.skip());
    await shot('fenmere-boss-hobb-walks-in', 2600);
    await fight(8); await shot('fenmere-boss-hobb-and-wolves', 200);
    // The High Pass: the street, a fight, Brother Halloran
    await inPlay('highpass', 0, 2);
    await shot('highpass-street', 800);
    await fight(9); await shot('highpass-mid-fight', 200);
    await inPlay('highpass', 4, 2);
    await toStop();
    await page.waitForSelector('.wr-bscene', { timeout: 30000 }).catch(() => {});
    await shot('highpass-boss-scene', 1200);
    await ev(() => window.gameEye.app.bossScene?.skip());
    await shot('highpass-boss-halloran-walks-in', 2600);
    await fight(8); await shot('highpass-boss-halloran', 200);
    // the Blood Bell on the Kingsway (a hero's own choice, "Not now" allowed) and Grell at his boat in Rookhaven
    await ev(() => { const h = window.gameEye.app.save.heroes[0]; h.level = 12; h.xp = 0; });
    await inPlay('kingsway', 1);   // (after the first fight: the bell stands on the road before the second)
    await ev(() => { const G = window.gameEye.app.session.G, p = G.props.find(x => x.choice === 'blood_bell'); G.camX = p.x; for (const h of G.heroes) { h.x = h.px = p.x - 2.5; } });
    await shot('kingsway-blood-bell-shrine', 1200);
    await useSpot('blood_bell'); await shot('card-blood_bell', 1500);
    await pickCard('ring'); await shot('kingsway-bell-rung-hud', 700);
    await inPlay('rookhaven', data.chapters.chapters.find(c => c.id === 'rookhaven').sections.findIndex(s => s.spot));
    await toStop();
    await page.waitForFunction(() => window.gameEye.app.session.G.waitSpot, null, { timeout: 30000 }).catch(() => {});
    await shot('rookhaven-grell-at-his-boat', 1500);
    await useSpot('grell_chase'); await shot('card-grell_chase', 1500);
    await pickCard('chase'); await fight(6); await shot('rookhaven-the-chase', 200);
  }
  if (PARTS.includes('later')) {
    // a later scene changed by a spare: Grell at Saltmere remembers the mill bridge; Vessa at Wraithlight
    await scene('ch3_intro', 'saltmere', []);
    await shot('later-saltmere-grell-remembers', 1500);
    await scene('ch3_intro', 'saltmere', [], 1);
    await shot('later-saltmere-grell-grudge', 1500);
  }
  if (PARTS.includes('map')) {
    await ev(() => { const app = window.gameEye.app; app.go('map', { heroId: app.save.heroes[0].id, act: 1 }); });
    await page.waitForSelector('.wr-map-hit'); await page.click('[data-ch="greyspire"]');
    await shot('map-act1-greyspire-your-choices', 2000);
    await page.click('[data-ch="highpass"]'); await shot('map-act1-highpass-new', 1500);
    await page.click('[data-ch="fenmere"]'); await shot('map-act1-fenmere-new', 1500);
  }
  if (PARTS.includes('bag')) {
    await ev(() => { const app = window.gameEye.app; app.go('map', { heroId: app.save.heroes[0].id, act: 1 }); });
    await page.waitForSelector('[data-act="bag"]'); await page.click('[data-act="bag"]');
    await page.waitForSelector('.wr-sheetstats .wr-boons', { timeout: 15000 }).catch(() => errors.push(`${view}: no boons listed in the Bag`));
    await ev(() => document.querySelector('.wr-sheetstats .wr-boons')?.scrollIntoView({ block: 'center' }));
    await shot('bag-numbers-with-choices', 2500);
  }
  await ctx.close();
}
await b.close();
if (errors.length) { console.log('ERRORS'); for (const e of errors) console.log(' ', e); process.exitCode = 1; } else console.log('0 console errors');
