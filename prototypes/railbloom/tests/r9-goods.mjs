// R9 probe snippet: the goods forecast BEFORE you build — on the first depot's ghost, the second depot's ghost, the new-line bar and the line's first month (r8-goods with the forecast read at each step).
// (R7 only saw a depot pair in one town). Run: node prototypes/railbloom/tests/r7-probe.mjs prototypes/railbloom/tests/r9-goods.mjs [--phone]
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r9');
export default async (page, h) => {
  const tag = h.phone ? 'phone' : 'desktop';
  const shot = n => page.screenshot({ path: join(OUT, `goods-${tag}-${n}.png`) });
  const tapXY = async (x, y) => { if (h.phone) { await h.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y, id: 1 }] }); await h.wait(60); await h.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else { await page.mouse.move(x, y); await h.wait(60); await page.mouse.down(); await h.wait(40); await page.mouse.up(); } await h.wait(300); };
  const tap = async sel => { const l = page.locator(sel).first(); await l.scrollIntoViewIfNeeded().catch(() => {}); const b = await l.boundingBox(); if (!b) { console.log('MISSING', sel); return false; } await tapXY(b.x + b.width / 2, b.y + b.height / 2); return true; };
  const confirm = async () => { if (h.phone) { await tap('[data-confirm]:not([hidden]) [data-c=yes]'); } await h.wait(500); };
  const status = () => h.ev(() => document.querySelector('[data-status]:not([hidden])')?.textContent || '');
  // the track: laid by command between the two towns (the drag was R7's check), with money for the round
  const laid = await h.ev(async () => {
    const a = window.gameEye.app, M = a.mirror; a.speedWas = a.speed; a.setSpeed(0);
    await a.host.cheat?.({ money: 600000 });
    const [A, B] = M.towns, ax = A.hall[0], az = A.hall[1], bx = B.hall[0], bz = B.hall[1], L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L;
    const { planRail } = await import(new URL('js/sim/rail.js', location.href).href);
    let r = { ok: false, why: 'no line found' };
    // a line a player would draw: beside each town, on open ground at both ends (no tunnel where the depots go)
    find: for (const off of [12, -12, 8, -8, 16, -16, 6, -6]) for (const back of [3, 8, -4, 12]) {
      const from = { x: ax + ux * back - uz * off, z: az + uz * back + ux * off }, to = { x: bx - ux * back - uz * off, z: bz - uz * back + ux * off };
      const p = planRail(M, a.pid, { kind: 'regional', from, to });
      if (!p.ok || p.kinds.slice(0, 14).includes('tunnel') || p.kinds.slice(-14).includes('tunnel') || p.kinds.slice(0, 14).includes('bridge') || p.kinds.slice(-14).includes('bridge')) continue;
      r = await a.host.command({ type: 'rail', kind: 'regional', from, to }); if (r.ok) break find;
    }
    await new Promise(r => setTimeout(r, 600));
    return { r: { ok: r.ok, why: r.why, cost: r.cost }, money: M.money(a.pid), towns: M.towns.map(t => [t.name, t.pop, t.jobsI, t.jobsC, t.spec]) };
  });
  console.log('track', JSON.stringify(laid));
  if (!laid.r.ok) return;
  const pts = await h.ev(async () => { const { graphOf } = await import(new URL('js/sim/rail.js', location.href).href); const e = graphOf(window.gameEye.app.mirror).edges()[0]; return e.pts.map(p => [p.x, p.z]); });
  // Rail → Freight depot → tap the track near each town
  await h.ev(() => window.gameEye.app.hud.setGroup('rail')); await h.wait(400);
  await tap('[data-opt="rail:depot"]');
  const names = [];
  for (const [k0, st] of [[10, 3], [pts.length - 11, -3]]) {
    let ok = false;
    for (let k = k0; k > 0 && k < pts.length && !ok; k += st) {
      await h.look(pts[k][0], pts[k][1], 60);
      const [sx, sy] = await h.scr(pts[k][0], pts[k][1]);
      let hov = ''; if (!h.phone) { await page.mouse.move(sx - 3, sy - 3); await page.mouse.move(sx, sy); await h.wait(250); hov = await status(); }
      const n0 = await h.ev(async () => { const { graphOf } = await import(new URL('js/sim/rail.js', location.href).href); return graphOf(window.gameEye.app.mirror).stations().length; });
      await tapXY(sx, sy);
      const s = hov || await status();
      if (k === k0) { await shot(`1-depot-ghost-${names.length}`); console.log(`status at depot ${names.length + 1}:`, JSON.stringify(s), JSON.stringify(await h.ev(() => { const r = document.querySelector('[data-status]').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom), innerWidth]; }))); }
      await confirm();
      const n1 = await h.ev(async () => { const { graphOf } = await import(new URL('js/sim/rail.js', location.href).href); const g = graphOf(window.gameEye.app.mirror).stations(); return [g.length, g[g.length - 1]?.name, g[g.length - 1]?.kind]; });
      if (n1[0] > n0) { ok = true; names.push(n1); } else { console.log('  no depot at', k, pts[k].map(Math.round), s, '| toast:', await h.ev(() => [...document.querySelectorAll('.uk-toast, .rb-toast, [class*=toast]')].map(e => e.textContent).join(' / '))); await h.ev(() => window.gameEye.app.tools.cancel?.()); }
    }
  }
  console.log('depots', JSON.stringify(names));
  await shot('2-second-depot');
  // New line → tap both depots → Make line
  await tap('[data-opt="rail:line"]');
  const sts = await h.ev(async () => { const { graphOf } = await import(new URL('js/sim/rail.js', location.href).href); return graphOf(window.gameEye.app.mirror).stations().filter(s => s.kind === 'freight').map(s => [s.x, s.z, s.name]); });
  for (const s of sts) { await h.look(s[0], s[1], 60); const [sx, sy] = await h.scr(s[0], s[1]); await tapXY(sx, sy); }
  console.log('line bar:', await status(), '|', await h.ev(() => document.querySelector('[data-confirm]:not([hidden])')?.textContent || ''));
  await shot('3-line-bar');
  console.log('line bar box', JSON.stringify(await h.ev(() => { const r = document.querySelector('[data-confirm]').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), innerWidth]; })));
  await tap('[data-confirm] [data-l=yes]'); await h.wait(600);
  // two months on; what the game shows
  await h.ev(async () => { const a = window.gameEye.app; a.hud.setGroup(null); for (let k = 0; k < 3; k++) await a.host.step(30); }); await h.wait(1200);
  const out = await h.ev(() => { const M = window.gameEye.app.mirror; return { lines: M.lines.map(L => ({ name: L.name, kind: L.kind, goods: L.goods, riders: L.riders, cap: L.capacity, crowd: L.crowd, income: L.income, upkeep: L.upkeep, trains: L.trains })), towns: M.towns.map(t => [t.name, t.goods, t.demand, t.links.map(l => l.mode)]), serves: Object.values(M.stationMeta || {}).map(s => s.serves) }; });
  console.log(JSON.stringify(out));
  await h.look((sts[0][0] + sts[1][0]) / 2, (sts[0][1] + sts[1][1]) / 2, 110); await shot('4-running');
  await h.look(sts[0][0], sts[0][1], 28); await h.wait(600); await shot('5-depot-close');
  await h.ev(() => { const a = window.gameEye.app; a.hud.setGroup('rail'); a.rail.opt('lines'); }); await h.wait(700); await shot('6-lines-window');
  await page.keyboard.press('Escape'); await h.wait(300);
  await h.ev(() => { const a = window.gameEye.app; a.hud.setGroup(null); a.act('town'); }); await h.wait(700); await shot('7-town-card');
  await page.keyboard.press('Escape');
};
