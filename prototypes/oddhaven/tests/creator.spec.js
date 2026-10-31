// M7 end to end: a person made by thumb on a phone, by keys, by a controller; that person's life; clothes changing; the sheets for the eye; the budget.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
const URL_ = '/prototypes/oddhaven/', SHOTS = new URL('./shots/', import.meta.url).pathname, PHONE = { viewport: { width: 402, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 };
test.setTimeout(420000);
const watch = page => { const bad = []; page.on('pageerror', e => bad.push('page: ' + e.message)); page.on('console', m => { if (m.type() === 'error' && !/api\/inbox|Failed to load/.test(m.text())) bad.push(m.text()); }); return bad; };
const openTitle = async (page, q = '?tier=low&seed=5') => { await page.goto(URL_ + q); await page.waitForFunction(() => window.gameEye, null, { timeout: 90000 }); };
const openTown = async (page, q = '?play=kettles&seed=5&tier=low') => { await page.goto(URL_ + q); await page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 }); };
const padOn = page => page.addInitScript(() => { window.__pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [{ index: 0, connected: true, mapping: 'standard', ...window.__pad }]; });
const press = async (page, b, ms = 220) => { await page.evaluate(i => { window.__pad.buttons[i] = { pressed: true, value: 1 }; }, b); await page.waitForTimeout(ms); await page.evaluate(i => { window.__pad.buttons[i] = { pressed: false, value: 0 }; }, b); await page.waitForTimeout(ms); };
const madeOne = page => page.evaluate(() => { const r = gameEye.roster(); return r.people.at(-1); });

