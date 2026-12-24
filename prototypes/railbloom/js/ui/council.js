// The council: seven advisors, each reading their own numbers for YOUR towns and saying, with numbers and places, what
// is wrong and what would fix it. Moods: calm / worried / alarmed. A tip with a place flies the camera there. When an
// advisor becomes alarmed about something new, a small bubble by the council button says so once (lessons 42).
import { icon } from './icons.js';
import { fmt, pct } from '../../../../shared/format.js';
import { money, short } from './hud.js';
import { nextReach, burntLastYear } from '../sim/growth.js';
import { BST } from '../sim/consts.js';
import { SERVICE_REACH } from '../sim/utilities.js';
import { planFor, headline, moveText, doMove } from './ageplan.js';
import { fireText } from './short.js';
import { fireRadius } from '../sim/maps.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const MOODS = ['Calm', 'Worried', 'Alarmed'];

/** Every advisor's view of the player's towns now → { id: { mood, head, tips: [{ text, at?, view?, tool? }] } } */
export function advise(app) {
  const M = app.mirror, D = app.D, T = app.T, me = app.pid;
  const towns = M.towns.filter(t => t.owner === me || M.options.sharedMoney);
  const blds = Object.values(M.buildings);
  const mine = b => towns.some(t => t.id === b.town);
  const out = {};
  const big = towns.slice().sort((a, b) => b.pop - a.pop)[0];
  const at = t => t ? [t.hall[0], t.hall[1]] : null;
  const ageOk = id => (D.byId[id].age || 0) <= M.age && (!D.byId[id].maxAge || M.age <= D.byId[id].maxAge);

  // ---- Rosa: power + water
  {
    const tips = []; let mood = 0, head = 'Power and water are fine.';
    if (!towns.length) head = 'Found a town and I will keep its lights on.';
    for (const kind of ['power', 'water']) {
      const grids = (M.grids || []).filter(G => G.towns.some(t => towns.some(x => x.id === t)));
      for (const G of grids) {
        const g = G[kind], r = g.supply ? g.use / g.supply : (g.use > 2 ? 9 : 0);
        const names = G.towns.map(t => M.towns[t]?.name).filter(Boolean).join(' + ');
        if (!g.supply && g.use > 2) { mood = 2; head = `No ${kind} reaches ${names || 'part of town'}. A ${kind === 'power' ? 'plant' : 'tower or pump'} has to stand within ${SERVICE_REACH} tiles of its streets.`; tips.push({ text: kind === 'power' ? `Wind Turbines ${money(D.byId.power_wind.cost)}, a Coal Plant ${money(D.byId.power_coal.cost)} — set one beside a street.` : `A Water Tower (${money(D.byId.water_tower.cost)}) beside a street is enough to start.`, at: at(M.towns[G.towns[0]]), view: kind, tool: { kind: 'place', id: kind === 'power' ? 'power_wind' : 'water_tower' } }); continue; }
        if (r > 1) { mood = 2; head = `${kind === 'power' ? 'Brownouts' : 'Dry taps'} in ${names}: ${kind === 'power' ? 'use' : 'demand'} is ${pct(Math.min(9.99, r))} of what we make.`; }
        else if (r >= 0.85 && mood < 2) { mood = Math.max(mood, 1); head = `${names} uses ${pct(r)} of its ${kind}. Over 100 %, buildings go without.`; }
        if (r >= 0.85) {
          const t = M.towns[G.towns[0]];
          if (kind === 'power') {
            const opts = ['power_wind', 'power_gas', 'power_coal', 'power_solar', 'power_hydro', 'power_fusion'].filter(ageOk).map(id => D.byId[id]).sort((a, b) => b.power / b.cost - a.power / a.cost).slice(0, 2);
            for (const o of opts) tips.push({ text: `${o.name}: ${money(o.cost)} for ${fmt(o.power)} MW.`, at: at(t), tool: { kind: 'place', id: o.id } });
          } else if (ageOk('water_works') && g.use > D.byId.water_pump.water * 3) tips.push({ text: `A Water Works on a shore gives ${fmt(D.byId.water_works.water)} kL a day for ${money(D.byId.water_works.cost)} — one for ${fmt(Math.round(D.byId.water_works.water / 0.06 / 1000) * 1000)} people; a Water Pump ${fmt(D.byId.water_pump.water)} kL for ${money(D.byId.water_pump.cost)}.`, at: at(t), view: 'water', tool: { kind: 'place', id: 'water_works' } });
          else tips.push({ text: `A Water Pump on a shore gives ${fmt(D.byId.water_pump.water)} kL a day for ${money(D.byId.water_pump.cost)}; a Water Tower ${fmt(D.byId.water_tower.water)}.`, at: at(t), tool: { kind: 'place', id: 'water_pump' } });
          const spare = (M.grids || []).find(H => H !== G && H[kind].supply > H[kind].use * 1.3);
          if (spare) { const s = M.towns[spare.towns[0]]; if (s) tips.push({ text: `${s.name} has ${fmt(Math.round(spare[kind].supply - spare[kind].use))} spare. Link the towns by road or rail and the grids join.`, at: at(s) }); }
        }
      }
    }
    if (towns.length && !blds.some(b => mine(b) && D.byId[b.kind]?.power)) { mood = 2; head = 'Nothing grows without power. Build a plant and join it to your zones by road.'; tips.push({ text: `Wind Turbines are cheap (${money(D.byId.power_wind.cost)}); a Coal Plant makes ${fmt(D.byId.power_coal.power)} MW but dirties the air.`, at: at(big), tool: { kind: 'place', id: 'power_coal' } }); }
    out.rosa = { mood, head, tips };
  }
  // ---- Teo: rail + links
  {
    const tips = []; let mood = 0, head = 'Trains and roads are moving.';
    const unlinked = towns.filter(t => !t.links?.length);
    if (towns.length >= 2 && unlinked.length) { mood = 1; head = `${unlinked.map(t => t.name).join(', ')} ${unlinked.length > 1 ? 'are' : 'is'} cut off. A link raises both towns' Reach.`; }
    for (const t of towns) {
      // the neighbour that would add the most Reach by rail
      let best = null;
      for (const o of M.towns) { if (o.id === t.id || t.links?.some(l => l.town === o.id && l.q >= T.linkRail)) continue; const gain = o.pop * T.linkRail - (t.links?.find(l => l.town === o.id)?.q || 0) * o.pop; if (!best || gain > best.gain) best = { o, gain }; }
      if (best && best.gain > 300) tips.push({ text: `Rail from ${t.name} to ${best.o.name}: about +${short(best.gain)} Reach for ${t.name}${nextReach(M, t) && t.reach + best.gain >= nextReach(M, t).at ? ` — enough for ${nextReach(M, t).name}` : ''}.`, at: at(best.o), tool: { kind: 'rail' } });
    }
    let worst = -1, wv = 0;
    for (let i = 0; i < M.maps.traffic.length; i++) if (M.road[i] && M.maps.traffic[i] > wv) { wv = M.maps.traffic[i]; worst = i; }
    if (wv > 190) { mood = Math.max(mood, wv > 235 ? 2 : 1); if (mood === 2 || !unlinked.length) head = `Traffic is at ${pct(wv / 128)} of capacity on the worst road. Buses, trams or a station nearby would take cars off it.`; tips.push({ text: 'See the jam', at: [worst % 256 + 0.5, Math.floor(worst / 256) + 0.5], view: 'traffic' }); }
    if (towns.length === 1 && big?.pop > 1500) tips.push({ text: 'A second town on cheap land, linked by rail, is the fastest way to grow both.', tool: { kind: 'buy' } });
    out.teo = { mood, head, tips };
  }
  // ---- Harold: money
  {
    const tips = []; const b = M.budget?.[me] || {}, cash = M.money(me), net = b.net ?? null;
    let mood = 0, head = net == null ? `We have ${money(cash)}. The first payday tells us more.` : `${money(cash)} in the bank, ${net >= 0 ? '+' : '−'}${money(Math.abs(net))} a month.`;
    if (net != null && net < 0) { const months = Math.floor(cash / -net); mood = months < 12 ? 2 : 1; head = `We lose ${money(-net)} a month — ${months < 120 ? `${months} months of money left` : 'slowly'}.`; tips.push({ text: 'Raise taxes a point or two (Town → Taxes), or close what costs more than it gives.' }); }
    if (cash < 0) { mood = 2; head = `We are ${money(cash)} in debt. Nothing can be built until it is paid.`; }
    for (const t of towns) if (Math.max(t.tax.r, t.tax.c, t.tax.i) >= 13) tips.push({ text: `${t.name}'s taxes are high (${Math.max(t.tax.r, t.tax.c, t.tax.i)} %): growth slows above 9 %.`, at: at(t) });
    const up = towns.reduce((s, t) => s + (t.month?.upkeep || 0), 0);
    if (up > 0) tips.push({ text: `Buildings cost ${money(up)} a month to run; roads ${money(b.roads || 0)}.` });
    // R10: what the towns' everyday services cost, and why the sum moves (size and age)
    if (b.services > 0) {
      const dear = towns.slice().sort((x, y) => (y.month?.services || 0) - (x.month?.services || 0))[0], nextAge = D.ages[M.age + 1];
      tips.push({ text: `City services — street lights, bins, police — cost ${money(b.services)} a month, ${pct(b.services / Math.max(1, b.income))} of our taxes${dear?.month?.services ? ` (${dear.name}: ${money(dear.month.services)})` : ''}. A town's first ${fmt(T.servicesFreePop)} people cost nothing; a bigger city costs more a head${nextAge ? `, and the ${nextAge.name} will cost more again` : ''}.`, at: at(dear) });
    }
    out.harold = { mood, head, tips };
  }
  // ---- June: fire + health (from what people post, and fires burning now)
  {
    const tips = []; let mood = 0, head = 'No fires, and people can see a doctor.';
    const burning = blds.filter(b => mine(b) && b.s === BST.FIRE);
    const posts = (M.feed || []).filter(p => !p.fixed && p.kind === 'complaint' && towns.some(t => t.id === p.town));
    if (burning.length) { mood = 2; head = `${burning.length} building${burning.length > 1 ? 's are' : ' is'} on fire right now.`; for (const b of burning.slice(0, 2)) tips.push({ text: 'Go to the fire (the rescue helicopter can help: Drive).', at: [b.x + b.w / 2, b.z + b.d / 2] }); }
    for (const p of posts.filter(p => p.topic === 'fire' || p.topic === 'health').slice(0, 3)) { mood = Math.max(mood, 1); if (!burning.length) head = p.topic === 'fire' ? 'Part of town has no fire station near.' : 'Part of town has no clinic near.'; tips.push({ text: `${p.topic === 'fire' ? 'Fire Station' : 'Clinic'} near ${M.towns[p.town]?.name}: ${money(D.byId[p.topic === 'fire' ? 'fire' : 'clinic'].cost)}.`, at: [p.x, p.z], view: p.topic, tool: { kind: 'place', id: p.topic === 'fire' ? 'fire' : 'clinic' } }); }
    // (R9) the year's losses, town by town — the count the fire toasts used to shout one at a time
    const lost = towns.map(t => [t, burntLastYear(M, t)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]);
    if (lost.length) {
      const [t, n] = lost[0];
      if (n >= 3) { mood = Math.max(mood, 1); if (!burning.length) head = `${t.name} lost ${fmt(n)} buildings to fire in the last year — too far from a fire station.`; }
      for (const [o, k] of lost.slice(0, 3)) { if (fireText(o, D, k)) continue; tips.push({ text: `${o.name}: ${fmt(k)} building${k > 1 ? 's' : ''} burnt down in the last year. See where no station reaches, then add a Fire Station (${money(D.byId.fire.cost)}).`, at: at(o), view: 'fire' }); }
    }
    // R10: every town that has outgrown its stations, with the numbers and the spot where one more does the most
    const gaps = towns.filter(t => t.fire && t.fire.all >= 20 && t.fire.open > t.fire.all * 0.1).sort((a, b) => b.fire.open - a.fire.open);
    for (const o of gaps.slice(0, 3)) {
      const ft = fireText(o, D, burntLastYear(M, o)); if (!ft) continue;
      if (o.fire.open > o.fire.all * 0.25) { mood = Math.max(mood, 1); if (!burning.length && o === gaps[0]) head = `${o.name} has outgrown its fire stations: ${pct(o.fire.open / o.fire.all)} of it is out of reach.`; }
      tips.push({ text: ft.text + '.', at: ft.at || at(o), view: 'fire', tool: { kind: 'place', id: ft.best.id } });
    }
    if (towns.length && M.age > 0 && T.fireReachPerAge > 0) tips.push({ text: `In the ${D.ages[M.age].name} a Fire Station reaches ${fmt(Math.round(fireRadius(M, D.byId.fire) * 16))} m${ageOk('fire_hq') ? `, a Fire Headquarters ${fmt(Math.round(fireRadius(M, D.byId.fire_hq) * 16))} m` : ''} — farther in each age.` });
    out.june = { mood, head, tips };
  }
  // ---- Mei: planning
  {
    const tips = []; let mood = 0, head = 'Build what the demand bars ask for.';
    const t = big;
    if (t) {
      const d = t.demand, top = Object.entries({ Homes: d.r, 'Shops and offices': d.c, Industry: d.i }).sort((a, b) => b[1] - a[1])[0];
      head = top[1] > 0.15 ? `${t.name} wants ${top[0].toLowerCase()} most (+${fmt(top[1] * 100, { decimals: 0 })}).` : `Demand in ${t.name} is quiet — raise Reach to draw more people.`;
      const nx = nextReach(M, t);
      if (nx) tips.push({ text: `${nx.name} open at Reach ${fmt(nx.at)} (now ${fmt(t.reach)}). Links to other towns raise it fastest.`, at: at(t) });
      const empty = blds.filter(b => mine(b) && b.s === BST.ABANDONED);
      if (empty.length > 2) { mood = 1; tips.push({ text: `${empty.length} buildings stand empty — check power, water and demand there.`, at: [empty[0].x, empty[0].z] }); }
      if (d.r < -0.3 && d.c < 0 && d.i < 0) { mood = Math.max(mood, 1); head = `Nobody wants to move to ${t.name}: taxes, jobs or services are off.`; }
    }
    out.mei = { mood, head, tips };
  }
  // ---- Arjun: science + ages
  {
    const tips = []; let mood = 0;
    // R8: Arjun reads the road to the next age (js/sim/ageplan.js) — his best three moves, each with its numbers
    const P = planFor(app);
    let head = 'We have reached the Neon Age.';
    if (P) {
      head = towns.length ? headline(app, P) : `The ${P.next.name} arrives in ${P.next.year}, or sooner with research. Found a town first.`;
      for (const m of P.moves.slice(0, 3)) { const t = moveText(app, P, m); tips.push({ text: `${t.title}: ${t.sub}. ${t.locked || t.gain}`.replace(/\. $/, '.'), at: m.at, move: m }); }
    }
    out.arjun = { mood, head, tips };
  }
  // ---- Kip: parks + air
  {
    const tips = []; let mood = 0, head = 'The air is clean and there is green to walk in.';
    const posts = (M.feed || []).filter(p => !p.fixed && p.kind === 'complaint' && towns.some(t => t.id === p.town) && (p.topic === 'pollution' || p.topic === 'park' || p.topic === 'noise'));
    for (const p of posts.slice(0, 3)) { mood = Math.max(mood, p.topic === 'pollution' ? 2 : 1); head = p.topic === 'pollution' ? 'Smoke over homes — people breathe it every day.' : p.topic === 'noise' ? 'Homes beside loud roads and rails sleep badly.' : 'Some streets have no park near.'; tips.push({ text: p.topic === 'park' ? `A Park (${money(D.byId.park.cost)}) cleans the air and lifts land value.` : 'Move homes away from industry, or plant parks between them.', at: [p.x, p.z], view: p.topic === 'park' ? 'park' : p.topic === 'noise' ? 'noise' : 'pol', tool: p.topic === 'park' ? { kind: 'place', id: 'park' } : null }); }
    const coal = blds.filter(b => mine(b) && b.kind === 'power_coal').length;
    if (coal && M.age >= 1) tips.push({ text: `Solar Farms are open now — the ${coal} coal plant${coal > 1 ? 's' : ''} could retire.`, tool: { kind: 'place', id: 'power_solar' } });
    out.kip = { mood, head, tips };
  }
  return out;
}

