// Skill book check (owner 2026-11-13 rebuild): a level-6 Mage made with the class picker opens Skills (K) and Talents
// (N), learns a talent from the detail panel, puts a skill in slot 6 by tapping the slot buttons and by dragging, and
// an old hero with no class is asked to choose one before anything else.
// node prototypes/rogueloot/tests/browser-skills.mjs <shotDir> [width height mobile]
import { chromium } from 'playwright';
const [SP, W = '1280', H = '720', MOB = ''] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: !!MOB, hasTouch: !!MOB });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('dialog', d => { errs.push('BROWSER POPUP (not allowed): ' + d.message()); d.accept(); });
const fail = m => { console.log('FAIL', m); process.exitCode = 1; };
const hero = () => p.evaluate(() => JSON.parse(localStorage.getItem('rogueloot.heroes.v1')).list[0]);
const setHero = fn => p.evaluate(async src => {
  const { gainXp } = await import('./js/rules/character.js'); const { xpAtLevel } = await import('./js/rules/progression.js');
  const k = 'rogueloot.heroes.v1', d = JSON.parse(localStorage.getItem(k)); d.list[0] = (0, eval)(src)(d.list[0], gainXp, xpAtLevel); localStorage.setItem(k, JSON.stringify(d));
}, fn.toString());
const play = async () => { await p.reload(); await p.waitForSelector('.hero.on'); await p.click('#solo'); await p.waitForFunction(() => gameEye.state().screen === 'game' && gameEye.state().me, null, { timeout: 20000 }); await p.waitForTimeout(800); };

await p.goto('http://localhost:8581/prototypes/rogueloot/?zone=proving_meadow');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Skill');
if (!(await p.locator('[data-make]').isDisabled())) fail('Create works before a class is picked');
await p.click('[data-class="mage"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on');
let h = await hero(); if (h.path !== 'mage' || h.equip.weapon?.base !== 'willow_wand' || !h.bar.includes('mage_firebolt')) fail('new mage: ' + JSON.stringify({ path: h.path, w: h.equip.weapon?.base, bar: h.bar }));
await setHero((c, gainXp, xpAtLevel) => { const n = gainXp(c, xpAtLevel(6)); delete n.levelled; return n; });
await play();
await p.keyboard.press('KeyK'); await p.waitForSelector('.bk-skills-body'); await p.screenshot({ path: SP + `/book-skills-${W}.png` });
await p.click('[data-skill="mage_storm_lance"]'); await p.click('[data-put="5"]'); await p.waitForTimeout(600);
h = await hero(); if (h.bar[5] !== 'mage_storm_lance') fail('slot button: ' + h.bar);
if (!MOB) {   // drag Ward onto slot 3
  const a = await p.locator('[data-skill="mage_ward"] .ic').boundingBox(), s = await p.locator('[data-slot="2"]').boundingBox();
  await p.mouse.move(a.x + 10, a.y + 10); await p.mouse.down(); await p.mouse.move(s.x + 20, s.y + 20, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(600);
  h = await hero(); if (h.bar[2] !== 'mage_ward') fail('drag to slot: ' + h.bar);
}
await p.keyboard.press('KeyN'); await p.waitForSelector('.bk-tal'); await p.screenshot({ path: SP + `/book-talents-${W}.png` });
const can = p.locator('.bk-tal.st-can').first(); const id = await can.getAttribute('data-tal'); await can.click();
const pts0 = (await hero()).skillPoints; await p.click('.bk-learn'); await p.waitForTimeout(700);
h = await hero(); if (h.skills[id] !== 1 || h.skillPoints !== pts0 - 1) fail('learn ' + id + ' ' + JSON.stringify(h.skills));
const locked = p.locator('.bk-tal.st-locked').first(); await locked.click(); if (!(await p.locator('.bk-learn').isDisabled())) fail('a locked talent can be learned');
await p.click('[data-tree="@spec"]'); await p.waitForSelector('.bk-spec'); if (!(await p.locator('[data-pickspec]').isDisabled())) fail('spec open before 10');
await p.screenshot({ path: SP + `/book-spec-${W}.png` });
await p.keyboard.press('Escape');
// an old save with no class: the class choice comes first
await setHero(c => ({ ...c, path: null, bar: ['sure_strike', 'spark', null, null, null, null], tv: 1 }));
await play();
await p.waitForSelector('.bk-class', { timeout: 5000 }).catch(() => fail('no class choice for a classless hero'));
await p.click('.bk-class [data-class="healer"]'); await p.click('[data-become]'); await p.click('.gdlg-ok'); await p.waitForTimeout(800);
h = await hero(); if (h.path !== 'healer') fail('class choice did not stick: ' + h.path);
await p.screenshot({ path: SP + `/book-afterclass-${W}.png` });
console.log('errors', errs.length, errs.slice(0, 4));
if (errs.length) process.exitCode = 1;
console.log(process.exitCode ? 'FAILED' : 'OK');
await b.close();
