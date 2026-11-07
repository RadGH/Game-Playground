// Roverlands world preview in a real browser: no console errors (shader compile failures only show up as console
// errors), a frame that is not one flat colour, sane draw counts, and screenshots at desktop and phone sizes.
// Run (from the repo root, under the shared lock so agents never run two suites at once):
//   flock /home/radgh/claude/agent/roverlands-pw.lock npx playwright test prototypes/roverlands/tests/world.spec.js
// RL_BASE=http://127.0.0.1:8554/ to use another server.  Shots: prototypes/roverlands/tests/shots/world-*.png
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.RL_BASE || '';
const SHOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
test.use({ launchOptions: { args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
test.describe.configure({ mode: 'serial', timeout: 900_000 });

async function boot(page, query) {
  const errors = [];
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 400)); });
  await page.goto(BASE + 'prototypes/roverlands/world.html?' + query);
  await page.waitForFunction(() => window.rlWorld?.ready, null, { timeout: 240_000 });
  await page.evaluate(() => window.rlWorld.frames(6));
  return errors;
}
/** Shader compile failures do not throw — three logs them and draws nothing. Fail on them by name. */
function shaderErrors(errors) { return errors.filter(e => /WebGLProgram|Shader Error|VALIDATE_STATUS|not compiled/i.test(e)); }
/** How much the picture varies: a blank or one-colour frame has almost no spread. */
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
  if (place) { await page.evaluate(p => window.rlWorld.placeCam(p), place); await page.evaluate(() => window.rlWorld.frames(4)); }
  await page.screenshot({ path: path.join(SHOTS, `world-${name}.png`) });
}

test('desktop: the world draws with no errors, and looks like a world', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const errors = await boot(page, 'seed=7&quality=medium');
  expect(shaderErrors(errors), shaderErrors(errors).join('\n')).toEqual([]);
  const s = await spread(page);
  expect(s.range, 'the frame is flat').toBeGreaterThan(40);
  expect(s.colours).toBeGreaterThan(30);
  const d = await page.evaluate(() => window.rlWorld.debug());
  console.log('medium', JSON.stringify(d));
  expect(d.calls).toBeGreaterThan(20);
  expect(d.terrainChunks).toBeGreaterThan(10);
  expect(d.things.instances).toBeGreaterThan(50);
  for (const p of ['home', 'sandbox', 'river', 'bridge', 'ford_w', 'bog', 'canyon', 'switchback', 'summit', 'farm', 'dunes']) await shot(page, `desktop-${p}`, p);
  // something breaks: the instance disappears and a piece stands in its place
  const r = await page.evaluate(() => {
    const w = window.rlWorld.world, v = window.rlWorld.view;
    const tree = w.objects.find(o => o.kind === 'tree_birch' && o.breakAt);
    const bush = w.objects.find(o => o.kind === 'bush');
    const a = v.breakObject(tree.id, { dir: [1, 0, 0], speed: 10 }), b = v.breakObject(bush.id, {});
    const piece = v.objectPiece(tree.id);
    v.tracks.add('t', 0, w.heightAt(0, 620), 620, 0, 1, 0, 0.3, 7, 0, -1);
    v.tracks.add('t', 0, w.heightAt(0, 619), 619, 0, 1, 0, 0.3, 7, 0, -1);
    v.dust(0, w.heightAt(0, 620), 620, 1, 2);
    return { a, b, piece: !!piece && piece.position.x === tree.x, tracks: v.tracks.count, map: v.mapImage(256).width };
  });
  expect(r).toEqual({ a: 'gone', b: 'flat', piece: true, tracks: 1, map: 256 });
  await page.evaluate(() => window.rlWorld.frames(5));
  expect(errors, errors.join('\n')).toEqual([]);
});

test('low quality (phone settings) on a phone-sized screen', async ({ page }) => {
  await page.setViewportSize({ width: 402, height: 780 });
  const errors = await boot(page, 'seed=7&quality=low');
  expect(shaderErrors(errors), shaderErrors(errors).join('\n')).toEqual([]);
  const s = await spread(page);
  expect(s.range).toBeGreaterThan(40);
  const d = await page.evaluate(() => window.rlWorld.debug());
  console.log('low', JSON.stringify(d));
  expect(d.cascades).toBe(1);
  expect(d.grass).toBe(0);
  for (const p of ['home', 'river', 'bog', 'canyon']) await shot(page, `phone-${p}`, p);
  expect(errors, errors.join('\n')).toEqual([]);
});

// Report #6 (2026-10-25, "hi gfx bloom"): switching to High in a game washed the whole picture out white. It was never
// the bloom: the old quality's shadow-rig sun lights stayed in the scene (CSM.dispose leaves them) next to the new
// ones, so the sun shone two or three times over, and materials built for the old cascade count failed to compile.
test('switching quality in place leaves one sun, compiles, and does not wash the picture out', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 554 });
  const errors = await boot(page, 'seed=7&quality=medium&x=4&z=-180&h=3&yaw=0&pitch=-8');
  const look = () => page.evaluate(() => {
    const v = window.rlWorld.view, sc = v.sky.group.parent;
    const mine = new Set([...v.sky.csm.lights, v.sky.fill]);
    let stray = 0; sc.traverse(o => { if (o.isDirectionalLight && !mine.has(o)) stray++; });
    const c = document.getElementById('view'), g = document.createElement('canvas'); g.width = 64; g.height = 40;
    const x = g.getContext('2d'); x.drawImage(c, 0, 0, 64, 40);
    const d = x.getImageData(0, 0, 64, 40).data; let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += (d[i] + d[i + 1] + d[i + 2]) / 3;
    return { stray, mean: sum / (d.length / 4) };
  });
  const before = await look();
  for (const q of ['high', 'low', 'high']) {
    await page.evaluate(n => window.rlWorld.view.setQuality(n), q);
    await page.evaluate(() => window.rlWorld.frames(8));
    const now = await look();
    expect(now.stray, `${q}: sun lights left over from the last quality`).toBe(0);
    expect(now.mean, `${q}: the picture washed out (before ${before.mean})`).toBeLessThan(before.mean + 25);
  }
  await page.screenshot({ path: path.join(SHOTS, 'world-quality-switch.png') });
  expect(shaderErrors(errors), shaderErrors(errors).join('\n')).toEqual([]);
});
