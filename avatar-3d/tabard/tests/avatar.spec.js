// Tabard Avatar tab (round G, G12): the portrait draws, its controls change it, the outfit / helmet steppers walk every
// set and helmet, a tall crest stays inside the frame, and the tab fits a phone.
import { test, expect } from '@playwright/test';

const PAGE = 'avatar-3d/tabard/index.html';
const ready = page => page.waitForFunction(() => window.__tabard?.ready && window.__tabard.portrait?.last, null, { timeout: 120_000 });
const last = page => page.evaluate(() => window.__tabard.portrait.last);
const settled = page => page.waitForFunction(() => !window.__tabard.portrait.state.busy, null, { timeout: 60_000 });

test('avatar tab: a framed portrait plus the party frame and nameplate, steppers and sliders redraw it', async ({ page }) => {
  await page.goto(PAGE + '?tab=avatar&aset=stormvane');
  await ready(page);
  const a = await last(page);
  expect(a.set).toBe('stormvane');
  expect(a.ink).toBeGreaterThan(0.05);                                       // the character is drawn, not an empty frame
  await expect(page.locator('#av-view canvas.av-main')).toBeVisible();
  await expect(page.locator('#av-view canvas.av-small')).toHaveCount(2);
  // the winged great helm's crest is inside the frame: the frame's top is above the helmet's highest point
  const top = await page.evaluate(async () => {
    const THREE = await import('three'); const t = window.__tabard.actors[0]; let y = -1;
    t.group.traverse(o => { if (/@Head$/.test(o.name)) y = Math.max(y, new THREE.Box3().setFromObject(o, true).max.y); });
    return { helm: y, frame: window.__tabard.portrait.last.crop.top };
  });
  expect(top.frame).toBeGreaterThanOrEqual(top.helm);
  // next outfit, then a helmet from the list, then the turn slider
  await page.locator('#av-set button[aria-label="Next"]').click(); await settled(page);
  expect((await last(page)).set).not.toBe('stormvane');
  await page.locator('#av-helm button[aria-label="Next"]').click(); await settled(page);
  expect((await last(page)).helm).toBe('none');
  await page.locator('#av-yaw').fill('-40'); await settled(page);
  expect(await page.evaluate(() => window.__tabard.portrait.state.o.yaw)).toBe(-40);
  await page.getByRole('button', { name: 'Party frame' }).first().click(); await settled(page);
  expect((await last(page)).preset).toBe('party');
  expect(new URL(page.url()).searchParams.get('ap')).toBe('party');
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('avatar tab fits a phone and the module renders a look for a game', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(PAGE + '?tab=avatar&ap=party&abody=female&aset=crownwall');
  await ready(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  // a game's call: renderPortrait(look) with no Tabard on screen -> a canvas of the asked size
  const r = await page.evaluate(async () => {
    const { renderPortrait } = await import('./js/portrait.js');
    const c = await renderPortrait({ body: 'male', set: 'ironhorn' }, { preset: 'nameplate', scale: 1, renderer: window.__tabard.view.renderer });
    return { w: c.width, h: c.height };
  });
  expect(r).toEqual({ w: 260, h: 76 });
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});

test('avatar tab: expressions (P1c) — the face picker changes the portrait, talking animates it, emotes set a face', async ({ page }) => {
  await page.goto(PAGE + '?tab=avatar&ap=dialog&aset=wayfarer&ahelm=none');
  await ready(page);
  const pix = () => page.evaluate(() => document.querySelector('#av-view canvas.av-main').toDataURL());
  const calm = await pix();
  await page.getByRole('button', { name: 'Smile' }).click(); await settled(page);
  expect((await last(page)).expression).toBe('smile');
  expect(new URL(page.url()).searchParams.get('aexpr')).toBe('smile');
  expect(await pix()).not.toBe(calm);
  // a portrait leaves the character's own face as it was (the picture only borrows the expression)
  expect(await page.evaluate(() => window.__tabard.actors[0].expression)).toBe('neutral');
  await page.getByRole('button', { name: 'Talking' }).click(); await settled(page);
  const a = await pix(); await page.waitForTimeout(700); const b = await pix();
  expect(a).not.toBe(b);                                                       // the mouth moved
  // the runtime: setExpression shows the patches; an emote (cheer) smiles and settles back to the chosen face
  const r = await page.evaluate(async () => {
    const t = window.__tabard.actors[0];
    const { addAnims } = await import('./js/anims-extra.js');
    t.setExpression('angry'); const P = t.layers.face._patches();
    const shown = [P.brow.mesh.visible, P.mouth.mesh.visible];
    const x = t._extra || await addAnims(t); await x.preload(['cheer']);
    t.play('cheer', 0); const during = t.expression;
    t.play('idle', 0); const after = t.expression;
    t.setExpression('neutral'); const hidden = [P.brow.mesh.visible, P.mouth.mesh.visible];
    return { shown, during, after, hidden };
  });
  expect(r).toEqual({ shown: [true, true], during: 'smile', after: 'angry', hidden: [false, false] });
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});
