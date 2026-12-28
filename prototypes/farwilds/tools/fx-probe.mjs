// Far Wilds dev probe: one big impact 6 m ahead at chest height, with the effect pools' depth test on, then off —
// is the effect drawn at all, and is it hidden by depth? node prototypes/farwilds/tools/fx-probe.mjs [--phone]
import { chromium } from 'playwright';
const phone = process.argv.includes('--phone');
const b = await chromium.launch();
const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
await page.goto('http://localhost:8401/prototypes/farwilds/?go=play&cls=mage&seed=4242&lvl=30');
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await page.waitForTimeout(3000);
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const A = window.gameEye.app, P = A.play, st = P.start, x = st[0] + 420, z = st[1] + 160; A.T.maxMonsters = 0; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); P.teleport(x, z); P.hero.facing = 0; P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.PI); A.sky.setHour(13); });
await page.waitForTimeout(3000);
const boom = () => ev(() => { const P = window.gameEye.app.play, h = P.hero, x = h.x, z = h.z + 6, y = P.heightAt(x, z); P.fx.impact([x, y + 1.2, z], 'fireball', 'fire', 2); P.fx.ground([x, y, z], 'frost_nova', 'ice', 4, 3); });
await boom(); await page.waitForTimeout(300);
console.log(await ev(() => { const k = window.gameEye.app.play.fx.kit; return JSON.stringify(k.stats?.() || {}).slice(0, 300); }));
await page.screenshot({ path: `prototypes/farwilds/shots/c2/fxprobe-${phone ? 'phone' : 'desktop'}-depth.png` });
await page.waitForTimeout(2500);
await ev(() => { const k = window.gameEye.app.play.fx.kit; k.root.traverse(o => { if (o.material) { o.material.depthTest = false; } }); });
await boom(); await page.waitForTimeout(300);
await page.screenshot({ path: `prototypes/farwilds/shots/c2/fxprobe-${phone ? 'phone' : 'desktop'}-nodepth.png` });
await b.close();
