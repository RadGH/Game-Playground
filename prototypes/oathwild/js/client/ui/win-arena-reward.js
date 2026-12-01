// Your arena reward, handed in at the Arena Master (owner 2026-11-28: "loot is awarded by 'turning in' the arena quest
// … the loot rewards should look like every other item screen with icons you can click for description, instead of each
// being a wall of text"). Every reward still waiting (one per win) in ONE window, drawn like the shop: what was won on
// top (a line per win — first clear, a new title, experience), the gold, and the items as icons in a grid. A tap / click
// / the pad's A on an item only picks it; the pane shows its card (compared with what you wear) and the one button that
// takes it. Take all sits beside it (the interact key, E, presses it). Server: server/arena.js rewardView ('win' kind 'arenaReward').
//
//   app.openWindow('arena-reward', { wins: [{ id, title, first, champion, newTitle, xp, gold, items }], gold, items: [item + box] })
//   → .win-arena-reward (.ar-win rows, .ow-wcell[data-pick] items, [data-act="gold"], [data-act="all"])
// A champion's first win (report #230) offers items marked `choice`: they sit in their own "Pick one" row (.ar-choice),
// Take on one keeps it and sends the rest back, and Take all never takes them (it takes the gold and the plain items).
import { openWin, findWin, esc } from './kit.js';
import { glyph } from './icons.js';
import { itemCardHtml } from './tip.js';
import { itemCell, wirePick, dropGonePick, pickFoot, pickRef, cellTips, pickWatch } from './win-services.js';
import { fmt } from '../../../../../shared/format.js';
import { interactTakesAll, takeAllKey } from './win-loot.js';
import { rarityOf } from './win-bag.js';

// the count line over the grid (brainstorm 2026-11-28 row 172d): "2 magic · 1 rare", best last, each in its colour
const RAR_ORDER = ['normal', 'magic', 'rare', 'legendary', 'set', 'unique', 'quest'];
const RAR_WORD = { normal: 'common', magic: 'magic', rare: 'rare', legendary: 'legendary', set: 'set piece', unique: 'unique', quest: 'quest item' };
export function rarityCount(items) {
  const n = {};
  for (const it of items) { const r = rarityOf(it); n[r] = (n[r] || 0) + 1; }
  return RAR_ORDER.filter(r => n[r]).map(r => ({ r, n: n[r], text: `${fmt(n[r])} ${RAR_WORD[r]}${n[r] > 1 && r === 'set' ? 's' : n[r] > 1 && r === 'quest' ? 's' : ''}` }));
}

export function open(app, data = {}) {
  app.itemCache = app.itemCache || new Map();
  for (const it of data.items || []) app.itemCache.set(it.id, it);
  app.lastReward = data;
  const fresh = !findWin('arena-reward');
  const w = openWin({
    id: 'arena-reward', title: 'Arena reward', sub: 'From the Arena Master', size: 'wide', cls: 'win-arena-reward ow-pickwin',
    render(body, tab, w) { render(app, body, w); },
    foot(f, w) { foot(app, f, w); },
    onClose() { app.lastReward = null; },
  });
  w.render();
  interactTakesAll(app, w);   // E (the interact key) = Take all, as in the loot window (report #170)
  if (fresh) (w.el.querySelector('.ow-wcell[data-pick]') || w.el.querySelector('[data-act="gold"]'))?.focus?.({ preventScroll: true });
  return pickWatch(app, w, fresh);
}

const winLine = r => {
  const what = r.champion
    ? (r.newTitle ? `You are now called <b>${esc(r.newTitle)}</b>${r.choice ? ' · pick one prize below' : ''}` : 'A rematch won — the title and item came the first time')
    : (r.first ? '<b class="ow-good">First clear!</b> One more piece, magic or better, and extra gold' : 'Cleared again');
  return `<li class="ar-win${r.first || r.newTitle ? ' is-first' : ''}">${glyph(r.champion ? 'star' : r.first ? 'check' : 'sword', 18)}<span><b class="ar-win-name">${esc(r.title)}</b><small>${what}${r.xp ? ` · <span class="ac-xp">+${fmt(r.xp)} experience</span>` : ''}</small></span></li>`;
};

