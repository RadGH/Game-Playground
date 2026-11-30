// THE tooltip renderer (owner 2026-11-23: tooltips "must be standardized"). Every tooltip in the game — spells, items,
// buffs and debuffs, talents, class tree nodes, classes, skills, attributes — is a describe.js model drawn by tipCard().
// No other code writes tooltip text (lessons rule 4: one printer per sentence). In-page panel through shared/tooltip.js
// (never the browser's title=); one tooltip at a time; reachable by keyboard focus and the controller (padnav focuses
// anything with data-tip-render, rule 10).
//
// Markup: <button data-tip-render="ow" data-k="spell" data-id="cleave">           a spell (the rank you know)
//         data-k="item" data-ref="bag:i123" | "gear:chest" | "loot:k5:i9" | "shop:s3_1"   an item (app.itemRef finds it)
//         data-k="aura" data-unit="p1" data-id="bleed"   ·  data-k="talent|node|class|skill|attr" …
// Items compare against what is worn; for a ring/second ring the Shift key (or the pad's left shoulder, or the
// "Compare: Ring 2" button on touch) switches which one (game-standards §5b).
import { installTooltips, registerTip, refreshTip, hideTip } from '../../../../../shared/tooltip.js';
import { describeSpell, describeItem, describeAura, describeTalent, describeNode, describeClass, describeSkill } from '../../rules/describe.js';
import { attrBreakdown } from '../../rules/attributes.js';
import { attrTotals } from '../../rules/sheet.js';
import { fmt, sign } from '../../../../../shared/format.js';
import { esc } from './kit.js';
import { termsHtml, installTerms, closeTerm } from './terms.js';

let compareAlt = false;
export const compareSlotAlt = () => compareAlt;
export function setCompareAlt(on) { if (compareAlt !== !!on) { compareAlt = !!on; refreshTip(); } }

// Settings → Game → Advanced tooltips (default off; owner report #176: the "how it's worked out" sums show only with it)
let advanced = () => false;
export const advancedTips = () => advanced();

/**
 * One describe.js model → the card's HTML. Text may carry linked words ([[id|Label]], js/rules/terms.js): `live` draws
 * them as buttons that open their own small card (cards in a window's pane); the floating hover tooltip passes
 * live: false (it follows the pointer and cannot be clicked), so they are drawn underlined but inert there.
 */
export function tipCard(m, { hint = '', extraLines = [], live = true } = {}) {
  if (!m) return '';
  const t = s => termsHtml(esc(s), { live });
  const rank = m.rank && m.rank.max > 1 ? `<span class="tt-rank">Rank ${fmt(m.rank.now)} / ${fmt(m.rank.max)}</span>` : '';
  let h = `<div class="tt">${rank}<div class="tt-title">${esc(m.title)}</div>${m.kind ? `<div class="tt-kind">${t(m.kind)}</div>` : ''}`;
  if (m.rows?.length) h += `<dl class="tt-rows">${m.rows.map(r => `<dt>${t(r.label)}</dt><dd>${t(r.value)}</dd>`).join('')}</dl>`;
  const lines = [...(m.lines || []), ...extraLines];
  if (lines.length) h += `<div class="tt-lines">${lines.map(l => `<p>${t(l)}</p>`).join('')}</div>`;
  // D8 synergies: each node that adds to this spell, its share a point and the points in it now, then the total
  if (m.synergy?.parts?.length) h += `<div class="tt-syn"><div class="tt-syn-head"><b>Synergy</b><span class="${m.synergy.pct ? 'is-on' : ''}">${m.synergy.pct ? `+${fmt(m.synergy.pct)}% now` : 'nothing yet'}</span></div>${m.synergy.parts.map(p => `<p><span>${esc(p.name)}</span><span class="ow-dim">+${fmt(p.per)}% a point</span><span class="tt-syn-pts${p.points ? ' is-on' : ''}">${fmt(p.points)}/${fmt(p.max)}</span></p>`).join('')}</div>`;
  for (const a of m.auras || []) h += `<div class="tt-aura"><b>${t(a.name)}</b>: ${t(String(a.text || '').startsWith(`${a.name}: `) ? a.text.slice(a.name.length + 2) : a.text)}</div>`;   // the name once
  if (m.compare?.length) {
    h += `<div class="tt-cmp"><div class="tt-cmp-head">If you wear it instead</div>${m.compare.map(c => `<div class="${c.better ? 'up' : 'down'}${c.lead ? ' lead' : ''}">${esc(c.label)}: ${esc(c.now)} → ${esc(c.then)} (${esc(c.diff)})</div>`).join('')}</div>`;
  }
  if (m.next) h += `<div class="tt-next"><b>${esc(m.next.title)}</b>${m.next.needs ? ` <span class="ow-dim">(${t(m.next.needs)})</span>` : ''}${(m.next.lines || []).map(l => `<p>${t(l)}</p>`).join('')}</div>`;
  if (m.how?.length && advanced()) h += `<div class="tt-how"><b>How it's worked out</b>${m.how.map(l => `<p>${t(l)}</p>`).join('')}</div>`;
  // requirements, one short line each: met ones plain, missing ones red (report #176: "requires [plate armor]")
  if (m.reqs?.length) h += `<div class="tt-reqs">${m.reqs.map(r => `<p class="${r.ok ? 'is-ok' : 'is-bad'}">${t(r.text)}</p>`).join('')}</div>`;
  if (m.needs?.length) h += `<div class="tt-needs">${m.needs.map(t).join('<br>')}</div>`;
  if (hint) h += `<div class="tt-hint">${esc(hint)}</div>`;
  return h + '</div>';
}

