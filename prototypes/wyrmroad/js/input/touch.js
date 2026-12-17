// On-screen controls for touch (one player): a stick and the four buttons in a diamond, laid out like a controller's
// face buttons (round 3, owner 2026-12-16: "just four buttons") — Light (the biggest, at the bottom), Heavy (left),
// Spell / Action (top: the spell's name, or what it does right now — "Pick up", "Talk", "Open") and Defend (right:
// "Block" with a shield, else "Dodge"). Each is 64 px or more. Phone portrait: the controls sit in their own band BELOW
// the street (nothing over the fight); landscape: in the bottom corners. iPhone: a fresh touch (no other fingers
// down) clears any pointer iOS forgot to end (lessons rule 30). The stick, the buttons and that clearing are the
// playground UI Kit's (uikit/js/touch.js).
import { icon } from '../ui/icons.js';
import { pic, defendPic, actionPic, fillActionFace } from '../ui/pictures.js';
import { esc } from '../ui/text.js';
import { createStick, bindButtons, freshTouchReset } from '../../../../uikit/js/touch.js';
import { actionOf, defendKind } from '../sim/brawl.js';

/** The four buttons: [action, label, icon, class] (the Icon Kit's coverage page reads this list). Since R5 each shows its
 * painted picture (js/ui/pictures.js: btn.attack, btn.heavy, the Defend kind, the spell); `icon` is the line fallback. */
const BTN_PIC = { attack: 'btn.attack', heavy: 'btn.heavy', defend: 'defend.dodge' };
export const BTNS = [
  ['spell', 'Spell', 'spell', 'wr-tb-spell'], ['heavy', 'Heavy', 'heavy', 'wr-tb-heavy'],
  ['defend', 'Dodge', 'dodge', 'wr-tb-def'], ['attack', 'Light', 'attack', 'wr-tb-big'],
];

export function createTouchControls(host, reader) {
  const el = document.createElement('div');
  el.className = 'wr-touch';
  el.innerHTML = `<div class="wr-stick" aria-label="Move"><i class="wr-stick-ring"></i><i class="wr-stick-knob"></i></div>
    <div class="wr-tbtns">${BTNS.map(([a, label, ic, cls]) => `<button type="button" class="wr-tb wr-tb-${a} ${cls}" data-a="${a}" aria-label="${label}"><i class="wr-tb-ring"></i>${BTN_PIC[a] ? pic(BTN_PIC[a], { fallback: ic }) : icon(ic)}<span>${label}</span></button>`).join('')}</div>`;
  host.append(el);
  const st = reader.state;
  // up the screen = up the street (mz −); a small dead zone so a resting thumb does not walk
  const stick = createStick(el.querySelector('.wr-stick'), { radius: e => Math.max(36, e.clientWidth * 0.36), dead: [0.18, 0.22], onMove: (x, y) => { st.mx = x; st.mz = y; } });
  // Defend and Spell are held too (a shield keeps its guard up; a held spell keeps a spin going); the rest are presses
  const held = () => buttons.held();
  const buttons = bindButtons(el.querySelector('.wr-tbtns'), {
    onDown: a => { if (a === 'defend') { st.defend = true; reader.press('defend'); } else reader.press(a); if (a === 'spell') st.spellHeld = true; },
    onUp: a => { if (a === 'defend') st.defend = held().has('defend'); if (a === 'spell') st.spellHeld = held().has('spell'); },
  });
  function resetAll() { stick.reset(); buttons.reset(); st.mx = 0; st.mz = 0; st.defend = false; st.spellHeld = false; }
  // a fresh touch (the first finger of a new gesture) clears what iOS forgot — in the capture phase, BEFORE the stick
  // takes this pointer (touchstart fires after pointerdown and wiped the stick's own finger)
  freshTouchReset(el, resetAll);
  el.addEventListener('contextmenu', e => e.preventDefault());
  const spellB = el.querySelector('[data-a="spell"]'), defB = el.querySelector('[data-a="defend"]');

  return {
    el,
    /** The Spell button says what it does now (and fills as the spell charges); Defend says Block or Dodge. */
    sync(G, hero) {
      if (!hero) return;
      const A = actionOf(G, hero), ready = A.kind !== 'spell' || !(hero.charge > 0);
      const key = `${A.kind}|${A.label}|${A.kind === 'spell' ? hero.spell : A.prop?.pickup || A.prop?.who || ''}`;
      if (spellB.dataset.k !== key && spellB.clientWidth > 0) {   // measured once laid out (a hidden band measures 0)
        spellB.dataset.k = key;
        spellB.innerHTML = `<i class="wr-tb-ring"></i>${A.kind === 'spell' ? pic(hero.spell) : actionPic(A)}<span>${esc(A.label)}</span>`;   // (R10: the road weapon's picture, the person's face)
        if (A.kind !== 'spell') fillActionFace(A, spellB, () => spellB.dataset.k === key);
        const sp = spellB.querySelector('span');
        if (sp.scrollWidth > sp.clientWidth + 1) sp.textContent = A.kind === 'spell' ? 'Spell' : A.label;   // never cut short (owner review 2026-11-20)
        spellB.setAttribute('aria-label', A.label);
      }
      spellB.classList.toggle('wr-tb-off', !ready);
      spellB.classList.toggle('wr-tb-act', A.kind !== 'spell');
      const frac = A.kind === 'spell' && hero.charge > 0 ? 1 - hero.charge / (hero.chargeMax || 1) : 1;
      spellB.style.setProperty('--fill', String(Math.round(frac * 40) / 40));
      const dk = defendKind(G, hero);
      if (defB.dataset.k !== dk) {
        defB.dataset.k = dk;
        const label = dk === 'block' ? 'Block' : 'Dodge';
        defB.innerHTML = `<i class="wr-tb-ring"></i>${pic(defendPic(dk), { fallback: dk === 'block' ? 'block' : 'dodge' })}<span>${label}</span>`;
        defB.setAttribute('aria-label', label);
      }
    },
    destroy() { resetAll(); el.remove(); },
  };
}
