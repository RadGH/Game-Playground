// R9 probe snippet: the card a new age opens with, the tool rows after it ("New" first), and the guide line's late
// lines (a short grid with numbers, fire losses, a goal). Run on a late save:
//   node prototypes/railbloom/tests/r7-probe.mjs prototypes/railbloom/tests/r9-age.mjs --save ../r9/save-late-a1.json [--phone]
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r9');
export default async (page, h) => {
  const tag = h.phone ? 'phone' : 'desktop';
  const shot = n => page.screenshot({ path: join(OUT, `age-${tag}-${n}.png`) });
  const guide = () => h.ev(() => document.querySelector('[data-guide]:not([hidden])')?.textContent.trim() || '');
  await h.ev(() => { try { localStorage.setItem('railbloom.guide.drive', '1'); } catch { /* */ } const a = window.gameEye.app; a.setSpeed(0); a.hud.refresh(); });
  await h.wait(800);
  console.log('guide as loaded:', await guide()); await shot('1-guide');
  // tap the guide: where does it take you?
  const b = await page.locator('[data-guide]:not([hidden])').boundingBox();
  if (b) { await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await h.wait(1500); console.log('after the tap: tool', await h.ev(() => JSON.stringify(window.gameEye.app.tools.tool)), '| view', await h.ev(() => window.gameEye.app.viewId)); await shot('2-guide-tapped'); }
  await h.ev(() => { const a = window.gameEye.app; a.hud.setGroup(null); a.setView('none'); });
  // the age the sim reaches next, by running the clock (its own event opens the card)
  const age0 = await h.ev(() => window.gameEye.app.mirror.age);
  for (let k = 0; k < 80 && await h.ev(() => window.gameEye.app.mirror.age) === age0; k++) await h.ev(() => window.gameEye.app.host.step(30));
  await h.wait(1500);
  console.log('age', age0, '→', await h.ev(() => window.gameEye.app.mirror.age), '| card:', await h.ev(() => document.querySelector('.uk-win')?.innerText.replace(/\n+/g, ' | ').slice(0, 900) || 'NO CARD'));
  await shot('3-age-card');
  console.log('card box', JSON.stringify(await h.ev(() => { const w = document.querySelector('.uk-win'); if (!w) return null; const r = w.getBoundingClientRect(), f = w.querySelector('.rb-link-foot')?.getBoundingClientRect(); const small = [...w.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).length; return { box: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], foot: f && Math.round(f.bottom), vh: innerHeight, vw: innerWidth, small, scrollW: document.documentElement.scrollWidth }; })));
  // a row takes you to the tool
  const row = page.locator('[data-age-go^="b:"]').first();
  if (await row.count()) { await row.click(); await h.wait(1200); console.log('row tap → tool', await h.ev(() => JSON.stringify(window.gameEye.app.tools.tool))); await shot('4-row-tool'); }
  await h.ev(() => window.gameEye.app.hud.setGroup(null));
  await h.ev(() => window.gameEye.app.hud.setGroup('rail')); await h.wait(500); await shot('5-rail-row');
  await h.ev(() => window.gameEye.app.hud.setGroup(null));
  // the last age's card
  await h.ev(() => window.gameEye.app.ageCard({ kind: 'age', age: 3, by: 'research' })); await h.wait(700); await shot('6-last-age-card'); await page.keyboard.press('Escape'); await h.wait(300);
  // a year on at ×4 with the page's own clock: what is said
  await h.ev(() => { const R = window.__n = { toasts: [], bubbles: [] }; new MutationObserver(l => { for (const m of l) for (const el of m.addedNodes) { if (el.nodeType !== 1) continue; const c = String(el.className || ''); if (/toast/i.test(c)) R.toasts.push(el.textContent.trim()); else if (/rb-bubble/.test(c)) R.bubbles.push(el.textContent.trim()); } }).observe(document.body, { childList: true, subtree: true }); window.gameEye.app.setSpeed(4); });
  await h.wait(60000);
  await shot('7-a-minute-on');
  console.log('one minute at ×4:', JSON.stringify(await h.ev(() => ({ day: window.gameEye.app.mirror.day, ...window.__n }))).slice(0, 1500));
  console.log('guide now:', await guide());
};
