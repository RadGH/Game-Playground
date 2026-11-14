// Browser fight check: solo hero walks to the nearest pack, fights with auto-attack + skills, and gains experience.
// node prototypes/rogueloot/tests/browser-fight.mjs <shotDir> [width height mobile]
import { chromium } from 'playwright';
const [SP, W = '1280', H = '720', MOB = ''] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: !!MOB, hasTouch: !!MOB });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await p.goto('http://localhost:8581/prototypes/rogueloot/?zone=proving_meadow');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Tester'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on');
await p.click('#solo');
await p.waitForFunction(() => gameEye.state().foes?.length > 0, null, { timeout: 15000 });
const st = () => p.evaluate(() => gameEye.state());
let s = await st();
console.log('foes', s.foes.length, 'me', JSON.stringify(s.me));
// walk toward the nearest foe with the keyboard (W = north = -z)
async function walkTo(x, z) {
  let best = Infinity, stuck = 0, side = 0;
  for (let i = 0; i < 80; i++) {
    s = await st(); const dx = x - s.me.x, dz = z - s.me.z, d = Math.hypot(dx, dz); if (d < (x === 9 ? 2 : 2.5)) break;
    if (d < best - 0.2) { best = d; stuck = 0; } else if (++stuck >= 3) {          // blocked (the waypoint stone): step round it
      const k = Math.abs(dx) > Math.abs(dz) ? (side++ % 2 ? 'KeyW' : 'KeyS') : (side++ % 2 ? 'KeyA' : 'KeyD');
      await p.keyboard.down(k); await p.waitForTimeout(700); await p.keyboard.up(k); stuck = 0; best = Infinity; continue;
    }
    const keys = []; if (dz < -1) keys.push('KeyW'); if (dz > 1) keys.push('KeyS'); if (dx < -1) keys.push('KeyA'); if (dx > 1) keys.push('KeyD');
    for (const k of keys) await p.keyboard.down(k); await p.waitForTimeout(250); for (const k of keys) await p.keyboard.up(k);
  }
}
const near = s.foes.filter(f => f.st !== 'dead').sort((a, b) => Math.hypot(a.x - s.me.x, a.z - s.me.z) - Math.hypot(b.x - s.me.x, b.z - s.me.z))[0];
await walkTo(near.x, near.z);
await p.keyboard.press('Tab'); await p.waitForTimeout(200);
s = await st(); console.log('target', s.target);
await p.keyboard.press('Digit1');
let killed = 0, xp0 = s.hero.xp;
for (let i = 0; i < 90; i++) {
  await p.keyboard.press(i % 3 ? '1' : '3');   // Attack (1), Rend (3: bar slot 2)
  await p.waitForTimeout(500);
  s = await st();
  if (s.me2?.dead) { console.log('died'); break; }
  if (!s.target || !s.foes.find(f => f.id === s.target && f.st !== 'dead')) { killed++; await p.keyboard.press('Tab'); await p.keyboard.press('Digit1'); }
  if (i === 6) await p.screenshot({ path: SP + `/fight-${W}.png` });
  if (s.hero.xp > xp0 && killed >= 2) break;
}
s = await st();
console.log('ground', JSON.stringify(s.ground.slice(0, 4)), 'gold', s.gold);
// open the chest north-east of the start: walk next to it and press Space
await walkTo(9, -4); s = await st(); console.log('near chest at', JSON.stringify(s.me));
for (let i = 0; i < 6; i++) { await p.keyboard.press('Space'); await p.waitForTimeout(700); }
s = await st(); console.log('chests', JSON.stringify(s.chests), 'ground now', s.ground.length);
await p.screenshot({ path: SP + `/loot-${W}.png` });
console.log('xp', xp0, '->', s.hero.xp, 'level', s.hero.level, 'hp', JSON.stringify(s.me2), 'killed', killed);
await p.screenshot({ path: SP + `/fight-end-${W}.png` });
console.log('errors', errs.length, errs.slice(0, 5));
await b.close();
