// Far Wilds — the spells' looks in a real page (owner 2026-12-28: "The spells have basically no effects … see our kits
// and games like Oathwild which had effects. Follow that."). The same six moments every time: a fire bolt (Fireball), a
// frost nova (Frost Nova), a lightning chain (Chain Lightning), a holy heal (Heal), a melee strike (the warrior's combo)
// and an Ultimate (Meteor), cast at a training dummy 8 m ahead, photographed in flight and on impact.
//   node prototypes/farwilds/tests/spells-look.mjs [--phone] [--tag before|after] [--looks old]
// Pictures prototypes/farwilds/shots/c2/spells-<tag>-<phone|desktop>[-old]-<spell>-<n>.png + counts of live effect pieces.
// Takes the heavy-job lock (Playwright is hooked: tools/browser-guard.cjs).
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const phone = args.includes('--phone'), tag = opt('tag', 'after'), old = opt('looks', '') === 'old';
const out = 'prototypes/farwilds/shots/c2', dev = phone ? 'phone' : 'desktop';
mkdirSync(out, { recursive: true });
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
const browser = await chromium.launch();
const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 860 } });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.route(/\/api\//, r => r.fulfill({ status: 401, body: '{}' }));
const ev = (f, a) => page.evaluate(f, a), wait = ms => page.waitForTimeout(ms);
const numbers = {};

async function boot(cls) {
  await page.goto(`http://localhost:8401/prototypes/farwilds/?go=play&cls=${cls}&seed=4242&lvl=30${old ? '&looks=old' : ''}`);
  await page.waitForFunction(() => window.gameEye?.state().mode === 'play', null, { timeout: 300000 });
  await wait(2500);
  await ev(() => {
    const A = window.gameEye.app, P = A.play, c = A.char;
    for (const k of ['mage/frost_nova', 'stormcaller/chain_lightning', 'cleric/heal']) c.nodes[k] = 1;
    c.classLevels = { ...(c.classLevels || {}), mage: 30, stormcaller: 30, cleric: 30 };
    A.sky.forceWeather('clear'); A.sky.setHour(17.5);
    const st = P.start, x = st[0] + 420, z = st[1] + 160;
    for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id);
    A.T.maxMonsters = 0;
    P.teleport(x, z); P.hero.facing = 0; P.cam.snap({ x, y: P.heightAt(x, z), z }, Math.PI);
    P.hero.maxHp = P.hero.hp = 99999; P.hero.maxMp = P.hero.mp = 99999;
  });
  await wait(4000);
}
/** A dummy 8 m ahead (and two more round it, so a chain has somewhere to go). */
const dummies = () => ev(() => {
  const A = window.gameEye.app, P = A.play, h = P.hero;
  for (const u of [...P.world.units.values()]) if (u.kind === 'monster') P.world.units.delete(u.id);
  const pack = { id: 'dummy', home: [h.x, h.z + 8], ring: 'greenfold', night: false }, us = [];
  for (const [dx, dz] of [[0, 8], [2.6, 10], [-2.6, 10.5]]) { const s = P.spotNear(h.x + dx, h.z + dz); const u = P.spawnMember({ monster: 'goblin_warrior', level: 30 }, s, pack, null); if (u) { u.maxHp = u.hp = 9e7; u.speed = 0.01; u.swingAt = 1e9; us.push(u); } }
  P.adopt(us, pack.id, pack.home);
  return us.map(u => u.id);
});
const pieces = () => ev(() => { const k = window.gameEye.app.play.fx.kit; let n = 0, lights = 0; k?.root?.traverse?.(o => { if (o.visible && (o.isMesh || o.isPoints || o.isSprite)) n++; if (o.isLight && o.visible && o.intensity > 0) lights++; }); return { visible: n, lights, stats: k?.stats?.() || k?.stats || null }; });
async function moment(name, fire, times = [250, 600, 1100]) {
  await dummies(); await wait(1200);
  await fire();
  let last = 0; const counts = [];
  for (const [i, t] of times.entries()) { await wait(t - last); last = t; counts.push(await pieces()); await page.screenshot({ path: `${out}/spells-${tag}-${dev}${old ? '-old' : ''}-${name}-${i + 1}.png` }); }
  numbers[name] = counts.map(c => ({ visible: c.visible, lights: c.lights }));
  log(name, JSON.stringify(numbers[name]));
  await wait(1500);
}
const cast = spell => ev(s => { const P = window.gameEye.app.play, h = P.hero; P.castNow(s, h.x, h.z + 8); }, spell);

try {
  await boot('mage');
  await moment('fire-bolt', () => cast('fireball'));
  await moment('frost-nova', () => ev(() => { const P = window.gameEye.app.play, h = P.hero; P.teleport(h.x, h.z + 6.5); }).then(() => cast('frost_nova')));
  await ev(() => { const P = window.gameEye.app.play, h = P.hero; P.teleport(h.x, h.z - 6.5); });
  await moment('lightning-chain', () => cast('chain_lightning'));
  await moment('holy-heal', () => ev(() => { const P = window.gameEye.app.play; P.hero.hp = P.hero.maxHp * 0.5; P.castNow('heal', P.hero.x, P.hero.z); }));
  await moment('ultimate-meteor', () => cast('meteor'), [900, 1800, 2800]);
  await boot('warrior');
  await moment('melee-strike', async () => { await ev(() => { const P = window.gameEye.app.play, h = P.hero; P.teleport(h.x, h.z + 6.2); }); for (let k = 0; k < 3; k++) { await ev(() => { const P = window.gameEye.app.play; P.act('attack', 'down'); P.act('attack', 'up'); }); await wait(320); } }, [150, 450, 800]);
} catch (e) { errors.push('TEST ' + (e.stack || e.message).slice(0, 400)); }
writeFileSync(`${out}/spells-${tag}-${dev}${old ? '-old' : ''}.json`, JSON.stringify({ when: new Date().toISOString(), numbers, errors }, null, 1));
log('errors', errors.length, errors.slice(0, 3).join(' | '));
await browser.close();
