// Every Overdrive Frame screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a new game from
// 2026-11-15 — small or low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
const esc = async page => { for (let i = 0; i < 5 && await page.evaluate(() => !!document.querySelector('.of-pause, .wn-modal, .cr-modal')); i++) { await page.keyboard.press('Escape'); const b = page.locator('.of-pause .of-btn.of-primary').first(); if (await b.count()) await b.click().catch(() => {}); await page.waitForTimeout(150); } };
const back = async page => { await esc(page); const b = page.locator('.of-back'); if (await b.count()) { await b.click(); await page.waitForTimeout(300); } };
// let the picture queue drain before a check: on the VM's software graphics a screen still baking can take longer than
// a screenshot may (round 5: phone bay screenshots timed out mid-bake); real devices bake far faster
const settle = (page, ms = 90000) => page.waitForFunction(() => (window.gameEye.game.sprites.queue?.length || 0) < 3, null, { timeout: ms, polling: 500 }).catch(() => {});
const toTitle = async page => { await esc(page); await page.evaluate(() => window.gameEye.game.screens.title()); await page.waitForTimeout(600); };

export default {
  path: 'prototypes/overdrive-frame/',
  strict: true,
  budgetSec: 1800,      // 18 screens × desktop + phone, each baking its pictures in software graphics on the VM (900 s was cut off 2026-11-18)
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /PCFSoftShadowMap/],
  ready: async page => {
    await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 90000 });
    await page.waitForTimeout(2500);
  },
  screens: [
    { name: 'title', settle: 800, live: true },
    { name: 'whats-new', open: async page => { await page.locator('#screens .wn-open').first().click(); await page.waitForSelector('.wn-modal, .wn-panel'); await page.waitForTimeout(300); }, close: esc },
    { name: 'credits', open: async page => { await page.locator('#screens [data-go="credits"]').click(); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'settings', open: async page => { await page.locator('#screens [data-go="settings"]').click(); await page.waitForSelector('.of-pause .of-set'); }, close: esc },
    { name: 'first-frame', open: async page => { await page.locator('#screens [data-go="missions"]').click(); await page.waitForSelector('.of-first-card'); await settle(page); await page.waitForTimeout(800); },   // round 7: a new pilot picks one maker's frame
      input: async page => { await page.locator('.of-first-card').nth(1).click(); await page.waitForTimeout(300); }, inputPhone: async page => { await page.locator('.of-first-card').nth(2).tap(); await page.waitForTimeout(300); },
      close: async page => { await page.locator('.of-first-pick').click(); await page.waitForTimeout(800); await toTitle(page); } },
    { name: 'contracts', open: async page => { await page.locator('#screens [data-go="missions"]').click(); await page.waitForSelector('.of-brief .of-launch'); await page.waitForFunction(() => window.gameEye.state().previewsLeft === 0, null, { timeout: 180000 }); await page.waitForTimeout(800); },
      input: async page => { await page.locator('[data-l="contracts"] .of-card').nth(1).click(); await page.waitForTimeout(400); }, inputPhone: async page => { await page.locator('[data-l="contracts"] .of-card').nth(2).tap(); await page.waitForTimeout(400); } },
    { name: 'outskirts', open: async page => { await page.locator('[data-region="outskirts"]').click(); await page.waitForTimeout(800); },   // round 6: the campaign map's second region
      close: async page => { await page.locator('[data-region="city"]').click(); await page.waitForTimeout(300); } },
    { name: 'mission', open: async page => {
        await page.locator('.of-card').first().click(); await page.locator('.of-launch').click();
        await page.waitForFunction(() => window.gameEye?.state()?.play?.phase === 'fight', null, { timeout: 300000 });
        await settle(page, 60000);
        // like a player: walk a little (the stick held gently) — a still, empty street is calm but a dead game won't move
        await page.evaluate(() => { const c = window.gameEye.game.play?.controls; if (c?.touch) c.touch.move = [0.35, 0.2]; });
        await page.waitForTimeout(1500);
      },
      live: true,
      input: async page => { await page.keyboard.down('KeyS'); await page.mouse.move(300, 600); await page.mouse.down(); await page.waitForTimeout(1200); await page.mouse.up(); await page.keyboard.up('KeyS'); },
      inputPhone: false, inputPhoneReason: 'Desktop + controller first (owner ruling); the touch layout comes after round 1.',
      close: async () => {} },     // the mission keeps running: the pause step opens its menu (no second drop)
    { name: 'mission-map', open: async page => { await page.locator('.of-map-btn').click(); await page.waitForSelector('.of-mapsheet:not([hidden])'); await page.waitForTimeout(1200); },   // owner report 2026-11-18: no minimap
      close: async page => { await page.locator('.of-mapsheet [data-a="close"]').click(); await page.waitForTimeout(300); } },
    { name: 'pause', open: async page => {
        await page.keyboard.press('Escape'); await page.waitForSelector('.of-pause'); await page.waitForTimeout(300);
      }, close: async page => { await page.evaluate(() => { document.querySelectorAll('.of-pause').forEach(n => n.remove()); window.gameEye.game.quitMission(); }); await toTitle(page); } },
    { name: 'hangar', open: async page => { await toTitle(page); await page.locator('#screens [data-go="hangar"]').click(); await page.waitForFunction(() => window.gameEye.state().hangar, null, { timeout: 60000 }); await page.waitForTimeout(5000); },   // pictures keep baking nearest-first; the hall is usable before they all finish
      live: true,
      input: async page => { await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD'); },
      inputPhone: false, inputPhoneReason: 'The touch stick is checked by the mission screen; the hangar uses the same one.',
      close: async page => { await page.evaluate(() => window.gameEye.game.screens.title()); await page.waitForTimeout(600); } },
    ...['assembly', 'dealer', 'workshop', 'paint', 'tuning'].map(id => ({ name: 'bay-' + id,
      open: async page => {
        if (!(await page.evaluate(() => !!window.gameEye.state().hangar))) { await toTitle(page); await page.locator('#screens [data-go="hangar"]').click(); await page.waitForFunction(() => window.gameEye.state().hangar, null, { timeout: 120000 }); }
        await page.evaluate(id => { const h = window.gameEye.game.screens.hangarNow, b = h.def.map.bays.find(b => b.id === id); h.mech.x = b.x; h.mech.z = b.z; }, id);
        await page.waitForFunction(id => window.gameEye.state().hangar?.near === id, id, { timeout: 10000 });
        await page.keyboard.press('KeyG'); await page.waitForSelector('.of-bay'); await settle(page); await page.waitForTimeout(800);
      },
      input: async page => { const t = page.locator('.of-bay .of-tab').nth(1); if (await t.count()) await t.click(); else await page.locator('.of-bay .of-place, .of-bay .of-scheme').nth(2).click(); await page.waitForTimeout(400); },
      inputPhone: async page => { const t = page.locator('.of-bay .of-tab').nth(1); if (await t.count()) await t.tap(); else await page.locator('.of-bay .of-place, .of-bay .of-scheme').nth(2).tap(); await page.waitForTimeout(400); },
      close: async page => { await page.locator('.of-bay [data-a="cancel"]').click(); await page.waitForTimeout(400); } })),
    { name: 'weapon-preview', open: async page => {        // #118: Watch it fire, from a weapon card at the dealer
        if (!(await page.evaluate(() => !!window.gameEye.state().hangar))) { await toTitle(page); await page.locator('#screens [data-go="hangar"]').click(); await page.waitForFunction(() => window.gameEye.state().hangar, null, { timeout: 120000 }); }
        await page.evaluate(() => { const h = window.gameEye.game.screens.hangarNow, b = h.def.map.bays.find(b => b.id === 'dealer'); h.mech.x = b.x; h.mech.z = b.z; });
        await page.waitForFunction(() => window.gameEye.state().hangar?.near === 'dealer', null, { timeout: 10000 });
        await page.keyboard.press('KeyG'); await page.waitForSelector('.of-bay .of-watch');
        await page.locator('.of-bay .of-watch').first().click(); await page.waitForSelector('.of-wpreview canvas');
        await page.waitForTimeout(6000);                   // the first pictures bake, then the clip plays
      },
      live: true,
      close: async page => { await page.locator('.of-wpreview [data-a="close"]').click(); await page.waitForTimeout(300); await page.locator('.of-bay [data-a="cancel"]').click(); await page.waitForTimeout(400); } },
    { name: 'range', open: async page => { await page.evaluate(() => window.gameEye.game.screens.range()); await page.waitForFunction(() => window.gameEye.state().range, null, { timeout: 120000 }); await settle(page); await page.waitForTimeout(3000); },
      live: true,
      input: async page => { await page.mouse.move(700, 300); await page.mouse.down(); await page.waitForTimeout(1000); await page.mouse.up(); },
      inputPhone: false, inputPhoneReason: 'Desktop + controller first (owner ruling).',
      close: async page => { await page.evaluate(() => window.gameEye.game.screens.title()); await page.waitForTimeout(600); } },
    { name: 'results', open: async page => {
        await page.evaluate(() => {
          const g = window.gameEye.game, m = g.MISSIONS[0];
          const result = { won: true, grade: 'A', points: 81, pay: 6100, crates: 1, time: 312, kills: 340, parts: [{ id: 'time', label: 'Time', value: 0.8, weight: 30 }, { id: 'health', label: 'Damage taken', value: 0.7, weight: 30 }, { id: 'bonus', label: 'Bonus objectives', value: 1, weight: 25 }, { id: 'care', label: 'Protected areas', value: 0.75, weight: 15 }],
            perPlayer: [{ id: 'p1', mats: { scrap: 31, alloy: 6, exotic: 0 }, loot: [{ tier: 1 }], kills: 340, dealt: 91234, taken: 2100 }] };
          g.screens.results(m, result, null);
        });
        await page.waitForTimeout(1900);                 // #116: the buttons wake after 1.5 s
      }, close: toTitle },
    { name: 'results-versus', open: async page => {                 // round 5: a versus match's results (needs no room)
        await page.evaluate(() => {
          const g = window.gameEye.game, m = g.MISSIONS.find(x => x.versus);
          const result = { versus: true, won: true, winner: 'red', score: { red: 3, blue: 1 }, rounds: 4, mode: 'teams', time: 260, pay: 0, grade: null, points: 0, parts: [], crates: 0,
            perPlayer: [{ id: 'p1', name: 'Quickspur', team: 'red', kills: 4, dealt: 18234, taken: 9000, mats: {}, loot: [] }, { id: 'p2', name: 'Arclark', team: 'blue', kills: 2, dealt: 12100, taken: 15000, mats: {}, loot: [] },
              { id: 'b1', name: 'Tally', bot: true, team: 'red', kills: 1, dealt: 6400, taken: 7000, mats: {}, loot: [] }] };
          g.screens.results(m, result, null, { coop: true, pid: 'p1' });
        });
        await page.waitForTimeout(1900);
      }, close: toTitle },
    // co-op (round 4): the Co-op screen (host / join / find) and a room with a mission picked and a bot in a seat;
    // the co-op server is the game's dev server (prepublish-check starts overdrive-frame-dev for the walk)
    { name: 'coop', open: async page => { await toTitle(page); await page.locator('#screens [data-go="coop"]').click(); await page.waitForSelector('.of-coop .of-code-in'); await page.waitForTimeout(1500); },
      close: async page => { await page.locator('.of-back').click(); await page.waitForTimeout(400); } },
    { name: 'room', open: async page => {
        await page.locator('#screens [data-go="coop"]').click(); await page.waitForSelector('.of-coop [data-a="host"]');
        await page.locator('[data-a="host"]').click();
        await page.waitForSelector('.of-room .of-room-mission .of-card', { timeout: 20000 });
        await page.locator('.of-room [data-bots="2"]').click();
        await page.locator('.of-room-mission .of-card').first().click();
        await page.waitForFunction(() => window.gameEye.game.coop.room?.pick && window.gameEye.state().previewsLeft === 0, null, { timeout: 120000 });
        await page.waitForTimeout(800);
      },
      close: async page => { await page.evaluate(() => { const g = window.gameEye.game; g.coop.leave(); g.screens.title(); }); await page.waitForTimeout(600); } },
  ],
};
