// Phone checks for the 2026-11-25 live reports #126-#128 (owner, on an iPhone):
//   * the touch buttons: no Block, no Run; Dodge, Use and a big Attack, inside the screen and over nothing else
//     (the stick, the action bar, each other) at 360, 390 and 402 px wide;
//   * a shield block reaches the screen: a hit event with `blocked` (the server's own shape) draws "Blocked N";
//   * the level-up window: read before you spend — tapping a node opens its full card with a separate "Spend a point",
//     nothing is spent by the tap; spending, the attribute card and Confirm then go through the real server.
//   node prototypes/oathwild/tests/ui/levelup-look.mjs [--base http://localhost:8401] [--widths 360,390,402]
// Needs the dev world server (oathwild-dev: devXp is a dev-build message). Pictures: test-results/oathwild-phone-*.png
import { chromium } from 'playwright';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), widths = arg('widths', '360,390,402').split(',').map(Number);
const out = name => new URL(`../../../../test-results/oathwild-phone-${name}.png`, import.meta.url).pathname;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} ${detail}`); if (!ok) fails.push(`${name} ${detail}`); };

async function enter(page, cls) {
  await page.goto(`${base}/prototypes/oathwild/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async cls => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Look ' + cls, cls, background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Look', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
    app.on('s', m => { if (Number.isFinite(m.wt)) window.__wtOff = m.wt - performance.now() / 1000; });
  }, cls);
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
  await page.waitForTimeout(3000);
}

const overlap = (a, b) => a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;

