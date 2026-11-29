// Every Oathwild screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a game from 2026-11-15 — small or
// low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
// Needs the world server: the dev unit oathwild-dev (ws://localhost:8661 — prepublish-check starts it).
// Windows the server opens (talk, shop, loot…) are opened here with messages of the server's own shape, built in the
// page from the same pure modules the server uses, so they show real items, quests and prices.
const anyOpen = page => page.evaluate(() => !!document.querySelector('.ow-win, .wn-modal, .cr-modal, .gdlg, .rgs-signin'));
const esc = async page => { for (let i = 0; i < 6 && await anyOpen(page); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(250); } };
const screen = (page, name, ms = 90000) => page.waitForFunction(n => window.gameEye?.state().screen === n, name, { timeout: ms });
const click = async (page, sel, ctx) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };
const win = (name, sel, opts = {}, input = null) => ({
  name,
  open: async page => { await esc(page); await page.evaluate(([n, o]) => window.app.openWindow(n, o), [name.replace(/^play-/, ''), opts]); await page.waitForSelector(sel, { timeout: 20000 }); if (input) await page.evaluate(() => { const v = document.getElementById('view'); if (v) v.style.visibility = 'hidden'; }); await page.waitForTimeout(500); },
  // a window's control is judged inside the window; the world (trees and grass swaying) shows through its see-through
  // backing, so while a window's button is tested the 3D view is hidden, and shown again on close
  ...(input ? { input, area: '.ow-win' } : {}),
  close: async (page, ctx) => { await page.evaluate(() => { const v = document.getElementById('view'); if (v) v.style.visibility = ''; }); await esc(page, ctx); },
});
const fake = (name, sel, build, input = null) => ({
  name,
  open: async page => { await esc(page); await page.evaluate(build); await page.waitForSelector(sel, { timeout: 20000 }); await page.waitForTimeout(500); },
  ...(input ? { input } : {}),
  close: esc,
});
// a touch player's real input: drag the stick up (forward)
const stickUp = async page => {
  const box = await page.locator('.hud-stick').boundingBox();
  const s = page.locator('.hud-stick'), at = (x, y) => ({ pointerId: 9, clientX: x, clientY: y, isPrimary: true, pointerType: 'touch' });
  await s.dispatchEvent('pointerdown', at(box.x + box.width / 2, box.y + box.height / 2));
  await s.dispatchEvent('pointermove', at(box.x + box.width / 2, box.y));
  await page.waitForTimeout(1200);
  await s.dispatchEvent('pointerup', at(box.x + box.width / 2, box.y));
  await page.waitForTimeout(300);
};

