// The Controls screen: every action from the binding table by group, its keys and its controller button, each one a
// button that waits for the next key / mouse button / pad button (a key moves from whatever action had it), plus
// Reset all. Drop it into any window body; the classes take the game's prefix so the game's own CSS styles it
// (Oathwild: prefix 'ow' → .ow-set-table, .ow-set-key …; the kit's css/uikit.css styles prefix 'uk').
//
//   body.innerHTML = bindingTableHtml({ B, bindings, listening, prefix: 'ow', icons: { keys, pad, reset } })
//   wireBindingTable(body, { B, bindings, onChange: () => win.render(), title: id => name })
//
// The "press a key" box uses the shared dialog's look (.modal.gdlg-modal) and carries data-pad-capture, so the menu
// navigation leaves the controller alone while it listens. Esc or Cancel keeps the old key.
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function bindingTableHtml({ B, bindings, listening = null, prefix = 'uk', icons = {}, padText = null, labels = {} }) {
  const p = prefix, rows = B.rows;
  const groups = [...new Set(rows.map(r => r.group))];
  const L = { action: 'Action', keys: 'Keyboard and mouse', pad: 'Controller', none: 'None', reset: 'Reset all controls', ...labels };
  return `<div class="${p}-set-ctl">${groups.map(g => `<section class="${p}-section"><h3>${esc(g)}</h3><table class="${p}-set-table"><thead><tr><th>${esc(L.action)}</th><th>${icons.keys || ''} ${esc(L.keys)}</th><th>${icons.pad || ''} ${esc(L.pad)}</th></tr></thead><tbody>
    ${rows.filter(r => r.group === g).map(({ id, name }) => {
      const keys = bindings[id]?.keys || [], pad = bindings[id]?.pad || [];
      const fixed = padText?.(id);
      const padLabel = fixed ?? (pad.map(B.padName).join(', ') || L.none);
      return `<tr><td>${esc(name)}</td>
        <td><button type="button" class="${p}-set-key${listening?.id === id && !listening.pad ? ` ${p}-set-wait` : ''}" data-rebind="${esc(id)}">${esc(keys.map(k => B.keyName(k)).join(', ') || L.none)}</button></td>
        <td>${fixed != null ? `<span class="${p}-set-fixed">${esc(padLabel)}</span>` : `<button type="button" class="${p}-set-key${listening?.id === id && listening.pad ? ` ${p}-set-wait` : ''}" data-rebind="${esc(id)}" data-pad="1">${esc(padLabel)}</button>`}</td></tr>`;
    }).join('')}</tbody></table></section>`).join('')}
    <div class="${p}-row"><span class="${p}-spacer"></span><button type="button" class="${p}-btn ${p}-ghost" data-reset>${icons.reset || ''}<span>${esc(L.reset)}</span></button></div></div>`;
}

/**
 * Wire the table's buttons. `bindings` is the live object the game's input reads: it is changed in place (reset too),
 * saved, then onChange(bindings) runs (redraw the window, tell the input layer).
 */
export function wireBindingTable(body, { B, bindings, onChange = () => {}, title = id => B.byId[id]?.name || '' }) {
  body.querySelectorAll('[data-rebind]').forEach(b => {
    b.onclick = () => listenForInput({
      title: title(b.dataset.rebind), pad: b.dataset.pad === '1',
      onDone: code => { if (code != null) { B.rebind(bindings, b.dataset.rebind, code, { pad: b.dataset.pad === '1' }); B.save(bindings); } onChange(bindings, code != null); },
    });
  });
  body.querySelector('[data-reset]')?.addEventListener('click', () => {
    const fresh = B.reset();
    for (const k of Object.keys(bindings)) delete bindings[k];
    Object.assign(bindings, fresh);
    onChange(bindings, true);
  });
}

/**
 * "Press a key" — resolves through onDone(code) with a key code / 'MouseN' (pad = false) or a button number
 * (pad = true), or null for Esc / Cancel. `skipPad`: buttons that cannot be taken (LB / RB hold the spell chords).
 */
export function listenForInput({ title = '', pad = false, onDone = () => {}, skipPad = [4, 5], text = null, cancel = 'Cancel' } = {}) {
  const box = document.createElement('div');
  box.className = 'modal gdlg-modal';
  box.dataset.padCapture = '1';
  box.setAttribute('role', 'dialog');
  box.innerHTML = `<div class="gdlg"><h2 class="gdlg-title">${esc(title)}</h2><p class="gdlg-text">${esc(text || (pad ? 'Press a controller button.' : 'Press a key or a mouse button.'))}</p><div class="gdlg-btns"><button type="button" class="gdlg-btn" data-cancel>${esc(cancel)}</button></div></div>`;
  document.body.append(box);
  let raf = 0, over = false;
  const prev = [];
  const done = code => {
    if (over) return; over = true;
    removeEventListener('keydown', onKey, true); removeEventListener('mousedown', onMouse, true); cancelAnimationFrame(raf); box.remove();
    onDone(code);
  };
  const onKey = e => { e.preventDefault(); e.stopPropagation(); if (e.code === 'Escape') return done(null); if (!pad) done(e.code); };
  const onMouse = e => { if (pad || e.target.closest('[data-cancel]')) return; e.preventDefault(); e.stopPropagation(); done('Mouse' + e.button); };
  box.querySelector('[data-cancel]').onclick = () => done(null);
  addEventListener('keydown', onKey, true);
  addEventListener('mousedown', onMouse, true);
  if (pad) {
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const p = [...(navigator.getGamepads?.() || [])].find(x => x && x.connected); if (!p) return;
      p.buttons.forEach((b, i) => { if (b.pressed && prev[i] === false && !skipPad.includes(i)) done(i); prev[i] = b.pressed; });
    };
    raf = requestAnimationFrame(loop);
  }
  return { cancel: () => done(null), el: box };
}
