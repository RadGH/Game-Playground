// Farhaul — the town windows (H10): a town's board (its tier, the next list in one line with counts and a row per good,
// hand in from your bag or from a vehicle of yours parked by the board, the building sites going up with their stage,
// what the tier opens, the weekly ask, what stands in town) and a service's window (a shop: Buy / Sell tabs with prices,
// the discount, today's stock; vehicle sales; the clinic; what a service will do in a coming update). Plus the banner a
// town shows when a tier is reached and a service opens. Every number on screen is the sim's (js/sim/towns.js).
//
//   const ui = createTownUI(app)     ui.board(townId) · ui.service(townId, serviceId) · ui.refresh() · ui.banner(title, sub)
//                                    ui.onEvent(e, view) (the sim's town events → banners and toasts) · ui.current
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { itemOf, displayName } from '../sim/items.js';
import { reasonText } from '../sim/text.js';
import { count } from '../sim/bag.js';
import { itemIcon } from './icons.js';
import { kindOf, vehicleStats } from '../sim/vehicles.js';
import { ask } from '../../../../shared/dialog.js';
import { nodeOf, spentOf, respecFree } from '../sim/levels.js';
import { townDef, tierDef, listFor, handInPlan, buyUnit, buyTotal, sellUnit, sellTotal, stockLeft, marketOf, discountOf, servicesOpen, serviceDef, topTier } from '../sim/towns.js';

const STAGE = ['Waiting for a crew', 'Staked plot', 'Foundation', 'Frame and scaffold', 'Walls', 'Finished'];
const pct = v => `${fmt(Math.round(v * 100))} %`;
const mins = ms => { const m = Math.max(0, Math.ceil(ms / 60000)); return m < 60 ? `${fmt(m)} min` : `${fmt(Math.floor(m / 60))} h ${fmt(m % 60)} min`; };

