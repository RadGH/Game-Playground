// On-screen controls for touch (one player): a stick and named buttons — Attack, Heavy, Jump, Dash, Block (hold),
// the two spells (by name), Breaker, and Grab when a road weapon lies within reach. Phone portrait: the controls sit
// in their own band BELOW the street (nothing over the fight); landscape: in the bottom corners. 44 px+ targets.
// iPhone: a fresh touch (no other fingers down) clears any pointer iOS forgot to end (lessons rule 30). The stick, the
// buttons and that clearing are the playground UI Kit's (uikit/js/touch.js).
import { icon } from '../ui/icons.js';
import { esc } from '../ui/text.js';
import { createStick, bindButtons, freshTouchReset } from '../../../../uikit/js/touch.js';

const BTNS = [
  ['attack', 'Attack', 'attack', 'wr-tb-big'], ['heavy', 'Heavy', 'heavy', ''], ['jump', 'Jump', 'jump', ''], ['dash', 'Dash', 'dash', ''],
  ['block', 'Block', 'block', ''], ['spell1', 'Spell 1', 'spell', 'wr-tb-spell'], ['spell2', 'Spell 2', 'spell', 'wr-tb-spell'], ['breaker', 'Breaker', 'breaker', 'wr-tb-brk'],
  ['grab', 'Grab', 'grab', 'wr-tb-grab'],
];

export function createTouchControls(host, reader) {
  const el = document.createElement('div');
  el.className = 'wr-touch';
  el.innerHTML = `<div class="wr-stick" aria-label="Move"><i class="wr-stick-ring"></i><i class="wr-stick-knob"></i></div>
    <div class="wr-tbtns">${BTNS.map(([a, label, ic, cls]) => `<button type="button" class="wr-tb wr-tb-${a} ${cls}" data-a="${a}" aria-label="${label}">${icon(ic)}<span>${label}</span></button>`).join('')}</div>`;
  host.append(el);
  const st = reader.state;
  // up the screen = up the street (mz −); a small dead zone so a resting thumb does not walk
  const stick = createStick(el.querySelector('.wr-stick'), { radius: e => Math.max(36, e.clientWidth * 0.36), dead: [0.18, 0.22], onMove: (x, y) => { st.mx = x; st.mz = y; } });
  // Block and the two spells are held (a held spell button keeps a spin going); the rest are presses
  const held = () => buttons.held();
  const buttons = bindButtons(el.querySelector('.wr-tbtns'), {
    onDown: a => { if (a === 'block') st.block = true; else reader.press(a); if (a === 'spell1' || a === 'spell2') st[`${a}Held`] = true; },
    onUp: a => { if (a === 'block') st.block = held().has('block'); if (a === 'spell1' || a === 'spell2') st[`${a}Held`] = held().has(a); },
  });
  function resetAll() { stick.reset(); buttons.reset(); st.mx = 0; st.mz = 0; st.block = false; st.spell1Held = false; st.spell2Held = false; }
  // a fresh touch (the first finger of a new gesture) clears what iOS forgot — in the capture phase, BEFORE the stick
  // takes this pointer (touchstart fires after pointerdown and wiped the stick's own finger)
  freshTouchReset(el, resetAll);
  el.addEventListener('contextmenu', e => e.preventDefault());

  return {
    el,
    /** Spell names on their buttons, Grab only when there is something to pick up. */
    sync(G, hero) {
      if (!hero) return;
      for (const k of [0, 1]) {
        const S = G.data.classes.spells[hero.spells[k]], b = el.querySelector(`[data-a="spell${k + 1}"]`);
        // the spell's own name when it fits the button, else "Spell 1" — never cut short (owner review 2026-11-20)
        const locked = !S || S.level > hero.level, key = `${S?.name}|${locked}`;
        if (b.dataset.k !== key) {
          b.dataset.k = key;
          b.innerHTML = `${icon(S && !locked ? hero.spells[k] : 'lock')}<span>${esc(S && !locked ? S.name : `Spell ${k + 1}`)}</span>`;
          const sp = b.querySelector('span');
          if (sp.scrollWidth > b.clientWidth - 4) sp.textContent = `Spell ${k + 1}`;
        }
        b.classList.toggle('wr-tb-off', locked || hero.mp < (S?.mp || 0) || (hero.cds?.[hero.spells[k]] || 0) > 0);
      }
      const near = G.props.some(p => p.type === 'weapon' && !p.taken && Math.abs(p.x - hero.x) < 1.1 && Math.abs(p.z - hero.z) < 0.8);
      el.classList.toggle('wr-touch-grab', near);
    },
    destroy() { resetAll(); el.remove(); },
  };
}
