// The Classes window — the 2026-11-26 tree rebuild (owner: "the class screen open[s] a tooltip popup as soon as you open
// the menu"; "more choices every tier") and D8 (2026-11-29: "add synergies and passives to the class system, and passive
// points, like Diablo 2's skill tree"):
//   * opening the window (and the level-up window) shows NO tooltip;
//   * the tree is one row per class level, nothing wider than the screen (a phone scrolls down, never sideways);
//   * ranked passives show their ranks (0/5 + pips), raise one rank a point through the real server, and the class
//     tab's points-left badge ticks down at once (owner report #144);
//   * trainings are free: one not reached yet says "Unlocks at level N" and has no Learn button;
//   * a spell's card lists its synergies with live numbers;
//   * the one-time respec message sits on top of Classes and Talents until "Got it".
//   node prototypes/oathwild/tests/ui/classes-look.mjs [--base http://localhost:8401]
// Needs the dev world server (oathwild-dev). Pictures: test-results/oathwild-classes-*.png
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const out = name => new URL(`../../../../test-results/oathwild-classes-${name}.png`, import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); if (!ok) fails.push(`${name} ${detail}`); };

async function enter(page, cls) {
  await page.goto(`${base}/prototypes/oathwild/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async cls => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Tree ' + cls, cls, background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Trees', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  }, cls);
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
  await page.waitForTimeout(2500);
}
const tipShown = page => page.evaluate(() => { const b = document.querySelector('.tipbox'); return !!b && !b.hidden && b.offsetParent !== null && b.textContent.trim().length > 0; });
const closeAll = page => page.evaluate(() => window.app.closeWindows?.() ?? document.querySelector('.ow-win [data-act="close"], .ow-win-close')?.click());

for (const [label, vp, touch] of [['phone', { width: 360, height: 760 }, true], ['desktop', { width: 1280, height: 800 }, false]]) {
  const ctx = await browser.newContext({ viewport: vp, hasTouch: touch, isMobile: touch, deviceScaleFactor: touch ? 2 : 1 });
  const page = await ctx.newPage();
  page.on('pageerror', e => fails.push(`${label}: page error ${e.message}`));
  await enter(page, 'warrior');
  // the level-up window opens with no tooltip either; then two more Warrior levels (Warrior 3)
  await page.evaluate(() => window.app.net.send({ t: 'devXp', levels: 2 }));
  await page.waitForTimeout(1200);
  await page.evaluate(() => window.app.openWindow('levelup'));
  await page.waitForTimeout(400);
  check(`${label}: level-up opens with no tooltip`, !(await tipShown(page)));
  await closeAll(page);
  for (let i = 0; i < 2; i++) { await page.evaluate(() => window.app.act('levelup', { cls: 'warrior', spend: [] })); await page.waitForTimeout(700); }
  await page.waitForFunction(() => window.app.me.char.classLevels.warrior === 3, null, { timeout: 8000 }).catch(() => {});
  await page.evaluate(() => window.app.openWindow('classes', { cls: 'warrior' }));
  await page.waitForTimeout(500);
  check(`${label}: classes opens with no tooltip`, !(await tipShown(page)));
  const L = await page.evaluate(() => {
    const tiers = [...document.querySelectorAll('.cls-tier')];
    const vw = innerWidth;
    const wide = [...document.querySelectorAll('.cls-node, .cls-detail, .ow-respec-note')].filter(n => n.getBoundingClientRect().right > vw + 1).length;
    return { tiers: tiers.length, perTier: tiers.map(t => t.querySelectorAll('.cls-node').length), wide, ranks: document.querySelectorAll('.cls-node.is-rank').length, ranked: document.querySelectorAll('.cls-node.is-ranked .cls-pips').length, unlock: [...document.querySelectorAll('.cls-node.is-prof .cls-unlock')].map(x => x.textContent), paths: document.querySelectorAll('.cls-path, .cls-paths').length };
  });
  check(`${label}: one row per class level`, L.tiers === 10, `${L.tiers} rows, nodes ${L.perTier.join('/')}`);
  check(`${label}: several choices on every row`, L.perTier.every(n => n >= 2));
  check(`${label}: nothing past the right edge`, L.wide === 0, `${L.wide} pieces`);
  check(`${label}: rank II / III icons, ranked passives with pips, no paths`, L.ranks >= 6 && L.ranked >= 6 && !L.paths, JSON.stringify({ ranks: L.ranks, ranked: L.ranked }));
  check(`${label}: a training not reached says "Unlocks at level N"`, L.unlock.some(t => /^Unlocks at level 4$/.test(t)), L.unlock.join(', '));
  await page.screenshot({ path: out(`${label}-open`) });

  // a ranked passive: its card opens under its row, Raise spends one point a rank through the server
  await page.click('.cls-node[data-node="hard_strikes"]');
  await page.waitForTimeout(300);
  const under = await page.evaluate(() => !!document.querySelector('.cls-detail')?.previousElementSibling?.querySelector('[data-node="hard_strikes"]'));
  check(`${label}: the card opens right under its row`, under);
  const badge = () => page.evaluate(() => document.querySelector('.win-classes [data-tab="warrior"] .ow-badge')?.textContent.trim() || '');
  const badge0 = await badge();
  for (let r = 1; r <= 2; r++) {
    await page.click('[data-act="buy"]');
    await page.waitForFunction(r => window.app.me.char.nodes['warrior/hard_strikes'] === r, r, { timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
  }
  const R = await page.evaluate(() => ({ rank: window.app.me.char.nodes['warrior/hard_strikes'] || 0, label: document.querySelector('.cls-node[data-node="hard_strikes"] .cls-ranks')?.textContent, pips: document.querySelectorAll('.cls-node[data-node="hard_strikes"] .cls-pips i.on').length, btn: document.querySelector('[data-act="buy"]')?.textContent.trim() || '', corner: document.querySelector('.cls-detail .tt-rank')?.textContent || '' }));
  check(`${label}: two ranks bought — 2/5, two pips lit, the card's corner says Rank 2 / 5`, R.rank === 2 && R.label === '2/5' && R.pips === 2 && /Rank 2 \/ 5/.test(R.corner), JSON.stringify(R));
  check(`${label}: the next rank is offered`, /Raise to rank 3/.test(R.btn), R.btn);
  const badge1 = await badge();
  check(`${label}: the points-left badge ticks down a point a rank`, badge0 !== '' && (badge1 === '' ? 0 : +badge1) === +badge0 - 2, `"${badge0}" → "${badge1}"`);
  await page.screenshot({ path: out(`${label}-ranked`) });

  // a free training ahead: no Learn button, it says when it unlocks
  await page.click('.cls-node[data-node="prof_plate"]');
  await page.waitForTimeout(300);
  const T = await page.evaluate(() => ({ buy: !!document.querySelector('[data-act="buy"]'), acts: document.querySelector('.cls-detail-acts')?.innerText || '', rows: [...document.querySelectorAll('.cls-detail .tt-rows dt')].map(x => x.textContent) }));
  check(`${label}: a training costs nothing and unlocks by itself`, !T.buy && /Free/.test(T.acts) && T.rows.includes('Unlocks at'), JSON.stringify(T));

  // a spell's synergies, with live numbers (Whirlwind lists Hard Strikes: 2 points in it now)
  await page.click('.cls-node[data-node="whirlwind"]');
  await page.waitForTimeout(300);
  const Y = await page.evaluate(() => { const s = document.querySelector('.cls-detail .tt-syn'); return s ? { text: s.innerText.replace(/\s+/g, ' '), on: !!s.querySelector('.tt-syn-head .is-on') } : null; });
  check(`${label}: the spell card shows "Synergy" with points in it`, !!Y && /Synergy/.test(Y.text) && /Hard Strikes/.test(Y.text) && /2\/5/.test(Y.text) && Y.on, JSON.stringify(Y));
  await page.evaluate(() => document.querySelector('.cls-detail')?.scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: out(`${label}-synergy`) });

  // the one-time respec message (what a hero saved before D8 sees: classes.js cleanNodes sets it; here set on the
  // client to draw it), on Classes and Talents, gone after "Got it"
  await closeAll(page);
  await page.evaluate(() => { window.app.me.char.respecNotice = { v: 2, points: 9 }; window.app.openWindow('classes', { cls: 'warrior' }); });
  await page.waitForTimeout(400);
  const N = await page.evaluate(() => { const n = document.querySelector('.win-classes .ow-respec-note'); const r = n?.getBoundingClientRect(); return n ? { text: n.innerText.replace(/\s+/g, ' '), right: r.right, vw: innerWidth } : null; });
  check(`${label}: the respec message is on top of Classes`, !!N && /points are back/.test(N.text) && /\(9\)/.test(N.text) && N.right <= N.vw + 1, JSON.stringify(N));
  await page.evaluate(() => document.querySelector('.win-classes .ow-respec-note')?.scrollIntoView({ block: 'start' }));
  await page.waitForTimeout(150);
  await page.screenshot({ path: out(`${label}-notice`) });
  await closeAll(page);
  // (the server's 2 s refresh replaces app.me, so the client-drawn message is set again before each window)
  await page.evaluate(() => { window.app.me.char.respecNotice = { v: 2, points: 9 }; window.app.openWindow('talents'); });
  await page.waitForSelector('.win-talents .ow-respec-note', { timeout: 1500 }).catch(() => {});
  const onTalents = await page.evaluate(() => !!document.querySelector('.win-talents .ow-respec-note'));
  check(`${label}: …and on Talents`, onTalents);
  if (onTalents) await page.screenshot({ path: out(`${label}-notice-talents`) });
  // "Got it" at once (the 2 s refresh would take the client-drawn message away by itself): it sends 'notice-seen'
  await closeAll(page);
  await page.evaluate(() => { window.app.me.char.respecNotice = { v: 2, points: 9 }; window.app.openWindow('talents'); });
  await page.waitForSelector('.win-talents [data-act="notice-seen"]', { timeout: 1500 }).catch(() => {});
  const sent = await page.evaluate(() => { const acts = []; const real = window.app.act; window.app.act = (a, f) => { acts.push([a, f]); return real.call(window.app, a, f); }; document.querySelector('.win-talents [data-act="notice-seen"]')?.click(); window.app.act = real; return acts; });
  await page.waitForTimeout(300);
  check(`${label}: "Got it" tells the server and takes it away`, sent.some(([a, f]) => a === 'notice-seen' && f.key === 'respec') && await page.evaluate(() => !document.querySelector('.win-talents .ow-respec-note') && !window.app.me.char.respecNotice), JSON.stringify(sent));
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `\n${fails.length} problem(s)` : '\nall good');
process.exit(fails.length ? 1 : 0);
