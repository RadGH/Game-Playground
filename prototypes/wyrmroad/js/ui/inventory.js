// Bag and gear (R3 redesign, owner 2026-12-16: "Simplify the gear to just (complete set of) armor, weapon, off hand,
// equipment/trinket"). Four big slots round the live 3D hero — Armour + Weapon on the left, Off hand + Trinket on the
// right — each saying what it gives you right now ("Defend: Dodge", "Spell: Ground Slam · +35% size"). The hero's
// helmet / cape / face-cover switches sit under the hero (they moved here from Settings). The bag has filter chips
// (All / Armour / Weapons / Off hand / Trinkets, each with its count); a picked item's card stands beside the one it
// would replace (compare always on screen, game-standards §5b), with what wearing it changes on your four buttons and
// on your numbers. The numbers panel is six lines (no mana), every number from heroStats — the one stat function —
// with base and gear parts in green / red (rule 5); each line's meaning opens by hover / focus (shared/tooltip.js) and
// by a tap. Local co-op (#111): a tab per hero, and Give hands an item (or a worn one, taken off first) to another bag.
import { heroStats, baseOf, canUse, itemStats, sellPrice, BLOCK_KINDS } from '../sim/items.js';
import { ask } from '../../../../shared/dialog.js';
import { hp as n } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { pic, defendPic, trinketPicture } from './pictures.js';
/** R5: the painted picture of what a piece gives you — its Defend kind, or its spell / change. */
const givesPic = b => (b.slot === 'offhand' ? pic(defendPic(BLOCK_KINDS.has(b.offKind) ? 'block' : 'dodge'), { fallback: 'block' }) : trinketPicture(b) ? `<img class="wr-pic" src="${trinketPicture(b)}" alt="" draggable="false" decoding="async">` : icon('spell'));
import { esc, itemCardHtml, itemName, rarityColor, sheetRows, statAmount, slotGives, SLOT_NAMES, SLOT_JOB, CLASS_NAMES } from './text.js';
import { openSheet } from './kit.js';
import { equip, unequip, giveItem, BAG_SIZE } from '../save.js';
import { regear } from '../sim/brawl.js';
import { boonsFor } from '../sim/choices.js';
import { actHere, boonsNow } from './boons.js';
import { heroLookFlip, displayOfHero } from './menu.js';

const LEFT = ['armour', 'weapon'], RIGHT = ['offhand', 'trinket'];
/** The bag's filter chips: [id, label, slot | null] */
const CHIPS = [['all', 'All', null], ['armour', 'Armour', 'armour'], ['weapon', 'Weapons', 'weapon'], ['offhand', 'Off hand', 'offhand'], ['trinket', 'Trinkets', 'trinket']];
/** The six numbers (regen, when gear gives any, is told on the Health line). */
const SHOWN = ['power', 'spell', 'def', 'hp', 'crit', 'block'];
// a rough worth of an item's numbers, for the "better than what you wear" arrow on a bag cell (health counts a fifth)
const worth = (ITEMS, it) => Object.entries(itemStats(ITEMS, it)).reduce((a, [k, v]) => a + v * (k === 'hp' ? 0.2 : k === 'regen' ? 3 : 1), 0);

/** The heroes this screen can switch between: every local player's hero in the party (co-op), the opened one first
 *  when it is not in the party. Bots and other people's online heroes are not ours to dress. */
function partyHeroes(app, h) {
  const s = app.session, out = [];
  for (const slot of app.party || []) {
    if (slot.bot || slot.remote || (s?.online && !s.localPids?.includes(slot.pid))) continue;
    const x = app.hero(slot.heroId); if (x && !out.some(o => o.hero.id === x.id)) out.push({ hero: x, color: slot.color });
  }
  if (!out.some(o => o.hero.id === h.id)) out.unshift({ hero: h, color: null });
  return out;
}

