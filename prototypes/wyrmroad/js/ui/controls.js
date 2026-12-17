// Controls (R9.3, 2026-12-17): the four buttons — Light, Heavy, Spell / Action, Defend — for every way to play, and
// every one of them can be changed here (the playground UI Kit's bindings + "press a key" box; saved on this device):
//   Keyboard            — the layout (With mouse / Keys only) and its keys, a row per action with what it does
//   Two on one keyboard — the left and the right player side by side (a key given to one is taken from the other)
//   Controller          — a picture of the pad with each button's job written beside it, and the buttons to change
//   Touch               — a picture of the phone controls (the stick and the diamond of four, the real pictures on them)
// One scroller (the sheet's body). Every key is a real button, reachable by mouse, touch, keys and controller.
import { esc } from './text.js';
import { icon } from './icons.js';
import { pic } from './pictures.js';
import { openSheet, note } from './kit.js';
import { listenForInput } from '../../../../uikit/js/rebind.js';
import { SCHEMES, ACTIONS, ACTION_NAMES, ACTION_HELP, KEYBOARD_LAYOUTS, keyName, padName, rebindRows, rebindAction, resetBindings, bindingsChanged } from '../input/bindings.js';

const LAYOUT_TEXT = { kbm: ['With mouse', 'WASD to walk, the mouse buttons for Light and Heavy'], kb: ['Keys only', 'Both hands on the keys: WASD or the arrows, J K L and Space'] };
const SCHEME_NAME = { kbm: 'Keyboard and mouse', kb: 'Keyboard only', kbL: 'Left player', kbR: 'Right player', pad: 'Controller' };
const HELP = { ...ACTION_HELP, up: 'Walk into the street (up the screen)', down: 'Walk toward you', left: '', right: '' };
const REVIVE = 'Stand beside a fallen partner to help them up.';

/** What a scheme's row is bound to now (as SCHEMES holds it — the one table). */
function codesOf(id, row) {
  const S = SCHEMES[id];
  if (S.kind === 'pad') return (S.buttons[row] || []).map(padName);
  if (S.move[row]) return S.move[row].map(keyName);
  const list = (S.keys[row] || []).map(keyName);
  if (S.mouse && S.buttons?.[row] != null) list.unshift(keyName('Mouse' + S.buttons[row]));
  return list;
}
const keyBtn = (id, row, name) => {
  const list = codesOf(id, row);
  return `<button type="button" class="wr-key-btn" data-rb="${id}|${row}" aria-label="${esc(`${name}, ${SCHEME_NAME[id]}: ${list.join(', ') || 'none'}. Change`)}">${list.length ? list.map(k => `<kbd>${esc(k)}</kbd>`).join('') : '<em>None</em>'}<span class="wr-key-edit">${icon('swap')}</span></button>`;
};

/** A rebinding table: one row per action, one column per scheme. */
function table(ids) {
  const rows = rebindRows(ids[0]);
  const groups = [...new Set(rows.map(r => r.group))];
  return groups.map(g => `<table class="wr-ctl wr-ctl-rb"><thead><tr><th scope="col">${g === 'Move' ? 'Move' : 'Action'}</th>${ids.map(id => `<th scope="col">${esc(SCHEME_NAME[id])}</th>`).join('')}</tr></thead><tbody>
    ${rows.filter(r => r.group === g).map(r => `<tr><th scope="row"><b>${esc(r.name)}</b>${HELP[r.id] ? `<small>${esc(HELP[r.id])}</small>` : ''}</th>${ids.map(id => `<td>${keyBtn(id, r.id, r.name)}</td>`).join('')}</tr>`).join('')}
    ${g !== 'Move' && SCHEMES[ids[0]].kind !== 'pad' ? `<tr><th scope="row"><b>${ACTION_NAMES.pause}</b><small>Always Esc</small></th>${ids.map(() => '<td><span class="wr-key-fixed"><kbd>Esc</kbd></span></td>').join('')}</tr>` : ''}
  </tbody></table>`).join('');
}

