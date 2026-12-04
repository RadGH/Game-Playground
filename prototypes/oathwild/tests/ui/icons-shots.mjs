// Icon Kit pictures in a real page (2026-12-04: class-tree abilities are painted pictures with no frame / ring / plate;
// before that, owner 2026-11-27: "use the Hairline frame for Oathwild with class colors",
// passives "like a buff", items in a square rarity frame; lessons rule 85: icons never squeezed or off centre).
// A new hero joins, gets a few magic items (dev-only devGold), and the page is checked on a desktop and a 360x740
// phone: the action bar, the spellbook, the class tree and the bag. Every kit icon in them is MEASURED: square (not
// squeezed), its glyph centred in it, and an action-bar icon centred in its slot. Pictures of each.
//   flock /tmp/oathwild-browser.lock node prototypes/oathwild/tests/ui/icons-shots.mjs [--base http://localhost:8401] [--only phone|desktop]
//   Pictures: prototypes/oathwild/shots/icons/<desktop|phone>-<bar|spellbook|classes|bag>.png
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', '');
const OUT = fileURLToPath(new URL('../../shots/icons/', import.meta.url)); mkdirSync(OUT, { recursive: true });
const VIEWS = { desktop: { viewport: { width: 1280, height: 800 } }, phone: { viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 } };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const fails = [];
const t0 = Date.now(), log = s => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`);

/** Every kit icon under `root`: size, squareness, glyph centring, and (when `slot` is given) centring in its slot. */
const measure = (page, root, slot = null) => page.evaluate(([root, slot]) => {
  const out = [];
  for (const ik of document.querySelectorAll(`${root} .ik`)) {
    const r = ik.getBoundingClientRect();
    if (!r.width) continue;
    const g = ik.querySelector('.ik-glyph')?.getBoundingClientRect();
    const s = slot ? ik.closest(slot)?.getBoundingClientRect() : null;
    out.push({
      w: r.width, h: r.height, passive: ik.classList.contains('is-passive'), item: ik.classList.contains('ik-item'),
      frame: !!ik.querySelector('.ik-frame'), hair: ik.classList.contains('ik-f-line'),
      picture: ik.classList.contains('ik-picture'), plate: !!ik.querySelector('.ik-plate'),
      gdx: g ? (g.left + g.width / 2) - (r.left + r.width / 2) : 0, gdy: g ? (g.top + g.height / 2) - (r.top + r.height / 2) : 0,
      sdx: s ? (r.left + r.width / 2) - (s.left + s.width / 2) : 0, sdy: s ? (r.top + r.height / 2) - (s.top + s.height / 2) : 0,
    });
  }
  return out;
}, [root, slot]);
function judge(tag, where, list, { min = 1, size = null, passive = false, items = false, pictures = false } = {}) {
  if (list.length < min) { fails.push(`${tag} ${where}: ${list.length} kit icons (wanted ${min}+)`); return; }
  for (const [i, m] of list.entries()) {
    const id = `${tag} ${where} #${i}`;
    if (Math.abs(m.w - m.h) > 0.5) fails.push(`${id}: squeezed ${m.w.toFixed(1)}x${m.h.toFixed(1)}`);
    if (size && Math.abs(m.w - size) > 0.5) fails.push(`${id}: ${m.w.toFixed(1)} px, wanted ${size}`);
    if (Math.hypot(m.gdx, m.gdy) > 0.75) fails.push(`${id}: glyph off centre by ${m.gdx.toFixed(2)},${m.gdy.toFixed(2)} px`);
    if (Math.hypot(m.sdx, m.sdy) > 1.01) fails.push(`${id}: icon off centre in its slot by ${m.sdx.toFixed(2)},${m.sdy.toFixed(2)} px`);
    if (m.passive && m.frame) fails.push(`${id}: a passive with a frame`);
    // a class-tree ability is its painted picture as is (K7b 2026-12-04, owner: no UI chrome): no frame, ring or plate
    if (m.picture && (m.frame || m.plate)) fails.push(`${id}: a painted ability picture with a frame or plate round it`);
    if (!m.passive && !m.item && !m.hair && !m.picture) fails.push(`${id}: a spell that is neither a painted picture nor the hairline look`);
  }
  if (passive && !list.some(m => m.passive)) fails.push(`${tag} ${where}: no passive look anywhere`);
  if (pictures && list.some(m => !m.item && !m.passive && !m.picture)) fails.push(`${tag} ${where}: an ability without its painted picture`);
  if (items && !list.some(m => m.item)) fails.push(`${tag} ${where}: no item icons`);
  log(`  ${where}: ${list.length} icons measured (${list.filter(m => m.picture).length} painted pictures, ${list.filter(m => m.passive).length} passive, ${list.filter(m => m.item).length} items)`);
}

