// Live report #4 (2026-11-16): "Character does not appear to wear weapons." Browser check on the DEV server: a hero's
// equipped sword is built on the right hand's grip bone, the shield rides the left arm, a weapon swap (X) puts the
// greatsword in both hands live, the character screen's 3D hero wears the same, a mail hood shows, and in a fight the
// hero swings the weapon at the foe. Close-up screenshots of the hero land in <shotDir>.
// node prototypes/rogueloot/tests/browser-gear.mjs <shotDir> [width height mobile]
import { chromium } from 'playwright';
const [SP, W = '1280', H = '720', MOB = ''] = process.argv.slice(2);
const BASE = process.env.RL_BASE || 'http://localhost:8581';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const p = await b.newPage({ viewport: { width: +W, height: +H }, isMobile: !!MOB, hasTouch: !!MOB, deviceScaleFactor: MOB ? 2 : 1 });
const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
let failed = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failed++; };
const body = () => p.evaluate(() => gameEye.heroBody());
const dressed = () => p.waitForFunction(() => { const h = gameEye.heroBody(); return h && h.gear === h.wanted; }, null, { timeout: 30000 });
/** A close-up of the hero (the world camera is far up; crop round the drawn hero). */
async function closeUp(name) {
  const s = await p.evaluate(() => gameEye.heroScreen());
  const half = MOB ? 110 : 150;
  await p.screenshot({ path: `${SP}/${name}.png`, clip: { x: Math.max(0, s.x - half), y: Math.max(0, s.y - half * 1.25), width: half * 2, height: half * 2 } });
}

await p.goto(BASE + '/prototypes/rogueloot/');
await p.waitForSelector('.create .nm'); await p.fill('.create .nm', 'Gear'); await p.click('[data-class="fighter"]'); await p.click('[data-make]'); await p.waitForSelector('.hero.on');
// the saved fighter gets a shield, a mail hood and a second weapon set (a greatsword) before starting
await p.evaluate(async () => {
  const { itemData, makeItem } = await import('./js/rules/items.js');
  const rd = f => fetch('data/' + f).then(r => r.json());
  const D = itemData({ bases: await rd('item-bases.json'), affixes: await rd('affixes.json'), rarity: await rd('rarity.json'), uniques: await rd('uniques.json'), legendaries: await rd('legendaries.json') });
  const k = 'rogueloot.heroes.v1', d = JSON.parse(localStorage.getItem(k)), h = d.list[0];
  h.equip = { ...h.equip, offhand: makeItem(D, Math.random, 12, { base: 'kite_shield', rarity: 'normal' }), head: makeItem(D, Math.random, 12, { base: 'mail_coif', rarity: 'normal' }), weapon2: makeItem(D, Math.random, 12, { base: 'claymore', rarity: 'normal' }) };
  localStorage.setItem(k, JSON.stringify(d));
});
await p.reload(); await p.waitForSelector('.hero.on'); await p.click('#solo');
await p.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 40000 }).catch(async e => { console.log('no hero:', await p.evaluate(() => document.querySelector('#title-msg')?.textContent), errs); throw e; });
await dressed(); await p.waitForTimeout(1200);
for (const m of await p.$$('.modal.welcome [data-close]')) await m.click();
await p.waitForTimeout(600);

let h = await body();
console.log('town:', JSON.stringify(h));
check(h.gripR > 50 && h.hold.right === 'blade', `sword on the right grip bone (${h.gripR} vertices, ${h.hold.right})`);
check(h.gripL + h.elbowL > 20 && h.hold.left === 'shield', `shield on the left arm (${h.gripL + h.elbowL} vertices)`);
await p.screenshot({ path: `${SP}/town-${W}.png` });
await closeUp(`hero-town-sword-${W}`);

// weapon swap (X): the greatsword, both hands, on the same body
const before = h.gripR;
await p.keyboard.press('KeyX');
await p.waitForFunction(() => gameEye.heroBody()?.hold.right === 'heavy', null, { timeout: 20000 }).catch(() => {});
await dressed(); await p.waitForTimeout(500);
h = await body();
check(h.hold.right === 'heavy' && h.hold.twoHand && h.gripR > 50 && h.gripR !== before, `swap puts the greatsword in both hands (${h.gripR} vertices on the grip)`);
check(h.gripL + h.elbowL === 0, 'the shield went with the old set');
await closeUp(`hero-town-greatsword-${W}`);