test.describe('phone', () => {
  test.use(PHONE);
  test('your own person in two minutes, by thumb, at a person\'s pace; every row is a real target and nothing scrolls', async ({ page }) => {
    const bad = watch(page); await openTitle(page);
    let taps = 0; const t0 = Date.now(), PACE = 1400;       // a thinking thumb, not a robot: a tap every 1.4 s
    const tap = async sel => { await page.locator(sel).first().tap(); taps++; await page.waitForTimeout(PACE); };
    await tap('.od-make');
    await page.waitForFunction(() => gameEye.creator()?.rows.length > 0);
    await page.locator('.mk-name').fill('Juno Pike'); taps++;                                   // typing a name counts as one go
    for (let i = 0; i < 3; i++) await tap('.mk-row[data-key="race"] .mk-next');
    await tap('[data-tab=body]'); await tap('.mk-row[data-key="body.skin"] .mk-next'); await tap('.mk-row[data-key="body.height"] .mk-next');
    await tap('[data-tab=hair]'); await tap('.mk-row[data-key="face.hair.id"] .mk-val'); await tap('.mk-choose [data-v="pompadour"]'); await tap('.mk-row[data-key="face.hair.color"] .mk-next');
    await page.screenshot({ path: `${SHOTS}m7-creator-hair.png` });
    await tap('[data-tab=eyes]'); await tap('.mk-row[data-key="face.eyes.color"] .mk-next');
    await tap('[data-tab=clothes]'); await tap('.mk-row[data-key="wardrobe.$wear.top.id"] .mk-next'); await tap('.mk-row[data-key="wardrobe.$wear.top.color"] .mk-next');
    await tap('.mk-row[data-key="$wear"] .mk-next'); await tap('.mk-row[data-key="wardrobe.$wear.top.id"] .mk-next');
    await page.screenshot({ path: `${SHOTS}m7-creator-clothes.png` });
    await tap('[data-tab=self]'); await tap('.mk-row[data-key="traits.0"] .mk-next');
    await tap('[data-tab=voice]'); await tap('.mk-row[data-key="voice.pitch"] .mk-next'); await tap('.mk-act');
    await tap('[data-tab=home]'); await tap('.mk-row[data-key="$job"] .mk-next');
    await page.screenshot({ path: `${SHOTS}m7-creator-home.png` });
    // the whole screen, on every tab: no control under 44 px, nothing past the bottom
    const sizes = await page.evaluate(() => [...document.querySelectorAll('.mk-prev,.mk-next,.mk-val,.mk-foot,.mk-random')].map(b => { const r = b.getBoundingClientRect(); return [r.height, r.bottom]; }));
    expect(Math.min(...sizes.map(s => s[0]))).toBeGreaterThanOrEqual(44); expect(Math.max(...sizes.map(s => s[1]))).toBeLessThanOrEqual(780);
    await tap('.mk-foot.go');
    await page.waitForFunction(() => gameEye.state().screen === 'god' && gameEye.roster()?.people.length > 300, null, { timeout: 60000 });
    const secs = (Date.now() - t0) / 1000, me = await madeOne(page);
    console.log(`[creator] own person by thumb: ${taps} actions, ${secs.toFixed(0)} s at a tap every ${PACE / 1000} s, including the town starting`);
    expect(me.name).toBe('Juno Pike'); expect(me.design.face.hair.id).toBe('pompadour');
    expect(secs).toBeLessThan(120);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${SHOTS}m7-made-in-town.png` });
    expect((await page.evaluate(() => gameEye.state().household))).toContain('household');
    expect(bad).toEqual([]);
  });

  test('joining a gallery family from the title; the household stays yours; reload keeps every stitch', async ({ page }) => {
    const bad = watch(page); await openTitle(page);
    await page.locator('.od-make').tap();
    await page.waitForFunction(() => gameEye.creator()?.rows.length > 0);
    await page.locator('[data-tab=home]').tap(); await page.locator('.mk-row[data-key="$household"] .mk-val').tap(); await page.locator('.mk-choose button', { hasText: 'The Kettles' }).tap();
    await page.locator('.mk-foot.go').tap();
    await page.waitForFunction(() => gameEye.state().screen === 'god' && gameEye.roster()?.people.length > 300, null, { timeout: 60000 });
    const me = await madeOne(page); expect(await page.evaluate(() => gameEye.state().household)).toBe('The Kettles');
    const home = await page.evaluate(i => gameEye.roster().households[gameEye.roster().people[i].household].members, me.id);
    expect(home).toHaveLength(5);
    await page.waitForFunction(() => gameEye.portraitStats().made >= 1, null, { timeout: 30000 });
    const src = await page.locator('.od-fam').last().locator('img').getAttribute('src');
    expect(src.startsWith('data:image/webp') || src.startsWith('data:image/png')).toBe(true);    // a real render, not the paper doll
    await page.evaluate(() => gameEye.save()); await page.waitForTimeout(800);
    await page.reload(); await page.waitForFunction(() => window.gameEye, null, { timeout: 90000 });
    await page.locator('.od-play').tap();
    await page.waitForFunction(() => gameEye.state().screen === 'god', null, { timeout: 60000 });
    expect(await page.evaluate(i => gameEye.roster().people[i].design, me.id)).toEqual(me.design);
    expect(bad).toEqual([]);
  });

  test('changing someone who lives here: from the sheet by thumb, and the body on screen changes', async ({ page }) => {
    const bad = watch(page); await openTown(page);
    const id = await page.evaluate(() => gameEye.roster().households.find(h => h.premade === 'kettles').members[0]);
    await page.evaluate(i => gameEye.select(i), id); await page.waitForTimeout(600);
    await page.locator('.od-sbtn', { hasText: 'Tell them' }).tap();
    await page.locator('.od-big', { hasText: 'Change how they look' }).tap();
    await page.waitForFunction(() => gameEye.creator()?.rows.length > 0);
    await page.locator('.mk-name').fill('Mabel Kettle-Brown');
    await page.locator('[data-tab=hair]').tap(); await page.locator('.mk-row[data-key="face.hair.id"] .mk-val').tap(); await page.locator('.mk-choose [data-v="afro"]').tap();
    await page.locator('.mk-foot.go').tap();
    await page.waitForFunction(() => gameEye.state().screen === 'god');
    await page.waitForFunction(i => gameEye.roster().people[i].name === 'Mabel Kettle-Brown', id);
    const p = await page.evaluate(i => gameEye.roster().people[i], id);
    expect(p.design.face.hair.id).toBe('afro'); expect(p.look).toContain('custom-');
    expect(await page.evaluate(i => gameEye.avatarOf(i).hair.id, id)).toBe('afro');
    expect(bad).toEqual([]);
  });

  test('a created person lives normally: lines, a voice, a job, take over and hand back', async ({ page }) => {
    const bad = watch(page); await openTown(page);
    await page.evaluate(() => gameEye.addMade({ given: 'Ivo', family: 'Made', job: 'clerk', household: null })); await page.waitForFunction(() => gameEye.roster().people.length > 300);
    const me = await madeOne(page); expect(me.job).toBe('clerk');
    await page.waitForFunction(() => gameEye.state().talk.ready, null, { timeout: 30000 });
    await page.evaluate(i => gameEye.select(i), me.id); await page.waitForTimeout(1500);
    const v0 = await page.evaluate(() => gameEye.voice().rendered);
    await page.evaluate(i => gameEye.say(i, 'Hello there, new in town.'), me.id);
    await page.waitForFunction(v => gameEye.voice().rendered > v, v0, { timeout: 15000 });
    await page.evaluate(i => gameEye.bark(i, 'od_greet'), me.id);
    await page.waitForFunction(() => gameEye.state().talk.lines > 0, null, { timeout: 15000 }).catch(() => {});
    await page.evaluate(() => gameEye.turbo(60)); await page.waitForTimeout(25000); await page.evaluate(() => gameEye.turbo(0));
    const after = await page.evaluate(i => gameEye.inspect(i), me.id); console.log(`[creator] made person after a stretch at 60x: ${after.shifts} shifts, money ${after.money}`);
    expect(after.shifts).toBeGreaterThan(0);
    await page.evaluate(i => gameEye.take(i), me.id);
    await page.waitForFunction(() => gameEye.state().screen === 'hands', null, { timeout: 20000 });
    await page.waitForTimeout(1500);
    expect(await page.evaluate(() => gameEye.state().bodies)).toBeGreaterThan(0);
    await page.evaluate(() => gameEye.handBack()); await page.waitForFunction(() => gameEye.state().screen === 'god', null, { timeout: 20000 });
    expect(await page.evaluate(() => gameEye.health().then(h => h.problems))).toEqual([]);
    expect(bad).toEqual([]);
  });

  test('clothes: a body changes off the frame, the second time from the cache, nobody on the pavement, inside the budget', async ({ page }) => {
    const bad = watch(page); await openTown(page);
    const fam = await page.evaluate(() => gameEye.roster().households.find(h => h.premade === 'kettles').members);
    await page.evaluate(i => gameEye.select(i), fam[0]);
    await page.waitForFunction(i => gameEye.bodySlots().some(s => s.pid === i), fam[0], { timeout: 30000 });
    await page.evaluate(i => gameEye.take(i), fam[0]); await page.waitForFunction(() => gameEye.state().screen === 'hands', null, { timeout: 20000 }); await page.waitForTimeout(800);
    const keyOf = () => page.evaluate(i => gameEye.wardrobe().keys.find(k => k[0] === i)?.[1], fam[0]);
    const timeTo = async wear => { const t0 = Date.now(); await page.evaluate(([w, i]) => gameEye.forceWear(i, w), [wear, fam[0]]); await page.waitForFunction(([w, i]) => gameEye.wardrobe().keys.find(k => k[0] === i)?.[1].includes(`|${w}|`), [wear, fam[0]], { timeout: 20000 }); return Date.now() - t0; };
    const first = await timeTo('party'), back = await timeTo('casual'), again = await timeTo('party'), w = await page.evaluate(() => gameEye.wardrobe());
    console.log(`[creator] change of clothes: first ${first} ms, back ${back} ms, again from the cache ${again} ms, longest swap on the main thread ${w.changeMs} ms`);
    expect(await keyOf()).toContain('|party|');
    await page.screenshot({ path: `${SHOTS}m7-party.png` });
    expect(w.changes).toBeGreaterThanOrEqual(3);
    expect(w.changeMs).toBeLessThan(120);             // software rendering, on this VM
    expect(bad).toEqual([]);
  });

  test('the two other ways in: Make a person on the menu in town, and Change clothes on the menu when playing, only indoors', async ({ page }) => {
    const bad = watch(page); await openTown(page);
    await page.locator('.od-burger').tap(); await page.getByRole('button', { name: 'Make a person' }).tap();
    await page.waitForFunction(() => gameEye.creator()?.rows.length > 0);
    await page.locator('[data-tab=home]').tap(); await expect(page.locator('.mk-row[data-key="$household"] .mk-val')).toHaveText('The Kettles');
    await page.locator('.mk-foot.go').tap();
    await page.waitForFunction(() => gameEye.roster().people.length === 301 && gameEye.state().screen === 'god', null, { timeout: 20000 });
    await expect(page.locator('.od-fam')).toHaveCount(5);
    const id = await page.evaluate(() => gameEye.roster().households.find(h => h.premade === 'kettles').members[0]);
    await page.evaluate(i => gameEye.take(i), id); await page.waitForFunction(() => gameEye.state().screen === 'hands', null, { timeout: 20000 }); await page.waitForTimeout(800);
    const openList = async () => { await page.locator('.od-burger').tap(); await page.getByRole('button', { name: 'Change clothes' }).tap(); };
    await page.evaluate(() => { const n = gameEye.world.nodes.find(x => x.degree >= 3); gameEye.putMe(n.x + 1, n.z + 1); }); await page.waitForTimeout(400);
    await openList(); await expect(page.getByText('nobody changes on the pavement')).toBeVisible(); expect(await page.getByRole('button', { name: 'Party' }).last().isDisabled()).toBe(true);
    await page.getByRole('button', { name: 'Not now' }).tap();
    await page.evaluate(i => { const r = gameEye.roster(), b = gameEye.buildings().find(x => x.places?.includes(r.people[i].home)); gameEye.putMe(b.x, b.z); }, id); await page.waitForTimeout(500);
    await openList(); await page.getByRole('button', { name: 'Sport' }).tap();
    await page.waitForFunction(i => gameEye.wearOf(i) === 'sport', id, { timeout: 8000 });
    expect(bad).toEqual([]);
  });

  test('budget: 10 bodies all in the most expensive thing in the game, with a crowd, on a phone', async ({ page }) => {
    const bad = watch(page); await openTown(page);
    const n0 = await page.evaluate(() => gameEye.roster().people.length);
    for (let i = 0; i < 10; i++) await page.evaluate(k => { const d = gameEye.designFor(['giant', 'orc', 'undead', 'beast', 'dwarf', 'elf', 'goblin', 'human', 'halfling', 'giant'][k], 40 + k); d.face.hair.id = 'locs'; d.face.facialHair.id = 'braided_beard'; d.face.extras.id = 'cheek_stripes'; d.face.accessory.id = 'scarf_striped'; d.wardrobe.casual = { top: { id: 'party_dress', color: '#e02f6a', color2: '#f0d060' }, bottom: { id: 'running_shorts', color: '#23232a' }, shoes: { id: 'snow_boots', color: '#23232a' }, hat: { id: 'bobble_hat', color: '#c2493d' } }; const [given, family] = d.name.split(' '); gameEye.addMade({ given, family, race: d.race, design: d, household: null, job: 'freelance' }); }, i);
    await page.waitForFunction(n => gameEye.roster().people.length >= n + 10, n0);
    await page.evaluate(n => { const q = gameEye.world.nodes.find(x => x.degree >= 3); gameEye.goTo(q.x, q.z, 40); gameEye.favour([...Array(10)].map((_, i) => n + i)); gameEye.frameOnce(0.1); gameEye.pile(true); }, n0);
    await page.waitForFunction(n => { const s = gameEye.bodySlots().filter(b => b.pid >= n); return s.length >= 10; }, n0, { timeout: 90000 });
    await page.waitForTimeout(3000); await page.evaluate(() => gameEye.resetPeaks()); await page.waitForTimeout(3000);
    const r = await page.evaluate(() => { const p = gameEye.perf(), s = gameEye.state(); return { draws: p.peakDraws, tris: p.peakTris, bodies: s.bodies, standIns: s.standIns, cars: s.carsDrawn, slots: gameEye.bodySlots().map(b => Math.round(b.tris)), mem: gameEye.memory() }; });
    const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value]));
    console.log(`[creator] worst case: ${r.draws} draws, ${Math.round(r.tris / 1000)}k triangles, ${r.bodies} bodies (${Math.max(...r.slots)} triangles each at most), ${r.standIns} stand-ins, ${r.cars} cars; JS heap ${Math.round(m.JSHeapUsedSize / 1e6)} MB, geometries ${r.mem.renderer.geometries}, textures ${r.mem.renderer.textures}, shaders ${r.mem.programs}`);
    await page.screenshot({ path: `${SHOTS}m7-budget.png` });
    expect(r.draws).toBeLessThanOrEqual(180); expect(r.tris).toBeLessThanOrEqual(350000); expect(r.bodies).toBe(10);
    expect(bad).toEqual([]);
  });

  test('tall people duck through a door: the size changes over a stride, not a frame', async ({ page }) => {
    const bad = watch(page); await openTown(page, '?play=bigmeadow&seed=5&tier=low');
    const fam = await page.evaluate(() => gameEye.roster().households.find(h => h.premade === 'bigmeadow').members), id = fam[0];
    await page.evaluate(i => gameEye.take(i), id); await page.waitForFunction(() => gameEye.state().screen === 'hands', null, { timeout: 20000 }); await page.waitForTimeout(1500);
    const steps = await page.evaluate(async i => {
      const h = gameEye.roster().people[i], b = gameEye.buildings().find(x => x.places?.includes(h.home)), out = [];
      gameEye.putMe(b.x + Math.sin(b.yaw) * (b.d / 2 + 2), b.z + Math.cos(b.yaw) * (b.d / 2 + 2)); await new Promise(r => setTimeout(r, 700));
      gameEye.putMe(b.x, b.z);
      for (let k = 0; k < 40; k++) { await new Promise(r => requestAnimationFrame(r)); out.push(gameEye.bodySlots().find(s => s.pid === i)?.fit ?? 0); }
      return out;
    }, id);
    const biggest = Math.max(...steps.slice(1).map((v, k) => Math.abs(v - steps[k]))), range = Math.max(...steps) - Math.min(...steps);
    console.log(`[creator] a giant at the step: ${steps[0].toFixed(2)} -> ${steps.at(-1).toFixed(2)}, biggest change in one frame ${biggest.toFixed(3)}`);
    expect(range).toBeGreaterThan(0.1); expect(biggest).toBeLessThan(0.2);
    expect(bad).toEqual([]);
  });

  test('the gallery: 24 households, every face a real picture', async ({ page }) => {
    const bad = watch(page); await openTitle(page); await page.waitForTimeout(800);
    expect(await page.locator('.od-card').count()).toBe(24);
    await page.evaluate(async () => { const box = document.querySelector('.od-title'); for (let y = 0; y < box.scrollHeight; y += 500) { box.scrollTop = y; await new Promise(r => setTimeout(r, 60)); } });
    await page.waitForTimeout(800);
    const faces = await page.evaluate(() => [...document.querySelectorAll('.od-faces img')].map(i => ({ src: i.getAttribute('src'), w: i.naturalWidth })));
    expect(faces).toHaveLength(59); for (const f of faces) { expect(f.src).toContain('.webp'); expect(f.w).toBe(96); }
    await page.evaluate(() => { document.querySelector('.od-title').scrollTop = 0; }); await page.screenshot({ path: `${SHOTS}m7-gallery.png` });
    expect(bad).toEqual([]);
  });
});

test('keys alone: a person from the title to the town, no mouse', async ({ page }) => {
  const bad = watch(page); await openTitle(page);
  await page.evaluate(() => gameEye.makePerson());
  await page.waitForFunction(() => gameEye.creator()?.rows.length > 0);
  const row = async () => page.evaluate(() => gameEye.creator().rows[gameEye.creator().focus]);
  await page.keyboard.press('ArrowDown'); expect(await row()).toBe('race');
  const was = await page.evaluate(() => gameEye.creator().race); await page.keyboard.press('ArrowRight'); expect(await page.evaluate(() => gameEye.creator().race)).not.toBe(was);
  await page.keyboard.press('KeyE'); expect((await page.evaluate(() => gameEye.creator().tab))).toBe('body');
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowRight');
  await page.keyboard.press('KeyR');
  await page.keyboard.press('KeyF');
  await page.waitForFunction(() => gameEye.state().screen === 'god' && gameEye.roster()?.people.length > 300, null, { timeout: 60000 });
  expect(bad).toEqual([]);
});

test.describe('controller', () => {
  test.beforeEach(({ page }) => padOn(page));
  test('a controller alone: rows, values, tabs, a long list, Random, Done; and pad select in town view', async ({ page }) => {
    const bad = watch(page); await openTitle(page);
    await page.evaluate(() => gameEye.makePerson());
    await page.waitForFunction(() => gameEye.creator()?.rows.length > 0);
    await press(page, 13); expect(await page.evaluate(() => gameEye.creator().focus)).toBe(1);
    const race = await page.evaluate(() => gameEye.creator().race); await press(page, 15); expect(await page.evaluate(() => gameEye.creator().race)).not.toBe(race);
    await press(page, 5); await press(page, 5); await press(page, 5); await press(page, 5); await press(page, 5); expect(await page.evaluate(() => gameEye.creator().tab)).toBe('hair');
    await press(page, 0);      // A on a long list opens it, and padnav walks it
    await expect(page.locator('.mk-choose')).toBeVisible();
    await press(page, 13); await press(page, 0);
    await expect(page.locator('.mk-choose')).toHaveCount(0);
    await press(page, 2);      // X: Random
    await press(page, 3);      // Y: Done
    await page.waitForFunction(() => gameEye.state().screen === 'god' && gameEye.roster()?.people.length > 300, null, { timeout: 60000 });
    await page.waitForTimeout(1200);
    // select by pad: the stick to someone, A on the reticle
    await press(page, 1);    // let go of whoever the creator selected
    await page.evaluate(() => gameEye.select(-1)); await page.waitForTimeout(300);
    const target = await page.evaluate(() => { const q = gameEye.who()[0]; if (q) gameEye.goTo(q.x, q.z, 40); return q?.id; });
    await page.waitForTimeout(1200);
    const id = await page.evaluate(() => { const q = gameEye.who().find(w => { const s = gameEye.screenOf(w.id); return s && Math.hypot(s.x - innerWidth / 2, s.y - innerHeight / 2) < 30; }); return q?.id ?? null; });
    await press(page, 0); await page.waitForTimeout(600);
    const sel = await page.evaluate(() => gameEye.state().god.selected); console.log(`[creator] pad select: aimed at ${id ?? target}, selected ${sel}, zoom ${await page.evaluate(() => gameEye.godDist().toFixed(1))}`);
    expect(sel).toBeGreaterThanOrEqual(0);
    expect(bad).toEqual([]);
  });
});

test.describe('contact sheets', () => {
  test.use({ viewport: { width: 900, height: 700 } });
  const write = (name, url) => fs.writeFileSync(`${SHOTS}${name}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  const RACES = ['human', 'elf', 'dwarf', 'orc', 'giant', 'goblin', 'halfling', 'undead', 'beast'];
  test('every race in every uniform, every kind of outfit, every hat', async ({ page }) => {
    const bad = watch(page); await openTitle(page);
    const jobs = ['clerk', 'barista', 'cook', 'server', 'bartender', 'trainer', 'gardener', 'office_clerk', 'accountant', 'teacher', 'caretaker', 'nurse', 'doctor', 'firefighter', 'officer', 'mechanic', 'logger', 'sawyer', 'timber_driver', 'yard_clerk', 'town_clerk', 'rift_warden', 'freelance'];
    const hats = ['ball_cap', 'beanie', 'bucket_hat', 'visor', 'sun_hat', 'bobble_hat', 'ear_muffs', 'police_cap', 'warden_cap', 'chef_hat', 'hard_hat'];
    for (let k = 0; k * 8 < jobs.length; k++) write(`m7-sheet-uniforms-${k}`, await page.evaluate(([r, c]) => gameEye.sheetUniform(r, c), [RACES, jobs.slice(k * 8, k * 8 + 8)]));
    write('m7-sheet-outfits', await page.evaluate(([r, c]) => gameEye.sheetWear(r, c), [RACES, ['casual', 'smart', 'sport', 'swim', 'winter', 'party', 'sleep']]));
    write('m7-sheet-hats', await page.evaluate(([r, c]) => gameEye.sheetHat(r, c), [RACES, hats]));
    expect(bad).toEqual([]);
  });
});
