// Tower City screens: the title, the level list, the play HUD, the result card and the part card. Plain DOM in #ui,
// styled by css/towercity.css; every number through shared/format.js, every name through the data's own names.
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { HINTS } from '../input.js';
import { shapeOf } from '../sim/sim.js';
import { freeKey } from '../save.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const n0 = v => fmt(Math.round(v || 0), { decimals: 0 });
const m1 = v => `${fmt(v || 0, { decimals: 1 })} m`;
const KIND_COL = { home: '#d9b48a', smallhome: '#e3c9a4', office: '#6f9ab4', shop: '#c4574a', garden: '#6aa65a', tank: '#a9b6bd', power: '#e0b23a', truss: '#b0453a', outrigger: '#c0503e', damper: '#7d858c', core: '#a8a39a', plinth: '#8d8a84', lhome: '#d6a87a', cantilever: '#5f8fb0', stepped: '#7aa0bc' };
export const REASON = { done: 'All pieces placed', finished: 'You called it done', toppled: 'The tower came down' };

/** A small picture of a piece from its cells (the next-piece cards and the part card). */
export function pieceIcon(data, kind, turns = 0, px = 13) {
  const def = data.kinds[kind]; if (!def) return '';
  const sh = shapeOf(def, data.cell, turns), cols = Math.max(...sh.cells.map(c => c[0])) + 1, rows = Math.max(...sh.cells.map(c => c[1])) + 1;
  const w = cols * px, h = rows * px * 0.9;
  return `<svg class="ll-pic" width="${w + 2}" height="${h + 2}" viewBox="-1 -1 ${w + 2} ${h + 2}" aria-hidden="true">${sh.cells.map(([c, r]) => `<rect x="${c * px}" y="${(rows - 1 - r) * px * 0.9}" width="${px - 1}" height="${px * 0.9 - 1}" rx="1.5" fill="${KIND_COL[kind] || '#999'}" stroke="rgba(0,0,0,.45)"/>`).join('')}</svg>`;
}

