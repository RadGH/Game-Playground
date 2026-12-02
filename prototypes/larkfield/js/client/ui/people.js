// People (PLAN §3.14, §2.17–2.19): a list of townsfolk and a details pane (side by side on a wide screen; on a phone the
// details replace the list with a "← All people" button — one scroller either way). Tabs Met | All; sort by hearts,
// name or next birthday; a search box. Rows: a portrait square (the lead draws the real Tabard body into it — never a 2D
// avatar), name, role, hearts + "6 / 10", gifts this week "1 / 2", a ◆ when the birthday is within 3 days. A You row on
// top shows your own look and stats (read-only). Details: the live portrait, the band word, birthday, the likes you have
// learned (unknown as "?"), the last gift and how it went, what they have told you, household, mood word + reason,
// WHERE THEY ARE NOW (js/sim/schedule.js scheduleAt — the very function the sim moves them with) with Show on map, and
// the friendship rewards with their numbers. "All" lists people you have not met as silhouettes with where they live.
//
//   peopleList(ui, { tab, sort, q })   → [{ id, name, role, level, pts, into, need, week, birthdaySoon, met, … }]
//   personView(ui, id)                 → everything the details pane prints (pure; tested)
//   daysUntil(clock, date)             → whole days from today to a { season, day } this year or next
import { fmt } from '../../../../../shared/format.js';
import { openWin, esc } from './kit.js';
import { glyph, itemIcon, hearts } from './icons.js';
import { personName, personRole, bandName, moodWord, itemName, seasonName, placeName, spotWords, clockText, dateText, skillName, weatherWord, plain } from './names.js';
import { registerWindow } from './index.js';
import { scheduleAt } from '../../sim/schedule.js';

const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SORTS = [['hearts', 'Hearts'], ['name', 'Name'], ['birthday', 'Birthday']];
const tv = (t, k, d) => { const v = t?.[k]; return v && typeof v === 'object' && 'value' in v ? v.value : v ?? d; };

/** Whole days from the clock's day to a { season, day } (this year, else next year's). 0 = today. */
export function daysUntil(clock, date) {
  if (!clock || !date) return null;
  const now = SEASONS.indexOf(clock.season) * 28 + clock.day, at = SEASONS.indexOf(date.season) * 28 + date.day;
  return (at - now + 112) % 112;
}
const absDay = c => ((c?.year || 1) - 1) * 112 + SEASONS.indexOf(c?.season || 'spring') * 28 + (c?.day || 1) - 1;

/** Who is in the valley now: everyone without an `arrives`, plus arrivals whose project has opened. */
export function townsfolk(ui) {
  const open = new Set(ui.state?.v?.stateLayer?.open || []);
  return Object.entries(ui.data?.people || {}).filter(([id, p]) => !id.startsWith('_') && (!p.arrives || open.has(p.arrives))).map(([id]) => id);
}

function friendOf(ui, id) {
  const f = ui.state.v.friends?.[id] || {};
  const levels = tv(ui.data?.tuning, 'friend.levelPoints', [60, 80, 100, 120, 140, 160, 180, 200, 220, 240]);
  const level = f.level ?? 0;
  const talkedEver = f.met ?? (f.pts > 0 || ui.state.v.people?.some(x => x.id === id && x.talked) || !!ui.state.v.known?.[id]);
  return { ...f, level, into: f.into ?? 0, need: f.need ?? levels[level] ?? 0, week: f.week ?? 0, met: !!talkedEver };
}