for (const width of widths) {
  const ctx = await browser.newContext({ viewport: { width, height: width < 380 ? 640 : 700 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', e => fails.push(`${width}: page error ${e.message}`));
  await enter(page, 'warrior');
  // ---- the touch buttons
  const L = await page.evaluate(() => {
    const box = el => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const tb = [...document.querySelectorAll('.hud-tb')].filter(b => b.offsetParent).map(b => ({ id: b.dataset.tb, ...box(b) }));
    const slots = [...document.querySelectorAll('.hud-slot:not(.empty)')].filter(b => b.offsetParent).map(b => ({ id: 'slot' + b.dataset.slot, ...box(b) }));
    return { tb, slots, stick: box(document.querySelector('.hud-stick')), vw: innerWidth, vh: innerHeight };
  });
  const ids = L.tb.map(b => b.id).sort().join(',');
  check(`${width}px: the touch buttons are Attack and Dodge (Use is the on-screen prompt since 2026-11-26)`, ids === 'attack,dodge', ids);
  for (const b of L.tb) {
    check(`${width}px: ${b.id} inside the screen`, b.x >= 0 && b.y >= 0 && b.x + b.w <= L.vw && b.y + b.h <= L.vh);
    check(`${width}px: ${b.id} is big enough to hit`, b.w >= 56 && b.h >= 56, `${Math.round(b.w)}x${Math.round(b.h)}`);
    for (const o of [...L.tb.filter(x => x.id < b.id), { id: 'stick', ...L.stick }, ...L.slots]) check(`${width}px: ${b.id} clear of ${o.id}`, !overlap(b, o));
  }
  check(`${width}px: the action bar is on screen`, L.slots.length > 0 && L.slots.every(s => s.y + s.h <= L.vh));
  await page.screenshot({ path: out(`hud-${width}`) });

  if (width === widths[1] || widths.length === 1) {
    // ---- a block reaches the screen through the real event handler (the server's hit event shape)
    const blocked = await page.evaluate(async () => {
      const app = window.app, me = window.gameEye.state().me.id;
      app.emit('s', { wt: performance.now() / 1000 + (window.__wtOff || 0), u: [], ev: [{ t: 'hit', from: me, to: me, amount: 3, blocked: 5, crit: false, element: 'physical', spell: null, absorbed: 0 }] });
      await new Promise(r => setTimeout(r, 120));
      return [...document.querySelectorAll('.hud-num.block')].map(n => n.textContent);
    });
    check('a blocked hit shows "Blocked N" over the hero', blocked.some(t => /^Blocked 5$/.test(t)), JSON.stringify(blocked));
    // ---- the character sheet says what a shield needs
    await page.evaluate(() => window.app.openWindow('sheet'));
    await page.waitForSelector('.win-sheet, .ow-win');
    const sheetText = await page.evaluate(() => document.querySelector('.ow-win')?.innerText || '');
    check('the sheet shows Block chance', /Block chance/.test(sheetText));
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);

    // ---- level up: look first, then spend
    const lvl0 = await page.evaluate(() => window.app.me.char.level);
    await page.evaluate(() => window.app.net.send({ t: 'devXp', levels: 1 }));
    await page.waitForFunction(() => (window.app.me?.pending || 0) > 0, null, { timeout: 20000 });
    await page.evaluate(() => window.app.openWindow('levelup'));
    await page.waitForSelector('.win-levelup .lu-class');
    await page.screenshot({ path: out('levelup-1-classes') });
    await page.locator('.win-levelup .lu-class:not(.is-locked)').first().tap();
    await page.waitForSelector('.win-levelup .lu-node');
    const before = await page.evaluate(() => ({ spendButtons: document.querySelectorAll('.win-levelup [data-act="spend"]').length, cards: document.querySelectorAll('.win-levelup .lu-detail .tt').length, left: document.querySelector('.lu-left')?.textContent }));
    check('no spend button and no card before a node is picked', before.spendButtons === 0 && before.cards === 0, JSON.stringify(before));
    await page.screenshot({ path: out('levelup-2-tree') });
    // the first node that can still take a rank (reading any of them spends nothing)
    let nodeId = null;
    for (const id of await page.$$eval('.win-levelup .lu-node:not(.is-locked)', l => l.map(b => b.dataset.node))) {
      const b = page.locator(`.win-levelup .lu-node[data-node="${id}"]`);
      if (!(await page.locator('.win-levelup .lu-detail').count()) || (await b.getAttribute('aria-expanded')) !== 'true') await b.tap();
      await page.waitForTimeout(250);
      if (await page.locator('.win-levelup .lu-detail [data-act="spend"]').count()) { nodeId = id; break; }
    }
    check('a node that can take a rank was found', !!nodeId);
    const picked = await page.evaluate(() => {
      const d = document.querySelector('.win-levelup .lu-detail');
      const r = d?.getBoundingClientRect();
      return { title: d?.querySelector('.tt-title')?.textContent || '', lines: d?.querySelectorAll('.tt-lines p, .tt-rows dt').length || 0, spend: !!d?.querySelector('[data-act="spend"]'), added: document.querySelectorAll('.lu-node.is-added').length, left: document.querySelector('.lu-left')?.textContent, inView: r ? r.top < innerHeight && r.bottom > 0 : false };
    });
    check('tapping a node opens its full card with a Spend button, and spends nothing', picked.title && picked.lines > 0 && picked.spend && picked.added === 0 && picked.left === before.left && picked.inView, JSON.stringify(picked));
    await page.screenshot({ path: out('levelup-3-card') });
    await page.locator('.win-levelup .lu-detail [data-act="spend"]').tap(); await page.waitForTimeout(300);
    const spent = await page.evaluate(() => ({ added: document.querySelectorAll('.lu-node.is-added').length, left: document.querySelector('.lu-left')?.textContent, undo: !!document.querySelector('.lu-detail [data-act="unspend"]') }));
    check('Spend a point adds one rank (and offers it back)', spent.added === 1 && spent.left !== before.left && spent.undo, JSON.stringify(spent));
    // #152: no attribute picker here — the point is banked for the Character sheet, Confirm never waits for it
    const noAttr = await page.evaluate(() => ({ pickers: document.querySelectorAll('.win-levelup .lu-attr').length, confirm: !document.querySelector('.win-levelup [data-act="confirm"]')?.disabled }));
    check('level up asks for no attribute point and Confirm is ready (#152)', noAttr.pickers === 0 && noAttr.confirm, JSON.stringify(noAttr));
    await page.screenshot({ path: out('levelup-4-spent') });
    await page.locator('.win-levelup [data-act="confirm"]').tap();
    await page.waitForFunction(l => window.app.me.char.level > l, lvl0, { timeout: 20000 }).catch(() => {});
    const after = await page.evaluate(n => { const c = window.app.me.char; return { level: c.level, rank: Object.entries(c.nodes || {}).find(([k]) => k.endsWith('/' + n))?.[1] || 0 }; }, nodeId);
    check('Confirm levels up with the point spent on the server', after.level === lvl0 + 1 && after.rank >= 1, JSON.stringify(after));
  }
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `FAIL\n  ${fails.join('\n  ')}` : 'ok: touch buttons tidy at every width, block shows, level-up reads before it spends');
process.exit(fails.length ? 1 : 0);
