// R7: what a hero's choices with a price hold for them, in words — the map's details panel (for the chosen place) and
// the Bag's numbers (for where the hero stands now). One printer, so the two never disagree (lessons rule 33).
//
//   choiceHere(data, chapterId)        → true when a choice with a price is asked in this chapter
//   choiceLines(data, hero, chapter)   → [{ cls: 'gain' | 'cost' | 'story', text, from }] for that chapter
//   choicesFor(data, hero, chapter)    → the map panel's block (html), '' when there is nothing
//   boonsNow(data, hero)               → the block for the Bag (the act the hero stands in)
import { esc } from './text.js';
import { boonsFor, effectText, effectGood, optionOf, choiceOf, askedIn, cond } from '../sim/choices.js';
import { progressOf } from '../sim/route.js';

export function choiceHere(data, chapterId) {
  const C = data.choices?.choices || {};
  return Object.values(C).some(c => askedIn(c, chapterId));
}
/** Every `if` a chapter's data carries (sections, squads, helpers, boosts): the choices that shape it. */
function condsOf(ch) {
  const out = [];
  for (const s of ch.sections || []) { if (s.if) out.push(s.if); for (const q of s.squads || []) if (q.if) out.push(q.if); for (const h of s.helpers || []) if (h.if) out.push(h.if); }
  for (const b of ch.boost || []) if (b.if) out.push(b.if);
  return out;
}
export function choiceLines(data, hero, ch) {
  const flags = hero?.story?.flags || {}, out = [];
  for (const b of boonsFor(data, flags, ch.act || 1)) {
    const o = optionOf(data, b.choice, b.option);
    out.push({ cls: effectGood(b.e) ? 'gain' : 'cost', text: effectText(data, b.e), from: o?.label || '' });
  }
  // a chapter the world's choices change (the lead hero's / the host's): say which and how
  const seen = new Set();
  for (const c of condsOf(ch)) {
    const id = c.replace(/^!/, '').split(/[=|]/)[0];
    if (seen.has(id) || !flags[id]) continue;
    seen.add(id);
    const o = optionOf(data, id, flags[id]); if (!o) continue;
    const holds = cond(flags, c);
    const txt = [...(o.gains || []), ...(o.costs || [])].find(e => e.text && /fewer|harder|beside you|squad/i.test(e.text))?.text;
    if (txt && (holds || /fewer/i.test(txt))) out.push({ cls: /harder|one more/i.test(txt) ? 'cost' : 'gain', text: txt, from: o.label });
  }
  return out;
}
const lineHtml = l => `<li class="wr-cx-${l.cls}"><b>${l.cls === 'gain' ? '+' : '−'}</b><span>${esc(l.text)}${l.from ? ` <small class="wr-dim">(${esc(l.from)})</small>` : ''}</span></li>`;
export function choicesFor(data, hero, ch) {
  const L = choiceLines(data, hero, ch);
  return L.length ? `<p class="wr-boons-h">Your choices, here</p><ul class="wr-boons">${L.map(lineHtml).join('')}</ul>` : '';
}
/** The act the hero stands in now (their place on their own road). */
export function actHere(data, hero) {
  const P = progressOf(data, hero?.story || {});
  return data.chapters.chapters.find(c => c.id === P.route[P.reached])?.act || 1;
}
export function boonsNow(data, hero) {
  const act = actHere(data, hero), L = choiceLines(data, hero, { act, sections: [] });
  return L.length ? `<p class="wr-boons-h">From your choices (now)</p><ul class="wr-boons">${L.map(lineHtml).join('')}</ul>` : '';
}
/** × the Peddler's asking price for this hero now (a purse kept, a purse given back). */
export function priceK(data, hero) {
  const act = actHere(data, hero);
  return Math.max(0.5, 1 + boonsFor(data, hero?.story?.flags || {}, act).filter(b => b.boon === 'price').reduce((a, b) => a + b.k, 0));
}
export { choiceOf };
