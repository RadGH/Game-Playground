// Linked words in cards (owner report #176, 2026-11-28: "a way to select these words to see another tooltip of more
// details … use this wiki-tag link system throughout to add dynamic information without cramming the screen").
//
// The rules mark a word in card text as [[id|Label]] (js/rules/terms.js term()). tipCard() draws every mark through
// termsHtml(): in a card that sits in a window (the bag's, shop's, spellbook's, class tree's panes) it is a real button
// with a dotted underline — hover it (mouse), tap it (touch), Enter or the pad's A on it — and a second small card opens
// beside it with the word's details from data/glossary.json plus the live parts (your training and where to get it, an
// attribute's numbers for you, a rarity's enhanced range). In the floating hover tooltip (it follows the pointer and can
// not be clicked) the word is drawn underlined but inert; picking the thing puts the same card in the window's pane.
// Esc, the pad's B, tapping elsewhere or moving the mouse away closes the small card. A word inside it opens that word
// in the same place (one card at a time). No browser popups (lessons rule 1).
//
//   termsHtml(escapedText, { live })   card text (already HTML-escaped) with its marks drawn
//   installTerms(app, { card, attr })  once at boot (tip.js installTips): card = tipCard, attr = describeAttr
//   termModel(app, id)                 the word's card model (describe.js shape) or null
//   openTerm(el) / closeTerm()         open the card for a .ow-term button / close it (→ true if one was open)
import { TERM_RE } from '../../rules/terms.js';
import { trainingWays, profSources } from '../../rules/proficiency.js';
import { fmt } from '../../../../../shared/format.js';

/** The marks in `html` (text that went through esc() already) as linked words. */
export function termsHtml(html, { live = true } = {}) {
  return String(html ?? '').replace(TERM_RE, (_, id, label) => {
    const text = label ?? id.split(':').pop();
    return live ? `<button type="button" class="ow-term" data-term="${id}">${text}</button>` : `<span class="ow-term is-inert">${text}</span>`;
  });
}

let APP = null, CARD = null, ATTR = null;
let box = null, anchor = null, anchorKey = null, pinned = false, hoverT = 0, leaveT = 0, raf = 0;

const blank = extra => ({ title: '', kind: '', rows: [], lines: [], auras: [], how: [], compare: [], next: null, needs: [], reqs: [], ...extra });
const ATTR_KEYS = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const ELEMENT = { physical: 'Physical', fire: 'Fire', ice: 'Frost', lightning: 'Lightning', arcane: 'Arcane', shadow: 'Shadow', holy: 'Holy', nature: 'Nature', poison: 'Poison' };
const RARITY = { normal: 'Common', magic: 'Magic', rare: 'Rare', legendary: 'Legendary', unique: 'Unique', set: 'Set piece' };
const pct = v => `${fmt(Math.round(v * 100))}%`;

