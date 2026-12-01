// Quest marks over people's heads (owner #188, 2026-11-29: "show quest icons over the NPC head, instead of prepended in
// front of their name"; #203-#205 2026-12-01: drawn IN the 3D scene so houses and trees hide them, thick bold glyphs;
// #200: the main story's giver on a crimson seal): a fresh hero on Larkford's square; checks no name tag carries a mark,
// a ! stands over a quest giver as a depth-tested sprite, Elder Maren's (the first main quest) is the story seal, and
// photographs it close and from across town (marks show to 60 m, names to 22 m).
//   node prototypes/oathwild/tests/ui/quest-marks.mjs [--phone] [--base http://localhost:8401] [--server ws://localhost:8673/ws]
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401'), server = arg('server', ''), phone = process.argv.includes('--phone'), tag = phone ? 'phone' : 'desktop';
const out = fileURLToPath(new URL('../../../../test-results/oathwild-qmarks/', import.meta.url)); mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } })).newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.goto(`${base}/prototypes/oathwild/?quality=medium${server ? `&server=${encodeURIComponent(server)}` : ''}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 180000 });
const ids = await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Mark Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 14, con: 14, int: 10, wis: 10, cha: 8 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Marks', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
  return { w: w.made, c: c.made };
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 120000 });
const fails = [];
for (const [name, at, yaw, pitch, dist] of [['near', [-262, 8], Math.PI, 0.18, 6], ['far', [-262, 45], Math.PI, 0.12, 6]]) {
  await page.evaluate(([x, z]) => window.app.net.send({ t: 'devTp', x, z }), at);
  await page.waitForTimeout(3500);
  // look round until a quest giver is in view (people move when the town is rebuilt; a fixed yaw went stale 2026-11-29)
  let r = null;
  for (const y of [yaw, 0, Math.PI / 2, -Math.PI / 2]) {
  await page.evaluate(([y, p, d]) => { const c = window.app.play.cam; c.setYaw(y); c.state.pitch = p; c.state.wantDist = d; c.state.dist = d; }, [y, pitch, dist]);
  await page.waitForTimeout(3500);
  r = await page.evaluate(() => {
    const list = window.app.questMarks?.list() || [];
    const group = window.app.view.scene.getObjectByName('quest-marks');
    return {
      marks: list.map(m => `${m.id}:${m.mark}${m.main ? ':main' : ''}`),
      depthTested: !!group && group.children.every(s => s.material.depthTest && !s.material.depthWrite),
      htmlMarks: [...document.querySelectorAll('.hud-plate:not([hidden]) .hud-qmark:not([hidden])')].length,
      prefixed: [...document.querySelectorAll('.hud-plate b')].filter(b => !b.hidden && /^[!?]\s/.test(b.textContent)).map(b => b.textContent),
    };
  });
  if (r.marks.length) break;
  }
  console.log(tag, name, JSON.stringify(r));
  if (r.prefixed.length) fails.push(`${name}: names still start with a mark: ${r.prefixed.join(', ')}`);
  if (!r.marks.length) fails.push(`${name}: no quest mark shown`);
  if (!r.depthTested) fails.push(`${name}: marks must be depth tested (#203)`);
  if (r.htmlMarks) fails.push(`${name}: an HTML mark is still drawn over the world (it shows through walls)`);
  if (name === 'near' && !r.marks.includes('elder_maren:!:main')) fails.push(`${name}: Elder Maren's first main quest should show the story seal (#200): ${r.marks.join(', ')}`);
  await page.screenshot({ path: `${out}${tag}-${name}.png`, timeout: 180000 });
}
await page.evaluate(async ({ w, c }) => { const app = window.app; app.net.send({ t: 'leave' }); await new Promise(r => setTimeout(r, 1500)); await app.net.request({ t: 'worldDel', code: w }, 'worlds').catch(() => {}); await app.net.request({ t: 'charDel', id: c }, 'chars').catch(() => {}); }, ids).catch(() => {});
if (errors.length) fails.push('page errors: ' + errors.join(' | '));
console.log(fails.length ? 'FAIL\n- ' + fails.join('\n- ') : 'ok — pictures in ' + out);
await browser.close();
process.exit(fails.length ? 1 : 0);
