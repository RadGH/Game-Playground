// Deepmark — the Endless Deep's window (round D8): opened by Ione the stone-reader at Millbridge's waystone once Lord
// Hadric has fallen. Pick a depth (a stepper and quick picks: the first, your best, the newest open), see what it holds —
// its monster levels and the level to be, item level, how much tougher its monsters are, its modifiers, your best time —
// and go down. Phone first (one column, big buttons), a controller moves through it with the UI Kit's menu navigation
// (every control is a button). In a party only the leader's choice moves everyone (party.route).
//
//   const W = createDeepWindow(app)   W.open()
import { fmt } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { depthScale, modifiersOf, deepRecord, openTo, parSeconds, deepOf, crownOf, nextCrown } from '../rules/deep.js';

const mmss = n => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;
const pct = k => `${k >= 1 ? '+' : ''}${fmt(Math.round((k - 1) * 100))}%`;

export function createDeepWindow(app) {
  let pick = 1;
  function open() {
    const c = app.play?.char || app.char; if (!c) return;
    const R = deepRecord(c), top = openTo(c);
    pick = Math.min(top, Math.max(1, R.last || top));
    app.windows.open({
      id: 'deep', title: deepOf(app.D).name, size: 'wide', cls: 'dm-deepwin', foot: () => {},
      render(body, tab, w) {
        const d = depthScale(app.D, pick), mods = modifiersOf(app.D, pick), best = R.times?.[pick];
        const low = c.level < d.recommended;
        // (round D13) a crowned depth: who guards it, whether this hero has beaten them, what it pays; else where the next one is
        const crown = crownOf(app.D, pick), got = crown ? R.crowns?.[crown.id] : null, CR = crown?.reward || {};
        const nextAt = nextCrown(app.D, pick), next = crown ? null : crownOf(app.D, nextAt);
        const crownCard = crown ? `<div class="dm-dp-crown"><span class="dm-dp-crowntag">Crowned depth</span><b>${esc(crown.name)}</b><p>${esc(crown.words)}</p>
            <ul><li>${got?.n ? `You have beaten them ${fmt(got.n)} ${got.n === 1 ? 'time' : 'times'}, deepest at depth ${fmt(got.depth)}.` : `Not beaten yet: the first time, their best piece is always legendary.`}</li>
            <li>Their hoard: the best piece ${fmt(CR.ilvl || 0)} item levels higher (item level ${fmt(d.ilvl + (CR.ilvl || 0))}), ${fmt(CR.extra || 0)} more pieces, ${fmt(CR.gold || 1)} times the gold.</li></ul></div>`
          : next ? `<p class="dm-dp-nextcrown"><b>Next crowned depth: ${fmt(nextAt)}</b> ${esc(next.name)} guards it.${nextAt > top ? ` Beat depth ${fmt(nextAt - 1)} to open it.` : ''}</p>` : '';
        const chips = [...new Set([1, Math.max(1, R.best), top])].sort((a, b) => a - b)
          .map(n => `<button type="button" class="dm-btn dm-small${n === pick ? ' dm-on' : ''}" data-dp="${n}">${n === top && n > 1 ? `Newest · ${fmt(n)}` : n === R.best ? `Best · ${fmt(n)}` : `Depth ${fmt(n)}`}</button>`).join('');
        body.innerHTML = `<div class="dm-dp">
          <section class="dm-dp-pick">
            <div class="dm-dp-record"><div><b>${fmt(R.best || 0)}</b><span>Best depth</span></div><div><b>${fmt(top)}</b><span>Open to</span></div><div><b>${fmt(R.runs || 0)}</b><span>Guardians beaten</span></div></div>
            <div class="dm-dp-step" role="group" aria-label="Choose a depth">
              <button type="button" class="dm-btn" data-dp-step="-1" aria-label="One depth up"${pick <= 1 ? ' disabled' : ''}>−</button>
              <div class="dm-dp-num" aria-live="polite"><b>${fmt(pick)}</b><span>Depth</span></div>
              <button type="button" class="dm-btn" data-dp-step="1" aria-label="One depth down"${pick >= top ? ' disabled' : ''}>+</button>
            </div>
            <div class="dm-dp-chips">${chips}</div>
            ${crown ? '' : crownCard}
            <p class="dm-dp-how">Slay the depth's monsters to fill the bar (elites count more). When it is full, its guardian rises near you. Beat it for its hoard and a deep sigil: the next depth opens. Each depth is dug anew every time you go down. From depth ${fmt(deepOf(app.D).crowned.from)}, every ${fmt(deepOf(app.D).crowned.every)}th depth is crowned: a lord of the High Barrens guards it, come back stronger, with a richer hoard.</p>
          </section>
          <section class="dm-dp-card">
            <h3>${crown ? 'Crowned depth' : 'Depth'} ${fmt(pick)}</h3>
            ${crown ? crownCard : ''}
            <dl class="dm-dp-facts">
              <div><dt>Monster level</dt><dd>${fmt(d.level)}-${fmt(d.top)}</dd></div>
              <div class="${low ? 'dm-dp-warn' : ''}"><dt>Recommended level</dt><dd>${fmt(d.recommended)}${low ? ` (you are ${fmt(c.level)})` : ''}</dd></div>
              <div><dt>Item level of its loot</dt><dd>${fmt(d.ilvl)}${crown && CR.ilvl ? ` (hoard ${fmt(d.ilvl + CR.ilvl)})` : ''}</dd></div>
              <div><dt>Floors</dt><dd>${fmt(d.floors)}</dd></div>
              <div><dt>Monster health</dt><dd>${esc(pct(d.hp))}</dd></div>
              <div><dt>Monster damage</dt><dd>${esc(pct(d.dmg))}</dd></div>
              <div><dt>Swift time</dt><dd>${esc(mmss(parSeconds(app.D, d)))}</dd></div>
              <div><dt>Your best time</dt><dd>${best != null ? esc(mmss(best)) : '—'}</dd></div>
            </dl>
            <h4 class="dm-dp-sub">Modifiers</h4>
            ${mods.length ? `<ul class="dm-dp-mods">${mods.map(m => `<li><b>${esc(m.name)}</b>${esc(m.text)}</li>`).join('')}</ul>` : `<p class="dm-dp-none">None at this depth. They begin at depth ${fmt(deepOf(app.D).modifiers.fromDepth)}.</p>`}
          </section>
        </div>`;
        if (w.footEl) {
          const party = app.party?.inRoom?.(), lead = !party || app.party.isLeader();
          w.footEl.innerHTML = `<button type="button" class="dm-btn" data-close>Not now</button><button type="button" class="dm-btn dm-main" data-dp-go${lead ? '' : ' disabled'}>${lead ? `${party ? 'Lead the party down' : 'Go down'} to depth ${fmt(pick)}` : `${esc(app.party.leaderName())} chooses the depth`}</button>`;
        }
      },
    }).render();
  }
  document.addEventListener('click', e => {
    const win = e.target.closest('.dm-deepwin'); if (!win) return;
    const c = app.play?.char || app.char; if (!c) return;
    const top = openTo(c);
    const st = e.target.closest('[data-dp-step]'), ch = e.target.closest('[data-dp]'), go = e.target.closest('[data-dp-go]');
    if (st) pick = Math.max(1, Math.min(top, pick + Number(st.dataset.dpStep)));
    else if (ch) pick = Math.max(1, Math.min(top, Number(ch.dataset.dp)));
    else if (go) { deepRecord(c).last = pick; app.windows.find('deep')?.close(); app.enterDeep?.(pick); return; }
    else return;
    app.cue?.('ui.click');
    const w = app.windows.find('deep'); w?.render();
    // keep the controller's focus on the button it pressed (the window is drawn again)
    const sel = st ? `[data-dp-step="${st.dataset.dpStep}"]` : `[data-dp="${pick}"]`;
    const again = w?.el?.querySelector(sel);
    (again && !again.disabled ? again : w?.el?.querySelector('[data-dp-go]'))?.focus({ preventScroll: true });
  });
  return { open };
}