export function createScreens(app) {
  const root = document.getElementById('ui');
  root.innerHTML = `
    <section class="ll-title" data-screen="title" hidden></section>
    <section class="ll-levels" data-screen="levels" hidden></section>
    <section class="ll-hud" data-screen="play" hidden>
      <header class="ll-top">
        <div class="ll-stat ll-big" data-tip-k="height">${icon('height', 18)}<b data-v="height">0 m</b><small>tall</small></div>
        <div class="ll-stat">${icon('people', 16)}<b data-v="pop">0</b></div>
        <div class="ll-stat">${icon('jobs', 16)}<b data-v="jobs">0</b></div>
        <div class="ll-stat">${icon('beauty', 16)}<b data-v="beauty">0</b></div>
        <div class="ll-stat ll-dmg">${icon('damage', 16)}<b data-v="damage">0</b></div>
        <button type="button" class="ll-round ll-menu-btn" data-act="menu" aria-label="Menu">${icon('menu', 22)}</button>
      </header>
      <div class="ll-gauges">
        <div class="ll-wind" aria-label="Wind"><i class="ll-wind-arrow">${icon('wind', 20)}</i><span><b data-v="wind">0</b><small>km/h at the top</small></span></div>
        <div class="ll-tilt" aria-label="Tilt and balance"><svg viewBox="0 0 80 44" class="ll-tilt-dial"><path d="M8 40a32 32 0 0 1 64 0" fill="none" stroke="rgba(255,255,255,.18)" stroke-width="6"/><path class="ll-tilt-warn" d="M8 40a32 32 0 0 1 9.4-22.6M72 40a32 32 0 0 0-9.4-22.6" fill="none" stroke="#e8573f" stroke-width="6" opacity=".7"/><line class="ll-needle" x1="40" y1="40" x2="40" y2="12" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>
          <span><b data-v="tilt">0°</b><small>tilt</small></span>
          <div class="ll-bal"><i data-v="bal"></i><small>balance</small></div></div>
      </div>
      <div class="ll-sit" data-sit hidden></div>
      <div class="ll-float" data-float></div>
      <button type="button" class="ll-steer ll-steer-l" data-steer="-1" aria-label="Move the crane left (hold)">${icon('back', 28)}<kbd data-key="left"></kbd></button>
      <button type="button" class="ll-steer ll-steer-r" data-steer="1" aria-label="Move the crane right (hold)">${icon('next', 28)}<kbd data-key="right"></kbd></button>
      <button type="button" class="ll-pill ll-backup" data-act="top" hidden>${icon('up', 18)}<span>Back to the top</span><kbd data-key="top"></kbd></button>
      <div class="ll-legend" data-legend hidden></div>
      <footer class="ll-bottom">
        <div class="ll-next" data-next></div>
        <div class="ll-actions">
          <button type="button" class="ll-mid" data-act="turn">${icon('turn', 20)}<span>Turn</span><kbd data-key="turn"></kbd></button>
          <button type="button" class="ll-drop" data-act="drop"><svg class="ll-ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/></svg>${icon('drop', 26)}<span>Drop</span><kbd data-key="drop"></kbd></button>
          <button type="button" class="ll-mid" data-act="stress" aria-pressed="false">${icon('stress', 20)}<span>Stress</span><kbd data-key="stress"></kbd></button>
        </div>
      </footer>
      <aside class="ll-part" data-part hidden></aside>
      <div class="ll-ft" data-ft hidden></div>
    </section>
    <section class="ll-result" data-result hidden></section>`;
  const $ = s => root.querySelector(s), hud = $('[data-screen="play"]');
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    app.act(b.dataset.act, { ...b.dataset, from: 'ui' });
  });
  // the trolley arrows: held, not clicked (a press drives the crane until the finger lifts)
  for (const b of root.querySelectorAll('[data-steer]')) {
    const dir = Number(b.dataset.steer), off = e => { if (b.dataset.on) { delete b.dataset.on; app.steerBtn(0); } e?.preventDefault?.(); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* old browser */ } b.dataset.on = '1'; app.steerBtn(dir); });
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  const S = { dev: 'mouse', last: {} };

  S.show = mode => {
    for (const el of root.querySelectorAll('[data-screen]')) el.hidden = el.dataset.screen !== mode;
    document.body.dataset.mode = mode;
  };
  S.setDevice = d => { S.dev = d; document.body.dataset.device = d; for (const k of root.querySelectorAll('kbd[data-key]')) { const t = HINTS[d === 'pad' ? 'pad' : d === 'touch' ? 'touch' : 'keys'][k.dataset.key]; k.textContent = t || ''; k.hidden = !t; } };
  /** Space the HUD takes at the top and bottom (the camera keeps the play area between them). */
  S.reserve = () => {
    const tc = $('.ll-title-card'); if (!$('.ll-title').hidden && tc) return { top: 70, bottom: innerHeight - tc.getBoundingClientRect().top + 10 };    // (the title: the tower stands above its card)
    if (hud.hidden) return { top: 0, bottom: 0 }; const t = $('.ll-top').getBoundingClientRect(), b = $('.ll-bottom').getBoundingClientRect(); return { top: t.bottom, bottom: innerHeight - b.top }; };

  // ---- title
  S.titleScreen = () => {
    const d = app.daily, lv = app.book.levels.find(l => l.id === d.level), best = app.save.best[d.key]?.height, user = app.user;
    $('.ll-title').innerHTML = `
      <div class="ll-title-card">
        <div class="ll-logo"><h1>Tower City</h1><p>Build a city in the sky. Keep it standing.</p></div>
        <button type="button" class="ll-daily" data-act="daily">
          <span class="ll-daily-ic">${icon('calendar', 26)}</span>
          <span class="ll-daily-txt"><small>Daily challenge · ${esc(app.dayName)}</small><b>${esc(lv.name)}</b><em>The same pieces and wind for everyone today${best ? ` · your best ${m1(best)}` : ''}</em></span>
          <span class="ll-go">${icon('play', 22)}</span>
        </button>
        <div class="ll-title-row">
          <button type="button" class="ll-mid ll-wide" data-act="levels">${icon('levels', 20)}<span>Levels</span></button>
          <button type="button" class="ll-mid ll-wide" data-act="board">${icon('trophy', 20)}<span>Leaderboards</span></button>
        </div>
        <div class="ll-title-small">
          <button type="button" class="ll-pill" data-act="help">${icon('help', 16)}<span>How to play</span></button>
          <button type="button" class="ll-pill" data-act="news">${icon('news', 16)}<span>What's new</span><i class="ll-dot" ${app.unread ? '' : 'hidden'}></i></button>
          <button type="button" class="ll-pill" data-act="settings">${icon('settings', 16)}<span>Settings</span></button>
          <button type="button" class="ll-pill" data-act="credits">${icon('credits', 16)}<span>Credits</span></button>
        </div>
      </div>
      <button type="button" class="ll-pill ll-account" data-act="account">${icon(user ? 'verified' : 'user', 16)}<span>${user ? esc(user.username || user.name) : 'Sign in'}</span></button>
      <button type="button" class="ll-round ll-corner" data-act="menu" aria-label="Menu">${icon('menu', 22)}</button>`;
  };
  S.newsDot = n => { for (const d of root.querySelectorAll('.ll-dot')) d.hidden = !n; };

  // ---- levels
  S.levels = () => {
    const card = lv => {
      const best = app.save.best[freeKey(lv.id)]?.height, shot = `art/levels/${lv.id}.webp`;
      return `<article class="ll-lcard" data-act="free" data-level="${lv.id}" aria-label="Play ${esc(lv.name)}">
        <div class="ll-lshot" style="background-image:url('${shot}')"></div>
        <div class="ll-lbody"><h3>${esc(lv.name)}</h3><p>${esc(lv.blurb)}</p>
          <div class="ll-lmeta"><span>${icon('wind', 14)} ${n0(lv.wind.v10 * 3.6)} km/h at 10 m</span><span>${icon('crane', 14)} ${lv.pieces} pieces</span>${best ? `<span>${icon('height', 14)} best ${m1(best)}</span>` : ''}</div>
          <div class="ll-lbtns">
            <button type="button" class="ll-mid ll-go-btn" data-act="free" data-level="${lv.id}">${icon('play', 18)}<span>Free play</span></button>
            <button type="button" class="ll-mid" data-act="seed" data-level="${lv.id}">${icon('seed', 18)}<span>Seed</span></button>
            <button type="button" class="ll-mid" data-act="board" data-level="${lv.id}">${icon('trophy', 18)}<span>Boards</span></button>
          </div></div></article>`;
    };
    $('.ll-levels').innerHTML = `<header class="ll-lhead"><button type="button" class="ll-round" data-act="title" aria-label="Back">${icon('back', 22)}</button><h2>Levels</h2><button type="button" class="ll-round" data-act="menu" aria-label="Menu">${icon('menu', 22)}</button></header>
      <div class="ll-lgrid">${app.book.levels.map(card).join('')}</div>`;
  };

  // ---- the HUD, every frame (only what changed is written)
  const put = (k, v) => { if (S.last[k] === v) return; S.last[k] = v; const el = hud.querySelector(`[data-v="${k}"]`); if (el) el.textContent = v; };
  S.hud = (sim, city) => {
    const st = sim.state;
    put('height', m1(st.top)); put('pop', n0(city.pop)); put('jobs', n0(city.jobs)); put('beauty', n0(city.beauty)); put('damage', n0(st.damage));
    put('wind', n0(st.wind.top * 3.6));
    const arrow = hud.querySelector('.ll-wind-arrow'); arrow.style.transform = st.wind.W < 0 ? 'scaleX(-1)' : ''; arrow.style.opacity = String(0.45 + Math.min(0.55, Math.abs(st.wind.W) * 0.3));
    const b = sim.balance(), tilt = b.tilt, warn = Math.abs(tilt) > 4 || Math.abs(b.balance) > 0.75;
    put('tilt', `${fmt(Math.abs(tilt), { decimals: 1 })}°`);
    hud.querySelector('.ll-needle').setAttribute('transform', `rotate(${Math.max(-70, Math.min(70, -tilt * 8))} 40 40)`);
    const bal = hud.querySelector('[data-v="bal"]'); bal.style.left = `${50 + Math.max(-1.2, Math.min(1.2, b.balance)) * 40}%`; bal.classList.toggle('bad', Math.abs(b.balance) > 0.75);
    hud.querySelector('.ll-tilt').classList.toggle('warn', warn);
    // the drop button: ready, and the crane's own countdown for the last 5 seconds
    const h = sim.hook(), ready = h.phase === 'ready', drop = hud.querySelector('.ll-drop');
    drop.disabled = !ready || !!sim.result; hud.querySelector('[data-act="turn"]').disabled = !h.piece || !!sim.result;
    const left = h.left ?? 99, ring = drop.querySelector('circle');
    ring.style.strokeDashoffset = ready && left < 5 ? String(289 * (1 - left / 5)) : '289'; drop.classList.toggle('ll-hurry', ready && left < 5);
    // next pieces
    const nextSig = `${h.piece?.id}|${h.piece?.turns}|${sim.upcoming(2).join(',')}`;
    if (S.last.next !== nextSig) {
      S.last.next = nextSig;
      const cards = [h.piece ? { kind: h.piece.kind, turns: h.piece.turns, now: true, heavy: h.piece.heavy } : null, ...sim.upcoming(2).map(k => ({ kind: k }))].filter(Boolean);
      $('[data-next]').innerHTML = cards.map(c => `<div class="ll-ncard${c.now ? ' now' : ''}${c.heavy ? ' heavy' : ''}">${pieceIcon(app.data, c.kind, c.turns || 0, c.now ? 12 : 9)}<small>${c.now ? '' : 'Next · '}${esc(app.data.kinds[c.kind].name)}</small></div>`).join('');
    }
    // the situation
    const sit = sim.situation(), sel = $('[data-sit]'), sig = sit ? `${sit.kind}|${sit.left}` : '';
    if (S.last.sit !== sig) { S.last.sit = sig; sel.hidden = !sit; if (sit) sel.innerHTML = `${icon({ storm: 'storm', calm: 'calm', fault: 'fault', heavy: 'heavy', ledge: 'ledge' }[sit.kind], 18)}<b>${esc(sit.name)}</b><span>${sit.kind === 'heavy' ? 'on the hook now' : `${sit.left} ${sit.left === 1 ? 'piece' : 'pieces'} left`}</span>`; sel.dataset.kind = sit?.kind || ''; }
    hud.querySelector('[data-act="top"]').hidden = !app.view.follow.user;
  };
  S.stressBtn = on => { hud.querySelector('[data-act="stress"]').setAttribute('aria-pressed', String(on)); $('[data-legend]').hidden = !on;
    if (on) $('[data-legend]').innerHTML = `<b>Joint load</b><span><i style="background:#4cd964"></i>under 50%</span><span><i style="background:#ffc43a"></i>50-80%</span><span><i style="background:#ff6a3a"></i>80-100%</span><span><i style="background:#c0122c"></i>over 100%: breaking</span><em>${S.dev === 'touch' ? 'Tap' : 'Click'} a part to look at it</em>`; };

  // floating words over the tower (a merge, an upgrade): at most three, each a moment
  const floats = [];
  S.float = (text, at, kind = '') => {
    if (floats.length >= 3) floats.shift().el.remove();
    const el = document.createElement('div'); el.className = `ll-fl ${kind}`; el.textContent = text; $('[data-float]').append(el);
    floats.push({ el, at, born: performance.now() });
  };
  S.frameFloats = () => {
    const now = performance.now();
    const placed = [];                                                // (labels never sit on each other: a later one steps up)
    for (let i = floats.length - 1; i >= 0; i--) { const f = floats[i], k = (now - f.born) / 2200; if (k >= 1) { f.el.remove(); floats.splice(i, 1); continue; } let [x, y] = app.view.project(f.at[0], f.at[1] + k * 4); while (placed.some(p => Math.abs(p[0] - x) < 150 && Math.abs(p[1] - y) < 30)) y -= 32; placed.push([x, y]); f.el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`; f.el.style.opacity = String(k < 0.8 ? 1 : (1 - k) * 5); }
  };

  // ---- the part card (stress overlay: tap a part)
  S.part = info => {
    const el = $('[data-part]'); el.hidden = !info; if (!info) return;
    const row = (k, v, cls = '') => `<li class="${cls}"><span>${k}</span><b>${v}</b></li>`;
    el.innerHTML = `<header><div class="ll-part-pic">${info.icon}</div><div><h3>${esc(info.name)}</h3><small>${esc(info.sub)}</small></div><button type="button" class="ll-round" data-act="part-close" aria-label="Close">${icon('x', 18)}</button></header>
      <ul class="ll-part-rows">
        ${row('Load on its worst joint', `${n0(info.worst * 100)}%`, info.worst > 0.8 ? 'bad' : info.worst > 0.5 ? 'warn' : 'good')}
        ${row('Weight', `${n0(info.mass)} t`)}
        ${info.joints.map(j => row(`Joint ${esc(j.with)} · ${fmt(j.len, { decimals: 1 })} m`, `${n0(j.ratio * 100)}% · ${j.N < 0 ? `${n0(-j.N)} kN pressing` : `${n0(j.N)} kN pulling`}`, j.ratio > 0.8 ? 'bad' : j.ratio > 0.5 ? 'warn' : '')).join('')}
        ${row('Holds pulling', `${n0(info.tension)} kN a metre`)}
        ${info.pop ? row('People', `${n0(info.pop)}${info.base.pop !== info.pop ? ` (${n0(info.base.pop)} base)` : ''}`, info.pop > info.base.pop ? 'good' : info.pop < info.base.pop ? 'bad' : '') : ''}
        ${info.jobs ? row('Jobs', `${n0(info.jobs)}${info.base.jobs !== info.jobs ? ` (${n0(info.base.jobs)} base)` : ''}`, info.jobs > info.base.jobs ? 'good' : '') : ''}
        ${info.beauty ? row('Beauty', `${info.beauty > 0 ? '+' : ''}${n0(info.beauty)}`) : ''}
      </ul>
      ${info.upgrades.length || info.merge ? `<div class="ll-ups">${info.merge ? `<span class="ll-up merge">${icon('merge', 14)}${esc(info.merge)}</span>` : ''}${info.upgrades.map(u => `<span class="ll-up ${u.id === 'noisy' ? 'bad' : ''}">${esc(u.name)}<small>${esc(u.text)}</small></span>`).join('')}</div>` : '<p class="ll-none">No upgrades yet. Neighbours change that: see How to play.</p>'}`;
  };

  // ---- the result card
  S.result = (res, extra = {}) => {
    const el = $('[data-result]'); el.hidden = !res; document.body.classList.toggle('ll-carded', !!res); if (!res) return;
    const parts = res.score.parts.map(p => `<li class="${p.points < 0 ? 'bad' : ''}"><span>${esc(p.label)}</span><em>${p.id === 'height' ? m1(p.value) : n0(p.value)}</em><b>${p.points < 0 ? '−' : ''}${n0(Math.abs(p.points))}</b></li>`).join('');
    const best = extra.best || [], board = extra.board;
    el.innerHTML = `<div class="ll-rcard" role="dialog" aria-label="Result">
      <header><small>${esc(extra.title || '')}</small><h2>${esc(REASON[res.reason] || 'Done')}</h2></header>
      <div class="ll-rhead"><div><small>Height</small><b>${m1(res.height)}</b></div><div><small>Points</small><b>${n0(res.points)}</b></div></div>
      <ol class="ll-rparts">${parts}</ol>
      <p class="ll-rnote">${n0(res.placed)} pieces standing of ${n0(res.dropped)} dropped${res.heightMax > res.height + 0.5 ? ` · it stood ${m1(res.heightMax)} at its tallest` : ''}.</p>
      ${best.length ? `<p class="ll-rbest">${icon('trophy', 16)} New best on this device: ${best.map(m => ({ height: 'height', pop: 'people', score: 'points', damage: 'least damage' }[m])).join(', ')}</p>` : ''}
      <div class="ll-rboard" data-rboard>${board ? boardLine(board) : extra.boardNote ? `<p>${esc(extra.boardNote)}</p>` : ''}</div>
      <div class="ll-rbtns">
        <button type="button" class="ll-mid ll-go-btn" data-act="again">${icon('restart', 18)}<span>Play again</span></button>
        ${extra.boardId ? `<button type="button" class="ll-mid" data-act="board" data-board="${esc(extra.boardId)}">${icon('trophy', 18)}<span>Leaderboard</span></button>` : ''}
        <button type="button" class="ll-mid" data-act="levels">${icon('levels', 18)}<span>Levels</span></button>
        <button type="button" class="ll-mid" data-act="title">${icon('home', 18)}<span>Title</span></button>
      </div></div>`;
    setTimeout(() => el.querySelector('[data-act="again"]')?.focus({ preventScroll: true }), 1200);
  };
  const boardLine = b => (b.held ? `<p>${icon('globe', 16)} Kept on this device. Join the leaderboard (on the board or in Settings) to put it up.</p>`
    : b.queued ? `<p>${icon('globe', 16)} Kept on this device: it goes on the leaderboard when it can be reached.</p>`
    : `<p>${icon('globe', 16)} Leaderboard: <b>#${n0(b.ranks?.height ?? 0)}</b> of ${n0(b.of?.height ?? 0)} by height · <b>#${n0(b.ranks?.score ?? 0)}</b> by points${b.improved?.height || b.improved?.score ? ' · a new best' : ''}</p>`);
  S.resultBoard = b => { const el = $('[data-rboard]'); if (el) el.innerHTML = boardLine(b); };
  S.frameTime = on => { $('[data-ft]').hidden = !on; };
  S.frameTimeShow = f => { $('[data-ft]').textContent = `${fmt(f.median, { decimals: 1 })} ms · slow ${fmt(f.slow, { decimals: 1 })} ms · ${n0(f.draws)} draws · ${fmt(f.tris / 1000, { decimals: 0 })}k tris`; };
  S.cardOpen = () => !$('[data-result]').hidden;
  return S;
}
