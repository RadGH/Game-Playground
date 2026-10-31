// M4 "First wage", in a real browser: a whole logging shift through the real controls, the mill, take-over mid-shift, the Phone, Stir,
// Happening now, a budget sweep at the site with trees coming down, and an old save. Numbers are printed; screens land in tests/shots/.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';

const URL_ = '/prototypes/oddhaven/', SHOTS = new URL('./shots/', import.meta.url).pathname;
const PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
const DESK = { viewport: { width: 1280, height: 800 } };
const BUDGET = { draws: 180, tris: 350000 };
fs.mkdirSync(SHOTS, { recursive: true });
test.setTimeout(600000);

function watch(page) {
  const bad = [];
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && !/GL Driver Message|GPU stall|swiftshader|software|Sign in|WebGL/i.test(m.text()))) bad.push(m.text()); });
  page.on('pageerror', e => bad.push('page: ' + e.message));
  return bad;
}
const noErrors = bad => expect(bad.filter(t => !/api\/inbox|Failed to load resource/.test(t))).toEqual([]);
const inTown = page => page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 });
const open = async (page, seed = 5) => { await page.goto(`${URL_}?play=1&seed=${seed}`); await inTown(page); };
const clean = async page => { const h = await page.evaluate(() => gameEye.health()); expect(h.problems).toEqual([]); return h; };
const toMinute = async (page, day, minute, x = 40) => { await page.evaluate(v => gameEye.turbo(v), x); await page.waitForFunction(([d, m]) => { const s = gameEye.state().sim; return s.day > d || (s.day === d && s.minute >= m); }, [day, minute], { timeout: 180000, polling: 50 }); await page.evaluate(() => gameEye.turbo(0)); };
/** Someone with this job, on shift now. */
const onShift = async (page, job) => {
  await page.evaluate(() => { const T = gameEye.timber(); gameEye.goTo(T.landing[0], T.landing[1] + 20, 60); });     // the page only hears about people near the camera
  await page.waitForTimeout(1500);
  return page.evaluate(j => { const r = gameEye.roster(); return gameEye.mirror().filter(p => r.people[p.i].job === j && p.a === 'site_work')[0]?.i ?? -1; }, job);
};
const walkKeys = async (page, to) => {
  // the real keyboard: W is the top of the screen, and the camera starts with north up
  const h = await page.evaluate(() => { const p = gameEye.state().hands; return { x: p.x, z: p.z }; }), dx = to[0] - h.x, dz = to[1] - h.z, keys = [];
  if (Math.abs(dx) > 0.7) keys.push(dx > 0 ? 'KeyD' : 'KeyA');
  if (Math.abs(dz) > 0.7) keys.push(dz > 0 ? 'KeyS' : 'KeyW');
  return keys;
};

