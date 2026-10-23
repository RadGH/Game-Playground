// Close-ups of one fighter's poses (standing, arms up, punching, dazed, knocked down) for reading by eye.
//   node prototypes/knockabout/tests/look-pose.mjs <baseUrl> <outDir>
import { chromium } from 'playwright';
const [base = 'http://127.0.0.1:8474', out = '/tmp/ka-pose'] = process.argv.slice(2);
const fs = await import('node:fs'); fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
page.on('pageerror', e => console.log('pageerror', e.message));
await page.goto(base + '/prototypes/knockabout/index.html?screen=lobby');
await page.waitForFunction(() => window.knockabout?.screen === 'lobby');
await page.keyboard.press('Space'); await page.waitForTimeout(300);
await page.click('[data-addcpu="1"]');
await page.click('[data-level="1"]'); await page.click('[data-level="1"]');   // easy
await page.click('[data-next]'); await page.waitForTimeout(600);
await page.click('[data-arena="the-ring"]'); await page.click('[data-fight]');
await page.waitForFunction(() => window.knockabout?.session?.frame().b.phase === 'fight', null, { timeout: 60000 });
await page.evaluate(() => { const S = window.knockabout; S.view.frameAll = false;
  // a camera in front of Pip at chest height, re-aimed every frame
  const aim = () => { const f = S.session?.frame().b.fighters.find(x => x.pid === 1); if (f) { const a = f.face, x = f.torso[0], z = f.torso[2]; S.view.lookAt([x + Math.sin(a) * 3.2 + Math.cos(a) * 1.2, 1.5, z + Math.cos(a) * 3.2 - Math.sin(a) * 1.2], [x, 0.9, z], { instant: true }); } requestAnimationFrame(aim); }; aim(); });
const shot = async n => { await page.waitForTimeout(700); await page.screenshot({ path: `${out}/pose-${n}.png` }); };
await shot('1-stand');
await page.keyboard.down('KeyZ'); await page.keyboard.down('KeyC'); await shot('2-arms-up');
fs.writeFileSync(`${out}/pose-up.json`, await page.evaluate(() => { const S = window.knockabout, f = S.session.frame().b.fighters.find(x => x.pid === 1), P = S.view.puppets.get(1), b = P.body.parts, w = n => b[n].getWorldPosition(new b[n].position.constructor()).toArray().map(v => +v.toFixed(2));
  return JSON.stringify({ hands: f.hands, head: f.head, torso: f.torso.slice(0, 3), raise: f.raise, armR: w('armR'), elbowR: w('elbowR'), handR: w('handR'), armL: w('armL'), handL: w('handL'), headBone: w('head') }); })); await page.keyboard.up('KeyZ'); await page.keyboard.up('KeyC');
await page.keyboard.down('KeyQ'); await shot('3-reach-left'); await page.keyboard.up('KeyQ');
await page.keyboard.down('KeyE'); await page.waitForTimeout(100); await page.keyboard.up('KeyE'); await page.waitForTimeout(60); await page.screenshot({ path: `${out}/pose-4-punch.png` });
await page.keyboard.down('KeyD'); await shot('5-walk'); await page.keyboard.up('KeyD');
await page.evaluate(() => { const m = window.knockabout.session.match, f = m.fighters.find(x => x.pid === 1); f.addDaze(2); f.addDaze(2); });
await shot('6-dazed');
await page.evaluate(() => { const m = window.knockabout.session.match, f = m.fighters.find(x => x.pid === 1); f.knockDown(4, true, 2); });
await page.waitForTimeout(500); await shot('7-down');
const snap = await page.evaluate(() => JSON.stringify(window.knockabout.session.frame().b.fighters.find(f => f.pid === 1)));
fs.writeFileSync(`${out}/pose-down.json`, snap);
await browser.close();
