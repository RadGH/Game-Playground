// Screens for tools/walk-screens.mjs (every screen, desktop + phone). Ported from tests/browser-screens.mjs.
// Town windows need the hero standing next to the townsperson (the sim checks), so walkTo() steps there with WASD
// (W = screen north) and gameEye.npc(id) opens the window exactly as walking up and pressing E does.
const ZONE = 'prototypes/rogueloot/data/zones/brightwater.json';
let markers = null;
async function walkTo(page, id) {
  if (!markers) markers = (await page.evaluate(async url => (await (await fetch(url)).json()).markers, '/' + ZONE));
  const m = markers.find(x => x.id === id); if (!m) throw new Error('no marker ' + id);
  let best = Infinity, stuck = 0, side = 0;
  for (let i = 0; i < 200; i++) {
    const me = await page.evaluate(() => gameEye.state().me);
    const dx = m.x - me.x, dz = m.z - me.z, d = Math.hypot(dx, dz); if (d < 2.5) break;
    if (d < best - 0.2) { best = d; stuck = 0; } else if (++stuck >= 3) {
      // blocked (a waypoint stone, a cart): step sideways round it, then carry on
      const k = Math.abs(dx) > Math.abs(dz) ? (side++ % 2 ? 'KeyW' : 'KeyS') : (side++ % 2 ? 'KeyA' : 'KeyD');
      await page.keyboard.down(k); await page.waitForTimeout(700); await page.keyboard.up(k); stuck = 0; best = Infinity; continue;
    }
    const keys = []; if (dz < -0.8) keys.push('KeyW'); if (dz > 0.8) keys.push('KeyS'); if (dx < -0.8) keys.push('KeyA'); if (dx > 0.8) keys.push('KeyD');
    for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(200); for (const k of keys) await page.keyboard.up(k);
  }
}
const town = id => ({
  name: 'town-' + id,
  open: async page => { await walkTo(page, id); await page.evaluate(n => gameEye.npc(n), id); await page.waitForSelector('.town-panel', { timeout: 8000 }); },
  close: async page => { await page.click('.town-panel [data-close]'); },
});
const viaMenu = (name, label, sel, closeSel = '[data-close]') => ({
  name,
  open: async page => { await page.click('.menu-btn'); await page.click(`.modal.menu button:has-text("${label}")`); await page.waitForSelector(sel, { timeout: 8000 }); },
  close: async page => { const b = await page.$(`${sel} ${closeSel}`); if (b) await b.click(); else await page.keyboard.press('Escape'); await page.waitForTimeout(200); for (const m of await page.$$('.modal:not(.town-ui)')) await m.evaluate(n => n.remove()); },
});

// The item-card and compare screens need things in the bag: a chest piece with an armour property (one merged
// "+N Armour" line), two magic rings with one already worn (Compare: Ring 1 / Ring 2), a quiver (Off hand only) and a
// sword (One-handed). Rolled with the game's own item rules, so the sim's checks accept them.
async function seedBag() {
  const { itemData, makeItem } = await import('./js/rules/items.js');
  const rd = f => fetch('data/' + f).then(r => r.json());
  const D = itemData({ bases: await rd('item-bases.json'), affixes: await rd('affixes.json'), rarity: await rd('rarity.json'), uniques: await rd('uniques.json'), legendaries: await rd('legendaries.json') });
  let seed = 7; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const k = 'rogueloot.heroes.v1', d = JSON.parse(localStorage.getItem(k)), h = d.list[0];
  const chest = makeItem(D, rng, 2, { base: 'padded_vest' in D.bases ? 'padded_vest' : Object.values(D.bases).find(b => b.slot === 'chest' && b.levelReq <= 1).id });
  const aff = D.prefixes.find(a => a.stat === 'armourFlat' && a.kinds.includes('chest')); if (aff) { chest.affixes = [{ id: aff.id, tier: aff.tiers[0].tier, v: aff.tiers[0].min }]; chest.rarity = 'magic'; }
  const ring = () => makeItem(D, rng, 2, { base: 'copper_ring', rarity: 'magic' });
  h.equip = { ...h.equip, ring1: ring() };
  h.bag = [{ ...chest, pos: { x: 0, y: 0 } }, { ...ring(), pos: { x: 2, y: 0 } }, { ...makeItem(D, rng, 2, { base: 'hip_quiver' }), pos: { x: 3, y: 0 } }, { ...makeItem(D, rng, 2, { base: 'footman_sword', rarity: 'magic' }), pos: { x: 4, y: 0 } }];
  localStorage.setItem(k, JSON.stringify(d));
}
// hover on a desktop, tap on a phone (a tap selects it and shows the card + the actions row)
const pointAt = async (page, ctx, sel) => { if (ctx.phone) await page.tap(sel); else await page.hover(sel); await page.waitForSelector('.sheet-ui .sh-detail.on'); };
const bagItem = n => `.sheet-ui .bag .item:nth-of-type(${n})`;
const sheetScreen = (name, open) => ({ name, open: async (p, ctx) => { await p.mouse.move(2, 2); if (!(await p.$('.sheet-ui:not([hidden]) .sheet-panel'))) await p.keyboard.press('KeyI'); await p.waitForSelector('.sheet-panel'); await open(p, ctx); }, close: async p => { await p.mouse.move(2, 2); await p.keyboard.press('KeyI'); await p.waitForTimeout(150); } });