export function peopleList(ui, { tab = 'met', sort = 'hearts', q = '' } = {}) {
  const clock = ui.state.v.clock;
  const perWeek = tv(ui.data?.tuning, 'friend.giftsPerWeek', 2);
  const needle = q.trim().toLowerCase();
  let rows = townsfolk(ui).map(id => {
    const p = ui.data.people[id], f = friendOf(ui, id);
    const until = daysUntil(clock, p.birthday);
    return { id, name: personName(id, { full: true }), short: personName(id), role: personRole(id), level: f.level, pts: f.pts || 0, into: f.into, need: f.need,
      week: f.week, perWeek, birthdaySoon: until != null && until <= 3, birthdayIn: until, met: f.met, home: p.home };
  });
  if (tab === 'met') rows = rows.filter(r => r.met);
  if (needle) rows = rows.filter(r => r.name.toLowerCase().includes(needle) || r.role.toLowerCase().includes(needle));
  const byName = (a, b) => a.name.localeCompare(b.name);
  rows.sort(sort === 'name' ? byName : sort === 'birthday' ? (a, b) => (a.birthdayIn ?? 999) - (b.birthdayIn ?? 999) || byName(a, b)
    : (a, b) => (b.met - a.met) || (b.level - a.level) || (b.pts - a.pts) || byName(a, b));
  return rows;
}

const pronoun = p => (p?.pronouns === 'he' ? ['he', 'his', 'him'] : p?.pronouns === 'they' ? ['they', 'their', 'them'] : ['she', 'her', 'her']);

/** What a friendship level brings, with its numbers (recipes taught at a heart level, the door gift from level 6). */
export function friendRewards(ui, id) {
  const out = [];
  for (const [rid, r] of Object.entries(ui.data?.recipes || {})) {
    if (rid.startsWith('_')) continue;
    const h = r.source?.heart;
    if (Array.isArray(h) && h[0] === id) out.push({ level: h[1], text: `Teaches ${r.name || itemName(rid)} (${fmt(r.energy || 0)} energy)` });
  }
  for (const x of ui.data?.people?.[id]?.rewards || []) if (x?.level && x.text) out.push({ level: x.level, text: x.text });
  const [, his] = pronoun(ui.data?.people?.[id]);
  out.push({ level: 6, text: `May leave something from ${his} own work at your door, once a week` });
  return out.sort((a, b) => a.level - b.level);
}

/** Where a person is now — from the schedule the sim walks them by. */
export function whereNow(ui, id) {
  const p = ui.data?.people?.[id], c = ui.state.v.clock;
  if (!p || !c) return null;
  const near = ui.state.v.people?.find(x => x.id === id);
  try {
    const s = scheduleAt({ ...p, id }, absDay(c), c.minute, { data: ui.data, weather: ui.state.v.weather?.kind || 'clear' });
    if (s.place === 'away') return { text: 'Out of the valley today', until: s.to, place: null, near: !!near };
    const spec = s.spot ? `${s.place}:${s.spot}` : s.place;
    const [hp, hs] = String(p.home || '').split('.');
    const home = s.place === hp && (!s.spot || s.spot === hs || ['bed', 'table', 'armchair', 'desk', 'house'].includes(s.spot));
    const text = home ? (s.spot === 'bed' ? 'At home, asleep' : 'At home') : spotWords(spec);
    return { text, until: s.to, place: s.place, spot: s.spot, near: !!near };
  } catch { return null; }
}

// s.d.friends reason ids (js/sim/mood.js moodOf) in words; a reason the sim adds later reads in plain words
const REASONS = { weather_like: w => `likes ${w} weather`, weather_dislike: w => `doesn't like ${w} weather`, good_day: () => 'having a good day',
  need_energy: () => 'tired out', need_social: () => 'lonely, could do with a chat', need_comfort: () => 'not comfortable, wants a sit down' };
export function reasonWords(reason, weather) {
  if (!reason) return '';
  const w = weather ? weatherWord(weather).toLowerCase() : 'this';
  return REASONS[reason]?.(w) || plain(reason).toLowerCase();
}

