// Kestrel bodies in Thousandvale, batch 1 (`?chars=kestrel`, js/client/chars-mode.js + kestrel-body.js): the real game
// with every humanoid on the Kestrel kit body — walk, swing, sit, ride, fish and work, and nothing throws. Without the
// switch the game is the Chibi 2.5 game (the other specs).
//
//   cd ~/claude/playground && flock /tmp/claude-1000/farhold-pw.lock npx playwright test prototypes/thousandvale/tests/D/kestrel.spec.js
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createServer } from 'node:net';

const HERE = dirname(fileURLToPath(import.meta.url));
test.describe.configure({ mode: 'serial' });
const freePort = () => new Promise((res, rej) => { const s = createServer(); s.unref(); s.on('error', rej); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
let srv, base;
test.beforeAll(async () => {
  const port = await freePort(), hook = await freePort();
  srv = spawn(process.execPath, [join(HERE, 'm3-server.mjs'), '--port', String(port), '--hook', String(hook)], { cwd: join(HERE, '..', '..'), stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  srv.stderr.on('data', d => { out += d; });
  await new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('test server did not start:\n' + out)), 30000);
    srv.stdout.on('data', d => { out += d; if (/READY \d+ \d+/.test(String(d))) { clearTimeout(t); res(); } });
    srv.on('exit', c => rej(new Error('test server exited ' + c + '\n' + out)));
  });
  base = `http://127.0.0.1:${port}/prototypes/thousandvale/`;
});
test.afterAll(async () => { srv?.kill('SIGTERM'); });

test('the game on Kestrel bodies: walk, swing, sit, ride, fish, work', async ({ page }) => {
  test.setTimeout(420000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '?autoplay=1&name=Kestra&cls=knight&quality=low&tod=0.45&chars=kestrel');
  await page.waitForFunction(() => { const T = window.thousandvale; return T?.S?.selfId != null && T.actors.get(T.S.selfId)?.body; }, null, { timeout: 240000 });
  const me = await page.evaluate(() => { const T = window.thousandvale, b = T.actors.get(T.S.selfId).body; return { kestrel: !!b.kestrel, stats: b.stats(), hold: b.hold, h: b.metrics().height, grip: !!b.group.getObjectByName('gripR')?.isBone }; });
  expect(me.kestrel, 'your body is a Kestrel body').toBe(true);
  expect(me.stats.drawCalls).toBe(1);
  expect(me.stats.triangles).toBeLessThan(16000);
  expect(me.grip).toBe(true);
  expect(me.h).toBeGreaterThan(1.5);
  // a body for someone else (a client-only stand-in player beside you) goes through the same path
  const id = await page.evaluate(() => { const T = window.thousandvale, p = T.S.predictor.pos; const a = T.actors.add({ id: 'k-spec', kind: 'player', name: 'Other', level: 3, hp: 1, hpMax: 1, hostile: false, look: { race: 'dwarf', cls: 'warrior', seed: 5 }, x: p.x + 2, y: p.y, z: p.z + 2, yaw: 0 }); a.still = { x: p.x + 2, y: p.y, z: p.z + 2, yaw: 0, speed: 0 }; return a.id; });
  await page.waitForFunction(id => window.thousandvale.actors.get(id)?.body, id, { timeout: 120000 });
  const animOf = () => page.evaluate(id => window.thousandvale.actors.get(id).body.anim, id);
  // walk
  await page.evaluate(id => { window.thousandvale.actors.get(id).still.speed = 2; }, id);
  await expect.poll(animOf, { timeout: 10000 }).toBe('walk');
  await page.evaluate(id => { window.thousandvale.actors.get(id).still.speed = 0; }, id);
  // swing (the clip the hands' hold picks)
  await page.evaluate(id => window.thousandvale.actors.playAttack(id, null, { force: true }), id);
  await page.waitForTimeout(300);
  expect(['attack', 'dualSlashR', 'dualSlashL', 'dualCross', 'dualStabR', 'dualStabL', 'dualFlurry', 'twinChopR', 'twinChopL', 'twinCrash']).toContain(await animOf());
  // sit
  await page.evaluate(id => window.thousandvale.actors.playEmote(id, 'sit'), id);
  await expect.poll(animOf, { timeout: 10000 }).toMatch(/^sit/);
  await page.evaluate(id => window.thousandvale.actors.playEmote(id, 'sit', { end: true }), id);
  // fish, then work
  await page.evaluate(id => window.thousandvale.actors.setFishing(id, 'wait'), id);
  await expect.poll(animOf, { timeout: 10000 }).toBe('fishWait');
  await page.evaluate(id => window.thousandvale.actors.setFishing(id, null), id);
  await page.evaluate(id => window.thousandvale.profView.setWorking(id, { prof: 'mining' }), id);
  await expect.poll(animOf, { timeout: 10000 }).toBe('profMine');
  await page.evaluate(id => window.thousandvale.profView.setWorking(id, null), id);
  // ride
  await page.evaluate(id => window.thousandvale.actors.setMount(id, 'horse'), id);
  await expect.poll(() => page.evaluate(id => !!window.thousandvale.actors.get(id).mount, id), { timeout: 60000 }).toBe(true);
  await expect.poll(animOf, { timeout: 10000 }).toMatch(/^ride/);
  const seat = await page.evaluate(id => { const a = window.thousandvale.actors.get(id); a.group.updateMatrixWorld(true); const v = a.body.parts.hips.getWorldPosition(new (a.group.position.constructor)()); return v.y - a.group.position.y; }, id);
  expect(seat, 'the rider sits up on the horse').toBeGreaterThan(0.9);
  await page.waitForTimeout(1500);
  expect(errors, errors.join('\n')).toEqual([]);
});

