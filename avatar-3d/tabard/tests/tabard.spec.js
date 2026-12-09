// Tabard page in a real browser: every tab loads without errors, equipping really repaints only that slot's boxes,
// props attach, swap-in pieces turn on, and the page fits a phone.
import { test, expect } from '@playwright/test';

const URL = 'avatar-3d/tabard/index.html';
const ready = page => page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 90_000 });

test('dressing room: a chest piece repaints the chest boxes and nothing else', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=bare&open=chest');   // ?open= opens a section (F13)
  await ready(page);
  const sample = () => page.evaluate(() => {
    const c = document.querySelector('#d-atlas canvas'), g = c.getContext('2d');
    const sum = (x, y, w, h) => { const d = g.getImageData(x, y, w, h).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s; };
    // the head box above the neck (O17: a high collar may carry on up the throat, rows ~300-440 of the head box)
    return { chest: sum(0, 0, 512, 288), head: sum(512, 0, 512, 290), legs: sum(0, 608, 512, 192) };
  });
  const before = await sample();
  await page.getByRole('button', { name: 'Bulwark Cuirass' }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].worn.chest === 'cuirass_bulwark');
  await page.waitForTimeout(600);
  const after = await sample();
  expect(after.chest).not.toBe(before.chest);
  expect(after.head).toBe(before.head);
  expect(after.legs).toBe(before.legs);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('dressing room: a robe turns its skirt on and hides boot cuffs; props hang on bones', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=leather&open=chest,offhand');
  await ready(page);
  const geo = () => page.evaluate(() => { const r = {}; window.__tabard.actors[0].root.traverse(o => { if (o.name.startsWith('geo_')) r[o.name] = o.visible; }); return r; });
  // the old Trailwarden boots (swap-in cuff pieces) — the leather preset wears its own G17 boots now; the old ones stay for Oathwild
  await page.evaluate(() => window.__tabard.actors[0].equip('feet', 'boots_trail'));
  expect((await geo()).geo_bootcuff_l).toBe(true);
  await page.getByRole('button', { name: "Wanderer's Robe" }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].worn.chest === 'robe_wanderer');
  await page.waitForTimeout(400);
  const g = await geo();
  expect(g.geo_robe).toBe(true);
  expect(g.geo_bootcuff_l).toBe(false);
  await page.getByRole('button', { name: 'Sunburst Heater Shield' }).click();
  await page.waitForFunction(() => { let n = 0; window.__tabard.actors[0].root.traverse(o => { if (o.name === 'shield_heater@lowerarm_l') n++; }); return n === 1; }, null, { timeout: 15_000 });
});

