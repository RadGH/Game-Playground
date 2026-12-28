// Eugene Drive — what sits over the view: the ☰ and Map buttons, where you are (the street and the part of town), the
// title card, the travelling note, the frame-time readout, and the host for Drive Kit's dash and prompts.
import { fmt } from '../../../../shared/format.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createHud(app) {
  const ui = document.getElementById('ui');
  const coarse = matchMedia('(pointer: coarse)').matches;
  ui.insertAdjacentHTML('beforeend', `
    <div class="eu-top">
      <button type="button" class="eu-btn eu-menu" data-act="menu" aria-label="Menu"><span class="eu-burger"></span><i class="eu-dot" hidden></i></button>
      <div class="eu-where" aria-live="polite"><b data-street></b><span data-area></span></div>
      <button type="button" class="eu-btn eu-mapbtn" data-act="map">${coarse ? '' : '<kbd>M</kbd>'}<span>Map</span></button>
    </div>
    <div class="eu-perf" hidden></div>
    <div class="eu-travel" hidden><span></span></div>
    <div class="eu-drive"></div>
    <section class="eu-title" hidden>
      <div class="eu-title-card">
        <p class="eu-kicker">Eugene, Oregon</p>
        <h1>Eugene Drive</h1>
        <p class="eu-sub">Start at 5th and Pearl. Drive the river, Beltline and the highway out to Veneta, or get out and walk.</p>
        <div class="eu-title-btns">
          <button type="button" class="eu-primary" data-act="play">${coarse ? '' : '<kbd>Enter</kbd>'}Start</button>
          <button type="button" data-act="map">Map</button>
          <button type="button" data-act="roadmap">Roadmap</button>
          <button type="button" data-act="news">What's new<i class="eu-dot" hidden></i></button>
          <button type="button" data-act="settings">Settings</button>
          <button type="button" data-act="credits">Credits</button>
        </div>
        <p class="eu-credit">Map data © OpenStreetMap contributors (ODbL)</p>
      </div>
    </section>`);
  const $ = s => ui.querySelector(s);
  ui.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.closest('.uk-touch')) return; b.blur(); app.act(b.dataset.act); });
  let lastStreet = '', lastArea = '';
  return {
    driveHost: $('.eu-drive'),
    place({ street, area }) {
      if (street !== lastStreet) { lastStreet = street; $('[data-street]').textContent = street; }
      if (area !== lastArea) { lastArea = area; $('[data-area]').textContent = area; }
    },
    title(on) { $('.eu-title').hidden = !on; $('.eu-top').hidden = on; },
    seated(on) { document.body.classList.toggle('eu-seated', on); },
    newsDot(n) { for (const d of ui.querySelectorAll('.eu-dot')) d.hidden = !n; },
    travel(text) { const t = $('.eu-travel'); t.hidden = !text; if (text) t.querySelector('span').textContent = text; },
    frameTime(on) { $('.eu-perf').hidden = !on; },
    perf(s, info) {
      const el = $('.eu-perf'); if (el.hidden) return;
      el.innerHTML = `<b>${fmt(s.frameMs?.median ?? 0, { decimals: 1 })} ms</b> usual · ${fmt(s.frameMs?.p95 ?? 0, { decimals: 1 })} ms slow<br>${fmt(info.calls)} draws · ${fmt(Math.round(info.triangles / 1000))}k triangles<br>${esc(app.chunks.stats().ready)} squares near`;
    },
  };
}
