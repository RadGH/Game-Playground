// R7 (owner 2026-12-16: "Choices could effect outcome or grant benefits for trade off"): the choice card. One designed
// screen for every choice with a price (data/choices.json): who asks (portrait), where, the question, and two or three
// options side by side (stacked on a phone), each saying in numbers what you GAIN (green) and what it COSTS (red), how
// long it lasts, and the later scene it changes (gold). It opens over a story scene (js/ui/story.js, the online scene)
// or over the street when a hero uses a spot (js/ui/play.js).
//
//   const cx = openChoice(app, { choiceId, hero, host, scheme, ownKeys, canCancel, onPick(optionId), onCancel() })
//   cx.move(±1)  cx.pick()  cx.cancel()  cx.close()  cx.open
// Controls: tap / click an option; keys ← → (↑ ↓) to look, Enter / Space / E to choose, Esc for "Not now" (spots only);
// controller: the stick or d-pad to look, A / Y to choose, B for "Not now". In the play screen the four-button readers
// drive move / pick / cancel (ownKeys: false), so a key is never read twice.
import { icon } from './icons.js';
import { esc } from './text.js';
import { keyLabel, SCHEMES, schemeFor } from '../input/bindings.js';
import { choiceOf, effectText, effectGood } from '../sim/choices.js';
import { hp as n } from '../../../../shared/format.js';

/** The card's lines for one option: [{ cls: 'gain' | 'cost' | 'story', text }] (also read by tests). */
export function optionLines(data, o) {
  const out = [];
  for (const e of o.gains || []) out.push({ cls: effectGood(e) ? 'gain' : 'cost', text: effectText(data, e) });
  for (const e of o.costs || []) out.push({ cls: 'cost', text: effectText(data, e) });
  if (o.story) out.push({ cls: 'story', text: o.story });
  return out;
}
/** Why an option can't be picked right now (or null): too little gold for a payment. */
export function optionBlocked(o, hero) {
  if (o.needGold && (hero?.gold || 0) < o.needGold) return `Needs ${n(o.needGold)} gold — you have ${n(hero?.gold || 0)}`;
  return null;
}
/** A one-off gain already taken on an earlier play of this chapter. */
export const alreadyTaken = (choiceId, o, hero) => (hero?.story?.got || []).includes(`${choiceId}:${o.id}`) && [...(o.gains || [])].some(e => e.item || (e.gold != null && e.gold > 0));

