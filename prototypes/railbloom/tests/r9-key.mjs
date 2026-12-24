// R9 probe snippet: the Land view's map key (open, folded), a land tile's card, and an empty town's streets (no cars).
// Run: node prototypes/railbloom/tests/r7-probe.mjs prototypes/railbloom/tests/r9-key.mjs [--phone]
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r9');
export default async (page, h) => {
  const tag = h.phone ? 'phone' : 'desktop';
  const shot = n => page.screenshot({ path: join(OUT, `key-${tag}-${n}.png`) });
  await h.ev(() => { const a = window.gameEye.app; a.setSpeed(0); a.settings.landKey = true; a.view.flyTo(128, 128, 330); a.hud.setGroup('land'); }); await h.wait(1500);
  await shot('1-open');
  // an advisor speaks while the key is open: the bubble must not lie over it
  console.log('bubble over key:', await h.ev(() => { const a = window.gameEye.app; a.council.say(a.advisors.list[0], 'Dry taps in Ironpoint: demand is 188% of what we make.'); const b = document.querySelector('.rb-bubble')?.getBoundingClientRect(), k = document.querySelector('[data-key]').getBoundingClientRect(); return b ? b.left < k.right && b.top < k.bottom && b.bottom > k.top : 'no bubble'; }));
  await shot('1b-bubble');
  console.log('key', JSON.stringify(await h.ev(() => { const k = document.querySelector('[data-key]'), r = k.getBoundingClientRect(); const small = [...k.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).length; return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], w: innerWidth, h: innerHeight, small, text: k.innerText.replace(/\n+/g, ' | ').slice(0, 600), dockTop: Math.round(document.querySelector('[data-dock]').getBoundingClientRect().top) }; })));
  await page.locator('[data-keytoggle]').first().click(); await h.wait(300); await shot('2-folded');
  await page.locator('[data-keytoggle]').first().click(); await h.wait(300);
  // a beach or harbour tile's card
  const pi = await h.ev(() => { const M = window.gameEye.app.mirror; const p = M.world.parcels.find(p => p.priceX > 1 && M.parcels[p.id].owner == null) || M.world.parcels.find(p => p.priceX < 1); window.gameEye.app.openParcel(p.id); return [p.id, p.trait, p.priceX]; });
  console.log('tile', JSON.stringify(pi)); await h.wait(500); await shot('3-tile-card');
  await page.keyboard.press('Escape'); await h.wait(200);
  await h.ev(() => window.gameEye.app.hud.setGroup(null));
  // traffic: the lived-in town against a stretch of new street on empty land
  const t = await h.ev(() => { const a = window.gameEye.app, t = a.mirror.towns[0]; return [t.hall[0], t.hall[1], t.pop]; });
  await h.look(t[0], t[1], 55); await h.ev(() => window.gameEye.app.setSpeed(1)); await h.wait(6000);
  console.log('cars in', t[2], 'people town:', await h.ev(() => window.gameEye.app.traffic.count)); await shot('4-cars-town');
};