// Kestrel batch 5 (2026-10-28): a far body is the low-detail one and comes back to full detail close up, without the
// stand-in ever coming back; the gear icons are drawn on the Kestrel mannequin (their own cache version).
test('batch 5: LOD by camera distance, the Kestrel icon mannequin', async ({ page }) => {
  test.setTimeout(420000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(base + '?autoplay=1&name=Lodtest&cls=mage&quality=high&tod=0.45&chars=kestrel');
  await page.waitForFunction(() => { const T = window.thousandvale; return T?.S?.selfId != null && T.actors.get(T.S.selfId)?.body; }, null, { timeout: 240000 });
  // a body 30 m from the camera is built as LOD 1
  const id = await page.evaluate(() => { const T = window.thousandvale, c = T.camera?.position || T.S.predictor.pos, p = T.S.predictor.pos; const x = p.x + 20, z = p.z + 14; const a = T.actors.add({ id: 'k-far', kind: 'player', name: 'Far', level: 3, hp: 1, hpMax: 1, hostile: false, look: { race: 'human', cls: 'mage', seed: 11 }, x, y: p.y, z, yaw: 0 }); a.still = { x, y: p.y, z, yaw: 0, speed: 0 }; void c; return a.id; });
  await page.waitForFunction(id => window.thousandvale.actors.get(id)?.body, id, { timeout: 180000 });
  const far = await page.evaluate(id => { const b = window.thousandvale.actors.get(id).body; return { lod: b.lod, tris: b.stats().triangles }; }, id);
  expect(far.lod, 'built far away = LOD 1').toBe(1);
  expect(far.tris).toBeLessThanOrEqual(4000);
  // brought next to you it switches to LOD 0 (built in slices; the body never leaves meanwhile)
  await page.evaluate(id => { const T = window.thousandvale, a = T.actors.get(id), p = T.S.predictor.pos; a.still = { x: p.x + 1.5, y: p.y, z: p.z + 1.5, yaw: 0, speed: 0 }; }, id);
  await expect.poll(() => page.evaluate(id => window.thousandvale.actors.get(id).body?.lod, id), { timeout: 60000 }).toBe(0);
  const near = await page.evaluate(id => { const b = window.thousandvale.actors.get(id).body; return { tris: b.stats().triangles, low: window.thousandvale.actors.lodStats.kestrelLow }; }, id);
  expect(near.tris).toBeGreaterThan(4000);
  // the gear icons: drawn on the Kestrel mannequin
  const icon = await page.evaluate(async () => {
    const ic = await import('./js/client/ui/item-icons.js');
    ic.iconsActive(true, 'spec'); await ic.loadLooks();
    const helm = { uid: 'kh1', name: 'War Helm', baseKey: 'war_helm', slot: 'head', type: 'armor', tier: 'heavy', rarity: 'normal' };
    const spec = ic.specFor(helm);
    for (let i = 0; i < 240; i++) { const u = ic.iconFor(helm); if (u) return { url: u.slice(0, 5), kind: spec.kind, frame: spec.frame }; await new Promise(r => setTimeout(r, 500)); }
    return { url: null, kind: spec.kind };
  });
  expect(icon.kind).toBe('worn');
  expect(icon.url, 'the helm icon was drawn').toBe('blob:');
  await page.waitForTimeout(1000);
  expect(errors, errors.join('\n')).toEqual([]);
});
