// Real controls in a real browser (lessons rules 26, 31): the keys a player presses, the taps a phone player makes, and
// a (mocked) game controller — each must change the game, not just call a function.
//   W walks the hero UP the screen, S down, D right; with the default keyboard-and-mouse layout (owner #93) a left click
//   on the street swings, a right click is Heavy (and never opens the browser menu), 1 casts, holding 1 sends the held
//   flag a channelled spell reads; the keys-only layout picked in Settings swings with J; the pointer hides when keys are
//   used and comes back when the mouse moves (#94); Esc pauses; on a phone the stick walks and the Attack / Jump buttons
//   act; a controller pressing A on Local co-op takes a seat beside the keyboard player.
//   node prototypes/wyrmroad/tests/controls-browser.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
import { chooseModels } from './models-choice.mjs';

const args = process.argv.slice(2);
const BASE = (args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401').replace(/\/$/, '');
const URL = `${BASE}/prototypes/wyrmroad/`;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0, passes = 0;
const ok = (cond, msg) => { if (cond) { passes++; console.log('  ok  ', msg); } else { fails++; console.log('  FAIL', msg); } };
const errors = [];

// a fake controller the page can see (navigator.getGamepads), pressed from the test
const PAD = () => {
  const pad = { id: 'Test pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = pad; navigator.getGamepads = () => [pad, null, null, null];
};
const press = async (page, i, ms = 450) => { await page.evaluate(i => { window.__pad.buttons[i] = { pressed: true, value: 1 }; }, i); await page.waitForTimeout(ms); await page.evaluate(i => { window.__pad.buttons[i] = { pressed: false, value: 0 }; }, i); await page.waitForTimeout(80); };

async function open(phone) {
  const ctx = await b.newContext({ viewport: phone ? { width: 402, height: 780 } : { width: 1280, height: 800 }, isMobile: phone, hasTouch: phone });
  await ctx.addInitScript(PAD);
  await chooseModels(ctx);
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|api\/(report|inbox)/.test(m.text())) errors.push(m.text()); });
  page.on('dialog', d => { errors.push('popup: ' + d.message()); d.dismiss(); });
  await page.goto(URL);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title' && window.gameEye.state().view === 'ready', null, { timeout: 120000 });
  // a hero, made the way a player makes one
  await (phone ? page.locator('[data-act="new"]').tap() : page.locator('[data-act="new"]').click());
  await page.waitForFunction(() => window.gameEye.state().screen === 'creator');
  await (phone ? page.locator('[data-act="create"]').tap() : page.locator('[data-act="create"]').click());
  await page.waitForFunction(() => window.gameEye.state().screen === 'map');
  return { ctx, page };
}
const me = page => page.evaluate(() => { const h = window.app.session.G.heroes[0], p = window.app.view.project(h.x, 1, h.z); return { x: h.x, z: h.z, sx: p.x, sy: p.y, state: h.state }; });
const moves = page => page.evaluate(() => (window.app.recent || []).filter(e => e.type === 'move' && e.id === window.app.session.G.heroes[0].id).length);
async function startChapter(page, phone) {
  await (phone ? page.locator('[data-act="start"]').tap() : page.locator('[data-act="start"]').click());
  await page.waitForFunction(() => window.gameEye.state().screen === 'story');
  await (phone ? page.locator('[data-act="skip"]').tap() : page.keyboard.press('Escape'));
  await page.waitForFunction(() => window.gameEye.state().screen === 'play' && window.gameEye.state().players.length);
  await page.waitForTimeout(1500);
}

