// Journal (PLAN §3.10). Tabs: Today · Letters · Requests · People notes · Collection · Calendar · Prices · Farm · Log
// (the round-2 pages — People notes, Collection, Farm — are printed by journal-more.js). Unread counts sit on the tabs, never on the clock pill; the mailbox flag in the world is the
// signal for letters. Reads only the folded state: s.d.today, s.d.mail, s.d.requests, s.d.prices.history, the Log
// (every `ev`), welcome/s weather.outlook and the data files (people birthdays, festivals).
import { fmt, sign } from '../../../../../shared/format.js';
import { openWin, esc } from './kit.js';
import { glyph, weatherIcon, itemIcon, hearts } from './icons.js';
import { itemName, personName, seasonName, weatherWord, sureWord, clockText, skillName, dateText, weekdayName, qualityWord } from './names.js';
import { registerWindow } from './index.js';
import { notesHtml, collectionHtml, farmHtml, wireMore } from './journal-more.js';

export const JOURNAL_TABS = [['today', 'Today'], ['letters', 'Letters'], ['requests', 'Requests'], ['notes', 'People notes'], ['collection', 'Collection'], ['calendar', 'Calendar'], ['prices', 'Prices'], ['farm', 'Farm'], ['log', 'Log']];
export const LOG_FILTERS = [['all', 'All'], ['farm', 'Farm'], ['money', 'Money'], ['people', 'People'], ['animals', 'Animals'], ['town', 'Town']];
const LOG_KIND = { harvested: 'farm', first: 'farm', strike: 'farm', sold: 'money', bought: 'money', gift: 'people', thought: 'people', mail: 'people', level_up: 'farm', farm_level: 'farm', perk_ready: 'farm', project: 'town', festival: 'town', intro: 'town', passed_out: 'farm', vehicle_home: 'farm', refused: 'farm', player_join: 'people', player_leave: 'people', host: 'people', forecast_warning: 'town' };
const WEEK = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

/** Unread counts for the tabs and the ☰ line (one source, rule 4). */
export function journalBadge(v) {
  return { letters: (v.mail || []).filter(m => !m.read).length, requests: (v.requests || []).filter(r => r.fresh).length };
}

/** The 3-day outlook card — the same words the TV, the radio and the summary use. */
export function outlookHtml(days = []) {
  if (!days.length) return '<p class="lf-empty">No forecast yet: Otto reads it at 7:00 on the radio.</p>';
  return `<div class="lf-out">${days.map(d => `<div class="lf-out-day">${weatherIcon(d.kind, 32)}<b>${esc(weekdayLabel(d))}</b><span>${esc(weatherWord(d.kind))}</span><small>${esc(sureWord(d.sure))}</small></div>`).join('')}</div>`;
}
const weekdayLabel = d => `${seasonName(d.season)} ${fmt(d.day)}`;

/** Pure: a season's 28 days as weeks with what falls on each (birthdays, festivals, market Saturdays, today). */
export function calendarDays(data, season, today = null) {
  const out = [];
  for (let day = 1; day <= 28; day++) {
    const wd = WEEK[(day - 1) % 7], marks = [];
    for (const [id, p] of Object.entries(data.people || {})) if (!id.startsWith('_') && p.birthday?.season === season && p.birthday.day === day && !p.arrives) marks.push({ kind: 'birthday', id, text: `${p.short || p.name}'s birthday` });
    for (const [id, f] of Object.entries(data.festivals || {})) if (!id.startsWith('_') && f.season === season && f.day === day) marks.push({ kind: 'festival', id, text: f.name });
    if (wd === 'sat') marks.push({ kind: 'market', text: 'Saturday market, 9:00 to 15:00' });
    out.push({ day, weekday: wd, today: !!today && today.season === season && today.day === day, marks });
  }
  return out;
}

/** Pure: a 14-day price line → an SVG sparkline with min / max / today marked (also used by the shop). */
export function sparkline(values = [], { w = 140, h = 36 } = {}) {
  const v = values.filter(n => typeof n === 'number');
  if (v.length < 2) return '';
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const x = i => Math.round((i / (v.length - 1)) * (w - 4)) + 2, y = n => Math.round(h - 4 - ((n - lo) / span) * (h - 8));
  const pts = v.map((n, i) => `${x(i)},${y(n)}`).join(' ');
  const iLo = v.indexOf(lo), iHi = v.indexOf(hi), last = v.length - 1;
  return `<svg class="lf-spark" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="currentColor" stroke-width="2"/>`
    + `<circle cx="${x(iLo)}" cy="${y(lo)}" r="3" class="lf-spark-lo"/><circle cx="${x(iHi)}" cy="${y(hi)}" r="3" class="lf-spark-hi"/><circle cx="${x(last)}" cy="${y(v[last])}" r="3.5" class="lf-spark-now"/></svg>`;
}