/** A linked word's card: describe.js shape, with this hero's live numbers where the word has them. */
export function termModel(app, id) {
  const rules = app?.rules;
  if (!rules) return null;
  const G = rules.data.glossary || {}, char = app.me?.char || app.draftChar || null;
  const [fam, key] = id.includes(':') ? id.split(':') : [null, id];
  if (fam === 'prof') {
    const P = rules.data.proficiency, name = P.names[key];
    if (!name) return null;
    const m = blank({ title: name, kind: 'Training', lines: [G.training?.[key]].filter(Boolean) });
    const need = P.attrNeeds?.armour?.[key] || null;
    const AN = rules.data.attributes.names;
    if (need?.base) m.lines.push(`Each piece also asks for ${fmt(need.base)} ${[].concat(need.stat).map(k => `[[attr:${k}|${AN[k]}]]`).join(' or ')} or more (1 more for every ${fmt(P.attrNeeds.perLevels || 4)} [[ilvl|item levels]]).`);
    if ((P.always || []).includes(key)) m.lines.push('Everyone has it.');
    else {
      const ways = trainingWays(rules, key);
      if (ways.length) m.lines.push(`Learn it from ${ways.slice(0, -1).join(', ')}${ways.length > 1 ? ' or ' : ''}${ways[ways.length - 1]}.`);
      const have = char ? profSources(rules, char)[key] : null;
      if (char) m.reqs.push(have ? { text: `You have it (${have.join(', ')})`, ok: true } : { text: 'You do not have it yet', ok: false });
    }
    return m;
  }
  if (fam === 'attr' && ATTR_KEYS.includes(key)) return char && ATTR ? ATTR(rules, char, key) : blank({ title: rules.data.attributes.names[key], kind: 'Attribute', lines: [rules.data.attributes.blurbs?.[key] || ''] });
  if (fam === 'el') {
    if (!ELEMENT[key]) return null;
    return blank({ title: `${ELEMENT[key]} damage`, kind: 'Damage kind', lines: [(G.elements?.[key] || '').replace('Armour', '[[armour|Armour]]').replace('Magic resistance', '[[magicResist|Magic resistance]]')] });
  }
  if (fam === 'rarity') {
    if (!RARITY[key]) return null;
    const m = blank({ title: RARITY[key], kind: 'Rarity', lines: [G.rarity?.[key] || ''] });
    const en = rules.data.lootTables?.power?.enhanced?.[key];
    if (en) m.rows.push({ label: '[[enhanced|Enhanced]]', value: `+${pct(en[0])} to +${pct(en[1])}` });
    const gate = rules.data.proficiency.attrNeeds?.levelGate?.[key];
    if (gate != null) m.rows.push({ label: 'Level asked', value: `${fmt(gate)} below its item level` });
    return m;
  }
  if (fam === 'status') {
    const s = G.statuses?.[key];
    return s ? blank({ title: s.title, kind: 'Status', lines: s.lines || [] }) : null;
  }
  const t = G.terms?.[key];
  return t ? blank({ title: t.title, kind: t.kind || '', lines: t.lines || [] }) : null;
}

function ensureBox() {
  if (box) return box;
  box = document.createElement('div');
  box.className = 'ow-termcard';
  box.hidden = true;
  box.setAttribute('role', 'dialog');
  box.addEventListener('pointerenter', () => clearTimeout(leaveT));
  box.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !pinned) leaveT = setTimeout(closeTerm, 220); });
  document.body.append(box);
  return box;
}

function place() {
  if (!box || box.hidden || !anchor) return;
  const r = anchor.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, vw = innerWidth, vh = innerHeight;
  let left = Math.min(Math.max(8, r.left), vw - w - 8), top = r.bottom + 6;
  if (top + h > vh - 8) top = r.top - h - 6;                  // no room under the word: above it
  if (top < 8) top = Math.max(8, vh - h - 8);
  box.style.left = `${Math.round(Math.max(8, left))}px`;
  box.style.top = `${Math.round(top)}px`;
}

/** Open the card of the linked word `el` (a .ow-term button). `pin` keeps it open when the mouse leaves. */
export function openTerm(el, { pin = false } = {}) {
  const id = el?.dataset?.term;
  if (!id || !APP || !CARD) return false;
  let m = null;
  try { m = termModel(APP, id); } catch (e) { console.warn('term', id, e); }
  if (!m) return false;
  const b = ensureBox();
  anchor?.classList.remove('is-open');
  anchor = el; anchorKey = id; pinned = pin;
  el.classList.add('is-open');
  b.innerHTML = CARD(m, { live: true });
  b.dataset.term = id;
  b.setAttribute('aria-label', m.title || 'Details');
  b.setAttribute('data-pad-capture', '1');   // the pad's A / B / d-pad belong to this card while it is open (padnav.js skips)
  b.hidden = false; b.style.left = '-9999px'; b.style.top = '0px';
  place();
  b.classList.add('show');
  padWatch();
  return true;
}

/** Close the small card. → true when one was open. */
export function closeTerm() {
  clearTimeout(hoverT); clearTimeout(leaveT); cancelAnimationFrame(raf);
  if (!box || box.hidden) return false;
  box.hidden = true; box.classList.remove('show'); box.removeAttribute('data-pad-capture'); box.replaceChildren();
  anchor?.classList.remove('is-open');
  anchor = null; anchorKey = null; pinned = false;
  return true;
}
export const termOpen = () => !!box && !box.hidden;