// ------------------------------------------------------------------ desktop keys
{
  console.log('desktop keyboard');
  const { ctx, page } = await open(false);
  await startChapter(page, false);
  let a = await me(page);
  await page.keyboard.down('KeyW'); await page.waitForTimeout(700); await page.keyboard.up('KeyW');
  let c = await me(page);
  ok(c.z < a.z - 0.3 && c.sy < a.sy - 3, `W walks up the street and up the screen (z ${a.z.toFixed(2)} → ${c.z.toFixed(2)}, screen y ${a.sy.toFixed(0)} → ${c.sy.toFixed(0)})`);
  a = c; await page.keyboard.down('KeyS'); await page.waitForTimeout(700); await page.keyboard.up('KeyS'); c = await me(page);
  ok(c.z > a.z + 0.3 && c.sy > a.sy + 3, `S walks toward the camera and down the screen (screen y ${a.sy.toFixed(0)} → ${c.sy.toFixed(0)})`);
  a = c; await page.keyboard.down('KeyD'); await page.waitForTimeout(800); await page.keyboard.up('KeyD'); c = await me(page);
  ok(c.x > a.x + 1, `D walks right (x ${a.x.toFixed(2)} → ${c.x.toFixed(2)})`);
  const vb = await page.locator('#view').boundingBox(), cx = vb.x + vb.width / 2, cy = vb.y + vb.height * 0.6;
  ok(await page.evaluate(() => document.documentElement.classList.contains('wr-nocursor')), 'the pointer is hidden while keys play (#94)');
  await page.mouse.move(cx - 40, cy); await page.mouse.move(cx, cy); await page.waitForTimeout(100);
  ok(await page.evaluate(() => !document.documentElement.classList.contains('wr-nocursor')), 'moving the mouse brings the pointer back');
  await page.waitForTimeout(2000);
  ok(await page.evaluate(() => document.documentElement.classList.contains('wr-nocursor')), 'a still mouse in a fight hides it again');
  let m0 = await moves(page); await page.mouse.click(cx, cy); await page.waitForTimeout(400);
  ok((await moves(page)) > m0, 'a left click on the street swings (keyboard-and-mouse layout, the default)');
  await page.waitForTimeout(700);
  await page.evaluate(() => { window.__ctx = []; addEventListener('contextmenu', e => window.__ctx.push(e.defaultPrevented)); });
  m0 = await moves(page); await page.mouse.click(cx, cy, { button: 'right' }); await page.waitForTimeout(500);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'move' && e.kind === 'heavy')), 'a right click is Heavy');
  ok(await page.evaluate(() => window.__ctx.length > 0 && window.__ctx.every(Boolean)), 'right click never opens the browser menu in a fight');
  await page.waitForTimeout(900);
  await page.evaluate(() => { const h = window.app.session.G.heroes[0]; h.mp = h.mpMax; });
  await page.keyboard.down('Digit1'); await page.waitForTimeout(250);
  const held = await page.evaluate(() => Object.values(window.app.lastInputs || {})[0]?.spell1Held === true);
  await page.keyboard.up('Digit1'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => ['spell', 'nomana', 'cooldown'].includes(e.type))), '1 casts the first spell');
  ok(held, 'holding 1 sends the held flag a channelled spell reads');
  await page.waitForTimeout(900);
  await page.waitForTimeout(700); m0 = await moves(page); await page.keyboard.press('Space'); await page.waitForTimeout(400);
  ok((await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'move' && e.anim === 'jump'))), 'Space jumps');
  await page.waitForFunction(() => ['idle', 'walk'].includes(window.app.session.G.heroes[0].state) && window.app.session.G.heroes[0].y < 0.01, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);   // land first: a dash starts from the ground
  a = await me(page); await page.keyboard.press('KeyD'); await page.waitForTimeout(60); await page.keyboard.press('KeyD'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.kind === 'dash')), 'tapping D twice dashes');
  const kb = await page.evaluate(() => [...document.querySelectorAll('.wr-hp kbd')].map(k => k.textContent).filter(Boolean));
  ok(kb.includes('1') && kb.includes('2') && kb.includes('R'), `the HUD shows the spell and Breaker keys (${kb.join(' ')})`);
  // the keys-only layout, picked in Settings, still works and its keys show on the HUD
  await page.evaluate(() => window.app.setSetting('keys', 'kb')); await page.waitForTimeout(200);
  const kb2 = await page.evaluate(() => [...document.querySelectorAll('.wr-hp kbd')].map(k => k.textContent).filter(Boolean));
  ok(kb2.includes('U') && kb2.includes('I') && kb2.includes('O'), `keys-only layout: the HUD shows U I O (${kb2.join(' ')})`);
  m0 = await moves(page); await page.keyboard.press('KeyJ'); await page.waitForTimeout(400);
  ok((await moves(page)) > m0, 'keys-only layout: J swings');
  await page.evaluate(() => window.app.setSetting('keys', 'kbm')); await page.waitForTimeout(700);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.gameEye.state().paused && !!document.querySelector('.wr-menu')), 'Esc pauses and opens the menu');
  const t0 = await page.evaluate(() => window.app.session.G.t); await page.waitForTimeout(500);
  ok(await page.evaluate(t => window.app.session.G.t === t, t0), 'nothing moves while paused');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !window.gameEye.state().paused), 'Esc again resumes');
  // the pad works in the fight too (the same player in solo play)
  m0 = await moves(page); await press(page, 0); await page.waitForTimeout(300);
  ok((await moves(page)) > m0, 'controller A swings in solo play');
  await page.waitForTimeout(100);
  const hints = await page.evaluate(() => [...document.querySelectorAll('.wr-hp kbd')].map(k => k.textContent).filter(Boolean));
  ok(hints.includes('LT') && hints.includes('RT'), `after a controller press the hints show its buttons (${hints.join(' ')})`);
  // local co-op: the keyboard takes seat 1, a controller's A takes seat 2
  await page.evaluate(() => window.app.go('join'));
  await page.waitForFunction(() => window.gameEye.state().screen === 'join');
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  await press(page, 0, 600); await page.waitForTimeout(300);
  const seats = await page.evaluate(() => [...document.querySelectorAll('.wr-seat:not(.wr-seat-empty) .wr-seat-dev')].map(n => n.textContent.trim()));
  ok(seats.length === 2 && /Keyboard/.test(seats[0]) && /Controller 1/.test(seats[1]), `Enter and a controller's A take two seats (${seats.join(' | ')})`);
  await page.keyboard.press('KeyF'); await page.waitForTimeout(200);
  ok((await page.evaluate(() => document.querySelectorAll('.wr-seat:not(.wr-seat-empty)').length)) === 2, 'the left-half key cannot join while the whole keyboard is seated');
  // both ready up with their own buttons, then start: two heroes on the street
  await page.keyboard.press('Enter'); await page.waitForTimeout(150); await press(page, 0, 600); await page.waitForTimeout(300); await press(page, 0, 600); await page.waitForTimeout(300);   // seat 2 has no saved hero free: A makes a quick hero, A again readies
  console.log('    join status:', await page.evaluate(() => document.querySelector('.wr-join-status')?.textContent + ' ' + [...document.querySelectorAll('.wr-seat')].map(n => n.className).join('|')));
  await page.evaluate(() => document.querySelector('[data-act="start"]')?.click());
  await page.waitForFunction(() => window.gameEye.state().screen === 'map', null, { timeout: 15000 });
  ok((await page.evaluate(() => window.app.party.length)) === 2, 'two players set off from the map');
  await ctx.close();
}