export function openChoice(app, { choiceId, hero = null, host = null, scheme = 'kb', ownKeys = true, canCancel = false, onPick = () => {}, onCancel = () => {}, kicker = null }) {
  const { data } = app, C = choiceOf(data, choiceId);
  if (!C) { onCancel(); return { open: false, move() {}, pick() {}, cancel() {}, close() {} }; }
  const el = document.createElement('div');
  el.className = 'wr-cx';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'wr-cx-title');
  const sch = SCHEMES[schemeFor(scheme)];
  const k = a => (scheme === 'touch' ? '' : keyLabel(scheme, a));
  const pickKey = scheme === 'pad' ? 'A' : scheme === 'touch' ? '' : sch?.mouse ? keyLabel(scheme, 'spell') || 'Enter' : k('attack') || 'Enter';
  const backKey = scheme === 'pad' ? 'B' : scheme === 'touch' ? '' : 'Esc';
  const opts = C.options;
  el.innerHTML = `<div class="wr-cx-box">
    <header class="wr-cx-head">
      <div class="wr-portrait wr-portrait-md wr-cx-face">${C.who ? '<span class="wr-portrait-wait"></span>' : `<span class="wr-cx-sign">${icon(opts[0]?.pic || 'star')}</span>`}</div>
      <div class="wr-cx-words">
        <p class="wr-kicker">${esc(kicker || C.place || 'A choice')}${hero ? ` · ${esc(hero.name)} chooses` : ''}</p>
        <h2 id="wr-cx-title">${esc(C.title)}</h2>
        <p class="wr-cx-prompt">${esc(C.prompt)}</p>
      </div>
    </header>
    <div class="wr-cx-opts" style="--n:${opts.length}">${opts.map((o, i) => {
      const lines = optionLines(data, o), why = optionBlocked(o, hero), taken = alreadyTaken(choiceId, o, hero);
      return `<button type="button" class="wr-cx-opt" data-pick="${esc(o.id)}" data-i="${i}"${why ? ' aria-disabled="true"' : ''}>
        <span class="wr-cx-top"><span class="wr-cx-pic">${icon(o.pic || 'star')}</span><b class="wr-cx-label">${esc(o.label)}</b></span>
        <small class="wr-cx-blurb">${esc(o.blurb || '')}</small>
        <ul class="wr-cx-lines">${lines.map(l => `<li class="wr-cx-${l.cls}"><span class="wr-cx-mark" aria-hidden="true">${l.cls === 'gain' ? '+' : l.cls === 'cost' ? '−' : '★'}</span><span>${esc(l.text)}</span><span class="wr-sr"> (${l.cls === 'gain' ? 'gain' : l.cls === 'cost' ? 'cost' : 'story'})</span></li>`).join('')}</ul>
        ${taken ? '<span class="wr-cx-note">Taken on an earlier visit: no second helping</span>' : ''}
        ${why ? `<span class="wr-cx-need">${esc(why)}</span>` : `<span class="wr-cx-go">Choose${pickKey ? ` <kbd>${esc(pickKey)}</kbd>` : ''}</span>`}
      </button>`;
    }).join('')}</div>
    <footer class="wr-cx-foot">
      <span class="wr-cx-hint">${scheme === 'touch' ? 'Tap an option to choose it' : `${scheme === 'pad' ? 'Stick or d-pad' : '← →'} to look · ${esc(pickKey || 'Enter')} to choose`}</span>
      ${canCancel ? `<button type="button" class="wr-btn wr-small wr-ghost" data-cx="cancel">${icon('back')}<span>Not now</span>${backKey ? `<kbd>${esc(backKey)}</kbd>` : ''}</button>` : ''}
    </footer>
  </div>`;
  (host || app.ui).append(el);
  if (C.who) {
    const sp = data.story.speakers[C.who];
    if (sp && (sp.boss || sp.look)) app.portrait({ who: C.who }, 160).then(url => { const f = el.querySelector('.wr-cx-face'); if (url && f?.isConnected) f.innerHTML = `<img src="${url}" alt="">`; });
  }
  const buttons = [...el.querySelectorAll('.wr-cx-opt')];
  let at = Math.max(0, buttons.findIndex(b => !b.hasAttribute('aria-disabled'))), open = true;
  const focus = () => { buttons.forEach((b, i) => b.classList.toggle('on', i === at)); buttons[at]?.focus({ preventScroll: false }); };
  function move(d) { if (!open) return; at = (at + d + buttons.length) % buttons.length; app.audio?.play?.('ui.click'); focus(); }
  function pickAt(i) {
    if (!open) return;
    const b = buttons[i]; if (!b) return;
    if (b.hasAttribute('aria-disabled')) { b.classList.remove('wr-cx-shake'); void b.offsetWidth; b.classList.add('wr-cx-shake'); app.audio?.play?.('ui.error'); return; }
    close(); app.audio?.play?.('quest.complete'); onPick(b.dataset.pick);
  }
  function cancel() { if (!open || !canCancel) return; close(); onCancel(); }
  function close() { if (!open) return; open = false; removeEventListener('keydown', onKey, true); el.remove(); }
  function onKey(e) {
    if (document.querySelector('.wr-sheet, .modal')) return;
    const c = e.code;
    if (c === 'ArrowRight' || c === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); move(1); }
    else if (c === 'ArrowLeft' || c === 'ArrowUp') { e.preventDefault(); e.stopPropagation(); move(-1); }
    else if (c === 'Enter' || c === 'Space' || c === 'KeyE') { e.preventDefault(); e.stopPropagation(); pickAt(at); }
    else if (c === 'Escape' || c === 'Backspace') { e.preventDefault(); e.stopPropagation(); cancel(); }
    else if (/^Digit[1-3]$/.test(c)) { e.preventDefault(); pickAt(+c.slice(5) - 1); }
  }
  if (ownKeys) addEventListener('keydown', onKey, true);
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-pick]'); if (b) { at = +b.dataset.i; return pickAt(at); }
    if (e.target.closest('[data-cx="cancel"]')) cancel();
  });
  el.addEventListener('focusin', e => { const b = e.target.closest('[data-pick]'); if (b) { at = +b.dataset.i; buttons.forEach((x, i) => x.classList.toggle('on', i === at)); } });
  setTimeout(focus, 30);
  return { get open() { return open; }, move, pick: () => pickAt(at), cancel, close, el, choiceId };
}
