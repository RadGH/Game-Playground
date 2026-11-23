// Every Wyrmroad screen on a desktop and a phone, for tools/walk-screens.mjs (strict: a new game from 2026-11-15 —
// small or low-contrast text, overlapping text, controls that do nothing and frozen screens all fail).
const anyOpen = page => page.evaluate(() => !!document.querySelector('.wr-sheet, .modal, .wn-modal, .cr-modal'));
const esc = async page => { for (let i = 0; i < 5 && await anyOpen(page); i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); } };
const screen = (page, name, ms = 60000) => page.waitForFunction(n => window.gameEye?.state().screen === n, name, { timeout: ms });
const go = (name, opts) => async page => { await esc(page); await page.evaluate(([n, o]) => window.app.go(n, o), [name, opts || {}]); await screen(page, name); await page.waitForTimeout(900); };
const click = async (page, sel, ctx) => { const l = page.locator(sel).first(); if (ctx?.phone) await l.tap(); else await l.click(); };
const menu = (name, act, wait) => ({
  name,
  open: async (page, ctx) => { await esc(page); await click(page, '#ui [data-act="menu"], #ui .wr-pause-btn', ctx); await page.waitForSelector('.wr-menu'); await click(page, `.wr-menu [data-act="${act}"]`, ctx); if (wait) await page.waitForSelector(wait, { timeout: 15000 }); await page.waitForTimeout(500); },
  close: esc,
});
const hero = () => window.app.save.heroes[0]?.id;
// a touch player's real input: drag the stick right, then tap Attack
const stickRight = async page => {
  const box = await page.locator('.wr-stick').boundingBox();
  const s = page.locator('.wr-stick'), at = (x, y) => ({ pointerId: 9, clientX: x, clientY: y, isPrimary: true, pointerType: 'touch' });
  await s.dispatchEvent('pointerdown', at(box.x + box.width / 2, box.y + box.height / 2));
  await s.dispatchEvent('pointermove', at(box.x + box.width, box.y + box.height / 2));
  await page.waitForTimeout(900);
  await s.dispatchEvent('pointerup', at(box.x + box.width, box.y + box.height / 2));
  await page.locator('.wr-tb-attack').tap();
  await page.waitForTimeout(300);
};