export function openInventory(app, h0, { live = false, onChange = null } = {}) {
  const { data } = app;
  let h = h0, sel = null, preview = null, closed = false, openStat = null, filter = 'all';
  const mates = partyHeroes(app, h0);
  const tabsHtml = () => (mates.length > 1 ? `<div class="wr-inv-tabs" role="tablist" aria-label="Whose bag">${mates.map(m => `<button type="button" role="tab" class="wr-inv-tab${m.hero === h ? ' on' : ''}" data-hero="${esc(m.hero.id)}" aria-selected="${m.hero === h}" style="--pc:${m.color || 'var(--amber)'}"><b>${esc(m.hero.name)}</b><small>Level ${n(m.hero.level)} ${esc(CLASS_NAMES[m.hero.cls])}</small></button>`).join('')}</div>` : '');
  const slotBtn = s => `<button type="button" class="wr-gslot" data-slot="${s}"></button>`;
  const sh = openSheet({ title: mates.length > 1 ? 'Bags and gear' : `${h.name} · Bag and gear`, wide: true, cls: 'wr-inv', body: `<div class="wr-inv-tabbox">${tabsHtml()}</div><div class="wr-inv-cols">
      <section class="wr-doll-col" aria-label="What your hero wears">
        <div class="wr-doll">
          <div class="wr-doll-side wr-doll-l">${LEFT.map(slotBtn).join('')}</div>
          <div class="wr-doll-stage"><canvas class="wr-preview" aria-label="${esc(h.name)} wearing their gear"></canvas><p class="wr-doll-cls"></p></div>
          <div class="wr-doll-side wr-doll-r">${RIGHT.map(slotBtn).join('')}</div>
        </div>
        <div class="wr-look-row" role="group" aria-label="What shows of your armour"></div>
        <div class="wr-sheetstats"></div>
      </section>
      <section class="wr-bag-col" aria-label="Bag">
        <h3>${icon('bag')}Bag <small class="wr-bag-count"></small><span class="wr-grow"></span><span class="wr-gold-pill">${icon('gold')}<b class="wr-inv-gold"></b></span></h3>
        <div class="wr-fchips" role="group" aria-label="Show"></div>
        <div class="wr-grid wr-bag"></div>
        <div class="wr-inv-detail" aria-live="polite"></div>
      </section>
    </div>`, onClose: () => { closed = true; preview?.dispose?.(); } });
  const root = sh.body;
  if (app.render?.createPreview) app.render.createPreview(root.querySelector('.wr-preview'), { data, quality: app.settings.quality }).then(p => { if (closed) { p.dispose?.(); return; } preview = p; p.setAnim('idle'); p.spin(false); look(); }).catch(e => console.warn(e));
  const look = () => { try { preview?.setHero(h); } catch (e) { console.warn(e); } };

  const shown = it => filter === 'all' || baseOf(data.items, it)?.slot === filter;
  const cellHtml = it => {
    const b = baseOf(data.items, it), ok = canUse(data.items, h.cls, it), worn = b && h.gear[b.slot];
    const tint = b?.look ? Object.values(b.look)[0]?.color || '#999' : '#999';
    // "better than what you wear": more numbers for the same job (a charm that changes your spell, or an off hand that
    // swaps Block for Dodge, is a choice, never marked better)
    const wb = worn && baseOf(data.items, worn), same = !wb || (b.slot === 'trinket' ? (b.spell || null) === (wb.spell || null) && (b.mod?.id || null) === (wb.mod?.id || null)
      : b.slot === 'offhand' ? BLOCK_KINDS.has(b.offKind) === BLOCK_KINDS.has(wb.offKind) : true);
    const up = ok && b && same && (!worn || worth(data.items, it) > worth(data.items, worn) + 0.5);
    return `<button type="button" class="wr-cell${sel?.uid === it.uid ? ' on' : ''}${ok ? '' : ' wr-cell-off'}" data-uid="${esc(it.uid)}" style="--rar:${rarityColor(data.items, it)};--tint:${tint}" ${b ? `data-icon-base="${esc(b.id)}"` : ''} aria-label="${esc(itemName(data.items, it))}${up ? ' (better than what you wear)' : ''}">${icon(b?.slot || 'bag')}${up ? `<i class="wr-cell-up" aria-hidden="true">${icon('plus')}</i>` : ''}</button>`;
  };
  function draw() {
    const tb = root.querySelector('.wr-inv-tabbox'); if (mates.length > 1) tb.innerHTML = tabsHtml();
    root.querySelector('.wr-preview').setAttribute('aria-label', `${h.name} wearing their gear`);
    // the four slots: what is worn, and what it gives you right now
    root.querySelectorAll('[data-slot]').forEach(el => {
      const s = el.dataset.slot, it = h.gear[s], b = it && baseOf(data.items, it);
      el.className = `wr-gslot${it ? ' full' : ''}${sel?.slot === s ? ' on' : ''}`;
      el.style.setProperty('--rar', it ? rarityColor(data.items, it) : '#3a465c');
      el.setAttribute('aria-label', `${SLOT_NAMES[s]}: ${it ? itemName(data.items, it) : 'empty'}. ${slotGives(data, h, s)}`);
      el.innerHTML = `<span class="wr-gslot-pic">${icon(s)}</span><span class="wr-gslot-txt"><small>${esc(SLOT_NAMES[s])}</small><b>${it ? esc(itemName(data.items, it)) : 'Empty'}</b><em>${esc(slotGives(data, h, s))}</em></span>`;
      if (b) { el.dataset.iconBase = b.id; el.dataset.iconPx = '44'; } else delete el.dataset.iconBase;
    });
    root.querySelector('.wr-doll-cls').textContent = `Level ${n(h.level)} ${CLASS_NAMES[h.cls]}`;
    root.querySelector('.wr-bag-count').textContent = `${n(h.bag.length)} of ${n(BAG_SIZE)}`;
    root.querySelector('.wr-inv-gold').textContent = n(h.gold);
    // the hero's look switches (a Tabard preset's display toggles; the armour still counts when hidden)
    const d = displayOfHero(h), sw = (k, label, on, tip) => `<button type="button" class="wr-look-btn${on ? ' on' : ''}" data-look="${k}" aria-pressed="${on}" data-tip="${esc(tip)}">${icon(on ? 'check' : 'close')}<span>${esc(label)}</span></button>`;
    root.querySelector('.wr-look-row').innerHTML = `<span class="wr-look-label">Show</span>${sw('helm', 'Helmet', d.showHelm, 'Off: the helmet still counts, only the hair shows')}${sw('cape', 'Cape', d.showCape, 'Off: the cape still counts, it is just not drawn')}${d.showHelm ? sw('face', 'Face open', d.faceOpen, 'A visor tips up and a mask comes down to the neck. Closed great helms stay shut') : ''}`;
    // chips with counts
    const count = s => (s ? h.bag.filter(it => baseOf(data.items, it)?.slot === s).length : h.bag.length);
    root.querySelector('.wr-fchips').innerHTML = CHIPS.map(([id, label, s]) => `<button type="button" class="wr-fchip${filter === id ? ' on' : ''}" data-chip="${id}" aria-pressed="${filter === id}">${s ? icon(s) : ''}<span>${esc(label)}</span><b>${n(count(s))}</b></button>`).join('');
    const list = h.bag.filter(shown);
    const empties = filter === 'all' ? Math.max(0, Math.min(6, BAG_SIZE - h.bag.length)) : 0;
    root.querySelector('.wr-bag').innerHTML = list.length || empties
      ? list.map(cellHtml).join('') + Array.from({ length: empties }, () => '<i class="wr-cell wr-cell-empty"></i>').join('')
      : `<p class="wr-dim wr-bag-none">No ${esc(CHIPS.find(c => c[0] === filter)[1].toLowerCase())} in your bag.</p>`;
    app.render?.paintItemIcons(root, data);      // optional: no 3D view → the tinted slot glyphs stay
    sheet(); detail();
  }
  /** The six numbers; with a bag item picked, what wearing it would change (green / red). */
  function sheet() {
    // R7: the numbers carry the boons and costs of the hero's choices in the act they stand in (listed under them)
    const boons = boonsFor(data, h.story?.flags || {}, actHere(data, h)), hb = { ...h, boons };
    const rows = sheetRows(data.classes, data.items, hb, app.T).filter(r => SHOWN.includes(r.k));
    const regen = sheetRows(data.classes, data.items, hb, app.T).find(r => r.k === 'regen');
    let after = null;
    const it = sel?.uid && h.bag.find(x => x.uid === sel.uid);
    if (it && canUse(data.items, h.cls, it)) { const b = baseOf(data.items, it); after = heroStats(data.classes, data.items, { cls: h.cls, level: h.level, gear: { ...h.gear, [b.slot]: it }, boons }); }
    root.querySelector('.wr-sheetstats').innerHTML = `<h3>${icon('info')}${mates.length > 1 ? `${esc(h.name)}’s numbers` : 'Your numbers'}</h3><div class="wr-stats">${rows.map(r => {
      const d = after ? Math.round(((after[r.k] || 0) - r.total) * 10) / 10 : 0;
      // R7: what a choice adds or takes is its own part of the sum (the thorn-mark's −10% health…)
      const bo = Math.round((r.total - r.base - r.gear) * 10) / 10;
      const parts = r.gear || bo ? `${statAmount(r.k, r.base, { sign: false })}${r.gear ? ` <i class="${r.gear > 0 ? 'wr-up' : 'wr-down'}">${statAmount(r.k, r.gear)}</i>` : ''}${bo ? ` <i class="${bo > 0 ? 'wr-up' : 'wr-down'}">${statAmount(r.k, bo)}</i>` : ''}` : '';
      const text = r.k === 'hp' && regen?.total ? `${r.text ? r.text + '. ' : ''}${regen.text}` : r.text;
      const tip = `<b>${esc(r.name)} ${statAmount(r.k, r.total, { sign: false })}</b>${r.gear ? `<br>${statAmount(r.k, r.base, { sign: false })} from your level, ${statAmount(r.k, r.gear)} from gear` : ''}${bo ? `<br>${statAmount(r.k, bo)} from your choices` : ''}${text ? `<br>${esc(text)}` : ''}${d ? `<br>Wearing the picked item: ${statAmount(r.k, d)}` : ''}`;
      const open = openStat === r.k;
      return `<button type="button" class="wr-stat${r.gear > 0 ? ' wr-stat-up' : r.gear < 0 ? ' wr-stat-down' : ''}${open ? ' open' : ''}" data-stat="${r.k}" aria-expanded="${open}" data-tip-html="${esc(tip)}"><span class="wr-stat-name">${esc(r.name)}</span><span class="wr-stat-val"><b>${statAmount(r.k, r.total, { sign: false })}</b>${parts ? ` <span class="wr-parts">(${parts})</span>` : ''}${d ? ` <em class="${d > 0 ? 'wr-up' : 'wr-down'}">${statAmount(r.k, d)}</em>` : ''}</span><span class="wr-stat-more">${esc(text || (r.gear ? `${statAmount(r.k, r.gear)} from gear` : 'From your level'))}</span></button>`;
    }).join('')}</div>${boonsNow(data, h)}`;
  }
  /** What wearing an item changes on your four buttons: "Defend: Dodge → Block", "Spell: Ground Slam → Iron Gale". */
  function changesHtml(it) {
    const b = baseOf(data.items, it); if (!b || !canUse(data.items, h.cls, it)) return '';
    const after = { ...h, gear: { ...h.gear, [b.slot]: it } };
    const was = slotGives(data, h, b.slot), now = slotGives(data, after, b.slot);
    if (b.slot !== 'offhand' && b.slot !== 'trinket') return '';
    return was === now ? `<p class="wr-gives wr-gives-same">${givesPic(b)}<span>${esc(now)} — the same as now</span></p>`
      : `<p class="wr-gives">${givesPic(b)}<span>${esc(was)} <b>→</b> <strong>${esc(now.replace(/^[^:]+: /, ''))}</strong></span></p>`;
  }
  function detail() {
    const box = root.querySelector('.wr-inv-detail');
    if (!sel) { box.innerHTML = `<p class="wr-dim">Pick something in your bag or on your hero. Each slot drives one thing: <b>Armour</b> — ${esc(SLOT_JOB.armour.toLowerCase())}; <b>Weapon</b> — ${esc(SLOT_JOB.weapon)}; <b>Off hand</b> — ${esc(SLOT_JOB.offhand)}; <b>Trinket</b> — ${esc(SLOT_JOB.trinket.toLowerCase())}.</p>`; return; }
    if (sel.slot) {
      const it = h.gear[sel.slot];
      box.innerHTML = `<div class="wr-compare wr-compare-one"><div><h4>${esc(SLOT_NAMES[sel.slot])} · ${esc(slotGives(data, h, sel.slot))}</h4>${itemCardHtml(data.items, it, { cls: h.cls, expand: true })}</div></div>
        <div class="wr-inv-acts">${it ? `<button type="button" class="wr-btn" data-act="unequip" ${h.bag.length >= BAG_SIZE ? 'disabled' : ''}>${icon('bag')}<span>Take off</span></button>${h.bag.length >= BAG_SIZE ? '<p class="wr-why">Your bag is full</p>' : ''}${giveHtml(true)}` : `<p class="wr-dim">Nothing worn here. Pick a piece below — the <b>${esc(CHIPS.find(c => c[0] === sel.slot)?.[1] || '')}</b> chip shows them.</p>`}</div>`;
      return;
    }
    const it = h.bag.find(x => x.uid === sel.uid); if (!it) { sel = null; return detail(); }
    const b = baseOf(data.items, it), ok = canUse(data.items, h.cls, it), worn = h.gear[b.slot];
    box.innerHTML = `${changesHtml(it)}
      <div class="wr-compare">
        <div><h4>In your bag</h4>${itemCardHtml(data.items, it, { cls: h.cls, vs: worn, expand: true, price: sellPrice(data.items, it), priceLabel: 'Sells for' })}</div>
        <div><h4>You wear (${esc(SLOT_NAMES[b.slot])})</h4>${itemCardHtml(data.items, worn, { cls: h.cls, expand: true })}</div>
      </div>
      <div class="wr-inv-acts">
        <button type="button" class="wr-btn wr-primary" data-act="equip" ${ok ? '' : 'disabled'}>${icon('check')}<span>Wear it</span></button>
        <button type="button" class="wr-btn wr-ghost" data-act="sell">${icon('gold')}<span>Sell for ${n(sellPrice(data.items, it))} gold</span></button>
        ${giveHtml(false)}
        ${ok ? '' : `<p class="wr-why">${esc(b.cls.map(c => CLASS_NAMES[c]).join(', '))} only</p>`}
      </div>`;
  }
  /** Give buttons, one per other hero in the party; a full bag says so on the button (rule 10). */
  function giveHtml(worn) {
    return mates.filter(m => m.hero !== h).map(m => {
      const full = m.hero.bag.length >= BAG_SIZE;
      return `<button type="button" class="wr-btn wr-give" data-give="${esc(m.hero.id)}" style="--pc:${m.color || 'var(--amber)'}" ${full ? 'disabled' : ''}>${icon('swap')}<span>${full ? `${esc(m.hero.name)}’s bag is full` : `${worn ? 'Take off and give' : 'Give'} to ${esc(m.hero.name)}`}</span></button>`;
    }).join('');
  }
  /** In a chapter, the hero on the street wears the change at once — numbers, spell and Defend (local play; online it
   *  counts from the next chapter). */
  function applyLive() {
    look(); onChange?.();
    if (!live) return;
    const s = app.session; if (!s || s.online) return;
    const slot = (app.party || []).find(p => p.heroId === h.id), e = slot && s.G.heroes.find(x => x.pid === slot.pid); if (!e) return;
    regear(s.G, e, h.gear);
    e.preset = h.preset;     // (the body is drawn from gear + preset: the new gear shows at once)
  }
  root.addEventListener('click', async e => {
    const tab = e.target.closest('[data-hero]');
    if (tab) { const m = mates.find(x => x.hero.id === tab.dataset.hero); if (m && m.hero !== h) { h = m.hero; sel = null; app.audio.play('ui.tab'); look(); draw(); root.querySelector(`[data-hero="${CSS.escape(h.id)}"]`)?.focus({ preventScroll: true }); } return; }
    const st = e.target.closest('[data-stat]');
    if (st) { openStat = openStat === st.dataset.stat ? null : st.dataset.stat; sheet(); root.querySelector(`[data-stat="${st.dataset.stat}"]`)?.focus({ preventScroll: true }); return; }
    const ch = e.target.closest('[data-chip]');
    if (ch) { filter = ch.dataset.chip; app.audio.play('ui.tab'); if (sel?.uid && !h.bag.some(x => x.uid === sel.uid && shown(x))) sel = null; draw(); root.querySelector(`[data-chip="${filter}"]`)?.focus({ preventScroll: true }); return; }
    const lk = e.target.closest('[data-look]');
    if (lk) { heroLookFlip(app, lk.dataset.look, h); app.audio.play('ui.click'); look(); draw(); root.querySelector(`[data-look="${lk.dataset.look}"]`)?.focus({ preventScroll: true }); return; }
    const gv = e.target.closest('[data-give]');
    if (gv) {
      const to = mates.find(x => x.hero.id === gv.dataset.give)?.hero;
      const it = to && giveItem(h, to, sel?.slot ? { slot: sel.slot } : { uid: sel?.uid });
      if (it) { app.audio.play('equip'); app.note(`${itemName(data.items, it)} is in ${to.name}’s bag now.`); sel = null; app.saveNow(); applyLive(); draw(); }
      return;
    }
    const c = e.target.closest('[data-uid]'); if (c) { sel = { uid: c.dataset.uid }; app.audio.play('ui.click'); draw(); root.querySelector('.wr-inv-detail [data-act]')?.scrollIntoView?.({ block: 'nearest' }); return; }
    const s = e.target.closest('[data-slot]');
    if (s) { sel = { slot: s.dataset.slot }; if (filter !== 'all' && filter !== s.dataset.slot) filter = s.dataset.slot; app.audio.play('ui.click'); draw(); return; }
    const a = e.target.closest('[data-act]'); if (!a) return;
    if (a.dataset.act === 'equip' && sel?.uid) { if (equip(data, h, sel.uid)) { app.audio.play('equip'); sel = null; } }
    else if (a.dataset.act === 'unequip' && sel?.slot) { if (unequip(h, sel.slot)) { app.audio.play('equip'); sel = null; } }
    else if (a.dataset.act === 'sell' && sel?.uid) {
      const it = h.bag.find(x => x.uid === sel.uid); if (!it) return;
      if (['storied', 'legendary'].includes(it.rarity) && !(await ask({ title: `Sell ${itemName(data.items, it)}?`, text: `It is ${it.rarity === 'legendary' ? 'Legendary' : 'Storied'}. The Peddler pays ${n(sellPrice(data.items, it))} gold and it is gone for good.`, ok: 'Sell it', danger: true }))) return;
      h.bag = h.bag.filter(x => x.uid !== it.uid); h.gold += sellPrice(data.items, it); app.audio.play('coin'); sel = null;
    }
    app.saveNow(); applyLive(); draw();
  });
  draw();
  return sh;
}
