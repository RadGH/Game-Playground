// Girderfall screens: the title, the list of jobs, the HUD in play (goals, money, tools, the bar for what is picked,
// the tags on charges / ropes / cranes), the job card before a job and the result after it. Plain DOM over the canvas.
import { fmt } from '../../../../shared/format.js';
import { expandBuilding } from '../rules/blueprint.js';
import { goalText, goalValueText, goalChipText, TOOL_ORDER, siteNames } from '../rules/goals.js';
import { openJobs, totalStars, chapterState } from '../save.js';
import { VEHICLES } from '../rules/vehicles.js';
import { clock } from '../rules/score.js';
// R2: the words for the explosives in a kit, on the job card of a machine job ("or use the charges in the kit instead")
const TOOL_WORD = { charge: 'charges', cutter: 'cutters', blast: 'big blast', cannon: 'cannon balls' };
import { icon } from './icons.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const money = n => `$${fmt(Math.round(n), { decimals: 0 })}`;
// (R5: short money for chips: $950, $4.1k, $12k)
const kmoney = n => (n < 1000 ? `$${Math.round(n)}` : n < 10000 ? `$${(Math.round(n / 100) / 10).toString()}k` : `$${Math.round(n / 1000)}k`);
const pts = n => fmt(Math.round(n), { decimals: 0 });
const MEASURE_WORD = { score: 'score', money: 'money', time: 'time' };
const MAT_FILL = { steel: '#5d7890', concrete: '#a9a59c', brick: '#a8553c', wood: '#a37a48', glass: '#8fd0e0' };
const KEYS = { charge: '1', cutter: '2', blast: '3', rope: '4', cannon: '5' };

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
        <div class="gf-title-row"><button type="button" class="gf-mid" data-act="jobs" data-all="1">${icon('jobs', 20)}<span>Jobs</span><em data-stars-total></em></button><button type="button" class="gf-mid" data-act="sandbox">${icon('sandbox', 20)}<span>Sandbox</span></button></div>
        <div class="gf-title-small"><button type="button" data-act="settings">${icon('settings', 18)}<span>Settings</span></button><button type="button" data-act="help">${icon('help', 18)}<span>How to play</span></button><button type="button" data-act="news">${icon('news', 18)}<span>What's new</span><i class="gf-dot" data-newsdot hidden></i></button><button type="button" data-act="credits">${icon('credits', 18)}<span>Credits</span></button></div>
      </nav>
    </section>
    <section class="gf-screen gf-jobs" data-screen="jobs" hidden>
      <header class="gf-head"><button type="button" class="gf-round" data-act="jobs-back" aria-label="Back">${icon('back')}</button><h2 data-jobshead>Jobs</h2><span class="gf-head-stars" data-jobstars></span><button type="button" class="gf-round gf-head-board" data-act="board" data-boardjob aria-label="Leaderboards">${icon('trophy')}</button></header>
      <div class="gf-joblist" data-joblist></div>
    </section>
    <section class="gf-hud" data-screen="play" hidden>
      <header class="gf-top" data-top>
        <button type="button" class="gf-round" data-act="menu" aria-label="Menu">${icon('menu')}</button>
        <div class="gf-job"><b data-jobname></b><div class="gf-goals" data-goals></div><button type="button" class="gf-goalstrip" data-goalstrip data-act="goals" aria-expanded="false" hidden></button></div>
        <div class="gf-money" data-money></div>
        <div class="gf-goallist" data-goallist role="list" hidden></div>
      </header>
      <div class="gf-tags" data-tags aria-hidden="true"></div>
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
      <div class="gf-replay" data-replay hidden><span>Replay</span><button type="button" data-act="replay-speed" aria-label="Replay speed"><b data-replayspeed>1x</b></button><button type="button" data-act="replay-skip">Skip</button><small>Tap anywhere to skip</small></div>
      <div class="gf-card gf-brief" data-brief hidden></div>
      <div class="gf-card gf-result" data-result hidden></div>
      <div class="gf-cursor" data-cursor hidden></div>
      <div class="gf-drive" data-drive hidden><div class="gf-stick" data-stick="l" aria-label="Drive"><i></i><small>Drive</small></div><button type="button" class="gf-work" data-work>${icon('work', 26)}<span>Work</span></button><div class="gf-stick" data-stick="r" aria-label="Boom"><i></i><small>Boom</small></div></div>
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
  const chapterOf = job => app.chapters.find(c => c.id === job.chapter) || app.chapters[0], inChapter = job => app.jobs.filter(j => j.chapter === job.chapter);
  S.titleScreen = () => {
    const n = totalStars(app.save), started = Object.keys(app.save.jobs).length > 0, next = app.nextJob();
    $('[data-playlabel]').textContent = started ? `${chapterOf(next).name}: ${next.name}` : 'Start the first job';
    $('[data-stars-total]').innerHTML = n ? `${icon('star', 14)}${n}` : '';
  };
  S.newsDot = n => { $('[data-newsdot]').hidden = !(n > 0); };
  /** The chapters (pictures of their sites, what each brings, stars), or the jobs of the chapter that is open. */
  S.jobs = () => {
    const open = openJobs(app.jobs, app.save), list = $('[data-joblist]'), chapters = chapterState(app.jobs, app.save, app.chapters), ch = chapters.find(c => c.id === app.chapter);
    const sig = `${app.chapter || ''}|${app.actShown || ''}`, keep = list.dataset.view === sig ? list.scrollTop : 0; list.dataset.view = sig;
    $('[data-jobshead]').textContent = ch ? ch.name : 'Jobs'; list.classList.toggle('chapters', !ch);
    { const pick = ch ? (ch.jobs.find(j => open.has(j.id) && !app.save.jobs[j.id]) || ch.jobs[0]) : (app.jobs.find(j => j.id === app.save.last) || app.jobs[0]); $('[data-boardjob]').dataset.job = pick.id; }
    // R5: the chapters in two acts — a switch at the top (phone first), the act's own banner, its chapters numbered from 1
    const acts = [...new Set(chapters.map(c => c.act))], act = ch ? ch.act : acts.includes(app.actShown) ? app.actShown : (chapters.find(c => c.id === (app.jobs.find(j => j.id === app.save.last)?.chapter))?.act || 1);
    app.actShown = act;
    const actJobs = app.jobs.filter(j => (j.act || 1) === act), actStars = actJobs.reduce((n, j) => n + (app.save.jobs[j.id]?.stars || 0), 0);
    $('[data-jobstars]').innerHTML = `${icon('star', 16)} ${ch ? `${ch.stars} of ${ch.jobs.length * 3}` : acts.length > 1 ? `${actStars} of ${actJobs.length * 3}` : `${totalStars(app.save)} of ${app.jobs.length * 3}`}`;
    if (!ch) {
      const ACTS = app.acts || {}, A = ACTS[act] || {}, shown = chapters.filter(c => c.act === act), actOpen = shown.some(c => c.open);
      list.innerHTML = (acts.length > 1 ? `<div class="gf-acts" role="group" aria-label="Act">${acts.map(a => `<button type="button" class="gf-act" data-act="act" data-n="${a}" aria-pressed="${a === act}"><small>Act ${a}</small><b>${esc(ACTS[a]?.name || '')}</b></button>`).join('')}</div>
        <div class="gf-actbanner${actOpen ? '' : ' locked'}"><small>Act ${act} · ${actJobs.filter(j => app.save.jobs[j.id]).length} of ${actJobs.length} jobs done</small><b>${esc(A.name || `Act ${act}`)}</b><em>${esc(A.blurb || '')}</em>${actOpen ? '' : `<span class="gf-lockline">${icon('lock', 14)} Opens after ${shown[0]?.need ?? 0} more ${shown[0]?.need === 1 ? 'job' : 'jobs'} in Act ${act - 1}</span>`}</div>` : '')
        + shown.map(c => `<button type="button" class="gf-chapter${c.open ? '' : ' locked'}" data-act="chapter" data-chapter="${c.id}" ${c.open ? '' : 'disabled'}>
        <span class="gf-chapic">${jobArt(app.jobs.find(j => j.id === c.art) || c.jobs[0])}${c.open ? '' : `<i class="gf-jobveil">${icon('lock', 30)}</i>`}<span class="gf-chahead"><small>Chapter ${c.number}</small><b>${esc(c.name)}</b></span></span>
        <span class="gf-chatext"><em>${esc(c.blurb)}</em>${c.open
    ? `<span class="gf-chafoot"><span class="gf-chabar"><i style="width:${Math.round(c.done / c.jobs.length * 100)}%"></i></span><b>${c.done} of ${c.jobs.length} jobs</b><span class="gf-chastars">${icon('star', 15)}${c.stars}</span></span>`
    : `<span class="gf-lockline">${icon('lock', 14)} Finish ${c.need} more ${c.need === 1 ? 'job' : 'jobs'} in ${esc(c.needIn)}</span>`}${c.brings ? `<span class="gf-brings">${icon('new', 14)}${esc(c.brings)}</span>` : ''}</span>
      </button>`).join('');
      list.scrollTop = keep; return;
    }
    list.innerHTML = ch.jobs.map((j, i) => {
      const done = app.save.jobs[j.id], isOpen = open.has(j.id);
      return `<button type="button" class="gf-jobcard${isOpen ? '' : ' locked'}" data-act="job" data-job="${j.id}" ${isOpen ? '' : 'disabled'}>
        <span class="gf-jobpic">${jobArt(j)}${isOpen ? '' : `<i class="gf-jobveil">${icon('lock', 26)}</i>`}</span>
        <span class="gf-jobtext"><small>Job ${i + 1}</small><b>${esc(j.name)}</b>${isOpen ? (done ? `<span class="gf-jobdone">${starsHtml(done.stars, 16)}<em>${money(done.spent)} spent</em></span>` : `<em>${esc(j.goals.length > 1 ? `${j.goals.length} goals` : 'Not done yet')}</em>`) : `<em class="gf-lockline">${icon('lock', 14)} Finish job ${i} first</em>`}${(j.site.vehicles || j.site.cranes) ? `<span class="gf-jobkit">${[...new Set([...(j.site.cranes ? ['crane'] : []), ...(j.site.vehicles || []).map(v => v.kind)])].map(k => icon(k, 16)).join('')}</span>` : ''}</span>
      </button>`;
    }).join('');
    list.scrollTop = keep;
  };

  // ---- the HUD
  S.hud = job => {
    $('[data-jobname]').textContent = app.sandbox ? `Sandbox: ${job.name}` : job.name;
    $('[data-result]').hidden = true; $('[data-replay]').hidden = true; $('[data-coach]').hidden = true;
    for (const el of markEls.values()) el.remove(); markEls.clear();
    for (const el of tagEls.values()) el.remove(); tagEls.clear(); topLimit = 0;
    S.goalList(false);
    S.goals(null); S.tools(); S.money(); S.ctx(null); S.slow(false); app.layout?.();
  };
  // R6 (owner #333, old-square on a 402×538 phone: "so many objectives they cover the screen"): on a phone (narrow, or
  // short in landscape) a job with three goals or more shows ONE line — "2 of 7 down · next: …" and how many it keeps
  // safe — and a tap opens the full list under the bar (over the view only while it is open; tap again to close).
  const nameOf = n => { const t = String(n || '').replace(/^the\s+/i, ''); return t.charAt(0).toUpperCase() + t.slice(1); };
  const compactGoals = job => !app.sandbox && job.goals.length >= 3 && (innerWidth < 700 || innerHeight < 560);
  let lastVerdict = null, listOpen = false;
  const focus = { id: '', until: 0 };                                  // (a building lit from the list or by a tap on it)
  S.goals = verdict => {
    const job = app.job?.level; if (!job) return;
    if (verdict !== undefined) lastVerdict = verdict; verdict = lastVerdict;
    const names = siteNames(job), compact = compactGoals(job);
    const chip = (g, i, tag = 'span') => { const st = verdict?.goals[i]; return `<${tag} class="gf-goal ${g.type}${st?.met && g.type !== 'protect' ? ' met' : ''}${st?.failed ? ' failed' : ''}">${icon(g.type === 'protect' ? 'shield' : st?.met ? 'check' : 'line', 15)}<b>${esc(names[g.building])}</b><em>${esc(goalChipText(g, st))}</em></${tag}>`; };
    const html = app.sandbox ? '<span class="gf-goal free">No goal: break things</span>' : compact ? '' : job.goals.map((g, i) => chip(g, i)).join('');
    const el = $('[data-goals]'); if (el.dataset.sig !== html) { el.dataset.sig = html; el.innerHTML = html; } el.hidden = !html;
    const strip = $('[data-goalstrip]'), list = $('[data-goallist]');
    if (!compact) { strip.hidden = true; if (!list.hidden) S.goalList(false); return; }
    const idx = job.goals.map((g, i) => i), targets = idx.filter(i => job.goals[i].type !== 'protect'), keeps = idx.filter(i => job.goals[i].type === 'protect');
    const done = targets.filter(i => verdict?.goals[i]?.met).length, next = targets.find(i => !verdict?.goals[i]?.met), hurt = keeps.some(i => verdict?.goals[i]?.failed);
    const nextName = next == null ? '' : nameOf(names[job.goals[next].building]), nextTxt = next == null ? 'all down' : `next: ${nextName}`;
    const sh = `<b>${done} of ${targets.length} down</b>${next == null ? '' : `<span>${icon('next', 13)}${esc(nextName)}</span>`}${keeps.length ? `<i class="gf-strip-keep${hurt ? ' failed' : ''}">${icon('shield', 14)}${hurt ? '!' : keeps.length}</i>` : ''}<i class="gf-strip-more">${icon(listOpen ? 'up' : 'down', 15)}</i>`;
    if (strip.dataset.sig !== sh) { strip.dataset.sig = sh; strip.innerHTML = sh; strip.setAttribute('aria-label', `Goals: ${done} of ${targets.length} down, ${nextTxt}${keeps.length ? `, keep ${keeps.length} safe${hurt ? ' (one is hurt)' : ''}` : ''}. ${listOpen ? 'Close the list' : 'Show all goals'}`); }
    strip.hidden = false;
    if (listOpen) { const lh = job.goals.map((g, i) => chip(g, i, 'button').replace('<button class="', `<button type="button" data-act="goalfocus" data-building="${esc(g.building)}" aria-pressed="${focus.id === g.building}" class="${focus.id === g.building ? 'on ' : ''}`)).join(''); if (list.dataset.sig !== lh) { list.dataset.sig = lh; list.innerHTML = lh; } }
  };
  /** Light one goal building's label and frame for a few seconds (a list row or a tap on the building). */
  S.focusTag = id => { const job = app.job?.level; if (!job || app.sandbox || !job.goals.some(g => g.building === id)) return false; focus.id = id; focus.until = performance.now() + 5000; app.view?.hiGoal?.(id); $('[data-goallist]').dataset.sig = ''; S.goals(); return true; };
  S.goalList = on => { listOpen = on == null ? !listOpen : !!on; if (!listOpen) { focus.id = ''; app.view?.hiGoal?.(''); } const list = $('[data-goallist]'), strip = $('[data-goalstrip]'); list.hidden = !listOpen; strip.setAttribute('aria-expanded', listOpen); strip.dataset.sig = ''; list.dataset.sig = ''; if (app.job) S.goals(); return listOpen; };
  addEventListener('resize', () => { if (app.job) { S.goals(); app.layout?.(); } });

  // R6 (owner #332, old-party: "not clear which building is the middle building or where boundaries are"): every goal's
  // building carries a label in the job's own words over its top — "Middle house · bring down", "West house · keep
  // safe" — amber for what goes, green for what stays. Labels never cover each other (a later one steps up, a stem points
  // down to its building), never take a tap, and go quiet (name only, faint) once something has come down or the camera
  // is close; a target that is down loses its label.
  const tags = $('[data-tags]'), tagEls = new Map(); let tagTick = 0, topLimit = 0, sideRect = null, markRects = [];
  const verbOf = g => (g.type === 'protect' ? 'keep safe' : g.type === 'below' ? `bring below ${fmt(g.line, { decimals: 0 })} m` : g.type === 'clear' ? 'clear the rubble' : 'bring down');
  // R6b (lead's review: Market Square's eight labels covered the view): with more than 3 goal buildings only the NEXT
  // target (the one the strip names) and the keep-safe buildings float a label, at most 3; the rest keep their frames.
  // All of them show while the goal list is open; a row in the list or a tap on the building lights that one.
  S.tags = (view, verdict, quiet) => {
    const job = app.job?.level, want = new Map();
    if (focus.id && performance.now() > focus.until && !listOpen) { focus.id = ''; view.hiGoal?.(''); }
    if (job && !app.sandbox && !app.replaying) {
      const names = siteNames(job), mixed = job.goals.some(g => g.type === 'protect') || new Set(job.goals.map(g => g.building)).size <= 3;
      // (a job that only takes things down, with many of them — Market Square's eight — names them without the verb:
      // the strip and the frames already say it, and eight two-part labels fill the sky)
      const many = new Set(job.goals.map(g => g.building)).size > 3, nextI = job.goals.findIndex((g, i) => g.type !== 'protect' && !verdict?.goals[i]?.met);
      let shown = 0;
      job.goals.forEach((g, i) => {
        if (want.has(g.building)) return; const st = verdict?.goals[i], lit = focus.id === g.building;
        if (st?.met && g.type !== 'protect' && !lit) return;
        if (many && !listOpen && !lit && !(i === nextI || g.type === 'protect')) return;
        if (many && !listOpen && !lit && shown >= 3) return;
        shown++; const at = view.tagAnchor(g.building); if (at) want.set(g.building, { g, at, name: nameOf(names[g.building]), verb: st?.failed ? 'wrecked' : mixed || lit || i === nextI ? verbOf(g) : '', failed: !!st?.failed, lit });
      });
    }
    for (const [k, el] of tagEls) if (!want.has(k)) { el.remove(); tagEls.delete(k); }
    const placed = [], items = [];
    for (const [k, t] of want) {
      let el = tagEls.get(k);
      if (!el) { el = document.createElement('div'); el.className = `gf-tag ${t.g.type === 'protect' ? 'keep' : 'target'}`; el.innerHTML = `${icon(t.g.type === 'protect' ? 'shield' : 'line', 14)}<b></b><span></span>`; tags.appendChild(el); tagEls.set(k, el); }
      const b = el.querySelector('b'), sp = el.querySelector('span'); if (b.textContent !== t.name) b.textContent = t.name; if (sp.textContent !== t.verb) { sp.textContent = t.verb; el._w = 0; }
      el.classList.toggle('failed', t.failed); el.classList.toggle('hi', !!t.lit); if (el.classList.contains('quiet') !== !!quiet) { el.classList.toggle('quiet', !!quiet); el._w = 0; }
      const [x, y, front] = view.project(t.at); el.hidden = !front; if (!front) continue;
      if (!el._w) { el._w = el.offsetWidth; el._h = el.offsetHeight; }
      items.push({ el, x, y, lit: t.lit ? 1 : 0 });
    }
    // (a label stays under the top bar and inside the screen's sides: a tall building's top off the screen gets its label
    // pinned under the bar; when stepping up would go under the bar, it steps down instead)
    if (!(tagTick++ % 30) || !topLimit) { topLimit = $('[data-top]').getBoundingClientRect().bottom + 4; const sr = $('[data-side]').getBoundingClientRect(); sideRect = sr.width ? [sr.left - 4, sr.top - 4, sr.right + 4, sr.bottom + 4] : null; }
    for (const r of markRects) placed.push(r);
    if (sideRect) placed.push(sideRect);
    items.sort((a, b) => (b.lit - a.lit) || (b.y - a.y));              // (a lit one first, then the lowest on screen keeps its place; others step up)
    const hits = (x0, x1, t, b) => placed.find(p => x0 < p[2] + 3 && p[0] < x1 + 3 && t < p[3] + 3 && p[1] < b + 3);
    for (const it of items) {
      if (it.lit && !it.el._w) it.el._w = it.el.offsetWidth;
      const w = it.el._w, h = it.el._h, x = Math.max(w / 2 + 6, Math.min(innerWidth - w / 2 - 6, it.x)), x0 = x - w / 2, x1 = x + w / 2;
      let bot = Math.max(it.y - 4, topLimit + h);
      for (let n = 0; n < 8; n++) { const hit = hits(x0, x1, bot - h, bot); if (!hit) break; bot = hit[1] - 4; }
      if (bot - h < topLimit) { bot = Math.max(it.y - 4, topLimit + h); for (let n = 0; n < 8; n++) { const hit = hits(x0, x1, bot - h, bot); if (!hit) break; bot = hit[3] + 4 + h; } }
      if (bot - h > it.y + 60) { it.el.hidden = true; continue; }        // (no room near its building: hidden, never shown somewhere else)
      placed.push([x0, bot - h, x1, bot]);
      it.el.style.transform = `translate(${Math.round(x0)}px, ${Math.round(bot - h)}px)`; it.el.style.setProperty('--stem', `${Math.max(0, Math.round(it.y - bot))}px`);
    }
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
        + (c.dropped ? '' : `<span class="gf-fuse"><button type="button" class="gf-step" data-act="power" data-d="-1" aria-label="Softer swing" ${sel.power.id === 'soft' ? 'disabled' : ''}>${icon('minus', 18)}</button><i class="gf-power">${esc(sel.power.name)}</i><button type="button" class="gf-step" data-act="power" data-d="1" aria-label="Harder swing" ${sel.power.id === 'hard' ? 'disabled' : ''}>${icon('plus', 18)}</button></span><button type="button" class="gf-tap gf-go" data-act="swing" ${can ? '' : 'disabled'}>${icon('swing', 20)}<span>${busy ? (c.phase === 'wind' ? 'Hauling back' : 'Swinging') : sel.aim ? (c.swings ? 'Swing again' : 'Swing') : 'Tap a target'}<small>${money(app.tools.crane.perSecond)} a second</small></span></button>`)
        + `<span class="gf-fine">${hold('crane', 'left', 'Turn', 'data-slew="-1" aria-label="Turn the jib left"')}${hold('crane', 'right', 'Turn', 'data-slew="1" aria-label="Turn the jib right"')}${hold('crane', 'out', 'Out', 'data-trolley="1"')}${hold('crane', 'in', 'In', 'data-trolley="-1"')}${hold('crane', 'up', 'Raise', 'data-hoist="-1"')}${hold('crane', 'down', 'Lower', 'data-hoist="1"')}${c.dropped ? '' : tap('drop', 'drop', 'Drop<u> ball</u>', 'aria-label="Drop the ball"')}</span>` + tap('view', 'eye', sel.viewName || 'View', `aria-label="Camera view: ${esc(sel.viewName || 'Free')}. Change it"`);
    }
    else if (sel?.kind === 'vehicle') {
      const v = sel.data, D = sel.def, busy = !!v.phase;
      const keys = S.dev === 'keys' || S.dev === 'mouse' ? `W A S D drive${D.arm ? ' · I K J L boom · hold Space to work' : D.crane ? ' · click a target, Space swings · up / down arrows: rope' : D.bed ? ' · Space loads' : ''} · V view · Esc leaves` : S.dev === 'pad' ? `Left stick drives${D.arm ? ' · right stick: boom · hold A to work · X changes tool' : D.crane ? ' · A swings · d-pad: rope' : D.bed ? ' · A loads' : ''} · right stick click: view · right stick click: view · B leaves` : '';
      html = `<b class="gf-ctx-name">${icon(v.kind, 18)}${esc(D.short)} <em>${money(D.perSecond)} a second</em></b>`
        + (D.arm && D.arm.heads.length > 1 ? tap('vtool', v.headKind === 'shears' ? 'cutter' : 'work', v.headKind === 'shears' ? 'Shears' : 'Breaker', 'aria-label="Change the tool on the boom"') : '')
        + (D.crane && !v.dropped ? `<span class="gf-fuse"><button type="button" class="gf-step" data-act="power" data-d="-1" aria-label="Softer swing" ${sel.power.id === 'soft' ? 'disabled' : ''}>${icon('minus', 18)}</button><i class="gf-power">${esc(sel.power.name)}</i><button type="button" class="gf-step" data-act="power" data-d="1" aria-label="Harder swing" ${sel.power.id === 'hard' ? 'disabled' : ''}>${icon('plus', 18)}</button></span><button type="button" class="gf-tap gf-go" data-act="vprimary" ${busy ? 'disabled' : ''}>${icon('swing', 20)}<span>${busy ? (v.phase === 'drive' ? 'On its way' : v.phase === 'wind' ? 'Hauling back' : 'Swinging') : sel.aim ? 'Hit it' : 'Swing'}<small>${money(D.perSecond)} a second</small></span></button>${hold('vhoist', 'up', 'Raise', 'data-dir="-1"')}${hold('vhoist', 'down', 'Lower', 'data-dir="1"')}` : '')
        + (D.bed ? `<button type="button" class="gf-tap gf-go" data-act="vprimary">${icon('load', 20)}<span>Load rubble</span></button><i class="gf-power">${v.load} of ${D.bed}</i>` : '')
        + tap('view', 'eye', sel.viewName || 'View', `aria-label="Camera view: ${esc(sel.viewName || 'Chase')}. Change it"`) + tap('leave', 'x', 'Leave') + (keys ? `<small class="gf-keys">${keys}</small>` : '');
    }
    // the sticks show while a machine is driven by touch
    const driving = sel?.kind === 'vehicle', drive = $('[data-drive]');
    if (drive.hidden === driving || drive.dataset.kind !== (driving ? sel.data.kind : '')) { drive.hidden = !driving; drive.dataset.kind = driving ? sel.data.kind : ''; drive.classList.toggle('arm', driving && !!sel.def.arm); document.body.toggleAttribute('data-driving', driving); if (!driving) stickState.lx = stickState.ly = stickState.rx = stickState.ry = 0, stickState.work = false; app.layout?.(); }
    if (held && html) return;                                         // (never redraw the bar under a held button)
    const sig = html.replace(/<em>[^<]*<\/em>/g, '').replace(/<i class="gf-power">[^<]*<\/i>/g, m => (sel?.kind === 'vehicle' && sel.def.bed ? '' : m));
    if (el.dataset.sig === sig && html) { const a = el.querySelector('.gf-fuse em b'), b2 = el.querySelector('.gf-ctx-name em'); if (sel.kind === 'charge' && a) a.textContent = `${fmt(sel.data.delay, { decimals: 1 })} s`; if (sel.kind === 'rope' && b2) b2.textContent = `${fmt(sel.data.len, { decimals: 0 })} m${sel.data.stall ? ' · winch at full pull' : ''}`; if (sel.kind === 'vehicle' && sel.def.bed) { const p = el.querySelector('.gf-power'); if (p) p.textContent = `${sel.data.load} of ${sel.def.bed}`; } return; }
    el.dataset.sig = sig; el.innerHTML = html; el.hidden = !html; el.classList.toggle('ball', !!sel && (sel.kind === 'crane' || (sel.kind === 'vehicle' && !!sel.def.crane))); app.layout?.();
  };
  /** The tags that float on charges, ropes and cranes (tap one to pick it). */
  S.marks = (ex, view, sel) => {
    const want = new Map(); markRects = [];
    for (const c of ex.charges) want.set(`charge:${c.id}`, { kind: 'charge', id: c.id, group: c.group, at: c.at, label: c.armed ? fmt(c.left, { decimals: 1 }) : c.delay > 0 ? `${fmt(c.delay, { decimals: 1 })}s` : '', ico: c.kind, armed: c.armed });
    for (const r of ex.ropes) if (!r.crane) { const R = view.ropeMid?.(r.id); want.set(`rope:${r.id}`, { kind: 'rope', id: r.id, at: R || [(r.a[0] + r.b[0]) / 2, (r.a[1] + r.b[1]) / 2, (r.a[2] + r.b[2]) / 2], label: '', ico: 'rope' }); }
    for (const c of ex.cranes) { const k = view.craneAt?.(c.id); if (k) want.set(`crane:${c.id}`, { kind: 'crane', id: c.id, at: k, label: '', ico: 'crane' }); }
    for (const v of ex.vehicles || []) { const k = view.vehicleAt?.(v.id); if (k && !(sel?.kind === 'vehicle' && sel.id === v.id)) want.set(`vehicle:${v.id}`, { kind: 'vehicle', id: v.id, at: k, label: '', ico: v.kind }); }
    for (const [key, el] of markEls) if (!want.has(key)) { el.remove(); markEls.delete(key); }
    for (const [key, m] of want) {
      let el = markEls.get(key);
      if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = `gf-mark ${m.kind}`; el.dataset.act = 'pick'; el.dataset.kind = m.kind; el.dataset.id = m.id; el.setAttribute('aria-label', m.kind === 'vehicle' ? `Drive the ${VEHICLES[m.ico].name.toLowerCase()}` : m.kind); el.innerHTML = `${icon(m.ico, 18)}<span></span>`; marks.appendChild(el); markEls.set(key, el); }
      let [x, y, front] = view.project(m.at);
      // R7 (owner: "too big when zoomed out and covers the vehicle"): the button is about as big on screen as 1.8 m of the
      // machine, and stands on a stem above its roof. The machine itself can be tapped too.
      if (m.kind === 'vehicle' || m.kind === 'crane') { const size = Math.round(Math.max(m.kind === 'crane' ? 24 : 20, Math.min(m.kind === 'crane' ? 34 : 40, view.pxPerM(m.at) * 1.8))); if (el._size !== size) { el._size = size; el.style.setProperty('--s', `${size}px`); } y -= size / 2 + 7; }
      const on = sel && sel.kind === m.kind && (sel.id === m.id || (m.group && sel.group === m.group));
      el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; el.hidden = !front;
      if (front) { const r = el._size ? el._size / 2 + 5 : 28; markRects.push([x - r, y - r, x + r, y + r]); }    // (labels keep off these buttons)
      const sp = el.lastChild; if (sp.textContent !== m.label) sp.textContent = m.label;
      el.classList.toggle('on', !!on); el.classList.toggle('armed', !!m.armed);
    }
  };
  const hud = ui.querySelector('.gf-hud'), card = () => { hud.toggleAttribute('data-card', S.cardOpen()); app.layout?.(); };
  // R5 (owner 12-25: "add a back button ... compact the screen and add a see details button"): the card fits a phone with
  // no scrolling — picture, title, a one-line brief, chips (goals, machine, budget, star lines, par time, your best),
  // Start and the board; See details opens the full text in place (each goal, machine prices, two ways, exact money)
  S.brief = job => {
    const el = $('[data-brief]'); if (!job) { el.hidden = true; el.classList.remove('open'); card(); return; }
    const names = siteNames(job), mine = inChapter(job), i = mine.indexOf(job), machines = [...new Set((job.site.vehicles || []).map(v => v.kind))], blastKit = ['charge', 'cutter', 'blast'].filter(t => job.tools?.[t] > 0);
    const best = app.save.runs?.[job.id], first = job.brief.split(/(?<=\.)\s/)[0];
    const chip = (ic, txt, cls = '') => `<li class="gf-chip${cls}">${icon(ic, 15)}<span>${txt}</span></li>`;
    const lines = job.par[1] >= job.budget ? '★★★ with the kit' : job.par[0] >= job.budget ? `★★★ ${kmoney(job.par[1])}` : `★★ ${kmoney(job.par[0])} · ★★★ ${kmoney(job.par[1])}`;
    el.classList.remove('open');
    el.innerHTML = `<button type="button" class="gf-round gf-brief-back" data-act="jobs" aria-label="Back to the jobs">${icon('back', 20)}</button>
      <span class="gf-briefpic">${jobArt(job)}</span><small>${esc(chapterOf(job).name)} · job ${i + 1} of ${mine.length}</small><h2>${esc(job.name)}</h2><p class="gf-brief-one">${esc(first)}</p>
      <ul class="gf-chips">${chip('line', `${job.goals.length} ${job.goals.length === 1 ? 'goal' : 'goals'}`)}${machines.length ? chip(machines[0], esc(machines.map(k => VEHICLES[k].short).join(', '))) : job.site.cranes?.length ? chip('crane', 'Tower crane') : ''}${chip('money', kmoney(job.budget))}${chip('star', lines)}${job.parTime ? chip('timer', `par ${clock(job.parTime)}`) : ''}${best?.score ? chip('trophy', `best ${pts(best.score.points)}`, ' gf-chip-best') : ''}</ul>
      <button type="button" class="gf-mini gf-brief-toggle" data-act="details" aria-expanded="false">${icon('info', 15)}<span>See details</span></button>
      <div class="gf-brief-more">
        <p>${esc(job.brief)}</p>
        <ul class="gf-brief-goals">${job.goals.map(g => `<li class="${g.type}">${icon(g.type === 'protect' ? 'shield' : 'line', 18)}<span>${esc(goalText(g, names[g.building]))}</span></li>`).join('')}</ul>
        ${machines.length ? `<p class="gf-brief-kit">${icon(machines[0], 16)}<span>On site: ${machines.map(k => `${esc(VEHICLES[k].name.toLowerCase())} (${money(VEHICLES[k].perSecond)} a second)`).join(', ')}. Tap one to drive it.</span></p>` : ''}
        ${machines.length && blastKit.length ? `<p class="gf-brief-kit gf-brief-ways">${icon(blastKit[0], 16)}<span>Two ways to do it: drive the ${machines.length > 1 ? 'machines' : esc(VEHICLES[machines[0]].short.toLowerCase())} in, or use the ${blastKit.map(t => esc(TOOL_WORD[t])).join(' and ')} in the kit instead.</span></p>` : ''}
        ${!machines.length && job.site.cranes?.length && blastKit.length && job.chapter !== 'first' ? `<p class="gf-brief-kit gf-brief-ways">${icon(blastKit[0], 16)}<span>Two ways to do it: swing the tower crane’s ball, or use the ${blastKit.map(t => esc(TOOL_WORD[t])).join(' and ')} in the kit instead.</span></p>` : ''}
        <p class="gf-brief-kit">${icon('money', 16)}<span>${money(job.budget)} to spend. ${job.par[1] >= job.budget ? 'The kit is exactly enough: finish it for three stars.' : job.par[0] >= job.budget ? `Finish it for two stars, three for ${money(job.par[1])} or less.` : `Two stars for ${money(job.par[0])} or less, three for ${money(job.par[1])} or less.`}</span></p>
        ${job.parTime ? `<p class="gf-brief-kit">${icon('timer', 16)}<span>Par time ${clock(job.parTime)}: the job's clock runs from Start until the last piece settles (it stops while a menu is open). Quicker scores more.</span></p>` : ''}
        ${best ? `<p class="gf-brief-kit gf-brief-best">${icon('trophy', 16)}<span>Your best here: ${best.score ? `${pts(best.score.points)} points` : ''}${best.money ? `, ${money(best.money.spent)} spent` : ''}${best.time?.time ? `, ${clock(best.time.time)}` : ''}.</span></p>` : ''}
      </div>
      <div class="gf-brief-end"><button type="button" class="gf-big" data-act="begin">${icon('play', 22)}<span>Start the job</span></button><button type="button" class="gf-mid gf-boardbtn" data-act="board" data-job="${job.id}" aria-label="Leaderboard for ${esc(job.name)}">${icon('trophy', 22)}<span>Leaderboard</span></button></div>`;
    el.hidden = false; card();
  };
  S.briefOpen = () => !$('[data-brief]').hidden;
  // R5 (game-standards §16.4): Settings → Graphics → Show frame time: the median and slow (95th percentile) frame of the
  // last two seconds or so, draw calls and triangles, small, in a corner
  let ft = null;
  S.frameTime = on => { if (on && !ft) { ft = document.createElement('div'); ft.className = 'gf-frametime'; ft.setAttribute('aria-hidden', 'true'); document.body.appendChild(ft); } if (ft) ft.hidden = !on; };
  S.frameTimeShow = n => { if (!ft || ft.hidden) return; const r = v => (v == null ? '–' : v < 10 ? v.toFixed(1) : Math.round(v)); ft.textContent = `${r(n.median)} ms · slow ${r(n.slow)} · ${n.draws ?? '–'} draws · ${n.tris != null ? (n.tris / 1000).toFixed(0) + 'k' : '–'} tris`; };
  S.result = res => {
    const el = $('[data-result]'); if (!res) { el.hidden = true; card(); return; }
    const job = app.job.level, names = siteNames(job), nxt = app.jobs[app.jobs.indexOf(job) + 1], last = !nxt || !openJobs(app.jobs, app.save).has(nxt.id);
    const sc = res.score, bestNow = res.best || [];
    el.innerHTML = `<small>${res.won ? 'Job done' : res.lost ? 'Job failed' : 'Still standing'}</small><h2>${esc(job.name)}</h2>
      ${res.won ? `<div class="gf-result-stars">${starsHtml(res.stars, 40)}</div>` : ''}
      ${sc ? `<div class="gf-score"><div class="gf-score-top"><span><small>Score</small><b>${pts(sc.total)}</b>${bestNow.includes('score') ? '<em class="gf-newbest">New best</em>' : ''}</span><span><small>Money</small><b>${money(res.run.spent)}</b>${bestNow.includes('money') ? '<em class="gf-newbest">New best</em>' : ''}</span><span><small>Time</small><b>${clock(res.time)}</b>${bestNow.includes('time') ? '<em class="gf-newbest">New best</em>' : ''}</span></div>
        <ul class="gf-score-parts">${sc.parts.map(p => `<li class="${p.points ? 'got' : 'missed'}${p.clean ? ' clean' : ''}"><span>${esc(p.label)}${p.note ? ` <i>${esc(p.note)}</i>` : ''}</span><b>${p.points ? `+${pts(p.points)}` : '0'}</b></li>`).join('')}</ul>
        <p class="gf-score-board" data-resultboard>${icon('trophy', 15)}<span>Sending to the leaderboard…</span></p></div>` : ''}
      <ul class="gf-brief-goals${sc ? ' gf-goals-small' : ''}">${res.goals.map(g => `<li class="${g.type}${g.met ? ' met' : ''}${g.failed || (!g.met && g.type !== 'protect') ? ' failed' : ''}">${icon(g.met ? 'check' : 'x', 18)}<span>${esc(goalText(g, names[g.building]))}</span><em>${esc(goalValueText(g, g))}</em></li>`).join('')}</ul>
      ${sc ? '' : `<p class="gf-brief-kit">${icon('money', 16)}<span>${money(res.spent)} spent of ${money(job.budget)}.</span></p>`}
      ${res.won && res.stars < 3 ? `<p class="gf-brief-kit">${icon('star', 16)}<span>${res.stars === 1 ? 'Two' : 'Three'} stars for ${money(job.par[res.stars - 1])} or less.</span></p>` : ''}
      <div class="gf-result-row">${res.canReplay ? `<button type="button" class="gf-mid" data-act="replay">${icon('replay', 20)}<span>Replay</span></button>` : ''}<button type="button" class="gf-mid" data-act="restart">${icon('restart', 20)}<span>${res.won ? 'Again' : 'Try again'}</span></button>${app.sandbox ? '' : `<button type="button" class="gf-mid" data-act="board" data-job="${job.id}" aria-label="Leaderboard">${icon('trophy', 20)}<span>Board</span></button>`}</div>
      ${!res.won && !res.lost ? `<button type="button" class="gf-mid gf-wide" data-act="watch">${icon('play', 20)}<span>Wait and watch</span></button>` : ''}
      ${res.won ? `<button type="button" class="gf-big" data-act="${last ? 'jobs' : 'next'}">${icon(last ? 'jobs' : 'next', 22)}<span>${last ? 'All jobs' : 'Next job'}</span></button>` : `<button type="button" class="gf-mid gf-wide" data-act="jobs">${icon('jobs', 20)}<span>All jobs</span></button>`}`;
    el.hidden = false; card();
    if (res.board) S.resultBoard(res);
    else if (sc && !bestNow.length) { const b = el.querySelector('[data-resultboard] span'); if (b) b.textContent = 'Not a new best on this device: the leaderboard keeps your best run.'; }
    if (res.won) [...el.querySelectorAll('.gf-stars i.on')].forEach((s, i) => { s.style.animationDelay = `${0.25 + i * 0.32}s`; });
  };
  /** The leaderboard's answer on the result card: rank of how many on each measure, and who to beat next. */
  S.resultBoard = res => {
    const el = $('[data-result] [data-resultboard]'), B = res.board; if (!el || !B) return;
    if (B.queued) { el.innerHTML = `${icon('trophy', 15)}<span>No connection: the run goes on the leaderboard later.</span>`; return; }
    if (B.held) { el.innerHTML = `${icon('trophy', 15)}<span>Kept on this device. Join the leaderboard (on the board or in Settings) to put it up.</span>`; return; }
    const r = B.ranks || {}, of = B.of || {}, best = (res.best || []).filter(m => r[m]), up = B.above?.score;
    const ord = n => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
    const head = best.length ? `New best: ${best.map(m => `${ord(r[m])} of ${of[m]} for ${MEASURE_WORD[m]}`).join(', ')}` : r.score ? `Your best is ${ord(r.score)} of ${of.score} for score` : 'On the leaderboard';
    el.innerHTML = `${icon('trophy', 15)}<span><b>${esc(head)}.</b>${up ? ((n) => ` Beat ${esc(up.name)} by ${pts(n)} ${n === 1 ? 'point' : 'points'} to move up.`)(up.score.a - (app.save.runs?.[app.job.level.id]?.score?.points ?? res.points ?? 0) + 1) : r.score === 1 ? ' You are top of this job.' : ''}</span>`;
  };
  S.replay = on => { $('[data-replay]').hidden = !on; $('[data-result]').hidden = on || !app.job?.result; document.body.classList.toggle('gf-replaying', !!on); card(); };
  /** The line being dragged across the columns, with what it would place and cost. */
  S.line = (l, text = '') => {
    const el = $('[data-line]'), tag = $('[data-linetag]'); el.hidden = tag.hidden = !l; if (!l) return;
    const [x0, y0, x1, y1] = l, len = Math.hypot(x1 - x0, y1 - y0);
    el.style.width = `${len}px`; el.style.transform = `translate(${x0}px, ${y0}px) rotate(${Math.atan2(y1 - y0, x1 - x0)}rad)`;
    tag.textContent = text; tag.style.transform = `translate(${Math.round(Math.max(70, Math.min(innerWidth - 70, x1)))}px, ${Math.round(Math.max(60, y1 - 46))}px) translate(-50%, -100%)`;
  };
  S.replaySpeed = n => { $('[data-replayspeed]').textContent = `${n}x`; };
  // ---- the touch sticks: left drives (up = forward), right moves the boom (up / down, out / in); Work is held
  const stickState = { lx: 0, ly: 0, rx: 0, ry: 0, work: false };
  for (const el of ui.querySelectorAll('[data-stick]')) {
    const knob = el.querySelector('i'), side = el.dataset.stick; let id = null;
    const set = (x, y) => { stickState[`${side}x`] = x; stickState[`${side}y`] = y; knob.style.transform = `translate(${Math.round(x * 34)}px, ${Math.round(-y * 34)}px)`; };
    const move = e => { const r = el.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * 0.72), y = -(e.clientY - r.top - R) / (R * 0.72); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } set(Math.abs(x) < 0.14 ? 0 : x, Math.abs(y) < 0.14 ? 0 : y); };
    el.addEventListener('pointerdown', e => { e.preventDefault(); id = e.pointerId; try { el.setPointerCapture(id); } catch { /* an old browser */ } move(e); });
    el.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    const end = e => { if (e.pointerId !== id) return; id = null; set(0, 0); };
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end); el.addEventListener('lostpointercapture', end);
  }
  { const w = $('[data-work]'); const off = () => { stickState.work = false; w.removeAttribute('data-held'); }; w.addEventListener('pointerdown', e => { e.preventDefault(); stickState.work = true; w.dataset.held = '1'; try { w.setPointerCapture(e.pointerId); } catch { /* an old browser */ } }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) w.addEventListener(ev, off); addEventListener('blur', off); }
  S.sticks = () => stickState;
  S.cursor = (x, y, on) => { const el = $('[data-cursor]'); el.hidden = !on; if (on) el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`; };
  S.setDevice = d => { if (S.dev === d) return; S.dev = d; document.body.dataset.device = d; ui.querySelector('[data-key]').hidden = d === 'touch' || d === 'pad'; if (app.job) S.tools(); };
  S.cardOpen = () => !$('[data-brief]').hidden || !$('[data-result]').hidden;
  /** Room the HUD takes at the top and the bottom (the camera centres the site between them). */
  S.reserve = () => { const t = $('[data-top]'), l = $('[data-low]'), r = $('[data-result]'); document.documentElement.style.setProperty('--gf-lowh', `${l.offsetHeight}px`); return app.mode === 'play' || app.mode === 'sandbox' ? { top: t.offsetHeight + 8, bottom: (r.hidden ? l.offsetHeight : r.offsetHeight + 14) + 8 } : { top: 0, bottom: 0 }; };
  return S;
}