export function createCouncil(app) {
  const list = app.advisors.list;
  let last = {}, seen = {}, bubbleTimer = 0;
  // R9: a bubble is for a NEW alarm. The same alarm with a new number ("demand is 133 %", then 142 %) or a fire count
  // that changed made a bubble every month — 141 in an eleven minute watch at ×4. One alarm speaks once, and again
  // after AGAIN days if it still stands (the badge on the council button and the guide line carry it meanwhile).
  const said = {}, AGAIN = 1080;
  const alarmKey = (a, v) => a.id + ':' + v.head.replace(/\d[\d.,]*\s?%?/g, '#').replace(/buildings are/, 'building is');
  const portrait = (a, size = 56) => `<span class="rb-face" style="--c:${a.color};width:${size}px;height:${size}px">${app.advisors.portraits ? `<img src="art/advisors/${a.id}.webp" alt="">` : ''}${icon(a.icon, Math.round(size * 0.42))}</span>`;

  function open(focus = null) {
    let cur = focus;
    const w = app.windows.open({ id: 'council', title: 'Council', size: 'narrow', render(body) {
      const A = last;
      if (cur) {
        const a = list.find(x => x.id === cur), v = A[cur] || { mood: 0, head: '', tips: [] };
        return `<button class="rb-btn rb-small" data-back>${icon('chevron-left', 16)}All advisors</button>
          <div class="rb-adv-big">${portrait(a, 84)}<div><b>${esc(a.name)}</b><small>${esc(a.role)}</small><span class="rb-mood m${v.mood}">${MOODS[v.mood]}</span></div></div>
          <p class="rb-adv-say">“${esc(v.head)}”</p>
          ${v.tips.length ? `<div class="rb-list">${v.tips.map((t, i) => `<button class="rb-li rb-btn" data-tip="${i}" style="justify-content:flex-start;text-align:left">${icon(t.at ? 'map-pin' : t.tool || t.move ? 'construction' : 'info', 18)}<span class="rb-grow">${esc(t.text)}</span>${t.at || t.tool || t.move ? icon('chevron-right', 16) : ''}</button>`).join('')}</div>` : ''}`;
      }
      return `<div class="rb-list">${list.map(a => { const v = A[a.id] || { mood: 0, head: '' }; return `<button class="rb-li rb-btn rb-adv" data-adv="${a.id}">${portrait(a)}<span class="rb-grow"><b>${esc(a.name)}</b><small>${esc(a.role)}</small><span class="rb-adv-line">${esc(v.head)}</span></span><span class="rb-mood m${v.mood}">${MOODS[v.mood]}</span></button>`; }).join('')}</div>`;
    } });
    for (const a of list) seen[a.id] = last[a.id]?.head;
    app.hud.badge('council', 0);
    w.el.addEventListener('click', (e) => {
      const ad = e.target.closest('[data-adv]'); if (ad) { cur = ad.dataset.adv; w.render(); return; }
      if (e.target.closest('[data-back]')) { cur = null; w.render(); return; }
      const tp = e.target.closest('[data-tip]');
      if (tp) {
        const t = last[cur].tips[+tp.dataset.tip];
        w.close();
        if (t.move) { doMove(app, t.move); return; }
        if (t.view) app.setView(t.view);
        if (t.at) app.view.flyTo(t.at[0], t.at[1], 50);
        if (t.tool?.kind === 'place') { app.hud.setGroup(['power', 'water'].includes(D.byId[t.tool.id]?.group) ? 'utility' : 'services'); app.tools.set(t.tool); app.hud.opts(); }
        else if (t.tool?.kind === 'rail') app.hud.setGroup('rail');
        else if (t.tool?.kind === 'buy') app.hud.setGroup('land');
      }
    });
    return w;
  }

  /** Recompute (monthly or on demand): badge for alarmed advisors with something new; a bubble once for a new alarm. */
  function update() {
    const next = advise(app);
    let fresh = 0, bubble = null;
    for (const a of list) {
      const v = next[a.id];
      if (v.mood >= 1 && v.head !== seen[a.id]) fresh++;
      const key = alarmKey(a, v), day = app.mirror.day;
      if (v.mood === 2 && last[a.id]?.head !== v.head && !bubble && !(said[key] != null && day >= said[key] && day - said[key] < AGAIN)) bubble = { a, v, key };
    }
    last = next;
    app.hud.badge('council', fresh);
    if (bubble && app.mode === 'play' && !app.windows.count() && !app.drive?.active) { said[bubble.key] = app.mirror.day; say(bubble.a, bubble.v.head); }      // (R7: not over the driving screen)
    const w = app.windows.find('council'); if (w) w.render();
  }
  function say(a, text) {
    document.querySelector('.rb-bubble')?.remove();
    const el = document.createElement('button');
    el.className = 'rb-bubble';
    el.innerHTML = `${portrait(a, 40)}<span><b>${esc(a.name)}</b>${esc(text)}</span>`;
    const side = document.querySelector('[data-side]')?.getBoundingClientRect();
    // beside the council button — and on a phone under the row of pills, never over it (R7)
    const sub = document.querySelector('[data-sub]')?.getBoundingClientRect();
    if (side) { el.style.top = `${Math.round(sub && innerWidth < 600 ? Math.max(side.top, sub.bottom + 6) : side.top)}px`; el.style.right = `${Math.round(innerWidth - side.left + 8)}px`; }
    el.onclick = () => { el.remove(); app.hud.layout(); open(a.id); };
    document.body.append(el);
    el.dataset.top = el.style.top;
    app.hud.layout();                 // (the Land view's key makes room, then place() below puts the bubble under it)
    clearTimeout(bubbleTimer); bubbleTimer = setTimeout(() => { el.remove(); app.hud.layout(); }, 7000);
  }
  // R9 / R10: on a narrow screen the Land view's map key (open, or folded to its button) sits where the bubble goes.
  // The bubble goes under it — also when the key opens AFTER the bubble (R10: the bubble lay over the key's heading and
  // its ✕). hud.js layout() has already made the key leave room (on a short phone it folds to its heading meanwhile).
  function place() {
    const el = document.querySelector('.rb-bubble'); if (!el) return;
    el.style.top = el.dataset.top || el.style.top;
    const key = document.querySelector('[data-key]:not([hidden])')?.getBoundingClientRect(), me = el.getBoundingClientRect();
    if (key && key.height && me.left < key.right && me.right > key.left && me.top < key.bottom && me.bottom > key.top) el.style.top = `${Math.round(key.bottom + 6)}px`;
  }
  return { open, update, say, place, get last() { return last; } };
}
