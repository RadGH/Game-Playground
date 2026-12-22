// Crownmarch — the first screen of a game alone (R10, the owner: "How do I play as an empire? It looks like I have to choose
// a hero"): Play opens "Play as" — Empire and hero (the default), Empire, Hero — each with its line, and the Keep's army
// (the difficulty) on the same screen; its start button carries data-go. Empire and hero / Hero go on to the hero chooser
// (its own data-go Begin); Empire starts at once. The choice is kept on this device.
//
//   const choice = await createStartUI(app, { windows }).choose()  → { role: 'both' | 'empire' | 'hero', diff } | null
import { esc } from '../../../../uikit/js/windows.js';

export const SOLO_ROLES = ['both', 'empire', 'hero'];
export const SOLO_TEXT = {
  both: ['Empire and hero', 'Your own town and your own hero (one of seven classes), side by side. The wagon and your hero wait at the Crossing.'],
  empire: ['Empire', 'A town alone, no hero: build it up through the ages, research, train an army and send it at the Black Keep.'],
  hero: ['Hero', 'A hero alone, no town: he starts in a trader town and levels up on the creeps, quests and shops of the March.'],
};
const KEY = 'crownmarch.solo-role';
export const savedRole = () => { try { const r = localStorage.getItem(KEY); return SOLO_ROLES.includes(r) ? r : 'both'; } catch { return 'both'; } };

export function createStartUI(app, { windows, savedDifficulty }) {
  function choose() {
    const pick = { role: savedRole(), diff: savedDifficulty() };
    return new Promise(resolve => {
      const w = windows.open({ id: 'playas', title: 'Play the March', sub: 'Alone against the Black Keep. Choose how you play.', size: 'narrow', cls: 'cm-playas', render(body, tab, win) {
        // (win, not w: the first draw runs inside windows.open, before w is set)
        const L = app.keepUI?.levelText(pick.diff);
        body.innerHTML = `<section class="cm-pa-roles" role="group" aria-label="Play as">${SOLO_ROLES.map(r => `<button type="button" class="cm-btn cm-pa-role${pick.role === r ? ' cm-on' : ''}" data-role="${r}" aria-pressed="${pick.role === r}"><b>${esc(SOLO_TEXT[r][0])}</b><small>${esc(SOLO_TEXT[r][1])}</small></button>`).join('')}</section>
          ${L ? `<section class="cm-hu-diff" aria-label="Difficulty"><div><span class="cm-hu-diff-k">The Keep's army</span><b>${esc(L.name)}</b><small>${esc(L.line)}</small></div><button type="button" class="cm-btn" data-diff>Change</button></section>` : ''}`;
        body.onclick = ev => {
          const r = ev.target.closest('[data-role]');
          if (r) { pick.role = r.dataset.role; win.render(); setTimeout(() => win.el.querySelector(`[data-role="${pick.role}"]`)?.focus({ preventScroll: true }), 20); return; }
          if (ev.target.closest('[data-diff]')) { win.el.style.visibility = 'hidden'; app.keepUI.difficulty({ current: pick.diff, mode: 'solo' }).then(v => { win.el.style.visibility = ''; if (v != null) pick.diff = v; win.render(); setTimeout(() => win.el.querySelector('[data-diff]')?.focus({ preventScroll: true }), 30); }); }
        };
      }, foot: () => `<button type="button" class="cm-btn cm-primary" data-go><b>${pick.role === 'empire' ? 'Begin' : 'Next: your hero'}</b></button>`, onClose: () => resolve(null) });
      w.el.addEventListener('click', e => {
        if (!e.target.closest('[data-go]')) return;
        try { localStorage.setItem(KEY, pick.role); localStorage.setItem('crownmarch.diff', String(pick.diff)); } catch { /* private window */ }
        resolve({ ...pick }); w.close();
      });
      setTimeout(() => w.el.querySelector(`[data-role="${pick.role}"]`)?.focus({ preventScroll: true }), 40);
    });
  }
  return { choose };
}