// a controller: while the card is open padnav leaves the pad alone (data-pad-capture); B or A (pressed and let go
// while the card is open) or any direction closes it. The press that opened the card is still held at first: it counts
// only once it has been let go and pressed again.
function padWatch() {
  cancelAnimationFrame(raf);
  let was = null;
  const tick = () => {
    if (!termOpen()) return;
    raf = requestAnimationFrame(tick);
    // the word was redrawn under the card (a window re-rendered): follow the new copy, or close
    if (anchor && !anchor.isConnected) {
      const again = [...document.querySelectorAll('.ow-term[data-term]')].find(n => n.dataset.term === anchorKey && n.getClientRects().length);
      if (again) { anchor = again; again.classList.add('is-open'); place(); } else { closeTerm(); return; }
    }
    const pad = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected);
    if (!pad) return;
    const B = i => !!pad.buttons[i]?.pressed, ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
    const now = { a: B(0), b: B(1), dir: B(12) || B(13) || B(14) || B(15) || Math.abs(ax) > 0.6 || Math.abs(ay) > 0.6 };
    if (!was) { was = now; return; }
    if ((was.a && !now.a && was.aFresh) || (was.b && !now.b && was.bFresh) || (now.dir && !was.dir)) { closeTerm(); return; }
    now.aFresh = now.a && (was.aFresh || !was.a);
    now.bFresh = now.b && (was.bFresh || !was.b);
    was = now;
  };
  raf = requestAnimationFrame(tick);
}

/** Once at boot. `card(model, { live })` draws a card (tip.js tipCard); `attr(rules, char, key)` an attribute model. */
export function installTerms(app, { card, attr } = {}) {
  if (APP) return;
  APP = app; CARD = card; ATTR = attr;
  const termOf = n => n?.closest?.('.ow-term[data-term]') || null;
  // mouse: hover a word (a short wait so passing over it does nothing); leaving it and the card closes it
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse') return;
    const t = termOf(e.target);
    if (!t) return;
    clearTimeout(leaveT);
    if (t === anchor) return;
    clearTimeout(hoverT);
    hoverT = setTimeout(() => openTerm(t), 140);
  }, true);
  document.addEventListener('pointerout', e => {
    if (e.pointerType !== 'mouse') return;
    const t = termOf(e.target);
    if (!t) return;
    if (t !== anchor) { clearTimeout(hoverT); return; }
    if (box?.contains(e.relatedTarget) || pinned) return;
    leaveT = setTimeout(closeTerm, 220);
  }, true);
  // a tap, a click, Enter / Space, the pad's A (padnav clicks): open it and keep it open; again on the same word closes
  document.addEventListener('click', e => {
    const t = termOf(e.target);
    if (!t) return;
    e.preventDefault(); e.stopPropagation();    // the word sits in a card, never part of the button around it
    clearTimeout(hoverT);                        // the hover that led to this click must not reopen it unpinned
    if (t === anchor && pinned) { closeTerm(); return; }
    openTerm(t, { pin: true });
  }, true);
  // anywhere else: close (a press inside the card leaves it open, so its own words can be followed)
  document.addEventListener('pointerdown', e => {
    if (!termOpen()) return;
    if (box.contains(e.target) || termOf(e.target)) return;
    closeTerm();
  }, true);
  // Esc closes the card before it closes the window under it (this runs before the window kit's Esc: registered first)
  addEventListener('keydown', e => { if (e.key === 'Escape' && termOpen()) { e.preventDefault(); e.stopImmediatePropagation(); closeTerm(); } }, true);
  // keyboard focus moving onto a word opens it (Tab); moving away closes it
  document.addEventListener('focusin', e => {
    const t = termOf(e.target);
    if (t && t !== anchor && t.matches(':focus-visible')) openTerm(t);
    else if (!t && termOpen() && !pinned && !box.contains(e.target)) closeTerm();
  });
  addEventListener('scroll', e => { if (termOpen() && !box.contains(e.target)) { if (anchor && e.target.contains?.(anchor)) place(); } }, true);
  addEventListener('resize', () => place());
}