/** The controller, drawn: each button the game uses, with its job (from the live bindings) beside it. */
export function padPicture() {
  const P = SCHEMES.pad.buttons;
  const job = i => { const a = [...ACTIONS, 'pause'].find(x => (P[x] || []).includes(i)); return a ? (a === 'spell' ? 'Spell / Action' : ACTION_NAMES[a]) : null; };
  // [button, x, y, label side, label y]
  // each line leaves its button up or down first, then runs across to its label (no line crosses another button)
  const spots = [[6, 262, 40, 'l', 26], [4, 262, 60, 'l', 52], [7, 498, 40, 'r', 26], [5, 498, 60, 'r', 52], [3, 500, 96, 'r', 92], [1, 530, 126, 'r', 122], [0, 500, 156, 'r', 152], [2, 470, 126, 'r', 182], [9, 415, 116, 'r', 232], [8, 345, 116, 'l', 232]];
  const face = { 0: '#5fbf5a', 1: '#e0605a', 2: '#4f8fe0', 3: '#e6c23a' };
  const lines = spots.map(([i, x, y, side, ly]) => {
    const t = job(i); if (!t) return '';
    const lx = side === 'r' ? 606 : 154;
    return `<path class="wr-pad-lead" d="M${x} ${y} V${ly} H${lx}"/><text class="wr-pad-txt" x="${side === 'r' ? lx + 6 : lx - 6}" y="${ly + 5}" text-anchor="${side === 'r' ? 'start' : 'end'}"><tspan class="wr-pad-key">${esc(padName(i))}</tspan> ${esc(t)}</text>`;
  }).join('');
  return `<figure class="wr-pad-pic"><svg class="wr-pad-full" viewBox="0 0 760 276" role="img" aria-label="Controller: ${[0, 2, 3, 1, 9].map(i => `${padName(i)} ${job(i) || 'nothing'}`).join(', ')}">
    <path class="wr-pad-body" d="M250 70 Q380 52 510 70 Q570 80 590 170 Q605 250 550 262 Q515 268 490 225 L455 192 Q380 182 305 192 L270 225 Q245 268 210 262 Q155 250 170 170 Q190 80 250 70 Z"/>
    <rect class="wr-pad-bump" x="226" y="50" width="76" height="16" rx="8"/><rect class="wr-pad-bump" x="458" y="50" width="76" height="16" rx="8"/>
    <rect class="wr-pad-trig" x="240" y="30" width="46" height="18" rx="7"/><rect class="wr-pad-trig" x="474" y="30" width="46" height="18" rx="7"/>
    <circle class="wr-pad-stick" cx="265" cy="122" r="26"/><circle class="wr-pad-stick-in" cx="265" cy="122" r="15"/>
    <path class="wr-pad-dpad" d="M312 172h16v14h14v16h-14v14h-16v-14h-14v-16h14z"/>
    <circle class="wr-pad-stick" cx="440" cy="190" r="24"/><circle class="wr-pad-stick-in" cx="440" cy="190" r="14"/>
    <rect class="wr-pad-small" x="333" y="110" width="24" height="12" rx="6"/><rect class="wr-pad-small" x="403" y="110" width="24" height="12" rx="6"/>
    ${[[3, 500, 96], [2, 470, 126], [1, 530, 126], [0, 500, 156]].map(([i, x, y]) => `<circle cx="${x}" cy="${y}" r="15" fill="${face[i]}" class="wr-pad-face"/><text class="wr-pad-letter" x="${x}" y="${y + 5}" text-anchor="middle">${padName(i)}</text>`).join('')}
    ${lines}
    <path class="wr-pad-lead" d="M239 122 H154"/><text class="wr-pad-txt" x="148" y="127" text-anchor="end"><tspan class="wr-pad-key">Stick</tspan> Move</text>
    <path class="wr-pad-lead" d="M310 194 H154"/><text class="wr-pad-txt" x="148" y="199" text-anchor="end"><tspan class="wr-pad-key">D-pad</tspan> Move</text>
  </svg>
  <svg class="wr-pad-small" viewBox="168 24 436 248" role="img" aria-hidden="true">
    <path class="wr-pad-body" d="M250 70 Q380 52 510 70 Q570 80 590 170 Q605 250 550 262 Q515 268 490 225 L455 192 Q380 182 305 192 L270 225 Q245 268 210 262 Q155 250 170 170 Q190 80 250 70 Z"/>
    <rect class="wr-pad-bump" x="226" y="50" width="76" height="16" rx="8"/><rect class="wr-pad-bump" x="458" y="50" width="76" height="16" rx="8"/>
    <rect class="wr-pad-trig" x="240" y="30" width="46" height="18" rx="7"/><rect class="wr-pad-trig" x="474" y="30" width="46" height="18" rx="7"/>
    <circle class="wr-pad-stick" cx="265" cy="122" r="26"/><circle class="wr-pad-stick-in" cx="265" cy="122" r="15"/>
    <path class="wr-pad-dpad" d="M312 172h16v14h14v16h-14v14h-16v-14h-14v-16h14z"/>
    <circle class="wr-pad-stick" cx="440" cy="190" r="24"/><circle class="wr-pad-stick-in" cx="440" cy="190" r="14"/>
    ${[[3, 500, 92], [2, 466, 126], [1, 534, 126], [0, 500, 160]].map(([i, x, y]) => `<circle cx="${x}" cy="${y}" r="18" fill="${face[i]}" class="wr-pad-face"/><text class="wr-pad-letter wr-pad-letter-big" x="${x}" y="${y + 7}" text-anchor="middle">${padName(i)}</text>`).join('')}
  </svg>
  <ul class="wr-pad-legend">${[0, 2, 3, 1, 5, 4, 6, 7, 9].filter(job).map(i => `<li><kbd>${esc(padName(i))}</kbd><span>${esc(job(i))}</span></li>`).join('')}<li><kbd>Stick</kbd><span>Move</span></li><li><kbd>D-pad</kbd><span>Move</span></li></ul>
  <figcaption>In menus: the d-pad or stick moves, A presses, B goes back.</figcaption></figure>`;
}

