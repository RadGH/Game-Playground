// The Long Road: the screens that fill the page or the panel for a moment: title, choosing your people, setting out, a fork in the road, somebody
// finding what they came for, and the end of the journey. ui.js holds the parts they share.
import { icon, face, bodyUrl } from './art.js';
import { here, thing, rivals, friends, legCost, LAND_NAMES, PER_LAND, STOPS, ACTS, act, skillOf, pairs, FEARS, land } from '../rules.js';
import { ROADS, WAYS, ENDINGS } from '../story/events.js';
import { sees, canGoOn } from '../story/teller.js';
import { GOALS } from '../story/goals.js';
import { fmt } from '../../../../shared/format.js';
import { esc, TRUST, BACK } from './bits.js';
const LIKES = { kind: 'kindness', cruel: 'cruelty', bold: 'boldness', careful: 'caution', trick: 'tricks and lies', greedy: 'taking things', curious: 'finding things out', honest: 'honesty' };
const KIND = { help: ['Good people, or good luck', 'heart'], trouble: ['Trouble', 'might'], people: ['People who want something', 'charm'], strange: ['Something strange', 'clue'] };
const BONDS = { '-3': 'Can\'t be left alone with', '-2': 'Can\'t stand', '-1': 'Doesn\'t get on with', 1: 'Gets on with', 2: 'Close to', 3: 'Would die for' };
const count = n => ['nobody', 'one', 'two', 'three', 'four', 'five', 'six'][n] || String(n), signed = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(n);

/** Everything there is to know about one person. m = them on this journey, or null while choosing. */
export function personHtml(app, p, m) {
  const D = app.D, S = app.S, skill = k => (m ? skillOf(S, D, p.id, k) : p.skills[k]), li = (h, t) => `<li><b>${h}</b> ${t}</li>`;
  const dim = m && !m.gone && m.dim ? '<p class="neg">Half forgotten. The Quiet has touched them: once more, and they will walk away. Remind them who they are at a camp.</p>' : ''; const state = m ? `<p class="${m.trust < 0 ? 'neg' : m.trust > 0 ? 'pos' : ''}">${esc(m.gone === 'dead' ? 'Died on the road' : m.gone ? 'Left the caravan' : TRUST[m.trust])}</p>` : '';
  const bonds = m && !m.gone ? pairs(S).filter(q => q[2] && (q[0] === p.id || q[1] === p.id)).map(([a, b, n]) => li(BONDS[n], esc(D.byId[a === p.id ? b : a].short))).join('') : '';
  return `<div class="lr-ph">${face(p.id, 76, m ? Math.sign(m.trust) : 0)}<div><h3>${esc(p.name)}</h3><p>${esc(p.race)} ${esc(p.role.toLowerCase())}, ${m ? `${Math.max(0, m.hp)} of ${p.hp}` : p.hp} hearts</p>${state}${dim}</div></div>
<p class="lr-tal">${icon('star', 22)}<span><b>${esc(p.talent.name)}</b> ${esc(p.talent.text)}</span></p>
<div class="lr-sk">${Object.entries(D.skills).map(([k, s]) => { const n = skill(k), up = n - p.skills[k]; return `<span class="${n >= 4 ? 'hi' : n < 0 ? 'neg' : ''}">${icon(k, 22)}${s.name}<b>${up ? '<i class="lr-up">learned</i>' : ''}${signed(n) || 0}</b></span>`; }).join('')}</div>
<ul>${m?.goal ? `<li class="pos">${icon('star', 18)} Found what they came for</li>` : li('Wants', esc(p.want))}<li><b>Likes</b> ${LIKES[p.likes]}. <b>Hates</b> ${LIKES[p.hates]}.</li>${li('Fears', `${p.fear === 'none' ? 'nothing at all' : p.fear === 'beasts' ? 'wild beasts' : FEARS[p.fear]}${m?.scar ? `, and since this journey ${FEARS[m.scar]}` : ''}.`)}${bonds}${m && S.flags.secret === p.id ? li('Told you', `"${esc(p.secret)}"`) : ''}</ul>`;
}

