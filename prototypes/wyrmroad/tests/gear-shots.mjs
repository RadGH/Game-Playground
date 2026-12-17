// The gear screens and the gear in play, as pictures (R3, owner 2026-12-16: four slots; items that change the spell
// or Defend). Desktop + phone: the bag with its four slots, the filter chips, a picked item beside the worn one, the
// Peddler, the creator's Class tab, a hero blocking with a ward focus and with a buckler, and a charm's spell in play.
// Fails on any console error. Pictures in tests/shots/<out>/ (git-ignored).
//   node prototypes/wyrmroad/tests/gear-shots.mjs [desktop|phone|both] [--base http://localhost:8401] [--out r3-r3]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadData } from '../tools/botrun.mjs';
import { newHero, freshSave, SAVE_KEY } from '../js/save.js';
import { rollItem } from '../js/sim/items.js';
import { rng } from '../js/sim/rng.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const arg = k => (args.includes(k) ? args[args.indexOf(k) + 1] : null);
const views = (args.find(a => ['desktop', 'phone', 'both'].includes(a)) || 'both') === 'both' ? ['desktop', 'phone'] : [args.find(a => ['desktop', 'phone'].includes(a))];
const BASE = (arg('--base') || 'http://localhost:8401').replace(/\/$/, '');
const OUT = join(HERE, 'shots', arg('--out') || 'r3-r3'); mkdirSync(OUT, { recursive: true });
const data = loadData();

/** A save: four heroes of level 9 with a bag of every kind. */
function makeSave() {
  const s = freshSave(), rand = rng(11);
  const it = (base, rarity = 'rare') => rollItem(data.items, { chapter: 4, base, rand, minRarity: rarity, uid: 'g_' + base + '_' + rarity });
  const mk = (name, cls, gear) => { const h = newHero(data, { name, cls }); h.level = 9; h.xp = data.classes.levels[8]; h.gold = 640; h.story.done = ['millbrook', 'thornwood', 'saltmere', 'greyspire']; h.story.reached = 4; Object.assign(h.gear, gear); return h; };
  const v = mk('Brannock', 'vanguard', { armour: it('lantern_iron_vanguard_armour'), weapon: it('lantern_iron_vanguard_weapon', 'fine'), offhand: it('lantern_iron_vanguard_offhand', 'fine'), trinket: it('trinket_whirlwind_charm', 'fine') });
  v.bag = [it('wyrmscale_vanguard_armour', 'storied'), it('tidewrack_vanguard_shield'), it('crownfire_vanguard_shield', 'fine'), it('trinket_wide_bell'), it('trinket_cinder_bead', 'fine'), it('trinket_ironbark_charm', 'storied'), it('wyrmscale_vanguard_weapon'), it('trinket_wyrm_tooth_charm', 'fine'), it('wyrmscale_vanguard_offhand', 'common'), it('trinket_frost_lens', 'fine'), it('trinket_echo_stone', 'rare'), it('tidewrack_duelist_armour', 'fine')];
  const a = mk('Odile', 'arcanist', { armour: it('wyrmscale_arcanist_armour'), weapon: it('wyrmscale_arcanist_weapon'), offhand: it('crownfire_arcanist_ward'), trinket: it('trinket_star_lens', 'fine') });
  const d = mk('Corra', 'duelist', { armour: it('wyrmscale_duelist_armour'), weapon: it('wyrmscale_duelist_weapon'), offhand: it('crownfire_duelist_buckler'), trinket: it('trinket_fan_of_knives', 'fine') });
  const w = mk('Hollis', 'warden', { armour: it('wyrmscale_warden_armour'), weapon: it('wyrmscale_warden_weapon'), offhand: it('crownfire_warden_censer'), trinket: it('trinket_echo_stone') });
  s.heroes.push(v, a, d, w); s.lastHero = v.id; s.playedAt = 1;
  return s;
}

