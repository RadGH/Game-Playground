// Phaseglass screens: the first-visit card, the title, the level list, the play HUD (with the solved card) and the
// chapter-complete card. Each is its own screen with one job; buttons carry data-act and main.js decides what they do.
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { paintThumb } from './thumb.js';
import { controlsLine } from '../input.js';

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
    <section class="pg-screen pg-chapter" data-screen="chapter" hidden></section>`;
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
        <button type="button" class="pg-btn" data-act="levels">${icon('levels', 20)}<span><b>Levels</b></span></button>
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

  // ---- levels
  S.levels = () => {
    const open = app.openSet(), solved = app.save.solved, book = app.book;
    const chapters = book.chapters.map((ch, c) => {
      const lvls = app.levels.filter(l => l.chapter === ch.id), done = lvls.filter(l => solved[l.id]).length;
      return `<article class="pg-chap">
        <header><small class="pg-eyebrow">Chapter ${c + 1}</small><h3>${esc(ch.name)}</h3><p>${esc(ch.line)}</p><span class="pg-count">${done} of ${lvls.length}</span></header>
        <div class="pg-nodes">${lvls.map(l => {
          const state = solved[l.id] ? 'solved' : open.has(l.id) ? 'open' : 'locked';
          return `<button type="button" class="pg-node is-${state}" data-act="level" data-level="${esc(l.id)}" ${state === 'locked' ? 'disabled' : ''} ${l.id === app.nextLevel()?.id ? 'data-first' : ''} aria-label="${l.no}. ${esc(l.name)}${state === 'solved' ? ', solved' : state === 'locked' ? ', locked' : ''}">
            <span class="pg-node-pic"><canvas width="96" height="96" data-thumb="${esc(l.id)}"></canvas><i>${state === 'solved' ? icon('check', 18) : state === 'locked' ? icon('lock', 18) : l.no}</i></span>
            <span class="pg-node-name">${esc(l.name)}</span></button>`;
        }).join('')}</div></article>`;
    }).join('');
    const later = (book.later || []).map((ch, i) => `<li class="pg-later"><small class="pg-eyebrow">Chapter ${book.chapters.length + i + 1}</small><b>${esc(ch.name)}</b><span>${esc(ch.line)}</span><em>Later</em></li>`).join('');
    el('levels').innerHTML = `
      <header class="pg-bar"><button type="button" class="pg-round" data-act="title" aria-label="Back to the title">${icon('back')}</button><h2>Levels</h2><button type="button" class="pg-round" data-act="menu" aria-label="Menu">${icon('menu')}</button></header>
      <div class="pg-levels-body">${chapters}${later ? `<h4 class="pg-later-head">Still to come</h4><ul class="pg-laters">${later}</ul>` : ''}</div>`;
    for (const cv of el('levels').querySelectorAll('[data-thumb]')) {
      const lv = app.levels.find(l => l.id === cv.dataset.thumb);
      paintThumb(cv, lv, { solved: !!solved[lv.id], dim: solved[lv.id] ? 1 : open.has(lv.id) ? 0.75 : 0.3 });
    }
  };

  // ---- play HUD
  S.hud = () => {
    const lv = app.play.level;
    el('play').innerHTML = `
      <header class="pg-top">
        <button type="button" class="pg-round" data-act="menu" aria-label="Menu">${icon('menu')}${key('Esc', 'Start')}</button>
        <div class="pg-where"><small>${esc(lv.chapterName)} · ${lv.no} of ${lv.of}</small><b>${esc(lv.name)}</b></div>
        <button type="button" class="pg-round" data-act="restart" aria-label="Start over">${icon('restart')}${key('R', 'X')}</button>
      </header>
      <div class="pg-foot">
        <p class="pg-line" data-line>${esc(lv.hint || '')}</p>
        <p class="pg-keys" data-keys></p>
      </div>
      <div class="pg-solved" data-solved hidden>
        <small class="pg-eyebrow">Solved</small><b>${esc(lv.name)}</b>
        <div class="pg-solved-row">
          <button type="button" class="pg-btn" data-act="levels">${icon('levels', 18)}<span><b>Levels</b></span></button>
          <button type="button" class="pg-btn pg-main" data-act="advance" data-next><span><b>${app.isLastOfChapter(lv) ? 'Finish' : 'Next'}</b></span>${icon('next', 18)}${key('Enter', 'A')}</button>
        </div>
      </div>`;
    S.device(app.input?.device || 'touch');
  };
  S.device = d => { document.documentElement.dataset.device = d; const k = el('play').querySelector('[data-keys]'); if (k) k.textContent = controlsLine(d); };
  S.line = text => { const p = el('play').querySelector('[data-line]'); if (p) { p.textContent = text; p.classList.remove('is-new'); void p.offsetWidth; p.classList.add('is-new'); } };
  S.solved = on => {
    const box = el('play').querySelector('[data-solved]'), foot = el('play').querySelector('.pg-foot');
    if (!box) return;
    box.hidden = !on; if (foot) foot.hidden = on;
    if (on && app.input?.device !== 'touch') try { box.querySelector('[data-next]').focus({ preventScroll: true }); } catch { /* gone */ }
  };

  // ---- chapter complete
  S.chapter = ch => {
    const lvls = app.levels.filter(l => l.chapter === ch.id), rows = lvls.map(l => app.save.solved[l.id]).filter(Boolean);
    const secs = rows.reduce((a, r) => a + r.seconds, 0), moves = rows.reduce((a, r) => a + r.moves, 0), nextCh = app.book.later?.[0];
    el('chapter').innerHTML = `<div class="pg-card pg-card-wide">
      <small class="pg-eyebrow">Chapter complete</small>
      <h2>${esc(ch.name)}</h2>
      <div class="pg-strip">${lvls.map(l => `<canvas width="72" height="72" data-thumb="${esc(l.id)}" aria-label="${esc(l.name)}"></canvas>`).join('')}</div>
      <dl class="pg-stats"><div><dt>Levels</dt><dd>${rows.length} of ${lvls.length}</dd></div><div><dt>Time</dt><dd>${minutes(secs)}</dd></div><div><dt>Moves</dt><dd>${fmt(moves, { decimals: 0 })}</dd></div></dl>
      ${nextCh ? `<p>Next comes <b>${esc(nextCh.name)}</b>: ${esc(nextCh.line.replace(/\.$/, '').replace(/^./, c => c.toLowerCase()))}. It arrives in a later update.</p>` : ''}
      <div class="pg-choice"><button type="button" class="pg-btn" data-act="title">${icon('home', 18)}<span><b>Title</b></span></button><button type="button" class="pg-btn pg-main" data-act="levels" data-first>${icon('levels', 18)}<span><b>Levels</b></span></button></div>
    </div>`;
    for (const cv of el('chapter').querySelectorAll('[data-thumb]')) paintThumb(cv, app.levels.find(l => l.id === cv.dataset.thumb), { solved: true });
  };

  ui.addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    app.act(b.dataset.act, b.dataset);
  });
  return S;
}
