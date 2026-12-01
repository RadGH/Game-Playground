// The quest log: the world's quests as js/world/quests.js questLog() sees them for me (progress belongs to the world,
// rewards to each player). Tabs: Active · Ready to hand in · Available · Done. Each quest shows its steps (the current
// one marked, with its count), who gave it and who takes it back, the rewards, a Track toggle (the HUD's tracker lists
// tracked quests, 3 at most) and Show on map. Tapping an active quest makes it the MARKED one (the gold diamond on the
// minimap, the map and in the world — play/quest-guide.js); the tracker shows the same mark.
import { withArenaRewards } from '../play/arena-quests.js';
import { openWin, esc } from './kit.js';
import { glyph } from './icons.js';
import { questLog } from '../../world/quests.js';
import { fmt } from '../../../../../shared/format.js';
import { markQuest, trackQuest, questRegion, regionLabel, followed, MAX_TRACKED } from '../play/quest-guide.js';
const TABS = [['active', 'Active'], ['ready', 'Hand in'], ['available', 'Available'], ['done', 'Done']];

/** The world state in the shape the quest engine reads (from the server's 'wstate'). */
export function wsLike(app) {
  const W = app.ws || {};
  const id = app.me?.char?.id;
  return { quests: W.quests || {}, flags: W.flags || [], playerFlags: id ? { [id]: W.my || [] } : {}, shrines: W.shrines || [] };
}
export function myLog(app) {
  const c = app.me?.char;
  if (!c || !app.W) return { active: [], ready: [], available: [], done: [] };
  return withArenaRewards(app, questLog(app.W.book, wsLike(app), { playerId: c.id, level: c.level, flags: app.me?.flags || [] }));
}
const kindLabel = q => (q.kind === 'main' ? '<i class="ow-seal" aria-hidden="true"></i>Main story' : q.kind === 'arena' ? 'Arena' : 'Side quest');   // #200: the story's crimson seal
/** Tracked quest ids (the HUD tracker reads this list; empty = it follows the main quest and the next ones). */
export function tracked(app) { if (!Array.isArray(app.settings.tracked)) app.settings.tracked = []; return app.settings.tracked; }

export function open(app, opts = {}) {
  const w = openWin({
    id: 'quests', title: 'Quests', size: 'wide', cls: 'ow-q', tab: opts.tab || 'active',
    tabs: () => { const log = myLog(app); return TABS.map(([id, label]) => ({ id, label, badge: log[id].length ? String(log[id].length) : '' })); },   // worked out at every render (kit.js)
    render(body, tab, win) {
      const log = myLog(app);
      const list = log[tab] || [];
      win.data.sel = win.data.sel || opts.sel || null;
      const mk = followed(app, log).marked?.id;
      const sel = list.find(q => q.id === win.data.sel) || list.find(q => q.id === mk) || list[0] || null;
      if (!list.length) { body.innerHTML = `<p class="ow-empty">${tab === 'active' ? 'No quests on the go. People with something to ask have a mark over their heads.' : tab === 'ready' ? 'Nothing to hand in.' : tab === 'available' ? 'Nobody you know has more to ask right now.' : 'No quests finished yet.'}</p>`; return; }
      const T = tracked(app);
      body.innerHTML = `<div class="ow-q-cols">
        <ul class="ow-q-list">${list.map(q => `<li><button type="button" class="ow-q-item${q.kind === 'main' ? ' ow-q-story' : ''}${sel?.id === q.id ? ' ow-q-sel' : ''}" data-q="${esc(q.id)}">
          <span class="ow-q-lvl">${fmt(q.level)}</span><span class="ow-q-name"><b>${esc(q.title)}</b><small>${kindLabel(q)}${q.kind === 'arena' ? '' : ` · ${esc(regionLabel(app, questRegion(app, q)))}`}</small></span>
          ${q.id === mk ? '<span class="ow-q-trk ow-q-mk" aria-label="Marked"><i></i></span>' : T.includes(q.id) ? `<span class="ow-q-trk">${glyph('eye', 16)}</span>` : ''}${q.rewardWaiting ? `<span class="ow-q-trk ow-gold">${glyph('star', 16)}</span>` : ''}</button></li>`).join('')}</ul>
        ${sel ? detail(app, sel, tab, T) : ''}
      </div>`;
      // tapping an active quest marks it (the one the gold diamond leads to)
      body.querySelectorAll('[data-q]').forEach(b => { b.onclick = () => { win.data.sel = b.dataset.q; if (tab === 'active' || tab === 'ready') markQuest(app, b.dataset.q, log); win.render(); }; });
      body.querySelector('[data-track]')?.addEventListener('click', e => {
        const id = e.currentTarget.dataset.track;
        trackQuest(app, id, !T.includes(id), log);
        win.render();
      });
      body.querySelector('[data-onmap]')?.addEventListener('click', e => app.openWindow('map', { focus: JSON.parse(e.currentTarget.dataset.onmap), label: sel.marker?.label }));
    },
  });
  // redraw only when what the list shows changed (a redraw on every world update replaced the rows mid-tap; rule 12b)
  const sig = () => JSON.stringify([myLog(app), app.settings.tracked, app.settings.marked]);
  w.follow(app, 'wstate', sig); w.follow(app, 'me', sig);
  return w;
}