// ------------------------------------------------------------------ two people on one keyboard
{
  console.log('two on one keyboard');
  const { ctx, page } = await open(false);
  await page.evaluate(() => window.app.go('join'));
  await page.waitForFunction(() => window.gameEye.state().screen === 'join');
  await page.keyboard.press('KeyF'); await page.keyboard.press('KeyK'); await page.waitForTimeout(200);
  await page.keyboard.press('KeyF'); await page.keyboard.press('KeyK'); await page.waitForTimeout(300); await page.keyboard.press('KeyK'); await page.waitForTimeout(3200);   // K makes the quick hero, K again readies
  await page.waitForFunction(() => window.gameEye.state().screen === 'map', null, { timeout: 15000 });
  await startChapter(page, false);
  const both = () => page.evaluate(() => window.app.session.G.heroes.map(h => h.x));
  const a = await both();
  await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD');
  const c = await both();
  ok(c[0] > a[0] + 0.8 && Math.abs(c[1] - a[1]) < 0.3, `left keys (D) move only player 1 (${a.map(v => v.toFixed(1))} → ${c.map(v => v.toFixed(1))})`);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(700); await page.keyboard.up('ArrowRight');
  const d = await both();
  ok(d[1] > c[1] + 0.8 && Math.abs(d[0] - c[0]) < 0.3, `right keys (→) move only player 2 (${c.map(v => v.toFixed(1))} → ${d.map(v => v.toFixed(1))})`);
  await ctx.close();
}

