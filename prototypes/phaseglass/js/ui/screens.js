// Phaseglass screens: the first-visit card, the title, the map of levels (one chapter a page; the buds and the water are
// drawn by the picture, the buttons here sit on them), the play HUD (with the solved card), the passage into a new
// chapter and the chapter-complete card. Each is its own screen with one job; buttons carry data-act and main.js decides what they do.
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { paintThumb } from './thumb.js';
import { controlsLine } from '../input.js';
import { mapLayout, MAP_WIDE, strandOf } from '../render/scenes.js';
import { GLASS, TAPS } from '../free.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const minutes = s => (s < 90 ? `${fmt(Math.max(1, Math.round(s)), { decimals: 0 })} s` : `${fmt(Math.round(s / 60), { decimals: 0 })} min`);
// a key or controller button named on its button, shown only while that device is in use (CSS: html[data-device])
const key = (k, p) => `<kbd class="pg-k" data-k="${k}" data-p="${p}"></kbd>`;

export function createScreens(app) {
  const ui = document.getElementById('ui');
  ui.innerHTML = `
    <section class="pg-screen pg-warn" data-screen="warn" hidden></section>
    <section class="pg-screen pg-title" data-screen="title" hidden></section>
    <section class="pg-screen pg-levels" data-screen="levels" hidden></section>
    <div class="pg-hud" data-screen="play" hidden></div>
    <section class="pg-screen pg-passage" data-screen="passage" hidden></section>
    <section class="pg-screen pg-chapter" data-screen="chapter" hidden></section>
    <div class="pg-hud pg-free" data-screen="free" hidden></div>
    <section class="pg-screen pg-passage pg-ending" data-screen="ending" hidden></section>`;
  const el = name => ui.querySelector(`[data-screen="${name}"]`);
  const S = {};

  S.show = mode => {
    for (const n of ui.children) n.hidden = n.dataset.screen !== mode;
    document.body.dataset.mode = mode;
    const first = el(mode)?.querySelector('[data-first]');
    if (first && app.input?.device !== 'touch') try { first.focus({ preventScroll: true }); } catch { /* not focusable */ }
  };

  // ---- first visit: bright moving patterns, and a choice
  S.warn = () => {
    el('warn').innerHTML = `<div class="pg-card">
      <small class="pg-eyebrow">Before you start</small>
      <h2>Bright, moving patterns</h2>
      <p>Phaseglass fills the screen with rippling, shifting colour. If pictures like that bother you, pick Calm. You can change it any time in Settings.</p>
      <div class="pg-choice">
        <button type="button" class="pg-btn" data-act="warn-calm"><b>Calm visuals</b><small>Slow ripples, no trails</small></button>
        <button type="button" class="pg-btn pg-main" data-act="warn-full" data-first><b>Full visuals</b><small>Trails, glow and drift</small></button>
      </div>
    </div>`;
  };

  // ---- title
  S.titleScreen = () => {
    const next = app.nextLevel(), any = Object.keys(app.save.solved).length > 0;
    el('title').innerHTML = `
      <button type="button" class="pg-round pg-corner" data-act="menu" aria-label="Menu">${icon('menu')}</button>
      <div class="pg-mark">
        <h1>Phaseglass</h1>
        <div class="pg-mark-echo" aria-hidden="true">Phaseglass</div>
        <p>Ripples, mirrors and quiet water</p>
      </div>
      <nav class="pg-title-nav">
        <button type="button" class="pg-btn pg-main pg-play" data-act="play" data-first>${icon('play', 20)}<span><b>${any ? 'Continue' : 'Play'}</b>${next ? `<small>${esc(next.chapterName)} · ${next.no} · ${esc(next.name)}</small>` : ''}</span></button>
        <div class="pg-title-pair">
          <button type="button" class="pg-btn" data-act="levels">${icon('levels', 20)}<span><b>Levels</b></span></button>
          ${app.freeOpen() ? `<button type="button" class="pg-btn" data-act="free">${icon('wave', 20)}<span><b>Open Water</b></span></button>` : ''}
        </div>
        <div class="pg-title-row">
          <button type="button" class="pg-chip" data-act="settings">${icon('settings', 18)}Settings</button>
          <button type="button" class="pg-chip" data-act="news" data-news>${icon('news', 18)}What's new<i class="pg-dot" hidden></i></button>
          <button type="button" class="pg-chip" data-act="credits">${icon('credits', 18)}Credits</button>
        </div>
      </nav>
      <p class="pg-note">Bright, moving patterns. Calmer visuals are in Settings.</p>`;
    S.newsDot(app.unread || 0);
  };
  S.newsDot = n => { for (const d of document.querySelectorAll('.pg-dot')) d.hidden = !(n > 0); };

  // ---- levels: a living map. One chapter a page; the last page lists what is still to come — or, now that every
  // chapter is built (R4), the whole water: every chapter with what is solved in it, and the ending to watch again.
  S.map = { page: 0, nodes: [], chapter: null };
  S.pages = () => [...app.book.chapters.map(ch => ({ kind: 'chapter', ch })), { kind: (app.book.later || []).length ? 'later' : 'whole' }];
  S.levels = (page = null) => {
    const open = app.openSet(), solved = app.save.solved, book = app.book, pages = S.pages(), next = app.nextLevel();
    if (page == null) page = Math.max(0, book.chapters.findIndex(c => c.id === next?.chapter));
    page = Math.min(pages.length - 1, Math.max(0, page));
    const P = pages[page], ch = P.ch || null, c = ch ? book.chapters.indexOf(ch) : -1;
    const lvls = ch ? app.levels.filter(l => l.chapter === ch.id) : [], done = lvls.filter(l => solved[l.id]).length;
    const head = ch
      ? `<small class="pg-eyebrow">Chapter ${c + 1}</small><h3>${esc(ch.name)}</h3><p>${esc(ch.line)}</p><span class="pg-count">${done} of ${lvls.length}</span>`
      : P.kind === 'whole' ? `<small class="pg-eyebrow">Phaseglass</small><h3>The whole water</h3><span class="pg-count">${Object.keys(solved).filter(id => app.levels.some(l => l.id === id)).length} of ${app.levels.length}</span>`
      : `<small class="pg-eyebrow">Later</small><h3>Still to come</h3><p>More water, further out.</p>`;
    const whole = P.kind !== 'whole' ? '' : `<ul class="pg-laters pg-wholes">${book.chapters.map((c2, i) => { const lv = app.levels.filter(l => l.chapter === c2.id), n = lv.filter(l => solved[l.id]).length; return `<li><button type="button" class="pg-whole ${n === lv.length ? 'is-done' : n ? 'is-part' : ''}" data-act="page" data-page="${i}" data-mood="${esc(c2.id)}" ${i === 0 ? 'data-first' : ''}><i></i><small class="pg-eyebrow">Chapter ${i + 1}</small><b>${esc(c2.name)}</b><em>${n} of ${lv.length}</em></button></li>`; }).join('')}
      ${app.endingOpen() ? `<li class="pg-later-act"><button type="button" class="pg-btn" data-act="ending">${icon('play', 18)}<span><b>Watch the ending</b><small>The whole water, played out</small></span></button></li>` : ''}</ul>`;
    const later = ch || P.kind === 'whole' ? whole : `<ul class="pg-laters">${(book.later || []).map((l, i) => `<li class="pg-later" data-mood="${esc(l.id)}"><small class="pg-eyebrow">Chapter ${book.chapters.length + i + 1}</small><b>${esc(l.name)}</b><span>${esc(l.line)}</span><em>Later</em></li>`).join('')}
      ${app.endingOpen() ? `<li class="pg-later-act"><button type="button" class="pg-btn" data-act="ending">${icon('play', 18)}<span><b>Watch the ending</b><small>The water so far, played out</small></span></button></li>` : ''}</ul>`;
    el('levels').innerHTML = `
      <header class="pg-bar"><button type="button" class="pg-round" data-act="title" aria-label="Back to the title">${icon('back')}</button><h2>Levels</h2><button type="button" class="pg-round" data-act="menu" aria-label="Menu">${icon('menu')}</button></header>
      <div class="pg-map-head" data-map-head>${head}</div>
      <svg class="pg-map-path" data-map-path aria-hidden="true"></svg>
      <div class="pg-nodes" data-nodes>${lvls.map(l => {
        const state = solved[l.id] ? 'solved' : open.has(l.id) ? 'open' : 'locked';
        return `<button type="button" class="pg-node is-${state}" data-act="level" data-level="${esc(l.id)}" ${state === 'locked' ? 'disabled' : ''} ${l.id === next?.id ? 'data-first' : ''} aria-label="${l.no}. ${esc(l.name)}${state === 'solved' ? ', solved' : state === 'locked' ? ', locked' : ''}">
          <span class="pg-node-pic"><i>${state === 'locked' ? icon('lock', 16) : l.no}</i></span>
          <span class="pg-node-name">${esc(l.name)}</span></button>`;
      }).join('')}</div>
      ${later}
      <nav class="pg-pager" data-pager aria-label="Chapters">
        <button type="button" class="pg-round" data-act="page-prev" aria-label="The chapter before" ${page === 0 ? 'disabled' : ''}>${icon('back')}${key('Q', 'LB')}</button>
        <div class="pg-pagedots">${pages.map((p, i) => `<button type="button" class="pg-pagedot" data-act="page" data-page="${i}" aria-label="${p.ch ? `Chapter ${i + 1}: ${esc(p.ch.name)}` : p.kind === 'whole' ? 'The whole water' : 'Still to come'}" ${i === page ? 'aria-current="true"' : ''}><i></i></button>`).join('')}</div>
        <button type="button" class="pg-round" data-act="page-next" aria-label="The chapter after" ${page === pages.length - 1 ? 'disabled' : ''} ${ch && !lvls.some(l => l.id === next?.id) ? 'data-first' : ''}>${icon('next')}${key('E', 'RB')}</button>
      </nav>`;
    const spots = ch ? mapLayout(ch.map || 'path', lvls.length, { wide: S.wideMap() }) : [];
    S.map = { page, chapter: ch?.id || null, mood: ch?.id || book.later?.[0]?.id || 'ending', nodes: lvls.map((l, i) => ({ id: l.id, x: spots[i][0], y: spots[i][1], side: strandOf(spots[i], S.wideMap()), state: solved[l.id] ? 'solved' : open.has(l.id) ? 'open' : 'locked' })) };
    S.placeMap();
    const first = el('levels').querySelector('[data-first]:not(:disabled)') || el('levels').querySelector('.pg-pagedot[aria-current]');
    if (first && app.input?.device !== 'touch') try { first.focus({ preventScroll: true }); } catch { /* not focusable */ }
  };
  /** A wide screen (a desktop, a tablet on its side): the map is laid out across it, not as a phone's tall column. */
  S.wideMap = () => innerWidth >= 900 && innerWidth > innerHeight * 1.25;
  /** How much of the screen the map's own chrome takes (the picture fits the water between), and the box the map needs in field units. */
  S.mapReserve = () => {
    const h = el('levels').querySelector('[data-map-head]'), p = el('levels').querySelector('[data-pager]');
    if (!h || !p || el('levels').hidden) return null;
    const wide = S.wideMap();
    return { top: h.getBoundingClientRect().bottom + (wide ? 44 : 26), bottom: innerHeight - p.getBoundingClientRect().top + (wide ? 56 : 30), fit: wide ? MAP_WIDE : null };
  };
  /** Put each level's button on its bud (after the picture has been sized), and draw the thread between them. */
  S.placeMap = () => {
    const box = el('levels'), nodes = S.map.nodes;
    if (!nodes.length) return;
    const pts = nodes.map(n => app.view.toScreen(n.x, n.y));
    [...box.querySelectorAll('.pg-node')].forEach((b, i) => { b.style.left = `${pts[i][0]}px`; b.style.top = `${pts[i][1]}px`; });
    const svg = box.querySelector('[data-map-path]');
    svg.setAttribute('viewBox', `0 0 ${innerWidth} ${innerHeight}`);
    svg.innerHTML = pts.slice(1).map((p, i) => {
      const q = pts[i], d = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, r = 0.6 * app.view.scale + 5, ux = (p[0] - q[0]) / d, uy = (p[1] - q[1]) / d;
      const lit = nodes[i].state === 'solved' && nodes[i + 1].state !== 'locked';
      return d > r * 2 ? `<line x1="${(q[0] + ux * r).toFixed(1)}" y1="${(q[1] + uy * r).toFixed(1)}" x2="${(p[0] - ux * r).toFixed(1)}" y2="${(p[1] - uy * r).toFixed(1)}" class="${lit ? 'is-lit' : ''}"/>` : '';
    }).join('');
  };

  // ---- play HUD
  S.hud = () => {
    const lv = app.play.level;
    el('play').innerHTML = `
      <header class="pg-top">
        <button type="button" class="pg-round" data-act="menu" aria-label="Menu">${icon('menu')}${key('Esc', 'Start')}</button>
        <div class="pg-where"><small>${esc(lv.chapterName)} · ${lv.no} of ${lv.of}</small><b>${esc(lv.name)}</b>
          <div class="pg-pips" data-pips role="img" aria-label="">${lv.targets.map(t => `<i class="pg-pip ${t.want === 'still' ? 'is-hollow' : 'is-bud'}${t.want !== 'still' && lv.tones ? [' is-rose', ' is-blue', ' is-white'][t.tone || 0] : ''}"></i>`).join('')}</div></div>
        <button type="button" class="pg-round" data-act="restart" aria-label="Start over">${icon('restart')}${key('R', 'X')}</button>
      </header>
      <div class="pg-foot">
        <p class="pg-line" data-line>${esc(lv.hint || '')}</p>
        <p class="pg-keys" data-keys></p>
      </div>
      <button type="button" class="pg-hintbtn" data-act="hint" data-hintbtn hidden>${icon('hint', 20)}<span>Hint</span>${key('H', 'Y')}</button>
      <div class="pg-solved" data-solved hidden>
        <small class="pg-eyebrow">Solved</small><b>${esc(lv.name)}</b>
        <button type="button" class="pg-chip pg-save" data-act="picture">${icon('picture', 18)}Save picture</button>
        <div class="pg-solved-row">
          <button type="button" class="pg-btn" data-act="levels">${icon('levels', 18)}<span><b>Levels</b></span></button>
          <button type="button" class="pg-btn pg-main" data-act="advance" data-next><span><b>${app.isLastOfChapter(lv) ? 'Finish' : 'Next'}</b></span>${icon('next', 18)}${key('Enter', 'A')}</button>
        </div>
      </div>`;
    S.device(app.input?.device || 'touch');
  };
  S.device = d => { document.documentElement.dataset.device = d; for (const k of ui.querySelectorAll('[data-keys]')) k.textContent = controlsLine(d, app.play.verb, !!k.closest('.pg-free')); };
  S.line = text => { const p = el('play').querySelector('[data-line]'); if (p) { p.textContent = text; p.classList.remove('is-new'); void p.offsetWidth; p.classList.add('is-new'); } };
  /**
   * The row of pips under the level's name: one per target, each filling as its target nears content (a bud's light,
   * a hollow's stillness), glowing once it is, whole once it has held. The same numbers the picture draws on the targets.
   */
  S.pips = (near, charges) => {
    const row = el('play').querySelector('[data-pips]');
    if (!row) return;
    let ok = 0;
    [...row.children].forEach((p, i) => {
      const v = Math.round((near[i] || 0) * 20) / 20, full = (charges[i] || 0) >= 1, there = (near[i] || 0) >= 1;
      if (there) ok++;
      if (p.dataset.v !== String(v)) { p.dataset.v = String(v); p.style.setProperty('--v', v); }
      p.classList.toggle('is-there', there); p.classList.toggle('is-full', full);
    });
    const text = `${ok} of ${near.length} content`;
    if (row.getAttribute('aria-label') !== text) row.setAttribute('aria-label', text);
  };
  /** The Hint button: it comes in once a level has taken a while (main.js decides), and leaves when the hint is showing. */
  S.hintOffer = on => { const b = el('play').querySelector('[data-hintbtn]'); if (b && b.hidden === on) b.hidden = !on; };
  S.solved = on => {
    const box = el('play').querySelector('[data-solved]'), foot = el('play').querySelector('.pg-foot');
    if (!box) return;
    box.hidden = !on; if (foot) foot.hidden = on;
    if (on) S.hintOffer(false);
    if (on && app.input?.device !== 'touch') try { box.querySelector('[data-next]').focus({ preventScroll: true }); } catch { /* gone */ }
  };

  // ---- chapter complete
  S.chapter = ch => {
    const lvls = app.levels.filter(l => l.chapter === ch.id), rows = lvls.map(l => app.save.solved[l.id]).filter(Boolean);
    const secs = rows.reduce((a, r) => a + r.seconds, 0), moves = rows.reduce((a, r) => a + r.moves, 0);
    const built = app.book.chapters[app.book.chapters.indexOf(ch) + 1], nextCh = built || app.book.later?.[0];
    const about = nextCh ? esc(nextCh.line.replace(/\.$/, '').replace(/^./, c => c.toLowerCase())) : '';
    el('chapter').innerHTML = `<div class="pg-card pg-card-wide">
      <small class="pg-eyebrow">Chapter complete</small>
      <h2>${esc(ch.name)}</h2>
      <div class="pg-strip">${lvls.map(l => `<canvas width="72" height="72" data-thumb="${esc(l.id)}" aria-label="${esc(l.name)}"></canvas>`).join('')}</div>
      <dl class="pg-stats"><div><dt>Levels</dt><dd>${rows.length} of ${lvls.length}</dd></div><div><dt>Time</dt><dd>${minutes(secs)}</dd></div><div><dt>Moves</dt><dd>${fmt(moves, { decimals: 0 })}</dd></div></dl>
      ${app.book.chapters.indexOf(ch) === 0 ? '<p><b>Open Water</b> is now on the title: the same water with nothing to solve.</p>' : ''}
      ${nextCh ? `<p>Next comes <b>${esc(nextCh.name)}</b>: ${about}.${built ? '' : ' It arrives in a later update.'}</p>` : ''}
      <div class="pg-choice">${built
        ? `<button type="button" class="pg-btn" data-act="levels">${icon('levels', 18)}<span><b>Levels</b></span></button><button type="button" class="pg-btn pg-main" data-act="chapter-next" data-chapter="${esc(built.id)}" data-first><span><b>Go on</b></span>${icon('next', 18)}</button>`
        : `<button type="button" class="pg-btn" data-act="title">${icon('home', 18)}<span><b>Title</b></span></button><button type="button" class="pg-btn pg-main" data-act="levels" data-first>${icon('levels', 18)}<span><b>Levels</b></span></button>`}</div>
    </div>`;
    for (const cv of el('chapter').querySelectorAll('[data-thumb]')) paintThumb(cv, app.levels.find(l => l.id === cv.dataset.thumb), { solved: true, mood: ch.id });
  };

  // ---- the passage into a new chapter: the water folds behind this; the card comes in after a moment (main.js: passageReady)
  S.passage = ch => {
    const c = app.book.chapters.indexOf(ch);
    el('passage').innerHTML = `<button type="button" class="pg-pass-skip" data-act="passage-skip" aria-label="Show the chapter"></button>
      <div class="pg-pass-card" data-pass hidden>
        <small class="pg-eyebrow">Chapter ${c + 1}</small>
        <h2>${esc(ch.name)}</h2>
        <p>${esc(ch.line)}</p>
        <button type="button" class="pg-btn pg-main" data-act="enter"><span><b>Enter</b></span>${icon('next', 18)}</button>
      </div>`;
  };
  // (the tap that brings a card must not also press a button on it: the card takes no press for its first moment — lessons rule 86)
  const fresh = card => { card.classList.add('is-fresh'); setTimeout(() => card.classList.remove('is-fresh'), 380); };
  S.passageReady = () => {
    const card = el('passage').querySelector('[data-pass]');
    if (!card || !card.hidden) return;
    card.hidden = false; fresh(card); el('passage').querySelector('.pg-pass-skip').hidden = true;
    if (app.input?.device !== 'touch') try { card.querySelector('[data-act="enter"]').focus({ preventScroll: true }); } catch { /* gone */ }
  };

  // ---- Open Water: the field with nothing to solve; a tray of six tools under it
  S.free = () => {
    el('free').innerHTML = `
      <header class="pg-top">
        <button type="button" class="pg-round" data-act="menu" aria-label="Menu">${icon('menu')}${key('Esc', 'Start')}</button>
        <div class="pg-where"><small data-free-mood></small><b>Open Water</b></div>
        <button type="button" class="pg-round" data-act="title" aria-label="Back to the title">${icon('home')}</button>
      </header>
      <p class="pg-keys pg-free-keys" data-keys></p>
      <div class="pg-tray" data-tray role="group" aria-label="Tools"></div>`;
    S.freeTray(); S.device(app.input?.device || 'touch');
  };
  /** The tray as the setup stands: lights (fewer / more), glass, what a tap does, whose water, the fold, Save picture. */
  S.freeTray = () => {
    const tray = el('free').querySelector('[data-tray]'), F = app.free;
    if (!tray || !F) return;
    const had = document.activeElement?.closest?.('[data-tray]') ? document.activeElement.dataset.act : null;
    const moodName = app.book.chapters.find(c => c.id === F.mood)?.name || '', max = GLASS[F.glass].lights;
    const tile = (act, label, value, extra = '') => `<button type="button" class="pg-tile" data-act="${act}" ${extra}><small>${label}</small><b>${esc(value)}</b></button>`;
    tray.innerHTML = `
      ${tile('free-lights', 'Lights', `${F.n} of ${max}`, max < 2 ? 'disabled' : '')}
      ${tile('free-glass', 'Glass', GLASS[F.glass].name)}
      ${tile('free-tap', 'A tap', TAPS[F.tap])}
      ${tile('free-mood', 'Water', moodName, app.freeMoods().length < 2 ? 'disabled' : '')}
      ${tile('free-fold', 'Fold', F.fold ? 'On' : 'Off', `aria-pressed="${F.fold}"`)}
      ${tile('picture', 'Picture', 'Save', 'data-pic')}`;
    el('free').querySelector('[data-free-mood]').textContent = moodName;
    if (had) try { (tray.querySelector(`[data-act="${had}"]:not(:disabled)`) || tray.querySelector('button:not(:disabled)')).focus({ preventScroll: true }); } catch { /* gone */ }
  };
  /** Keys and a controller: H / Y moves the focus into the tray (and back to the water). */
  S.freeFocus = on => { const b = el('free').querySelector('[data-tray] button:not(:disabled)'); try { if (on) b?.focus({ preventScroll: true }); else document.activeElement?.blur?.(); } catch { /* gone */ } };

  // ---- the ending: the journey plays out behind this (main.js, render/scenes.js endingScene); the card comes when it is over
  S.ending = () => {
    const solved = app.save.solved, chs = app.book.chapters, later = app.book.later || [];
    const rows = Object.values(solved), all = app.levels.filter(l => solved[l.id]);
    const secs = all.reduce((a, l) => a + solved[l.id].seconds, 0), moves = all.reduce((a, l) => a + solved[l.id].moves, 0);
    el('ending').innerHTML = `<button type="button" class="pg-pass-skip" data-act="ending-skip" aria-label="Skip to the end"></button>
      <div class="pg-pass-card pg-end-card" data-end hidden>
        <small class="pg-eyebrow">${later.length ? 'The water so far' : all.length === app.levels.length ? 'The whole water' : 'The water so far'}</small>
        <h2>Phaseglass</h2>
        <ol class="pg-end-list">${chs.map(c => { const lv = app.levels.filter(l => l.chapter === c.id), n = lv.filter(l => solved[l.id]).length; return `<li class="${n === lv.length ? 'is-done' : 'is-part'}" data-mood="${esc(c.id)}"><i></i><b>${esc(c.name)}</b><span>${n} of ${lv.length}</span></li>`; }).join('')}${later.map(l => `<li class="is-later"><i></i><b>${esc(l.name)}</b><span>Still to come</span></li>`).join('')}</ol>
        <dl class="pg-stats"><div><dt>Levels</dt><dd>${all.length} of ${app.levels.length}</dd></div><div><dt>Time</dt><dd>${minutes(secs)}</dd></div><div><dt>Moves</dt><dd>${fmt(moves, { decimals: 0 })}</dd></div></dl>
        <div class="pg-choice">
          <button type="button" class="pg-btn" data-act="levels">${icon('levels', 18)}<span><b>Levels</b></span></button>
          <button type="button" class="pg-btn pg-main" data-act="${app.freeOpen() ? 'free' : 'title'}" data-end-go>${icon(app.freeOpen() ? 'wave' : 'home', 18)}<span><b>${app.freeOpen() ? 'Open Water' : 'Title'}</b></span></button>
        </div>
        <button type="button" class="pg-chip pg-end-again" data-act="ending">${icon('restart', 18)}Watch again</button>
      </div>`;
    void rows;
  };
  S.endingReady = () => {
    const card = el('ending').querySelector('[data-end]');
    if (!card || !card.hidden) return;
    card.hidden = false; fresh(card); el('ending').querySelector('.pg-pass-skip').hidden = true;
    app.save.seen.ending = true; app.persist();
    if (app.input?.device !== 'touch') try { card.querySelector('[data-end-go]').focus({ preventScroll: true }); } catch { /* gone */ }
  };

  // a sideways swipe on the map turns the page
  let swipe = null;
  el('levels').addEventListener('pointerdown', e => { swipe = { x: e.clientX, y: e.clientY, id: e.pointerId }; });
  // (a sideways swipe is ours, not the browser's: left to it, the lift starts a fling that swallows the next tap)
  let touch0 = null;
  el('levels').addEventListener('touchstart', e => { const t = e.touches[0]; touch0 = t ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
  el('levels').addEventListener('touchmove', e => { const t = e.touches[0]; if (touch0 && t && e.cancelable && Math.abs(t.clientX - touch0.x) > Math.abs(t.clientY - touch0.y)) e.preventDefault(); }, { passive: false });
  el('levels').addEventListener('pointerup', e => {
    if (!swipe || swipe.id !== e.pointerId) return;
    const dx = e.clientX - swipe.x, dy = e.clientY - swipe.y; swipe = null;
    if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.6) { S.swiped = performance.now(); app.act(dx < 0 ? 'page-next' : 'page-prev'); }
  });
  ui.addEventListener('click', e => {
    if (S.swiped && performance.now() - S.swiped < 350) return;               // the lift that ended a swipe is not also a press
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    app.act(b.dataset.act, b.dataset);
  });
  return S;
}
