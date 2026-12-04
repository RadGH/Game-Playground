// Tabard art review page in a real browser, desktop and phone: a returned kit (v2) with one repainted body texture, one
// repainted paint sheet (the belt) and one reshaped prop (tests/review-fixture.mjs) is dropped on the page; the changed
// list, the texture and sheet views (side by side, changes, wipe), the sheet note, the 3D characters (the changed pieces glow on the right, "only changed pieces"), the hand-off
// buttons, no sideways scroll, no errors. Shots: avatar-3d/tabard/shots/review-tool/<desktop|phone>_*.png.
import { test, expect } from '@playwright/test';
import { makeFixture } from './review-fixture.mjs';

const URL = 'avatar-3d/tabard/review/';
const SHOTS = 'avatar-3d/tabard/shots/review-tool';
const SIZES = { desktop: { width: 1366, height: 860 }, phone: { width: 390, height: 844 } };
let zip = null;
test.beforeAll(async () => { zip = (await makeFixture()).out; });

for (const [name, size] of Object.entries(SIZES)) {
  test(`art review (${name}): drop a returned kit, see what changed`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(size);
    await page.goto(URL);
    await page.waitForFunction(() => window.__review?.ready, null, { timeout: 60_000 });
    await expect(page.locator('.rv-private')).toContainText('nothing is uploaded unless you sign in');
    await expect(page.locator('#kit-link')).toHaveAttribute('href', /tabard-review-kit-.*\.zip$/);
    await page.screenshot({ path: `${SHOTS}/${name}_start.png` });

    await page.setInputFiles('#zip-input', zip);
    await page.waitForFunction(() => window.__review.actors?.length === 2 && document.querySelector('#loading').classList.contains('done'), null, { timeout: 120_000 });
    await page.waitForTimeout(1500);   // late pieces + their marks

    // the list: the texture, the sheet and the prop changed, the .psd is not used, the untouched belt texture is not listed
    const ch = await page.evaluate(() => window.__review.changes);
    const by = Object.fromEntries(ch.map(c => [c.path, c]));
    expect(by['textures/bodies/male/highmoor.png'].status).toBe('changed');
    expect(by['textures/bodies/male/highmoor.png'].share).toBeGreaterThan(0.01);
    expect(by['textures/bodies/male/highmoor.png'].share).toBeLessThan(0.02);   // only the stripe (430×36 px of 1024²)
    expect(by['props/sallet_highmoor.glb'].status).toBe('changed');
    expect(by['textures/bodies/male/highmoor.psd'].status).toBe('ignored');
    expect(by['textures/props/belt_highmoor.png']).toBeUndefined();
    expect(by['paint-sheets/belt_highmoor.jpg'].status).toBe('changed');
    expect(by['paint-sheets/belt_highmoor.jpg'].kind).toBe('paint-sheet');
    expect(by['paint-sheets/belt_highmoor.jpg'].share).toBeGreaterThan(0.002);
    expect(by['paint-sheets/belt_highmoor.jpg'].info.join(' ')).toContain('projected onto the model after the owner approves');
    await expect(page.locator('#summary')).toContainText('3 changed files');
    await expect(page.locator('#sheet-note')).toBeVisible();
    await expect(page.locator('#sheet-note')).toContainText('the 3D view shows the old texture for those pieces until then');

    // the changed paint sheet: side by side, changes (only on the belt figures), wipe
    await page.locator('#files button', { hasText: 'War Belt): paint sheet' }).click();
    await expect(page.locator('#detail .rv-info')).toContainText('projected onto the model');
    await page.locator('[data-mode=diff]').click();
    const sheetRed = await page.evaluate(() => {
      const cv = document.querySelector('canvas[data-role=diff]'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 60) n++; return n;
    });
    expect(sheetRed).toBeGreaterThan(2000);
    await page.locator('#detail-card').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${name}_sheet.png`, fullPage: name === 'phone' });
    await page.locator('[data-mode=wipe]').click();
    await expect(page.locator('canvas[data-role=wipe]')).toBeVisible();

    // the diff view of the painting: only the stripe is red
    await page.locator('#files button', { hasText: 'Body painting: Highmoor plate, man' }).click();
    await page.locator('[data-mode=diff]').click();
    const red = await page.evaluate(() => {
      const cv = document.querySelector('canvas[data-role=diff]'); const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] === 255 && d[i + 1] === 60) n++; return n;
    });
    expect(red).toBe(430 * 36);
    await page.locator('#detail-card').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${name}_diff.png`, fullPage: name === 'phone' });
    await page.locator('[data-mode=wipe]').click();
    await expect(page.locator('canvas[data-role=wipe]')).toBeVisible();
    await page.locator('[data-mode=pair]').click();
    await expect(page.locator('canvas[data-role=mine]')).toBeVisible();

    // the reshaped prop: counts + size shown
    await page.locator('#files button', { hasText: 'Sallet' }).click();
    await expect(page.locator('.rv-stats')).toContainText('Triangles');
    await expect(page.locator('.rv-stats .diff')).toHaveCount(1);   // the size changed, the counts did not

    // 3D: the right-hand character carries the new pieces and they glow; the left one does not
    const glow = await page.evaluate(() => {
      const [a, b] = window.__review.actors; const out = { a: 0, b: 0, bodyMask: false, sallet: false };
      for (const [k, x] of [['a', a], ['b', b]]) x.group.traverse(o => { if (o.isMesh && o.material?.emissiveMap !== undefined && (o.material.emissive.r > 0 || o.material.emissiveMap)) out[k]++; });
      b.group.traverse(o => { if (o.isSkinnedMesh && o.material.emissiveMap) out.bodyMask = true; let p = o; while (p) { if (/^sallet_highmoor@/.test(p.name || '')) { out.sallet = true; break; } p = p.parent; } });
      return out;
    });
    expect(await page.evaluate(() => window.__review.highlighted())).toBeGreaterThanOrEqual(2);
    expect(glow.a).toBe(0);
    expect(glow.bodyMask).toBe(true);
    expect(glow.sallet).toBe(true);
    // the new sallet is bigger than the old one on the left
    const sizes = await page.evaluate(() => window.__review.actors.map(x => { let s = 0; x.group.traverse(o => { if (o.isMesh) { let p = o; while (p && !/^sallet_highmoor@/.test(p.name || '')) p = p.parent; if (p) { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox; s = Math.max(s, b.max.x - b.min.x); } } }); return s; }));
    expect(sizes[1]).toBeGreaterThan(sizes[0] * 1.05);
    await page.locator('#stage').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/${name}_3d.png` });

    // only changed pieces: the unchanged pauldrons are hidden, the sallet stays
    await page.locator('#c-mark [data-id=only]').click();
    const vis = await page.evaluate(() => { const r = {}; window.__review.actors[1].group.traverse(o => { const m = /^([^@:]+)@/.exec(o.name || ''); if (m) r[m[1]] = (r[m[1]] || false) || o.visible; }); return r; });
    expect(vis.sallet_highmoor).toBe(true);
    expect(vis.pauldrons_highmoor).toBe(false);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/${name}_only-changed.png` });
    await page.locator('#c-mark [data-id=only]').click();

    // A / B on one spot, switch, back
    await page.locator('#c-mode [data-id=ab]').click();
    expect(await page.evaluate(() => window.__review.actors.map(a => a.group.visible))).toEqual([false, true]);
    await page.locator('#c-mode [data-id=flip]').click();
    expect(await page.evaluate(() => window.__review.actors.map(a => a.group.visible))).toEqual([true, false]);
    await page.locator('#c-mode [data-id=side]').click();

    // hand-off: the summary names both files; the changed files come as a zip
    const sum = await page.evaluate(() => window.__review.summaryText());
    expect(sum).toContain('textures/bodies/male/highmoor.png'); expect(sum).toContain('props/sallet_highmoor.glb');
    expect(sum).toContain('paint-sheets/belt_highmoor.jpg');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('#download').click()]);
    expect(dl.suggestedFilename()).toMatch(/-changes\.zip$/);

    // no sideways scroll, no errors
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => window.__review.errors)).toEqual([]);
  });
}
