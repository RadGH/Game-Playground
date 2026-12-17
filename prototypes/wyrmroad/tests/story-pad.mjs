// Controller through a story scene into a chapter (reports #123/#124, 2026-11-23: "the camera isn't following" —
// only with a controller). The story screen reads the pad inside its frame loop; a press that ended the scene used to
// let the closed story stage grab the camera again in the same pass, so the chapter played on a frozen intro shot.
// Checks, for Start (skip — round 3: next = Light or Spell, skip = Menu) and for A (read every line to the end): the
// chapter starts, no directed shot is left on the
// view, and the drawn camera sits where the street's camera is (a frozen shot left it elsewhere).
//   node prototypes/wyrmroad/tests/story-pad.mjs [--base http://localhost:8401]
import { chromium } from 'playwright';
import { chooseModels } from './models-choice.mjs';

const args = process.argv.slice(2);
const BASE = (args.includes('--base') ? args[args.indexOf('--base') + 1] : 'http://localhost:8401').replace(/\/$/, '');
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0;
const ok = (cond, msg) => { console.log(cond ? '  ok  ' : '  FAIL', msg); if (!cond) fails++; };
const PAD = () => {
  const pad = { id: 'Test pad', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  window.__pad = pad; navigator.getGamepads = () => [pad, null, null, null];
};
const press = async (page, i, ms = 140) => { await page.evaluate(i => { window.__pad.buttons[i] = { pressed: true, value: 1 }; }, i); await page.waitForTimeout(ms); await page.evaluate(i => { window.__pad.buttons[i] = { pressed: false, value: 0 }; }, i); await page.waitForTimeout(120); };

for (const how of ['skip with Start', 'read to the end with A', 'read on with Y']) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript(PAD); await chooseModels(ctx);
  const page = await ctx.newPage();
  await page.goto(`${BASE}/prototypes/wyrmroad/`);
  await page.waitForFunction(() => window.gameEye?.state().screen === 'title' && window.gameEye.state().view === 'ready', null, { timeout: 120000 });
  await page.locator('[data-act="new"]').click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'creator');
  await page.locator('[data-act="create"]').click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'map', null, { timeout: 30000 });
  await page.locator('[data-act="start"]').click();
  await page.waitForFunction(() => window.gameEye.state().screen === 'story', null, { timeout: 30000 });
  await page.waitForTimeout(2500);                       // the stage builds and takes the camera
  ok(await page.evaluate(() => !!window.gameEye.app.view.shot), `${how}: the story scene directs the camera`);
  if (how.startsWith('skip')) await press(page, 9);
  else for (let k = 0; k < 80 && await page.evaluate(() => window.gameEye.state().screen === 'story'); k++) await press(page, how.endsWith('Y') ? 3 : 0);
  await page.waitForFunction(() => window.gameEye.state().screen === 'play', null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  ok(await page.evaluate(() => window.gameEye.app.view.shot === null), `${how}: no story shot left on the camera in the chapter`);
  const why = await page.evaluate(() => ({ paused: window.gameEye.state().paused, sheet: !!document.querySelector('.wr-sheet'), bscene: !!document.querySelector('.wr-bscene') }));
  ok(!why.paused && !why.sheet, `${how}: the chapter is running, no menu open (${JSON.stringify(why)})`);
  // walk right with the stick; the street scrolls and the drawn camera follows
  const x0 = await page.evaluate(() => window.gameEye.app.view.camera.position.x);
  await page.evaluate(() => { window.__pad.axes[0] = 1; }); await page.waitForTimeout(3500); await page.evaluate(() => { window.__pad.axes[0] = 0; });
  const st = await page.evaluate(() => ({ x: window.gameEye.app.view.camera.position.x, camX: window.gameEye.state().camX, hero: window.gameEye.state().players[0]?.x }));
  ok(Math.abs(st.x - st.camX) < 1.5, `${how}: the drawn camera is on the street's camera (camera ${x0.toFixed(1)} → ${st.x.toFixed(1)}, street ${st.camX}, hero ${st.hero})`);
  await ctx.close();
}
await b.close();
console.log(fails ? `story-pad: ${fails} FAILED` : 'story-pad: all passed');
process.exit(fails ? 1 : 0);