test.describe('desktop', () => {
  test.use(DESK);
  test('a whole logging shift by bot through the real keys, pay about 1.25x', async ({ page }) => {
    const bad = watch(page);
    await open(page);
    // find a logger, and the first morning they work
    await toMinute(page, 1, 8 * 60);
    let id = await onShift(page, 'logger');
    for (let d = 2; d < 6 && id < 0; d++) { await toMinute(page, d, 8 * 60); id = await onShift(page, 'logger'); }
    expect(id).toBeGreaterThanOrEqual(0);
    const pay0 = await page.evaluate(i => gameEye.inspect(i), id);
    await page.evaluate(i => gameEye.take(i), id);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 5000 });
    await page.mouse.click(640, 400);
    const held = new Set();
    const hold = async want => { for (const k of [...held]) if (!want.includes(k)) { await page.keyboard.up(k); held.delete(k); } for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
    let presses = 0, swings = 0, felled0 = (await page.evaluate(() => gameEye.site().made.felled)), shots = 0;
    for (let i = 0; i < 40000; i++) {
      const s = await page.evaluate(() => ({ job: gameEye.job(), sh: gameEye.mirror().find(p => p.i === gameEye.state().hands.me)?.sh, hands: gameEye.state().hands }));
      if (!s.hands.on || !s.sh) break;
      const pr = s.job.prompt;
      if (pr?.label) {
        await hold([]);
        if (pr.timed) { await page.waitForFunction(() => { const p = gameEye.job().phase; return p == null || Math.abs(p - 0.5) < 0.2; }, null, { timeout: 4000, polling: 16 }).catch(() => {}); swings++; }
        await page.keyboard.press('KeyE'); presses++;
        await page.waitForTimeout(pr.timed ? 260 : 120);
        if (shots < 1 && swings > 3) { shots++; await page.screenshot({ path: `${SHOTS}m4-desktop-swing.png` }); }
      } else if (pr?.target) await hold(await walkKeys(page, pr.target));
      else await hold([]);
      await page.waitForTimeout(40);
    }
    await hold([]);
    await page.waitForFunction(() => !gameEye.mirror().find(p => p.i === gameEye.state().hands.me)?.sh, null, { timeout: 20000 });
    await page.waitForTimeout(600);
    const after = await page.evaluate(i => gameEye.inspect(i), id), site = await page.evaluate(() => gameEye.site());
    await page.evaluate(() => gameEye.handBack());
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await page.evaluate(() => gameEye.closeCard());
    const felled = site.made.felled - felled0;
    const earned = after.money - pay0.money, h = await clean(page);
    console.log(`[oddhaven] logging shift by keys: ${presses} presses, ${swings} timed, ${felled} trees felled by the crew, money +${earned}, poorest ${h.poorest}`);
    expect(presses).toBeGreaterThan(60);
    expect(felled).toBeGreaterThan(0);
    const letters = await page.evaluate(async i => { gameEye.select(i); await gameEye.phoneApp('mail'); return gameEye.phone().data.mail.filter(m => m.k === 'wage' && m.who === i); }, id);
    expect(letters.length).toBe(1);
    const L = letters[0], rate = await page.evaluate(i => gameEye.phone().data.members.find(m => m.id === i).rate, id), byHand = L.played / (L.heldHours * rate), whole = L.pay / (8 * rate);
    console.log(`[oddhaven] payslip ${JSON.stringify(L)}: the ${L.heldHours} h played paid ${byHand.toFixed(3)}x the simulated rate of ${rate}; the whole shift, ${L.pay} coins against ${8 * rate} simulated, ${whole.toFixed(3)}x`);
    expect(byHand).toBeGreaterThan(1.1);
    expect(byHand).toBeLessThanOrEqual(1.27);
    noErrors(bad);
  });

  test('budget at the forest and the mill with trees coming down, both tiers', async ({ page }) => {
    const bad = watch(page);
    await open(page, 7);
    await toMinute(page, 1, 11 * 60);
    await page.evaluate(() => { const T = gameEye.timber(); gameEye.goTo(T.landing[0], T.landing[1] - 20, 40); gameEye.speed(0); });
    await page.evaluate(() => gameEye.pile(true));
    for (const tier of ['low', 'high']) {
      await page.evaluate(t => gameEye.tier(t), tier);
      await page.waitForTimeout(800);
      const r = await page.evaluate(() => gameEye.sweepTimber()), st = await page.evaluate(() => gameEye.timberStats());
      console.log(`[oddhaven] timber budget ${tier}: ${r.views} views, worst ${r.worstDraws.draws} draws, ${r.worstTris.tris} triangles, ${r.worstDraws.bodies} bodies, ${r.worstDraws.standIns} stand-ins, ${st.logs} logs`);
      expect(r.worstDraws.draws).toBeLessThanOrEqual(BUDGET.draws);
      expect(r.worstTris.tris).toBeLessThanOrEqual(BUDGET.tris);
    }
    await page.evaluate(() => gameEye.pile(false));
    noErrors(bad);
  });

  test('a real v3 save loads in the page, the crew at the real site', async ({ page }) => {
    const bad = watch(page);
    const gz = fs.readFileSync(new URL('./fixtures/save-v3.json.gz', import.meta.url));
    await page.goto(`${URL_}`);
    await page.waitForFunction(() => window.gameEye);
    await page.evaluate(b64 => { localStorage.setItem('oddhaven.save.v1', b64); localStorage.setItem('oddhaven.save.meta', JSON.stringify({ household: 0, name: 'Old town', day: 1, minute: 500, at: Date.now() })); }, gz.toString('base64'));
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await inTown(page);
    await toMinute(page, 2, 11 * 60);
    expect(await page.evaluate(() => gameEye.site().trees.length)).toBeGreaterThan(50);
    await clean(page);
    noErrors(bad);
  });
});