export function personView(ui, id) {
  const p = ui.data?.people?.[id];
  if (!p) return null;
  const f = friendOf(ui, id), known = ui.state.v.known?.[id] || f.known || {};
  const tiers = ['loved', 'liked', 'disliked'].map(t => ({ tier: t, label: { loved: 'Loves', liked: 'Likes', disliked: 'Dislikes' }[t],
    known: (known[t] || []).map(itemName), total: (p.gifts?.[t] || []).length }))
    .map(t => ({ ...t, unknown: Math.max(0, t.total - t.known.length) }));
  const until = daysUntil(ui.state.v.clock, p.birthday);
  const household = (p.household || []).filter(h => ui.data.people?.[h]).map(h => personName(h));
  return {
    id, name: personName(id, { full: true }), role: personRole(id), level: f.level, band: bandName(f.level), into: f.into, need: f.need, met: f.met,
    birthday: p.birthday ? `${seasonName(p.birthday.season)} ${fmt(p.birthday.day)}${until === 0 ? ', today' : until != null && until <= 3 ? `, in ${fmt(until)} ${until === 1 ? 'day' : 'days'}` : ''}` : '',
    tiers, lastGift: f.lastGift ? { item: f.lastGift.item, name: itemName(f.lastGift.item), tier: f.lastGift.tier, when: f.lastGift.date ? dateText(f.lastGift.date) : '' } : null,
    told: (f.told || []).slice(0, 8), household, mood: f.mood ? moodWord(f.mood) : null, reason: reasonWords(f.reason, ui.state.v.weather?.kind),
    week: f.week, perWeek: tv(ui.data?.tuning, 'friend.giftsPerWeek', 2), giftToday: !!f.giftToday,
    where: whereNow(ui, id), home: placeName(p.home), rewards: friendRewards(ui, id),
  };
}

const REACT = { loved: 'loved it', liked: 'liked it', neutral: 'said thank you', disliked: 'did not like it' };

function rowHtml(r, sel) {
  return `<li><button type="button" class="lf-ppl-row${r.met ? '' : ' is-unmet'}${sel ? ' is-sel' : ''}" data-person="${esc(r.id)}" aria-pressed="${sel}">
    <span class="lf-ppl-face" data-face="${esc(r.id)}">${glyph('bust', 28)}</span>
    <span class="lf-ppl-who"><b>${esc(r.met ? r.name : r.short)}</b><small>${esc(r.role)}</small></span>
    ${r.met ? `<span class="lf-ppl-love">${hearts(r.level, 12)}<small>${fmt(r.level)} / 10 · gifts ${fmt(r.week)} / ${fmt(r.perWeek)}</small></span>` : `<span class="lf-ppl-love lf-dim"><small>Not met yet</small></span>`}
    ${r.birthdaySoon ? `<span class="lf-ppl-bday" aria-label="Birthday ${r.birthdayIn === 0 ? 'today' : 'soon'}">${glyph('gift', 16)}</span>` : ''}</button></li>`;
}

function youHtml(ui) {
  const me = ui.state.v.me || {}, fl = ui.state.v.farmLevel || ui.state.v.farm?.farmLevel || {};
  const top = Object.entries(me.skills || {}).sort((a, b) => (b[1].level || 1) - (a[1].level || 1)).slice(0, 2);
  const friends = Object.values(ui.state.v.friends || {}).filter(f => (f.level || 0) >= 5).length;
  return `<button type="button" class="lf-ppl-row lf-ppl-you" data-person="__you">
    <span class="lf-ppl-face" data-face="me">${glyph('bust', 28)}</span>
    <span class="lf-ppl-who"><b>${esc(me.name || 'You')}</b><small>Farmer at ${esc(ui.state.v.farm?.name || 'Lark Hollow')} · Farm Level ${fmt(fl.level || 1)}</small></span>
    <span class="lf-ppl-love"><small>${top.length ? top.map(([s, x]) => `${esc(skillName(s))} ${fmt(x.level || 1)}`).join(' · ') : ''}${friends ? ` · ${fmt(friends)} ${friends === 1 ? 'friend' : 'friends'}` : ''}</small></span></button>`;
}