function todayHtml(ui) {
  const v = ui.state.v, t = v.today || {};
  const parts = [];
  const shipped = t.shipped || [];
  parts.push(`<h3 class="lf-h3">${esc(dateText(v.clock))}, so far</h3>`);
  const rows = [];
  if (shipped.length) rows.push(...shipped.map(s => `<li>${itemIcon(s.item, 22, ui.data)}<span>${esc(itemName(s.item))}${s.q ? ` (${qualityWord(s.q)})` : ''} × ${fmt(s.n)} in the bin</span><b>${fmt(s.coins)} ◉</b></li>`));
  if (t.earned) rows.push(`<li>${glyph('coins', 20)}<span>Earned today</span><b>${fmt(t.earned)} ◉</b></li>`);
  for (const g of t.gifts || []) rows.push(`<li>${glyph('gift', 20)}<span>Gave ${esc(personName(g.id))} ${esc(itemName(g.item))}</span><b>${esc(g.tier || '')}</b></li>`);
  for (const f of t.friends || []) rows.push(`<li>${glyph('people', 20)}<span>${esc(personName(f.id))}</span><b>${sign(f.delta, { decimals: 0 })} friendship</b></li>`);
  for (const s of t.skills || []) rows.push(`<li>${glyph('sprout', 20)}<span>${esc(skillName(s.skill))}</span><b>${sign(s.xp, { decimals: 0 })} XP</b></li>`);
  parts.push(rows.length ? `<ul class="lf-jr-list">${rows.join('')}</ul>` : '<p class="lf-empty">Nothing yet today. The day is young.</p>');
  parts.push(`<h3 class="lf-h3">The next 3 days</h3>${outlookHtml(v.weather?.outlook)}`);
  const tm = t.tomorrow || v.summary?.tomorrow;
  const notes = [];
  for (const r of tm?.ripen || []) notes.push(`${fmt(r.n)} ${esc(itemName(r.crop))} ripen`);
  for (const b of tm?.birthdays || []) notes.push(`${esc(personName(b))}'s birthday`);
  for (const e of tm?.events || []) notes.push(esc(typeof e === 'string' ? e : e.text || ''));
  if (notes.length) parts.push(`<h3 class="lf-h3">Tomorrow</h3><ul class="lf-jr-notes">${notes.map(n => `<li>${n}</li>`).join('')}</ul>`);
  if (t.intro) parts.push(`<h3 class="lf-h3">${esc(t.intro.title)}</h3><p class="lf-jr-intro">${esc(t.intro.text)}</p>`);
  return parts.join('');
}

function lettersHtml(ui, w) {
  const mail = ui.state.v.mail || [];
  const open = mail.find(m => m.id === w.data.letter);
  if (open) {
    return `<button type="button" class="lf-b is-small is-ghost" data-letter-back>${glyph('back', 16)}<span>All letters</span></button>
      <article class="lf-jr-letter"><p class="lf-jr-letter-meta">${esc(dateText(open.date))} · from ${esc(open.from === 'council' ? 'the Valley Council' : personName(open.from, { full: true }))}</p>
      <h3>${esc(open.subject)}</h3>${String(open.text || '').split(/\n+/).map(p => `<p>${esc(p)}</p>`).join('')}
      ${open.attach?.length ? `<div class="lf-jr-attach">${open.attach.map(a => `<span class="lf-jr-att">${itemIcon(a.item || 'coin', 24, ui.data)}${a.coins ? `${fmt(a.coins)} ◉` : `${esc(itemName(a.item))} × ${fmt(a.n || 1)}`}</span>`).join('')}
        ${open.taken ? '<span class="lf-dim">Taken</span>' : `<button type="button" class="lf-b is-main is-small" data-take="${esc(open.id)}" data-primary>Take</button>`}</div>` : ''}</article>`;
  }
  if (!mail.length) return '<p class="lf-empty">No letters yet. The flag on your mailbox goes up when one comes.</p>';
  return `<ul class="lf-jr-mail">${mail.map(m => `<li><button type="button" class="lf-jr-mailrow${m.read ? '' : ' is-new'}" data-letter="${esc(m.id)}">
    <span class="lf-jr-from">${glyph('mail', 22)}</span><span class="lf-jr-subj"><b>${esc(m.subject)}</b><small>${esc(m.from === 'council' ? 'the Valley Council' : personName(m.from, { full: true }))} · ${esc(dateText(m.date))}</small></span>
    ${m.attach?.length && !m.taken ? `<span class="lf-jr-clip">${glyph('gift', 18)}</span>` : ''}</button></li>`).join('')}</ul>`;
}