export function createTownUI(app) {
  const { windows, data, link, toast } = app;
  let win = null, cur = null, tick = 0;
  const view = () => link.view;
  const me = () => link.view?.me;
  const now = () => link.clock.now();
  const T = id => view()?.towns?.[id];
  const tune = k => app.tune(k);
  const name = id => app.towns?.name(id) || 'Town';
  const gname = (g, n) => esc(displayName(data, g, n));
  const send = async (type, fields) => {
    const W = app.world.ctl.walker;
    await link.send('move', { at: [W.x, W.y, W.z] });           // (the sim checks reach from where you stand right now)
    const ev = await link.send(type, fields);
    const r = ev.find(e => e.type === 'refused');
    if (r) toast(r.reason === 'noCredits' ? `Needs ${fmt(r.need)} credits (you have ${fmt(r.have)}).` : r.reason === 'noStock' ? `Only ${fmt(r.left)} left today.` : reasonText(r.reason), 'warn');
    return ev;
  };
  /** A site's label: the service it houses, else a home. */
  const siteLabel = (kind, lot) => {
    const s = Object.values(data.towns.services).find(S => S.lot === lot && townDef(data, kind).tiers.some(t => (t.services || []).some(x => data.towns.services[x] === S)));
    return s ? s.name : /^home|^block|^tower/.test(lot) ? (lot.startsWith('tower') ? 'Tower' : lot === 'block' ? 'Three-storey block' : 'Home') : lot === 'clinic' ? 'Clinic' : 'Building';
  };
  const discountLine = (t, svc = null) => {
    const d = discountOf(data, t, svc, now()), base = tierDef(data, t.kind, t.tier)?.discount || 0;
    if (!d) return 'No discount yet';
    return d > base + 1e-9 ? `${pct(d)} off here (${pct(base)} + this week's ${pct(d - base)})` : `${pct(d)} off in town`;
  };

  // ------------------------------------------------------------------ the board
  function boardBody(body, id) {
    const t = T(id), p = me(); if (!t || !p) { body.innerHTML = '<p>This town is not here.</p>'; return; }
    const K = townDef(data, t.kind), def = tierDef(data, t.kind, t.tier), next = tierDef(data, t.kind, t.tier + 1);
    const need = !t.build ? listFor(data, t.kind, t.tier + 1) : null;
    const place = view().world.places?.[id];
    const mine = Object.values(view().vehicles || {}).filter(v => v.owner === p.id && place && Math.hypot(v.at[0] - place.board[0], v.at[2] - place.board[2]) <= tune('town.vehicleReach'));
    const parts = [];
    parts.push(`<p class="fa-board-tier">Tier ${fmt(t.tier)} of ${fmt(topTier(data, t.kind))} · ${esc(def?.name || '')}</p>
      <p class="fa-dim">${esc(discountLine(t))}${K.specialty ? ` · ${esc(K.specialty.about)}` : ''}</p>`);
    if (t.build) {
      const B = t.build, stageMs = tune('town.stageSeconds') * 1000, atOnce = Math.max(1, Math.floor(tune('town.sitesAtOnce')));
      // when each site will finish (the queue starts as crews come free) → the tier's finish
      let crews = [...Object.values(B.sites).filter(s => !s.done).map(s => s.startedAt + 4 * stageMs)];
      while (crews.length < atOnce) crews.push(now());
      crews.sort((a, b) => a - b);
      for (let k = 0; k < B.queue.length; k++) { const s = crews.shift(); crews.push(s + 4 * stageMs); crews.sort((a, b) => a - b); }
      const finish = Math.max(...crews);
      parts.push(`<h3>Building: tier ${fmt(B.tier)} · ${esc(next?.name || '')} <span class="fa-dim">ready in about ${mins(finish - now())}</span></h3>
        <ul class="fa-sites">${[...Object.entries(B.sites), ...B.queue.map(l => [l, null])].map(([lot, s]) => {
          const share = s ? (s.done ? 1 : Math.min(1, Math.max(0, (now() - s.startedAt) / (4 * stageMs)))) : 0;
          return `<li class="${s?.done ? 'done' : s ? 'on' : 'wait'}"><b>${esc(siteLabel(t.kind, lot))}</b><span>${esc(STAGE[s ? s.stage : 0])}${s && !s.done ? ` · stage ${fmt(s.stage)} of 5` : ''}</span><i class="fa-bar"><i style="width:${Math.round(share * 100)}%"></i></i></li>`;
        }).join('')}</ul>
        <p class="fa-dim">Up to ${fmt(atOnce)} buildings go up at once, a stage every ${fmt(tune('town.stageSeconds'))} s. The next list opens when the last one is finished.</p>`);
    } else if (need) {
      const bagPlan = handInPlan(data, t, p.bag);
      const takes = plan => Object.values(plan.list).reduce((a, b) => a + b, 0) + Object.values(plan.ask).reduce((a, b) => a + b, 0);
      parts.push(`<h3>Next: tier ${fmt(t.tier + 1)} · ${esc(next.name)}</h3>
        <p class="fa-board-ask">${Object.entries(need).map(([g, n]) => `${gname(g, n)} ${fmt(t.given[g] || 0)} / ${fmt(n)}`).join(' · ')}</p>
        <ul class="fa-board-list">${Object.entries(need).map(([g, n]) => {
          const got = t.given[g] || 0, carry = count(p.bag, g), inV = mine.reduce((s, v) => s + count(view().containers[v.id]?.slots || [], g), 0);
          return `<li>${itemIcon(g, itemOf(data, g)?.kind)}<span><b>${gname(g, n)}</b> ${fmt(got)} / ${fmt(n)}</span><i class="fa-bar"><i style="width:${Math.round(Math.min(1, got / n) * 100)}%"></i></i><span class="fa-dim">you carry ${fmt(carry)}${mine.length ? ` · vehicle ${fmt(inV)}` : ''}</span></li>`;
        }).join('')}</ul>
        <div class="fa-row fa-handin">
          <button type="button" class="uk-btn ${takes(bagPlan) ? 'uk-primary' : ''}" data-give="bag" data-primary ${takes(bagPlan) ? '' : 'disabled'}>Hand in from your bag${takes(bagPlan) ? `: ${fmt(takes(bagPlan))}` : ''}</button>
          ${mine.map(v => { const pl = handInPlan(data, t, view().containers[v.id]?.slots || []), k = takes(pl); return `<button type="button" class="uk-btn ${k ? 'uk-primary' : ''}" data-give="${esc(v.id)}" ${k ? '' : 'disabled'}>Hand in from ${esc(v.name)}${k ? `: ${fmt(k)}` : ''}</button>`; }).join('')}
        </div>
        ${!mine.length ? `<p class="fa-dim">Park a vehicle within ${fmt(tune('town.vehicleReach'))} m of this board to hand in its cargo too.</p>` : ''}
        <h3>When it is done</h3><ul class="fa-board-opens">${[...(next.sites || []).filter((l, i, a) => a.indexOf(l) === i).map(l => siteLabel(t.kind, l)).filter((l, i, a) => l !== 'Home' || a.indexOf(l) === i).map(s => `New: ${s}${s === 'Home' ? 's' : ''}`), ...(next.opens || [])].map(s => `<li>${esc(s)}</li>`).join('')}</ul>`);
    } else parts.push(`<p>${esc(name(id))} has grown as far as it can.</p>`);
    // the weekly ask (the Landing)
    if (t.ask) {
      const A = t.ask, weekMs = tune('town.dayMinutes') * 60000 * Math.max(1, Math.floor(tune('town.weekDays'))), ends = (A.week + 1) * weekMs - now();
      parts.push(`<h3>Weekly ask <span class="fa-dim">${A.met ? 'met' : `ends in ${mins(ends)}`}</span></h3>
        <p class="fa-board-ask fa-ask">${Object.entries(A.needs).map(([g, n]) => `${gname(g, n)} ${fmt(A.given[g] || 0)} / ${fmt(n)}`).join(' · ')}</p>
        <p class="fa-dim">${A.met ? `Met: ${pct(tune('town.askDiscount'))} more off in town next week.` : `Bonus: ${fmt(A.bonus)} credits and ${pct(tune('town.askDiscount'))} more off next week. Missing it costs nothing.`}${t.build ? '' : ' Goods go to the list first, then here.'}</p>
        ${t.build && !A.met ? `<div class="fa-row fa-handin"><button type="button" class="uk-btn uk-primary" data-give="bag">Hand in from your bag</button>${mine.map(v => `<button type="button" class="uk-btn" data-give="${esc(v.id)}">Hand in from ${esc(v.name)}</button>`).join('')}</div>` : ''}`);
    }
    // what stands in town
    const open = servicesOpen(data, t);
    if (open.length) parts.push(`<h3>In town</h3><ul class="fa-board-opens fa-in-town">${open.map(s => `<li><b>${esc(serviceDef(data, s).name)}</b> — ${esc(serviceDef(data, s).about)}</li>`).join('')}</ul>`);
    body.innerHTML = parts.join('');
    body.querySelectorAll('[data-give]').forEach(b => b.addEventListener('click', () => send('townDeliver', { town: id, from: b.dataset.give })));
  }

  // ------------------------------------------------------------------ a service
  function serviceBody(body, id, svc, tab) {
    const t = T(id), p = me(), S = serviceDef(data, svc);
    if (!t || !S) { body.innerHTML = '<p>That is not here.</p>'; return; }
    if (!servicesOpen(data, t).includes(svc)) {
      const at = townDef(data, t.kind).tiers.find(x => (x.services || []).includes(svc));
      body.innerHTML = `<p class="fa-sign fa-dim">Opens at tier ${fmt(at?.tier || 0)}${at ? ` · ${esc(at.name)}` : ''}</p><p>${esc(S.about)}</p>`;
      return;
    }
    const head = `<p class="fa-board-tier">You have ${fmt(p.credits || 0)} credits</p><p class="fa-dim">${esc(discountLine(t, svc))}</p>`;
    const M = marketOf(data, t, svc);
    if (tab === 'buy') {
      body.innerHTML = head + (M.sells.length ? `<div class="fa-recipes fa-shop">${M.sells.map(g => {
        const unit = buyUnit(data, t, svc, g, now()), left = stockLeft(data, t, svc, g, now()), kind = itemOf(data, g)?.kind;
        const max = Math.max(0, Math.min(left, Math.floor((p.credits || 0) / Math.max(0.01, unit)), kind === 'tool' ? 1 : 50));
        const btn = n => { const c = buyTotal(data, t, svc, g, n, now()), ok = n <= left && c <= (p.credits || 0); return `<button type="button" class="uk-btn uk-small ${ok ? 'uk-primary' : ''}" data-buy="${esc(g)}" data-n="${n}" ${ok ? '' : 'disabled'}>Buy ${fmt(n)}: ${fmt(c)} cr</button>`; };
        return `<div class="fa-recipe"><div class="fa-recipe-pic">${itemIcon(g, kind)}</div><div class="fa-recipe-t"><b>${gname(g, 1)}</b><span>${fmt(unit)} ${unit === 1 ? 'credit' : 'credits'} each</span><span class="fa-dim">${fmt(left)} left today · you have ${fmt(count(p.bag, g))}</span></div>
          <div class="fa-recipe-b">${btn(1)}${kind !== 'tool' ? btn(10) : ''}${max > 10 && kind !== 'tool' ? btn(max) : ''}</div></div>`;
      }).join('')}</div><p class="fa-dim">Stock comes back each day (${fmt(tune('town.dayMinutes'))} minutes of play).</p>` : '<p>Nothing for sale here.</p>');
    } else if (tab === 'sell') {
      const list = M.buys;
      body.innerHTML = head + (list.length ? `<div class="fa-recipes fa-shop">${list.map(g => {
        const unit = sellUnit(data, t, g), have = count(p.bag, g), base = data.towns.prices[g], kind = itemOf(data, g)?.kind;
        return `<div class="fa-recipe ${have ? '' : 'short'}"><div class="fa-recipe-pic">${itemIcon(g, kind)}</div><div class="fa-recipe-t"><b>${gname(g, 1)}</b><span>Pays ${fmt(unit)} ${unit === 1 ? 'credit' : 'credits'} each${unit > base + 1e-9 ? ` <em class="fa-good">+${pct(unit / base - 1)}</em>` : ''}</span><span class="fa-dim">you have ${fmt(have)}</span></div>
          <div class="fa-recipe-b"><button type="button" class="uk-btn uk-small" data-sell="${esc(g)}" data-n="1" ${have ? '' : 'disabled'}>Sell 1: ${fmt(sellTotal(data, t, g, 1))} cr</button>${have > 1 ? `<button type="button" class="uk-btn uk-small uk-primary" data-sell="${esc(g)}" data-n="${have}">Sell ${fmt(have)}: ${fmt(sellTotal(data, t, g, have))} cr</button>` : ''}</div></div>`;
      }).join('')}</div>` : '<p>Buys nothing.</p>');
    } else if (tab === 'scanner') {
      // H12: the scanner upgrades (js/ui/scanner.js)
      app.scanner.officeTab(body, id, svc, send);
    } else if (tab === 'respec') {
      // H11: change your blueprint choices (design §12.5: free once a game day, else respec.credits)
      const spent = spentOf(data, p), free = respecFree(data, p, now()), cost = free ? 0 : Math.round(tune('respec.credits'));
      const dayLeft = tune('town.dayMinutes') * 60000 - (now() % (tune('town.dayMinutes') * 60000));
      body.innerHTML = head + `<p>Level ${fmt(p.level || 1)} · ${fmt(p.points || 0)} ${p.points === 1 ? 'point' : 'points'} to spend · ${fmt(spent)} spent on ${fmt(p.blueprints.length)} ${p.blueprints.length === 1 ? 'blueprint' : 'blueprints'}</p>
        ${p.blueprints.length ? `<ul class="fa-board-opens">${p.blueprints.map(id => `<li>${esc(nodeOf(data, id)?.name || id)} <span class="fa-dim">${fmt(nodeOf(data, id)?.cost || 0)} ${nodeOf(data, id)?.cost === 1 ? 'point' : 'points'}</span></li>`).join('')}</ul>` : '<p class="fa-dim">You have not learned any blueprints with points yet.</p>'}
        <p class="fa-dim">Give every blueprint back and pick again: all ${fmt(spent)} points return. What you built stays standing and keeps working. ${free ? 'Free once a game day: today’s is still free.' : `Today’s free change is used: ${fmt(cost)} credits, or free again in ${mins(dayLeft)}.`}</p>
        <div class="fa-row"><button type="button" class="uk-btn ${p.blueprints.length && (p.credits || 0) >= cost ? 'uk-primary' : ''}" data-respec ${p.blueprints.length && (p.credits || 0) >= cost ? '' : 'disabled'}>Give back ${fmt(spent)} ${spent === 1 ? 'point' : 'points'}: ${cost ? `${fmt(cost)} credits` : 'free'}</button><button type="button" class="uk-btn" data-bp>Open Blueprints</button></div>${S.later ? `<p class="fa-dim">${esc(S.later)}</p>` : ''}`;
      body.querySelector('[data-respec]')?.addEventListener('click', async () => {
        if (!await ask({ title: 'Give back your blueprints?', text: `All ${spent} points come back to spend again${cost ? ` for ${cost} credits` : ' (free today)'}. Things you built stay.`, ok: 'Give them back' })) return;
        const ev = await send('respec', { town: id, service: svc });
        if (ev.some(e => e.type === 'respecced')) app.blueprints?.open();
      });
      body.querySelector('[data-bp]')?.addEventListener('click', () => app.blueprints?.open());
    } else if (tab === 'vehicles') {
      body.innerHTML = head + `<div class="fa-recipes">${S.vehicles.map(k => {
        const K = kindOf(data, k), st = vehicleStats(data, { kind: k, modules: [] }), afford = (p.credits || 0) >= K.buy.credits;
        return `<div class="fa-recipe fa-v-row"><div class="fa-recipe-t"><b>${esc(K.name)}</b><span>${esc(K.about)}</span>
          <span class="fa-dim">${fmt(st.topSpeed)} km/h · ${fmt(K.seats)} ${K.seats === 1 ? 'seat' : 'seats'} · ${fmt(K.cargo)} cargo slots · health ${fmt(K.health)} · ${K.fuel ? `${fmt(K.fuel.cans)} fuel cans, ${fmt(K.fuel.minutes)} min a can` : 'no fuel'}</span></div>
          <div class="fa-recipe-b"><button type="button" class="uk-btn uk-small ${afford ? 'uk-primary' : ''}" data-vbuy="${k}" ${afford ? '' : 'disabled'}>Buy: ${fmt(K.buy.credits)} credits</button>${afford ? '' : `<em class="fa-v-why">You have ${fmt(p.credits || 0)} credits</em>`}</div></div>`;
      }).join('')}</div><p class="fa-dim">A vehicle you buy waits on the garage pad by the town's gate.</p>`;
    } else {
      body.innerHTML = `<p>${esc(S.about)}</p>${S.wake ? `<p class="fa-sign ${p.bed ? 'fa-dim' : 'fa-good'}">${p.bed ? 'You have a bed: you wake there.' : 'You have no bed: after a fall you wake here.'}</p>` : ''}${S.later ? `<p class="fa-dim">${esc(S.later)}</p>` : ''}`;
    }
    body.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', async () => { const ev = await send('townBuy', { town: id, service: svc, item: b.dataset.buy, n: +b.dataset.n }); const x = ev.find(e => e.type === 'bought'); if (x) toast(`Bought ${fmt(x.n)} ${displayName(data, x.item, x.n)} for ${fmt(x.paid)} credits.`, 'info'); }));
    body.querySelectorAll('[data-sell]').forEach(b => b.addEventListener('click', async () => { const ev = await send('townSell', { town: id, service: svc, item: b.dataset.sell, n: +b.dataset.n }); const x = ev.find(e => e.type === 'sold'); if (x) toast(`Sold ${fmt(x.n)} ${displayName(data, x.item, x.n)} for ${fmt(x.got)} credits.`, 'info'); }));
    body.querySelectorAll('[data-vbuy]').forEach(b => b.addEventListener('click', async () => { const ev = await send('vehicleBuy', { kind: b.dataset.vbuy, service: svc }); if (ev.some(e => e.type === 'vehicleAdded')) toast(`Your ${kindOf(data, b.dataset.vbuy).name.toLowerCase()} is on the garage pad by the gate.`, 'info', 3500); }));
  }
  const tabsOf = (t, svc) => {
    const S = serviceDef(data, svc), out = [];
    if (t && servicesOpen(data, t).includes(svc)) {
      const M = marketOf(data, t, svc);
      if (S.respec) out.push({ id: 'respec', label: 'Blueprints' });
      if (S.scanner) out.push({ id: 'scanner', label: 'Scanner' });
      if (S.vehicles) out.push({ id: 'vehicles', label: 'Vehicles' });
      if (M.sells.length) out.push({ id: 'buy', label: 'Buy' });
      if (M.buys.length) out.push({ id: 'sell', label: 'Sell' });
    }
    return out.length > 1 ? out : null;
  };
  const firstTab = (t, svc) => { const S = serviceDef(data, svc), M = t ? marketOf(data, t, svc) : { sells: [], buys: [] }; return S.respec && t && servicesOpen(data, t).includes(svc) ? 'respec' : S.vehicles ? 'vehicles' : M.sells.length ? 'buy' : M.buys.length ? 'sell' : 'about'; };

  function open(kind, id, svc = null) {
    if (win?.open) win.close();
    cur = { kind, town: id, service: svc };
    const t = T(id);
    win = windows.open(kind === 'board'
      ? { id: 'town', title: `${name(id)} — town board`, cls: 'fa-station-win fa-town-win', size: 'narrow', render: body => boardBody(body, id), onClose: () => { win = null; cur = null; clearInterval(tick); } }
      : { id: 'town', title: `${name(id)} — ${serviceDef(data, svc).name}`, sub: serviceDef(data, svc).about, cls: 'fa-station-win fa-town-win', size: 'narrow', tabs: tabsOf(t, svc), tab: firstTab(t, svc),
        render: (body, tab) => serviceBody(body, id, svc, tab || firstTab(T(id), svc)), onClose: () => { win = null; cur = null; clearInterval(tick); } });
    clearInterval(tick);
    tick = setInterval(() => { if (win?.open && T(cur?.town)?.build) win.render(); }, 1000);
  }

  // ------------------------------------------------------------------ banners (a tier reached, a service open)
  let bannerEl = null, queue = [], showing = false;
  function banner(title, sub = '') {
    queue.push({ title, sub });
    if (!showing) next();
  }
  function next() {
    const b = queue.shift(); if (!b) { showing = false; bannerEl?.classList.remove('on'); return; }
    showing = true;
    if (!bannerEl) { bannerEl = document.createElement('div'); bannerEl.className = 'fa-banner'; bannerEl.setAttribute('role', 'status'); document.body.append(bannerEl); }
    bannerEl.innerHTML = `<b>${esc(b.title)}</b>${b.sub ? `<span>${esc(b.sub)}</span>` : ''}`;
    bannerEl.classList.add('on');
    setTimeout(() => { bannerEl.classList.remove('on'); setTimeout(next, 350); }, 4200);
  }
  function onEvent(e, batch = []) {
    // (the last site's own toast is not needed when the same moment reaches the tier: the banner says it)
    if (e.type === 'siteDone' && batch.some(x => x.type === 'tierDone' && x.town === e.town)) return;
    if (e.type === 'serviceOpened') { const S = serviceDef(data, e.service); banner(`${S.name} is open`, `${name(e.town)}: ${S.about}`); }
    else if (e.type === 'tierDone' && !e.granted) banner(`${name(e.town)} is now a ${tierDef(data, T(e.town)?.kind || 'landing', e.tier)?.name || 'bigger town'}`, `Tier ${fmt(e.tier)} reached`);
    else if (e.type === 'townBuilding') toast(`The list is full: ${fmt(e.sites.length)} buildings start going up at ${name(e.town)}.`, 'info', 4000);
    else if (e.type === 'siteDone') toast(`${name(e.town)}: the ${siteLabel(T(e.town)?.kind || 'landing', e.site).toLowerCase()} is finished.`, 'info', 2500);
    else if (e.type === 'askMet' && e.player === 'p1') toast(`Weekly ask met: +${fmt(e.bonus)} credits, ${pct(e.discount)} more off next week.`, 'info', 4000);
    else if (e.type === 'askNew') toast(`${name(e.town)} has a new weekly ask on its board.`, 'info', 3000);
    else if (e.type === 'delivered' && e.player === 'p1') { const n = [...Object.values(e.list), ...Object.values(e.ask)].reduce((a, b) => a + b, 0); toast(`Handed in ${fmt(n)} goods.`, 'info'); }
  }

  return {
    board: id => open('board', id),
    service: (id, svc) => open('service', id, svc),
    refresh() { if (win?.open) win.render(); },
    banner, onEvent,
    get isOpen() { return !!win?.open; },
    get current() { return cur; },
  };
}
