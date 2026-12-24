// R10 probe snippet: the late-game changes in the page, on a region saved BEFORE R10 (so it is the old-save check too):
// the Power and Services rows (Water Works, Fire Headquarters, a retired Coal Plant greyed with its reason), the
// budget's City services line, Harold and June, the guide's fire line, the two new models, the age card, and on a
// phone the advisor's bubble against the Land view's map key.
//   node prototypes/railbloom/tests/r7-probe.mjs prototypes/railbloom/tests/r10-look.mjs --save ../r9/save-late-a2.json [--phone]
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r10');
export default async (page, h) => {
  const tag = h.phone ? 'phone' : 'desktop';
  const shot = n => page.screenshot({ path: join(OUT, `look-${tag}-${n}.png`) });
  const guide = () => h.ev(() => document.querySelector('[data-guide]:not([hidden])')?.textContent.trim() || '');
  const win = () => h.ev(() => document.querySelector('.uk-win')?.innerText.replace(/\n+/g, ' | ').slice(0, 1400) || 'NO WINDOW');
  const small = () => h.ev(() => [...document.querySelectorAll('.uk-win *, [data-opts] *, [data-guide] *')].filter(e => e.children.length === 0 && e.textContent.trim() && e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.textContent.trim().slice(0, 30)));
  await h.ev(() => { try { localStorage.setItem('railbloom.guide.drive', '1'); } catch { /* */ } const a = window.gameEye.app; a.setSpeed(0); });
  const month = () => h.ev(() => { const a = window.gameEye.app; return a.host.step(30 - (a.mirror.day % 30)); });      // to the next payday (the month's numbers are sent on that day)
  await month(); await h.wait(1500);
  console.log('age', await h.ev(() => window.gameEye.app.mirror.age), '| budget', JSON.stringify(await h.ev(() => window.gameEye.app.mirror.budget)));
  console.log('fire', JSON.stringify(await h.ev(() => window.gameEye.app.mirror.towns.map(t => [t.name, t.pop, t.fire]))));
  console.log('guide:', await guide()); await shot('1-guide');

  // ---- the tool rows
  await h.ev(() => window.gameEye.app.hud.setGroup('utility')); await h.wait(500);
  console.log('power row:', JSON.stringify(await h.ev(() => [...document.querySelectorAll('[data-opt^="b:"]')].map(b => `${b.classList.contains('locked') ? '[grey] ' : ''}${b.innerText.replace(/\n+/g, ' / ')}`))));
  await shot('2-power-row');
  await h.ev(() => { const o = document.querySelector('[data-opts]'); o.scrollLeft = o.scrollWidth; }); await h.wait(300); await shot('2b-power-row-end');
  await h.ev(() => document.querySelector('[data-opt="b:power_coal"]').click()); await h.wait(400);
  console.log('tap on the Coal Plant → tool', await h.ev(() => JSON.stringify(window.gameEye.app.tools.tool)), '| toast:', await h.ev(() => [...document.querySelectorAll('[class*=toast]')].map(e => e.textContent.trim()).filter(Boolean).slice(-1)[0] || 'none'));
  await shot('2c-coal-tapped');
  await h.ev(() => { const a = window.gameEye.app; a.hud.setGroup(null); a.hud.setGroup('services'); }); await h.wait(500);
  console.log('services row:', JSON.stringify(await h.ev(() => [...document.querySelectorAll('[data-opt^="b:"]')].map(b => `${b.classList.contains('locked') ? '[grey] ' : ''}${b.innerText.replace(/\n+/g, ' / ')}`))));
  await shot('3-services-row');
  console.log('small text in rows:', JSON.stringify(await small()));
  await h.ev(() => window.gameEye.app.hud.setGroup(null));

  // ---- money: the budget, Harold; fire: June
  await h.ev(() => window.gameEye.app.act('budget')); await h.wait(600); console.log('budget:', await win()); await shot('4-budget'); await page.keyboard.press('Escape'); await h.wait(300);
  for (const id of ['harold', 'june', 'rosa']) { await h.ev((id) => window.gameEye.app.council.open(id), id); await h.wait(600); console.log(id + ':', await win()); console.log('  small:', JSON.stringify(await small())); await shot('5-' + id); await page.keyboard.press('Escape'); await h.wait(300); await page.keyboard.press('Escape'); await h.wait(200); }

  // ---- the two new buildings, placed by the sim's own command on the biggest town's land (the mirror runs the same check)
  const spots = await h.ev(async () => {
    const { placeCheck } = await import(new URL('js/sim/build.js', location.href).href);
    const a = window.gameEye.app, M = a.mirror, out = {};
    for (const id of ['water_works', 'fire_hq']) for (const t of M.towns.slice().sort((p, q) => q.reach - p.reach)) {
      if (out[id]) break;
      for (const pi of t.parcels) { if (out[id]) break; const px = (pi % 8) * 32, pz = Math.floor(pi / 8) * 32; for (let z = pz; z < pz + 29 && !out[id]; z++) for (let x = px; x < px + 29 && !out[id]; x++) { const r = placeCheck(M, a.pid, { id, x, z, rot: 0 }); if (r.ok) out[id] = { x, z, town: t.name }; else (out['why ' + id] ||= {})[r.why] = 1; } }
    }
    for (const id of ['water_works', 'fire_hq']) if (out[id]) out[id].r = await a.host.command({ type: 'place', id, x: out[id].x, z: out[id].z, rot: 0 });
    return out;
  });
  console.log('placed', JSON.stringify(spots));
  await h.ev(() => window.gameEye.app.host.step(12)); await h.wait(1200);
  for (const id of ['water_works', 'fire_hq']) if (spots[id]?.r?.ok) {
    await h.look(spots[id].x + 1, spots[id].z + 1, 7); await h.wait(2500); await shot(`6-${id}-close`);
    await h.look(spots[id].x + 1, spots[id].z + 1, 120); await h.wait(1500); await shot(`6-${id}-far`);
    // its card
    const s = await h.scr(spots[id].x + 1, spots[id].z + 1);
    await h.look(spots[id].x + 1, spots[id].z + 1, 30); await h.wait(800);
    const s2 = await h.scr(spots[id].x + 1, spots[id].z + 1);
    if (h.phone) await page.touchscreen.tap(s2[0], s2[1]); else await page.mouse.click(s2[0], s2[1]);
    await h.wait(700); console.log(id, 'card:', await win()); await shot(`6-${id}-card`); await page.keyboard.press('Escape'); await h.wait(300);
  }
  await month(); await h.wait(1200);
  console.log('a month on — fire', JSON.stringify(await h.ev(() => window.gameEye.app.mirror.towns.map(t => [t.name, t.fire?.open, t.fire?.all]))), '| water', JSON.stringify(await h.ev(() => window.gameEye.app.mirror.grids.map(g => [Math.round(g.water.use), Math.round(g.water.supply)]))));
  console.log('guide now:', await guide());
  // the fire line itself (whatever else the guide is busy with): the words, and the fire view with the spot
  const ft = await h.ev(async () => { const { fireText } = await import(new URL('js/ui/short.js', location.href).href); const a = window.gameEye.app; return a.mirror.towns.map(t => fireText(t, a.D, 3)).filter(Boolean).map(f => ({ text: f.text, at: f.at })); });
  console.log('fire lines:', JSON.stringify(ft));
  if (ft[0]?.at) { await h.ev(() => window.gameEye.app.setView('fire')); await h.look(ft[0].at[0], ft[0].at[1], 150); await h.wait(1500); await shot('7-fire-view'); await h.ev(() => window.gameEye.app.setView('none')); }

  // ---- the age cards (what the Smart Age opens now; what the Green Age retires and costs)
  for (const age of [1, 2]) { await h.ev((age) => window.gameEye.app.ageCard({ kind: 'age', age, by: 'research' }), age); await h.wait(700); console.log(`age card ${age}:`, await win()); console.log('  small:', JSON.stringify(await small())); await shot(`8-age-card-${age}`); await page.keyboard.press('Escape'); await h.wait(400); }

  // ---- the advisor's bubble against the Land view's key: key first, then bubble first
  const over = () => h.ev(() => { const b = document.querySelector('.rb-bubble')?.getBoundingClientRect(), k = document.querySelector('[data-key]').getBoundingClientRect(), g = document.querySelector('[data-guide]:not([hidden])')?.getBoundingClientRect(); if (!b) return 'no bubble'; const hit = (r) => !!r && b.left < r.right && b.right > r.left && b.top < r.bottom && b.bottom > r.top; return { overKey: hit(k), overGuide: hit(g), bubble: [Math.round(b.top), Math.round(b.bottom)], key: [Math.round(k.top), Math.round(k.bottom)], guideTop: g ? Math.round(g.top) : null }; });
  const say = () => h.ev(() => { const a = window.gameEye.app; a.council.say(a.advisors.list[0], 'Dry taps in Ironpoint: demand is 188% of what we make.'); });
  await h.ev(() => { const a = window.gameEye.app; a.settings.landKey = true; a.view.flyTo(128, 128, 330); a.hud.setGroup('land'); }); await h.wait(1200);
  await say(); await h.wait(400); console.log('key open, then a bubble:', JSON.stringify(await over())); await shot('9-key-then-bubble');
  await h.ev(() => { document.querySelector('.rb-bubble')?.remove(); window.gameEye.app.hud.setGroup(null); }); await h.wait(300);
  await say(); await h.wait(300); await shot('9b-bubble-alone');
  await h.ev(() => window.gameEye.app.hud.setGroup('land')); await h.wait(600); console.log('a bubble, then the key opens:', JSON.stringify(await over())); await shot('9c-bubble-then-key');
  // a short phone (390 × 664): no room under the key
  if (h.phone) { await page.setViewportSize({ width: 390, height: 664 }); await h.wait(800); await say(); await h.wait(400); console.log('short phone:', JSON.stringify(await over())); await shot('9d-short-phone'); }
  await h.ev(() => { document.querySelector('.rb-bubble')?.remove(); window.gameEye.app.hud.setGroup(null); });
};