export default {
  path: 'prototypes/rogueloot/',
  base: 'http://localhost:8581',
  ready: async page => { await page.waitForSelector('.create .nm, .hero', { timeout: 30000 }); },
  screens: [
    { name: 'title' },
    { name: 'town', open: async page => {
      if (await page.$('.create .nm')) { await page.fill('.create .nm', 'Walker'); await page.click('[data-class="fighter"]'); await page.click('[data-make]'); }
      await page.waitForSelector('.hero.on');
      await page.evaluate(seedBag); await page.reload(); await page.waitForSelector('.hero.on');
      await page.click('#solo');
      await page.waitForFunction(() => window.gameEye?.state().me?.bodyReady, null, { timeout: 40000 });
      for (const m of await page.$$('.modal.welcome [data-close]')) await m.click();
    } },
    { name: 'sheet', open: p => p.keyboard.press('KeyI'), close: p => p.keyboard.press('KeyI') },
    sheetScreen('item-card', (p, ctx) => pointAt(p, ctx, bagItem(1))),
    sheetScreen('item-quiver', (p, ctx) => pointAt(p, ctx, bagItem(3))),
    sheetScreen('compare-ring', (p, ctx) => pointAt(p, ctx, bagItem(2))),
    sheetScreen('compare-ring2', async (p, ctx) => { await pointAt(p, ctx, bagItem(2)); const was = await p.textContent('.cmp-head b.on'); if (ctx.phone) await p.tap('.sheet-ui [data-cmp]'); else await p.keyboard.press('Shift'); await p.waitForFunction(w => document.querySelector('.cmp-head b.on')?.textContent !== w, was); }),
    { name: 'skills', open: p => p.keyboard.press('KeyK'), close: p => p.keyboard.press('KeyK') },
    { name: 'skills-pick', open: async p => { await p.keyboard.press('KeyK'); await p.click('.bk-row >> nth=1'); await p.waitForSelector('.bk-row.sel >> nth=0'); }, close: p => p.keyboard.press('KeyK') },
    { name: 'talents', open: async p => { await p.keyboard.press('KeyN'); await p.waitForSelector('.bk-tal'); }, close: p => p.keyboard.press('KeyN') },
    { name: 'talent-detail', open: async p => { await p.keyboard.press('KeyN'); await p.click('.bk-tal >> nth=3'); await p.waitForSelector('.bk-learn'); }, close: p => p.keyboard.press('KeyN') },
    { name: 'specializations', open: async p => { await p.keyboard.press('KeyN'); await p.click('[data-tree="@spec"]'); await p.waitForSelector('.bk-spec'); }, close: p => p.keyboard.press('KeyN') },
    // M = this area's map (live report #2, 2026-11-16); the world map is its other tab (Tab)
    { name: 'region-map', open: async p => { await p.keyboard.press('KeyM'); await p.waitForSelector('.rmap .rm-row'); }, close: async p => { await p.keyboard.press('Escape'); await p.waitForSelector('.rmap', { state: 'detached' }); } },
    { name: 'map', open: async p => { await p.keyboard.press('KeyM'); await p.waitForSelector('.rmap'); await p.keyboard.press('Tab'); await p.waitForSelector('.map-modal'); }, close: async p => { await p.keyboard.press('Escape'); await p.waitForSelector('.map-modal', { state: 'detached' }); } },
    { name: 'menu', open: p => p.click('.menu-btn'), close: p => p.evaluate(() => document.querySelectorAll('.modal.menu').forEach(n => n.remove())) },
    { name: 'quests', open: async p => { await p.evaluate(() => gameEye.quests()); }, close: p => p.evaluate(() => document.querySelectorAll('.modal:not(.town-ui)').forEach(n => n.remove())) },
    viaMenu('whats-new', "What's new", '.wn-modal'),
    // Credits name recordings and their authors EXACTLY as published (licence attribution: "explosion_big_01.ogg",
    // "deleted_user_2104797"), so the snake_case check is skipped on those rows only; everything else is still checked.
    { ...viaMenu('credits', 'Credits', '.cr-modal'), open: async (page, ctx) => { await viaMenu('credits', 'Credits', '.cr-modal').open(page, ctx); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); } },
    viaMenu('report', 'Report a bug', '.modal.report'),
    town('stash'), town('vendor'), town('potions'), town('gambler'), town('trainer'),
    { name: 'elder', open: async p => { await walkTo(p, 'elder'); await p.evaluate(() => gameEye.npc('elder')); await p.waitForSelector('.modal:not(.town-ui):not([hidden])', { timeout: 8000 }); }, close: p => p.evaluate(() => document.querySelectorAll('.modal:not(.town-ui)').forEach(n => n.remove())) },
  ],
};
