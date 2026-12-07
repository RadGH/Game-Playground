// Deepmark — a small card over a piece lying on the floor (round D4, the classic hover on loot): its name in its rarity's
// colour, what it is and its item level, its key lines (+skills first, then Oathwild's own words, three at most), a
// requirement you miss, and an arrow against what you wear (better / worse, the main number). No browser tooltip
// (lessons: no popups / native tooltips) — one card element, drawn by the game.
//   mouse: hover a floor name · touch: press and hold a floor name (a tap still picks it up) · controller: the piece
//   nearest the hero within reach shows its card by itself.
//
//   const L = createLootCard(app, ui)   L.update()   once a frame (the controller's nearest piece, the card follows its label)
import { fmt } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { describeItem } from '../../../oathwild/js/rules/describe.js';
import { plusLines } from '../rules/ranks.js';
import { itemSlot, slotOpen, slotLevel } from '../rules/slots.js';

const rarityOf = it => (it?.setId ? 'set' : it?.isUnique ? 'unique' : it?.rarity || 'normal');

export function createLootCard(app, ui) {
  const el = document.createElement('div');
  el.className = 'dm-lootcard'; el.hidden = true; el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  let shown = null, by = null, holdT = 0, heldId = null;

  function html(item) {
    const c = app.play?.char || app.char, d = describeItem(app.rules, c, item, {});
    const r = rarityOf(item), s = itemSlot(item);
    const plus = plusLines(app.D, item).map(ui.plusText);
    const lines = [...plus, ...d.lines.map(ui.plain)].slice(0, 4);
    const bad = d.reqs.filter(q => !q.ok).map(q => ui.plain(q.text));
    const base = s === 'ring2' ? 'ring' : s;
    if (s && !slotOpen(app.D, base, c.level)) bad.unshift(`Your ${(app.D.slots.slots[base]?.name || base).toLowerCase()} slot opens at level ${fmt(slotLevel(app.D, base))}`);
    const cmp = d.compare[0];
    const verdict = !c.gear?.[base] && !bad.length ? '<p class="dm-lc-cmp dm-up"><i aria-hidden="true"></i>Nothing worn there yet</p>'
      : cmp ? `<p class="dm-lc-cmp ${cmp.better ? 'dm-up' : 'dm-down'}"><i aria-hidden="true"></i>${esc(cmp.label)} ${esc(cmp.diff)} against what you wear</p>` : '';
    return `<b class="dm-lc-name dm-r-${r}">${esc(item.name)}</b><small>${esc(ui.plain(d.kind))} · item level ${fmt(item.ilvl || 1)}</small>
      ${lines.length ? `<ul>${lines.map((t, i) => `<li class="${i < plus.length ? 'dm-plus' : ''}">${esc(t)}</li>`).join('')}</ul>` : ''}
      ${bad.length ? `<p class="dm-lc-bad">${esc(bad[0])}</p>` : ''}${verdict}`;
  }
  /** Show the card of drop `d` over its floor label. */
  function show(d, how) {
    if (!d?.item || !d.el || d.el.hidden) { hide(); return; }
    if (shown !== d.id) { el.innerHTML = html(d.item); el.className = `dm-lootcard dm-r-${rarityOf(d.item)}`; shown = d.id; }
    by = how; el.hidden = false; place(d.el);
  }
  function hide() { if (!el.hidden) el.hidden = true; shown = null; by = null; }
  function place(label) {
    const r = label.getBoundingClientRect(), w = el.offsetWidth || 240, h = el.offsetHeight || 120;
    let x = r.left + r.width / 2 - w / 2, y = r.top - h - 8;
    if (y < 8) y = r.bottom + 8;
    x = Math.max(8, Math.min(innerWidth - w - 8, x)); y = Math.max(8, Math.min(innerHeight - h - 8, y));
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }
  const dropOf = t => { const b = t?.closest?.('[data-drop]'); return b && app.play ? app.play.drops.get(b.dataset.drop) : null; };
  const layer = document.getElementById('labels');
  // mouse: hover
  layer.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') { const d = dropOf(e.target); if (d?.item) show(d, 'mouse'); } });
  layer.addEventListener('pointerout', e => { if (e.pointerType === 'mouse' && by === 'mouse' && !e.relatedTarget?.closest?.('[data-drop]')) hide(); });
  // touch: press and hold (the tap that follows a hold does not pick up — main.js asks heldJustNow)
  layer.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse') return;
    const d = dropOf(e.target); if (!d?.item) return;
    clearTimeout(holdT);
    holdT = setTimeout(() => { show(d, 'touch'); heldId = d.id; try { navigator.vibrate?.(10); } catch { /* no buzz */ } }, 380);
  });
  const endTouch = e => { if (e.pointerType === 'mouse') return; clearTimeout(holdT); if (by === 'touch') setTimeout(() => { if (by === 'touch') hide(); }, 1600); };
  addEventListener('pointerup', endTouch); addEventListener('pointercancel', endTouch);
  return {
    /** A tap right after a hold is not a pick-up. */
    heldJustNow(id) { if (heldId && heldId === id) { heldId = null; return true; } return false; },
    update() {
      const P = app.play;
      if (!P || app.windows.count() || P.S.dead) { hide(); return; }
      if (app.device === 'pad') {
        const d = P.drops.nearest(P.hero.x, P.hero.z, app.T.pickupMetres + 1.5);
        if (d) show(d, 'pad'); else if (by === 'pad') hide();
        return;
      }
      if (shown) { const d = P.drops.get(shown); if (!d || d.el?.hidden) hide(); else place(d.el); }
    },
    hide, shownId: () => shown,
  };
}
