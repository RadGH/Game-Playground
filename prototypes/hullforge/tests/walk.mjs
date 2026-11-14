// Screens for tools/walk-screens.mjs. Desktop only (owner 2026-11-14: "It does not need phone support").
// The walk starts a new game the way a player does (New game → Start), then opens every screen.
const toStation = async page => {
  for (let i = 0; i < 6; i++) {
    const top = await page.evaluate(() => { const t = document.querySelector('#panels').lastElementChild; return t ? (t.dataset.station ? 'station' : 'other') : 'none'; });
    if (top === 'station' || top === 'none') break;
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  }
};
const svc = (name, label, extra) => ({ name, open: async page => { await page.locator(`.svc[data-svc="${label.toLowerCase().replace(/ /g, '-')}"]`).click(); await page.waitForTimeout(300); if (extra) await extra(page); }, close: toStation });
const toFly = async page => {
  for (let i = 0; i < 6; i++) { if (await page.evaluate(() => !document.querySelector('#panels').children.length && !document.querySelector('.wn-modal, .cr-modal, .gdlg-modal'))) break; await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
};
const viaMenu = (name, label, wait) => ({
  name,
  open: async page => { await page.click('#btn-menu'); await page.locator('#panels .menu-list button', { hasText: label }).first().click(); if (wait) await page.waitForSelector(wait, { timeout: 8000 }); },
  close: toFly,
});

export default {
  path: 'prototypes/hullforge/',
  views: ['desktop'],
  ignoreErrors: [/api\/(report|inbox)/],
  ready: async page => { await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 30000 }); },
  screens: [
    { name: 'title' },
    { name: 'new-game', open: p => p.getByRole('button', { name: 'New game' }).click(), settle: 900 },
    { name: 'station', open: async page => {
      await page.getByRole('button', { name: 'Start' }).click();
      await page.waitForFunction(() => window.gameEye.state().mode === 'docked', null, { timeout: 20000 });
      await page.waitForFunction(() => typeof app.redrawStation === 'function', null, { timeout: 20000 });   // the station screen loads a moment after docking
      // a few things to look at: spare parts, ore to sell, some damage to repair
      await page.evaluate(async () => { const { makeItem } = await import('./js/sim/items.js'); const G = app.G; for (const [k, t, r] of [['railgun', 2, 3], ['shield', 1, 2], ['laser', 1, 4], ['bridge', 2, 0], ['targeting', 1, 1]]) G.items.push(makeItem(k, t, r)); G.cargo = { iron: 12, copper: 5 }; G.credits = 9000; const k = Object.keys(Object.fromEntries(G.design.map(r => [r[0] + 512 + (r[1] + 512) * 1024 + (r[2] + 512) * 1048576, 1])))[3]; G.hp[k] = 0; app.redrawStation(); });
    }, settle: 900 },
    svc('outfitter', 'Outfitter'),
    svc('outfitter-sell', 'Outfitter', async page => { await page.locator('.tabs button', { hasText: 'Sell parts' }).click(); }),
    svc('market', 'Market'),
    svc('repair', 'Repair'),
    svc('hold', 'Hold'),
    svc('hold-fitted', 'Hold', async page => { await page.locator('.tabs button', { hasText: 'On your ship' }).click(); }),
    svc('hold-ore', 'Hold', async page => { await page.locator('.tabs button', { hasText: 'Cargo' }).click(); }),
    svc('goals', 'Goals'),
    // economy (2026-11-14): Trade, Research lab, Workshop (+ the rarity reel), Insurance
    svc('trade', 'Trade', async page => { await page.locator('.tr-row[data-good="tea"]').click(); }),
    svc('research', 'Research lab', async page => { await page.locator('.rs-node[data-node="thrust1"]').click(); }),
    svc('workshop', 'Workshop'),
    { name: 'workshop-reel', open: async page => {
      await page.evaluate(() => { app.G.cargo.iron = 40; app.G.cargo.copper = 20; });   // enough ore for one Mk I craft
      await page.locator('.svc[data-svc="workshop"]').click(); await page.locator('[data-act="craft"]').click();
      await page.waitForSelector('.reel-shade'); await page.waitForTimeout(700);
    }, close: toStation },
    svc('workshop-improve', 'Workshop', async page => { await page.waitForSelector('.reel-shade', { state: 'detached', timeout: 8000 }).catch(() => {}); await page.locator('.tabs button', { hasText: 'Improve a part' }).click(); }),
    svc('insurance', 'Insurance'),
    svc('star-map', 'Star map'),
    // round 2 (ui/world-ext.js): jobs, standing, drones, outposts — an outpost founded and a job taken first
    svc('jobs-board', 'Jobs board', async page => {
      await page.locator('.w-card button', { hasText: 'Take job' }).first().click(); await page.waitForTimeout(200);
    }),
    svc('standing', 'Standing'),
    { name: 'drone-hangar', open: async page => {
      await page.evaluate(async () => {
        const { makeItem } = await import('./js/sim/items.js'); const { foundOutpost, buildModule } = await import('./js/sim/outposts.js');
        const G = app.G; const top = G.design.reduce((a, r) => (r[1] > a[1] ? r : a));
        const it = makeItem('dronebay'); G.items.push(it); G.design.push([top[0], top[1], top[2] - 1, 'dronebay', 0, 0, it.uid, 0]);
        G.credits += 20000; G.cargo.iron = (G.cargo.iron || 0) + 80; const { outpost } = foundOutpost(G, app.gal.systems[G.system]); buildModule(G, outpost, 'trade'); buildModule(G, outpost, 'turrets');
        app.redrawStation();
      });
      await page.locator('.svc[data-svc="drone-hangar"]').click(); await page.waitForTimeout(300);
    }, close: async page => { for (let i = 0; i < 4; i++) { const top = await page.evaluate(() => { const t = document.querySelector('#panels').lastElementChild; return t ? (t.dataset.station ? 'station' : 'other') : 'none'; }); if (top !== 'other') break; await page.keyboard.press('Escape'); await page.waitForTimeout(150); } } },
    svc('drone-hangar-buy', 'Drone hangar', async page => { await page.locator('.tabs button', { hasText: 'Buy drones' }).click(); await page.locator('.card button', { hasText: 'Buy' }).first().click(); }),
    svc('your-outposts', 'Your outposts'),
    { name: 'shipyard', open: async page => { await page.locator('.svc[data-svc="shipyard"]').click(); await page.waitForSelector('.builder'); }, settle: 900 },
    // economy: a fitted turret's firing arc, then the Blueprints window
    { name: 'shipyard-arc', open: async page => {
      const p = await page.evaluate(() => { const g = app.builder.grid; const t = [...g.cells.values()].find(b => b.item && b.item.kind !== 'mining' && b.t !== 'bridge' && ['autocannon', 'gatling', 'laser', 'railgun', 'flak', 'missile', 'plasma'].includes(b.t)); for (let y = 90; y < 700; y += 5) for (let x = 330; x < 960; x += 5) { const h = app.builder.pick(x, y); if (h && h.blk === t) return { x, y }; } return null; });
      if (p) await page.mouse.move(p.x, p.y);
    }, settle: 500, close: async page => { await page.mouse.move(640, 760); } },
    { name: 'shipyard-blueprints', open: async page => { await page.locator('[data-act="blueprints"]').click(); await page.locator('.bp-save button', { hasText: 'Save' }).click(); await page.waitForSelector('.bp-row'); }, close: async page => { await page.keyboard.press('Escape'); await page.waitForSelector('.bp-back', { state: 'detached' }); } },
    { name: 'shipyard-blueprint-load', open: async page => { await page.locator('[data-act="blueprints"]').click(); await page.locator('.bp-row button', { hasText: 'Load' }).first().click(); }, close: async page => { await page.keyboard.press('Escape'); await page.waitForSelector('.bp-back', { state: 'detached' }); } },
    { name: 'shipyard-parts', open: async page => { await page.locator('.b-left .tabs button', { hasText: 'Parts' }).click(); await page.mouse.move(640, 400); }, close: async page => { await page.getByRole('button', { name: 'Done' }).click(); await page.waitForFunction(() => window.gameEye.state().mode === 'docked'); } },
    { name: 'station-menu', open: p => p.locator('.panel-head button', { hasText: '☰' }).click(), close: toStation },
    { name: 'fly', open: async page => {
      await page.locator('.svc[data-svc="launch"]').click();
      await page.waitForFunction(() => window.gameEye.state().mode === 'fly');
    }, settle: 1500 },
    { name: 'menu', open: p => p.click('#btn-menu'), close: toFly },
    viaMenu('settings', 'Settings'),
    viaMenu('controls', 'Controls'),
    { ...viaMenu('report-bug', 'Report a bug'), close: async page => { await page.getByRole('button', { name: 'Cancel' }).click(); await toFly(page); } },
    { name: 'whats-new', open: async page => { await page.click('#btn-menu'); await page.locator('#panels .menu-list button', { hasText: "What's new" }).click(); await page.waitForSelector('.wn-modal'); }, close: async page => { await page.keyboard.press('Escape'); await toFly(page); } },
    { name: 'credits', open: async page => { await page.click('#btn-menu'); await page.locator('#panels .menu-list button', { hasText: 'Credits' }).click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, settle: 300, close: async page => { await page.keyboard.press('Escape'); await toFly(page); } },
    { name: 'star-map-flight', open: p => p.keyboard.press('KeyM'), close: toFly },
    { name: 'jobs-flight', open: p => p.keyboard.press('KeyK'), close: toFly },
    { name: 'standing-flight', open: p => p.keyboard.press('KeyL'), close: toFly },
    { name: 'outpost', open: async page => {
      await page.waitForTimeout(500);
      await page.evaluate(() => { const o = app.w.outpostBody; app.P.pos = { x: o.pos.x - o.radius - 60, y: o.pos.y, z: o.pos.z }; app.P.vel = { x: 0, y: 0, z: 0 }; app.aimAt(o.pos); });
      await page.waitForTimeout(400); await page.keyboard.press('KeyF'); await page.waitForSelector('.w-outpost');
    }, close: toFly },
    { name: 'merchant', open: async page => {
      await page.evaluate(async () => { const { spawnEncounter } = await import('./js/sim/encounters.js'); const P = app.P; const e = { id: 'walk', kind: 'merchant', pos: { x: P.pos.x, y: P.pos.y + 900, z: P.pos.z }, seed: 77, state: 'idle' }; app.w.enc.push(e); spawnEncounter(app.w, e, app.G); P.pos = { x: e.pos.x - e.body.radius - 50, y: e.pos.y, z: e.pos.z }; P.vel = { x: 0, y: 0, z: 0 }; app.aimAt(e.body.pos); });
      await page.waitForTimeout(400); await page.keyboard.press('KeyF'); await page.waitForSelector('.w-merchant');
    }, close: toFly },
    { name: 'hold-flight', open: p => p.keyboard.press('KeyI'), close: toFly },
    { name: 'fight', open: async page => {
      await page.evaluate(() => { const w = app.w, P = app.P; const h = w.bodies.filter(b => b.kind === 'ship' && b.team === 'hostile' && !b.dead)[0]; P.pos = { x: h.pos.x - 200, y: h.pos.y + 20, z: h.pos.z }; P.grace = 0; P.target = h; });
    }, settle: 3000 },
    { name: 'ship-lost', open: async page => {
      await page.evaluate(() => { const P = app.P; const br = [...P.grid.cells.values()].find(b => b.t === 'bridge'); P.shield = 0; import('./js/sim/world.js').then(m => m.hitBlock(app.w, P, br, 1e9, 'kinetic', null, P.pos)); });
      await page.waitForSelector('.death', { timeout: 10000 });
    }, close: async page => { await page.getByRole('button', { name: 'Back to the station' }).click(); await page.waitForFunction(() => window.gameEye.state().mode === 'docked'); } },
  ],
};
