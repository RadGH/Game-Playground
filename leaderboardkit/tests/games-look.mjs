// The Leaderboard Kit inside the games that use it (Girderfall, Tower City, Dig and Haul), desktop + phone. The board API
// is stubbed in the browser (nothing reaches a real server): a crowd on every board, runs accepted, forget answered.
// Per game: a finished run before joining is held and the corner prompt slides in; Join (name window) sends it; the
// board opens on the kit's screen with the game's columns; the Settings window has the leaderboard part; the fonts come
// from this site (no fonts.googleapis.com request); no sideways scroll; 0 console errors.
//   node leaderboardkit/tests/games-look.mjs [--only girderfall|towercity|dighaul] [--phone|--desktop]
// → leaderboardkit/shots/games/<game>-<device>-*.png + report.json. Takes the heavy-job lock. Needs the dev page server (8401).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), has = k => args.includes('--' + k);
const only = (() => { const i = args.indexOf('--only'); return i >= 0 ? args[i + 1] : null; })();
const out = 'leaderboardkit/shots/games';
mkdirSync(out, { recursive: true });
const devices = has('phone') ? ['phone'] : has('desktop') ? ['desktop'] : ['desktop', 'phone'];
const base = process.env.LB_BASE || 'http://localhost:8401';
const results = [];
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);

const GAMES = {
  girderfall: {
    ready: () => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading,
    board: 'tower',
    detail: i => ({ stars: 1 + (i % 3), spent: 2400 + i * 37, points: 6200 - i * 90, time: 40 + i * 1.7 }),
    run: { score: { stars: 3, spent: 2500, points: 6100, time: 44.2 }, version: 'look' },
    open: () => window.gameEye.app.openBoard('tower'),
    settings: () => window.gameEye.app.act('settings'),
    measures: 'score',
  },
  towercity: {
    ready: () => window.gameEye?.state().mode === 'title',
    board: 'r1-plain-sunny42',
    detail: i => ({ height: 60 - i * 1.3, pop: 400 - i * 9, points: 4200 - i * 80, damage: 20 + i * 3 }),
    run: { score: { height: 44.1, pop: 260, jobs: 40, beauty: 8, merges: 1, damage: 30, points: 3600, placed: 20, dropped: 22, ticks: 4000, reason: 'done', log: '' }, version: 'look' },
    open: () => window.gameEye.app.act('board', { board: 'r1-plain-sunny42' }),
    settings: () => window.gameEye.app.act('settings'),
    measures: 'height',
  },
  dighaul: {
    ready: () => !!window.gameEye?.app?.lb && window.gameEye.state().mode === 'title',
    board: 'stage-2',
    detail: i => ({ time: 360 + i * 41, lost: i % 7, stage: 2, deepest: 12 + i, delivered: 90 + i }),
    run: { score: { kind: 'stage', time: 470, lost: 3, stage: 2, deepest: 16, delivered: 110, value: 380 }, version: 'look' },
    open: () => window.gameEye.app.act('board', { board: 'stage-2' }),
    settings: () => window.gameEye.app.act('settings'),
    measures: 'time',
  },
};
const NAMES = ['Mole Rat', 'Deep Digger', 'Crane Queen', 'Lumpy', 'Belt Boss', 'Ore Nora', 'Gravel Gus', 'Shaft Sam', 'Pit Pony', 'Rocky Ro', 'Haul Hal', 'Copper Kit', 'Drill Bill', 'Tunnel Tess'];

