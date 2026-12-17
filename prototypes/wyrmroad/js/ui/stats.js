// "My games" (game-standards §4 stats, §5 a player's own history; R9.10 2026-12-17): your road so far on this device —
// four tiles (chapters, side paths, endings, KOs), a row of smaller numbers (heroes, highest level, time played,
// clears, falls, chapters left half way, online games), your best time on each chapter with the hero who set it, the
// last things that happened, and the choices you picked most. Read from the save (certain) and this device's history
// (js/ui/insights.js). One scroller (the sheet's body).
import { hp as n } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { esc, timeText } from './text.js';
import { openSheet } from './kit.js';
import { myStats } from './insights.js';
import { optionOf, choiceOf } from '../sim/choices.js';

const playTime = s => { const m = Math.round((s || 0) / 60); return m < 60 ? `${n(m)} min` : `${n(Math.floor(m / 60))} h ${n(m % 60)} min`; };
const ago = at => { const m = Math.max(0, Math.round((Date.now() - at) / 60000)); return m < 1 ? 'just now' : m < 60 ? `${n(m)} min ago` : m < 48 * 60 ? `${n(Math.round(m / 60))} h ago` : `${n(Math.round(m / 1440))} days ago`; };

export function openStats(app) {
  const { data } = app;
  const S = myStats(data, app.save);
  const name = id => data.chapters.chapters.find(c => c.id === id)?.name || 'a chapter';
  const pickName = (c, p) => { const o = optionOf(data, c, p); return o ? `${choiceOf(data, c)?.title || ''}${choiceOf(data, c)?.title ? ': ' : ''}${o.label}` : null; };
  const recentLine = x => {
    const p = x.p || {};
    if (x.e === 'clear') return [icon('check'), `Cleared ${esc(name(p.chapter))} in ${timeText(p.time)}${p.kos ? ` · ${n(p.kos)} KOs` : ''}${p.newBest ? ' · <b>new best</b>' : ''}`];
    if (x.e === 'lost') return [icon('skull'), `Fell in ${esc(name(p.chapter))}, fight ${n((p.section || 0) + 1)}`];
    if (x.e === 'leave') return [icon('back'), `Left ${esc(name(p.chapter))} at fight ${n((p.section || 0) + 1)}`];
    if (x.e === 'choice') { const t = pickName(p.choice, p.pick); return t ? [icon('swap'), esc(t)] : null; }
    if (x.e === 'online') return [icon('globe'), p.what === 'watch' ? 'Watched an online room' : p.what === 'host' ? 'Hosted an online room' : 'Joined an online room'];
    return null;
  };
  const recent = S.recent.map(x => [x, recentLine(x)]).filter(([, l]) => l);
  const picks = Object.entries(S.picks).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, v]) => { const [c, p] = k.split('|'); return [pickName(c, p), v]; }).filter(([t]) => t);
  const tile = (ic, big, label, sub = '') => `<li class="wr-st-tile">${icon(ic)}<b>${big}</b><span>${esc(label)}</span>${sub ? `<small>${esc(sub)}</small>` : ''}</li>`;
  const body = !S.heroes && !S.clears ? `<p class="wr-st-empty">${icon('scroll')}<span>Nothing here yet. Make a hero and clear your first chapter: your times, KOs and choices gather here.</span></p>` : `
    <ul class="wr-st-tiles">
      ${tile('map', `${n(S.chaptersDone)}<small>/${n(S.chaptersAll)}</small>`, 'Chapters cleared')}
      ${tile('star', `${n(S.endings)}<small>/${n(S.endingsAll)}</small>`, 'Endings found')}
      ${tile('swap', `${n(S.sidesDone)}<small>/${n(S.sidesAll)}</small>`, 'Side paths')}
      ${tile('skull', n(S.kos), 'KOs', S.clears ? `in ${n(S.clears)} clears on this device` : '')}
    </ul>
    <dl class="wr-st-row">
      <div><dt>Heroes</dt><dd>${n(S.heroes)}</dd></div><div><dt>Highest level</dt><dd>${n(S.topLevel)}</dd></div>
      <div><dt>Time played</dt><dd>${playTime(S.playSecs)}</dd></div><div><dt>Falls</dt><dd>${n(S.lost)}</dd></div>
      <div><dt>Left half way</dt><dd>${n(S.left)}</dd></div><div><dt>Online games</dt><dd>${n(S.online)}</dd></div>
    </dl>
    <section class="wr-st-sec"><h3>${icon('clock')}Best times</h3>
      ${S.best.length ? `<table class="wr-st-best"><tbody>${S.best.map(b => `<tr><th scope="row">${esc(b.name)}</th><td>${timeText(b.secs)}</td><td class="wr-dim">${esc(b.hero)}</td></tr>`).join('')}</tbody></table>` : '<p class="wr-dim">Clear a chapter to set a time.</p>'}
    </section>
    <section class="wr-st-sec"><h3>${icon('scroll')}Lately</h3>
      ${recent.length ? `<ul class="wr-st-recent">${recent.map(([x, [ic, t]]) => `<li>${ic}<span>${t}</span><small>${ago(x.at)}</small></li>`).join('')}</ul>` : '<p class="wr-dim">Your clears, falls and choices show here.</p>'}
    </section>
    ${picks.length ? `<section class="wr-st-sec"><h3>${icon('swap')}Choices you made</h3><ul class="wr-st-picks">${picks.map(([t, v]) => `<li><span>${esc(t)}</span><b>× ${n(v)}</b></li>`).join('')}</ul></section>` : ''}`;
  return openSheet({ title: 'My games', wide: true, cls: 'wr-mygames', body });
}