function detail(app, q, tab, T) {
  const steps = q.steps.map(s => `<li class="${s.done ? 'ow-q-done' : s.current ? 'ow-q-now' : ''}">${glyph(s.done ? 'check' : s.current ? 'next' : 'minus', 16)}<span>${esc(s.text)}${s.current && q.progress ? ` <b class="ow-gold">${esc(q.progress)}</b>` : ''}</span></li>`).join('');
  const who = [];
  if (q.giver) who.push(`From ${esc(q.giver.name)}`);
  if (q.turnIn && q.turnIn.id !== q.giver?.id) who.push(`hand in to ${esc(q.turnIn.name)}`);
  if (q.helpers?.length) who.push(`also ${q.helpers.map(h => `${esc(h.name)}${h.where ? ` ${esc(h.where)}` : ''}`).join(' or ')}`);   // #211: people near the next stretch
  return `<article class="ow-q-detail ow-card">
    <h3>${esc(q.title)}</h3>
    <p class="ow-dim">Level ${fmt(q.level)} · ${kindLabel(q)}${who.length ? ` · ${who.join(', ')}` : ''}</p>
    ${q.summary ? `<p>${esc(q.summary)}</p>` : ''}
    ${steps ? `<ol class="ow-q-steps">${steps}</ol>` : ''}
    ${tab === 'ready' ? `<p class="ow-gold">${glyph('check', 16)} Done — go back to ${esc(q.turnIn?.name || 'the one who asked')}${q.helpers?.length ? ` or ${esc(q.helpers.map(h => h.name).join(' or '))}` : ''}.</p>` : ''}
    ${q.rewardWaiting ? `<p class="ow-gold">${glyph('star', 16)} Collect your reward from ${esc(q.turnIn?.name || 'the one who asked')}.</p>` : ''}
    ${q.rewards?.length ? `<div class="ow-q-rewards"><span class="ow-dim">Rewards</span>${q.rewards.map(r => `<span class="ow-svc-chip">${esc(r)}</span>`).join('')}</div>` : ''}
    <div class="ow-row ow-q-acts">
      ${tab === 'active' || tab === 'ready' ? `<button type="button" class="ow-btn ow-small" data-track="${esc(q.id)}" data-primary>${glyph('eye', 16)}<span>${T.includes(q.id) ? 'Stop tracking' : `Track (${fmt(MAX_TRACKED)} at most)`}</span></button>` : ''}
      ${q.marker ? `<button type="button" class="ow-btn ow-small" data-onmap="${esc(JSON.stringify(q.marker.at))}">${glyph('globe', 16)}<span>Show on map</span></button>` : q.giver && tab === 'available' ? `<button type="button" class="ow-btn ow-small" data-onmap="${esc(JSON.stringify(q.giver.at))}">${glyph('globe', 16)}<span>Where is ${esc(q.giver.name)}?</span></button>` : ''}
    </div>
  </article>`;
}
