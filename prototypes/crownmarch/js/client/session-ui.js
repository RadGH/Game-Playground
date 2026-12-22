// Crownmarch — long sessions on the page (R10): the world's story (the timeline window and the win screen's part of it),
// the "While you were away" card a returning player gets, and the session pace in words (New game, the host's tools).
//
//   const SU = createSessionUI(app, { windows, toast, units, ages, rules })
//   SU.openTimeline()            the window (☰ "This world's story"): every entry, by day, with filter chips
//   SU.away(msg)                 the card (server/room.js awaySummary)
//   SU.storyHtml(list, names)    a short list for the win screen      SU.paceLines(pace, players) → [[what, then, now]]
//   SU.paceChoice(cur, attr)     the three pace buttons (data-<attr>="pace" data-v=…)
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { dayClock } from '../sim/timeline.js';
import { PACES, strengthPeriod } from '../sim/foes.js';

export const PACE_TEXT = {
  map: ['Map pace', 'The Black Keep keeps the map\'s own clock.'],
  steady: ['Steady', 'The Keep\'s clock runs a quarter slower: for evenings that run long.'],
  long: ['Long world', 'The Keep\'s clock runs at half speed: for worlds played over days.'],
};
/** Kinds of entries, the filter chip each falls under. */
const GROUP = { age: 'town', fallen: 'town', wave: 'war', held: 'war', campSaved: 'war', campLost: 'war', wagonSafe: 'quests', wagonLost: 'quests', quest: 'quests', obelisk: 'war', rebelCamp: 'war',
  bossOn: 'keep', bossOff: 'keep', bossPhase: 'keep', victory: 'keep', defeat: 'keep', strength: 'keep', difficulty: 'keep', wonder: 'war',
  level: 'heroes', heroFallen: 'heroes', join: 'people', away: 'people', back: 'people', bot: 'people', start: 'people', upgraded: 'people' };
const CHIPS = [['all', 'Everything'], ['town', 'Towns'], ['war', 'Battles'], ['keep', 'The Keep'], ['quests', 'Quests'], ['heroes', 'Heroes'], ['people', 'Players']];
const ARMY = { army1: 'a war band', army2: 'a war band', big: 'a great army' };
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
const span = s => (s < 90 ? `${fmt(Math.max(1, Math.round(s)))} s` : s < 5400 ? `${fmt(Math.round(s / 60))} min` : `${fmt(Math.round(s / 360) / 10)} h`);