/** The phone's controls, drawn the way they sit in play: the stick bottom left, the diamond of four bottom right. */
export function touchPicture() {
  const b = (cls, id, fallback, label) => `<span class="wr-tp-btn ${cls}">${pic(id, { fallback })}<b>${esc(label)}</b></span>`;
  return `<figure class="wr-touch-pic"><div class="wr-tp-phone" role="img" aria-label="Phone controls: the stick bottom left; Light (the biggest, bottom), Heavy (left), Spell or Action (top) and Defend (right) bottom right">
      <div class="wr-tp-street"><span>The street</span></div>
      <div class="wr-tp-band"><span class="wr-tp-stick"><i></i></span>
        <span class="wr-tp-diamond">${b('wr-tp-spell', 'fire_bolt', 'spell', 'Spell')}${b('wr-tp-heavy', 'btn.heavy', 'heavy', 'Heavy')}${b('wr-tp-def', 'defend.dodge', 'dodge', 'Defend')}${b('wr-tp-light', 'btn.attack', 'attack', 'Light')}</span></div>
    </div>
    <ul class="wr-touch-help">
      <li>${icon('touch')}<span><b>Stick</b> bottom left: walk, and up or down the street</span></li>
      <li>${pic('btn.attack', { fallback: 'attack' })}<span><b>Light</b> is the big button; <b>Heavy</b> sits beside it</span></li>
      <li>${pic('fire_bolt', { fallback: 'spell' })}<span><b>Spell / Action</b> on top shows your spell and fills as it charges. Near a road weapon it reads Pick up; at a gold marker, Talk</span></li>
      <li>${pic('defend.dodge', { fallback: 'dodge' })}<span><b>Block</b> or <b>Dodge</b> on the right: hold it to block with a shield, tap it to roll without one</span></li>
      <li>${icon('heart')}<span>${REVIVE}</span></li>
    </ul></figure>`;
}

