// Shared Playwright helpers for the M2 specs: open the game, start a world, a fake gamepad, console-error capture.
export const URL_GAME = '/prototypes/lodestar/';

export function watchErrors(page) {
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(e.message));
  return errors;
}

/** A standard-mapping pad that the page reads through navigator.getGamepads(). */
export async function installFakePad(page) {
  await page.addInitScript(() => {
    const pad = { id: 'Fake pad (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0,
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), axes: [0, 0, 0, 0] };
    window.__pad = pad;
    navigator.getGamepads = () => [pad, null, null, null];
  });
}
export const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, SELECT: 8, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
export async function padPress(page, b, ms = 70) {
  await page.evaluate(i => { const x = window.__pad.buttons[i]; x.pressed = true; x.value = 1; }, b);
  await page.waitForTimeout(ms);
  await page.evaluate(i => { const x = window.__pad.buttons[i]; x.pressed = false; x.value = 0; }, b);
  await page.waitForTimeout(ms);
}
export async function padAxes(page, axes) { await page.evaluate(a => { window.__pad.axes = a; }, axes); }

export async function startGame(page, { seed = 4242, size = 'small' } = {}) {
  await page.goto(URL_GAME);
  await page.waitForSelector('.title [data-act=new]');
  await page.click('[data-act=new]');
  await page.waitForSelector('.newgame-modal');
  if (size === 'small') { await page.click('[data-knob=ng-size] .knob-detent[data-detent="0"]'); }
  await page.fill('#ng-seed', String(seed));
  await page.click('[data-act=start]');
  await page.waitForFunction(() => window.gameEye?.state().screen === 'game' && window.gameEye.state().tick > 25, null, { timeout: 30000 });
  await page.waitForTimeout(800);       // the hatch has swung and the title is gone
}
export const eye = page => page.evaluate(() => window.gameEye.state());
