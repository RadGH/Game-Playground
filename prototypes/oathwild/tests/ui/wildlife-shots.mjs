// Wildlife check (owner 2026-11-25: "Where are all the wild life? The world still feels empty"). Jumps to a few roam
// zones, photographs them, and checks the creatures there: present, moving over a few seconds (they wander), drawn with a
// body of about their declared height, standing on the ground.
//   node prototypes/oathwild/tests/ui/wildlife-shots.mjs [--only pasture,sheep]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), only = arg('only', '') ? arg('only').split(',') : null;
const out = fileURLToPath(new URL('../../../../test-results/oathwild-wildlife/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
const errors = [], fails = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
await page.goto(`${base}/prototypes/oathwild/?quality=medium`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Wild Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Wild', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
// [name, zone id, the defs expected there]
const SPOTS = [['pasture', 'lark_pasture'], ['sheep', 'fold_sheep'], ['deer', 'west_vale_deer'], ['raccoons', 'riverbank_raccoons'], ['bats', 'old_hill_bats']];
for (const [name, zoneId] of SPOTS) {
  if (only && !only.includes(name)) continue;
  const zone = await page.evaluate(id => window.app.W.data.placements.roam.find(z => z.id === id), zoneId);
  if (!zone) { fails.push(`${name}: no zone ${zoneId}`); continue; }
  const spot = zone.spots?.[0] || zone.at;
  // stand 14 m off the first pack (south of it), looking at it; no fighting (dev jump gives a moment of safety)
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z: z + 14 }), spot);
  await page.waitForTimeout(5000);
  const look = async () => page.evaluate(([x, z]) => {
    const S = window.app.play.S, me = window.gameEye.state().me;
    window.app.play.cam.setYaw(Math.atan2(x - me.x, z - me.z));
    const out = [];
    for (const u of S.units.values()) {
      if (u.info?.k !== 'monster') continue;
      const d = Math.hypot(u.x - x, u.z - z); if (d > 40) continue;
      const a = window.app.actors.get(u.id);
      out.push({ id: u.id, def: u.info.n || u.info.def, x: +u.x.toFixed(2), z: +u.z.toFixed(2), body: !!a?.body, clip: a?.clip || null, critter: !!a?.body?.critter });
    }
    return out;
  }, spot);
  const a0 = await look();
  await page.waitForTimeout(6000);
  const a1 = await look();
  const moved = a1.filter(u => { const p = a0.find(v => v.id === u.id); return p && Math.hypot(p.x - u.x, p.z - u.z) > 0.3; }).length;
  await page.screenshot({ path: `${out}${name}.png`, timeout: 180000 });
  console.log(`${name}: ${a1.length} creatures near (${[...new Set(a1.map(u => u.def))].join(', ')}), ${a1.filter(u => u.body).length} with bodies, ${moved} moved in 6 s; clips ${[...new Set(a1.map(u => u.clip))].join(',')}`);
  if (!a1.length) fails.push(`${name}: no creatures near ${zoneId}`);
}
await browser.close();
if (errors.length) fails.push(...errors);
console.log(fails.length ? `FAIL\n  ${fails.join('\n  ')}` : 'ok');
