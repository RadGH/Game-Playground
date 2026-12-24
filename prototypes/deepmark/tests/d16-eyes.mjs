// Deepmark round D16 — a real act-1 run on a PHONE (390 × 844) with fresh eyes. A new hero is made on the title screen and
// from then on ONLY what the screen says is followed, with real taps: the guide's gold arrow, the talk's buttons, the main
// button of whatever window opens, a tap on a foe and on the skill buttons, the draught under 40 % health, the grab button,
// the bag's "Against what you wear" (a piece with more rows up than down is worn), the ★ when the guide says there are points.
// It never rolls (a new player on a phone does not find the roll at first) and never reads a quest's place from the data.
// Where the guide gives words but no arrow (inside a dungeon, a named foe out on a zone) its "eyes" are the corner map: it
// taps a few metres along the way to the nearest living foe.
//   node prototypes/deepmark/tests/d16-eyes.mjs [--cls ranger] [--secs 1500] [--new] [--out d16/eyes] [--dev phone|desktop]
// The hero is kept between runs in a saved browser state (shots/<out>/.state-<dev>.json): run it again to play on (--new
// starts over). Pictures and notes: shots/<out>/<dev>-rN-NNN-<what>.png, <dev>-rN.json. It asserts nothing but "no errors".
// Takes the machine-wide heavy-job lock through the Playwright hook.
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';

const args = process.argv.slice(2);
const arg = (k, d) => (args.includes('--' + k) ? args[args.indexOf('--' + k) + 1] : d);
const dev = arg('dev', 'phone'), cls = arg('cls', 'ranger'), SECS = Number(arg('secs', 1500));
const OUT = fileURLToPath(new URL(`../shots/${arg('out', 'd16/eyes')}/`, import.meta.url)); mkdirSync(OUT, { recursive: true });
const STATE = `${OUT}.state-${dev}.json`;
const fresh = args.includes('--new') || !existsSync(STATE);
const run = fresh ? 1 : 1 + Math.max(0, ...readdirSync(OUT).map(f => Number((f.match(new RegExp(`^${dev}-r(\\d+)\\.json$`)) || [])[1]) || 0));
const DEV = {
  desktop: { viewport: { width: 1366, height: 860 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
};
const BASE = arg('base', 'http://localhost:8401/prototypes/deepmark/index.html');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ ...DEV[dev], ...(fresh ? {} : { storageState: STATE }) });
const page = await ctx.newPage();
const errors = [], notes = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error' && !/api\/(report|inbox)|Failed to load resource|favicon/.test(m.text())) errors.push(m.text()); });
const T0 = Date.now(); let n = 0;
const secs = () => Math.round((Date.now() - T0) / 100) / 10;
const shot = async name => { const f = `${dev}-r${run}-${String(++n).padStart(3, '0')}-${name}.png`; await page.screenshot({ path: OUT + f }).catch(() => {}); return f; };
const note = (k, v) => { notes.push({ t: secs(), k, v }); console.log(`[${secs()}s]`, k, typeof v === 'string' ? v : JSON.stringify(v)); };
const flush = () => writeFileSync(`${OUT}${dev}-r${run}.json`, JSON.stringify({ dev, cls, run, notes, errors }, null, 1));
const wait = ms => page.waitForTimeout(ms);
const st = () => page.evaluate(() => window.gameEye?.state());
const P = (fn, a) => page.evaluate(fn, a);
const W = DEV[dev].viewport.width, H = DEV[dev].viewport.height, phone = dev === 'phone';
const LIM = { l: phone ? 60 : 140, r: W - (phone ? 60 : 140), t: phone ? 230 : 120, b: H - (phone ? 300 : 190) };

