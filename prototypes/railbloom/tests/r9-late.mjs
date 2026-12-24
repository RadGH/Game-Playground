// R9 probe snippet: the late game watched for a long stretch at ×4 — a region made by tools/late-game.mjs (five
// towns, rail between them) loaded at the start of an age, then played on with the page's own speed button while this
// counts what the player is shown: toasts, advisor bubbles, windows that open by themselves, the guide line, frame
// times, money, people, research — and takes pictures on the way. Not pass / fail: the notes and pictures are read.
//   node tools/late-game.mjs 3 12 --save shots/r9/save-late        (once: writes the saves)
//   R9_MIN=12 R9_TAG=a1 node prototypes/railbloom/tests/r7-probe.mjs prototypes/railbloom/tests/r9-late.mjs --save ../r9/save-late-a1.json [--phone]
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync, mkdirSync } from 'node:fs';
const MIN = +(process.env.R9_MIN || 10), TAG = process.env.R9_TAG || 'a1';
export default async (page, h) => {
  const view = h.phone ? 'phone' : 'desktop';
  const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r9', `late-${TAG}-${view}`); mkdirSync(OUT, { recursive: true });
  let n = 0; const shot = async name => { n++; await page.screenshot({ path: join(OUT, `${String(n).padStart(2, '0')}-${name}.png`) }); };
  const tap = async sel => { const l = page.locator(sel).first(); const b = await l.boundingBox().catch(() => null); if (!b) return false; if (h.phone) { await h.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2, id: 1 }] }); await h.wait(60); await h.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); } else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await h.wait(350); return true; };
  const closeAll = async () => { for (let i = 0; i < 4 && await page.locator('.uk-shade, .wn-modal, .gdlg').count(); i++) { await page.keyboard.press('Escape'); await h.wait(250); } };
  // ---- what the player is shown, counted in the page
  await h.ev(() => {
    const a = window.gameEye.app, R = window.__r9 = { toasts: [], bubbles: [], wins: [], events: {}, frames: [], t0: performance.now() };
    a.settings.daynight = 'cycle';
    new MutationObserver(list => { for (const m of list) for (const el of m.addedNodes) {
      if (el.nodeType !== 1) continue;
      const cls = String(el.className || '');
      if (/toast/i.test(cls)) R.toasts.push([Math.round((performance.now() - R.t0) / 1000), el.textContent.trim().slice(0, 120)]);
      else if (/rb-bubble/.test(cls)) R.bubbles.push([Math.round((performance.now() - R.t0) / 1000), el.textContent.trim().slice(0, 140)]);
      else if (/uk-shade|uk-win|rb-card/.test(cls)) R.wins.push([Math.round((performance.now() - R.t0) / 1000), (el.querySelector('h2, h3, .uk-title, [class*=title]')?.textContent || el.textContent).trim().slice(0, 80)]);
    } }).observe(document.body, { childList: true, subtree: true });
    a.mirror.on('event', e => { R.events[e.kind] = (R.events[e.kind] || 0) + 1; });
    let last = performance.now(); const f = () => { const t = performance.now(); R.frames.push(t - last); last = t; requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
  const sample = () => h.ev(() => {
    const a = window.gameEye.app, M = a.mirror, R = window.__r9;
    const fr = R.frames.splice(0).sort((x, y) => x - y), q = p => fr.length ? Math.round(fr[Math.floor((fr.length - 1) * p)] * 10) / 10 : 0;
    const year = 2026 + Math.floor(M.day / 360);
    return { sec: Math.round((performance.now() - R.t0) / 1000), year, month: Math.floor(M.day % 360 / 30) + 1, age: M.age, towns: M.towns.map(t => [t.name, t.pop, t.reach, t.demand, t.unpowered, t.dry]), pop: M.towns.reduce((s, t) => s + t.pop, 0), money: Math.round(M.money(a.pid)), net: Math.round(M.budget?.[a.pid]?.net || 0), research: M.research, perMonth: M.researchMonth,
      guide: document.querySelector('[data-guide]:not([hidden])')?.textContent.trim() || '', when: document.querySelector('[data-when]')?.textContent || '', top: document.querySelector('[data-top]')?.innerText.replace(/\n+/g, ' | ').slice(0, 160),
      frame: { n: fr.length, med: q(0.5), p95: q(0.95), max: q(1) }, toasts: R.toasts.length, bubbles: R.bubbles.length, wins: R.wins.length, events: { ...R.events }, blds: Object.keys(M.buildings || {}).length, cars: a.traffic?.count, feed: M.feed?.length, badge: [document.querySelector('[data-badge-council]')?.textContent, document.querySelector('[data-badge-feed]')?.textContent],
      draws: a.view.renderer?.info?.render?.calls, tris: a.view.renderer?.info?.render?.triangles };
  });
  const big = () => h.ev(() => { const t = [...window.gameEye.app.mirror.towns].sort((a, b) => b.pop - a.pop)[0]; return [t.hall[0], t.hall[1], t.name]; });
  const log = [];
  // ---- first look: the region and every window, as loaded
  await h.ev(() => { const a = window.gameEye.app; a.setSpeed(0); a.view.flyTo(128, 128, 300); }); await h.wait(1500); await shot('region');
  const [bx, bz] = await big();
  await h.look(bx, bz, 70); await h.wait(800); await shot('big-town'); await h.look(bx, bz, 26); await h.wait(1200); await shot('big-town-close');
  for (const act of ['town', 'budget', 'ages', 'council', 'feed', 'views']) { await h.ev(k => window.gameEye.app.act(k), act); await h.wait(700); await shot('win-' + act); await closeAll(); }
  await h.ev(() => { const a = window.gameEye.app; a.hud.setGroup('rail'); a.rail.opt('lines'); }); await h.wait(700); await shot('win-lines'); await closeAll();
  for (const g of ['utility', 'services', 'rail']) { await h.ev(k => window.gameEye.app.hud.setGroup(k), g); await h.wait(500); await shot('tool-' + g); }
  await h.ev(() => window.gameEye.app.hud.setGroup(null));
  log.push({ at: 'start', ...(await sample()) });
  console.log('start', JSON.stringify(log[0]).slice(0, 900));
  // ---- play on at ×4 with the page's own button
  await tap('[data-speed-v="4"]');
  const t0 = Date.now(); let k = 0, lastAge = log[0].age, lastWins = 0;
  while (Date.now() - t0 < MIN * 60000) {
    await h.wait(20000); k++;
    const s = await sample(); log.push(s);
    console.log(`${String(s.sec).padStart(4)}s ${s.year}-${String(s.month).padStart(2, '0')} age ${s.age} pop ${s.pop} money ${s.money} net ${s.net} res ${s.research}(+${s.perMonth}) frame ${s.frame.med}/${s.frame.p95}/${s.frame.max} ms draws ${s.draws} toasts ${s.toasts} bubbles ${s.bubbles} wins ${s.wins} cars ${s.cars} | ${s.guide.slice(0, 70)}`);
    if (s.age !== lastAge) { lastAge = s.age; await h.wait(1500); await shot(`age-${s.age}-begins`); const [x, z] = await big(); await h.look(x, z, 60); await h.wait(6000); await shot(`age-${s.age}-town`); }
    if (s.wins > lastWins) { await shot(`window-by-itself-${s.sec}s`); lastWins = s.wins; if (await page.locator('.uk-shade').count()) await closeAll(); }
    if (k % 3 === 0) {
      const [x, z] = await big();
      const v = (k / 3) % 4;
      if (v === 0) { await h.ev(() => window.gameEye.app.view.flyTo(128, 128, 300)); await h.wait(1200); await shot(`t${s.sec}-region`); }
      else if (v === 1) { await h.look(x, z, 70); await h.wait(1200); await shot(`t${s.sec}-town`); }
      else if (v === 2) { await h.look(x, z, 24); await h.wait(1500); await shot(`t${s.sec}-street`); }
      else { await tap('[data-guide]:not([hidden])'); await h.wait(900); await shot(`t${s.sec}-after-guide-tap`); await closeAll(); await h.ev(() => window.gameEye.app.hud.setGroup(null)); }
    }
  }
  // ---- the end: the same windows again
  await h.ev(() => window.gameEye.app.setSpeed(0));
  for (const act of ['town', 'budget', 'ages', 'council', 'feed']) { await h.ev(k => window.gameEye.app.act(k), act); await h.wait(700); await shot('end-' + act); await closeAll(); }
  const R = await h.ev(() => { const R = window.__r9; return { toasts: R.toasts, bubbles: R.bubbles, wins: R.wins, events: R.events }; });
  writeFileSync(join(OUT, 'notes.json'), JSON.stringify({ view, tag: TAG, minutes: MIN, log, ...R }, null, 1));
  const kinds = {}; for (const [, t] of R.toasts) { const key = t.replace(/[\d,₡]+/g, '#').replace(/ in .*/, ' in …').slice(0, 50); kinds[key] = (kinds[key] || 0) + 1; }
  console.log('toasts by kind', JSON.stringify(Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 25)));
  console.log('bubbles', R.bubbles.length, JSON.stringify(R.bubbles.slice(0, 12)));
  console.log('windows by themselves', JSON.stringify(R.wins.slice(0, 20)));
  console.log('events', JSON.stringify(R.events));
};
