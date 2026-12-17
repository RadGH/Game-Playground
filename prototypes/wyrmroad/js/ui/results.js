// Results after a cleared chapter (R9, 2026-12-17 — game-standards §5: no rating here, that is for party minigames
// only; the feedback road is ☰ → Report a bug). The head: the place, the chapter, then four tiles — time (and a new
// best / the best so far), KOs, gold and experience for the whole party. A card per hero: portrait, name and class,
// KOs / damage / experience / gold, the level line, every item found as its own picture in its rarity frame, and the
// choices with a price at work in this chapter. An ending card at the end of a road. Continue plays the closing
// scene, then the map.
import { hp as n } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { esc, CLASS_NAMES, itemName, rarityName, rarityColor, timeText, placeShort, chapterPlace, endingOf } from './text.js';
import { pickSideReward } from './sidereward.js';
import { choiceLines } from './boons.js';
import { logEvent } from './insights.js';

export function resultsScreen(app, { result, leadId, party } = {}) {
  const { data } = app;
  if (!result) { app.go('title'); return; }
  const ch = data.chapters.chapters.find(c => c.id === result.chapter) || data.chapters.chapters[result.chIndex];
  const lead = app.hero(leadId);
  const mine = result.rows.filter(r => !r.bot);
  const secs = Math.round(result.time);
  const first = mine.length > 0 && mine.every(r => !r.best);
  const best = mine.map(r => r.best).filter(Boolean).sort((a, b) => a - b)[0] || null;     // the best before this clear
  const newBest = !first && best != null && secs < best;
  const sum = k => result.rows.reduce((a, r) => a + (r[k] || 0), 0);
  /** The choice chapters this hero has walked (only roads they know are named). */
  const forks = () => {
    const outros = new Set(Object.values(data.acts?.choices || {}));
    const names = data.chapters.chapters.filter(c => outros.has(c.outro) && lead?.story?.done?.includes(c.id)).map(c => c.name);
    return names.length > 1 ? `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}` : names[0] || 'a choice chapter';
  };
  /** The end of an Act III road: which ending this was, how many of the four this hero has found, and where the other
   *  roads begin (a choice chapter played again asks again). Heroes put on another hero's road say so (co-op). */
  function endingCard() {
    const fin = result.rows.find(r => r.finale)?.finale || (ch.ending || null), E = endingOf(data, fin);
    const moved = result.rows.filter(r => r.roadChanged && !r.bot);
    const movedHtml = moved.length ? `<p class="wr-road-note">${icon('map')}<span>${moved.map(r => esc(r.name)).join(' and ')} ${moved.length > 1 ? 'walk' : 'walks'} this road now: ${esc(chapterPlace(data, ch.id).road)}</span></p>` : '';
    if (!E) return movedHtml;
    const all = Object.keys(data.acts?.endings || {}), found = lead?.story?.endings?.length || 1;
    return `<section class="wr-ending-card" aria-label="Ending">
      <p class="wr-kicker">Ending found · ${n(found)} of ${n(all.length)}</p>
      <h3>${icon('star')}<span>${esc(E.name)}</span></h3>
      <p class="wr-ending-line">${esc(E.line)}</p>
      <p class="wr-ending-hint">${icon('swap')}<span>Walk another road: play ${esc(forks())} again from the map and choose differently.</span></p>
    </section>${movedHtml}`;
  }
  // every item found: its own picture (baked from its Tabard model, R5) in a frame of its rarity's colour, name under it
  const itemHtml = it => `<li class="wr-res-item" style="--rar:${rarityColor(data.items, it)}"><span class="wr-res-pic" data-icon-base="${esc(it.base)}" data-icon-px="56">${icon('bag')}</span><b>${esc(itemName(data.items, it))}</b><small>${esc(rarityName(data.items, it))}</small></li>`;
  const itemsHtml = r => (r.items.length ? `<ul class="wr-res-items">${r.items.map(itemHtml).join('')}</ul>` : '<p class="wr-res-none wr-dim">No gear found this time</p>');
  // the choices with a price working in this chapter (R7's boons): one printer, boons.js
  const choicesHtml = r => {
    const h = r.bot ? null : app.hero(r.heroId);
    const L = h ? choiceLines(data, h, ch) : [];
    return L.length ? `<div class="wr-res-boons"><p class="wr-boons-h">Your choices at work</p><ul class="wr-boons">${L.map(l => `<li class="wr-cx-${l.cls}"><b>${l.cls === 'gain' ? '+' : '−'}</b><span>${esc(l.text)}${l.from ? ` <small class="wr-dim">(${esc(l.from)})</small>` : ''}</span></li>`).join('')}</ul></div>` : '';
  };
  const timeNote = first ? '<em class="wr-res-tag">First clear</em>' : newBest ? `<em class="wr-res-tag">New best</em><small>was ${timeText(best)}</small>` : best != null ? `<small>Best ${timeText(best)}</small>` : '';
  app.ui.innerHTML = `<section class="wr-screen wr-results">
    <header class="wr-results-head">
      <p class="wr-kicker">${esc(placeShort(data, ch.id))} cleared</p>
      <h2>${esc(ch.name)}</h2>
      <button type="button" class="wr-icon-btn wr-results-menu" data-act="menu" aria-label="Menu">${icon('menu')}</button>
    </header>
    <ul class="wr-res-tiles" aria-label="This chapter">
      <li class="wr-res-tile${newBest || first ? ' wr-res-tile-hi' : ''}">${icon('clock')}<span><b>${timeText(secs)}</b><small>Time</small></span>${timeNote ? `<span class="wr-res-tile-note">${timeNote}</span>` : ''}</li>
      <li class="wr-res-tile">${icon('skull')}<span><b>${n(result.kills ?? sum('kills'))}</b><small>KOs</small></span></li>
      <li class="wr-res-tile">${icon('gold')}<span><b>+${n(sum('gold'))}</b><small>Gold</small></span></li>
      <li class="wr-res-tile">${icon('arrowUp')}<span><b>+${n(sum('xp'))}</b><small>Experience</small></span></li>
    </ul>
    <div class="wr-results-rows">${result.rows.map((r, i) => `<article class="wr-res-card" style="--pc:${r.color || '#ccc'}">
      <div class="wr-res-who">
        <div class="wr-portrait wr-portrait-md" data-p="${i}"><span class="wr-portrait-wait"></span></div>
        <div><h3>${esc(r.name)}</h3><p class="wr-dim">${esc(CLASS_NAMES[r.cls])}${r.bot ? ' · companion' : ''}</p>
          ${r.to > r.from ? `<p class="wr-res-lv">${icon('arrowUp')}<span>Level ${n(r.from)} → <b>${n(r.to)}</b></span></p>` : `<p class="wr-res-lv wr-res-lv-same">Level ${n(r.to || r.from)}</p>`}</div>
      </div>
      <ul class="wr-res-nums">
        <li><b>${n(r.kills)}</b><span>KOs</span></li><li><b>${n(r.damage)}</b><span>Damage</span></li>
        <li><b>+${n(r.xp)}</b><span>Experience</span></li><li><b>+${n(r.gold)}</b><span>Gold</span></li>
      </ul>
      ${r.bot ? '' : `<div class="wr-res-found"><p class="wr-boons-h">Found</p>${itemsHtml(r)}</div>${choicesHtml(r)}`}
    </article>`).join('')}</div>
    ${endingCard()}
    <footer class="wr-results-foot"><button type="button" class="wr-btn wr-big wr-primary" data-act="next">${icon('next')}<span><b>Continue</b><small>${ch.outro ? 'What happens next' : 'Chapter map'}</small></span></button></footer>
  </section>`;
  const root = app.ui.firstElementChild;
  app.render?.paintItemIcons?.(root, data);
  result.rows.forEach((r, i) => {
    const h = r.bot ? null : app.hero(r.heroId);
    const spec = h ? app.heroSpec(h) : r.spec || null;
    if (spec) app.portrait(spec, 160).then(url => { const el = root.querySelector(`[data-p="${i}"]`); if (el && url) el.innerHTML = `<img src="${url}" alt="">`; });
  });
  // the insights log (game-standards §5, on this device): how long each chapter took, who played, what was found
  logEvent('clear', { chapter: ch.id, time: secs, kos: result.kills ?? sum('kills'), heroes: mine.length, bots: result.rows.length - mine.length, items: mine.reduce((a, r) => a + r.items.length, 0), first, newBest, online: !!result.online });
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    if (b.dataset.act === 'menu') return app.openMenu();
    if (b.dataset.act === 'next') {
      const toMap = () => app.go('map', { heroId: lead?.id });
      // R7: the party's own heroes come along — a choice in the closing scene is asked of each of them
      const heroes = (party || []).filter(x => !x.bot && x.heroId && x.heroId !== lead?.id).map(x => app.hero(x.heroId)).filter(Boolean);
      if (ch.outro) app.go('story', { scene: ch.outro, chapter: ch.id, heroId: lead?.id, heroes, then: toMap, afterEnding: toMap });
      else toMap();
    }
  });
  // R8: a side path ends in a reward picked from three (each of the party's own heroes in turn); it joins the hero's card
  if (ch.side) (async () => {
    for (const [i, r] of result.rows.entries()) {
      const h = r.bot ? null : app.hero(r.heroId); if (!h) continue;
      const it = await pickSideReward(app, h, ch.id, { first: !r.best });
      if (!it || !root.isConnected) continue;
      r.items.push(it);
      const box = root.querySelectorAll('.wr-res-card')[i]?.querySelector('.wr-res-found'); if (box) { box.innerHTML = `<p class="wr-boons-h">Found</p>${itemsHtml(r)}`; app.render?.paintItemIcons?.(box, data); }
    }
  })().catch(e => console.error('[wyrmroad] side reward', e));
  app.view.scenic(true);
  app.audio.play('quest.complete');
  setTimeout(() => root.querySelector('[data-act="next"]')?.focus({ preventScroll: true }), 60);
}