// what one point above 10 gives, in player words: [unit, ×100 for fractions]
const PER = {
  heavyShare: ['% damage with heavy weapons', 100], lightShare: ['% damage with light weapons', 100], rangedShare: ['% bow and crossbow damage', 100],
  carry: [' kg carry weight', 1], critChance: ['% critical chance', 1], dodge: ['% dodge chance', 1], stamina: [' stamina', 1],
  hpFlat: [' health', 1], hpPerLevel: [' health per level', 1], mp: [' mana', 1], spellShare: ['% spell power for its schools', 100],
  healShare: ['% healing', 100], mpRegen: [' mana a second', 1], magicResist: [' magic resistance', 1], petShare: ['% companion damage', 100], priceCut: ['% off shop prices', 100],
};
const SRC = { base: 'chosen', level: 'level points', class: 'classes', gear: 'gear', bonus: 'background and talents' };
/** An attribute as a describe-shaped model: "Strength 13" with where it comes from and what it gives at that value. */
export function describeAttr(rules, char, key) {
  const A = rules.data.attributes;
  const b = attrBreakdown(rules, char)[key] || {};
  const total = attrTotals(rules, char)[key];
  const over = total - (A.average || 10);
  const per = A.perPoint?.[key] || {};
  const gives = Object.entries(per).filter(([k]) => PER[k]).map(([k, v]) => `${sign(v * PER[k][1] * over, { decimals: 1 })}${PER[k][0]}`);
  const parts = Object.entries(b).filter(([k, v]) => k !== 'total' && typeof v === 'number' && v && SRC[k]).map(([k, v]) => `${SRC[k]} ${k === 'base' ? fmt(v) : sign(v, { decimals: 0 })}`);
  const lines = [A.blurbs?.[key] || ''];
  if (gives.length) lines.push(`${over >= 0 ? 'At' : 'Below average at'} ${fmt(total)}: ${gives.join(', ')}.`);
  // where the points come from is a short row (not a sum): it stays without advanced tooltips
  return { title: `${A.names[key]} ${fmt(total)}`, kind: 'Attribute', rows: parts.length ? [{ label: 'From', value: parts.join(' · ') }] : [], lines: lines.filter(Boolean), auras: [], how: [], compare: [], next: null, needs: [], ok: true };
}

/**
 * An item (by app.itemRef ref) as the one item model: the describe.js card, compared against what you wear, with the
 * price row when given. The tooltip and the details panes of the shop / repair / trade windows both draw THIS.
 * → { m, hint, it } or null.
 */
