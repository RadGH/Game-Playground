// Far Wilds C4 dev probe: inside a dungeon of one theme (default Thornmere Lodge) — its style as the kit gets it, the
// shell's looks, which pieces stand on the floor without paint (no atlas map / plain colour), and a few pictures.
//   node prototypes/farwilds/tools/c4-lodge.mjs [--theme thornmere-lodge] [--phone] [--tag x]
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const theme = arg('--theme', 'thornmere-lodge'), phone = process.argv.includes('--phone'), tag = arg('--tag', 'probe');
const out = 'prototypes/farwilds/shots/c4'; mkdirSync(out, { recursive: true });
const b = await chromium.launch();
const ctx = await b.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
page.on('pageerror', e => console.log('PAGEERROR', e.message));
// --style '{"wall":"stone"}': try a look on the theme without editing the data (merged over its style)
const tryStyle = arg('--style', null);
if (tryStyle) await page.route('**/data/dungeons.json', async r => { const res = await r.fetch(); const j = await res.json(); Object.assign(j.themes[theme].style, JSON.parse(tryStyle)); r.fulfill({ response: res, body: JSON.stringify(j) }); });
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
await page.goto('http://localhost:8401/prototypes/farwilds/');
await page.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('farwilds')) localStorage.removeItem(k); });
await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=warrior&seed=4242&lvl=14${phone ? '&shadows=low' : ''}`);
await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
await page.waitForTimeout(2000);
const ev = (f, a) => page.evaluate(f, a);
await ev(() => { const A = window.gameEye.app; A.play.hero.maxHp = A.play.hero.hp = 99999; A.play.hero.safeUntil = A.play.world.t + 9e5; A.char.fw.hazard = {}; });
const site = await ev(t => window.gameEye.app.dungeons.sites.find(s => s.theme === t), theme);
await ev(s => { const P = window.gameEye.app.play; P.teleport(s.x + Math.sin(s.facing) * 9, s.z + Math.cos(s.facing) * 9); }, site);
await page.waitForTimeout(2500);
await ev(() => { const P = window.gameEye.app.play; for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id); });
console.log('enter', await ev(id => window.gameEye.app.dungeons.enter(id), site.id));
await page.waitForFunction(() => window.gameEye.app.dungeons.inside && !window.gameEye.app.busyOn, null, { timeout: 120000 });
await page.waitForTimeout(3000);
const info = await ev(() => {
  const A = window.gameEye.app, sc = A.world.view.scene, g = sc.children.find(o => /^dungeon /.test(o.name));
  const kinds = {}, plain = [];
  g?.traverse(o => {
    if (!o.isMesh) return;
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    const k = `${o.type}:${o.name || o.userData.piece || o.userData.kind || '?'}:${m?.type}:${m?.name || ''}:map=${!!m?.map}`;
    kinds[k] = (kinds[k] || 0) + (o.count || 1);
    if (!m?.map) plain.push({ name: o.name, piece: o.userData.piece, kind: o.userData.kind, type: o.type, count: o.count || 1, mat: m?.type, color: m?.color?.getHexString?.(), vc: !!m?.vertexColors, parent: o.parent?.name });
  });
  return { style: window.gameEye.app.dungeons.state().inside, kinds, plain: plain.slice(0, 60) };
});
if (!process.argv.includes('--quiet')) console.log(JSON.stringify(info, null, 1));
// --pick x,y: what is drawn at that pixel of the first picture (name, parents, material)
const pick = arg('--pick', null);
if (pick) console.log('PICK', JSON.stringify(await ev(async ([px, py]) => { const T = await import(new URL('/vendor/three/three.module.js', location.href).href); const A = window.gameEye.app, cam = A.world.view.camera, rc = new T.Raycaster(); rc.setFromCamera(new T.Vector2(px / innerWidth * 2 - 1, -(py / innerHeight) * 2 + 1), cam); const hits = rc.intersectObjects(A.world.view.scene.children, true).filter(h => h.object.visible).slice(0, 4); return hits.map(h => { const chain = []; let o = h.object; while (o && chain.length < 6) { chain.push(o.name || o.type); o = o.parent; } return { d: +h.distance.toFixed(1), chain, mat: h.object.material?.name || h.object.material?.type, color: h.object.material?.color?.getHexString?.(), map: !!h.object.material?.map, inst: h.instanceId ?? null }; }); }, pick.split(',').map(Number))));
await page.screenshot({ path: `${out}/${tag}-${phone ? 'phone' : 'desktop'}-${theme}.png` });
// a look straight down at the floor round the hero, and one across the room
await ev(() => { const P = window.gameEye.app.play, h = P.hero, y = P.heightAt(h.x, h.z); P.cam.hold({ pos: [h.x + 0.5, y + 9, h.z + 6], at: [h.x, y, h.z - 2] }); });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/${tag}-${phone ? 'phone' : 'desktop'}-${theme}-floor.png` });
await ev(() => window.gameEye.app.play.cam.hold(null));
// the Biome Kit pieces within 40 m: where, their fire, their material
const near = await ev(() => { const A = window.gameEye.app, h = A.play.hero, sc = A.world.view.scene, out = []; const m4 = new (A.world.view.camera.matrix.constructor)(); sc.traverse(o => { if (!o.isInstancedMesh || !/\|/.test(o.name)) return; const b = o.geometry.getAttribute('iBake'); for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); const x = m4.elements[12], z = m4.elements[14]; const d = Math.hypot(x - h.x, z - h.z); if (d < 40) out.push({ kind: o.name, d: Math.round(d), at: [Math.round(x), Math.round(z)], bake: b ? [b.getX(i), b.getY(i), b.getZ(i)].map(v => +v.toFixed(2)) : null, mat: o.material.name }); } }); return out.sort((a, b) => a.d - b.d).slice(0, 30); });
console.log(JSON.stringify(near));
await b.close();