// ------------------------------------------------------------------ phone taps
{
  console.log('phone touch');
  const { ctx, page } = await open(true);
  await startChapter(page, true);
  ok(await page.locator('.wr-stick').isVisible(), 'the stick is on screen');
  const sizes = await page.evaluate(() => [...document.querySelectorAll('.wr-tb')].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return Math.min(r.width, r.height); }));
  ok(sizes.length >= 8 && sizes.every(s => s >= 44), `every touch button is at least 44 px (${sizes.map(Math.round).join(', ')})`);
  const cut = () => page.evaluate(() => [...document.querySelectorAll('.wr-tb')].filter(b => b.offsetParent).filter(b => { const t = b.querySelector('span'), r = b.getBoundingClientRect(), q = t.getBoundingClientRect(); return t.scrollWidth > t.clientWidth + 1 || q.left < r.left - 1 || q.right > r.right + 1; }).map(b => b.textContent.trim()));
  await page.waitForTimeout(600);
  let c0 = await cut(); ok(!c0.length, `every touch label fits its button at 402 px (${c0.join(', ') || 'all fit'})`);
  await page.setViewportSize({ width: 360, height: 740 }); await page.waitForTimeout(900);
  await page.evaluate(() => document.querySelectorAll('.wr-tb[data-k]').forEach(b => delete b.dataset.k)); await page.waitForTimeout(500);
  c0 = await cut(); ok(!c0.length, `every touch label fits its button at 360 px (${c0.join(', ') || 'all fit'})`);
  const small = await page.evaluate(() => [...document.querySelectorAll('.wr-tb')].filter(b => b.offsetParent).map(b => parseFloat(getComputedStyle(b).fontSize)).filter(px => px < 12));
  ok(!small.length, 'no touch label under 12 px');
  await page.setViewportSize({ width: 402, height: 780 }); await page.waitForTimeout(600);
  const st = await page.evaluate(() => { const s = document.querySelector('.wr-stage').getBoundingClientRect(), t = document.querySelector('.wr-touch').getBoundingClientRect(); return { stageBottom: s.bottom, touchTop: t.top }; });
  ok(st.touchTop >= st.stageBottom - 1, 'in portrait the controls sit below the street, not over it');
  const box = await page.locator('.wr-stick').boundingBox(), s = page.locator('.wr-stick');
  const at = (x, y) => ({ pointerId: 3, clientX: x, clientY: y, isPrimary: true, pointerType: 'touch' });
  let a = await me(page);
  await s.dispatchEvent('pointerdown', at(box.x + box.width / 2, box.y + box.height / 2));
  await s.dispatchEvent('pointermove', at(box.x + box.width, box.y + box.height / 2));
  await page.waitForTimeout(800);
  await s.dispatchEvent('pointerup', at(box.x + box.width, box.y + box.height / 2));
  let c = await me(page);
  ok(c.x > a.x + 1, `dragging the stick right walks right (${a.x.toFixed(2)} → ${c.x.toFixed(2)})`);
  a = c;
  await s.dispatchEvent('pointerdown', at(box.x + box.width / 2, box.y + box.height / 2));
  await s.dispatchEvent('pointermove', at(box.x + box.width / 2, box.y));
  await page.waitForTimeout(600);
  await s.dispatchEvent('pointerup', at(box.x + box.width / 2, box.y));
  c = await me(page);
  ok(c.sy < a.sy - 3, `pushing the stick up walks up the screen (${a.sy.toFixed(0)} → ${c.sy.toFixed(0)})`);
  const m0 = await moves(page); await page.locator('.wr-tb-attack').tap(); await page.waitForTimeout(400);
  ok((await moves(page)) > m0, 'tapping Attack swings');
  await page.locator('.wr-tb-jump').tap(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'move' && e.anim === 'jump')), 'tapping Jump jumps');
  const keys = await page.evaluate(() => [...document.querySelectorAll('.wr-hp kbd')].filter(k => k.offsetParent && k.textContent).length);
  ok(keys === 0, 'no keyboard letters on a phone');
  await page.locator('.wr-pause-btn').tap(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.gameEye.state().paused), 'the ☰ button pauses');
  await ctx.close();
}

await b.close();
if (errors.length) { fails++; console.log('console errors:\n  ' + errors.join('\n  ')); }
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
