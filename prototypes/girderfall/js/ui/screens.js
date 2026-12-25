// Girderfall screens: the title, the list of jobs, the HUD in play (goals, money, tools, the bar for what is picked,
// the tags on charges / ropes / cranes), the job card before a job and the result after it. Plain DOM over the canvas.
import { fmt } from '../../../../shared/format.js';
import { expandBuilding } from '../rules/blueprint.js';
import { goalText, goalValueText, goalChipText, TOOL_ORDER } from '../rules/goals.js';
import { openJobs, totalStars } from '../save.js';
import { icon } from './icons.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => `$${fmt(Math.round(n), { decimals: 0 })}`;
const MAT_FILL = { steel: '#5d7890', concrete: '#a9a59c', brick: '#a8553c', wood: '#a37a48', glass: '#8fd0e0' };
const KEYS = { charge: '1', cutter: '2', blast: '3', rope: '4' };

/** A side view of a job's buildings as a small picture (drawn from the same blueprints the game builds). */
export function jobPicture(job) {
  let x0 = Infinity, x1 = -Infinity, top = 1; const rects = [];
  for (const def of job.site.buildings) {
    const b = expandBuilding(def);
    for (const p of b.parts) { const hx = (p.rot ? Math.max(p.size[0], p.size[2] * 0.4) : p.size[0]) / 2, hy = (p.rot ? p.size[1] + Math.abs(Math.sin(p.rot[0])) * p.size[2] : p.size[1]) / 2; rects.push([p.at[0] - hx, p.at[1] - hy, hx * 2, hy * 2, MAT_FILL[p.m], p.at[2]]); x0 = Math.min(x0, p.at[0] - hx); x1 = Math.max(x1, p.at[0] + hx); top = Math.max(top, p.at[1] + hy); }
    for (const p of b.panes) if (p.axis === 2 && p.face < 0) rects.push([p.at[0] - p.size[0] / 2, p.at[1] - p.size[1] / 2, p.size[0], p.size[1], MAT_FILL.glass, -99]);
  }
  for (const c of job.site.cranes || []) { const a = c.angle * Math.PI / 180, tx = c.at[0] + Math.cos(a) * c.reach; rects.push([c.at[0] - 0.3, 0, 0.6, c.height, '#e0a21e', 50], [Math.min(c.at[0], tx) - 2, c.height, Math.abs(tx - c.at[0]) + 4, 0.7, '#e0a21e', 50], [tx - 0.9, c.height - (c.rope || 10) - 1.8, 1.8, 1.8, '#59626c', 50]); x0 = Math.min(x0, c.at[0] - 3, tx - 2); x1 = Math.max(x1, c.at[0] + 3, tx + 2); top = Math.max(top, c.height + 1); }
  for (const l of job.site.loose || []) rects.push([l.at[0] - l.size[0] / 2, l.at[1] - l.size[1] / 2, l.size[0], l.size[1], '#59626c', 60]);
  rects.sort((a, b) => b[5] - a[5]);
  const w = x1 - x0 + 4, h = top + 2, lines = job.goals.filter(g => g.type === 'below').map(g => `<path d="M${x0 - 2} ${top + 1 - g.line}H${x1 + 2}" stroke="#ffb020" stroke-width="${h / 90}" stroke-dasharray="${h / 30} ${h / 45}"/>`).join('');
  return `<svg class="gf-pic" viewBox="${x0 - 2} 0 ${w} ${h + 0.6}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${rects.map(r => `<rect x="${r[0].toFixed(2)}" y="${(top + 1 - r[1] - r[3]).toFixed(2)}" width="${r[2].toFixed(2)}" height="${r[3].toFixed(2)}" fill="${r[4]}"/>`).join('')}${lines}<path d="M${x0 - 2} ${top + 1}H${x1 + 2}" stroke="#3a3f47" stroke-width="${h / 60}"/></svg>`;
}
/** The picture of a job: its site drawn by the game's renderer (tools/render-cards.mjs → art/jobs/<id>.webp). */
const ART = new URL('../../art/jobs/', import.meta.url);
export const jobArt = job => `<img class="gf-pic" src="${new URL(`${job.id}.webp`, ART)}" data-jobart="${job.id}" alt="" loading="lazy" decoding="async" draggable="false">`;
const starsHtml = (n, size = 18) => `<span class="gf-stars" data-stars="${n}">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}">${icon('star', size)}</i>`).join('')}</span>`;

export function createScreens(app) {
  const ui = document.getElementById('ui');
  ui.innerHTML = `
    <section class="gf-screen gf-title" data-screen="title" hidden>
      <div class="gf-title-top"><p class="gf-kicker">Demolition, one job at a time</p><h1 class="gf-logo"><span>Girder</span><span>fall</span></h1></div>
      <nav class="gf-title-nav">
        <button type="button" class="gf-big" data-act="play">${icon('play', 24)}<span data-playlabel>Start</span></button>
        <div class="gf-title-row"><button type="button" class="gf-mid" data-act="jobs">${icon('jobs', 20)}<span>Jobs</span><em data-stars-total></em></button><button type="button" class="gf-mid" data-act="sandbox">${icon('sandbox', 20)}<span>Sandbox</span></button></div>
        <div class="gf-title-small"><button type="button" data-act="settings">${icon('settings', 18)}<span>Settings</span></button><button type="button" data-act="help">${icon('help', 18)}<span>How to play</span></button><button type="button" data-act="news">${icon('news', 18)}<span>What's new</span><i class="gf-dot" data-newsdot hidden></i></button><button type="button" data-act="credits">${icon('credits', 18)}<span>Credits</span></button></div>
      </nav>
    </section>
    <section class="gf-screen gf-jobs" data-screen="jobs" hidden>
      <header class="gf-head"><button type="button" class="gf-round" data-act="title" aria-label="Back">${icon('back')}</button><h2>Jobs</h2><span class="gf-head-stars" data-jobstars></span></header>
      <div class="gf-joblist" data-joblist></div>
    </section>
    <section class="gf-hud" data-screen="play" hidden>
      <header class="gf-top" data-top>
        <button type="button" class="gf-round" data-act="menu" aria-label="Menu">${icon('menu')}</button>
        <div class="gf-job"><b data-jobname></b><div class="gf-goals" data-goals></div></div>
        <div class="gf-money" data-money></div>
      </header>
      <div class="gf-marks" data-marks></div>
      <div class="gf-side" data-side>
        <button type="button" class="gf-round" data-act="slow" aria-label="Slow motion" aria-pressed="false">${icon('slow')}</button>
        <button type="button" class="gf-round" data-act="frame" aria-label="Show the whole site">${icon('frame')}</button>
        <button type="button" class="gf-round" data-act="restart" aria-label="Start the job again">${icon('restart')}</button>
      </div>
      <div class="gf-low" data-low>
        <p class="gf-coach" data-coach hidden></p>
        <div class="gf-ctx" data-ctx hidden></div>
        <div class="gf-modes" data-modes hidden></div>
        <footer class="gf-bar" data-bar><div class="gf-tools" data-tools></div><button type="button" class="gf-det" data-act="detonate" disabled>${icon('detonate', 24)}<span>Detonate</span><kbd data-key>Space</kbd></button></footer>
      </div>
      <div class="gf-replay" data-replay hidden><span>Replay</span><button type="button" data-act="replay-skip">Skip</button></div>
      <div class="gf-card gf-brief" data-brief hidden></div>
      <div class="gf-card gf-result" data-result hidden></div>
      <div class="gf-cursor" data-cursor hidden></div>
      <div class="gf-line" data-line hidden></div><div class="gf-linetag" data-linetag hidden></div>
    </section>`;
  const $ = s => ui.querySelector(s), screens = [...ui.querySelectorAll('[data-screen]')];
  const marks = $('[data-marks]'), markEls = new Map(), pics = new Map();
  const S = { dev: matchMedia('(pointer: coarse)').matches ? 'touch' : 'mouse' };
  document.body.dataset.device = S.dev; ui.querySelector('[data-key]').hidden = S.dev === 'touch';

  // a picture that is not there yet (a job newer than its render) falls back to the drawn side view
  ui.addEventListener('error', e => { const id = e.target?.dataset?.jobart, job = id && app.jobs.find(j => j.id === id); if (!job) return; if (!pics.has(id)) pics.set(id, jobPicture(job)); const t = document.createElement('template'); t.innerHTML = pics.get(id); e.target.replaceWith(t.content.firstChild); }, true);
  ui.addEventListener('click', e => {
    const b = e.target.closest('[data-act]'); if (!b || b.disabled || b.hasAttribute('data-hold')) return;
    app.act(b.dataset.act, { ...b.dataset, from: 'ui' });
  });
  // buttons that work while held (winch, crane): the press starts it; lifting the finger anywhere, losing the pointer or the
  // window ends it, even if the button itself was redrawn meanwhile
  let held = null;
  const holdEnd = () => { if (!held) return; const h = held; held = null; h.btn.removeAttribute('data-held'); app.act(h.act, { ...h.data, on: false }); };
  ui.addEventListener('pointerdown', e => { const b = e.target.closest('[data-hold]'); if (!b || b.disabled) return; e.preventDefault(); holdEnd(); held = { btn: b, act: b.dataset.act, data: { ...b.dataset } }; b.dataset.held = '1'; app.act(held.act, { ...held.data, on: true }); });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, holdEnd, true);
  addEventListener('blur', holdEnd);
  S.holding = () => !!held;
  S.show = mode => { const which = mode === 'sandbox' ? 'play' : mode; for (const s of screens) s.hidden = s.dataset.screen !== which; document.body.dataset.mode = mode; };
  S.titleScreen = () => {
    const n = totalStars(app.save), started = Object.keys(app.save.jobs).length > 0, next = app.nextJob();
    $('[data-playlabel]').textContent = started ? `Job ${app.jobs.indexOf(next) + 1}: ${next.name}` : 'Start the first job';
    $('[data-stars-total]').innerHTML = n ? `${icon('star', 14)}${n}` : '';
  };
  S.newsDot = n => { $('[data-newsdot]').hidden = !(n > 0); };
  S.jobs = () => {
    const open = openJobs(app.jobs, app.save), list = $('[data-joblist]'), keep = list.scrollTop;
    $('[data-jobstars]').innerHTML = `${icon('star', 16)} ${totalStars(app.save)} of ${app.jobs.length * 3}`;
    list.innerHTML = app.jobs.map((j, i) => {
      const done = app.save.jobs[j.id], isOpen = open.has(j.id);
      return `<button type="button" class="gf-jobcard${isOpen ? '' : ' locked'}" data-act="job" data-job="${j.id}" ${isOpen ? '' : 'disabled'}>
        <span class="gf-jobpic">${jobArt(j)}${isOpen ? '' : `<i class="gf-jobveil">${icon('lock', 26)}</i>`}</span>
        <span class="gf-jobtext"><small>Job ${i + 1}</small><b>${esc(j.name)}</b>${isOpen ? (done ? `<span class="gf-jobdone">${starsHtml(done.stars, 16)}<em>${money(done.spent)} spent</em></span>` : `<em>${esc(j.goals.length > 1 ? `${j.goals.length} goals` : 'Not done yet')}</em>`) : `<em class="gf-lockline">${icon('lock', 14)} Finish job ${i} first</em>`}</span>
      </button>`;
    }).join('');
    list.scrollTop = keep;
  };

  // ---- the HUD
  S.hud = job => {
    $('[data-jobname]').textContent = app.sandbox ? `Sandbox: ${job.name}` : job.name;
    $('[data-result]').hidden = true; $('[data-replay]').hidden = true; $('[data-coach]').hidden = true;
    for (const el of markEls.values()) el.remove(); markEls.clear();
    S.goals(null); S.tools(); S.money(); S.ctx(null); S.slow(false); app.layout?.();
  };
  S.goals = verdict => {
    const job = app.job?.level; if (!job) return;
    const names = Object.fromEntries(job.site.buildings.map(b => [b.id, b.name || b.id]));
    const html = app.sandbox ? '<span class="gf-goal free">No goal: break things</span>' : job.goals.map((g, i) => {
      const st = verdict?.goals[i];
      return `<span class="gf-goal ${g.type}${st?.met && g.type !== 'protect' ? ' met' : ''}${st?.failed ? ' failed' : ''}">${icon(g.type === 'protect' ? 'shield' : 'line', 15)}<b>${esc(names[g.building])}</b><em>${esc(goalChipText(g, st))}</em></span>`;
    }).join('');
    const el = $('[data-goals]'); if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; }
  };
  S.money = () => {
    const kit = app.job?.kit, el = $('[data-money]'); if (!kit) return;
    const html = app.sandbox ? '' : `<small>Spent</small><b>${money(kit.spent)}</b><em>of ${money(kit.budget)}</em>`;
    if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; el.hidden = !html; }
  };
  S.tools = () => {
    const job = app.job; if (!job) return;
    const have = TOOL_ORDER.filter(id => app.sandbox || job.level.tools?.[id] != null);
    $('[data-tools]').innerHTML = `<button type="button" class="gf-tool${app.tool ? '' : ' on'}" data-act="tool" data-tool="" aria-pressed="${!app.tool}">${icon('hand', 22)}<b>Look</b><small>&nbsp;</small></button>` + have.map(id => {
      const t = app.tools[id], can = job.kit.can(id), n = job.kit.counts[id];
      return `<button type="button" class="gf-tool${app.tool === id ? ' on' : ''}${can.ok ? '' : ' out'}" data-act="tool" data-tool="${id}" aria-pressed="${app.tool === id}">${icon(id, 22)}<b>${esc(t.short)}</b><small>${app.sandbox ? 'Free' : `${money(t.price)}${n != null ? ` ×${n}` : ''}`}</small>${S.dev === 'keys' ? `<kbd>${KEYS[id]}</kbd>` : ''}</button>`;
    }).join('');
    // how many at a time: one, a line dragged across, or every one like it on a floor
    const modes = $('[data-modes]'), many = (app.tool === 'charge' || app.tool === 'cutter') && !job.result && !app.sel, noun = app.tool === 'cutter' ? 'column' : 'part';
    const MODES = [['one', 'One', `Tap a ${noun}`], ['line', 'Line', `Drag across the ${noun}s`], ['floor', 'Whole floor', `Tap one ${noun}: every one like it on that floor`]];
    const mh = many ? `<div class="gf-modes-row" role="group" aria-label="How many at a time">${MODES.map(([id, label]) => `<button type="button" class="gf-mode${app.multi === id ? ' on' : ''}" data-act="multi" data-mode="${id}" aria-pressed="${app.multi === id}">${icon(id, 18)}<span>${label}</span></button>`).join('')}</div><small>${MODES.find(m => m[0] === app.multi)[2]}${S.dev === 'keys' ? ' (G changes this)' : ''}</small>` : '';
    if (modes.dataset.sig !== mh) { modes.dataset.sig = mh; modes.innerHTML = mh; modes.hidden = !mh; app.layout?.(); }
    const det = ui.querySelector('[data-act="detonate"]'), n = (app.view.extras?.charges || []).filter(c => !c.armed).length;
    det.disabled = !n; det.querySelector('span').textContent = n ? `Detonate ${n}` : 'Detonate';
  };
  S.slow = on => { ui.querySelector('[data-act="slow"]').setAttribute('aria-pressed', String(!!on)); };
  S.coach = text => { const el = $('[data-coach]'); el.hidden = !text; if (text) el.textContent = text; app.layout?.(); };
  /** The bar for what is picked: a charge (its fuse), a rope (winch, cut) or a crane (swing, rope, drop). */
  S.ctx = sel => {
    const el = $('[data-ctx]'); let html = '';
    const hold = (act, ico, label, extra = '') => `<button type="button" class="gf-hold" data-hold data-act="${act}" ${extra}>${icon(ico, 20)}<span>${label}</span></button>`;
    const tap = (act, ico, label, extra = '') => `<button type="button" class="gf-tap" data-act="${act}" ${extra}>${icon(ico, 20)}<span>${label}</span></button>`;
    if (sel?.kind === 'charge') { const c = sel.data, t = app.tools[c.kind]; html = `<b class="gf-ctx-name">${icon(c.kind, 18)}${esc(t.short)}${sel.count > 1 ? ` ×${sel.count}` : ''}</b><span class="gf-fuse"><button type="button" class="gf-step" data-act="fuse" data-d="-0.5" aria-label="Shorter fuse" ${c.armed ? 'disabled' : ''}>${icon('minus', 18)}</button><em>Fuse <b>${fmt(c.delay, { decimals: 1 })} s</b></em><button type="button" class="gf-step" data-act="fuse" data-d="0.5" aria-label="Longer fuse" ${c.armed ? 'disabled' : ''}>${icon('plus', 18)}</button></span>${tap('remove', 'trash', sel.count > 1 ? `Take all ${sel.count} off` : 'Take off', c.armed ? 'disabled' : '')}`; }
    else if (sel?.kind === 'rope') { const r = sel.data; html = `<b class="gf-ctx-name">${icon('rope', 18)}Rope <em>${fmt(r.len, { decimals: 0 })} m${r.stall ? ' · winch at full pull' : ''}</em></b>${hold('winch', 'pull', 'Pull in', 'data-dir="-1"')}${hold('winch', 'slack', 'Let out', 'data-dir="1"')}${tap('cut', 'cut', 'Cut')}${r.placed && !r.used ? tap('remove', 'trash', 'Take off') : ''}`; }
    else if (sel?.kind === 'crane') {
      // aim and swing first; the held buttons under it are the fine control
      const c = sel.data, busy = !!c.phase, can = !!sel.aim && !busy && !c.dropped;
      html = `<b class="gf-ctx-name">${icon('crane', 18)}Crane <em>${money(app.tools.crane.perSecond)} a second</em></b>`
        + (c.dropped ? '' : `<span class="gf-fuse"><button type="button" class="gf-step" data-act="power" data-d="-1" aria-label="Softer swing" ${sel.power.id === 'soft' ? 'disabled' : ''}>${icon('minus', 18)}</button><i class="gf-power">${esc(sel.power.name)}</i><button type="button" class="gf-step" data-act="power" data-d="1" aria-label="Harder swing" ${sel.power.id === 'hard' ? 'disabled' : ''}>${icon('plus', 18)}</button></span><button type="button" class="gf-tap gf-go" data-act="swing" ${can ? '' : 'disabled'}>${icon('swing', 20)}<span>${busy ? (c.phase === 'wind' ? 'Hauling back' : 'Swinging') : sel.aim ? (c.swings ? 'Swing again' : 'Swing') : 'Tap a target'}</span></button>`)
        + `<span class="gf-fine">${hold('crane', 'left', 'Turn', 'data-slew="1"')}${hold('crane', 'right', 'Turn', 'data-slew="-1"')}${hold('crane', 'out', 'Out', 'data-trolley="1"')}${hold('crane', 'in', 'In', 'data-trolley="-1"')}${hold('crane', 'up', 'Raise', 'data-hoist="-1"')}${hold('crane', 'down', 'Lower', 'data-hoist="1"')}${c.dropped ? '' : tap('drop', 'drop', 'Drop ball')}</span>`;
    }
    if (held && html) return;                                         // (never redraw the bar under a held button)
    const sig = html.replace(/<em>[^<]*<\/em>/g, '');
    if (el.dataset.sig === sig && html) { const a = el.querySelector('.gf-fuse em b'), b2 = el.querySelector('.gf-ctx-name em'); if (sel.kind === 'charge' && a) a.textContent = `${fmt(sel.data.delay, { decimals: 1 })} s`; if (sel.kind === 'rope' && b2) b2.textContent = `${fmt(sel.data.len, { decimals: 0 })} m${sel.data.stall ? ' · winch at full pull' : ''}`; return; }
    el.dataset.sig = sig; el.innerHTML = html; el.hidden = !html; app.layout?.();
  };
  /** The tags that float on charges, ropes and cranes (tap one to pick it). */
  S.marks = (ex, view, sel) => {
    const want = new Map();
    for (const c of ex.charges) want.set(`charge:${c.id}`, { kind: 'charge', id: c.id, group: c.group, at: c.at, label: c.armed ? fmt(c.left, { decimals: 1 }) : c.delay > 0 ? `${fmt(c.delay, { decimals: 1 })}s` : '', ico: c.kind, armed: c.armed });
    for (const r of ex.ropes) if (!r.crane) { const R = view.ropeMid?.(r.id); want.set(`rope:${r.id}`, { kind: 'rope', id: r.id, at: R || [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, (r.a[2] + r.b[2]) / 2], label: '', ico: 'rope' }); }
    for (const c of ex.cranes) { const k = view.craneAt?.(c.id); if (k) want.set(`crane:${c.id}`, { kind: 'crane', id: c.id, at: k, label: '', ico: 'crane' }); }
    for (const [key, el] of markEls) if (!want.has(key)) { el.remove(); markEls.delete(key); }
    for (const [key, m] of want) {
      let el = markEls.get(key);
      if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = `gf-mark ${m.kind}`; el.dataset.act = 'pick'; el.dataset.kind = m.kind; el.dataset.id = m.id; el.innerHTML = `${icon(m.ico, 18)}<span></span>`; marks.appendChild(el); markEls.set(key, el); }
      const [x, y, front] = view.project(m.at), on = sel && sel.kind === m.kind && (sel.id === m.id || (m.group && sel.group === m.group));
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; el.hidden = !front;
      const sp = el.lastChild; if (sp.textContent !== m.label) sp.textContent = m.label;
      el.classList.toggle('on', !!on); el.classList.toggle('armed', !!m.armed);
    }
  };
  const hud = ui.querySelector('.gf-hud'), card = () => { hud.toggleAttribute('data-card', S.cardOpen()); app.layout?.(); };
  S.brief = job => {
    const el = $('[data-brief]'); if (!job) { el.hidden = true; card(); return; }
    const names = Object.fromEntries(job.site.buildings.map(b => [b.id, b.name || b.id])), i = app.jobs.indexOf(job);
    el.innerHTML = `<span class="gf-briefpic">${jobArt(job)}</span><small>Job ${i + 1} of ${app.jobs.length}</small><h2>${esc(job.name)}</h2><p>${esc(job.brief)}</p>
      <ul class="gf-brief-goals">${job.goals.map(g => `<li class="${g.type}">${icon(g.type === 'protect' ? 'shield' : 'line', 18)}<span>${esc(goalText(g, names[g.building]))}</span></li>`).join('')}</ul>
      <p class="gf-brief-kit">${icon('money', 16)}<span>${money(job.budget)} to spend. Two stars under ${money(job.par[0] + 1)}, three under ${money(job.par[1] + 1)}.</span></p>
      <button type="button" class="gf-big" data-act="begin">${icon('play', 22)}<span>Start the job</span></button>`;
    el.hidden = false; card();
  };
  S.result = res => {
    const el = $('[data-result]'); if (!res) { el.hidden = true; card(); return; }
    const job = app.job.level, names = Object.fromEntries(job.site.buildings.map(b => [b.id, b.name || b.id])), last = app.jobs.indexOf(job) === app.jobs.length - 1;
    el.innerHTML = `<small>${res.won ? 'Job done' : res.lost ? 'Job failed' : 'Still standing'}</small><h2>${esc(job.name)}</h2>
      ${res.won ? `<div class="gf-result-stars">${starsHtml(res.stars, 40)}</div>` : ''}
      <ul class="gf-brief-goals">${res.goals.map(g => `<li class="${g.type}${g.met ? ' met' : ''}${g.failed || (!g.met && g.type !== 'protect') ? ' failed' : ''}">${icon(g.met ? 'check' : 'x', 18)}<span>${esc(goalText(g, names[g.building]))}</span><em>${esc(goalValueText(g, g))}</em></li>`).join('')}</ul>
      <p class="gf-brief-kit">${icon('money', 16)}<span>${money(res.spent)} spent of ${money(job.budget)}.${res.won && res.stars < 3 ? ` ${res.stars === 1 ? 'Two' : 'Three'} stars under ${money(job.par[res.stars - 1] + 1)}.` : ''}</span></p>
      <div class="gf-result-row">${res.canReplay ? `<button type="button" class="gf-mid" data-act="replay">${icon('replay', 20)}<span>Replay</span></button>` : ''}<button type="button" class="gf-mid" data-act="restart">${icon('restart', 20)}<span>${res.won ? 'Again' : 'Try again'}</span></button></div>
      ${res.won ? `<button type="button" class="gf-big" data-act="${last ? 'jobs' : 'next'}">${icon(last ? 'jobs' : 'next', 22)}<span>${last ? 'All jobs' : 'Next job'}</span></button>` : `<button type="button" class="gf-mid gf-wide" data-act="jobs">${icon('jobs', 20)}<span>All jobs</span></button>`}`;
    el.hidden = false; card();
    if (res.won) [...el.querySelectorAll('.gf-stars i.on')].forEach((s, i) => { s.style.animationDelay = `${0.25 + i * 0.32}s`; });
  };
  S.replay = on => { $('[data-replay]').hidden = !on; $('[data-result]').hidden = on || !app.job?.result; document.body.classList.toggle('gf-replaying', !!on); card(); };
  /** The line being dragged across the columns, with what it would place and cost. */
  S.line = (l, text = '') => {
    const el = $('[data-line]'), tag = $('[data-linetag]'); el.hidden = tag.hidden = !l; if (!l) return;
    const [x0, y0, x1, y1] = l, len = Math.hypot(x1 - x0, y1 - y0);
    el.style.width = `${len}px`; el.style.transform = `translate(${x0}px, ${y0}px) rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)`;
    tag.textContent = text; tag.style.transform = `translate(${Math.round(Math.max(70, Math.min(innerWidth - 70, x1)))}px, ${Math.round(Math.max(60, y1 - 46))}px) translate(-50%, -100%)`;
  };
  S.cursor = (x, y, on) => { const el = $('[data-cursor]'); el.hidden = !on; if (on) el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };
  S.setDevice = d => { if (S.dev === d) return; S.dev = d; document.body.dataset.device = d; ui.querySelector('[data-key]').hidden = d === 'touch' || d === 'pad'; if (app.job) S.tools(); };
  S.cardOpen = () => !$('[data-brief]').hidden || !$('[data-result]').hidden;
  /** Room the HUD takes at the top and the bottom (the camera centres the site between them). */
  S.reserve = () => { const t = $('[data-top]'), l = $('[data-low]'), r = $('[data-result]'); return app.mode === 'play' || app.mode === 'sandbox' ? { top: t.offsetHeight + 8, bottom: (r.hidden ? l.offsetHeight : r.offsetHeight + 14) + 8 } : { top: 0, bottom: 0 }; };
  return S;
}
