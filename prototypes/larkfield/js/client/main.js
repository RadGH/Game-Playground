// Larkfield — the page's entry module (Lead). Round 0: stops page zoom, wires What's new and shows the title card.
// Round 1 (L6) replaces the title card with js/client/app.js: title → creator → names → loading → farm, fed by the sim
// Worker (js/worker/sim-worker.js) through js/net/link.js. PLAN §6, §7 Round 1.
import { stopPageZoom } from '../../../../shared/no-zoom.js';
import { createWhatsNew } from '../../../../shared/whats-new.js';

stopPageZoom();

const news = createWhatsNew({ url: new URL('../../data/changelog.json', import.meta.url), key: 'larkfield', title: "What's new" });

function titleCard() {
  const ui = document.getElementById('ui');
  ui.innerHTML = `<section class="lf-title" data-screen="title">
    <h1 class="lf-title-name">Larkfield</h1>
    <p class="lf-title-line">A farm to let in a sleepy valley.</p>
    <div class="lf-title-actions"></div>
  </section>`;
  ui.querySelector('.lf-title-actions').append(news.button({ label: "What's new", className: 'lf-btn' }));
}

titleCard();
window.larkfield = { screen: () => document.querySelector('[data-screen]')?.dataset.screen || null };
