// ☰ menu (PLAN §3.8): a full-screen sheet on phones, a framed side panel on desktop. Big rows: a glyph, a name and one
// live line that comes from the same function its screen uses (rule 4). Rows for screens that are not built yet are
// left out (they arrive in later rounds); the wardrobe is the dresser at home, not here. From the title the menu holds
// only Settings, What's new, Report a bug and Credits.
import { fmt } from '../../../../../shared/format.js';
import { openWin, esc, ask } from './kit.js';
import { glyph } from './icons.js';
import { registerWindow } from './index.js';
import { bagLine } from './backpack.js';
import { journalBadge } from './journal.js';
import { waitingPerks, farmLevelView } from './skills.js';

/** The rows: [id, glyph, name, live line fn | null, in play only]. `open` = a window name or a function. */
export function menuRows(ui, { front = false } = {}) {
  const v = ui.state.v;
  const rows = [
    { id: 'backpack', glyph: 'bag', name: 'Backpack', line: () => bagLine(v.me), play: true },
    { id: 'journal', glyph: 'book', name: 'Journal', line: () => { const b = journalBadge(v); return b.letters ? `${fmt(b.letters)} new ${b.letters === 1 ? 'letter' : 'letters'}` : b.requests ? `${fmt(b.requests)} ${b.requests === 1 ? 'request' : 'requests'} on the board` : ''; }, play: true },
    { id: 'map', glyph: 'map', name: 'Map', line: () => (v.tracked ? 'Something tracked' : ''), play: true },
    { id: 'people', glyph: 'people', name: 'People', line: () => { const n = Object.values(v.friends || {}).filter(f => f.met || f.pts > 0).length; return n ? `${fmt(n)} met` : ''; }, play: true },
    { id: 'animals', glyph: 'sprout', name: 'Animals', line: () => { const a = v.animals || []; if (!a.length) return (v.pets || []).length ? `${fmt(v.pets.length)} ${v.pets.length === 1 ? 'pet' : 'pets'}` : ''; const hungry = a.filter(x => !x.today?.fed).length; return hungry ? `${fmt(hungry)} not fed yet` : `${fmt(a.length)} ${a.length === 1 ? 'animal' : 'animals'}, all fed`; }, play: true, show: () => (v.animals || []).length + (v.pets || []).length + (v.buildings || []).length > 0 },
    { id: 'skills', glyph: 'star', name: 'Skills', line: () => { const w = waitingPerks(ui.data, v.me || {}); return w.length ? (w.length === 1 ? 'A perk to choose' : `${fmt(w.length)} perks to choose`) : `Farm Level ${fmt(farmLevelView(ui.data, v.farmLevel || v.farm?.farmLevel || {}, v.clock).level)}`; }, play: true, dot: () => waitingPerks(ui.data, v.me || {}).length > 0 },
    { id: 'settings', glyph: 'gear', name: 'Settings', line: null },
    { id: 'news', glyph: 'news', name: "What's new", line: null, dot: () => (ui.news?.unread || 0) > 0 },
    { id: 'report', glyph: 'bug', name: 'Report a bug', line: null },
    { id: 'credits', glyph: 'scroll', name: 'Credits', line: null },
    { id: 'quit', glyph: 'door', name: 'Save and quit', line: () => (v.room?.players?.length > 1 ? 'Leaves the farm; your friends play on' : 'Saves where you are'), play: true },
  ];
  // later rounds add: Town projects (C18), Garage (C19), Invite friends (C16)
  return rows.filter(r => !(front && r.play) && (!r.show || r.show()));
}

function openMenu(ui, opts = {}) {
  const front = !!opts.front || ui.front !== 'play';
  return openWin({
    id: 'menu', title: 'Menu', size: 'side', cls: 'lf-mnu',
    render(body, tab, w) {
      body.innerHTML = `<div class="lf-mnu-list">${menuRows(ui, { front }).map((r, i) => `
        <button type="button" class="lf-mnu-row" data-go="${r.id}" ${i === 0 ? 'data-primary' : ''}>
          <span class="lf-mnu-ico">${glyph(r.glyph, 26)}</span><span class="lf-mnu-name">${esc(r.name)}${r.dot?.() ? '<i class="lf-mnu-dot" aria-label="new"></i>' : ''}</span>
          ${r.line ? `<span class="lf-mnu-line">${esc(r.line() || '')}</span>` : ''}</button>`).join('')}</div>`;
      body.querySelectorAll('[data-go]').forEach(b => { b.onclick = () => go(b.dataset.go, w); });
    },
  });
  async function go(id, w) {
    switch (id) {
      case 'news': w.close(); ui.news?.open(); break;
      case 'credits': w.close(); ui.credits?.open(); break;
      case 'quit': if (await ask({ title: 'Save and quit?', text: 'Your farm is saved as it is now. You wake up here next time.', ok: 'Save and quit' })) { w.close(); ui.emit('save-quit'); } break;
      default: w.close(); ui.open(id);
    }
  }
}
registerWindow('menu', openMenu);
