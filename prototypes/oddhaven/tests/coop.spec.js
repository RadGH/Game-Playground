// The two-tab co-op smoke test (PLAN §3: every milestone from M2 runs it). Two tabs, one town, in a room on the dev server. It
// starts its own server on 8561, or uses one already running. Also moves a real save: Worker -> room -> Worker.
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import net from 'node:net';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const PORT = 8569, URL_ = '/prototypes/oddhaven/';
const server = new URL('../server/main.mjs', import.meta.url).pathname;
let child = null;
const open = () => new Promise(res => { const s = net.connect(PORT, '127.0.0.1'); s.on('connect', () => { s.destroy(); res(true); }); s.on('error', () => res(false)); });
const fails = page => { const bad = []; page.on('console', m => { if (m.type() === 'error') bad.push(m.text()); }); page.on('pageerror', e => bad.push('page: ' + e.stack)); return bad; };
const real = bad => bad.filter(t => !/api\/inbox|Failed to load resource/.test(t));

test.beforeAll(async () => {
  if (await open()) return;
  child = spawn(process.execPath, [server, String(PORT), '--dev', '--grace', '2500', '--data', mkdtempSync(join(tmpdir(), 'oddhaven-'))], { stdio: 'inherit' });
  for (let i = 0; i < 60 && !(await open()); i++) await new Promise(r => setTimeout(r, 100));
  expect(await open(), 'the dev room server came up').toBe(true);
});
test.afterAll(() => { child?.kill(); });
test.setTimeout(180000);
test.use({ viewport: { width: 402, height: 780 } });

test('two tabs, one town: same clock, each plays their own person, each sees the other, leaving hands back', async ({ context }) => {
  const code = `T${Date.now() % 100000}`, a = await context.newPage(), b = await context.newPage(), badA = fails(a), badB = fails(b), url = `${URL_}?room=${code}&seed=5&tier=low&play=1&roomPort=${PORT}`;
  await a.goto(`${url}&seat=tab-a-0123456789abcd`); await a.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 });
  await b.goto(`${url}&seat=tab-b-0123456789abcd`); await b.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 });
  expect(await a.evaluate(() => gameEye.owner())).not.toBe(await b.evaluate(() => gameEye.owner()));
  await b.waitForFunction(() => gameEye.state().sim.t > 8);
  const clocks = await Promise.all([a, b].map(p => p.evaluate(() => gameEye.state().sim.t)));
  expect(Math.abs(clocks[0] - clocks[1]), 'one clock').toBeLessThan(16);
  // A takes person 10, B takes person 20 and is refused 10
  await a.bringToFront();
  await a.evaluate(() => gameEye.take(10));
  await a.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
  await b.bringToFront();
  await b.evaluate(() => gameEye.take(10));
  await b.waitForTimeout(800);
  expect((await b.evaluate(() => gameEye.state().hands)).on, 'somebody else is playing them').toBe(false);
  await b.evaluate(() => gameEye.take(20));
  await b.waitForFunction(() => gameEye.state().hands.on, null, { timeout: 8000 });
  // A walks; B's copy of the town shows them walk, by the sim's numbers
  await a.bringToFront();
  await a.evaluate(() => gameEye.putMe(-700, 118));
  await a.waitForTimeout(500);
  const seen0 = await b.evaluate(() => gameEye.mirror().find(p => p.i === 10));
  expect(seen0.hold?.kind).toBe('you');
  await a.keyboard.down('KeyD'); await a.waitForTimeout(1500); await a.keyboard.up('KeyD');
  await a.waitForTimeout(700);
  const seen1 = await b.evaluate(() => gameEye.mirror().find(p => p.i === 10)), mine = await a.evaluate(() => gameEye.state().hands);
  console.log('COOP A at', mine.x, mine.z, 'B sees', seen1.x, seen1.z);
  expect(Math.hypot(seen1.x - mine.x, seen1.z - mine.z), 'the other tab agrees').toBeLessThan(2);
  expect(seen1.x).toBeGreaterThan(seen0.x + 2);
  const h = await a.evaluate(() => gameEye.health());
  expect(h.problems).toEqual([]);
  // B leaves: everyone B was playing goes back to the town. (A socket that only drops keeps them for a while: see the reconnect test.)
  await b.evaluate(() => gameEye.toTitle());
  await b.close();
  await a.waitForTimeout(1000);
  await expect.poll(async () => (await a.evaluate(() => gameEye.mirror().find(p => p.i === 20)))?.hold ?? null, { timeout: 6000 }).toBeNull();
  expect((await a.evaluate(() => gameEye.health())).problems).toEqual([]);
  expect(real(badA)).toEqual([]); expect(real(badB)).toEqual([]);
});

test('a real save moves Worker -> room -> Worker with not a byte changed, mid-play', async ({ page }) => {
  const bad = fails(page), code = `S${Date.now() % 100000}`;
  await page.goto(`${URL_}?play=1&seed=9&tier=low`); await page.waitForFunction(() => window.gameEye?.state().screen === 'god', null, { timeout: 90000 });
  await page.waitForFunction(() => gameEye.state().sim.t > 12);
  await page.evaluate(() => gameEye.take(3));
  await page.waitForFunction(() => gameEye.state().hands.on);
  await page.evaluate(() => gameEye.partyAdd(4));
  await page.waitForTimeout(800);
  const res = await page.evaluate(async ([port, room]) => {
    const worker = await gameEye.saveText(), text = worker.text, town = gameEye.townData();
    const ask = (url, first, want) => new Promise((res, rej) => { const ws = new WebSocket(url); let ready = null; ws.onerror = () => rej(new Error('no socket')); ws.onopen = () => { ws.send(JSON.stringify({ type: 'hello', v: 1, token: 'save-move-0123456789', name: 'T' })); ws.send(JSON.stringify(first)); }; ws.onmessage = e => { const m = JSON.parse(e.data); if (m.type === 'ready') { ready = m; ws.send(JSON.stringify(want)); } if (m.type === 'saved') { ws.close(); res({ ready, saved: m }); } if (m.type === 'refused') rej(new Error(m.why)); }; });
    const room1 = await ask(`ws://${location.hostname}:${port}/ws`, { type: 'join', code: room, create: { save: text, paused: true } }, { type: 'save', id: 1 });
    // and home again, in a brand-new real Worker
    const w = new Worker(new URL('js/sim/worker.js', location.href), { type: 'module' });
    const back = await new Promise(res => { let ready = null; w.onmessage = e => { const m = e.data; if (m.type === 'ready') { ready = m; w.postMessage({ type: 'saveText', id: 1 }); } if (m.type === 'savedText') res({ ready, m }); }; w.postMessage({ type: 'init', town, save: room1.saved.text, paused: true }); });
    w.terminate();
    return { size: text.length, sameRoom: room1.saved.text === text, sameBack: back.m.text === text, h0: worker.hash, h1: room1.ready.hash, h2: back.ready.hash, h3: back.m.hash, t: JSON.parse(text).t, held: JSON.parse(text).held.length };
  }, [PORT, code]);
  console.log('SAVE MOVE', JSON.stringify(res));
  expect(res.sameRoom).toBe(true); expect(res.sameBack).toBe(true);
  expect(res.held).toBe(2);
  expect(new Set([res.h0, res.h1, res.h2, res.h3]).size).toBe(1);
  expect(real(bad)).toEqual([]);
});
