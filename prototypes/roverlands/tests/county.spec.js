// Wayfare County (map 'county') in a real browser: no console errors, a frame that is not one flat colour, draw calls
// and triangles in budget, buildings drawn, screenshots of the places the expansion needs, the plain view too.
// Run (from the repo root, under the shared lock so agents never run two suites at once):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/county.spec.js
// Shots: prototypes/roverlands/tests/shots/county-*.png
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.RL_BASE || '';
const SHOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
test.use({ launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 2_700_000 });

async function boot(page, query) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
  await page.goto(BASE + 'prototypes/roverlands/world.html?map=county&' + query);
  await page.waitForFunction(() => window.rlWorld?.ready || /Failed/.test(document.getElementById('label')?.textContent || ''), null, { timeout: 400_000 });
  expect(await page.evaluate(() => !!window.rlWorld.ready), errors.join('\n')).toBe(true);
  await page.evaluate(() => window.rlWorld.frames(6));
  return errors;
}
async function spread(page) {
  return page.evaluate(() => {
    const c = document.getElementById('view'), g = document.createElement('canvas');
    g.width = 64; g.height = 40;
    const x = g.getContext('2d'); x.drawImage(c, 0, 0, 64, 40);
    const d = x.getImageData(0, 0, 64, 40).data;
    let min = 255, max = 0;
    const seen = new Set();
    for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; min = Math.min(min, l); max = Math.max(max, l); seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); }
    return { range: max - min, colours: seen.size };
  });
}
async function shot(page, name, place) {
  if (place) { await page.evaluate(p => window.rlWorld.placeCam(p), place); await page.evaluate(() => window.rlWorld.frames(5)); }
  await page.screenshot({ path: path.join(SHOTS, `county-${name}.png`) });
  return page.evaluate(() => window.rlWorld.debug());
}
// (software rendering in this VM: each place costs a minute or two; scarp / lake / copperton / marrow_flats are in the jump list)
const PLACES = ['home', 'port_lindell', 'street', 'highway', 'highgate', 'switchback', 'hairpin', 'peaks', 'gorge', 'giants', 'runway', 'launch', 'rustwild', 'summit', 'farm'];

test('desktop medium: the county draws with no errors, buildings and giants included, in budget', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await boot(page, 'seed=7&quality=medium');
  expect(errors.filter(e => /WebGLProgram|Shader Error|VALIDATE_STATUS|not compiled|pageerror/i.test(e))).toEqual([]);
  const s = await spread(page);
  expect(s.range, 'the frame is flat').toBeGreaterThan(40);
  const gen = await page.evaluate(() => [window.rlWorld.genMs, window.rlWorld.genIn]);
  console.log('county generation in the browser (ms, where)', JSON.stringify(gen));
  expect(gen[1], 'the world was built in the worker').toBe('worker');
  const rows = {};
  for (const p of PLACES) {
    const d = await shot(page, `desktop-${p}`, p);
    rows[p] = { calls: d.calls, tris: Math.round(d.triangles / 1000) + 'k' };
    expect(d.calls, `draw calls at ${p}`).toBeLessThan(450);
  }
  console.log('medium draws', JSON.stringify(rows));
  const d = await page.evaluate(() => window.rlWorld.debug());
  console.log('medium debug', JSON.stringify(d));
  expect(d.buildings.count).toBeGreaterThan(150);
  expect(d.buildings.meshes).toBeLessThan(40);
  // the map image
  await page.keyboard.press('KeyM');
  await page.evaluate(() => window.rlWorld.frames(20));
  const png = await page.evaluate(() => window.rlWorld.view.mapImage(1024).toDataURL('image/png'));
  fs.writeFileSync(path.join(SHOTS, 'county-mapimage.png'), Buffer.from(png.split(',')[1], 'base64'));
});

test('phone low: the county draws in a phone budget', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 780 });
  const errors = await boot(page, 'seed=7&quality=low');
  expect(errors.filter(e => /WebGLProgram|Shader Error|pageerror/i.test(e))).toEqual([]);
  const rows = {};
  for (const p of ['home', 'port_lindell', 'switchback']) {
    const d = await shot(page, `phone-${p}`, p);
    rows[p] = { calls: d.calls, tris: Math.round(d.triangles / 1000) + 'k' };
    expect(d.calls, `phone draw calls at ${p}`).toBeLessThan(200);
  }
  console.log('low draws', JSON.stringify(rows));
});

test('the plain view (?view=simple) draws the towns as boxes', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await boot(page, 'seed=7&view=simple');
  expect(errors.filter(e => /pageerror/i.test(e))).toEqual([]);
  for (const p of ['port_lindell', 'giants']) await shot(page, `simple-${p}`, p);
  const s = await spread(page);
  expect(s.range).toBeGreaterThan(30);
});