function detailHtml(ui, id) {
  if (id === '__you') {
    const me = ui.state.v.me || {};
    return `<article class="lf-ppl-detail"><div class="lf-ppl-big" data-face="me">${glyph('bust', 64)}</div><h3 class="lf-ppl-name">${esc(me.name || 'You')}</h3>
      <p class="lf-ppl-role">${esc(ui.state.v.farm?.name || '')}</p>
      <dl class="lf-ppl-facts">${Object.entries(me.skills || {}).map(([s, x]) => `<dt>${esc(skillName(s))}</dt><dd>Level ${fmt(x.level || 1)}</dd>`).join('')}
      <dt>Energy</dt><dd>${fmt(me.energy ?? 0)} / ${fmt(me.max ?? 100)}</dd></dl>
      <p class="lf-dim">Your clothes change at the dresser at home.</p></article>`;
  }
  const d = personView(ui, id);
  if (!d) return '<p class="lf-empty">Pick someone from the list.</p>';
  if (!d.met) {
    return `<article class="lf-ppl-detail is-unmet"><div class="lf-ppl-big is-sil">${glyph('bust', 64)}</div><h3 class="lf-ppl-name">${esc(personName(id))}</h3>
      <p class="lf-ppl-role">${esc(d.role)}</p><p>You have not met yet. Lives at ${esc(d.home)}.</p>
      ${d.where ? `<p class="lf-ppl-where">${glyph('pin', 18)}<span><b>Now:</b> ${esc(d.where.text)}${d.where.until ? ` until ${esc(clockText(d.where.until))}` : ''}</span></p>
      <button type="button" class="lf-b is-small" data-map="${esc(id)}">${glyph('map', 18)}<span>Show on map</span></button>` : ''}</article>`;
  }
  const pct = d.need ? Math.round((d.into / d.need) * 100) : 100;
  return `<article class="lf-ppl-detail">
    <div class="lf-ppl-big" data-face="${esc(id)}" data-live="1">${glyph('bust', 64)}</div>
    <h3 class="lf-ppl-name">${esc(d.name)}</h3><p class="lf-ppl-role">${esc(d.role)}</p>
    <div class="lf-ppl-band">${hearts(d.level, 18)}<b>${fmt(d.level)} / 10 · ${esc(d.band)}</b></div>
    ${d.level < 10 ? `<div class="lf-bar lf-ppl-bar" role="progressbar" aria-label="To the next heart" aria-valuemin="0" aria-valuemax="${d.need}" aria-valuenow="${d.into}"><i style="width:${pct}%"></i></div>` : ''}
    ${d.where ? `<div class="lf-ppl-where">${glyph('pin', 18)}<span><b>Now:</b> ${esc(d.where.text)}${d.where.until ? ` until ${esc(clockText(d.where.until))}` : ''}</span>
      <button type="button" class="lf-b is-small" data-map="${esc(id)}">${glyph('map', 18)}<span>Show on map</span></button></div>` : ''}
    ${d.mood ? `<p class="lf-ppl-mood"><b>${esc(d.mood)}</b>${d.reason ? `: ${esc(d.reason)}` : ''}</p>` : ''}
    <dl class="lf-ppl-facts">
      <dt>Birthday</dt><dd>${esc(d.birthday)}</dd>
      <dt>Gifts this week</dt><dd>${fmt(d.week)} / ${fmt(d.perWeek)}${d.giftToday ? ' · one given today' : ''}</dd>
      ${d.lastGift ? `<dt>Last gift</dt><dd>${esc(d.lastGift.name)}: ${esc(REACT[d.lastGift.tier] || '')}${d.lastGift.when ? ` (${esc(d.lastGift.when)})` : ''}</dd>` : ''}
      ${d.household.length ? `<dt>Lives with</dt><dd>${esc(d.household.join(', '))}</dd>` : ''}
    </dl>
    <h4 class="lf-ppl-h">Gifts you know about</h4>
    <ul class="lf-ppl-likes">${d.tiers.map(t => `<li><span>${t.label}</span><span>${t.known.map(n => `<em>${esc(n)}</em>`).join('')}${'<em class="is-q">?</em>'.repeat(Math.min(4, t.unknown))}</span></li>`).join('')}</ul>
    ${d.told.length ? `<h4 class="lf-ppl-h">Told you</h4><ul class="lf-ppl-told">${d.told.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <h4 class="lf-ppl-h">Friendship brings</h4>
    <ul class="lf-ppl-rewards">${d.rewards.map(r => `<li class="${d.level >= r.level ? 'is-got' : ''}"><span>${hearts(r.level, 10)}</span><span>${esc(r.text)}</span></li>`).join('')}</ul>
  </article>`;
}

function openPeople(ui, opts = {}) {
  const w = openWin({
    id: 'people', title: 'People', size: 'wide', cls: 'lf-ppl', menu: () => ui.open('menu'), tab: opts.tab || 'met',
    tabs: [{ id: 'met', label: 'Met' }, { id: 'all', label: 'All' }],
    render(body, tab, win) {
      const d = win.data;
      d.sort ||= 'hearts'; d.q ??= '';
      const rows = peopleList(ui, { tab, sort: d.sort, q: d.q });
      if (d.sel === undefined) { d.sel = opts.person || rows[0]?.id || '__you'; d.open = !!opts.person; }
      const narrow = (globalThis.innerWidth || 1200) < 760;
      const showList = !narrow || !d.open;
      body.innerHTML = `<div class="lf-ppl-grid${narrow ? ' is-narrow' : ''}">
        ${showList ? `<section class="lf-ppl-side">
          <div class="lf-ppl-tools"><label class="lf-ppl-sort"><span>Sort</span><select data-sort>${SORTS.map(([k, l]) => `<option value="${k}"${k === d.sort ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            <label class="lf-ppl-search">${glyph('search', 18)}<input type="search" data-search placeholder="Search" value="${esc(d.q)}" aria-label="Search people"></label></div>
          <ul class="lf-ppl-list">${tab === 'met' ? `<li>${youHtml(ui)}</li>` : ''}${rows.map(r => rowHtml(r, r.id === d.sel)).join('')}</ul>
          ${!rows.length ? `<p class="lf-empty">${d.q ? 'Nobody by that name.' : 'Say hello to someone in town and they show here.'}</p>` : ''}
        </section>` : ''}
        ${!narrow || d.open ? `<section class="lf-ppl-main">${narrow ? `<button type="button" class="lf-b is-small is-ghost" data-list>${glyph('back', 16)}<span>All people</span></button>` : ''}${detailHtml(ui, d.sel)}</section>` : ''}
      </div>`;
      body.querySelectorAll('[data-person]').forEach(b => { b.onclick = () => { d.sel = b.dataset.person; d.open = true; win.render(); if (narrow) win.body.scrollTop = 0; }; });
      body.querySelector('[data-list]')?.addEventListener('click', () => { d.open = false; win.render(); });
      const sort = body.querySelector('[data-sort]'); if (sort) sort.onchange = () => { d.sort = sort.value; win.render(); };
      const search = body.querySelector('[data-search]'); if (search) search.oninput = () => { d.q = search.value; win.render(); const s = win.body.querySelector('[data-search]'); s?.focus(); s?.setSelectionRange(d.q.length, d.q.length); };
      body.querySelectorAll('[data-map]').forEach(b => { b.onclick = () => { ui.emit('map-person', b.dataset.map); ui.open('map', { person: b.dataset.map }); }; });
      // the lead draws the real Tabard bodies into these squares (never a 2D avatar): rows small, the details live
      body.querySelectorAll('[data-face]').forEach(el => ui.emit('portrait', { el, person: el.dataset.face, where: el.dataset.live ? 'people' : el.classList.contains('lf-ppl-big') ? 'people-still' : 'people-row' }));
    },
  });
  w.padButton = b => { if (b !== 'y') return false; const i = SORTS.findIndex(([k]) => k === w.data.sort); w.data.sort = SORTS[(i + 1) % SORTS.length][0]; w.render(); return true; };
  w.follow(fn => ui.state.on('any', fn), () => JSON.stringify([ui.state.v.friends, ui.state.v.known, ui.state.v.clock?.minute >> 4, ui.state.v.stateLayer?.open, ui.state.v.me?.skills]));
  return w;
}

registerWindow('people', openPeople);