export function createSessionUI(app, { windows, toast, units, ages, rules, questData = null }) {
  const rollEvery = questData?.events?.every || 56;
  const ageName = n => ages.ages[Math.max(0, Math.min(ages.ages.length - 1, (n || 1) - 1))]?.name || `Age ${n}`;
  let names = s => (s === app.seat ? 'You' : `Player ${s + 1}`);
  /** Words for one entry (with the seats' names as they are now). */
  function text(e) {
    const who = e.s != null ? names(e.s) : '';
    const mine = e.s === app.seat;
    switch (e.k) {
      case 'start': return 'The wagon rolls onto the March: the world begins.';
      case 'upgraded': return 'This world was carried on by a newer build of the game: its story starts here.';
      case 'join': return mine ? 'You joined the world.' : `${who} joined the world.`;
      case 'bot': return `${who} (a bot player) joined.`;
      case 'away': return mine ? 'You went away.' : `${who} went away${app.together?.room?.care === 'bot' ? ': a helper looked after their town' : ''}.`;
      case 'back': return mine ? 'You came back.' : `${who} came back.`;
      case 'age': return mine ? `Your town reached the ${ageName(e.n)}.` : `${who}'s town reached the ${ageName(e.n)}.`;
      case 'fallen': return mine ? 'Your town fell.' : `${who}'s town fell.`;
      case 'wave': return `The Black Keep sent ${ARMY[e.a] || 'an army'} (${fmt(e.n)} strong).`;
      case 'held': return `${cap(ARMY[e.a] || 'an army')} of ${fmt(e.n)} was beaten${e.d ? ` after ${span(e.d)}` : ''}.`;
      case 'quest': return mine ? `You finished a quest: ${e.a || 'a quest'}.` : `${who} finished a quest: ${e.a || 'a quest'}.`;
      case 'campSaved': return `${e.a ? cap(e.a) : 'A town'} held off the raid on it.`;
      case 'campLost': return `${e.a ? cap(e.a) : 'A town'} was overrun by raiders.`;
      case 'wagonSafe': return 'The cargo wagon came through safely.';
      case 'wagonLost': return 'The cargo wagon was lost on the road.';
      case 'obelisk': return e.a === 'up' ? 'A Black Obelisk rose.' : e.a === 'broken' ? 'A Black Obelisk was broken.' : 'A Black Obelisk stood its time: the Regent grew stronger.';
      case 'rebelCamp': return e.a === 'up' ? 'Rebels pitched a camp.' : 'A rebel camp was burnt.';
      case 'bossOn': return 'The fight with the Iron Regent began.';
      case 'bossOff': return e.a === 'reset' ? 'The Iron Regent drove everyone off and healed.' : 'The fight with the Iron Regent ended.';
      case 'bossPhase': return `The Iron Regent: ${e.a || 'a new phase'}.`;
      case 'victory': return e.s != null ? `${mine ? 'You' : who} struck the Iron Regent down: the March is free.` : 'The Iron Regent fell: the March is free.';
      case 'defeat': return 'Every hero and empire fell.';
      case 'level': return mine ? `Your hero reached level ${fmt(e.n)}.` : `${who}'s hero reached level ${fmt(e.n)}.`;
      case 'heroFallen': return mine ? 'Your hero fell for good.' : `${who}'s hero fell for good.`;
      case 'strength': return `The Regent's Strength reached ${fmt(e.n)}.`;
      case 'difficulty': return `The vote is in: ${e.a}.`;
      case 'wonder': return mine ? 'You launched a Falling Star.' : `${who} launched a Falling Star.`;
    }
    return '';
  }
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  const when = e => { const c = dayClock(e.t); return { day: c.dayNo, clock: hm(c.minute), into: e.t }; };
  function rows(list) {
    let day = -1, out = '';
    for (const e of list) {
      const w = when(e), t = text(e); if (!t) continue;
      if (w.day !== day) { day = w.day; out += `<li class="cm-tl-day"><b>Day ${fmt(day)}</b></li>`; }
      out += `<li class="cm-tl-row cm-tl-${GROUP[e.k] || 'people'}${e.s === app.seat ? ' cm-tl-mine' : ''}"><time>${w.clock}<small>${span(w.into)} in</small></time><span>${esc(t)}</span></li>`;
    }
    return out;
  }

  // ---------------------------------------------------------------- the timeline window
  let chip = 'all', data = null;
  async function fetchStory() {
    const r = await units.timeline();
    if (r?.seats) { const by = new Map(r.seats.map(s => [s.seat, s.name])); names = s => (s === app.seat ? 'You' : by.get(s) || `Player ${s + 1}`); }
    return r;
  }
  async function openTimeline() {
    data = null;
    windows.open({ id: 'timeline', title: 'This world\'s story', size: 'wide', cls: 'cm-tlwin', render(body) {
      if (!data) { body.innerHTML = '<p class="cm-dim">Reading the world\'s story…</p>'; return; }
      const list = data.list.filter(e => chip === 'all' || GROUP[e.k] === chip);
      const T = {}; for (const e of data.list) T[e.k] = (T[e.k] || 0) + 1;
      const c = dayClock(data.time);
      body.innerHTML = `<div class="cm-tl">
        <div class="cm-tl-now"><div><b>Day ${fmt(c.dayNo)}, ${hm(c.minute)}</b><small>${span(data.time)} played</small></div>
          <dl><div><dt>War bands beaten</dt><dd>${fmt(T.held || 0)}</dd></div><div><dt>Ages reached</dt><dd>${fmt(T.age || 0)}</dd></div><div><dt>Quests done</dt><dd>${fmt(T.quest || 0)}</dd></div><div><dt>Fights with the Regent</dt><dd>${fmt(T.bossOn || 0)}</dd></div></dl></div>
        <div class="cm-tl-chips" role="group" aria-label="Show">${CHIPS.map(([k, t]) => `<button type="button" class="cm-btn cm-small${chip === k ? ' cm-on' : ''}" data-tl="${k}" aria-pressed="${chip === k}">${esc(t)}</button>`).join('')}</div>
        ${list.length ? `<ol class="cm-tl-list" reversed>${rows([...list].reverse())}</ol>` : '<p class="cm-dim">Nothing of that kind yet.</p>'}
        <p class="cm-dim cm-tl-foot">A day on the March is 48 minutes of play. The world's clock stops while nobody is in it.</p>
      </div>`;
      body.onclick = e => { const b = e.target.closest('[data-tl]'); if (!b) return; chip = b.dataset.tl; windows.find('timeline')?.render(); setTimeout(() => document.querySelector(`[data-tl="${chip}"]`)?.focus({ preventScroll: true }), 20); };
    } });
    data = await fetchStory() || { list: [], time: app.simTime || 0 };
    windows.find('timeline')?.render();
  }
  /** The win / lose screen's part of the story: the biggest moments (newest last). */
  async function storyInto(el, max = 14) {
    if (!el) return;
    const r = await fetchStory(); if (!r) return;
    const big = r.list.filter(e => ['age', 'held', 'bossOn', 'bossPhase', 'victory', 'defeat', 'fallen', 'campSaved', 'wonder', 'join'].includes(e.k));
    const pick = big.length > max ? [...big.slice(0, 3), ...big.slice(-(max - 3))] : big;
    el.innerHTML = `<h2>The story of this world</h2><ol class="cm-tl-list cm-tl-short">${rows(pick)}</ol><button type="button" class="cm-btn cm-small" data-end="story">The whole story</button>`;
  }

  // ---------------------------------------------------------------- "While you were away"
  function away(m) {
    const T = m.then || {}, N = m.now || {};
    const line = (label, a, b, kind = '') => { const d = (b ?? 0) - (a ?? 0); return `<div class="cm-aw-row"><dt>${esc(label)}</dt><dd>${fmt(Math.floor(a ?? 0))} <span aria-hidden="true">→</span> <b>${fmt(Math.floor(b ?? 0))}</b>${d ? ` <small class="${d > 0 ? 'cm-good' : 'cm-bad'}">${d > 0 ? '+' : '−'}${fmt(Math.abs(Math.floor(d)))}</small>` : ''}${kind}</dd></div>`; };
    const H = m.helper, did = H ? [
      H.trained && `${fmt(H.trained)} ${H.trained === 1 ? 'soldier' : 'soldiers'} trained to keep your army at ${fmt(H.level?.soldiers || 0)}`,
      H.workers && `${fmt(H.workers)} ${H.workers === 1 ? 'worker' : 'workers'} trained (you left ${fmt(H.level?.workers || 0)})`,
      H.repaired && `${fmt(H.repaired)} ${H.repaired === 1 ? 'building' : 'buildings'} sent workers to repair`,
      H.rebuilt && `${fmt(H.rebuilt)} lost ${H.rebuilt === 1 ? 'building' : 'buildings'} laid again where ${H.rebuilt === 1 ? 'it' : 'they'} stood`,
      H.finished && `${fmt(H.finished)} of your building ${H.finished === 1 ? 'site' : 'sites'} worked on`,
      H.rations && `rations ${H.rations > 0 ? 'up' : 'down'} by ${fmt(Math.abs(H.rations))}`,
      H.tax && `tax ${H.tax > 0 ? 'up' : 'down'} by ${fmt(Math.abs(H.tax))}`,
    ].filter(Boolean) : [];
    const lost = m.lost || {};
    // (U1) a hero player has no town (no numbers to show); a wagon not yet unpacked has none to look after
    const town = !!(m.then && m.now && m.then.gold != null), packed = town && !T.buildings && !N.buildings;
    const care = !town ? '' : packed ? 'Your wagon waited for you, still packed: there was no town to look after yet.' : m.care ? 'A helper looked after your town: it kept it fed and content, defended it and kept it at the size you left it. It began no age or research and kept half your store.' : 'Your town waited for you: nobody worked it.';
    windows.open({ id: 'away', title: 'While you were away', size: 'narrow', cls: 'cm-awwin', render(body) {
      body.innerHTML = `<div class="cm-aw">
        <p class="cm-aw-kicker">${span(m.secs)} of play went by${m.wallSecs > m.secs + 60 ? ` (you were gone ${span(m.wallSecs)}; the world waited while nobody was in it)` : ''}.</p>
        ${care ? `<p>${care}</p>` : ''}
        ${town ? `<dl class="cm-aw-grid">${line('Gold', T.gold, N.gold)}${line('Wood', T.wood, N.wood)}${line('Food', T.food, N.food)}${line('People', T.people, N.people)}${line('Buildings', T.buildings, N.buildings)}${N.age !== T.age ? `<div class="cm-aw-row"><dt>Age</dt><dd><b>${esc(ageName(N.age))}</b></dd></div>` : ''}</dl>` : ''}
        ${m.hero ? `<p>Your hero: level ${fmt(m.hero.from)}${m.hero.to !== m.hero.from ? ` → <b>${fmt(m.hero.to)}</b>` : ''}${m.hero.lives !== m.hero.livesThen ? ` · ${fmt(m.hero.lives)} ${m.hero.lives === 1 ? 'life' : 'lives'} left` : ''}.</p>` : ''}
        <ul class="cm-aw-list">
          ${lost.soldiers || lost.workers || lost.buildings ? `<li class="cm-bad">Lost: ${[lost.soldiers && `${fmt(lost.soldiers)} ${lost.soldiers === 1 ? 'soldier' : 'soldiers'}`, lost.workers && `${fmt(lost.workers)} ${lost.workers === 1 ? 'worker' : 'workers'}`, lost.buildings && `${fmt(lost.buildings)} ${lost.buildings === 1 ? 'building' : 'buildings'}`].filter(Boolean).join(', ')}</li>` : '<li class="cm-good">Nothing of yours was lost.</li>'}
          ${m.killed ? `<li class="cm-good">Your people slew ${fmt(m.killed)} ${m.killed === 1 ? 'foe' : 'foes'}.</li>` : ''}
          ${m.fires ? `<li>${fmt(m.fires)} house ${m.fires === 1 ? 'fire' : 'fires'}.</li>` : ''}
          ${did.map(d => `<li>The helper: ${esc(d)}.</li>`).join('')}
        </ul>
        ${m.world?.length ? `<h3>Meanwhile on the March</h3><ol class="cm-tl-list cm-tl-short">${rows(m.world)}</ol>` : ''}
        <button type="button" class="cm-btn cm-primary" data-aw="ok">Back to the March</button>
      </div>`;
      body.onclick = e => { const b = e.target.closest('[data-aw]'); if (b) windows.find('away')?.close(); };
    } });
    setTimeout(() => document.querySelector('[data-aw=ok]')?.focus({ preventScroll: true }), 40);
  }

  // ---------------------------------------------------------------- the pace in numbers
  /** What a pace changes, for `players` players at a difficulty: [[what, the map's, this pace's]]. */
  function paceLines(pace = 'map', players = 1, level = 2) {
    const p = PACES[pace] || 1, td = rules.difficulty.levels[level]?.td ?? 6, W = rules.waves, P = Math.max(1, players);
    const every = Math.max(10, W.every - W.everyPerPlayer * P);
    const mins = s => (s >= 120 ? `${fmt(Math.round(s / 6) / 10)} min` : `${fmt(Math.round(s))} s`);
    return [
      ['The Regent\'s Strength rises every', mins(strengthPeriod(rules, td)), mins(strengthPeriod(rules, td) / p)],
      ['A war band sets out every', mins(every), mins(every / p)],
      ['A great army every', mins(W.bigEvery), mins(W.bigEvery / p)],
      ['A chance of an event every', mins(rollEvery), mins(rollEvery / p)],
    ];
  }
  function paceChoice(cur, attr, key = 'pace') {
    return `<div class="cm-seg">${Object.keys(PACE_TEXT).map(k => `<button type="button" class="cm-btn cm-small${cur === k ? ' cm-on' : ''}" data-${attr}="${key}" data-v="${k}" aria-pressed="${cur === k}">${esc(PACE_TEXT[k][0])}</button>`).join('')}</div>`;
  }
  function paceTable(pace, players, level) {
    if (pace === 'map') return `<small class="cm-dim">${esc(PACE_TEXT.map[1])} Towns, research, heroes and the lairs keep their own times at every pace.</small>`;
    return `<small class="cm-dim">${esc(PACE_TEXT[pace][1])} Towns, research, heroes and the lairs keep their own times.</small>
      <table class="cm-pace"><thead><tr><th></th><th>Map pace</th><th>${esc(PACE_TEXT[pace][0])}</th></tr></thead><tbody>${paceLines(pace, players, level).map(([a, b, c]) => `<tr><th>${esc(a)}</th><td>${b}</td><td><b>${c}</b></td></tr>`).join('')}</tbody></table>`;
  }
  return { openTimeline, storyInto, away, paceLines, paceChoice, paceTable, text };
}
