// Screens for tools/walk-screens.mjs: every Frontier Foundry screen on a desktop and a phone.
// The page exposes window.foundry (js/ui/main.js → testHooks); the walk uses it only to skip the wall clock
// (run the engine forward, send a wave, end the run), never to draw anything the player could not reach.

const MODALS = '.wn-modal, dialog[open], .endcard';
async function closeAll(page) {
  for (let i = 0; i < 5 && await page.evaluate(sel => !!document.querySelector(sel), MODALS); i++) {
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
}
const tab = (name, screen, wait) => ({
  name,
  open: async page => { await page.click(`#topbar .navtab[data-screen="${screen}"]`); if (wait) await page.waitForSelector(wait); },
  settle: 600,
});

/** A few buildings near the pod, so the side panel, the runs list and the inventory have something in them. */
async function busyBase(page) {
  await page.evaluate(() => {
    const f = window.foundry, g = f.game, hq = g.hq();
    f.app.settings.muted = true; f.app.sound.setMuted(true);
    for (const r of ['plate', 'iron_plate', 'stone', 'iron_ore', 'copper_ore']) f.debug.give(r, 200);
    g.scan(hq.x, hq.y, 40);
    const place = (type, near, radius = 30) => {
      for (let r = 4; r < radius; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        if (!g.canPlace(type, near.x + dx, near.y + dy, { ignoreCost: true, ignoreUnlock: true }).ok) continue;
        const out = g.place(type, near.x + dx, near.y + dy, { instant: true, free: true });
        if (out.ok) return out.structure;
      }
      return null;
    };
    const ore = g.map.nodes.filter(n => n.scanned && !n.depleted && n.kind === 'ore')
      .sort((a, b) => Math.hypot(a.x - hq.x, a.y - hq.y) - Math.hypot(b.x - hq.x, b.y - hq.y))[0];
    if (ore) for (const [dx, dy] of [[-1, -1], [0, 0], [-1, 0], [0, -1]]) {
      if (g.canPlace('drill_mk1', ore.x + dx, ore.y + dy, { ignoreCost: true, ignoreUnlock: true }).ok && g.place('drill_mk1', ore.x + dx, ore.y + dy, { instant: true, free: true }).ok) break;
    }
    for (const t of ['storage_crate', 'smelter', 'scanner_tower']) if (f.app.data.structure[t]) place(t, hq);
    f.debug.run(240);
    f.app.surface.jumpTo?.(hq.x, hq.y);
  });
}

export default {
  path: 'prototypes/frontier-foundry/',
  ready: async page => {
    await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 90000 });
    await page.waitForFunction(() => document.querySelectorAll('#candidate-list > *').length > 0, null, { timeout: 60000 }).catch(() => {});
  },
  screens: [
    { name: 'title', settle: 800 },
    { name: 'title-settings', open: async page => { await page.click('#btn-settings'); await page.waitForSelector('#menu-dialog[open]'); }, close: closeAll },
    { name: 'title-whats-new', open: async page => { await page.click('#screen-title .wn-open'); await page.waitForSelector('.wn-modal'); }, close: closeAll },
    { name: 'surface', open: async page => {
      await page.click('#btn-quick');
      await page.waitForFunction(() => !!window.foundry?.game, null, { timeout: 90000 });
      await busyBase(page);
    }, settle: 1200 },
    { name: 'selected', open: async page => {
      await page.evaluate(() => { const f = window.foundry; f.surface.select([{ kind: 'structure', structure: f.game.hq() }]); });
      await page.waitForSelector('#sidepanel:not([hidden])');
    }, close: async page => { await page.evaluate(() => window.foundry.surface.select([])); }, settle: 600 },
    { name: 'build-menu', open: async page => { await page.keyboard.press('b'); }, close: async page => { await page.keyboard.press('Escape'); }, settle: 500 },
    { name: 'inventory', open: async page => { await page.click('#res-strip'); await page.waitForSelector('#dlg[open]'); }, close: closeAll },
    { name: 'runs', open: async page => { await page.click('#btn-routes'); await page.waitForSelector('#dlg[open]'); }, close: closeAll },
    tab('research', 'research', '#tree-canvas > *'),
    tab('planet', 'map'),
    tab('orbit', 'orbit'),
    tab('quests', 'codex'),
    tab('surface-again', 'surface'),
    { name: 'menu', open: async page => { await page.click('#btn-menu'); await page.waitForSelector('#menu-dialog[open]'); }, close: closeAll },
    { name: 'menu-whats-new', open: async page => {
      await page.click('#btn-menu'); await page.waitForSelector('#menu-dialog[open]');
      await page.click('#menu-dialog [data-menu="news"]'); await page.waitForSelector('.wn-modal');
    }, close: closeAll },
    { name: 'wave', open: async page => {
      await page.evaluate(() => { const f = window.foundry; f.debug.forceWave(); f.debug.run(20); });
    }, settle: 1200 },
    { name: 'end-card', open: async page => {
      await page.evaluate(() => window.foundry.app.endCard(false));
      await page.waitForSelector('.endcard');
    }, settle: 500 },
  ],
};