export function itemModel(app, ref, { price = null, sell = false, label = null } = {}) {
  const rules = app.rules, char = app.me?.char || app.draftChar;
  const it = rules && char ? app.itemRef(ref) : null;
  if (!it) return null;
  let slot = null;
  if (it.slot === 'ring') slot = compareAlt ? 'ring2' : 'ring';
  if (it.type === 'weapon' && compareAlt) slot = 'offhand';
  const m = describeItem(rules, char, it, { slot: ref?.startsWith('gear:') ? ref.slice(5) : slot });
  if (price != null) m.rows = [...m.rows, { label: label || (sell ? 'Sells for' : 'Price'), value: `${fmt(+price)} gold` }];
  let hint = '';
  if (!ref?.startsWith('gear:') && (it.slot === 'ring' || it.type === 'weapon')) hint = it.slot === 'ring' ? `Comparing with ${compareAlt ? 'your second ring' : 'your first ring'} — Shift to switch` : (compareAlt ? 'Comparing with your off hand — Shift to switch' : '');
  return { m, hint, it };
}
/** The item card's HTML (the same card the tooltip shows), or ''. */
export function itemCardHtml(app, ref, opts = {}) {
  const r = itemModel(app, ref, opts);
  return r ? tipCard(r.m, { hint: opts.hint ?? r.hint }) : '';
}

/** Install the shared tooltip engine with the game's one renderer. `app` gives rules, char, unit lookups and items. */
export function installTips(app) {
  installTooltips(document);
  advanced = () => !!app.settings?.advancedTips;
  installTerms(app, { card: tipCard, attr: describeAttr });
  registerTip('ow', el => {
    const rules = app.rules, char = app.me?.char || app.draftChar;   // the creator's would-be hero before there is one
    if (!rules || !char) return null;
    const d = el.dataset;
    let m = null, hint = '';
    try {
      switch (d.k) {
        case 'spell': m = describeSpell(rules, char, d.id, { rank: d.rank ? +d.rank : null, cls: d.cls || null }); break;
        case 'item': {
          const r = itemModel(app, d.ref, { price: d.price ? +d.price : null, sell: !!d.sell });
          if (!r) return null;
          m = r.m; hint = d.hint || r.hint;
          break;
        }
        case 'aura': { const u = app.auraUnit(d.unit); if (!u) return null; m = describeAura(rules, u, d.id); break; }
        case 'talent': m = describeTalent(rules, char, d.id); break;
        case 'node': m = describeNode(rules, char, d.cls, d.id); break;
        case 'class': m = describeClass(rules, char, d.cls, { flags: app.me?.flags || [] }); break;
        case 'skill': m = describeSkill(rules, char, d.id); break;
        case 'attr': m = describeAttr(rules, char, d.id); break;
        case 'text': m = { title: d.title || '', kind: d.kind || '', rows: [], lines: [d.text || ''], auras: [], how: [], compare: [], next: null, needs: [] }; break;
        default: return null;
      }
    } catch (e) { console.warn('tooltip', d.k, d.id, e); return null; }
    const box = document.createElement('div');
    closeTerm();   // one small card at a time: a new tooltip closes a linked word's card
    box.innerHTML = tipCard(m, { hint: hint || d.hint || '', live: false });
    box.closest?.('.tipbox')?.classList.add('ow-tipbox');
    queueMicrotask(() => document.querySelector('.tipbox')?.classList.add('ow-tipbox'));
    return box;
  });
  addEventListener('keydown', e => { if (e.key === 'Shift') setCompareAlt(true); });
  addEventListener('keyup', e => { if (e.key === 'Shift') setCompareAlt(false); });
  addEventListener('blur', () => setCompareAlt(false));
}

/** data-* for a tooltip on an element (string to splice into markup). */
export function tipAttrs(k, fields = {}) {
  return `data-tip-render="ow" data-k="${esc(k)}" ${Object.entries(fields).filter(([, v]) => v != null && v !== '').map(([a, v]) => `data-${a}="${esc(v)}"`).join(' ')}`;
}
export { hideTip, refreshTip };