for (const [tag, opts] of Object.entries(VIEWS)) {
  if (only && only !== tag) continue;
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|KHR_parallel|GPU stall|api\/(report|inbox)|rgs\.|:8600/.test(m.text())) errors.push(m.text()); });
  await page.goto(`${base}/prototypes/oathwild/?quality=low`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
  await page.evaluate(async () => {
    const app = window.app;
    const c = await app.net.request({ t: 'charNew', name: 'Icon Check', cls: 'mage', background: 'farmhand', attributes: { str: 10, dex: 13, con: 13, int: 15, wis: 12, cha: 8 }, look: { body: 'female' } }, 'chars');
    const w = await app.net.request({ t: 'worldNew', name: 'Icons', public: false }, 'worlds');
    app.net.world = w.made; app.net.char = c.made;
    const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
    app.go('play', { enter: e });
  });
  await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 180000 });
  await page.waitForSelector('.hud-slot .ik', { timeout: 60000 }).catch(() => fails.push(`${tag}: the action bar never got kit icons`));
  await page.evaluate(() => { window.app.net.send({ t: 'devGold', n: 50, magic: 6 }); window.app.net.send({ t: 'devXp', levels: 4 }); });
  await page.waitForFunction(() => (window.app.me?.char?.bag || []).length >= 4, null, { timeout: 30000 }).catch(() => fails.push(`${tag}: no items arrived`));
  await page.waitForTimeout(1500);
  log(`${tag}: in the world`);

  judge(tag, 'action bar', await measure(page, '.hud-slots', '.hud-slot'), { size: tag === 'phone' ? 42 : 50, pictures: true });
  {   // (a clip, not an element shot: the world keeps the page "unstable" for Playwright's element wait)
    const b = await page.locator('.hud-slots').boundingBox();
    if (b) await page.screenshot({ path: `${OUT}${tag}-bar.png`, clip: { x: Math.max(0, b.x - 6), y: Math.max(0, b.y - 6), width: b.width + 12, height: b.height + 12 }, timeout: 120000 });
  }

  const win = async (id, where, o) => {
    await page.evaluate(w => window.app.openWindow(w), id);
    const ok = await page.waitForSelector(`.win-${id} .ik`, { timeout: 30000 }).then(() => true).catch(() => false);
    if (!ok) { fails.push(`${tag} ${where}: the window did not open with kit icons (${await page.evaluate(() => [...document.querySelectorAll('.ow-win')].map(w => w.className).join(' / '))})`); return; }
    await page.waitForTimeout(800);   // the pictures decode
    await page.screenshot({ path: `${OUT}${tag}-${id}.png`, timeout: 120000 });
    judge(tag, where, await measure(page, `.win-${id}`), o);
    await page.evaluate(() => { for (const b of document.querySelectorAll('.ow-win .ow-win-x, .ow-win [aria-label="Close"]')) b.click(); });
    await page.waitForFunction(() => !document.querySelector('.ow-win'), null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(400);
  };
  await win('spellbook', 'spellbook', { pictures: true });
  await win('classes', 'class tree', { passive: true });
  await win('bag', 'bag', { items: true });
  if (errors.length) fails.push(`${tag}: page errors: ${errors.slice(0, 4).join(' | ')}`);
  await ctx.close();
}
await browser.close();
console.log(fails.length ? `FAIL\n  ${fails.slice(0, 40).join('\n  ')}${fails.length > 40 ? `\n  …and ${fails.length - 40} more` : ''}` : 'icons: all centred and square, no page errors');
process.exit(fails.length ? 1 : 0);