export default {
  path: 'prototypes/oathwild/',                 // world server: localhost:8661 (oathwild-dev)
  strict: true,
  budgetSec: 3600,   // 36 screens x desktop + phone on this VM's software drawing passed 2400 s on 2026-11-27 (the phone half was cut off at the shrine)
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /KHR_parallel_shader_compile/, /rgs\.|games\.radgh\.com|:8600/, /GPU stall/],
  ready: async page => { await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 }); await page.waitForTimeout(1000); },
  screens: [
    { name: 'title', input: async (page, ctx) => { await click(page, '[data-act="whatsnew"]', ctx); await page.waitForTimeout(500); }, close: esc },
    { name: 'whats-new', open: async (page, ctx) => { await esc(page); await click(page, '[data-act="whatsnew"]', ctx); await page.waitForSelector('.wn-modal'); }, close: esc },
    { name: 'credits', open: async (page, ctx) => { await click(page, '[data-act="credits"]', ctx); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    { name: 'title-menu', open: async (page, ctx) => { await click(page, '[data-act="menu"]', ctx); await page.waitForSelector('.ow-menu'); }, close: esc },
    { name: 'settings', open: async (page, ctx) => { await click(page, '[data-act="settings"]', ctx); await page.waitForSelector('.ow-set'); },
      input: async (page, ctx) => { await click(page, '.ow-set [data-tab="graphics"]', ctx); await page.waitForSelector('.ow-set [data-look="vivid"]'); await click(page, '.ow-set [data-look="custom"]', ctx); await page.waitForSelector('.ow-set [data-look-knob]'); await click(page, '.ow-set [data-look="classic"]', ctx); await page.waitForTimeout(300); }, close: esc },   // the Look panel: presets + Custom sliders
    { name: 'controls', open: async page => { await page.evaluate(() => window.app.openWindow('controls')); await page.waitForSelector('.ow-set [data-rebind]'); }, close: esc },
    win('report', '.ow-rep textarea'),
    { name: 'chars', open: async (page, ctx) => { await esc(page); await click(page, '[data-act="play"]', ctx); await screen(page, 'chars'); await page.waitForTimeout(1200); } },
    // the creator's four steps (owner 2026-11-24: class after the look on its own page with its tree; background and
    // attributes on their own pages). Step 1 Look: Body / Face / Hair.
    { name: 'creator', open: async (page, ctx) => { await click(page, '[data-act="new"]', ctx); await screen(page, 'creator'); await page.waitForFunction(() => window.gameEye.state().view === 'ready', null, { timeout: 120000 }); await page.waitForTimeout(1500); },
      input: async (page, ctx) => { await click(page, '[data-row="skin"] [data-swatch]:not([aria-pressed="true"])', ctx); await page.waitForTimeout(1200); } },
    { name: 'creator-face', open: async (page, ctx) => { await click(page, '[data-tab="face"]', ctx); await page.waitForTimeout(800); },
      input: async (page, ctx) => { await click(page, '[data-row="eyes"] [data-step="1"]', ctx); await page.waitForTimeout(800); } },
    { name: 'creator-hair', open: async (page, ctx) => { await click(page, '[data-tab="hair"]', ctx); await page.waitForTimeout(800); },
      input: async (page, ctx) => { await click(page, '[data-row="hair"] [data-step="1"]', ctx); await page.waitForTimeout(2000); } },
    { name: 'creator-list', open: async (page, ctx) => { await click(page, '[data-list="hair"]', ctx); await page.waitForSelector('.scr-creator-pickwin [data-pick]'); }, close: esc },
    // step 2 Class: the eight classes and the chosen one's whole tree; a node opens its card under the tree
    { name: 'creator-class', open: async (page, ctx) => { await click(page, '[data-act="next"]', ctx); await page.waitForFunction(() => window.gameEye.state().step === 'class'); await page.waitForTimeout(800); },
      input: async (page, ctx) => { await click(page, '[data-cls="mage"]', ctx); await page.waitForTimeout(2500); } },
    { name: 'creator-class-node', open: async (page, ctx) => { await click(page, '.scr-creator-cls .cls-node >> nth=1', ctx); await page.waitForSelector('.scr-creator-cls .cls-detail'); await page.waitForTimeout(400); } },
    // step 3 Background, step 4 Attributes
    { name: 'creator-background', open: async (page, ctx) => { await click(page, '[data-act="next"]', ctx); await page.waitForFunction(() => window.gameEye.state().step === 'background'); await page.waitForTimeout(600); },
      input: async (page, ctx) => { await click(page, '[data-bg="scholar"]', ctx); await page.waitForTimeout(400); } },
    // the preview's turntable is stopped first (its own Turn button), so "did the control change the screen" compares
    // the press with a still picture, not with a hero spinning by itself
    { name: 'creator-attributes', open: async (page, ctx) => { await click(page, '[data-act="next"]', ctx); await page.waitForFunction(() => window.gameEye.state().step === 'attributes'); if (await page.$('[data-act="spin"][aria-pressed="true"]')) await click(page, '[data-act="spin"]', ctx); await page.waitForTimeout(600); },
      input: async (page, ctx) => { await click(page, '[data-attr-step="-1"]:not([disabled])', ctx); await page.waitForTimeout(400); } },
    { name: 'worlds', open: async (page, ctx) => { await click(page, '[data-go="look"]', ctx); await page.fill('#scr-creator-name-in', `Walker ${ctx.phone ? 'P' : 'D'}${Math.floor(Math.random() * 900)}`); await click(page, '[data-go="attributes"]', ctx); await click(page, '[data-act="next"]', ctx); await screen(page, 'worlds'); await page.waitForTimeout(1500); } },
    { name: 'worlds-new', open: async (page, ctx) => { await click(page, '[data-act="new"]', ctx); await page.waitForSelector('.scr-worlds-form [data-make]'); } },
    { name: 'play', open: async (page, ctx) => { await click(page, '[data-make]', ctx); await screen(page, 'play'); await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 }); await page.waitForTimeout(6000); },
      live: true, input: ['KeyW:1500', 'wait:400'], inputPhone: stickUp },
    win('play-menu', '.ow-menu', { where: 'play' }),
    // ☰ → Talents with a real tap on a phone (owner report #181: "the button doesn't work, it just closes the menu")
    { name: 'menu-to-talents', open: async (page, ctx) => { await esc(page); await click(page, '.hud [data-act="menu"], [data-act="menu"]', ctx); await page.waitForSelector('.ow-menu [data-win="talents"]'); await page.waitForTimeout(300); await click(page, '.ow-menu [data-win="talents"]', ctx); await page.waitForSelector('.win-talents .tal-card', { timeout: 20000 }); await page.waitForTimeout(400); }, close: esc },
    win('lag', '.ow-lag-graph'),   // Send a lag report (lagmeter.js, owner 2026-11-26)
    { name: 'camera-tuner', open: async page => { await page.evaluate(() => window.app.cameraTuner.open()); await page.waitForSelector('.tune-root:not([hidden]) .tune-panel[aria-label="Camera"]'); }, close: async page => { await page.evaluate(() => window.app.cameraTuner.close()); } },   // ☰ → Tune camera (owner 2026-11-26)
    // the input picks a WORN item (the walker's bag itself is empty): its card opens — a real change to judge against the
    // world swaying behind the window
    win('bag', '.win-bag .bag-slot', {}, async (page, ctx) => { await click(page, '.win-bag .bag-slot:not(.is-empty)', ctx); await page.waitForTimeout(1200); }),   // the card + tooltip fade in: let them finish before the walker's 'idle' look
    win('sheet', '.win-sheet .sheet-attr'),
    win('levelup', '.win-levelup'),
    win('classes', '.win-classes .cls-node', {}, async (page, ctx) => { await click(page, '.win-classes .cls-node', ctx); await page.waitForTimeout(400); }),
    win('talents', '.win-talents .tal-card'),
    win('spellbook', '.win-spellbook .sb-slot'),
    // a long press on the action bar opens the book on that spell's whole card (report #174); the input taps a linked
    // word in it (report #176): its own small card opens beside it
    { name: 'spellbook-card', open: async page => { await esc(page); await page.evaluate(() => window.app.openWindow('spellbook', { spell: (window.app.me.char.bar || []).find(Boolean) })); await page.waitForSelector('.win-spellbook .sb-detail .tt'); await page.evaluate(() => { const v = document.getElementById('view'); if (v) v.style.visibility = 'hidden'; }); await page.waitForTimeout(500); },
      input: async (page, ctx) => { await click(page, '.win-spellbook .sb-detail button.ow-term', ctx); await page.waitForSelector('.ow-termcard:not([hidden])'); await page.waitForTimeout(400); }, area: '.ow-win',
      close: async (page, ctx) => { await page.evaluate(() => { const v = document.getElementById('view'); if (v) v.style.visibility = ''; }); await esc(page, ctx); } },
    win('quests', '.ow-q'),
    // the map (M): Places (every region / town / waypoint and how to get there; sort + filter) and This region (drawn)
    win('map', '.ow-map .ow-pl-list', {}, async (page, ctx) => { await click(page, '.ow-map [data-sort="name"]', ctx); await page.waitForTimeout(500); }),
    { name: 'map-region', open: async page => { await esc(page); await page.evaluate(() => window.app.openWindow('map', { tab: 'region' })); await page.waitForSelector('.ow-map [data-mapview] .ow-map-mark'); await page.evaluate(() => { const v = document.getElementById('view'); if (v) v.style.visibility = 'hidden'; }); await page.waitForTimeout(500); },
      input: async (page, ctx) => { await click(page, '.ow-map [data-zoom="1"]', ctx); await page.waitForTimeout(500); }, area: '.ow-win',
      close: async (page, ctx) => { await page.evaluate(() => { const v = document.getElementById('view'); if (v) v.style.visibility = ''; }); await esc(page, ctx); } },
    win('shrine', '.ow-shrine', { id: 'vale_village', name: 'Brightwater Shrine' }),
    // Trade skills (key K; owner 2026-11-25): enchanting is the player's own window. The input picks a worn item: its
    // card and the enchantment choices open in the pane (nothing is spent until the Enchant button)
    win('trade', '.ow-trade .ow-trade-skill', {}, async (page, ctx) => { await click(page, '.ow-trade [data-pick]', ctx); await page.waitForTimeout(600); }),
    fake('talk', '.ow-talk [data-opt]', async () => {
      const { talkTo } = await import('./js/world/quests.js');
      const app = window.app, ws = { quests: app.ws?.quests || {}, flags: app.ws?.flags || [], playerFlags: {} };
      const r = talkTo(app.W.book, ws, 'elder_maren', { playerId: app.me.char.id, level: 1 });
      await app.openWindow('talk', { kind: 'talk', ...r });
    }),
    // look, then buy (owner 2026-11-25): the input picks an item — its card and the Buy button open in the pane
    fake('shop', '.ow-shop [data-pick]', async () => {
      const { shopStock, buyPrice, sellPrice } = await import('./js/game/gear.js');
      const app = window.app, c = app.me.char;
      const stock = shopStock(app.rules, { sells: ['weapon', 'armour'], levels: [1, 5] }, 77);
      const m = { kind: 'shop', npc: 'smith_ulla', name: 'Blacksmith', stock: stock.map(it => ({ item: it, price: buyPrice(app.rules, c, it) })), sell: (c.bag || []).map(it => ({ id: it.id, price: sellPrice(app.rules, c, it) })) };
      app.lastShop = m; await app.openWindow('shop', m);
    }, async (page, ctx) => { await click(page, '.ow-shop [data-pick]', ctx); await page.waitForTimeout(600); }),
    // buy back (owner report #175): two things sold this visit under the bag; the input picks one — "Buy back — N gold"
    fake('shop-buyback', '.ow-shop .ow-shop-sold [data-pick]', async () => {
      const { shopStock, buyPrice, sellPrice } = await import('./js/game/gear.js');
      const app = window.app, c = app.me.char;
      const stock = shopStock(app.rules, { sells: ['weapon', 'armour'], levels: [1, 5] }, 77);
      const sold = shopStock(app.rules, { sells: ['weapon', 'armour'], levels: [2, 6] }, 31).slice(0, 2).map((it, i) => ({ item: { ...it, id: `sold${i}` }, price: sellPrice(app.rules, c, it) }));
      const m = { kind: 'shop', npc: 'smith_ulla', name: 'Blacksmith', stock: stock.map(it => ({ item: it, price: buyPrice(app.rules, c, it) })), sell: (c.bag || []).map(it => ({ id: it.id, price: sellPrice(app.rules, c, it) })), sold };
      app.lastShop = m; await app.openWindow('shop', m);
    }, async (page, ctx) => { await click(page, '.ow-shop .ow-shop-sold [data-pick]', ctx); await page.waitForTimeout(600); }),
    fake('repair', '.ow-repair', async () => { await window.app.openWindow('repair', { kind: 'repair', npc: 'smith_ulla', name: 'Blacksmith', items: [] }); }),
    fake('loot', '.win-loot .loot-row', async () => {
      const { rollShare } = await import('./js/rules/loot.js');
      const { makeRng } = await import('./js/rules/farhold.js');
      const app = window.app;
      const share = rollShare(app.rules, 'chest_camp', 4, makeRng(9));
      if (!share.items.length) share.items = rollShare(app.rules, 'chest_camp', 4, makeRng(11)).items;
      share.items.forEach((it, i) => { it.id = it.id || `w${i}`; });
      const m = { kind: 'loot', id: 'walkbox', name: 'Bandit Strongbox', at: [0, 0], allowed: true, gold: share.gold || 12, items: share.items };
      app.lastLoot = m; await app.openWindow('loot', m);
    }),
    fake('trainer', '.ow-svc', async () => { await window.app.openWindow('trainer', { kind: 'trainer', npc: 'sergeant_holt', name: 'Weapons Master', classes: ['warrior', 'bladesworn'] }); }),
    fake('stable', '.ow-svc', async () => { await window.app.openWindow('stable', { kind: 'stable', npc: 'stable_corwin', name: 'Stable Master', price: 120, owned: false, discount: 0 }); }),
    // the arena (brainstorm 2026-11-27 §2): the bracket board, the champions' ladder, the reward window and the match panel,
    // built in the page from the same pure modules the server uses (js/rules/arena.js), in the server's own shapes
    fake('arena-board', '.win-arena .ar-card', async () => {
      const A = await import('./js/rules/arena.js'); const app = window.app, c = app.me.char;
      await app.openWindow('arena', { kind: 'arena', level: c.level, wins: 0, busy: null, next: 'garran', brackets: A.brackets(app.rules).map(b => ({ id: b.id, name: b.name, levels: b.levels, mark: A.bracketMark(app.rules, c, b), clears: 0, first: true, locked: A.bracketRefusal(app.rules, c, b.id), kinds: A.rosterFor(app.rules, b).normals.length, bosses: A.rosterFor(app.rules, b).bosses.map(id => app.rules.data.monsters.monsters[id].name).slice(0, 4) })) });
    }, async (page, ctx) => { await click(page, '.win-arena .ar-card[data-pick="b3"]', ctx); await page.waitForTimeout(500); }),
    fake('arena-ladder', '.win-arena .ar-rank', async () => {
      const A = await import('./js/rules/arena.js'); const app = window.app, c = app.me.char;
      await app.openWindow('arena', { kind: 'ladder', rank: 0, title: '', titles: [], busy: null, champions: A.champions(app.rules).map(x => ({ id: x.id, rank: x.rank, name: x.name, epithet: x.epithet, level: x.level, classes: [...new Set(x.plan)].map(k => app.rules.data.classes.classes[k].name), title: x.title, beaten: false, open: !A.challengeRefusal(app.rules, c, x.id), why: A.challengeRefusal(app.rules, c, x.id), unique: A.makeUnique(app.rules, x.unique), greet: x.lines.greet })) });
    }, async (page, ctx) => { await click(page, '.win-arena .ar-rank[data-pick="aldis"]', ctx); await page.waitForTimeout(600); }),
    // the reward handed in at the Arena Master (2026-11-28): two wins in one window, items as icons; pick one → its card
    fake('arena-reward', '.win-arena-reward .ow-wcell[data-pick]', async () => {
      const A = await import('./js/rules/arena.js'); const app = window.app;
      const r = A.rewardShare(app.rules, A.bracketOf(app.rules, 'b1'), { first: true, seed: 5 });
      const r2 = A.rewardShare(app.rules, A.bracketOf(app.rules, 'b2'), { first: false, seed: 9 });
      await app.openWindow('arena-reward', { kind: 'arenaReward', gold: r.gold + r2.gold, items: [...r.items.map(it => ({ ...it, box: 'arena:w1' })), ...r2.items.map(it => ({ ...it, box: 'arena:w2' }))],
        wins: [{ id: 'arena:w1', title: 'Novice bracket', bracket: 'b1', first: true, xp: 0, gold: r.gold, items: r.items.length }, { id: 'arena:w2', title: 'Bronze bracket', bracket: 'b2', first: false, xp: 0, gold: r2.gold, items: r2.items.length }] });
    }, async (page, ctx) => { await click(page, '.win-arena-reward .ow-wcell[data-pick]', ctx); await page.waitForTimeout(500); }),
    { name: 'arena-hud', open: async page => { await esc(page); await page.evaluate(() => window.app.arenaUi.preview({ kind: 'waves', state: 'wave', wave: 3, of: 5, left: 4, total: 4, name: 'Iron bracket', brute: true, next: null, gate: 'west', foes: [], gates: [{ id: 'west', name: 'the West Gate', at: [-54, 0] }, { id: 'east', name: 'the East Gate', at: [54, 0] }, { id: 'champions', name: 'the Champions\' Gate', at: [0, -54] }], rewards: [] })); await page.waitForSelector('#hud .arena-panel .arena-pips'); await page.waitForTimeout(400); }, close: async page => { await page.evaluate(() => window.app.emit('place', 'world')); } },
    fake('locked', '.ow-svc', async () => { await window.app.openWindow('locked', { kind: 'locked', id: 'bandit_strongbox', name: 'Bandit Strongbox', why: 'Locked (hard). Your odds: 20%.', locked: true }); }),
    // the map editor (editor/, 2026-11-26): its own page beside the game, on the same dev world server (/ws/edit).
    // Last, because it leaves the game page. Input: fly forward (desktop W, phone the move stick).
    { name: 'editor', open: async page => { await esc(page); await page.goto(page.url().replace(/prototypes\/oathwild\/.*$/, 'prototypes/oathwild/editor/')); await page.waitForFunction(() => window.gameEye?.state().screen === 'editor' && window.gameEye.state().view === 'ready', null, { timeout: 240000 }); await page.waitForTimeout(3000); },
      live: true, input: ['KeyW:1500', 'wait:400'], inputPhone: async page => {
        const box = await page.locator('.ed-stick').boundingBox(), s = page.locator('.ed-stick'), at = (x, y) => ({ pointerId: 7, clientX: x, clientY: y, isPrimary: true, pointerType: 'touch' });
        await s.dispatchEvent('pointerdown', at(box.x + box.width / 2, box.y + box.height / 2)); await s.dispatchEvent('pointermove', at(box.x + box.width / 2, box.y)); await page.waitForTimeout(1500); await s.dispatchEvent('pointerup', at(box.x + box.width / 2, box.y)); await page.waitForTimeout(300);
      } },
    { name: 'editor-effects', open: async (page, ctx) => { await click(page, '[data-tool="effects"]', ctx); await click(page, '[data-act="zone"]', ctx); await page.waitForTimeout(2500); } },
    { name: 'editor-notes', open: async (page, ctx) => { await click(page, '[data-tool="notes"]', ctx); await page.waitForTimeout(800); } },
    { name: 'editor-map', open: async (page, ctx) => { await click(page, '[data-act="map"]', ctx); await page.waitForSelector('.ed-mapwrap:not([hidden]) canvas'); await page.waitForTimeout(800); }, close: async page => { await page.keyboard.press('Escape'); } },
  ],
};
