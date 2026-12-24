// Citywire, the region's own social feed (a fake one — no real brand): posts from the sim's voice.js. Tap the pin on
// a post and the camera flies to the street it is about, the spot pulses and the matching data view opens.
import { icon } from './icons.js';
import { fmt } from '../../../../shared/format.js';
import { dateOf } from './hud.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BADGE = ['#3fe0b0', '#5fc4e8', '#f2b84b', '#e86a8f', '#b58cf0', '#8fd36a', '#ff8a5a', '#60a8f0'];
const colourOf = h => BADGE[[...h].reduce((s, c) => s + c.charCodeAt(0), 0) % BADGE.length];
const TOPIC_ICON = { power: 'zap', water: 'droplet', jam: 'traffic-cone', jobs: 'building', shops: 'store', pollution: 'cloud', noise: 'volume-2', fire: 'flame', burning: 'flame', health: 'heart-pulse', school: 'graduation-cap', park: 'trees', taxes: 'coins', abandoned: 'house', lonely: 'train-front', link: 'train-front', town: 'landmark', age: 'sparkles', milestone: 'trophy' };

export function createFeed(app) {
  const M = app.mirror;
  let seenId = +(localStorage.getItem('railbloom.feed.seen') || 0), tab = 'all';
  function unread() { return (M.feed || []).filter(p => p.id > seenId && p.kind === 'complaint').length; }
  function markSeen() { const top = Math.max(0, ...(M.feed || []).map(p => p.id)); seenId = top; try { localStorage.setItem('railbloom.feed.seen', String(top)); } catch { /* private */ } app.hud.badge('feed', 0); }
  const ago = d => { const n = M.day - d; return n < 1 ? 'today' : n < 30 ? `${n} d` : n < 360 ? `${Math.floor(n / 30)} mo` : `${Math.floor(n / 360)} y`; };

  function open() {
    const w = app.windows.open({ id: 'feed', title: 'Citywire', size: 'narrow', tabs: [{ id: 'all', label: 'All' }, { id: 'complaint', label: 'Complaints' }, { id: 'praise', label: 'Praise' }, { id: 'near', label: 'Nearby' }], tab,
      render(body, t) {
        tab = t;
        const { rig } = app.view;
        let list = (M.feed || []).slice();
        if (t === 'complaint') list = list.filter(p => p.kind === 'complaint' && !p.fixed);
        else if (t === 'praise') list = list.filter(p => p.kind === 'praise' || p.fixed);
        else if (t === 'near') list = list.filter(p => Math.hypot(p.x - rig.tx, p.z - rig.tz) < Math.max(40, rig.dist * 0.8));
        if (!list.length) return `<p class="rb-note">${t === 'near' ? 'Nobody is talking about this part of the map.' : 'Quiet for now.'}</p>`;
        return `<div class="rb-feed">${list.map(p => `
          <article class="rb-post${p.fixed ? ' fixed' : ''}${p.kind === 'praise' ? ' praise' : ''}">
            <span class="rb-ava" style="background:${colourOf(p.who.handle)}">${esc(p.who.name[0])}</span>
            <div class="rb-post-body">
              <header><b>${esc(p.who.name)}</b> <span data-lint-skip>@${esc(p.who.handle)} · ${ago(p.day)}</span></header>
              <p>${esc(p.text)}</p>
              ${p.reply ? `<div class="rb-reply">${icon('message-circle', 14)}<b>${esc(p.reply.name)}</b> ${esc(p.reply.text)}</div>` : ''}
              <footer>
                <span class="rb-post-topic">${icon(TOPIC_ICON[p.topic] || 'megaphone', 14)}${esc(M.towns[p.town]?.name || '')}</span>
                <span>${icon('heart', 14)}${fmt(p.likes)}</span>
                ${p.fixed ? `<span class="rb-good">${icon('check', 14)}Fixed</span>` : ''}
                <button class="rb-btn rb-small rb-pin" data-go="${p.id}" aria-label="Show where">${icon('map-pin', 16)}Show</button>
              </footer>
            </div>
          </article>`).join('')}</div>`;
      } });
    markSeen();
    w.el.addEventListener('click', (e) => {
      const g = e.target.closest('[data-go]'); if (!g) return;
      const p = M.feed.find(x => x.id === +g.dataset.go); if (!p) return;
      w.close();
      if (p.view) app.setView(p.view);
      app.view.flyTo(p.x, p.z, 34).then(() => app.pulse?.(p.x, p.z));
    });
    return w;
  }
  M.on('feed', () => { app.hud.badge('feed', unread()); const w = app.windows.find('feed'); if (w) w.render(); });
  return { open, unread };
}