export function addScreens(app, U, { root, show, click, full, screen }) {
  const D = app.D, name = id => D.byId[id]?.short || '';
  const list = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

  U.title = (saved, book) => { // lint-ok: a function, not the browser tooltip
    const trips = book?.trips.length || 0, found = Object.keys(book?.endings || {}).length;
    const go = saved ? `<button type="button" class="lr-go" data-act="continue">Continue<small>${esc(list(here(saved).map(p => name(p.id))))}. ${ACTS[act(saved)].name}, ${LAND_NAMES[land(saved)]}, stop ${saved.stop - ACTS[act(saved)].from + 1} of ${ACTS[act(saved)].to - ACTS[act(saved)].from + 1}</small></button>` : '';
    const last = trips - 1, old = !saved && canGoOn(book?.trips[last]) ? book.trips[last] : null, on = old ? `<button type="button" class="lr-go" data-act="goon" data-trip="${last}">Go on to Act Two<small>Your last caravan: ${esc(ENDINGS[old.end].title)}. ${old.home} came through the mountain</small></button>` : '';
    const mini = [['book', 'Book of Roads'], ['help', 'How to play'], ['settings', 'Settings'], ['news', `What's new<i class="lr-dot" ${app.unread ? '' : 'hidden'}></i>`], ['credits', 'Credits'], ['menu', 'More']];
    full('lr-title', `<div class="lr-logo"><h1>The Long Road</h1><p>${trips ? `${fmt(trips)} ${trips === 1 ? 'journey' : 'journeys'} made, ${found} of ${Object.keys(ENDINGS).length} endings found` : 'A caravan, four strangers and one very old mountain'}</p></div><div class="lr-tb">${go}${on}<button type="button" class="${saved || old ? 'lr-sec' : 'lr-go'}" data-act="new">New journey</button><div class="lr-mini">${mini.map(([a, t]) => `<button type="button" data-act="${a}">${t}</button>`).join('')}</div></div>`);
  };

  /** Four people and how hard the road is: { ids, way }, or null for back. */
  U.pick = book => new Promise(ok => {
    const known = new Set([...D.people.filter(p => !p.locked).map(p => p.id), ...(book?.people || [])]), on = []; let cur = D.people[0].id, way = app.lastWay || (book?.trips.length ? book.trips[book.trips.length - 1].way || 'long' : 'long'); if (!WAYS[way]) way = 'long';
    const top = p => Object.keys(p.skills).sort((a, b) => p.skills[b] - p.skills[a]).slice(0, 2);
    const card = p => (known.has(p.id) ? `<button type="button" class="lr-card" data-p="${p.id}" aria-pressed="false"><img class="lr-body" src="${bodyUrl(p.id)}" alt=""><span><b>${esc(p.short)}</b><em>${esc(p.race)}</em><em>${esc(p.role)}</em></span><span class="lr-top2">${top(p).map(k => icon(k, 24)).join('')}</span></button>` : `<button type="button" class="lr-card shut" data-p="${p.id}" aria-label="${esc(p.race)}, not met yet"><img class="lr-body" src="${bodyUrl(p.id)}" alt=""><span><b>${esc(p.race)}</b><em>Not met yet</em></span><span class="lr-top2">${icon('lock', 24)}</span></button>`);
    full('lr-pick', `<header><button type="button" class="lr-back" data-p="back" aria-label="Back">${BACK}</button><div><h2>Who comes with you?</h2><p>Pick four. Others may join on the way.</p></div></header><div class="lr-pickb"><div><div class="lr-cards">${D.people.map(card).join('')}</div><div class="lr-ways" role="group" aria-label="How hard">${Object.entries(WAYS).map(([k, w]) => `<button type="button" data-p="way" data-w="${k}"><b>${w.name}</b><em>${w.text}</em></button>`).join('')}</div></div><aside class="lr-info"></aside></div><footer><button type="button" class="lr-sec" data-p="any">Pick for me</button><button type="button" class="lr-go" data-p="go" disabled></button></footer>`);
    const info = screen.querySelector('.lr-info'), go = screen.querySelector('[data-p="go"]');
    const sync = () => {
      for (const b of screen.querySelectorAll('.lr-card')) { if (known.has(b.dataset.p)) b.setAttribute('aria-pressed', on.includes(b.dataset.p)); b.classList.toggle('cur', b.dataset.p === cur); }
      for (const b of screen.querySelectorAll('[data-w]')) b.setAttribute('aria-pressed', b.dataset.w === way);
      go.disabled = on.length !== 4; go.textContent = on.length === 4 ? 'Set out' : `Pick ${4 - on.length} more`; const p = D.byId[cur];
      info.innerHTML = known.has(cur) ? personHtml(app, p, null) : `<h3>Somebody out there</h3><p>${esc(/^[AEIOU]/.test(p.race) ? 'An' : 'A')} ${esc(p.race.toLowerCase())} is somewhere on this road. Take them on when you meet them, and they can set out with you next time.</p>`;
    };
    sync();
    screen.onclick = e => {
      const b = e.target.closest('[data-p]'); if (!b || b.disabled) return; const k = b.dataset.p; app.audio.play('ui.click', { gain: 0.5 });
      if (k === 'back') { screen.onclick = null; ok(null); return; } if (k === 'go') { screen.onclick = null; app.lastWay = way; ok({ ids: on.slice(), way }); return; }
      if (k === 'way') way = b.dataset.w; else if (k === 'any') { on.length = 0; const l = [...known]; while (on.length < 4) on.push(...l.splice(Math.floor(Math.random() * l.length), 1)); cur = on[0]; } else { cur = k; if (on.includes(k)) on.splice(on.indexOf(k), 1); else if (on.length < 4 && known.has(k)) on.push(k); }
      sync();
    };
  });

  /** The first panel: who is going, who already doesn't get on, and what the last caravan left behind. */
  U.intro = async S => {
    const rv = rivals(S), fr = friends(S), past = S.past?.names, ends = Object.keys(S.past || {}).length && past?.length;
    show(`<h2>The caravan sets out</h2><div class="lr-scroll"><p class="lr-out">There is a new road on the far side of the Great Peak, they say, and good land, and nobody has come back to argue. Four lands to cross to the mountain, and after that nobody knows. ${list(S.party.map(p => esc(name(p.id))))} are waiting by the wagon, and all of them are looking at you.</p>${rv ? `<div class="lr-line">${face(rv[0], 44, -1)}<p><b>${esc(name(rv[0]))}</b>Me and ${esc(name(rv[1]))}, on one wagon. Lovely. Whose idea was that?</p></div>` : ''}${fr ? `<div class="lr-line">${face(fr[0], 44, 1)}<p><b>${esc(name(fr[0]))}</b>I'd have come for ${esc(name(fr[1]))} alone. Don't tell them I said so.</p></div>` : ''}${ends ? `<p class="lr-note">The last caravan to try this was ${list(past.map(esc))}. Keep an eye out for what they left.</p>` : ''}<div class="lr-fxs"><span class="lr-fx">${icon('food', 20)}${S.food} food</span><span class="lr-fx">${icon('coin', 20)}${S.coin} coins</span><span class="lr-fx">${icon('road', 20)}${legCost(S, D)} food each stretch</span></div></div><button type="button" class="lr-go" data-k="ok" data-key="1">Set out</button>`);
    await click(String); U.hidePanel();
  };

  /** Two or three ways to go. Returns which, 'map' for the short cut, or null if the journey was left. */
  U.fork = async S => {
    const tok = U.token, seen = sees(S, D), need = legCost(S, D); U.hud();
    const row = (f, i) => { const R = ROADS[f.id], cost = Math.max(0, need + f.extra), wrong = seen && R.hint !== f.hint, k = KIND[R.kind]; return `<button type="button" class="lr-opt" data-k="${i}" data-key="${i + 1}">${icon(seen ? k[1] : 'road', 30)}<span><b>${esc(seen ? R.hint : f.hint)}</b><em>${seen ? `${k[0]}${wrong ? `. From here it looks like ${esc(f.hint.charAt(0).toLowerCase() + f.hint.slice(1))}` : ''}` : f.extra > 0 ? 'The long way round' : f.extra < 0 ? 'A shorter way' : 'As far as you can see from here'}</em></span><i class="lr-cost">${icon('food', 18)}−${cost}</i></button>`; };
    show(`<h2>The road splits</h2><div class="lr-scroll"><p class="lr-tell">${seen ? 'From up high you can see what is really down each road.' : 'This is what you can see from here. It is not always what it looks like.'}</p><div class="lr-opts">${S.fork.map(row).join('')}${thing(S, 'map') && !S.fork.some(f => f.extra <= -need) ? `<button type="button" class="lr-opt gold" data-k="map" data-key="${S.fork.length + 1}">${icon('map', 30)}<span><b>Use the old map</b><em>It knows a short cut. This stretch costs no food. Works once.</em></span></button>` : ''}</div></div>`);
    const k = await click(String); if (tok !== U.token) return null; return k === 'map' ? 'map' : Number(k);
  };

  U.actCard = n => { root.querySelector('.lr-act')?.remove(); const e = document.createElement('div'); e.className = 'lr-land lr-act'; e.innerHTML = `<i>${ACTS[n].name}</i><b>${ACTS[n].title}</b>`; root.append(e); setTimeout(() => e.remove(), 4300); };
  let landTimer = 0; U.landCard = n => { clearTimeout(landTimer); root.querySelector('.lr-land')?.remove(); const e = document.createElement('div'); e.className = 'lr-land'; e.innerHTML = `<b>${LAND_NAMES[n]}</b>`; root.append(e); landTimer = setTimeout(() => e.remove(), 4300); };

  U.goal = async id => { const [h, t] = GOALS[id], tok = U.token; show(`<h2>${esc(h)}</h2><div class="lr-scroll"><div class="lr-goal">${face(id, 92, 1)}<p class="lr-out">${esc(t)}</p></div><div class="lr-fxs"><span class="lr-fx pos">${icon('star', 20)}${esc(name(id))} found what they came for</span><span class="lr-fx pos">${icon('heart', 18)}Trusts you more, and tries harder</span></div></div><button type="button" class="lr-go" data-k="ok" data-key="1">Go on</button>`); await click(String); if (tok === U.token) U.hidePanel(); };

  U.ending = (S, E, news, book, next) => {
    const A = ACTS[act(S)], words = E.by?.[S.truth.secret] || E.text, before = (S.acts || []).slice(0, act(S)).map(k => ENDINGS[k]?.title).filter(Boolean);
    const ok = S.rolls.filter(r => r[3]).length, left = here(S).length, groups = LAND_NAMES.map((t, n) => [t, S.tale.filter((_, i) => Math.floor((S.when?.[i] ?? 0) / PER_LAND) === n)]).filter(g => g[1].length && A.lands.includes(LAND_NAMES.indexOf(g[0]))), n = Object.keys(book.endings).length, all = Object.keys(ENDINGS).length;
    const fate = p => `<span class="${p.gone ? 'gone' : ''}">${face(p.id, 64, p.gone ? -1 : 1)}<b>${esc(name(p.id))}</b><em>${p.gone === 'dead' ? 'Died on the road' : p.gone ? 'Went their own way' : p.goal ? 'Found what they came for' : 'Made it'}</em></span>`;
    const fresh = [news.fresh ? `<span class="lr-fx pos">${icon('book', 20)}New ending, ${n} of ${all}</span>` : '', ...news.found.map(id => `<span class="lr-fx pos">${face(id, 26, 1)}${esc(name(id))} can set out with you now</span>`)].join('');
    full('lr-end', `<div class="lr-endb"><p class="lr-actn">${S.flags.end === 'lost' ? 'The end' : next ? `The end of ${A.name}` : 'The end of the road'}</p><h1>${esc(E.title)}</h1><p class="lr-out">${esc(words)}</p>${before.length ? `<p class="lr-dim">Before that: ${before.map(esc).join(', then ')}.</p>` : ''}${fresh ? `<div class="lr-fxs">${fresh}</div>` : ''}<div class="lr-fates">${S.party.map(fate).join('')}</div><h3>What they will say about it</h3>${groups.map(([t, l]) => `<section class="lr-saga"><h4>${t}</h4><ul>${l.map(q => `<li>${esc(q)}</li>`).join('')}</ul></section>`).join('')}<p class="lr-dim">${fmt(S.rolls.length)} risks taken, ${fmt(ok)} came off. ${left ? `${count(left).replace(/^./, c => c.toUpperCase())} of ${count(S.party.length)} came all the way.` : 'Nobody came all the way.'} ${act(S) ? 'What you did at the mountain decided who came back to help, and everyone you stopped for on the road can turn up again.' : 'There are four different things the mountain can be. This time it was one of them.'}</p></div><footer><button type="button" class="lr-sec" data-act="title">${next ? 'Rest here' : 'Title'}</button><button type="button" class="lr-sec" data-copy>Copy the story</button>${next ? `<button type="button" class="lr-go" data-act="onward">Go on to ${ACTS[act(next)].name}<small>${ACTS[act(next)].title}</small></button>` : '<button type="button" class="lr-go" data-act="again">Another journey</button>'}</footer>`);
    const text = `THE LONG ROAD, ${A.name}: ${E.title}\n\n${groups.map(([t, l]) => `${t}\n${l.map(q => `- ${q}`).join('\n')}`).join('\n\n')}\n\n${words}`, b = screen.querySelector('[data-copy]');
    b.onclick = async () => { let done = false; try { await navigator.clipboard.writeText(text); done = true; } catch { const a = document.createElement('textarea'); a.value = text; a.className = 'lr-off'; document.body.append(a); a.select(); try { done = document.execCommand('copy'); } catch { done = false; } a.remove(); } b.textContent = done ? 'Copied' : 'Could not copy'; };
  };
}
