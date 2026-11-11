// Character screen check: a hero with bag items opens C, sees equipment + bag, identifies and equips by right-click.
// node prototypes/rogueloot/tests/browser-sheet.mjs <shotDir> [width height mobile]
import { chromium } from 'playwright';
const [SP, W = '1280', H = '720', MOB = ''] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: !!MOB, hasTouch: !!MOB });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:8581/prototypes/rogueloot/');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Sheet'); await p.click('[data-make]'); await p.waitForSelector('.hero.on');
// give the saved hero a few rolled items (a rare ring, a magic sword) before starting
await p.evaluate(async () => {
  const { itemData, makeItem } = await import('./js/rules/items.js');
  const rd = f => fetch('data/' + f).then(r => r.json());
  const D = itemData({ bases: await rd('item-bases.json'), affixes: await rd('affixes.json'), rarity: await rd('rarity.json'), uniques: await rd('uniques.json'), legendaries: await rd('legendaries.json') });
  const k = 'rogueloot.heroes.v1', d = JSON.parse(localStorage.getItem(k));
  d.list[0].bag = [{ ...makeItem(D, Math.random, 2, { base: 'copper_ring', rarity: 'rare' }), pos: { x: 0, y: 0 } }, { ...makeItem(D, Math.random, 3, { base: 'footman_sword', rarity: 'magic' }), pos: { x: 1, y: 0 } }, { ...makeItem(D, Math.random, 2, { base: 'linen_hood', rarity: 'magic' }), pos: { x: 3, y: 0 } }];
  localStorage.setItem(k, JSON.stringify(d));
});
await p.reload(); await p.waitForSelector('.hero.on'); await p.click('#solo');
await p.waitForFunction(() => gameEye.state().screen === 'game' && gameEye.state().me, null, { timeout: 15000 });
await p.waitForTimeout(500);
await p.keyboard.press('KeyC'); await p.waitForSelector('.sheet-panel');
await p.hover('.bag .item:nth-of-type(2)').catch(() => {}); await p.waitForTimeout(200);
await p.screenshot({ path: SP + `/sheet-${W}.png` });
await p.click('.bag .item:nth-of-type(1)', { button: 'right' }); await p.waitForTimeout(600);
const unid = await p.evaluate(() => JSON.parse(localStorage.getItem('rogueloot.heroes.v1')).list[0].bag.find(i => i.base === 'copper_ring').ided);
await p.click('.bag .item:nth-of-type(2)', { button: 'right' }); await p.waitForTimeout(600);
const wep = await p.evaluate(() => JSON.parse(localStorage.getItem('rogueloot.heroes.v1')).list[0].equip.weapon.rarity);
console.log('ring identified:', unid, '· weapon now:', wep);
await p.screenshot({ path: SP + `/sheet2-${W}.png` });
console.log('errors', errs.length, errs.slice(0, 4));
await b.close();