function requestsHtml(ui) {
  const req = ui.state.v.requests || [], bag = ui.state.v.me?.bag || [];
  if (!req.length) return '<p class="lf-empty">No requests on the post office board today.</p>';
  const have = id => bag.reduce((n, s) => n + (s?.item === id ? s.n : 0), 0);
  return `<ul class="lf-jr-reqs">${req.map(r => `<li class="lf-jr-req${r.tracked ? ' is-tracked' : ''}">
    <div class="lf-jr-req-who">${esc(personName(r.from))}${r.kind === 'personal' ? ' <span class="lf-dim">asks you</span>' : ' <span class="lf-dim">on the board</span>'}</div>
    <div class="lf-jr-req-what">${r.item ? `${itemIcon(r.item, 24, ui.data)}${esc(itemName(r.item))} × ${fmt(r.n || 1)} <span class="${have(r.item) >= (r.n || 1) ? 'lf-good-t' : 'lf-dim'}">you have ${fmt(have(r.item))}</span>` : esc(r.text || '')}</div>
    <div class="lf-jr-req-pay">${r.reward?.coins ? `${fmt(r.reward.coins)} ◉` : ''}${r.reward?.friendship ? ` · +${fmt(r.reward.friendship)} friendship` : ''}${r.reward?.item ? ` · ${esc(itemName(r.reward.item))}` : ''}</div>
    <div class="lf-jr-req-left">${r.daysLeft != null ? `${fmt(r.daysLeft)} ${r.daysLeft === 1 ? 'day' : 'days'} left` : ''}</div>
    <button type="button" class="lf-b is-small${r.tracked ? ' is-on' : ''}" data-track="${esc(r.id)}" aria-pressed="${!!r.tracked}">${glyph('pin', 16)}<span>${r.tracked ? 'Tracked on the map' : 'Track'}</span></button></li>`).join('')}</ul>`;
}

function calendarHtml(ui, w) {
  const c = ui.state.v.clock || { season: 'spring', day: 1 };
  const season = w.data.season || c.season;
  const days = calendarDays(ui.data, season, c);
  const out = new Map((ui.state.v.weather?.outlook || []).filter(o => o.season === season).map(o => [o.day, o]));
  const pick = w.data.day && days[w.data.day - 1];
  const SEAS = ['spring', 'summer', 'autumn', 'winter'];
  return `<div class="lf-cal-head"><button type="button" class="lf-b is-small is-ghost" data-season="${SEAS[(SEAS.indexOf(season) + 3) % 4]}" aria-label="Previous season">${glyph('back', 16)}</button><h3>${esc(seasonName(season))}</h3><button type="button" class="lf-b is-small is-ghost" data-season="${SEAS[(SEAS.indexOf(season) + 1) % 4]}" aria-label="Next season">${glyph('next', 16)}</button></div>
    <div class="lf-cal" role="grid">${WEEK.map(d => `<span class="lf-cal-wd">${weekdayName(d, true)}</span>`).join('')}
    ${days.map(d => `<button type="button" class="lf-cal-day${d.today ? ' is-today' : ''}${d.marks.some(m => m.kind === 'festival') ? ' is-fest' : ''}${w.data.day === d.day ? ' is-sel' : ''}" data-day="${d.day}" aria-label="${esc(`${seasonName(season)} ${d.day}${d.marks.length ? ': ' + d.marks.map(m => m.text).join(', ') : ''}`)}">
      <b>${d.day}</b>${out.get(d.day) ? weatherIcon(out.get(d.day).kind, 16) : ''}<span class="lf-cal-marks">${d.marks.filter(m => m.kind !== 'market').map(m => `<i class="lf-cal-m ${m.kind}"></i>`).join('')}</span></button>`).join('')}</div>
    <div class="lf-cal-detail">${pick ? `<h3 class="lf-h3">${esc(seasonName(season))} ${pick.day}, ${esc(weekdayName(pick.weekday))}</h3>${pick.marks.length ? `<ul class="lf-jr-notes">${pick.marks.map(m => `<li>${esc(m.text)}</li>`).join('')}</ul>` : '<p class="lf-dim">Nothing on the calendar.</p>'}${out.get(pick.day) ? `<p>${weatherIcon(out.get(pick.day).kind, 20)} ${esc(weatherWord(out.get(pick.day).kind))}, ${esc(sureWord(out.get(pick.day).sure))}</p>` : ''}` : '<p class="lf-dim">Tap a day for what is on.</p>'}</div>
    <p class="lf-cal-key"><i class="lf-cal-m birthday"></i> birthday <i class="lf-cal-m festival"></i> festival · Saturdays: the market</p>`;
}