const tapXY = async (x, y) => { if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
const tap = async sel => { const e = page.locator(sel).first(); if (phone) await e.tap({ timeout: 4000 }); else await e.click({ timeout: 4000 }); };
const has = async sel => (await page.locator(sel).count()) > 0;
const hero = () => P(() => { const p = window.deepmark.play; return p && { x: p.hero.x, z: p.hero.z, hp: p.hero.hp, maxHp: p.hero.maxHp, level: p.char.level, dead: !!p.S.dead, moving: !!p.input.moveTo, follow: !!p.input.followTarget, gold: p.char.gold || 0, xp: p.char.xp }; });
const proj = (x, z) => P(([x, z]) => { const p = window.deepmark.play; const y = p.walk?.y ? p.walk.y(x, z) : 0; return p.cam.project(x, Number.isFinite(y) ? y : 0, z); }, [x, z]);
const guide = () => P(() => window.deepmark.hud.guide?.());
// (only foes the hero can walk to: the corner map shows the rest behind a wall or a shut gate)
const foes = () => P(() => { const p = window.deepmark.play, Dg = p.place.sim?.Dg; let fl = null; try { fl = Dg ? Dg.pather.flowTo({ x: p.hero.x, z: p.hero.z }) : null; } catch { fl = null; } const can = u => { if (!fl) return true; const t = Dg.pather.startTile(u); return t >= 0 && fl[t] < Infinity; }; return [...p.world.units.values()].filter(u => u.kind === 'monster' && u.alive && u.hp > 0 && can(u)).map(u => ({ id: u.id, name: u.name, x: u.x, z: u.z, level: u.level, rank: u.rank, d: Math.hypot(u.x - p.hero.x, u.z - p.hero.z) })).sort((a, b) => a.d - b.d); });
// (the shut gate, and a spot before it the hero can walk to: the red mark on the corner map)
const shutGate = () => P(() => { const p = window.deepmark.play, b = p.place.barred?.(); if (!b) return null; const Dg = p.place.sim.Dg; let fl = null; try { fl = Dg.pather.flowTo({ x: p.hero.x, z: p.hero.z }); } catch { fl = null; } let best = null; for (let r = 3; r <= 9 && !best; r += 2) for (let k = 0; k < 12; k++) { const x = b.gate.x + Math.cos(k * Math.PI / 6) * r, z = b.gate.z + Math.sin(k * Math.PI / 6) * r; const t = Dg.pather.startTile({ x, z }); if (p.walk.walkable(x, z) && t >= 0 && fl && fl[t] < Infinity && (!best || fl[t] < best.c)) best = { x, z, c: fl[t] }; } return { ...b, stand: best }; });
const toasts = () => P(() => [...document.querySelectorAll('.uk-toasts > *')].map(t => t.textContent));
const winText = () => P(() => [...document.querySelectorAll('.uk-win')].map(w => w.innerText.replace(/\s+/g, ' ').slice(0, 700)));
const closeAll = async () => { const c = page.locator('.uk-win [data-act=close], .uk-win .uk-win-x, .uk-win-close').first(); if (await c.count()) await (phone ? c.tap({ timeout: 3000 }) : c.click({ timeout: 3000 })).catch(() => {}); await wait(300); if ((await st()).windows.length) await P(() => window.deepmark.windows.closeAll()); await wait(250); };
const placeKey = s => (s.play ? `${s.play.kind}:${s.play.name || s.play.zone || ''}` : '');
/** Everything the screen has said, kept as it appears (toasts, the level card), with the second it showed. */
const watch = () => P(() => { if (window.__tl) return; window.__tl = []; const seen = new WeakSet(); setInterval(() => { for (const t of document.querySelectorAll('.uk-toasts > *')) if (!seen.has(t)) { seen.add(t); window.__tl.push([Math.round(performance.now() / 1000), t.textContent]); } }, 200); });

/** A tap on the ground a few metres towards a world point, along the way the game itself would walk (the corner map's job). */
async function stepTowards(x, z, metres = 7) {
  const s = await P(([x, z, m]) => {
    const p = window.deepmark.play, h = p.hero;
    // in a dungeon: a point ON the way (the path's own tiles), as far along as `m` metres — a tap on the black between rooms goes nowhere
    const Dg = p.place.sim?.Dg; let onPath = null;
    try { const r = Dg?.pather.path({ x: h.x, z: h.z }, { x, z }); if (r?.points?.length > 1) { let d = 0, last = [h.x, h.z]; for (const pt of r.points) { d += Math.hypot(pt[0] - last[0], pt[1] - last[1]); last = pt; onPath = pt; if (d >= m) break; } } } catch { onPath = null; }
    if (onPath) { const y = p.walk.y(onPath[0], onPath[1]); return { a: p.cam.project(onPath[0], Number.isFinite(y) ? y : 0, onPath[1]), b: p.cam.project(h.x, Number.isFinite(h.y) ? h.y : 0, h.z) }; }
    let q = null; try { q = p.place.towards ? p.place.towards(h, { x, z }) : null; } catch { q = null; }
    let dx = (q ? q.x : x) - h.x, dz = (q ? q.z : z) - h.z; const l = Math.hypot(dx, dz) || 1, far = Math.hypot(x - h.x, z - h.z);
    const k = Math.min(m, far); const wx = h.x + dx / l * k, wz = h.z + dz / l * k;
    const y = p.walk?.y ? p.walk.y(wx, wz) : 0; const a = p.cam.project(wx, Number.isFinite(y) ? y : 0, wz), b = p.cam.project(h.x, Number.isFinite(h.y) ? h.y : 0, h.z);
    return { a, b };
  }, [x, z, metres]);
  let { a, b } = s;
  if (!a.on || a.x < LIM.l || a.x > LIM.r || a.y < LIM.t || a.y > LIM.b) {
    let dx = a.x - b.x, dy = a.y - b.y; const l = Math.hypot(dx, dy) || 1; const k = Math.min(phone ? 150 : 260, l);
    a = { x: Math.max(LIM.l, Math.min(LIM.r, b.x + dx / l * k)), y: Math.max(LIM.t, Math.min(LIM.b, b.y + dy / l * k)) };
  }
  await tapXY(a.x, a.y);
}

// ---- a phone's two thumbs (real touch events through the browser's own input, lessons rule 30): the right thumb holds the
// Attack stick towards the foe, the left taps a skill or the draught while it holds
const cdp = phone ? await ctx.newCDPSession(page) : null;
let stick = null;
const pts = extra => [...(stick ? [{ x: Math.round(stick.x), y: Math.round(stick.y), id: 1 }] : []), ...(extra ? [{ x: Math.round(extra.x), y: Math.round(extra.y), id: 2 }] : [])];
async function stickHold(dx, dy) {
  const c = await P(() => { const r = document.querySelector('.dm-stick-r')?.getBoundingClientRect(); return r && r.width ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; });
  if (!c) return false;
  if (!stick) { stick = { x: c.x, y: c.y }; await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts() }); }
  const l = Math.hypot(dx, dy) || 1; stick.x = c.x + dx / l * 44; stick.y = c.y + dy / l * 44;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts() });
  return true;
}
async function stickRelease() { if (!stick) return; stick = null; await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }).catch(() => {}); }
async function thumbTap(x, y) {
  if (!stick) { await page.touchscreen.tap(x, y); return; }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts({ x, y }) }); await wait(60);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts() });
}
/** Walk with the left thumb on the move stick for `ms`, towards a world point along the way the corner map shows. */
async function stickWalk(x, z, ms = 900) {
  const d = await P(([x, z]) => {
    const p = window.deepmark.play, h = p.hero, Dg = p.place.sim?.Dg; let to = null;
    try { const r = Dg?.pather.path({ x: h.x, z: h.z }, { x, z }); if (r?.points?.length > 1) { let dd = 0, last = [h.x, h.z]; for (const pt of r.points) { dd += Math.hypot(pt[0] - last[0], pt[1] - last[1]); last = pt; to = pt; if (dd >= 3) break; } } } catch { to = null; }
    if (!to) to = [x, z];
    const a = p.cam.project(to[0], p.walk.y(to[0], to[1]) || 0, to[1]), b = p.cam.project(h.x, p.walk.y(h.x, h.z) || 0, h.z);
    const r = document.querySelector('.dm-stick-l')?.getBoundingClientRect();
    return r && r.width ? { dx: a.x - b.x, dy: a.y - b.y, cx: r.x + r.width / 2, cy: r.y + r.height / 2 } : null;
  }, [x, z]);
  if (!d || !cdp) return false;
  const l = Math.hypot(d.dx, d.dy) || 1, tx = Math.round(d.cx + d.dx / l * 44), ty = Math.round(d.cy + d.dy / l * 44);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: Math.round(d.cx), y: Math.round(d.cy), id: 3 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: tx, y: ty, id: 3 }] });
  await wait(ms);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return true;
}
/** Fight what is near: the Attack stick held towards the nearest foe, the skills as they come ready, the draught under 40 %. Never rolls. */
async function fight(reach = 11, maxSecs = 30) {
  const t0 = Date.now(); let k = 0;
  try {
    while (Date.now() - t0 < maxSecs * 1000) {
      const h = await hero(); if (!h || h.dead) return 'dead';
      if ((await st()).windows.length) return 'window';
      const f = (await foes()).filter(f => f.d < reach); if (!f.length) return 'clear';
      if (phone) {
        const a = await proj(f[0].x, f[0].z), b = await proj(h.x, h.z);
        await stickHold(a.x - b.x, a.y - b.y);
        const ready = await P(() => { const p = window.deepmark.play; const out = []; document.querySelectorAll('.dm-slot[data-skill]').forEach(e => { const r = e.getBoundingClientRect(); const cd = Number(p.S.cooldowns?.[e.dataset.skill] || 0); if (r.width) out.push({ x: r.x + r.width / 2, y: r.y + r.height / 2, cd: cd > 0.15 }); }); return { slots: out, held: !!p.input.attackHeld }; });
        if (k === 3 && !ready.held) note('the Attack stick is not held after a few steps of a fight', ready);
        const sl = ready.slots.filter(x => !x.cd); if (sl.length && k % 2 === 0) { const b2 = sl[(k / 2) % sl.length]; await thumbTap(b2.x, b2.y); if (k === 2) { const still = await P(() => !!window.deepmark.play.input.attackHeld); if (!still && !stats.stickDropped++) note('a tap on a skill while the Attack stick is held lets the stick go', {}); } }
        if (h.hp < h.maxHp * 0.4) { stats.sips++; const q = await P(() => { const r = document.querySelector('.dm-potion')?.getBoundingClientRect(); return r && { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }); if (q) await thumbTap(q.x, q.y); }
      } else {
        const s = await proj(f[0].x, f[0].z);
        if (s.on) { await page.mouse.move(s.x, s.y); await page.mouse.down(); await wait(350); await page.mouse.up(); }
        await page.keyboard.press(['Digit1', 'Digit2', 'Digit3', 'Digit4'][k % 4]);
        if (h.hp < h.maxHp * 0.4) { stats.sips++; await page.keyboard.press('KeyQ'); }
      }
      k++; await wait(280);
    }
    return 'time';
  } finally { if (phone) await stickRelease(); }
}
/** What fell: a tap on each label on the floor (the hero walks over and takes it), then the grab button for what lies underfoot. */
let leftAlone = -1;   // (drops the hero could not take: left where they lie until the count changes)
async function grab() {
  if (await P(() => window.deepmark.play.drops.count()) === leftAlone) return;
  for (let i = 0; i < 8; i++) {
    const left = await P(() => window.deepmark.play.drops.count()); if (!left) return;
    if ((await foes()).some(f => f.d < 9)) return;
    const box = await P(lim => { for (const e of document.querySelectorAll('.dm-drop')) { const r = e.getBoundingClientRect(); const x = r.x + r.width / 2, y = r.y + r.height / 2; if (r.width && x > 8 && x < innerWidth - 8 && y > lim.t - 70 && y < lim.b + 60 && document.elementFromPoint(Math.min(innerWidth - 2, Math.max(2, x)), y)?.closest('.dm-drop') === e) return { x: Math.min(innerWidth - 12, Math.max(12, x)), y, text: e.textContent }; } return null; }, LIM);
    if (box) { await tapXY(box.x, box.y); stats.grabbed++; await wait(1300); }
    else { let got = false; for (let j = 0; j < 4 && !got; j++) { if (phone) await page.locator('.dm-tb[data-a=grab]').tap({ timeout: 2500 }).catch(() => {}); else await page.keyboard.press('KeyE'); await wait(1500); got = await P(() => window.deepmark.play.drops.count()) !== left; }   // (the hand walks to the nearest thing first)
      if (!got) { stats.leftOnFloor += left; leftAlone = left; await P(() => { window.deepmark.play.input.moveTo = null; }); note('drops left on the floor (the grab button and a tap did not take them)', await P(() => { const p = window.deepmark.play; return { left: p.drops.count(), labels: [...document.querySelectorAll('.dm-drop')].map(e => e.textContent).slice(0, 5), hero: [p.hero.x, p.hero.z] }; })); return; } }
  }
}
/** The bag as a player reads it: each piece's "Against what you wear"; more rows up than down (or an empty slot) → wear it. */
async function gearUp(why) {
  if (!(await has('#hud [data-act=bag]'))) return;
  await tap('#hud [data-act=bag]').catch(() => {}); await wait(800);
  if (!(await has('.dm-bagwin'))) { note('the bag did not open', why); return; }
  // (the pieces that can be worn at all, newest first: goods — tails, tokens — are passed over as a player's eye passes over them)
  const ids = await P(() => { const c = window.deepmark.play.char; return (c.bag || []).filter(it => it.type === 'weapon' || it.slot).map(it => it.id).reverse(); });
  if (!gearUp.counted) { gearUp.counted = true; note('the bag', await P(() => { const c = window.deepmark.play.char; return { pieces: (c.bag || []).length, wearable: (c.bag || []).filter(it => it.type === 'weapon' || it.slot).length, emptySlots: Object.keys(window.deepmark.D.slots.slots).filter(k => !c.gear?.[k]).length }; })); }
  let worn = 0, first = true;
  const refused = (gearUp.refused ||= new Set());
  for (const id of ids.filter(i => !refused.has(i)).slice(0, 14)) {
    const el = page.locator(`.dm-bagwin [data-bi="${id}"]`).first(); if (!(await el.count())) continue;
    await el.scrollIntoViewIfNeeded().catch(() => {}); await (phone ? el.tap({ timeout: 3000 }) : el.click({ timeout: 3000 })).catch(() => {}); await wait(350);
    const c = await P(() => { const card = document.querySelector('.dm-bagwin .dm-sel-card'); if (!card) return null; const btn = [...card.querySelectorAll('[data-do]')].map(b => ({ d: b.dataset.do, t: b.innerText.replace(/\s+/g, ' ') })); return { up: card.querySelectorAll('.dm-cmp tr.dm-up').length, down: card.querySelectorAll('.dm-cmp tr.dm-down').length, btn, name: card.querySelector('h3, .dm-card-name, b')?.innerText || '', inView: btn.length ? (() => { const r = card.querySelector('[data-do]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; })() : null }; });
    if (!c) continue;
    if (first && c.btn.length) { first = false; await shot('bag-piece'); note('a piece in the bag', c); }
    // a weapon: a player keeps to the kind the class was given (a ranger a bow) however many rows are green — noted once when the card disagrees
    const wk = await P(id => { const c = window.deepmark.play.char, it = (c.bag || []).find(i => i.id === id), cur = c.gear?.weapon; if (!it || it.type !== 'weapon') return null; const wantRanged = c.dm.cls === 'ranger'; return { name: it.name, ok: wantRanged ? !!it.ranged : (!cur || (!!it.ranged === !!cur.ranged && it.weaponCategory === cur.weaponCategory)), cur: cur?.name || null, curRanged: !!cur?.ranged }; }, id);
    if (wk && !wk.ok) { if (c.up > c.down && !gearUp.told) { gearUp.told = true; note('the card calls another kind of weapon better than the class\'s own', { ...wk, up: c.up, down: c.down }); await shot('other-weapon-better'); } continue; }
    if (wk && wk.ok && !wk.curRanged && /Wear/.test(c.btn.map(b => b.t).join(' '))) c.up = 99;   // (back to a bow)
    const w = c.btn.find(b => /^wear/.test(b.d));
    const empty = w && /^Wear/.test(w.t) && c.up + c.down === 0;
    if (w && (c.up > c.down || empty)) {
      const b = page.locator(`.dm-bagwin .dm-sel-card [data-do="${w.d}"]`).first(); await b.scrollIntoViewIfNeeded().catch(() => {});
      await (phone ? b.tap({ timeout: 3000 }) : b.click({ timeout: 3000 })).catch(() => {}); await wait(450);
      const still = await P(id => !!document.querySelector(`.dm-bagwin [data-bi="${id}"]`), id);
      if (still) { refused.add(id); note('the bag said better, the game refused', { name: c.name, up: c.up, down: c.down, button: w.t, toasts: await toasts() }); await shot('wear-refused'); }
      else { worn++; stats.worn++; note('worn', { name: c.name, up: c.up, down: c.down, button: w.t }); }
    }
  }
  if (worn) await shot('bag-after-wearing');
  await closeAll();
}
/** The ★: spend what there is, the way the window offers it (its main button; if refused, the next skill). */
async function spendPoints() {
  await tap('#hud [data-act=skills]').catch(() => {}); await wait(800);
  if (!(await has('.dm-skillwin, .uk-win'))) return;
  let spent = 0;
  for (let i = 0; i < 14; i++) {
    const info = await P(() => { const b = document.querySelector('.uk-win [data-do=rank]'); const left = Number(document.querySelector('.uk-win .dm-points b')?.textContent || 0); return { left, off: !b || b.disabled, why: document.querySelector('.uk-win .dm-why')?.textContent || '', sk: [...document.querySelectorAll('.uk-win [data-sk]')].map(e => e.dataset.sk) }; });
    if (!info.left) break;
    if (info.off || info.why) { const next = info.sk[i % Math.max(1, info.sk.length)]; if (!next) break; const e = page.locator(`.uk-win [data-sk="${next}"]`).first(); await e.scrollIntoViewIfNeeded().catch(() => {}); await (phone ? e.tap({ timeout: 3000 }) : e.click({ timeout: 3000 })).catch(() => {}); await wait(300); continue; }
    const b = page.locator('.uk-win [data-do=rank]').first(); await (phone ? b.tap({ timeout: 3000 }) : b.click({ timeout: 3000 })).catch(() => {}); await wait(350); spent++;
  }
  await shot('skills-spent'); note('points spent by hand', spent); stats.points += spent;
  await closeAll();
}

const DEBUG = args.includes('--debug');
const stats = { deaths: 0, talks: 0, fights: 0, sips: 0, worn: 0, points: 0, pointerTaps: 0, mapSteps: 0, stuck: 0, grabbed: 0, leftOnFloor: 0, stickDropped: 0, gateWalks: 0 };
const toPlay = () => page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });

try {
  await page.goto(BASE);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'title', null, { timeout: 120000 });
  await wait(1000);
  if (fresh) {
    await shot('title');
    await tap('[data-act=new]'); await page.waitForFunction(() => window.gameEye.state().mode === 'create');
    await wait(3000); await tap(`[data-cls=${cls}]`); await wait(2500); await shot('create-' + cls);
    await tap('[data-act=go]'); await toPlay(); note('a new hero', { cls, secondsToTown: secs() });
  } else { await tap('[data-act=continue]'); await toPlay(); note('continued', { run }); }
  await wait(1500); await watch(); await shot('start');
  let s = await st(), here = placeKey(s), level = s.play.level, lastGuide = '', lastShot = Date.now(), lastGear = Date.now(), lastSave = Date.now();
  let lastMove = Date.now(), lastAt = s.play.at, lastKills = s.play.killed, sameTap = 0, placeT = Date.now();
  note('start', { place: here, level, guide: (await guide())?.step });

  while (Date.now() - T0 < SECS * 1000) {
    s = await st();
    if (!s || s.mode !== 'play' || !s.play) { await wait(1500); if (Date.now() - lastMove > 200000) { note('not in play for a long while', s?.mode); break; } continue; }
    const pl = s.play;
    // ---- fallen
    if (pl.dead) {
      stats.deaths++; await wait(900); await shot('fallen-' + stats.deaths);
      note('FELL', { place: here, level: pl.level, at: pl.at, killed: pl.killed, panel: await P(() => document.querySelector('[data-f=fallen]')?.innerText.replace(/\s+/g, ' ')), near: (await foes()).slice(0, 4).map(f => `${f.name} L${f.level}${f.rank ? ' ' + f.rank : ''}`) });
      await page.waitForFunction(() => !window.deepmark.play || window.deepmark.play.canRespawn(), null, { timeout: 30000 }).catch(() => {});
      await wait(500); await tap('[data-act=rise]').catch(() => {}); await wait(2500); await toPlay().catch(() => {}); await wait(2500);
      await shot('woke-' + stats.deaths); note('woke', { state: (await st()).play?.name, toasts: await toasts(), guide: (await guide())?.step });
      lastMove = Date.now(); continue;
    }
    // ---- somewhere new
    const now = placeKey(s);
    if (now !== here) { note('ARRIVED', { place: now, from: here, level: pl.level, secondsThere: Math.round((Date.now() - placeT) / 1000), stats: { ...stats } }); here = now; placeT = Date.now(); await wait(2200); await shot('arrive'); note('on arriving', { guide: (await guide())?.step, toasts: await toasts() }); lastMove = Date.now(); lastGuide = ''; if (pl.kind === 'town') { await gearUp('in town'); lastGear = Date.now(); } continue; }
    if (pl.level !== level) { level = pl.level; await wait(200); await shot('level-' + level); note('LEVEL', { level, place: here, minute: Math.round(secs() / 6) / 10 }); }
    // ---- a window
    if (s.windows.length) {
      lastMove = Date.now();
      if (await has('.dm-talkwin')) {
        stats.talks++; await wait(500);
        let presses = 0; const said = [], picked = [];
        for (let i = 0; i < 14 && await has('.dm-talkwin'); i++) {
          if (await has('.dm-talkwin [data-talk=all]')) { if (presses === 0) await shot('talk-' + stats.talks); await tap('.dm-talkwin [data-talk=all]').catch(() => {}); presses++; await wait(350); continue; }
          if (await has('.dm-talkwin [data-rep=skip], .dm-talkwin [data-rep=next]')) { await tap('.dm-talkwin [data-rep=skip], .dm-talkwin [data-rep=next]').catch(() => {}); presses++; await wait(350); continue; }
          const reps = await P(() => [...document.querySelectorAll('.dm-talkwin .dm-replies [data-rep]')].map(b => b.innerText.replace(/\s+/g, ' ')));
          said.push(await P(() => (document.querySelector('.dm-talkwin .dm-allwords') || document.querySelector('.dm-talkwin .dm-say') || document.querySelector('.dm-talkwin'))?.innerText.replace(/\s+/g, ' ').slice(0, 500)));
          if (i < 4) await shot('talk-' + stats.talks + '-card');
          // a new player takes the work and the reward: the first reply that is not a goodbye, else the goodbye
          let pick = reps.findIndex(t => !/^(leave|farewell|goodbye|not now|later|i must go|another time)/i.test(t)); if (pick < 0 || i > 8) pick = reps.length - 1;
          picked.push(reps[pick]);
          const b = page.locator('.dm-talkwin .dm-replies [data-rep]').nth(Math.max(0, pick)); await (phone ? b.tap({ timeout: 3000 }) : b.click({ timeout: 3000 })).catch(() => {}); presses++; await wait(800);
        }
        note('talk', { n: stats.talks, presses, said, picked, guide: (await guide())?.step });
        if (await has('.dm-talkwin')) await closeAll();
        continue;
      }
      if (await has('.dm-rewardwin')) {
        await wait(400); await shot('reward');
        const offers = await P(() => [...document.querySelectorAll('.dm-rewardwin [data-rw]')].map(b => b.innerText.replace(/\s+/g, ' ')));
        await tap('.dm-rewardwin [data-rw]').catch(() => {}); await wait(500); await shot('reward-picked');
        const take = await P(() => { const b = document.querySelector('.dm-rewardwin [data-rwtake]'); const r = b?.getBoundingClientRect(); return b ? { off: b.disabled, inView: r.top >= 0 && r.bottom <= innerHeight, text: b.innerText } : null; });
        note('reward', { offers, take });
        await tap('.dm-rewardwin [data-rwtake]').catch(() => {}); await wait(1200);
        if (await has('.dm-rewardwin')) { note('the reward window did not close', await winText()); await closeAll(); }
        await gearUp('after a reward'); lastGear = Date.now();
        continue;
      }
      await wait(400); await shot('window'); note('a window', { windows: s.windows, text: await winText() });
      const main = page.locator('.uk-win .dm-btn.dm-main:not([disabled])').first();
      if (await main.count()) { await main.scrollIntoViewIfNeeded().catch(() => {}); await (phone ? main.tap({ timeout: 3000 }) : main.click({ timeout: 3000 })).catch(() => {}); await wait(1200); }
      if ((await st()).windows.length) await closeAll();
      continue;
    }
    // ---- the screen offers the way home (its master is beaten): take what fell, then press it
    if (pl.cleared && await has('[data-act=gotown]:not([hidden])')) { await grab(); await shot('return-offered'); note('RETURN offered', { guide: (await guide())?.step?.text }); await tap('[data-act=gotown]').catch(() => {}); await wait(2500); lastMove = Date.now(); continue; }
    // ---- foes close by
    const F = await foes();
    if (F.length && F[0].d < 11) {
      const r = await fight(11, 30); stats.fights++;
      if (Date.now() - lastShot > 40000) { lastShot = Date.now(); await shot('fight'); }
      if (r === 'clear') { await wait(400); if (await P(() => window.deepmark.play.drops.count())) { await grab(); } }
      lastMove = Date.now();
      continue;
    }
    if (pl.drops > 0 && F.every(f => f.d > 12)) await grab();
    if (Date.now() - lastGear > 150000 && pl.kind !== 'town') { lastGear = Date.now(); await gearUp('now and then'); continue; }
    if (Date.now() - lastSave > 120000) { lastSave = Date.now(); await ctx.storageState({ path: STATE }).catch(() => {}); flush(); }
    if (Date.now() - lastShot > 60000) { lastShot = Date.now(); await shot('walking'); }
    // ---- the guide
    const g = await guide(); const key = `${g?.step?.kind}|${g?.step?.text}`;
    if (key !== lastGuide) { lastGuide = key; sameTap = 0; note('GUIDE', { place: here, step: g?.step && { kind: g.step.kind, text: g.step.text, to: g.step.to?.name || null }, pointer: g?.pointer, level: pl.level }); await shot('guide'); }
    if (g?.step?.kind === 'tip') { await shot('tip'); note('tip', g.step.text); await spendPoints(); continue; }
    // (past the self-spending levels: a player who was shown the ★ once spends at each level)
    if (pl.level > 5 && await P(() => document.querySelector('#hud [data-act=skills]')?.classList.contains('dm-glow'))) { await spendPoints(); }
    // stuck? (no step taken and nothing killed for a while)
    if (Math.hypot(pl.at[0] - lastAt[0], pl.at[1] - lastAt[1]) > 0.6 || pl.killed !== lastKills) { lastMove = Date.now(); lastAt = pl.at; lastKills = pl.killed; }
    if (Date.now() - lastMove > 45000) {
      stats.stuck++; await shot('stuck'); note('STUCK', { place: here, at: pl.at, guide: g, toasts: await toasts(), nearest: F[0] || null, hero: await hero(), moveTo: await P(() => { const p = window.deepmark.play, m = p.input.moveTo; return m ? { x: m.x, z: m.z, y: p.walk.y(m.x, m.z), heroY: p.walk.y(p.hero.x, p.hero.z), walkable: p.walk.walkable(m.x, m.z), sees: p.place.sees(p.hero, m) } : null; }) });
      if (stats.stuck > 6) break;
      // what a player does then: taps the ground somewhere else, then the arrow again
      await tapXY(W / 2 + (stats.stuck % 2 ? 90 : -90), H * 0.36); await wait(2500); lastMove = Date.now(); continue;
    }
    const to = g?.step?.to;
    if (to) {
      const h = await hero();
      if (h.moving) { await wait(700); continue; }                                    // on the way: let it walk
      if (await has('.dm-gptr:not([hidden])')) {
        stats.pointerTaps++; sameTap++;
        await tap('.dm-gptr').catch(async () => { note('the arrow would not take a tap', await P(() => { const e = document.querySelector('.dm-gptr'), r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { box: [r.x, r.y, r.width, r.height], on: top?.className || top?.tagName }; })); });
        await wait(900);
        if (sameTap > 6 && !(await hero()).moving) { await stepTowards(to.x, to.z, 6); stats.mapSteps++; await wait(900); }
      } else {
        // the arrow is hidden (it is within three steps): tap the thing itself
        const sp = await proj(to.x, to.z); sameTap++;
        if (sp.on) await tapXY(Math.max(20, Math.min(W - 20, sp.x)), Math.max(LIM.t - 80, Math.min(H - 300, sp.y - 12))); else await stepTowards(to.x, to.z, 4);
        await wait(1200);
        if (sameTap > 5) { if (phone) await page.locator('.dm-tb[data-a=grab]').tap({ timeout: 2000 }).catch(() => {}); else await page.keyboard.press('KeyE'); await wait(1200); }
      }
      continue;
    }
    // words but no arrow: the corner map — towards the nearest living foe
    if (F.length) { stats.mapSteps++; if (phone && pl.kind === 'dungeon') await stickWalk(F[0].x, F[0].z, 900); else { await stepTowards(F[0].x, F[0].z, 8); await wait(600); } if (DEBUG) console.log('   step', pl.at, 'foe', F[0].name, Math.round(F[0].d), 'killed', pl.killed); continue; }
    // nobody left to reach and a red gate on the corner map: walk up to it (the guide then shows its lever)
    const sg = await shutGate();
    if (sg) { const to = sg.stand || sg.gate; stats.mapSteps++; if (!stats.gateWalks++) note('nobody left to reach: walking to the shut gate on the corner map', { seen: sg.seen }); if (phone) await stickWalk(to.x, to.z, 900); else { await stepTowards(to.x, to.z, 8); await wait(600); } continue; }
    await shot('nothing-to-do'); note('NOTHING TO DO', { place: here, guide: g, state: pl }); await wait(4000);
    if (Date.now() - lastMove > 30000) break;
  }
  s = await st();
  note('END', { seconds: secs(), place: placeKey(s), state: s.play, guide: (await guide())?.step, stats, quests: await P(() => { const t = window.deepmark.play?.char?.dm?.trip; return t ? { quests: t.quests, cleared: t.cleared, waystones: t.waystones } : null; }), toastLog: await P(() => window.__tl) });
  await shot('end');
} catch (e) { errors.push('script: ' + e.message); note('SCRIPT ERROR', e.message); await shot('x-fail').catch(() => {}); }
note('errors', errors.slice(0, 12));
await ctx.storageState({ path: STATE }).catch(() => {});
flush();
await browser.close();
process.exit(errors.length ? 1 : 0);