export default {
  path: 'prototypes/wyrmroad/',
  strict: true,
  budgetSec: 2100,   // 1272 s alone with the high-detail models (2026-11-23); under load it ran past 1500
  ignoreErrors: [/api\/(report|inbox)/, /Failed to load resource/, /KHR_parallel_shader_compile/, /PCFSoftShadowMap/, /rgs\.|games\.radgh\.com/],
  // a first start asks which character models to use (js/ui/models.js); the walk picks High detail, so every screen after
  // it is walked with the high-detail models (the legacy ones are the round-1/2 walk, unchanged)
  ready: async page => { await page.waitForFunction(() => window.gameEye?.state().screen === 'models' && window.gameEye.state().view === 'ready', null, { timeout: 120000 }); await page.waitForTimeout(2500); },
  screens: [
    { name: 'models', settle: 800,
      input: async (page, ctx) => { if (ctx.phone) await page.locator('[data-models="legacy"] .wr-model-text').hover(); else { await page.keyboard.press('ArrowRight'); } await page.waitForTimeout(300); } },
    { name: 'title', open: async (page, ctx) => { await click(page, '[data-models="hd"]', ctx); await screen(page, 'title'); await page.waitForFunction(() => [...window.app.view.actors.actors.values()].filter(a => a.body?.hd).length >= 4, null, { timeout: 90000 }); await page.waitForTimeout(1500); },
      settle: 800, live: true },
    { name: 'title-menu', open: async (page, ctx) => { await click(page, '#ui [data-act="menu"]', ctx); await page.waitForSelector('.wr-menu'); }, close: esc },
    { name: 'settings', open: async (page, ctx) => { await click(page, '#ui [data-act="settings"]', ctx); await page.waitForSelector('.wr-settings'); },
      input: async (page, ctx) => { await click(page, '.wr-settings [data-flag="shake"]', ctx); await click(page, '.wr-settings [data-act="controls"]', ctx); await page.waitForTimeout(300); }, close: esc },
    { name: 'settings-models', open: async (page, ctx) => { await click(page, '#ui [data-act="settings"]', ctx); await page.waitForSelector('.wr-settings [data-models]'); },
      // switch to Legacy and back: the line-up behind rebuilds live, and the setting is kept
      input: async (page, ctx) => { await click(page, '.wr-settings [data-models="legacy"]', ctx); await page.waitForFunction(() => [...window.app.view.actors.actors.values()].every(a => a.body?.kind === 'chibi'), null, { timeout: 90000 }); await page.waitForTimeout(500); },
      close: async (page, ctx) => { await click(page, '.wr-settings [data-models="hd"]', ctx); await page.waitForFunction(() => window.app.settings.models === 'hd' && [...window.app.view.actors.actors.values()].every(a => a.body?.hd), null, { timeout: 90000 }); await esc(page); } },
    { name: 'controls', open: async (page, ctx) => { await click(page, '#ui [data-act="menu"]', ctx); await page.waitForSelector('.wr-menu'); await click(page, '.wr-menu [data-act="controls"]', ctx); await page.waitForSelector('.wr-controls .wr-ctl-body > *'); },
      input: async (page, ctx) => { await click(page, '[data-ctab="pad"]', ctx); await page.waitForTimeout(200); }, close: esc },
    { name: 'whats-new', open: async (page, ctx) => { await click(page, '#ui [data-act="whatsnew"]', ctx); await page.waitForSelector('.wn-modal'); await page.waitForTimeout(300); }, close: esc },
    { name: 'credits', open: async (page, ctx) => { await click(page, '#ui [data-act="credits"]', ctx); await page.waitForSelector('.cr-modal .cr-list li'); await page.evaluate(() => document.querySelectorAll('.cr-modal .cr-list li').forEach(n => n.setAttribute('data-lint-skip', ''))); }, close: esc },
    menu('report', 'report', '.wr-report textarea'),
    { name: 'creator', open: async (page, ctx) => { await click(page, '[data-act="new"]', ctx); await screen(page, 'creator'); await page.waitForTimeout(3500); },
      input: async (page, ctx) => { await click(page, '[data-cls="arcanist"]', ctx); await page.waitForTimeout(2500); } },
    { name: 'creator-face', open: async (page, ctx) => { await click(page, '[data-tab="face"]', ctx); await page.waitForTimeout(600); },
      input: async (page, ctx) => { await click(page, '[data-row="eyes"] [data-step="1"]', ctx); await page.waitForTimeout(400); } },
    { name: 'creator-hair', open: async (page, ctx) => { await click(page, '[data-tab="hair"]', ctx); await page.waitForTimeout(600); },
      input: async (page, ctx) => { await click(page, '[data-row="hair"] [data-step="1"]', ctx); await page.waitForTimeout(1500); } },
    { name: 'creator-body', open: async (page, ctx) => { await click(page, '[data-tab="body"]', ctx); await page.waitForTimeout(600); },
      input: async (page, ctx) => { await click(page, '[data-toggle="form"][data-v="fem"]', ctx); await page.waitForTimeout(1500); } },
    { name: 'creator-list', open: async (page, ctx) => { await click(page, '[data-tab="hair"]', ctx); await click(page, '[data-list="hair"]', ctx); await page.waitForSelector('.wr-pick-grid'); }, close: esc },
    { name: 'map', open: async (page, ctx) => { await click(page, '[data-act="create"]', ctx); await screen(page, 'map'); await page.waitForTimeout(1200); },
      input: async (page, ctx) => { await click(page, '[data-ch="saltmere"]', ctx); await page.waitForTimeout(400); },
      close: async (page, ctx) => { await click(page, '[data-ch="millbrook"]', ctx); } },
    { name: 'peddler', open: async (page, ctx) => { await click(page, '.wr-map-foot [data-act="peddler"]', ctx); await page.waitForSelector('.wr-shop .wr-cell'); },
      input: async (page, ctx) => { await click(page, '.wr-shop [data-from="shop"]', ctx); await page.waitForTimeout(300); }, close: esc },
    { name: 'bag', open: async (page, ctx) => { await page.evaluate(() => { const h = window.app.save.heroes[0]; h.gold = 400; h.bag.push({ uid: 'walk1', base: 'briarwood_duelist_weapon', rarity: 'rare', bonus: [{ stat: 'crit', v: 2 }] }, { uid: 'walk2', base: 'leg_bellbreaker', rarity: 'legendary', bonus: [{ stat: 'power', v: 4 }] }); }); await click(page, '.wr-map-foot [data-act="bag"]', ctx); await page.waitForSelector('.wr-inv .wr-slot'); await page.waitForTimeout(2500); },
      input: async (page, ctx) => { await click(page, '.wr-bag [data-uid]', ctx); await page.waitForTimeout(400); }, close: esc },
    { name: 'spells', open: async (page, ctx) => { await click(page, '.wr-map-foot [data-act="spells"]', ctx); await page.waitForSelector('.wr-spell-card'); },
      input: async (page, ctx) => { await click(page, '.wr-spell-slot[data-slot="1"]', ctx); await page.waitForTimeout(200); }, close: esc },
    { name: 'story', open: async (page, ctx) => { await click(page, '[data-act="start"]', ctx); await screen(page, 'story'); await page.waitForTimeout(2500); },
      input: ['Space', 'Space', 'wait:600'], inputPhone: async page => { await page.locator('.wr-story-box').tap(); await page.locator('.wr-story-box').tap(); await page.waitForTimeout(600); } },
    { name: 'play', open: async (page, ctx) => { await click(page, '[data-act="skip"]', ctx); await screen(page, 'play'); await page.waitForFunction(() => window.gameEye.state().players.length > 0); await page.waitForTimeout(3000); },
      live: true, input: ['KeyD:900', 'Space', 'wait:300'], inputPhone: stickRight },
    { name: 'pause', open: async (page, ctx) => { await click(page, '.wr-pause-btn', ctx); await page.waitForSelector('.wr-menu'); }, close: esc },
    menu('play-bag', 'bag', '.wr-inv .wr-slot'),
    menu('play-spells', 'spells', '.wr-spell-card'),
    { name: 'results', open: async page => { await esc(page); await page.evaluate(() => window.gameEye.test.win()); await screen(page, 'results', 30000); await page.waitForTimeout(2500); },
      input: async (page, ctx) => { await click(page, '[data-vote="down"]', ctx); await page.waitForTimeout(300); } },
    { name: 'outro', open: async (page, ctx) => { await click(page, '.wr-results-foot [data-act="next"]', ctx); await screen(page, 'story'); await page.waitForTimeout(2500); },
      input: ['Space', 'Space', 'wait:600'], inputPhone: async page => { await page.locator('.wr-story-box').tap(); await page.locator('.wr-story-box').tap(); await page.waitForTimeout(600); } },
    { name: 'map-cleared', open: async (page, ctx) => { await click(page, '[data-act="skip"]', ctx); await screen(page, 'map'); await page.waitForTimeout(1200); } },
    { name: 'lost', open: async page => { await page.evaluate(id => window.app.go('play', { chapter: 'thornwood', party: [{ pid: 'p1', device: 'solo', heroId: id, color: '#f0b04a' }], leadId: id }), await page.evaluate(hero)); await screen(page, 'play'); await page.waitForTimeout(2500); await page.evaluate(() => window.gameEye.test.lose()); await page.waitForSelector('.wr-lost', { timeout: 20000 }); await page.waitForTimeout(500); },
      close: async (page, ctx) => { await click(page, '.wr-lost [data-act="map"]', ctx); await screen(page, 'map'); } },
    // ---- Acts II/III (batch 2): a pre-boss scene on the street, the boss pair's two bars, the ending card, the act map
    { name: 'boss-scene', open: async page => {
        await esc(page);
        await page.evaluate(id => { const H = window.app.hero(id); H.level = Math.max(H.level, 16); window.app.go('play', { chapter: 'homefront', party: [{ pid: 'p1', device: 'solo', heroId: id, color: '#f0b04a' }], leadId: id }); }, await page.evaluate(hero));
        await screen(page, 'play'); await page.waitForFunction(() => document.querySelector('.wr-stage-cover')?.hidden, null, { timeout: 60000 });
        // straight to the boss fight's door: the scene holds the street there
        await page.evaluate(() => { const G = window.app.session.G, k = G.ch.sections.findIndex(s => s.boss); G.secI = k; G.phase = 'walk'; G.foes = G.foes.filter(f => f.team === 0); const at = G.ch.sections[k].at; G.camX = at - 4; for (const h of G.heroes) { h.x = h.px = at - 1; } });
        await page.waitForSelector('.wr-bscene', { timeout: 15000 }); await page.waitForTimeout(800);
      },
      input: async (page, ctx) => { await click(page, '.wr-bscene [data-bs="next"]', ctx); await page.waitForTimeout(600); } },   // finishes the first line
    { name: 'boss-pair', open: async (page, ctx) => { if (await page.locator('.wr-bscene [data-bs="skip"]').count()) await click(page, '.wr-bscene [data-bs="skip"]', ctx); await page.waitForFunction(() => document.querySelectorAll('.wr-bosses .wr-bossbar').length === 2, null, { timeout: 20000 }); await page.waitForTimeout(1500); },
      live: true },
    { name: 'ending-results', open: async page => {
        await esc(page);
        await page.evaluate(id => { const H = window.app.hero(id); H.story.done = ['millbrook', 'thornwood', 'saltmere', 'greyspire', 'spine', 'crownhollow', 'brokenreach', 'underway', 'bellwater', 'halvenhold', 'wyrmback']; H.story.choices = { act1: 'free', act2: 'bond' }; window.app.go('play', { chapter: 'undermaw', party: [{ pid: 'p1', device: 'solo', heroId: id, color: '#f0b04a' }], leadId: id }); }, await page.evaluate(hero));
        await screen(page, 'play'); await page.waitForFunction(() => document.querySelector('.wr-stage-cover')?.hidden, null, { timeout: 60000 });
        await page.evaluate(() => window.gameEye.test.win());
        await screen(page, 'results', 30000); await page.waitForSelector('.wr-ending-card'); await page.waitForTimeout(2000);
      } },
    { name: 'map-act3', open: go('map'), settle: 1500,
      input: async (page, ctx) => { await click(page, '[data-actn="2"]', ctx); await page.waitForTimeout(600); } },
    { name: 'map-other-road', open: async (page, ctx) => { await click(page, '.wr-map-hit-other', ctx); await page.waitForTimeout(500); } },
    { name: 'choice', open: async page => { await page.evaluate(id => window.app.go('story', { scene: 'ch6_outro', chapter: 'crownhollow', heroId: id }), await page.evaluate(hero)); await screen(page, 'story'); await page.waitForTimeout(1200); await page.locator('[data-act="skip"]').first().click(); await page.waitForSelector('.wr-choice'); await page.waitForTimeout(300); } },
    { name: 'ending', open: async (page, ctx) => { await click(page, '[data-pick="free"]', ctx); await page.waitForFunction(() => document.querySelector('.wr-story')?.dataset.scene === 'end_free'); await page.waitForTimeout(2000); } },
    { name: 'heroes', open: go('heroes'), settle: 2500 },
    { name: 'join', open: go('join'),
      input: ['KeyF', 'wait:900'], inputPhone: async page => { await page.locator('[data-join="touch"]').first().tap(); await page.waitForTimeout(900); } },
    { name: 'join-two', open: async (page, ctx) => { if (ctx.phone) await page.locator('[data-join="kb"]').first().tap(); else await page.keyboard.press('KeyK'); await page.waitForTimeout(1200); }, close: go('title') },
    { name: 'tuning', open: async page => { await page.keyboard.press('Backquote'); await page.waitForTimeout(500); await page.evaluate(() => document.querySelectorAll('.tune-list .tune-group').forEach(n => n.setAttribute('data-lint-skip', ''))); },   /* the shared panel's own list scrolls under its footer */ close: async page => { await page.keyboard.press('Backquote'); await page.waitForTimeout(300); } },
  ],
};
