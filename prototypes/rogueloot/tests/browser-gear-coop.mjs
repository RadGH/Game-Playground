// Live report #4, co-op half: another player sees your weapon, and sees it change when you swap. Two browsers on the
// DEV room server (8581): a fighter hosts, a rogue (dagger, bow in the second set) joins; the host's screen must show
// the rogue's dagger on the right grip, then the bow after the rogue presses X.
// node prototypes/rogueloot/tests/browser-gear-coop.mjs <shotDir>
import { chromium } from 'playwright';
const [SP] = process.argv.slice(2);
const BASE = process.env.RL_BASE || 'http://localhost:8581';
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
const check = (ok, what) => { console.log((ok ? 'ok   ' : 'FAIL ') + what); if (!ok) failed++; };
async function hero(cls, name, extra = null) {
  const ctx = await b.newContext({ viewport: { width: 1000, height: 640 } });
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message));
  await p.goto(BASE + '/prototypes/rogueloot/');
  await p.waitForSelector('.create .nm'); await p.fill('.create .nm', name); await p.click(`[data-class="${cls}"]`); await p.click('[data-make]'); await p.waitForSelector('.hero.on');
  if (extra) {
    await p.evaluate(async extra => {
      const { itemData, makeItem } = await import('./js/rules/items.js');
      const rd = f => fetch('data/' + f).then(r => r.json());
      const D = itemData({ bases: await rd('item-bases.json'), affixes: await rd('affixes.json'), rarity: await rd('rarity.json'), uniques: await rd('uniques.json'), legendaries: await rd('legendaries.json') });
      const k = 'rogueloot.heroes.v1', d = JSON.parse(localStorage.getItem(k));
      for (const [slot, base] of Object.entries(extra)) d.list[0].equip[slot] = makeItem(D, Math.random, 12, { base, rarity: 'normal' });
      localStorage.setItem(k, JSON.stringify(d));
    }, extra);
    await p.reload(); await p.waitForSelector('.hero.on');
  }
  return p;
}
const host = await hero('fighter', 'Hosta');
await host.click('#host');
await host.waitForFunction(() => gameEye.state().code && gameEye.state().me?.bodyReady, null, { timeout: 40000 });
const code = await host.evaluate(() => gameEye.state().code);
const guest = await hero('rogue', 'Guesto', { weapon2: 'hunting_bow' });
await guest.fill('#code', code); await guest.click('#join');
await guest.waitForFunction(() => gameEye.state().me?.bodyReady, null, { timeout: 40000 });
const gid = await guest.evaluate(() => { const s = gameEye.state(); return s.players.find(p => Math.abs(p.x - s.me.x) < 0.01 && Math.abs(p.z - s.me.z) < 0.01)?.id; });
const seen = () => host.evaluate(id => gameEye.heroBody(id), gid);
await host.waitForFunction(id => { const h = gameEye.heroBody(id); return h && h.gear === h.wanted && h.gripR > 0; }, gid, { timeout: 40000 }).catch(() => {});
let h = await seen();
check(!!h && h.hold.right === 'dagger' && h.gripR > 20, `host sees the guest's dagger (${h?.hold.right}, ${h?.gripR} vertices)`);
await guest.bringToFront();
for (const m of await guest.$$('.modal.welcome [data-close]')) await m.click();
await guest.waitForTimeout(300); await guest.keyboard.press('KeyX');
await host.waitForFunction(id => gameEye.heroBody(id)?.hold.left === 'bow', gid, { timeout: 30000 }).catch(() => {});
h = await seen();
console.log('guest own body', JSON.stringify(await guest.evaluate(() => gameEye.heroBody())), 'host sees', JSON.stringify(h));
check(h?.hold.left === 'bow', `host sees the guest swap to the bow (${h?.hold.left})`);
await host.bringToFront();
for (const m of await host.$$('.modal.welcome [data-close]')) await m.click();
await host.waitForTimeout(800);
await host.screenshot({ path: `${SP}/coop-host-view.png` });
const g = await host.evaluate(id => gameEye.screenOf(id), gid);
if (g) await host.screenshot({ path: `${SP}/coop-guest-closeup.png`, clip: { x: Math.max(0, g.x - 140), y: Math.max(0, g.y - 200), width: 280, height: 280 } });
check(!host.errs.length && !guest.errs.length, `no page errors (${[...host.errs, ...guest.errs].slice(0, 2).join(' | ')})`);
await b.close();
console.log(failed ? `${failed} FAILED` : 'all passed');
process.exit(failed ? 1 : 0);