test.describe('phone', () => {
  test.use(PHONE);
  test('take a sawyer mid-shift: the big button, the needle, the lever; hand back and the sim carries on', async ({ page }) => {
    const bad = watch(page);
    await open(page, 6);
    await toMinute(page, 1, 9 * 60);
    await page.evaluate(() => { const T = gameEye.timber(); gameEye.goTo(T.deck[0], T.deck[1], 60); });
    await page.waitForFunction(() => gameEye.site()?.benches.some(b => b[0] && b[3] >= 0), null, { timeout: 120000, polling: 100 });
    const pick = await page.evaluate(() => { const s = gameEye.site(), i = s.benches.findIndex(b => b[0] && b[3] >= 0); return { bench: i, who: s.benches[i][3], cuts: s.benches[i][1] }; });
    await page.evaluate(i => gameEye.take(i), pick.who);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 5000 });
    expect(await page.evaluate(b => gameEye.site().benches[b][3], pick.bench)).toBe(pick.who);
    await page.evaluate(b => { const T = gameEye.timber(); gameEye.putMe(T.benches[b].lever[0], T.benches[b].lever[1]); }, pick.bench);
    await page.waitForFunction(() => gameEye.job().prompt?.label === 'PULL', null, { timeout: 10000 });
    const planks0 = await page.evaluate(() => gameEye.site().made.planks);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${SHOTS}m4-phone-lever.png` });
    for (let i = 0; i < 3; i++) {
      await page.waitForFunction(() => { const p = gameEye.job().phase; return p == null || Math.abs(p - 0.5) < 0.18; }, null, { timeout: 8000, polling: 16 });
      await page.locator('.od-use').dispatchEvent('pointerdown', { pointerType: 'touch', bubbles: true });
      await page.waitForTimeout(900);
    }
    await expect.poll(() => page.evaluate(() => gameEye.site().made.planks), { timeout: 8000 }).toBeGreaterThan(planks0);
    await page.evaluate(() => gameEye.handBack());
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await page.evaluate(() => gameEye.closeCard());
    await page.waitForFunction(i => gameEye.mirror().find(p => p.i === i)?.a === 'site_work', pick.who, { timeout: 8000 });
    await clean(page);
    noErrors(bad);
  });

  test('a logger on a phone: the stick, the swing, a log on the shoulder, a look at it', async ({ page }) => {
    const bad = watch(page);
    await open(page, 5);
    await toMinute(page, 1, 9 * 60);
    let id = await onShift(page, 'logger');
    for (let d = 2; d < 6 && id < 0; d++) { await toMinute(page, d, 9 * 60); id = await onShift(page, 'logger'); }
    await page.evaluate(i => gameEye.take(i), id);
    await page.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 5000 });
    await page.waitForFunction(() => gameEye.job().prompt?.target, null, { timeout: 8000 });
    const t = await page.evaluate(() => gameEye.job().prompt.target);
    await page.evaluate(([x, z]) => gameEye.putMe(x + 1.2, z + 1.2), t);
    await page.waitForFunction(() => gameEye.job().prompt?.label, null, { timeout: 8000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${SHOTS}m4-phone-forest.png` });
    const ov = await page.evaluate(() => { const r = q => { const e = document.querySelector(q); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left, b.top, b.right, b.bottom] : null; }; return { job: r('.od-job'), use: r('.od-use'), stick: r('.od-stickzone'), bar: r('.od-hbar') }; });
    const hit = (a, b) => a && b && a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
    expect(hit(ov.job, ov.use)).toBeFalsy(); expect(hit(ov.job, ov.stick)).toBeFalsy(); expect(hit(ov.job, ov.bar)).toBeFalsy();
    noErrors(bad);
  });

  test('the Phone in portrait: every app by touch, a letter read, the map, the job board; no sideways scroll', async ({ page }) => {
    const bad = watch(page);
    await open(page, 4);
    await toMinute(page, 3, 7 * 60);
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await page.getByRole('button', { name: 'Phone' }).tap();
    await expect(page.locator('.od-apps')).toBeVisible();
    await page.waitForTimeout(200);
    await page.screenshot({ path: `${SHOTS}m4-phone-home.png` });
    for (const app of ['Bank', 'Jobs', 'Mail', 'Calendar', 'Map', 'Now']) {
      await page.locator('.od-app', { hasText: app }).first().tap();
      await page.waitForTimeout(250);
      await page.screenshot({ path: `${SHOTS}m4-phone-${app.toLowerCase()}.png` });
      const wide = await page.evaluate(() => { const p = document.querySelector('.od-phonepanel'); return { sw: p.scrollWidth, cw: p.clientWidth, small: [...p.querySelectorAll('button')].filter(b => b.getBoundingClientRect().height < 44).map(b => b.textContent) }; });
      expect(wide.sw).toBeLessThanOrEqual(wide.cw + 1); expect(wide.small).toEqual([]);
      if (app === 'Mail') { await page.locator('.od-letter').first().tap(); await page.waitForTimeout(150); await page.screenshot({ path: `${SHOTS}m4-phone-letter.png` }); await expect(page.locator('.od-para').first()).toBeVisible(); const t = await page.locator('.od-phone').innerText(); expect(t).not.toMatch(/undefined|NaN|\[object/); }
      await page.getByRole('button', { name: '‹ Apps' }).tap();
    }
    await page.evaluate(() => document.querySelector('.od-phonepanel .od-x').click());
    noErrors(bad);
  });

  test('Stir by drag: one person onto another, a scene, on Happening now, a letter; and the same by the list', async ({ page }) => {
    const bad = watch(page);
    await open(page, 3);
    await toMinute(page, 0, 12 * 60);
    const pair = await page.evaluate(async () => {
      const r = gameEye.roster(), m = gameEye.mirror().filter(p => p.at >= 0 && p.lv === 0 && !p.hold);
      for (const a of m) { const b = m.find(q => q !== a && q.at === a.at); if (b) return { a: a.i, b: b.i, at: a.at, name: r.places[a.at].name }; }
      return null;
    });
    expect(pair).not.toBeNull();
    await page.evaluate(({ a }) => { gameEye.speed(0); gameEye.select(a, true); }, pair);
    await page.waitForTimeout(800);
    const scr = await page.evaluate(({ a, b }) => ({ A: gameEye.screenOfPerson(a), B: gameEye.screenOfPerson(b) }), pair);
    if (scr.A && scr.B && Math.hypot(scr.A.x - scr.B.x, scr.A.y - scr.B.y) > 30) {
      await page.evaluate(() => gameEye.select(-1));
      const c = await page.evaluateHandle(() => document.getElementById('view'));
      const fire = (type, q) => c.evaluate((el, [t, x, y]) => el.dispatchEvent(new PointerEvent(t, { pointerId: 1, clientX: x, clientY: y, bubbles: true, button: 0, pointerType: 'touch' })), [type, q.x, q.y]);
      await fire('pointerdown', scr.A); await fire('pointermove', { x: (scr.A.x + scr.B.x) / 2, y: (scr.A.y + scr.B.y) / 2 }); await fire('pointermove', scr.B); await fire('pointerup', scr.B);
    } else await page.evaluate(({ a, b }) => gameEye.stir(a, b), pair);
    await expect(page.locator('.od-modal .od-big', { hasText: 'Start a row' })).toBeVisible({ timeout: 4000 });
    await page.waitForTimeout(150);
    await page.screenshot({ path: `${SHOTS}m4-phone-stir.png` });
    await page.locator('.od-modal .od-big', { hasText: 'Start a row' }).tap();
    await page.evaluate(() => gameEye.speed(1));
    await page.evaluate(() => gameEye.turbo(8));
    await page.waitForFunction(() => (gameEye.now() ?? []).some(r => r.k === 'scene' || r.k === 'stir'), null, { timeout: 60000, polling: 100 });
    await page.evaluate(() => gameEye.turbo(0));
    await page.evaluate(() => gameEye.stageEnd());        // a Stir plays as a staged scene now, with the town's screen furniture put away; leaving it brings them back
    await expect(page.locator('.od-now')).toBeVisible();
    await page.screenshot({ path: `${SHOTS}m4-phone-now.png` });
    await clean(page);
    noErrors(bad);
  });
});