test('gear variants: a winged helm hides the hair, a fal.ai axe lands in the right hand', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=bare&body=female');
  await ready(page);
  await page.evaluate(async () => { const a = window.__tabard.actors[0]; await a.equip('hair', 'ponytail'); await a.equip('head', 'helm_gullwing'); await a.equip('mainhand', 'axe_halfmoon'); });
  const r = await page.evaluate(() => {
    const out = {}; window.__tabard.actors[0].root.traverse(o => { if (o.name.includes('@')) out[o.name] = { visible: o.visible, parent: o.parent?.name }; });
    return out;
  });
  expect(r['helm_bulwark_winged@Head']?.parent).toBe('Head');
  // the old Hair-slot ponytail item now picks the hair layer's ponytail style; a closed helm ('hide') hides the hair
  expect(await page.evaluate(() => [window.__tabard.actors[0].layers.hair.id, !!window.__tabard.actors[0].layers.hair.mesh])).toEqual(['ponytail', false]);
  expect(r['fal:axe@hand_r']?.parent).toBe('hand_r');
  expect(await page.evaluate(() => Object.keys(window.__tabard.data.items.items).filter(k => k.startsWith('fal:')).length)).toBeGreaterThan(3);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('hair: style chips and colour swatches change the hair layer; a hat tucks it, a closed helm hides it', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=bare&body=male&open=hair');
  await ready(page);
  await page.locator('#d-hair').getByRole('button', { name: 'Long', exact: true }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].layers.hair.id === 'long');
  await page.locator('#d-hair-color').getByRole('radio', { name: 'Ginger' }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].look?.hair?.color === '#b4602c');
  const st = await page.evaluate(() => window.__tabard.actors[0].layers.hair.stats());
  expect(st.draws).toBe(1);
  expect(st.triangles).toBeLessThan(1600 + 600);                       // O15: + the default short beard (in the hair's one mesh)
  expect(st.chains).toBeGreaterThan(5);                                 // the curtain swings
  const tucked = await page.evaluate(async () => { const a = window.__tabard.actors[0]; await a.equip('head', 'helm_kettle'); await a.layers.hair.ready; return [a.layers.hair.rule, !!a.layers.hair.mesh]; });
  expect(tucked).toEqual(['under', true]);
  const hidden = await page.evaluate(async () => { const a = window.__tabard.actors[0]; await a.equip('head', 'helm_bulwark'); await a.layers.hair.ready; return !!a.layers.hair.mesh; });
  expect(hidden).toBe(false);
  // O15: a hair extra on the Hair card (dyed), the beard's chips on the Face card
  await page.evaluate(async () => { const a = window.__tabard.actors[0]; await a.equip('head', null); await a.layers.hair.ready; });
  await page.locator('#d-hair').getByRole('button', { name: 'Flower', exact: true }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].layers.hair.extra?.id === 'flower');
  await page.locator('#d-hair').getByRole('radio', { name: 'Gold' }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].look?.hairExtra?.color === '#d9a441' && !!window.__tabard.actors[0].layers.hair.mesh?.userData.dyed);
  expect(await page.evaluate(() => window.__tabard.actors[0].layers.hair.beard)).toBe('short_beard');
  expect(new globalThis.URL(page.url()).searchParams.get('hair')).toBe('long');
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('face (O16): several marks at once, face paint + colour, lips, eye paint, age; saved in the look', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=bare&body=female&open=face');
  await ready(page);
  const face = page.locator('#d-face'), look = () => page.evaluate(() => window.__tabard.actors[0].look);
  await face.getByRole('button', { name: 'Freckles', exact: true }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].look?.extras?.list?.includes('freckles'));
  await face.getByRole('button', { name: 'Scar', exact: true }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].look?.extras?.list?.length === 2);
  await face.getByRole('button', { name: 'Freckles over the nose', exact: true }).click();   // replaces the freckles
  await page.waitForFunction(() => window.__tabard.actors[0].look?.extras?.list?.join() === 'scar,freckles_nose');
  await face.getByRole('button', { name: 'Leaf', exact: true }).click();
  await face.getByRole('radio', { name: 'Red clay' }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].look?.paint?.color === '#a3302a');
  await face.getByRole('radio', { name: 'Crimson' }).click();
  await face.getByRole('button', { name: 'Winged liner', exact: true }).click();
  await face.getByRole('button', { name: 'Older', exact: true }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].look?.age?.id === 'older');
  const L = await look();
  expect(L.paint).toEqual({ id: 'leaf', color: '#a3302a' });
  expect(L.lips).toEqual({ color: '#a8121e' });
  expect(L.eyePaint?.id).toBe('winged');
  // older: the hair layer greys (tint above 1 on some of its points), still one draw
  await page.waitForFunction(() => { const m = window.__tabard.actors[0].layers.hair.mesh; return !!m && Array.from(m.geometry.attributes.tint.array).some(t => t > 1.3); });
  expect((await page.evaluate(() => window.__tabard.actors[0].layers.hair.stats())).draws).toBe(1);
  const p = await page.evaluate(() => window.__tabard.preset);
  expect(p.v).toBe(5);
  expect(p.face.marks).toEqual(['scar', 'freckles_nose']);
  expect(p.face.age).toBe('older');
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('comparison and crowd tabs load with no errors', async ({ page }) => {
  await page.goto(URL + '?tab=compare');
  await ready(page);
  expect(await page.evaluate(() => window.__tabard.actors.length)).toBe(5);
  await page.getByRole('tab', { name: 'Crowd test' }).click();
  await page.waitForFunction(() => window.__tabard.tab === 'crowd' && window.__tabard.ready, null, { timeout: 90_000 });
  expect(await page.evaluate(() => window.__tabard.actors.length)).toBe(24);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('crowd: characters dressed alike share one body and one face texture; switched off, each has its own', async ({ page }) => {
  const run = async share => {
    await page.goto(URL + `?tab=crowd&n=12&outfits=repeat&share=${share}`);
    await page.waitForFunction(() => window.__tabard.tab === 'crowd' && window.__tabard.crowdMs > 0, null, { timeout: 90_000 });
    await page.waitForTimeout(1500);
    return page.evaluate(() => {
      const T = window.__tabard, bodies = new Set(), faces = new Set();
      for (const a of T.actors) a.group.traverse(o => { if (o.isSkinnedMesh && o.name === 'face_layer') faces.add(o.material.map); else if (o.isSkinnedMesh && !o.name.startsWith('geo_') && o.material?.map) bodies.add(o.material.map); });
      return { n: T.actors.length, bodies: bodies.size, faces: faces.size, stats: T.crowdStats, errors: T.errors };
    });
  };
  const on = await run(1), off = await run(0);
  expect(on.n).toBe(12); expect(on.errors).toEqual([]);
  // 12 people: 2 bodies × 4 outfits × 2 skin tones and the faces of the repeated looks → fewer pictures than people
  expect(on.bodies).toBeLessThan(12); expect(on.faces).toBeLessThan(12);
  expect(on.stats.shared.paints).toBe(on.bodies);
  expect(off.bodies).toBe(12); expect(off.faces).toBe(12); expect(off.errors).toEqual([]);
});

test('fits a 360 px phone without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto(URL + '?tab=dress');
  await ready(page);
  const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(over).toBeLessThanOrEqual(0);
});

test('armour sets tab: every new set on both bodies, before and after, a belt and bracers worn, fits a phone', async ({ page }) => {
  test.setTimeout(900_000);   // 31 sets (G17: the old presets too)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL + '?tab=sets&mode=both&view=front');
  await ready(page);
  expect(await page.evaluate(() => window.__tabard.actors.length)).toBe(4);
  const sets = await page.evaluate(() => Object.entries(window.__tabard.data.items.sets).filter(([, s]) => s.pilot || s.before).map(([id]) => id));
  await page.locator('details[data-acc="s-sets"] summary').click();   // folded on a phone (F13)
  for (const id of sets) {
    const name = await page.evaluate(i => window.__tabard.data.items.sets[i].name, id);
    await page.locator('#s-sets').getByRole('button', { name, exact: true }).click();
    await page.waitForFunction(i => window.__tabard.ready && window.__tabard.setsActors?.[1]?.set === i, id, { timeout: 90_000 });
    const worn = await page.evaluate(() => window.__tabard.actors[1].worn);
    expect(worn.belt && worn.bracers && worn.head && worn.shoulders).toBeTruthy();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('capes: the split cape swings as two tails, the hooded cloak keeps its hood still, a cape slides over pauldrons', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=highmoor&body=male');
  await ready(page);
  const r = await page.evaluate(async () => {
    const T = window.__tabard, a = T.actors[0], out = {};
    await a.equip('back', 'cape_split_kestrel'); await new Promise(res => setTimeout(res, 800));
    out.split = a.debugCloths()[0]?.split;
    out.spheres = a.debugSpheres().length;                         // Highmoor's two shoulder guards
    // after a second of running, every cape point hangs below the shoulders' height or close to it (not bunched up)
    a.play('run', 0); await new Promise(res => setTimeout(res, 1200));
    const V = a.debugCloths()[0].points; let low = 0;
    for (let i = 0; i < V.n; i++) if (V.p[i * 3 + 1] < 1.3) low++;
    out.lowShare = low / V.n;
    await a.equip('back', 'cape_hooded_greywatch'); await new Promise(res => setTimeout(res, 500));
    const names = []; a.group.traverse(o => { if (o.isMesh && /cape_hooded|rigid/.test(o.name)) names.push(o.name); });
    out.names = names.sort(); out.cloths = a.debugCloths().length;
    return out;
  });
  expect(r.split).toBeTruthy();
  expect(r.spheres).toBe(2);
  expect(r.lowShare).toBeGreaterThan(0.5);
  expect(r.names).toEqual(['cape_hooded_greywatch', 'rigid']);
  expect(r.cloths).toBe(1);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('motion picker: kinds of motion, an extra clip plays (weapon aimed, empty hands hide it), speed, phone fit', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=knight&open=motion');
  await ready(page);
  await page.getByRole('button', { name: 'Fits what you hold' }).click();
  await page.getByRole('button', { name: 'Shield bash' }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].clip === 'bash', null, { timeout: 30_000 });
  await page.getByRole('button', { name: 'Emotes', exact: true }).click();
  await page.getByRole('button', { name: 'Wave', exact: true }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].clip === 'wave', null, { timeout: 30_000 });
  await page.waitForTimeout(800);
  // empty-hand clip: the sword and shield are hidden while it plays
  const hidden = await page.evaluate(() => { let h = 0; window.__tabard.actors[0].group.traverse(o => { if (o.userData.tbHidden) h++; }); return h; });
  expect(hidden).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Half', exact: true }).click();
  expect(await page.evaluate(() => window.__tabard.actors[0]._mixer.timeScale)).toBe(0.5);
  await page.getByRole('button', { name: 'Move', exact: true }).click();
  await page.getByRole('button', { name: 'Run (new)' }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].clip === 'run', null, { timeout: 30_000 });
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test('animation compare page: old vs new run and test A vs new bow load and play', async ({ page }) => {
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto('avatar-3d/tabard/anim-test/compare/live.html');
  await page.waitForFunction(() => window.__ab?.ready(), null, { timeout: 90_000 });
  for (const label of ['Run: old vs NEW', 'Bow: test A vs NEW']) {
    await page.getByRole('button', { name: label }).click();
    await page.waitForFunction(() => window.__ab.ready() && !document.querySelector('#status').textContent, null, { timeout: 90_000 });
    await page.waitForTimeout(500);
  }
  const names = await page.evaluate(() => [...document.querySelectorAll('.side-label')].map(e => e.textContent));
  expect(names).toEqual(['Test A bow', 'New bow']);
  expect(errors).toEqual([]);
});

test('weapon idles: standing with a bow, crossbow, great sword or staff plays its own idle; a sword or a put-away weapon the plain one', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=knight');
  await ready(page);
  const stand = id => page.evaluate(async id => {
    const a = window.__tabard.actors[0];
    await a.equip('offhand', null); await a.equip('mainhand', id); a.play('idle', 0.2);
    await new Promise(r => setTimeout(r, 700));
    return { clip: a.clip, stance: a._extra?.current || null };
  }, id);
  expect(await stand('wpn_bow_yew')).toEqual({ clip: 'idle', stance: 'bowIdle' });
  expect(await stand('wpn_xbow_stirrup')).toEqual({ clip: 'idle', stance: 'crossbowIdle' });
  expect(await stand('wpn_gsword_ridgeback')).toEqual({ clip: 'idle', stance: 'twohandIdle' });
  expect(await stand('wpn_staff_halo')).toEqual({ clip: 'idle', stance: 'poleIdle' });
  expect((await stand('sword_arming')).stance).toBe(null);
  // a weapon put in the hand while standing changes the idle by itself; put away (sheathed) = the plain idle
  const auto = await page.evaluate(async () => {
    const a = window.__tabard.actors[0];
    await a.equip('mainhand', 'wpn_bow_yew'); await new Promise(r => setTimeout(r, 600));
    const drawn = a._extra.current; a.sheathe(true); await new Promise(r => setTimeout(r, 600));
    const away = a._extra.current; a.sheathe(false); await new Promise(r => setTimeout(r, 600));
    return { drawn, away, back: a._extra.current };
  });
  expect(auto).toEqual({ drawn: 'bowIdle', away: null, back: 'bowIdle' });
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('show switches (F12): hide the helmet and cape, open a visor and a mask; kept in the saved look and the link', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=highmoor');
  await ready(page);
  const st = () => page.evaluate(() => {
    const a = window.__tabard.actors[0]; let head = 0, cape = 0, cover = null;
    a.root.traverse(o => { if (/@Head$/.test(o.name)) head++; if (/^cape_/.test(o.name)) cape++; if (o.name === 'face_cover') cover = Math.round(o.rotation.x * 180 / Math.PI); });
    return { head, cover, display: a.display, worn: a.worn.head, hair: a.layers.hair.rule ?? null, preset: window.__tabard.preset };
  });
  const sw = name => page.locator('#d-show').getByRole('switch', { name: new RegExp('^' + name) });
  await page.evaluate(async () => { await window.__tabard.actors[0].equip('back', 'cape_herald'); });
  let s0 = await st();
  expect(s0.head).toBe(1); expect(s0.cover).toBe(0);
  await sw('Face cover open').click();                                     // the sallet's visor tips up
  await page.waitForFunction(() => window.__tabard.actors[0].display.faceOpen);
  expect((await st()).cover).toBeLessThan(-30);
  await sw('Show helmet').click();
  await page.waitForFunction(() => !window.__tabard.actors[0].display.showHelm);
  s0 = await st();
  expect(s0.head).toBe(0); expect(s0.worn).toBe('sallet_highmoor');        // still worn, not shown
  expect(s0.preset.showHelm).toBe(false); expect(s0.preset.v).toBeGreaterThanOrEqual(3);
  await expect(sw('Face cover open')).toHaveCount(0);                      // only while a helmet shows
  expect(new globalThis.URL(page.url()).searchParams.get('helm')).toBe('0');
  await sw('Show cape').click();
  await page.waitForFunction(() => !window.__tabard.actors[0].display.showCape);
  expect(await page.evaluate(() => window.__tabard.actors[0].debugCloths().length)).toBe(0);   // no cloth running
  await sw('Show cape').click(); await sw('Show helmet').click();
  await page.waitForFunction(() => window.__tabard.actors[0].display.showHelm && window.__tabard.actors[0].display.showCape);
  expect(await page.evaluate(() => window.__tabard.actors[0].debugCloths().length)).toBe(1);
  // a Nightjar mask, open, is taken off (round G2: hidden, not slid to the neck); the Bulwark great helm cannot open
  await page.evaluate(async () => { await window.__tabard.actors[0].equip('head', 'mask_nightjar'); });
  await page.waitForFunction(() => { let v = null; window.__tabard.actors[0].root.traverse(o => { if (o.name === 'face_cover_mesh') v = o.visible; }); return v === false; });
  await page.locator('#d-slots details[data-acc="head"] summary').click();
  await page.locator('#d-slots').getByRole('button', { name: 'Bulwark Greathelm' }).click();
  await page.waitForFunction(() => window.__tabard.actors[0].worn.head === 'helm_bulwark');
  await expect(sw('Face cover open')).toBeDisabled();
  // a reload brings the look back with its switches
  await page.goto(URL + '?tab=dress');
  await ready(page);
  expect((await st()).display.faceOpen).toBe(true);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('gear panel (F13): sections show the pick, material and weapon filters, find by name, one section at a time on a phone', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=highmoor');
  await ready(page);
  const head = page.locator('#d-slots details[data-acc="head"]');
  await expect(head.locator('summary')).toContainText('Highmoor Sallet');
  await expect(head.getByRole('button', { name: 'Bulwark Greathelm' })).toBeHidden();     // folded
  await head.locator('summary').click();
  await expect(head.getByRole('button', { name: 'Bulwark Greathelm' })).toBeVisible();
  // material: leather leaves leather pieces (and the one worn now) in the armour lists; weapons are not filtered
  await page.locator('#d-mat').getByRole('button', { name: 'Leather' }).click();
  const names = await head.locator('.tb-acc-body .tb-chip').allTextContents();
  const mats = await page.evaluate(n => n.filter(x => x !== 'None').map(x => Object.values(window.__tabard.data.items.items).find(it => it.name === x && it.slot === 'head')?.material), names);
  expect(mats.filter(m => m !== 'leather')).toEqual(['plate']);            // only the sallet worn now
  expect(new globalThis.URL(page.url()).searchParams.get('mat')).toBe('leather');
  await page.locator('#d-mat').getByRole('button', { name: 'All' }).click();
  // weapon kinds in the main hand
  const main = page.locator('#d-slots details[data-acc="mainhand"]');
  await main.locator('summary').click();
  await main.locator('.tb-kinds').getByRole('button', { name: 'Bows', exact: true }).click();
  const bows = await main.locator('.tb-acc-body > .tb-chips:not(.tb-kinds) .tb-chip').allTextContents();
  expect(bows.length).toBeGreaterThan(2);
  expect(bows.filter(b => b !== 'None' && b !== 'Arming Sword' && !/bow|recurve/i.test(b))).toEqual([]);
  // find by name: only sections with a match stay, and they open
  await page.locator('#d-find').fill('nightjar mask');
  await expect(page.locator('#d-slots details[data-acc="chest"]')).toBeHidden();
  await expect(head).toHaveAttribute('open', '');
  await expect(head.getByRole('button', { name: 'Nightjar Mask', exact: true })).toBeVisible();
  // the motion tab keeps working, the other tabs' lists fold too
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#d-find').fill('');
  await page.locator('#d-slots details[data-acc="feet"] summary').click();
  await expect(page.locator('#d-slots details[data-acc="feet"]')).toHaveAttribute('open', '');
  await expect.poll(() => page.locator('.tb-pane[data-pane="dress"] details.tb-acc[open]').count()).toBe(1);   // phone: one at a time (the toggle event comes a moment after the tap)
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const tap = await page.locator('#d-slots details[data-acc="feet"] summary').boundingBox();
  expect(tap.height).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('round G: a one-shot settles back into the idle and plays again; a cape hides the tabard back flap; casts use the main hand', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=knight&clip=slash');
  await ready(page);
  // Slash (sword + shield) ends in the idle, breathing — not frozen in its last pose — and the dressing room plays it again
  const seen = await page.evaluate(async () => {
    const a = window.__tabard.actors[0], out = new Set();
    for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 60)); out.add(a.clip + '|' + (a._extra.settled || '')); }
    return [...out];
  });
  expect(seen).toContain('slash|');
  expect(seen).toContain('idle|slash');
  // cape + tabard: the back flap is left off while the cape shows
  const flaps = await page.evaluate(async () => {
    const a = window.__tabard.actors[0];
    await a.equip('tabard', 'tabard_stag'); await a.equip('back', 'cape_herald');
    const count = () => { const o = { front: 0, back: 0 }; a.group.traverse(m => { if (m.isMesh && m.userData.flapPart) { let v = true; for (let p = m; p; p = p.parent) if (p.visible === false) v = false; if (v) o[m.userData.flapPart]++; } }); return o; };
    const on = count(); await a.equip('back', null); const off = count();
    return { on, off };
  });
  expect(flaps.on).toEqual({ front: 1, back: 0 });
  expect(flaps.off).toEqual({ front: 1, back: 1 });
  // the library cast is played mirrored: the right (main) hand goes up, the shield arm stays down
  const hands = await page.evaluate(async () => {
    const a = window.__tabard.actors[0];
    await a.equip('mainhand', 'wpn_wand_hoop'); await a.equip('offhand', 'shield_heater');
    a.play('cast', 0); for (let i = 0; i < 12; i++) a.update(1 / 60);
    a.group.updateMatrixWorld(true);
    const y = n => a.bones[n].getWorldPosition(a.bones[n].position.clone()).y;
    return { r: y('hand_r'), l: y('hand_l') };
  });
  expect(hands.r).toBeGreaterThan(hands.l + 0.2);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('P1: an off-hand blade from the Off hand list sits in the left fist, the dual cut aims it; the new walk plays', async ({ page }) => {
  await page.goto(URL + '?tab=dress&set=bare&open=offhand');
  await ready(page);
  await page.evaluate(() => window.__tabard.actors[0].equip('mainhand', 'sword_arming'));
  const chip = page.locator('#d-gear details[data-acc="offhand"] [data-k="off:wpn_axe_bearded"]');
  await expect(chip).toHaveCount(1);
  await chip.click();
  await page.waitForFunction(() => window.__tabard.actors[0].bones.hand_l.children.some(c => c.name === 'wpn_axe_bearded@hand_l'));
  const r = await page.evaluate(async () => {
    const THREE = await import('three');
    const a = window.__tabard.actors[0];
    const left = a.bones.hand_l.children.filter(c => !c.isBone).map(c => c.name);
    await a._extra.preload(['dual']); a.play('dual', 0);
    await new Promise(res => setTimeout(res, 500));
    const kind = a._extra.current;
    const h = a.bones.hand_l.children.find(c => c.name.endsWith('@hand_l'));
    const d = h.getWorldPosition(new THREE.Vector3()).distanceTo(a.bones.hand_l.getWorldPosition(new THREE.Vector3()));
    a.play('walk', 0); await new Promise(res => setTimeout(res, 200));
    return { left, kind, d, walk: a._extra.current, walkSpeed: a._extra.walkSpeed };
  });
  expect(r.left).toEqual(['wpn_axe_bearded@hand_l']);
  expect(r.kind).toBe('dual');
  expect(r.d).toBeLessThan(0.15);                                         // the grip is at the left hand
  expect(r.walk).toBe('walk');
  expect(r.walkSpeed).toBeGreaterThan(1.2);
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('farm & town tab: both bodies dressed, a tool and its clip, a tier, the dye-test colours, fits a phone', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL + '?tab=farm&fo=farm_flannel');
  await page.waitForFunction(() => window.__tabard.tab === 'farm' && window.__tabard.ready, null, { timeout: 90_000 });
  expect(await page.evaluate(() => window.__tabard.actors.length)).toBe(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  // a tool clip puts its tool in the hand, a tier swaps the model
  await page.evaluate(() => window.__tabard.farmSet({ clip: 'hoeChop', tool: 'hoe', tier: 'gold' }));
  const w = await page.evaluate(() => window.__tabard.actors.map(a => [a.worn.mainhand, a.clip]));
  expect(w).toEqual([['tool_hoe_gold', 'hoeChop'], ['tool_hoe_gold', 'hoeChop']]);
  // dye test: a colour made ahead, then the same dyed at load
  await page.evaluate(() => window.__tabard.farmSet({ tool: null, clip: 'idle', colour: 'forest', dye: 'variant' }));
  expect(await page.evaluate(() => window.__tabard.actors[0].worn.chest)).toBe('farm_flannel_shirt_forest');
  await page.evaluate(() => window.__tabard.farmSet({ colour: 'navy', dye: 'mask' }));
  expect(await page.evaluate(() => window.__tabard.farm.dyeMs.length)).toBe(2);
  expect(errs).toEqual([]);
});

test('town & trades tab: both bodies in a profession outfit, a colour, the role filter, fits a phone', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL + '?tab=trades&to=trade_smith');
  await page.waitForFunction(() => window.__tabard.tab === 'trades' && window.__tabard.ready, null, { timeout: 90_000 });
  expect(await page.evaluate(() => window.__tabard.actors.map(a => [a.worn.chest, a.worn.head, a.worn.mainhand]))).toEqual([['trade_smith_apron', 'hat_trade_smith', 'tool_hammer'], ['trade_smith_apron', 'hat_trade_smith', 'tool_hammer']]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await page.evaluate(() => window.__tabard.tradesSet({ colour: 'charcoal' }));
  expect(await page.evaluate(() => window.__tabard.actors[0].worn.chest)).toBe('trade_smith_apron_charcoal');
  // the role filter: a priest's outfits only
  await page.evaluate(() => window.__tabard.tradesSet({ role: 'job:priest', outfit: 'trade_priest', colour: null, hand: null }));
  expect(await page.evaluate(() => [...document.querySelectorAll('#t-outfits-trade button')].map(b => b.textContent))).toEqual(['Priest', 'Monk']);
  expect(await page.evaluate(() => window.__tabard.actors[0].worn.mainhand || null)).toBe(null);
  expect(errs).toEqual([]);
});

test('clothing tiers tab (O20): every tier side by side on both bodies, one tier, one outfit in a colour, fits a phone', async ({ page }) => {
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(URL + '?tab=tiers');
  await page.waitForFunction(() => window.__tabard.tab === 'tiers' && window.__tabard.ready, null, { timeout: 120_000 });
  // the ladder: a man and a woman for every tier, Plain first, Splendid last
  const ladder = await page.evaluate(() => window.__tabard.actors.map(a => [a.cast.tier, a.cast.body]));
  expect(ladder.length).toBe(10);
  expect(ladder.map(x => x[0])).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(await page.evaluate(() => [...document.querySelectorAll('#ti-tier button')].map(b => b.textContent))).toEqual(['Plain', 'Common', 'Fine', 'Rich', 'Splendid']);
  // one tier on the woman: every one of its finished outfits
  await page.evaluate(() => window.__tabard.tiersSet({ mode: 'tier', tier: 5, body: 'female' }));
  const five = await page.evaluate(() => window.__tabard.actors.map(a => a.cast.outfit));
  expect(five.length).toBeGreaterThanOrEqual(2);
  // one outfit in a colour, with the tier's extras off: only its own pieces
  await page.evaluate(() => window.__tabard.tiersSet({ mode: 'outfit', outfit: 'civ_homespun', colour: 'slate', extras: false }));
  expect(await page.evaluate(() => window.__tabard.actors[0].worn.chest)).toBe('civ_homespun_tunic_slate');
  expect(await page.evaluate(() => window.__tabard.actors.length)).toBe(2);
  expect(errs).toEqual([]);
});