async function run(game, device) {
  const G = GAMES[game], phone = device === 'phone', tag = `${game}-${device}`;
  const check = (what, ok, detail = '') => { results.push({ game, device, name: what, ok: !!ok, detail }); log(ok ? 'PASS' : 'FAIL', tag, what, detail); };
  const browser = await chromium.launch();
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
  const page = await ctx.newPage(), errors = [], google = [];
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
  page.on('request', r => { if (/fonts\.(googleapis|gstatic)\.com/.test(r.url())) google.push(r.url()); });
  const posted = [];
  await page.route('**/api/**', async route => {
    const u = new URL(route.request().url()), m = route.request().method();
    const json = (o, s = 200) => route.fulfill({ status: s, contentType: 'application/json', body: JSON.stringify(o) });
    if (/\/auth\/(session|user)/.test(u.pathname)) return json({ user: null });
    if (u.pathname.endsWith('/boards/name')) return json({ ok: true, name: u.searchParams.get('name'), reason: null, message: '' });
    if (u.pathname.endsWith('/boards/forget')) return json({ ok: true, removed: 3, games: [game] });
    if (/\/boards\//.test(u.pathname) && m === 'POST') { posted.push(JSON.parse(route.request().postData() || '{}')); return json({ ok: true, improved: { [G.measures]: true }, ranks: { [G.measures]: 4, score: 4 }, of: { [G.measures]: 15, score: 15 }, above: {}, rank: 4 }); }
    if (/\/boards\//.test(u.pathname)) {
      const entries = NAMES.map((n, i) => ({ id: String(i), rank: i + 1, name: n, verified: i % 4 === 1, measure: G.measures, score: { a: 100 - i, b: i }, detail: G.detail(i), at: new Date(Date.now() - i * 864e5).toISOString(), mine: false }));
      const mine = posted.length ? { ...entries[3], name: 'Look Tester', mine: true, verified: false } : null; if (mine) entries[3] = mine;
      return json({ measure: G.measures, total: 14, totalVerified: 4, entries, me: mine, above: mine ? entries[2] : null });
    }
    return json({ error: { code: 'not_found', message: 'stub' } }, 404);
  });
  const shot = async name => page.screenshot({ path: `${out}/${tag}-${name}.png` });
  try {
    await page.goto(`${base}/prototypes/${game}/`);
    await page.waitForFunction(G.ready, null, { timeout: 60000 });
    await page.waitForTimeout(800);
    check('fonts are served from this site', google.length === 0, google.slice(0, 2).join(' '));
    const st = await page.evaluate(() => window.gameEye.app.lb.state);
    check('a new player has not joined', st === 'unset', st);
    // a finished run (sent the way the game sends one)
    const r = await page.evaluate(async ([b, run]) => window.gameEye.app.lb.submit(b, run), [G.board, G.run]);
    check('a run before joining is held on the device', r.held && posted.length === 0, JSON.stringify(r).slice(0, 120));
    await page.waitForSelector('.lb-prompt.lb-in', { timeout: 5000 }); await page.waitForTimeout(300);
    const box = await page.locator('.lb-prompt').boundingBox();
    check('the prompt sits in a corner', !!box && box.height < 190, JSON.stringify(box));
    await shot('1-prompt');
    await page.locator('.lb-prompt [data-lb-p="join"]').click();
    await page.waitForSelector('.lb-name-win input'); await page.fill('.lb-name-win input', 'Look Tester');
    await page.locator('.lb-name-win [type="submit"]').click();
    await page.waitForSelector('.lb-prompt.lb-done', { timeout: 5000 });
    check('Join sends the kept run', posted.length === 1 && posted[0].name === 'Look Tester', JSON.stringify(posted[0] || {}).slice(0, 120));
    await page.waitForTimeout(3000);
    await page.evaluate(G.open);
    await page.waitForSelector('.lb-board .lb-list', { timeout: 6000 }); await page.waitForTimeout(500);
    check('the board opens on the kit with your row', await page.locator('.lb-board .lb-row.mine').count() === 1);
    check('no sideways scroll on the board', !(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)));
    await shot('2-board');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.evaluate(G.settings);
    await page.waitForSelector('[data-lbset] .lb-switch', { timeout: 5000 });
    await page.evaluate(() => document.querySelector('[data-lbset]').scrollIntoView({ block: 'center' })); await page.waitForTimeout(300);
    check('Settings has the leaderboard part, switched on', await page.locator('[data-lbset] .lb-switch[aria-checked="true"]').count() === 1);
    await shot('3-settings');
    check('no console errors', errors.length === 0, errors.join(' | '));
  } catch (e) { check('ran to the end', false, String(e).slice(0, 300)); await shot('x-error').catch(() => {}); }
  finally { await browser.close(); }
}

for (const g of Object.keys(GAMES).filter(g => !only || g === only)) for (const d of devices) await run(g, d);
writeFileSync(`${out}/report${only ? `-${only}` : ''}.json`, JSON.stringify({ at: new Date().toISOString(), results }, null, 1));
const bad = results.filter(r => !r.ok);
log(`${results.length - bad.length}/${results.length} passed`);
process.exit(bad.length ? 1 : 0);
