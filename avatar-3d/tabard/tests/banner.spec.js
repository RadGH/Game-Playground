// Banner editor + factions in a real browser (banners round, checklist item 6), desktop and phone: the editor changes
// the banner on the 3D character and the flat preview, Undo works, the generator gives the same banner for the same
// words, the banner is kept in the saved look across a reload, the Factions tab lines up six soldiers with their banners,
// no sideways scroll, no errors. Screenshots: avatar-3d/tabard/shots/banners/editor_<desktop|phone>.png, factions_*.png.
import { test, expect } from '@playwright/test';

const URL = 'avatar-3d/tabard/index.html';
const SHOTS = 'avatar-3d/tabard/shots/banners';
const ready = page => page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120_000 });
const code = page => page.evaluate(() => window.__tabard.bannerCode);
const SIZES = { desktop: { width: 1366, height: 860 }, phone: { width: 390, height: 844 } };

for (const [name, size] of Object.entries(SIZES)) {
  test(`banner editor (${name}): edit, undo, generate, kept in the look`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(size);
    await page.goto(URL + '?tab=banner&body=male&set=highmoor');
    await page.evaluate(() => localStorage.removeItem('tabard.look'));
    await page.goto(URL + '?tab=banner&body=male&set=highmoor');
    await ready(page);
    const start = await code(page);
    expect(start).toMatch(/^1_/);
    // a branded piece is worn and shows the banner (shader switched on)
    const brandOn = () => page.evaluate(() => { let n = 0; window.__tabard.actors[0].group.traverse(o => { if (o.material?.userData?.brand?.brandOn.value) n++; }); return n; });
    expect(await brandOn()).toBeGreaterThan(0);

    // field: quarters, then the second colour red (on a phone the list is folded: open it first, F13)
    const div = page.locator('details[data-acc="b-div"]');
    if (await div.getAttribute('open') === null) await div.locator('summary').click();
    await page.getByRole('button', { name: 'Quarters' }).click();
    await expect.poll(() => code(page)).toContain('_quarterly_');
    await page.getByRole('button', { name: 'Colour 2' }).click();
    await page.locator('#b-cols').getByRole('radio', { name: 'Red' }).click();
    await expect.poll(() => code(page)).toMatch(/_quarterly_[a-z0-9]+-re_/);
    // a charge: add one, make it a lion, move it with the slider
    await page.locator('#b-add').click();
    await page.getByRole('button', { name: 'Beasts' }).click();
    await page.locator('#b-layer-edit').getByRole('button', { name: 'Lion', exact: true }).click();
    await expect.poll(() => code(page)).toContain('~lion.');
    const sx = page.locator('[data-k="sx"]'); await sx.fill('30'); await sx.dispatchEvent('change');
    await expect.poll(() => code(page)).toMatch(/~lion\.[a-z0-9]+\.30\./);
    // undo the move, then the lion
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => code(page)).not.toMatch(/~lion\.[a-z0-9]+\.30\./);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect.poll(() => code(page)).not.toContain('~lion.');
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect.poll(() => code(page)).toContain('~lion.');

    // the generator: same words, same banner
    await page.locator('#b-gen').fill('Oakridge Watch');
    await page.locator('#b-gen-go').click();
    const g1 = await code(page);
    await page.locator('#b-gen-again').click();
    expect(await code(page)).not.toBe(g1);
    await page.locator('#b-gen-go').click();
    expect(await code(page)).toBe(g1);
    expect(g1).toContain('Oakridge');

    // where it shows: hide it on the shield
    await page.locator('[data-k="on:offhand"]').click();
    await expect.poll(() => page.evaluate(() => window.__tabard.actors[0].bannerOn.includes('offhand'))).toBe(false);
    await page.locator('[data-k="on:offhand"]').click();

    // flat preview drawn, no sideways scroll, no errors
    const flat = await page.evaluate(() => { const c = document.querySelector('#b-flat'); const d = c.getContext('2d').getImageData(c.width * 0.25, c.height * 0.5, 1, 1).data; return d[3]; });
    expect(flat).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.evaluate(() => { window.scrollTo(0, 0); document.querySelector('.tb-side').scrollTop = 0; });
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/editor_${name}.png` });
    // the charge controls (phone: below the stage; desktop: the side panel scrolled)
    await page.evaluate(() => document.querySelector('#b-layers').scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${SHOTS}/editor_${name}_charges.png` });

    // kept in the saved look: reload and the dressing room wears it
    await page.goto(URL + '?tab=dress');
    await ready(page);
    expect(await page.evaluate(() => window.__tabard.preset?.banner?.name)).toBe('Oakridge Watch');
    expect(await brandOn()).toBeGreaterThan(0);
    expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
  });
}

test('factions: six soldiers in one armour set, each with its own banner; phone fits', async ({ page }) => {
  test.setTimeout(240_000);
  for (const [name, size] of Object.entries(SIZES)) {
    await page.setViewportSize(size);
    await page.goto(URL + '?tab=factions&fset=highmoor&fview=front');
    await ready(page);
    const info = await page.evaluate(() => window.__tabard.factionActors.map(f => ({ ...f, banner: null })));
    expect(info.length).toBe(6);
    const banners = await page.evaluate(() => window.__tabard.actors.map(a => a.banner?.name));
    expect(new Set(banners).size).toBe(6);
    expect(await page.evaluate(() => window.__tabard.actors.every(a => a.worn.chest === 'breastplate_highmoor' && a.worn.offhand && a.worn.back))).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    await page.waitForTimeout(800);
    await page.screenshot({ path: `${SHOTS}/page_factions_${name}.png` });
    // "Wear this banner" puts that faction's banner in the look and opens the editor
    if (name === 'desktop') {
      await page.locator('[data-k="fwear:calder"]').click();
      await ready(page);
      expect(await page.evaluate(() => window.__tabard.tab)).toBe('banner');
      expect(await page.evaluate(() => window.__tabard.banner?.name)).toBe('Calder Crown');
    }
  }
  expect(await page.evaluate(() => window.__tabard.errors)).toEqual([]);
});
