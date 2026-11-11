// Path + skills check: a level-4 hero is offered the Path choice, picks Fighter, learns a skill, uses the bar (keys 1-6).
// node prototypes/rogueloot/tests/browser-skills.mjs <shotDir> [width height mobile]
import { chromium } from 'playwright';
const [SP, W = '1280', H = '720', MOB = ''] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: !!MOB, hasTouch: !!MOB });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
p.on('dialog', d => { console.log('BROWSER POPUP (not allowed):', d.message()); d.accept(); });
await p.goto('http://localhost:8581/prototypes/rogueloot/?zone=proving_meadow');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Skill'); await p.click('[data-make]'); await p.waitForSelector('.hero.on');
await p.evaluate(async () => {
  const { gainXp } = await import('./js/rules/character.js'); const { xpAtLevel } = await import('./js/rules/progression.js');
  const k = 'rogueloot.heroes.v1', d = JSON.parse(localStorage.getItem(k)); const c = gainXp(d.list[0], xpAtLevel(4)); delete c.levelled; d.list[0] = c; localStorage.setItem(k, JSON.stringify(d));
});
await p.reload(); await p.waitForSelector('.hero.on'); await p.click('#solo');
await p.waitForFunction(() => gameEye.state().screen === 'game' && gameEye.state().me, null, { timeout: 15000 });
await p.keyboard.press('KeyK'); await p.waitForSelector('.path-card', { timeout: 5000 });
await p.screenshot({ path: SP + `/paths-${W}.png` });
await p.click('[data-path="fighter"]'); await p.click('.gdlg-ok'); await p.waitForTimeout(800);   // the in-game dialog (no browser popups)
await p.waitForSelector('.tree', { timeout: 5000 });
const learn = await p.locator('[data-learn]').first(); const which = await learn.getAttribute('data-learn'); await learn.click(); await p.waitForTimeout(600);
await p.screenshot({ path: SP + `/skills-${W}.png` });
const hero = await p.evaluate(() => { const c = JSON.parse(localStorage.getItem('rogueloot.heroes.v1')).list[0]; return { path: c.path, skills: c.skills, bar: c.bar, pts: c.skillPoints }; });
console.log('learned', which, JSON.stringify(hero));
await p.keyboard.press('Escape');
await p.waitForTimeout(300);
const res = await p.evaluate(() => document.querySelector('.me-frame .rp span')?.textContent);
console.log('resource bar:', res);
await p.screenshot({ path: SP + `/bar-${W}.png` });
console.log('errors', errs.length, errs.slice(0, 4));
await b.close();
