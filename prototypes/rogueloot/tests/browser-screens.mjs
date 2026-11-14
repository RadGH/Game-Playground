// Every screen, checked for the rendered-text classes the owner keeps reporting (shared/test/screen-text.js):
// long decimals, NaN, code names, [object …], {placeholders}, browser tooltips. Desktop and phone. Screenshots of each.
import { chromium } from 'playwright';
import { screenTextProblems } from '../../../shared/test/screen-text.js';
const [SP, BASE = 'http://localhost:8581'] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let total = 0;
for (const [w, h, mob] of [[1280, 800, false], [390, 844, true]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, deviceScaleFactor: mob ? 2 : 1 });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('dialog', d => { errs.push('BROWSER POPUP: ' + d.message()); d.dismiss(); });
  const check = async name => {
    await p.waitForTimeout(400);
    const bad = await p.evaluate(screenTextProblems, {});
    if (SP) await p.screenshot({ path: `${SP}/screen-${w}-${name}.png` });
    console.log(`${w} ${name.padEnd(10)} ${bad.length ? 'PROBLEMS ' + JSON.stringify(bad) : 'ok'}`); total += bad.length;
  };
  await p.goto(BASE + '/prototypes/rogueloot/');
  await p.waitForSelector('.create .nm, .hero', { timeout: 30000 }); await check('title');
  if (await p.$('.create .nm')) { await p.fill('.create .nm', 'Screens'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); }
  await p.waitForSelector('.hero.on'); await p.click('#solo');
  await p.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 40000 });
  for (const m of await p.$$('.modal.welcome [data-close]')) await m.click();
  await check('town');
  await p.keyboard.press('KeyI'); await check('sheet'); await p.keyboard.press('KeyI');
  await p.keyboard.press('KeyK'); await check('skills'); await p.keyboard.press('KeyK');
  await p.keyboard.press('KeyM'); await check('map'); await p.keyboard.press('Escape'); await p.keyboard.press('KeyM');
  console.log(w, 'errors', errs.length, errs.slice(0, 3));
  await ctx.close();
}
console.log('screen-text problems:', total);
await b.close();