function render(app, body, w) {
  const d = app.lastReward || {};
  const items = d.items || [];
  dropGonePick(w, items.map(it => `take:item:${it.id}`));
  if (!d.gold && !items.length) {
    setTimeout(() => { if (w.open && !(app.lastReward?.items || []).length && !app.lastReward?.gold) w.close(); }, 500);
    body.innerHTML = '<p class="ow-empty">You took everything. Win another bracket for more.</p>';
    return;
  }
  const tip = cellTips(app);
  const plain = items.filter(it => !it.choice), offers = groupChoices(items);
  const cell = it => itemCell(it, { ref: `item:${it.id}`, pick: `take:item:${it.id}`, sel: w.data.sel === `take:item:${it.id}`, tip });
  body.innerHTML = `${(d.wins || []).length ? `<ul class="ar-wins" aria-label="What you won">${d.wins.map(winLine).join('')}</ul>` : ''}
    <section class="ar-loot"><h3>${glyph('star', 18)} Your reward <span class="ow-shop-n">${fmt(plain.length)}</span></h3>
      ${plain.length ? `<p class="ar-rar" aria-label="By rarity">${rarityCount(plain).map(x => `<b class="rar-${x.r}">${esc(x.text)}</b>`).join('<span aria-hidden="true">·</span>')}</p>` : ''}
      <div class="ow-shop-grid">
        ${d.gold ? `<button type="button" class="ow-wcell ar-gold" data-act="gold">${glyph('coin', 30)}<span class="ow-wcell-name ow-gold">${fmt(d.gold)} gold</span><span class="ow-wcell-why">Take gold</span></button>` : ''}
        ${plain.map(cell).join('')}
      </div></section>
    ${offers.map(o => `<section class="ar-loot ar-choice"><h3>${glyph('star', 18)} Pick one <span class="ow-shop-n">${fmt(o.items.length)}</span></h3>
      <p class="ar-note">${esc(o.title)}: take ONE of these — their own prize or a weapon of another kind. The others go back to the Arena Master.</p>
      <div class="ow-shop-grid">${o.items.map(cell).join('')}</div></section>`).join('')}`;
  wirePick(app, w, body);
  body.querySelector('[data-act="gold"]')?.addEventListener('click', () => { app.act('arena-gold'); app.sfx('coin'); });
}

function foot(app, f, w) {
  const d = app.lastReward || {};
  const k = w.data.sel, ref = pickRef(k);
  const it = ref ? (d.items || []).find(x => `item:${x.id}` === ref) : null;
  const any = d.gold || (d.items || []).some(x => !x.choice);
  pickFoot(app, f, w, {
    card: it ? itemCardHtml(app, ref) : '',
    empty: (d.items || []).some(x => x.choice) ? 'Pick an item to read it here. From a champion’s offer you keep one.' : 'Pick an item to read it here, then take it.',
    side: any ? `<button type="button" class="ow-btn ${it ? 'ow-ghost' : 'ow-primary'}" data-act="all">${glyph('check', 18)}<span>Take all</span>${takeAllKey(app)}</button>` : '',
    act: it ? { label: it.choice ? 'Take this one' : 'Take', icon: glyph('check', 18), run: () => { app.act('arena-take', { item: it.id, box: it.box }); app.sfx('loot.common'); } } : null,
  });
  f.querySelector('[data-act="all"]')?.addEventListener('click', () => { app.act('arena-all'); app.sfx('loot.normal'); });
}

/** The champion offers (report #230): items marked `choice`, grouped by the win they come from. */
function groupChoices(items) {
  const by = new Map();
  for (const it of items) if (it.choice) { if (!by.has(it.box)) by.set(it.box, []); by.get(it.box).push(it); }
  return [...by].map(([box, list]) => ({ box, items: list, title: (list[0].from || 'A champion').replace(/^Champion: /, '') }));
}