function pricesHtml(ui) {
  const hist = ui.state.v.prices?.history || {};
  const ids = Object.keys(hist);
  if (!ids.length) return '<p class="lf-empty">Sell something and its prices for the last 14 days show here.</p>';
  return `<ul class="lf-jr-prices">${ids.map(id => { const v = hist[id].filter(n => typeof n === 'number'); const now = v[v.length - 1], prev = v[v.length - 2];
    return `<li>${itemIcon(id, 28, ui.data)}<span class="lf-jr-pname">${esc(itemName(id))}</span>${sparkline(v)}<span class="lf-jr-pnums"><b>${fmt(now)} ◉ today</b><small>low ${fmt(Math.min(...v))} · high ${fmt(Math.max(...v))}${prev != null && now !== prev ? ` · ${now > prev ? 'up' : 'down'} ${fmt(Math.abs(now - prev))}` : ''}</small></span></li>`; }).join('')}</ul>`;
}

function logHtml(ui, w) {
  const f = w.data.filter || 'all';
  const log = (ui.state.v.log || []).filter(e => e.text && (f === 'all' || LOG_KIND[e.kind] === f));
  return `<div class="lf-jr-filters" role="group" aria-label="Show">${LOG_FILTERS.map(([id, l]) => `<button type="button" class="lf-chip" data-filter="${id}" aria-pressed="${id === f}">${l}</button>`).join('')}</div>
    ${log.length ? `<ol class="lf-jr-log">${log.map(e => `<li><span class="lf-jr-when">${e.clock ? `${esc(seasonName(e.clock.season))} ${fmt(e.clock.day)}, ${esc(clockText(e.clock.minute))}` : ''}</span><span>${esc(e.text)}</span></li>`).join('')}</ol>` : '<p class="lf-empty">Nothing here yet.</p>'}`;
}

function openJournal(ui, opts = {}) {
  const w = openWin({
    id: 'journal', title: 'Journal', size: 'wide', cls: 'lf-jr', tab: opts.tab || 'today', menu: () => ui.open('menu'),
    tabs: () => { const b = journalBadge(ui.state.v); return JOURNAL_TABS.map(([id, label]) => ({ id, label, badge: id === 'letters' && b.letters ? String(b.letters) : id === 'requests' && b.requests ? String(b.requests) : '' })); },
    render(body, tab, win) {
      const html = { today: todayHtml, letters: lettersHtml, requests: requestsHtml, notes: notesHtml, collection: collectionHtml, calendar: calendarHtml, prices: pricesHtml, farm: farmHtml, log: logHtml }[tab]?.(ui, win) || '';
      body.innerHTML = html;
      wireMore(ui, body, win);
      body.querySelectorAll('[data-letter]').forEach(b => { b.onclick = () => { win.data.letter = b.dataset.letter; ui.send({ type: 'ui', op: 'mail_take', id: b.dataset.letter, value: 'read' }); const m = ui.state.v.mail.find(x => x.id === b.dataset.letter); if (m) m.read = true; win.render(); }; });
      body.querySelector('[data-letter-back]')?.addEventListener('click', () => { win.data.letter = null; win.render(); });
      body.querySelectorAll('[data-take]').forEach(b => { b.onclick = () => ui.send({ type: 'ui', op: 'mail_take', id: b.dataset.take }); });
      body.querySelectorAll('[data-track]').forEach(b => { b.onclick = () => ui.send({ type: 'ui', op: 'settings', id: 'track', value: b.dataset.track }); });
      body.querySelectorAll('[data-season]').forEach(b => { b.onclick = () => { win.data.season = b.dataset.season; win.data.day = null; win.render(); }; });
      body.querySelectorAll('[data-day]').forEach(b => { b.onclick = () => { win.data.day = +b.dataset.day; win.render(); }; });
      body.querySelectorAll('[data-filter]').forEach(b => { b.onclick = () => { win.data.filter = b.dataset.filter; win.render(); }; });
    },
  });
  if (opts.letter) { w.data.letter = opts.letter; w.setTab('letters'); w.render(); }
  w.follow(fn => ui.state.on('any', fn), () => JSON.stringify([ui.state.v.mail, ui.state.v.requests, ui.state.v.today, ui.state.v.log.length, ui.state.v.weather?.outlook, ui.state.v.prices?.history, ui.state.v.clock?.day, ui.state.v.friends, ui.state.v.known, ui.state.v.collection, ui.state.v.woodpile, ui.state.v.ledger, Object.keys(ui.state.v.soil || {}).length]));
  return w;
}
registerWindow('journal', openJournal);
export { hearts };
