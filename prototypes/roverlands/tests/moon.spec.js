// The Moon (map 'moon') and Lantern Station (map 'station') in a real browser: no console / shader errors, a frame that
// is not one flat colour, a black sky, draw calls in budget, screenshots of the places later milestones need, the plain
// view too, desktop and phone.
// Run (from the repo root, under the shared lock so agents never run two suites at once):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/moon.spec.js
// Shots: prototypes/roverlands/tests/shots/moon-*.png, station-*.png
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.RL_BASE || '';
const SHOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
test.use({ launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 2_400_000 });

async function boot(page, query) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
  await page.goto(BASE + 'prototypes/roverlands/world.html?' + query);
  await page.waitForFunction(() => window.rlWorld?.ready || /Failed/.test(document.getElementById('label')?.textContent || ''), null, { timeout: 300_000 });
  expect(await page.evaluate(() => !!window.rlWorld.ready), errors.join('\n') + ' ' + await page.evaluate(() => document.getElementById('label')?.textContent)).toBe(true);
  await page.evaluate(() => window.rlWorld.frames(6));
  return errors;
}
/** Brightness spread over the frame, and how dark the top strip (the sky) is. */
async function look(page) {
  return page.evaluate(() => {
    const c = document.getElementById('view'), g = document.createElement('canvas');
    g.width = 64; g.height = 40;
    const x = g.getContext('2d'); x.drawImage(c, 0, 0, 64, 40);
    const d = x.getImageData(0, 0, 64, 40).data;
    let min = 255, max = 0, top = 0, topN = 0;
    for (let i = 0; i < d.length; i += 4) {
      const l = (d[i] + d[i + 1] + d[i + 2]) / 3; min = Math.min(min, l); max = Math.max(max, l);
      if (i / 4 < 64 * 4) { top += l; topN++; }
    }
    return { range: max - min, top: top / topN };
  });
}
async function shot(page, name, place) {
  if (place) { await page.evaluate(p => window.rlWorld.placeCam(p), place); await page.evaluate(() => window.rlWorld.frames(5)); }
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) });
  return page.evaluate(() => window.rlWorld.debug());
}
const MOON_PLACES = ['home', 'base', 'landing', 'orrin', 'breach', 'kestle', 'rille', 'ridge', 'mare', 'boulders', 'jump', 'planet', 'depot', 'overview'];
const STATION_PLACES = ['dock', 'hub', 'cupola', 'lab', 'greenhouse', 'sleep', 'airlock', 'outside'];

test('desktop medium: the Moon draws with no errors, a black sky, in budget', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await boot(page, 'map=moon&seed=7&quality=medium');
  expect(errors.filter(e => /WebGLProgram|Shader Error|VALIDATE_STATUS|not compiled|pageerror/i.test(e))).toEqual([]);
  const gen = await page.evaluate(() => [window.rlWorld.genMs, window.rlWorld.genIn, window.rlWorld.world.gravity, window.rlWorld.world.sky]);
  console.log('moon generation in the browser (ms, where, gravity, sky)', JSON.stringify(gen));
  expect(gen[1]).toBe('worker');
  expect(gen[2]).toBe(1.62);
  const rows = {};
  for (const p of MOON_PLACES) {
    const d = await shot(page, `moon-desktop-${p}`, p);
    rows[p] = { calls: d.calls, tris: Math.round(d.triangles / 1000) + 'k' };
    expect(d.calls, `draw calls at ${p}`).toBeLessThan(320);
  }
  console.log('moon medium draws', JSON.stringify(rows));
  await page.evaluate(() => window.rlWorld.placeCam('planet'));
  await page.evaluate(() => window.rlWorld.frames(4));
  const l = await look(page);
  expect(l.range, 'the frame is flat').toBeGreaterThan(40);
  await page.evaluate(() => window.rlWorld.setCam(-100, 60, 400, 0, 40));   // look up: the sky must be black
  await page.evaluate(() => window.rlWorld.frames(4));
  await page.screenshot({ path: path.join(SHOTS, 'moon-desktop-sky.png') });
  const sky = await look(page);
  expect(sky.top, 'the sky is black').toBeLessThan(30);
  const post = await page.evaluate(() => window.rlWorld.view.post);
  expect(post.mode, 'the post chain stayed on (a black sky is not a broken frame)').toBe('post');
  const png = await page.evaluate(() => window.rlWorld.view.mapImage(1024).toDataURL('image/png'));
  fs.writeFileSync(path.join(SHOTS, 'moon-mapimage.png'), Buffer.from(png.split(',')[1], 'base64'));
});

test('phone low: the Moon draws in a phone budget', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 780 });
  const errors = await boot(page, 'map=moon&seed=7&quality=low');
  expect(errors.filter(e => /WebGLProgram|Shader Error|pageerror/i.test(e))).toEqual([]);
  const rows = {};
  for (const p of ['home', 'base', 'rille', 'orrin', 'planet']) {
    const d = await shot(page, `moon-phone-${p}`, p);
    rows[p] = { calls: d.calls, tris: Math.round(d.triangles / 1000) + 'k' };
    expect(d.calls, `phone draw calls at ${p}`).toBeLessThan(160);
  }
  console.log('moon low draws', JSON.stringify(rows));
});

test('desktop: Lantern Station draws every module in a few draw calls', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await boot(page, 'map=station&quality=medium');
  expect(errors.filter(e => /WebGLProgram|Shader Error|VALIDATE_STATUS|not compiled|pageerror/i.test(e))).toEqual([]);
  const g = await page.evaluate(() => [window.rlWorld.world.gravity, window.rlWorld.world.station.rooms.length]);
  expect(g[0]).toBe(0);
  const rows = {};
  for (const p of STATION_PLACES) {
    const d = await shot(page, `station-desktop-${p}`, p);
    rows[p] = { calls: d.calls, tris: Math.round(d.triangles / 1000) + 'k' };
    expect(d.calls, `draw calls at ${p}`).toBeLessThan(40);
    const l = await look(page);
    expect(l.range, `the frame at ${p} is flat`).toBeGreaterThan(30);
  }
  console.log('station draws', JSON.stringify(rows), JSON.stringify(await page.evaluate(() => window.rlWorld.debug().station)));
  const png = await page.evaluate(() => window.rlWorld.view.mapImage(512).toDataURL('image/png'));
  fs.writeFileSync(path.join(SHOTS, 'station-mapimage.png'), Buffer.from(png.split(',')[1], 'base64'));
});

test('phone low: Lantern Station', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 780 });
  const errors = await boot(page, 'map=station&quality=low');
  expect(errors.filter(e => /WebGLProgram|Shader Error|pageerror/i.test(e))).toEqual([]);
  for (const p of ['dock', 'cupola', 'greenhouse']) {
    const d = await shot(page, `station-phone-${p}`, p);
    expect(d.calls).toBeLessThan(30);
  }
});

test('the plain view (?view=simple) draws the Moon and the station', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  let errors = await boot(page, 'map=moon&seed=7&view=simple');
  expect(errors.filter(e => /pageerror/i.test(e))).toEqual([]);
  for (const p of ['base', 'orrin']) await shot(page, `moon-simple-${p}`, p);
  expect((await look(page)).range).toBeGreaterThan(30);
  errors = await boot(page, 'map=station&view=simple');
  expect(errors.filter(e => /pageerror/i.test(e))).toEqual([]);
  for (const p of ['hub', 'cupola']) await shot(page, `station-simple-${p}`, p);
  expect((await look(page)).range).toBeGreaterThan(20);
});