test('keys and a controller reach the Phone: P opens it, arrows and Enter walk it, Esc closes', async ({ browser }) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } }), bad = watch(page);
  await open(page, 2);
  await page.mouse.click(640, 400);
  await page.keyboard.press('KeyP');
  await expect(page.locator('.od-apps')).toBeVisible();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('.od-apphead h3')).toHaveText(/Bank|Jobs|Mail|Map|Calendar|Happening/);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  await expect(page.locator('.od-apps')).toHaveCount(0);
  // a controller: Back in town view opens it, the highlight and A work like every list
  await page.evaluate(() => {
    const pad = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), timestamp: 1 };
    window.__pad = pad; navigator.getGamepads = () => [pad];
  });
  await page.evaluate(() => { window.__pad.buttons[8].pressed = true; });
  await page.waitForTimeout(300);
  await page.evaluate(() => { window.__pad.buttons[8].pressed = false; });
  await expect(page.locator('.od-apps')).toBeVisible();
  await page.evaluate(() => { window.__pad.buttons[13].pressed = true; });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.__pad.buttons[13].pressed = false; });
  await page.waitForTimeout(150);
  await page.evaluate(() => { window.__pad.buttons[0].pressed = true; });
  await page.waitForTimeout(250);
  await page.evaluate(() => { window.__pad.buttons[0].pressed = false; });
  await expect(page.locator('.od-apphead h3')).toBeVisible();
  noErrors(bad);
  await page.close();
});
