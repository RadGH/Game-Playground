// Deepmark — the hero's depth record (round D13): how deep this hero has gone in the Endless Deep, read at any town's
// notice board (js/client/town.js: the 'board' spot) and on the character sheet (js/client/sheet.js). This hero only,
// kept in the save on this device (char.dm.deep: js/rules/deep.js deepRecord / noteDepth); public lists are parked.
//
//   const R = createDeepRecord(app)   R.open()      the notice board's window
//   recordFacts(D, char) → { open, best, runs, swift, crowned: [...], beaten, times: [[depth, seconds]…], next, nextCrown }
//   sheetRecord(D, char)  → the sheet's short list as [label, value, tip] rows
import { fmt } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { deepOf, deepUnlocked, openTo, crownsOf, crownOf, nextCrown } from '../rules/deep.js';

const mmss = n => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`;

/** Everything the record shows, worked out once (pure: the tests read it too). */
export function recordFacts(D, char) {
  const R = char?.dm?.deep || { best: 0, runs: 0, times: {} };
  const crowned = crownsOf(D, char), next = openTo(char), nc = nextCrown(D, next);
  const times = Object.entries(R.times || {}).map(([d, s]) => [Number(d), s]).sort((a, b) => b[0] - a[0]).slice(0, 5);
  return {
    open: deepUnlocked(D, char), best: R.best || 0, runs: R.runs || 0, swift: R.swift || 0,
    crowned, beaten: crowned.filter(c => c.beaten > 0).length, times, next, nextCrown: nc ? { depth: nc, ...crownOf(D, nc) } : null,
  };
}

/** The character sheet's lines. */
export function sheetRecord(D, char) {
  const F = recordFacts(D, char);
  if (!F.open) return [['Deepest depth', 'Not open yet', deepOf(D).opens.why]];
  return [
    ['Deepest depth', F.best ? fmt(F.best) : 'None yet', 'The deepest depth of the Endless Deep whose guardian you have beaten.'],
    ['Guardians beaten', fmt(F.runs), 'Every depth you have finished, repeats counted.'],
    ['Crowned guardians', `${fmt(F.beaten)} of ${fmt(F.crowned.length)}`, `The lords of the High Barrens who guard every ${fmt(deepOf(D).crowned.every)}th depth from ${fmt(deepOf(D).crowned.from)}. Each one counts once here.`],
    ['Swift depths', fmt(F.swift), "Depths finished inside the depth's swift time."],
  ];
}

export function createDeepRecord(app) {
  function open() {
    const c = app.play?.char || app.char; if (!c) return;
    app.windows.open({
      id: 'deeprecord', title: 'Notice board', size: 'wide', cls: 'dm-recwin', foot: () => {},
      render(body, tab, w) {
        const F = recordFacts(app.D, c), E = deepOf(app.D);
        const tiles = `<div class="dm-dp-record dm-rec-tiles"><div><b>${fmt(F.best)}</b><span>Deepest depth</span></div><div><b>${fmt(F.runs)}</b><span>Guardians beaten</span></div><div><b>${fmt(F.swift)}</b><span>Swift depths</span></div></div>`;
        const rows = F.crowned.map(g => {
          const state = g.beaten ? 'done' : F.next >= g.depth ? 'open' : 'far';
          const says = g.beaten ? `Beaten ${fmt(g.beaten)} ${g.beaten === 1 ? 'time' : 'times'} · deepest at depth ${fmt(g.deepest)}${g.time != null ? ` · best time ${mmss(g.time)}` : ''}`
            : state === 'open' ? `Waiting for you at depth ${fmt(g.depth)}` : `Guards depth ${fmt(g.depth)}. You have opened depth ${fmt(F.next)}.`;
          return `<li class="dm-rec-crown dm-rec-${state}"><span class="dm-rec-mark" aria-hidden="true">${g.beaten ? '✓' : fmt(g.depth)}</span><div><b>${esc(g.name)}</b><small>${esc(g.words)}</small><em>${esc(says)}</em></div></li>`;
        }).join('');
        const times = F.times.length ? `<dl class="dm-dp-facts dm-rec-times">${F.times.map(([d, s]) => `<div><dt>${crownOf(app.D, d) ? 'Crowned depth' : 'Depth'} ${fmt(d)}</dt><dd>${esc(mmss(s))}</dd></div>`).join('')}</dl>` : '<p class="dm-dp-none">No depth finished yet.</p>';
        const goal = F.nextCrown ? `${F.best ? `Depth ${fmt(F.next)} is open to you.` : 'Depth 1 is open to you.'} ${F.nextCrown.depth === F.next ? `${F.nextCrown.name} guards it.` : `The next crowned depth is ${fmt(F.nextCrown.depth)}: ${F.nextCrown.name}.`}` : '';
        body.innerHTML = F.open ? `<div class="dm-rec">
            <section class="dm-rec-col"><h3>${esc(c.name)} in ${esc(E.name)}</h3>${tiles}
              <p class="dm-rec-goal">${esc(goal)} Ione the stone-reader, by Millbridge's waystone, sends you down.</p>
              <h4 class="dm-dp-sub">Your best times, deepest first</h4>${times}</section>
            <section class="dm-rec-col"><h3>The crowned depths</h3>
              <p class="dm-dp-how">From depth ${fmt(E.crowned.from)}, every ${fmt(E.crowned.every)}th depth is guarded by a lord of the High Barrens, come back stronger. After the fifth they come round again, deeper.</p>
              <ul class="dm-rec-crowns">${rows}</ul></section>
          </div>`
          : `<div class="dm-rec dm-rec-shut"><section class="dm-rec-col"><h3>${esc(E.name)}</h3><p class="dm-rec-goal">${esc(E.opens.why)}</p><p class="dm-dp-how">Once it is open, this board keeps how deep ${esc(c.name)} has gone and which of its guardians have fallen.</p></section></div>`;
        if (w.footEl) w.footEl.innerHTML = `<button type="button" class="dm-btn dm-main" data-close>Done</button>`;
      },
    }).render();
  }
  return { open };
}
