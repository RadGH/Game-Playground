// Cairnhollow — story cards: a picture (the people's own faces), a few lines, a choice with its cost. The game waits
// while a card is open (setting "Pause for stories", on by default).
import { icon } from './icons.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function createStory(app) {
  let open = null, resume = 1;
  function show(card) {
    open = card.id;
    if (app.settings.autopause) { resume = app.speed || resume || 1; app.setSpeed(0); }
    for (const id of card.people) app.portraits.want(id);
    app.audio.play(card.ev === 'raiders' || card.ev === 'lurkers' ? 'arena.horn' : 'bell.toll');
    app.windows.open({
      id: 'story', title: card.title, size: 'narrow', cls: 'ch-storywin',
      onClose: () => { const still = app.mirror.cards.find(c => c.id === open); open = null; if (still) { /* closed without choosing: it waits on the Town window */ app.toast('The story waits under Town → Stories'); } if (app.settings.autopause && !app.mirror.cards.length) app.setSpeed(resume || 1); },
      render(body) {
        const faces = card.people.map(id => `<div class="por" data-face="${id}">${app.portraits.img(id) || icon('user', 44)}</div>`).join('');
        body.innerHTML = `<div class="ch-story"><div class="art">${faces || `<div class="glyph">${icon(card.icon || 'scroll', 52)}</div>`}</div>
          <p class="txt">${esc(card.text)}</p>
          <div class="choices">${card.choices.map((c, i) => `<button class="ch-btn ${i === 0 ? 'ch-primary' : ''}" data-choice="${c.id}" ${c.ok ? '' : 'disabled'}>${esc(c.label)}</button>${c.ok ? '' : `<span class="why">${esc(c.why)}</span>`}`).join('')}</div></div>`;
        body.onclick = async (e) => {
          const b = e.target.closest('[data-choice]'); if (!b) return;
          await app.host.command({ type: 'choose', card: card.id, choice: b.dataset.choice });
          app.audio.play('ui.click');
          open = null; app.windows.find('story')?.close();
          setTimeout(() => api.check(app.mirror.cards), 400);
        };
        // faces arrive a moment later
        let tries = 0; const t = setInterval(() => { tries++; for (const el of body.querySelectorAll('[data-face]')) { const im = app.portraits.img(+el.dataset.face); if (im && !el.querySelector('img')) el.innerHTML = im; } if (tries > 20) clearInterval(t); }, 300);
      },
    });
  }
  const api = {
    check(cards) {
      if (app.mode !== 'play' || open || !cards?.length) return;
      if (app.windows.count()) { setTimeout(() => api.check(app.mirror.cards), 1500); return; }
      show(cards[0]);
    },
    showCard: (card) => show(card),
    isOpen: () => !!open,
  };
  return api;
}
