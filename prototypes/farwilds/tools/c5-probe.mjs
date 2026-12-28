// Far Wilds C5 dev probe: the lake shore with the Realm Kit shore knobs at given values (pictures in shots/c5/probe-*).
//   node prototypes/farwilds/tools/c5-probe.mjs [--line 1 --width 0.45 --floor 0.6 --depth 0.8 --wet 0.55 --dark 0.34 --tag x]
import { chromium } from 'playwright';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? Number(args[i + 1]) : d; };
const tag = args.includes('--tag') ? args[args.indexOf('--tag') + 1] : 'probe';
const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 1366, height: 860 } })).newPage();
page.on('pageerror', e => console.log('ERR', e.message));
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
await page.goto('http://localhost:8401/prototypes/farwilds/?go=play&cls=warrior&seed=4242&lvl=5');
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await page.waitForTimeout(2500);
const k = { line: opt('line', 0.75), width: opt('width', 0.45), floor: opt('floor', 0.62), depth: opt('depth', 0.8) }, w = { height: opt('wet', 0.55), dark: opt('dark', 0.34), shine: 0.55, brown: 0.55 };
await page.evaluate(([k, w]) => { const v = window.gameEye.app.world.view; v.water.setShore(k); v.look.setShoreWet(w); }, [k, w]);
const wsp = await page.evaluate(() => { const A = window.gameEye.app, W = A.world, st = A.play.start; for (let d = 120; d < 3000; d += 60) for (let k = 0; k < 24; k++) { const a = k * 0.2618, x = st[0] + Math.cos(a) * d, z = st[1] + Math.sin(a) * d, w = W.water(x, z); if (w !== null && w > W.ground(x, z) + 1) { for (let b = 4; b < 60; b += 2) { const x2 = x - Math.cos(a) * b, z2 = z - Math.sin(a) * b, w2 = W.water(x2, z2); if (w2 === null || w2 < W.ground(x2, z2) - 0.2) return [x2, z2, Math.cos(a), Math.sin(a)]; } } } return null; });
await page.evaluate(([x, z, dx, dz]) => { const P = window.gameEye.app.play; P.teleport(x, z); P.hero.facing = Math.atan2(dx, dz); P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.atan2(-dx, -dz)); for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); }, wsp);
await page.waitForTimeout(7000);
await page.screenshot({ path: `prototypes/farwilds/shots/c5/${tag}-shore.png` });
await page.evaluate(([x, z, dx, dz]) => { const P = window.gameEye.app.play, y = P.heightAt(x, z); P.cam.hold({ pos: [x - dx * 6, y + 9, z - dz * 6], at: [x + dx * 30, y, z + dz * 30] }); }, wsp);
await page.waitForTimeout(2500);
await page.screenshot({ path: `prototypes/farwilds/shots/c5/${tag}-shore-high.png` });
console.log(JSON.stringify({ wsp, k, w }));
await browser.close();