const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const errors = [];
for (const view of views) {
  const phone = view === 'phone';
  const ctx = await b.newContext({ viewport: phone ? (args.includes('--small') ? { width: 360, height: 640 } : { width: 390, height: 780 }) : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(`${view} page: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)/.test(m.text())) errors.push(`${view} console: ${m.text().slice(0, 300)}`); });
  let n = 0;
  const shot = async (name, wait = 600) => { await page.waitForTimeout(wait); const f = join(OUT, `${view}-${String(++n).padStart(2, '0')}-${name}.png`); await page.screenshot({ path: f }); console.log('shot', f); };
  const tap = sel => (phone ? page.locator(sel).first().tap() : page.locator(sel).first().click());
  const save = makeSave();
  // the save is in place before the page reads it (a page being left writes its own save on the way out)
  await ctx.addInitScript(([k, v]) => { if (!sessionStorage.getItem('gearShots')) { localStorage.clear(); localStorage.setItem(k, v); sessionStorage.setItem('gearShots', '1'); } }, [SAVE_KEY, JSON.stringify(save)]);
  await page.goto(`${BASE}/prototypes/wyrmroad/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
  const goMap = async id => { await page.evaluate(async hid => { const app = window.gameEye.app, { soloParty } = await import('./js/ui/party.js'); const h = app.save.heroes.find(x => x.id === hid); app.party = soloParty(h); app.go('map', { heroId: h.id }); }, id); await page.waitForFunction(() => window.gameEye.state().screen === 'map'); await page.waitForTimeout(1500); };
  await goMap(save.heroes[0].id);
  // the bag
  await tap('[data-act="bag"]'); await page.waitForSelector('.wr-gslot'); await shot('bag', 3500);
  // nothing runs off the side (a 360 × 640 phone too, with --small)
  const wide = await page.evaluate(() => [...document.querySelectorAll('.wr-inv *')].filter(el => el.getBoundingClientRect().right > innerWidth + 1 && !el.closest('.wr-fchips')).map(el => el.className || el.tagName).slice(0, 5));
  if (wide.length) errors.push(`${view}: the bag runs off the side: ${wide.join(', ')}`);
  await tap('[data-chip="offhand"]'); await tap('.wr-bag [data-uid]'); await shot('bag-offhand-compare', 1500);
  if (phone) { await page.locator('.wr-inv-detail').scrollIntoViewIfNeeded(); await shot('bag-offhand-compare-detail', 500); }
  await tap('[data-chip="trinket"]'); await tap('.wr-bag [data-uid]'); await shot('bag-trinket-charm', 1500);
  if (phone) { await page.locator('.wr-inv-detail').scrollIntoViewIfNeeded(); await shot('bag-trinket-detail', 500); }
  await tap('[data-slot="trinket"]'); await shot('bag-slot-trinket', 800);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // the Peddler
  await tap('.wr-map-foot [data-act="peddler"], [data-act="peddler"]'); await page.waitForSelector('.wr-shop'); await shot('peddler', 2500);
  await tap('.wr-shop [data-from="shop"]'); await shot('peddler-item', 1500);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  // the creator's Class tab
  await page.evaluate(() => window.gameEye.app.go('creator')); await page.waitForFunction(() => window.gameEye.state().screen === 'creator'); await shot('creator-class', 3000);
  await tap('[data-cls="arcanist"]'); await shot('creator-class-arcanist', 2500);
  // in play: each hero's off hand and spell (a quiet street, two foes in front)
  const inPlay = async (id, chapter = 'thornwood') => {
    await page.evaluate(async ([hid, ch]) => { const app = window.gameEye.app, { soloParty } = await import('./js/ui/party.js'); const h = app.save.heroes.find(x => x.id === hid); h.story.done = [...new Set([...h.story.done, ch])]; app.party = soloParty(h); app.go('play', { chapter: ch, party: app.party, leadId: h.id }); }, [id, chapter]);
    await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().phase, null, { timeout: 90000 });
    await page.waitForFunction(() => !document.querySelector('.wr-load-cover:not([hidden]), .wr-cover:not([hidden])'), null, { timeout: 90000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await page.evaluate(async () => { const { spawnFoe } = await import('./js/sim/brawl.js'); const G = window.gameEye.app.session.G; G.foes = G.foes.filter(f => f.team === 0); G.phase = 'fight'; const h = G.heroes[0]; h.x = G.camX + 1; h.z = 0.2; for (const [k, dx, dz] of [['thug', 2.2, 0], ['knifer', 3.4, 0.7]]) { const f = spawnFoe(G, k, h.x + dx, h.z + dz); f.state = 'idle'; f.hp = f.max = 900; f.ai.cd = Object.fromEntries(f.def.moves.map(m => [m.id, 99])); } h.dir = 1; });
    await page.waitForTimeout(2500);
    if ((await page.evaluate(() => window.gameEye.state().view)) !== 'ready') errors.push(`${view}: the 3D view did not load`);
  };
  const hold = async (key, ms) => { await page.keyboard.down(key); await page.waitForTimeout(ms); };
  const ids = save.heroes.map(h => h.id);
  if (!phone) {
    await inPlay(ids[1]); await hold('Space', 500); await shot('play-arcanist-ward-block', 100); await page.keyboard.up('Space');
    await page.keyboard.press('KeyE'); await shot('play-arcanist-star-lens', 900);
    await page.evaluate(() => window.gameEye.app.leaveChapter?.());
    await inPlay(ids[2]); await hold('Space', 500); await shot('play-duelist-buckler-block', 100); await page.keyboard.up('Space');
    await page.keyboard.press('KeyE'); await shot('play-duelist-fan-of-knives', 350);
    await page.evaluate(() => window.gameEye.app.leaveChapter?.());
    await inPlay(ids[0]); await page.keyboard.down('KeyE'); await shot('play-vanguard-whirlwind', 900); await page.keyboard.up('KeyE');
    await page.evaluate(() => window.gameEye.app.leaveChapter?.());
    await inPlay(ids[3]); await page.evaluate(() => { const h = window.gameEye.app.session.G.heroes[0]; h.hp = Math.round(h.max * 0.4); }); await page.keyboard.press('KeyE'); await shot('play-warden-censer-echo', 700);
  } else {
    await inPlay(ids[1]); await page.locator('.wr-tb-defend, [data-btn="defend"]').first().dispatchEvent('pointerdown').catch(() => {}); await shot('play-arcanist-ward', 500);
    await page.locator('.wr-tb-defend, [data-btn="defend"]').first().dispatchEvent('pointerup').catch(() => {});
    await page.locator('.wr-tb-spell, [data-btn="spell"]').first().tap().catch(() => {}); await shot('play-arcanist-star-lens', 900);
  }
  await ctx.close();
}
await b.close();
if (errors.length) { console.log('ERRORS\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('no console errors');
