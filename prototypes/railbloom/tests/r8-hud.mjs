// R8 probe snippet: the HUD's labelled demand bars (and whatever else is asked for by name on the command line).
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r8');
export default async (page, h) => {
  const tag = h.phone ? 'phone' : 'desktop';
  await h.wait(800);
  const sizes = await h.ev(() => [...document.querySelectorAll('.rb-rci-col small')].map(e => [e.textContent, parseFloat(getComputedStyle(e).fontSize), Math.round(e.getBoundingClientRect().width)]));
  const sub = await h.ev(() => { const r = document.querySelector('[data-sub]').getBoundingClientRect(), side = document.querySelector('[data-side]').getBoundingClientRect(); return { subBottom: Math.round(r.bottom), subRight: Math.round(Math.max(...[...document.querySelectorAll('[data-sub] > :not([hidden])')].map(e => e.getBoundingClientRect().right))), sideLeft: Math.round(side.left), w: innerWidth }; });
  console.log('labels', JSON.stringify(sizes), JSON.stringify(sub));
  await page.screenshot({ path: join(OUT, `hud-${tag}.png`) });
  await more(page, h, OUT, tag);
};
export const more = async (page, h, OUT, tag) => {
  const st = await h.ev(() => { const a = window.gameEye.app, M = a.mirror; return { grids: M.grids.length, rate: M.researchMonth, guide: document.querySelector('[data-guide]')?.textContent, towns: M.towns.map(t => [t.name, t.pop, t.reach, t.links.map(l => l.mode)]) }; });
  console.log(JSON.stringify(st));
  await h.ev(() => window.gameEye.app.act('ages')); await h.wait(700);
  await page.screenshot({ path: join(OUT, `ages-${tag}.png`), fullPage: false });
  const fit = await h.ev(() => { const w = document.querySelector('.uk-win'), r = w.getBoundingClientRect(); return { w: Math.round(r.width), over: [...w.querySelectorAll('*')].filter(e => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflowX !== 'visible').length, small: [...w.querySelectorAll('small, span, b, p')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 12).length }; });
  console.log('ages window', JSON.stringify(fit));
  await page.keyboard.press('Escape'); await h.wait(300);
  await h.ev(() => { const a = window.gameEye.app; a.council.update(); a.council.open('arjun'); }); await h.wait(700);
  await page.screenshot({ path: join(OUT, `arjun-${tag}.png`) });
  await page.keyboard.press('Escape'); await h.wait(300);
};