export function openControls(app) {
  const tab = (id, label) => `<button type="button" role="tab" class="wr-tab" data-ctab="${id}">${label}</button>`;
  const sh = openSheet({ title: 'Controls', wide: true, cls: 'wr-controls', body: `<div class="wr-tabs" role="tablist">${tab('kb', 'Keyboard')}${tab('two', 'Two on one keyboard')}${tab('pad', 'Controller')}${tab('touch', 'Touch')}</div><div class="wr-ctl-body"></div>` });
  const body = sh.body.querySelector('.wr-ctl-body');
  let cur = 'kb';
  const resetRow = ids => `<div class="wr-ctl-foot"><p class="wr-dim">${icon('swap')}<span>Tap a key to change it, then press the new one (Esc keeps the old). A key moves from whatever had it.</span></p>
    <button type="button" class="wr-btn wr-small wr-ghost" data-reset="${ids.join(',')}"${ids.some(bindingsChanged) ? '' : ' disabled'}>${icon('back')}<span>Default buttons</span></button></div>`;
  function show(id = cur) {
    cur = id;
    const top = sh.body.scrollTop;
    sh.body.querySelectorAll('[data-ctab]').forEach(t => { const on = t.dataset.ctab === id; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); });
    if (id === 'kb') {
      const L = app.settings.keys;
      body.innerHTML = `<div class="wr-set-row"><div><b>Keyboard layout</b><small>${esc(LAYOUT_TEXT[L][1])}</small></div>
        <div class="wr-toggle" role="group" aria-label="Keyboard layout">${KEYBOARD_LAYOUTS.map(k => `<button type="button" class="${L === k ? 'on' : ''}" data-layout="${k}" aria-pressed="${L === k}">${LAYOUT_TEXT[k][0]}</button>`).join('')}</div></div>
        ${table([L])}${resetRow([L])}<p class="wr-dim">${REVIVE}</p>`;
    } else if (id === 'two') body.innerHTML = `${table(['kbL', 'kbR'])}${resetRow(['kbL', 'kbR'])}<p class="wr-dim">Each joins from Local co-op with their own Light key. With the mouse layout, the mouse player can share the keyboard with the right-hand player.</p>`;
    else if (id === 'pad') body.innerHTML = `${padPicture()}${table(['pad'])}${resetRow(['pad'])}<p class="wr-dim">${REVIVE}</p>`;
    else body.innerHTML = touchPicture();
    sh.body.scrollTop = top;
  }
  function change(btn) {
    const [id, row] = btn.dataset.rb.split('|');
    const pad = SCHEMES[id].kind === 'pad', name = [...rebindRows(id)].find(r => r.id === row)?.name || '';
    const mouseOk = !!SCHEMES[id].mouse && ACTIONS.includes(row);
    listenForInput({
      title: `${name} — ${SCHEME_NAME[id]}`, pad, skipPad: [12, 13, 14, 15],
      text: pad ? 'Press a controller button (the d-pad walks).' : mouseOk ? 'Press a key or a mouse button.' : 'Press a key.',
      onDone: code => {
        if (code == null || code === 'Escape') { btn.focus({ preventScroll: true }); return; }
        if (!pad && String(code).startsWith('Mouse') && !mouseOk) { note('That layout has no mouse: press a key.'); return; }
        const taken = rebindAction(id, row, code, { pad });
        app.audio.play('ui.click'); app.hud?.keys?.();
        const label = pad ? padName(code) : keyName(code);
        if (taken.length) note(`${label} moved from ${taken.map(([s, a]) => `${SCHEME_NAME[s] === SCHEME_NAME[id] ? '' : `${SCHEME_NAME[s]}: `}${ACTION_NAMES[a] || a}`).join(', ')}`);
        show();
        body.querySelector(`[data-rb="${id}|${row}"]`)?.focus({ preventScroll: true });
      },
    });
  }
  sh.body.addEventListener('click', e => {
    const t = e.target.closest('[data-ctab]'); if (t) { show(t.dataset.ctab); return; }
    const L = e.target.closest('[data-layout]'); if (L) { app.setSetting('keys', L.dataset.layout); app.audio.play('ui.click'); show('kb'); sh.body.querySelector(`[data-layout="${L.dataset.layout}"]`)?.focus({ preventScroll: true }); return; }
    const r = e.target.closest('[data-rb]'); if (r) { change(r); return; }
    const z = e.target.closest('[data-reset]'); if (z && !z.disabled) { resetBindings(z.dataset.reset.split(',')); app.hud?.keys?.(); app.audio.play('ui.click'); note('Back to the default buttons'); show(); }
  });
  show(app.input.last === 'pad' ? 'pad' : app.input.last === 'touch' ? 'touch' : 'kb');
  return sh;
}
