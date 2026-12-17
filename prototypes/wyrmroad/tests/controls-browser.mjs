// Real controls in a real browser (lessons rules 26, 31): the keys a player presses, the taps a phone player makes, and
// a (mocked) game controller — each must change the game, not just call a function.
//   W walks the hero UP the screen, S down, D right; FOUR BUTTONS (round 3): with the default keyboard-and-mouse layout
//   (owner #93) a left click on the street is Light, a right click is Heavy (and never opens the browser menu), E is
//   Spell / Action (holding it sends the held flag a spinning spell reads), Space is Defend (a roll for a hero without a
//   shield), Left Shift is Defend too; the keys-only layout picked in Settings: J K L Space; the pointer hides when keys
//   are used and comes back when the mouse moves (#94); Esc pauses; a controller: A Light, X Heavy, Y Spell, B Defend;
//   on a phone the stick walks and the four buttons (a diamond, 64 px or more, under the street) act; a controller
//   pressing A on Local co-op takes a seat beside the keyboard player.
//   node prototypes/wyrmroad/tests/controls-browser.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';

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
  // the chapter's bodies are built behind its loading cover first (R2: Tabard bodies, a frame between heavy steps)
  await page.waitForFunction(() => !window.app.view.loading, null, { timeout: 120000 });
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
  await page.evaluate(() => { const h = window.app.session.G.heroes[0]; h.charge = 0; });
  await page.keyboard.down('KeyE'); await page.waitForTimeout(250);
  const held = await page.evaluate(() => Object.values(window.app.lastInputs || {})[0]?.spellHeld === true);
  await page.keyboard.up('KeyE'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'spell')), 'E casts the spell (Spell / Action)');
  ok(held, 'holding E sends the held flag a spinning spell reads');
  await page.waitForTimeout(1200);
  const rolls = () => page.evaluate(() => (window.app.recent || []).filter(e => e.type === 'roll').length);
  let r0 = await rolls(); await page.keyboard.press('Space'); await page.waitForTimeout(500);
  ok((await rolls()) > r0, 'Space is Defend: a hero without a shield dodge-rolls');
  await page.waitForTimeout(400);
  r0 = await rolls(); await page.keyboard.press('ShiftLeft'); await page.waitForTimeout(500);
  ok((await rolls()) > r0, 'Left Shift is Defend too');
  await page.waitForTimeout(400);
  a = await me(page); await page.keyboard.press('KeyD'); await page.waitForTimeout(60); await page.keyboard.press('KeyD'); await page.waitForTimeout(300);
  ok(!(await page.evaluate(() => (window.app.recent || []).some(e => e.kind === 'dash'))), 'tapping D twice no longer dashes (four buttons)');
  const kb = await page.evaluate(() => [...document.querySelectorAll('.wr-hp kbd')].map(k => k.textContent).filter(Boolean));
  ok(kb.includes('E') && kb.length === 1, `the HUD shows the one spell's key (${kb.join(' ')})`);
  // the keys-only layout, picked in Settings, still works and its keys show on the HUD
  await page.evaluate(() => window.app.setSetting('keys', 'kb')); await page.waitForTimeout(200);
  const kb2 = await page.evaluate(() => [...document.querySelectorAll('.wr-hp kbd')].map(k => k.textContent).filter(Boolean));
  ok(kb2.includes('L'), `keys-only layout: the HUD shows L for the spell (${kb2.join(' ')})`);
  m0 = await moves(page); await page.keyboard.press('KeyJ'); await page.waitForTimeout(400);
  ok((await moves(page)) > m0, 'keys-only layout: J is Light');
  await page.waitForTimeout(700);
  m0 = await moves(page); await page.keyboard.press('KeyK'); await page.waitForTimeout(500);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'move' && e.kind === 'heavy')), 'keys-only layout: K is Heavy');
  await page.evaluate(() => window.app.setSetting('keys', 'kbm')); await page.waitForTimeout(700);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.gameEye.state().paused && !!document.querySelector('.wr-menu')), 'Esc pauses and opens the menu');
  const t0 = await page.evaluate(() => window.app.session.G.t); await page.waitForTimeout(500);
  ok(await page.evaluate(t => window.app.session.G.t === t, t0), 'nothing moves while paused');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => !window.gameEye.state().paused), 'Esc again resumes');
  // the pad works in the fight too (the same player in solo play)
  await page.waitForTimeout(700);
  m0 = await moves(page); await press(page, 0); await page.waitForTimeout(300);
  ok((await moves(page)) > m0, 'controller A is Light in solo play');
  await page.waitForTimeout(800);
  await press(page, 2); await page.waitForTimeout(300);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'move' && e.kind === 'heavy')), 'controller X is Heavy');
  await page.waitForTimeout(1000);
  r0 = await rolls(); await press(page, 1, 120); await page.waitForTimeout(400);
  ok((await rolls()) > r0, 'controller B is Defend (a roll)');
  await page.waitForTimeout(500);
  await page.evaluate(() => { const h = window.app.session.G.heroes[0]; h.charge = 0; });
  await press(page, 3, 200); await page.waitForTimeout(400);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'spell')), 'controller Y is Spell / Action');
  await page.waitForTimeout(100);
  const hints = await page.evaluate(() => [...document.querySelectorAll('.wr-hp kbd')].map(k => k.textContent).filter(Boolean));
  ok(hints.includes('Y'), `after a controller press the hints show its buttons (${hints.join(' ')})`);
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
  ok(sizes.length === 4 && sizes.every(s => s >= 64), `four touch buttons, each at least 64 px (${sizes.map(Math.round).join(', ')})`);
  const diamond = await page.evaluate(() => { const c = a => { const r = document.querySelector('.wr-tb-' + a).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; }; return { L: c('attack'), H: c('heavy'), S: c('spell'), D: c('defend') }; });
  ok(diamond.S.y < diamond.H.y && diamond.H.y < diamond.L.y && diamond.H.x < diamond.L.x && diamond.D.x > diamond.L.x && diamond.L.w > diamond.H.w, 'a diamond: Spell on top, Heavy left, Defend right, Light (the biggest) at the bottom');
  const over = await page.evaluate(() => { const rs = [...document.querySelectorAll('.wr-tb')].map(b => b.getBoundingClientRect()); let n = 0; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; const d = Math.hypot((a.x + a.width / 2) - (b.x + b.width / 2), (a.y + a.height / 2) - (b.y + b.height / 2)); if (d < (a.width + b.width) / 2 - 1) n++; } return n; });
  ok(!over, 'no two buttons overlap');
  const band = await page.evaluate(() => { const t = document.querySelector('.wr-touch').getBoundingClientRect(); return { h: t.height, vh: innerHeight }; });
  ok(band.h < band.vh * 0.25, `the band under the street is shorter than a quarter of the screen (${Math.round(band.h)} of ${band.vh} px)`);
  ok(await page.evaluate(() => /Dodge|Block/.test(document.querySelector('.wr-tb-defend').textContent)), 'Defend says Dodge or Block');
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
  ok((await moves(page)) > m0, 'tapping Light swings');
  await page.waitForTimeout(700);
  await page.locator('.wr-tb-heavy').tap(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'move' && e.kind === 'heavy')), 'tapping Heavy swings a Heavy');
  await page.waitForTimeout(1000);
  const rolls = () => page.evaluate(() => (window.app.recent || []).filter(e => e.type === 'roll').length);
  const r0 = await rolls(); await page.locator('.wr-tb-defend').tap(); await page.waitForTimeout(500);
  ok((await rolls()) > r0, 'tapping Dodge rolls');
  await page.waitForTimeout(500);
  await page.evaluate(() => { const h = window.app.session.G.heroes[0]; h.charge = 0; });
  ok(await page.evaluate(() => { const h = window.app.session.G.heroes[0]; return document.querySelector('.wr-tb-spell').textContent.includes(window.app.data.classes.spells[h.spell].name) || document.querySelector('.wr-tb-spell').textContent.includes('Spell'); }), 'the Spell button names the spell');
  await page.locator('.wr-tb-spell').tap(); await page.waitForTimeout(400);
  ok(await page.evaluate(() => (window.app.recent || []).some(e => e.type === 'spell')), 'tapping the Spell button casts');
  // a road weapon at the hero's feet: the Spell button says Pick up, and picks it up
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const G = window.app.session.G, h = G.heroes[0]; G.props.push({ id: 99999, type: 'weapon', x: h.x + 0.3, z: h.z, pickup: 'pitchfork' }); });
  await page.waitForTimeout(300);
  ok(await page.evaluate(() => /Pick up/.test(document.querySelector('.wr-tb-spell').textContent)), 'near a road weapon the Spell button says Pick up');
  await page.locator('.wr-tb-spell').tap(); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.app.session.G.heroes[0].pickup?.id === 'pitchfork'), 'and picks it up');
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