// the character screen shows the same hero, wearing the same
await p.keyboard.press('KeyC'); await p.waitForSelector('.sheet-panel .doll-figure canvas');
await p.waitForFunction(() => gameEye.sheetPreview().ready, null, { timeout: 30000 });
await p.waitForTimeout(900);
const pv = await p.evaluate(() => gameEye.sheetPreview());
check(pv.held === 'fh_greatsword' && pv.hold?.right === 'heavy', `character screen hero holds the greatsword (${pv.held})`);
await p.screenshot({ path: `${SP}/sheet-${W}.png` });
await p.keyboard.press('KeyX');
await p.waitForFunction(() => gameEye.sheetPreview().ready && gameEye.sheetPreview().held === 'fh_sword', null, { timeout: 20000 }).catch(() => {});
const pv2 = await p.evaluate(() => gameEye.sheetPreview());
check(pv2.held === 'fh_sword' && pv2.offhand === 'fh_kite_shield', `swapping back with the screen open re-dresses it (${pv2.held} + ${pv2.offhand})`);
await p.waitForTimeout(600);
await p.screenshot({ path: `${SP}/sheet-swapped-${W}.png` });
await p.keyboard.press('Escape'); await p.keyboard.press('KeyC').catch(() => {});
await p.waitForTimeout(300);
if (await p.$('.sheet-ui:not([hidden])')) await p.click('.sheet-ui [data-close]');

// a fight: walk at the nearest foe in a meadow and attack; the hero swings the sword at it
await p.goto(BASE + '/prototypes/rogueloot/?zone=proving_meadow');
await p.waitForSelector('.hero.on'); await p.click('#solo');
await p.waitForFunction(() => gameEye.state().foes?.length > 0 && gameEye.state().me?.bodyReady, null, { timeout: 40000 });
await dressed();
const st = () => p.evaluate(() => gameEye.state());
let s = await st();
const near = s.foes.filter(f => f.st !== 'dead').sort((a, c) => Math.hypot(a.x - s.me.x, a.z - s.me.z) - Math.hypot(c.x - s.me.x, c.z - s.me.z))[0];
// walk up with the keyboard (W = screen north = -z), then Tab to target and 1 to attack (tests/browser-fight.mjs)
for (let i = 0, best = Infinity, stuck = 0, side = 0; i < 90; i++) {
  s = await st(); const f = s.foes.find(x => x.id === near.id) || near, dx = f.x - s.me.x, dz = f.z - s.me.z, d = Math.hypot(dx, dz); if (d < 3) break;
  if (d < best - 0.2) { best = d; stuck = 0; } else if (++stuck >= 3) { const k = Math.abs(dx) > Math.abs(dz) ? (side++ % 2 ? 'KeyW' : 'KeyS') : (side++ % 2 ? 'KeyA' : 'KeyD'); await p.keyboard.down(k); await p.waitForTimeout(700); await p.keyboard.up(k); stuck = 0; best = Infinity; continue; }
  const keys = []; if (dz < -1) keys.push('KeyW'); if (dz > 1) keys.push('KeyS'); if (dx < -1) keys.push('KeyA'); if (dx > 1) keys.push('KeyD');
  for (const k of keys) await p.keyboard.down(k); await p.waitForTimeout(250); for (const k of keys) await p.keyboard.up(k);
}
await p.keyboard.press('Tab'); await p.waitForTimeout(150); await p.keyboard.press('Digit1');
let swung = null, shot = false;
for (let i = 0; i < 120 && !shot; i++) {
  await p.waitForTimeout(100);
  h = await body();
  if (h?.anim && !['idle', 'walk', 'cast', ''].includes(h.anim)) { swung = h.anim; if (i > 2) { await p.waitForTimeout(140); await closeUp(`hero-fight-swing-${W}`); shot = true; } }
  if (i % 20 === 19) await p.keyboard.press('Digit1');
}
check(!!swung, `the hero plays a strike in the fight (${swung})`);
await closeUp(`hero-fight-${W}`);
await p.screenshot({ path: `${SP}/fight-${W}.png` });
s = await st();
check(errs.length === 0, `no page errors (${errs.slice(0, 3).join(' | ')})`);
await b.close();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
