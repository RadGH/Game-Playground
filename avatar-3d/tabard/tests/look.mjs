// Close-up camera for checking a fix: node avatar-3d/tabard/tests/look.mjs <out-prefix> '<json list of shots>'
// shot: { body, set, look, items:[..] (equip on top of set), clip, t (seconds into clip), at:[x,y,z] (look at), from:[x,y,z], w, h, name }
// Writes <out-prefix><name>.png per shot. Dev server 8401.
import { chromium } from 'playwright';
const [prefix, json] = process.argv.slice(2);
const shots = JSON.parse(json);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
page.on('pageerror', e => console.log('pageerror', e.message));
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()); });
let lastBody = null;
for (const [i, s] of shots.entries()) {
  const body = s.body || 'male';
  if (body !== lastBody) {
    await page.goto(`http://localhost:8401/avatar-3d/tabard/index.html?tab=dress&body=${body}&set=${s.set || 'bare'}`);
    await page.waitForFunction(() => window.__tabard?.ready && window.__tabard.actors?.[0], null, { timeout: 120000 });
    lastBody = body;
  }
  await page.setViewportSize({ width: s.w || 900, height: s.h || 700 });
  await page.evaluate(async s => {
    const T = window.__tabard, a = T.actors[0];
    if (s.set) await a.wearSet(s.set);
    for (const [slot, id] of Object.entries(s.equip || {})) await a.equip(slot, id);
    if (s.look !== undefined) await a.setLook(s.look);   // a Chibi 2.6 look (face, hair, skin); null = the body's default
    a.group.rotation.y = s.yaw || 0;
    a.play(s.clip || 'idle', 0); a.update(s.t || 0.001);
    T.__freeze = true;
    const v = T.view; v.controls.minDistance = 0.05;   // close-ups (faces) sit nearer than the page allows
    v.controls.target.set(...(s.at || [0, 1, 0])); v.camera.position.set(...(s.from || [0, 1.2, 3])); v.controls.update();
    await new Promise(r => setTimeout(r, 300));
  }, s);
  await page.waitForTimeout(400);
  const out = `${prefix}${s.name || i}.png`;
  await page.locator('#stage canvas').first().screenshot({ path: out });
  console.log(out);
}
await browser.close();
