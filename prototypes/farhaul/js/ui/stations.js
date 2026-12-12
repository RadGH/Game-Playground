// Farhaul — the windows of placed things and the town board (H3): the workbench (recipes, make 1 / 5 / as many as you
// can, the one being made with its bar, Stop), a crate (its slots beside the bag: tap a stack to send it across, or
// put every good in / take all), a yard machine (its sign, rate, the batch under way, the storage it uses nearest
// first and what each holds), a bed (sleep here: wake here), and the Landing's board (tier, the next tier's list with
// counts). UI Kit windows; every change is a sim command; each window redraws from the view that comes back.
// H8: the Landing's garage pad (buy a vehicle: price, the tier that sells it) and your vehicle pad (build one: the parts
// from your bag and the storage within 12 m with counts, 30 s, the build under way).
//
//   const st = createStations(app)     st.open(thing)   (thing = a placed thing from the view, or the board static)
//   st.refresh()                        after every sim reply (the open window redraws)
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { itemOf, displayName, isGood } from '../sim/items.js';
import { reasonText } from '../sim/text.js';
import { machineRate, storagesNear, yardCount } from '../sim/yard.js';
import { count } from '../sim/bag.js';
import { itemIcon } from './icons.js';
import { kindOf, vehicleStats } from '../sim/vehicles.js';

const SIGN = {
  working: ['Working', 'good'],
  idle: ['Waiting', 'dim'],
  noInput: ['Out of input', 'bad'],
  noFuel: ['Out of fuel', 'bad'],
  full: ['Storage full', 'bad'],
  noStorage: ['No storage within reach', 'bad'],
};
export const signText = (data, f) => {
  const st = f.machine?.status || 'idle';
  const def = data.recipes.machines[data.recipes.fixtures[f.kind]?.machine];
  if (st === 'noInput' && def) return `Needs ${Object.entries(def.in).map(([g, n]) => `${n} ${displayName(data, g, n)}`).join(' + ')}`;
  if (st === 'noFuel' && def?.fuel) return `Needs ${displayName(data, def.fuel, 1)} to burn`;
  if (st === 'noStorage') return 'Needs a crate within 12 m';
  return SIGN[st]?.[0] || 'Waiting';
};

export function createStations(app) {
  const { windows, data, link, toast } = app;
  let win = null, cur = null;
  const view = () => link.view;
  const me = () => link.view?.me;
  const goodsLine = goods => Object.entries(goods).map(([g, n]) => `${fmt(n)} ${esc(displayName(data, g, n))}`).join(' + ');
  const send = async (type, fields) => {
    const ev = await link.send(type, fields);
    const r = ev.find(e => e.type === 'refused');
    if (r) toast(r.text || (r.reason === 'needGoods' && r.item ? `Needs ${r.need} ${displayName(data, r.item, r.need)} (you have ${r.have})` : reasonText(r.reason)), 'warn');
    return ev;
  };
  const thingOf = () => (cur?.static ? cur : view()?.fixtures?.[cur?.id] || null);
  const storages = at => storagesNear({ containers: view()?.containers || {} }, data, at);

  // ------------------------------------------------------------------ the workbench
  function bench(body, f) {
    const p = me(), stores = storages(f.at), crafting = p.crafting && p.crafting.bench === f.id ? p.crafting : null;
    const hasOf = g => count(p.bag, g) + yardCount(stores, g);
    const now = link.clock.now();
    const rows = data.recipes.workbench.map(r => {
      const can = Math.min(...Object.entries(r.in).map(([g, n]) => Math.floor(hasOf(g) / n)));
      const out = Object.entries(r.out)[0];
      const busy = crafting?.recipe === r.id;
      return `<div class="fa-recipe ${can ? '' : 'short'} ${busy ? 'busy' : ''}">
        <div class="fa-recipe-pic">${itemIcon(out[0], itemOf(data, out[0])?.kind)}</div>
        <div class="fa-recipe-t"><b>${esc(r.name)}</b>
          <span>${goodsLine(r.in)} → ${goodsLine(r.out)} · ${fmt(r.seconds)} s</span>
          <span class="fa-dim">You have ${Object.keys(r.in).map(g => `${fmt(hasOf(g))} ${esc(displayName(data, g, hasOf(g)))}`).join(', ')}</span>
          ${busy ? `<i class="fa-bar"><i style="width:${Math.round(Math.min(1, Math.max(0, (now - crafting.start) / Math.max(1, crafting.end - crafting.start))) * 100)}%"></i></i><span>Making ${fmt(crafting.done + 1)} of ${fmt(crafting.done + crafting.left)}</span>` : ''}</div>
        <div class="fa-recipe-b">${busy ? `<button type="button" class="uk-btn uk-small" data-stop>Stop</button>`
          : `<button type="button" class="uk-btn uk-small ${can ? 'uk-primary' : ''}" data-make="${esc(r.id)}" data-n="1" ${can && !crafting ? '' : 'disabled'}>Make 1</button>
             ${can > 1 ? `<button type="button" class="uk-btn uk-small" data-make="${esc(r.id)}" data-n="${can}" ${crafting ? 'disabled' : ''}>Make ${fmt(can)}</button>` : ''}`}</div>
      </div>`;
    }).join('');
    body.innerHTML = `<p class="fa-dim">Takes from your bag first, then from crates within 12 m. What is made goes into your bag.</p><div class="fa-recipes">${rows}</div>`;
    body.querySelectorAll('[data-make]').forEach(b => b.addEventListener('click', () => send('craft', { bench: f.id, recipe: b.dataset.make, n: +b.dataset.n })));
    body.querySelector('[data-stop]')?.addEventListener('click', () => send('craftStop'));
  }

  // ------------------------------------------------------------------ a crate
  function crate(body, f) {
    const p = me(), box = view()?.containers?.[f.id];
    if (!box) { body.innerHTML = '<p>This crate is gone.</p>'; return; }
    const cell = (s, i, c) => {
      const it = s ? itemOf(data, s.item) : null;
      return `<button type="button" class="fa-slot ${s ? 'full' : 'empty'}" data-c="${c}" data-i="${i}" aria-label="${esc(s ? `${displayName(data, s.item, s.n)}${s.n > 1 ? `, ${fmt(s.n)}` : ''}` : 'Empty slot')}">${s ? `${itemIcon(s.item, it?.kind)}${s.n > 1 ? `<b class="fa-n">${fmt(s.n)}</b>` : ''}` : ''}</button>`;
    };
    const used = box.slots.filter(Boolean).length;
    body.innerHTML = `
      <section><h3>Crate <span class="fa-dim">${fmt(used)} of ${fmt(box.slots.length)} slots</span></h3><div class="fa-grid fa-grid-crate">${box.slots.map((s, i) => cell(s, i, f.id)).join('')}</div></section>
      <div class="fa-row fa-crate-b"><button type="button" class="uk-btn uk-small" data-all="in">Put all goods in</button><button type="button" class="uk-btn uk-small" data-all="out">Take all</button></div>
      <section><h3>Bag</h3><div class="fa-grid">${p.bag.map((s, i) => cell(s, i, 'bag')).join('')}</div></section>
      <p class="fa-dim">Tap a stack to send it across.</p>`;
    body.querySelectorAll('[data-c]').forEach(b => b.addEventListener('click', () => {
      const c = b.dataset.c, i = +b.dataset.i, src = c === 'bag' ? p.bag : box.slots;
      if (!src[i]) return;
      send('bagQuickMove', { from: { c, i }, to: c === 'bag' ? f.id : 'bag' });
    }));
    body.querySelectorAll('[data-all]').forEach(b => b.addEventListener('click', async () => {
      const into = b.dataset.all === 'in';
      const list = (into ? me().bag : view().containers[f.id].slots).map((s, i) => [s, i]).filter(([s]) => s && (!into || isGood(data, s.item)));
      for (const [, i] of list) { const ev = await link.send('bagQuickMove', { from: { c: into ? 'bag' : f.id, i }, to: into ? f.id : 'bag' }); if (ev.some(e => e.type === 'refused')) { toast(reasonText(into ? 'containerFull' : 'bagFull'), 'warn'); break; } }
    }));
  }

  // ------------------------------------------------------------------ a yard machine
  function machine(body, f) {
    const kind = data.recipes.fixtures[f.kind].machine, rate = machineRate(data, kind), m = f.machine;
    const stores = storages(f.at), now = link.clock.now();
    const [sign, tone] = [signText(data, f), SIGN[m.status]?.[1] || 'dim'];
    const per = Object.entries(rate.perMinute).map(([g, n]) => `${fmt(n)} ${esc(displayName(data, g, n))}`).join(', ');
    const job = m.job ? Math.min(1, Math.max(0, (now - m.job.start) / Math.max(1, m.job.end - m.job.start))) : null;
    const want = [...Object.keys(rate.in), ...(rate.fuel ? [rate.fuel] : []), ...Object.keys(rate.out)];
    body.innerHTML = `
      <div class="fa-sign fa-${tone}">${esc(sign)}</div>
      <p><b>${goodsLine(rate.in)} → ${goodsLine(rate.out)}</b> every ${fmt(rate.seconds)} s — ${per} a minute${rate.fuel ? `<br>Burns 1 ${esc(displayName(data, rate.fuel, 1))} every ${fmt(rate.fuelEvery)} batches${m.fuel > 0 ? ` (${fmt(m.fuel)} left on this one)` : ''}` : ''}</p>
      ${job != null ? `<i class="fa-bar"><i style="width:${Math.round(job * 100)}%"></i></i>` : ''}
      <p class="fa-dim">Batches made: ${fmt(m.made || 0)}${m.out?.length ? ` · waiting inside: ${goodsLine(Object.fromEntries(m.out.map(s => [s.item, s.n])))}` : ''}</p>
      <h3>Storage it uses (nearest first)</h3>
      ${stores.length ? `<ol class="fa-yard">${stores.map(c => {
        const d = Math.hypot(c.at[0] - f.at[0], c.at[2] - f.at[2]);
        const held = want.map(g => [g, count(c.slots, g)]).filter(([, n]) => n);
        return `<li><b>${esc(data.recipes.fixtures[c.kind]?.name || 'Storage')}</b> ${fmt(Math.round(d))} m away · ${fmt(c.slots.filter(Boolean).length)} of ${fmt(c.slots.length)} slots${held.length ? ` · ${held.map(([g, n]) => `${fmt(n)} ${esc(displayName(data, g, n))}`).join(', ')}` : ''}</li>`;
      }).join('')}</ol>` : '<p>No crate within 12 m. Place one nearby: the machine takes from it and fills it.</p>'}`;
  }

  // ------------------------------------------------------------------ a bed
  function bed(body, f) {
    const mine = me()?.bed?.id === f.id;
    body.innerHTML = `<p>${mine ? 'This is your bed. You wake here after a fall, and Return home brings you here.' : 'Sleep here once and you wake here after a fall; Return home brings you here too.'}</p>
      ${mine ? '' : '<button type="button" class="uk-btn uk-primary" data-sleep data-primary>Sleep here</button>'}`;
    body.querySelector('[data-sleep]')?.addEventListener('click', async () => { const ev = await send('useBed', { bed: f.id }); if (ev.some(e => e.type === 'bedSet')) toast('You will wake here.', 'info'); });
  }

  // ------------------------------------------------------------------ the Landing's board
  function board(body) {
    const T = data.towns.towns.landing, town = view()?.towns?.landing || { tier: 1, given: {} };
    const now = T.tiers.find(t => t.tier === town.tier), next = T.tiers.find(t => t.tier === town.tier + 1);
    const p = me();
    const line = next?.needs ? Object.entries(next.needs).map(([g, n]) => {
      const got = town.given[g] || 0, carry = count(p.bag, g);
      return `<li>${itemIcon(g, itemOf(data, g)?.kind)}<span><b>${esc(displayName(data, g, n))}</b> ${fmt(got)} / ${fmt(n)}</span><i class="fa-bar"><i style="width:${Math.round(Math.min(1, got / n) * 100)}%"></i></i><span class="fa-dim">you carry ${fmt(carry)}</span></li>`;
    }).join('') : '';
    body.innerHTML = `
      <p class="fa-board-tier">Tier ${fmt(town.tier)} · ${esc(now?.name || '')}</p>
      ${next ? `<h3>Next: Tier ${fmt(next.tier)} · ${esc(next.name)}</h3>
        <p class="fa-board-ask">${Object.entries(next.needs).map(([g, n]) => `${esc(displayName(data, g, n))} ${fmt(town.given[g] || 0)} / ${fmt(n)}`).join(' · ')}</p>
        <ul class="fa-board-list">${line}</ul>
        <h3>When it is done</h3><ul class="fa-board-opens">${[...(next.sites || []).map(s => `New: ${s}`), ...(next.opens || [])].map(s => `<li>${esc(s)}</li>`).join('')}</ul>
        <p class="fa-dim">Handing goods in at the board comes in a coming update.</p>` : '<p>The Landing has grown as far as it can for now.</p>'}`;
  }

  // ------------------------------------------------------------------ H8: vehicles — numbers a row shows
  const tierName = t => data.towns.towns.landing.tiers.find(x => x.tier === t)?.name;
  const lockText = t => `Opens at the Landing’s tier ${fmt(t)}${tierName(t) ? ` (${esc(tierName(t))})` : ''}`;
  const open = t => view()?.debug || (view()?.towns?.landing?.tier || 1) >= t;
  function vehRow(k, K, right) {
    const st = vehicleStats(data, { kind: k, modules: [] });
    return `<div class="fa-recipe fa-v-row">
      <div class="fa-recipe-t"><b>${esc(K.name)}</b><span>${esc(K.about)}</span>
        <span class="fa-dim">${fmt(st.topSpeed)} km/h · ${fmt(K.seats)} ${K.seats === 1 ? 'seat' : 'seats'} · ${fmt(K.cargo)} cargo slots · health ${fmt(K.health)} · ${K.fuel ? `${fmt(K.fuel.cans)} fuel cans, ${fmt(K.fuel.minutes)} min a can` : 'no fuel'} · ${fmt(K.modules)} module ${K.modules === 1 ? 'slot' : 'slots'}</span></div>
      <div class="fa-recipe-b">${right}</div></div>`;
  }
  // the Landing's garage pad: buy
  function garage(body) {
    const p = me(), rows = Object.entries(data.vehicles.kinds).map(([k, K]) => {
      const ok = open(K.buy.tier), afford = (p.credits || 0) >= K.buy.credits;
      return vehRow(k, K, `<button type="button" class="uk-btn uk-small ${ok && afford ? 'uk-primary' : ''}" data-buy="${k}" ${ok && afford ? '' : 'disabled'}>Buy: ${fmt(K.buy.credits)} credits</button>${!ok ? `<em class="fa-v-why">${lockText(K.buy.tier)}</em>` : !afford ? `<em class="fa-v-why">You have ${fmt(p.credits || 0)} credits</em>` : ''}`);
    }).join('');
    body.innerHTML = `<p class="fa-board-tier">You have ${fmt(p.credits || 0)} credits</p><p class="fa-dim">A vehicle you buy waits on this pad.</p><div class="fa-recipes">${rows}</div>`;
    body.querySelectorAll('[data-buy]').forEach(b => b.addEventListener('click', async () => { const ev = await send('vehicleBuy', { kind: b.dataset.buy }); if (ev.some(e => e.type === 'vehicleAdded')) toast(`Your ${kindOf(data, b.dataset.buy).name.toLowerCase()} is on the garage pad.`, 'info'); }));
  }
  // your vehicle pad: build
  function vpad(body, f) {
    const p = me(), stores = storages(f.at), now = link.clock.now(), job = f.job;
    const hasOf = g => count(p.bag, g) + yardCount(stores, g);
    const rows = Object.entries(data.vehicles.kinds).map(([k, K]) => {
      const ok = open(K.build.tier), short = Object.entries(K.build.cost).filter(([g, n]) => hasOf(g) < n);
      const can = ok && !short.length && !job;
      const need = Object.entries(K.build.cost).map(([g, n]) => `<span class="${hasOf(g) < n ? 'short' : ''}">${fmt(Math.min(hasOf(g), n))} / ${fmt(n)} ${esc(displayName(data, g, n))}</span>`).join(' · ');
      return vehRow(k, K, `<button type="button" class="uk-btn uk-small ${can ? 'uk-primary' : ''}" data-build="${k}" ${can ? '' : 'disabled'}>Build: ${fmt(app.tune('vehicle.buildSeconds'))} s</button><span class="fa-v-need">${need}</span>${!ok ? `<em class="fa-v-why">${lockText(K.build.tier)}</em>` : ''}`);
    }).join('');
    const bar = job ? Math.min(1, Math.max(0, (now - job.start) / Math.max(1, job.end - job.start))) : null;
    body.innerHTML = `${job ? `<div class="fa-sign fa-good">Building a ${esc(kindOf(data, job.kind).name.toLowerCase())}: ${fmt(Math.max(0, Math.ceil((job.end - now) / 1000)))} s</div><i class="fa-bar"><i style="width:${Math.round(bar * 100)}%"></i></i>` : ''}
      <p class="fa-dim">Parts come from your bag first, then from storage within ${fmt(app.tune('yard.radius'))} m (${fmt(stores.length)} here). Recalled vehicles come to this pad.</p>
      <div class="fa-recipes">${rows}</div>`;
    body.querySelectorAll('[data-build]').forEach(b => b.addEventListener('click', async () => { await link.send('move', { at: [app.world.ctl.walker.x, app.world.ctl.walker.y, app.world.ctl.walker.z] }); send('vehicleBuild', { pad: f.id, kind: b.dataset.build }); }));
  }

  const KIND = { workbench: bench, crate, bed, board, garage, vehicle_pad: vpad };
  function render(body) { const f = thingOf(); if (!f) { body.innerHTML = '<p>That is not here any more.</p>'; return; } (f.id === 'garage' ? garage : KIND[f.kind] || machine)(body, f); }
  const titleOf = f => (f.id === 'garage' ? 'The Landing — garage pad' : f.static ? 'The Landing — town board' : data.recipes.fixtures[f.kind]?.name || 'Placed thing');

  let tick = 0;
  return {
    open(f) {
      if (win?.open) win.close();
      cur = f.static ? f : { id: f.id };
      win = windows.open({
        id: 'station', title: titleOf(f), sub: f.static ? '' : data.recipes.fixtures[f.kind]?.about || '', cls: 'fa-station-win', size: f.kind === 'crate' ? 'narrow' : 'narrow',
        render, onClose: () => { win = null; cur = null; clearInterval(tick); },
      });
      clearInterval(tick);
      // bars move while it is open (a batch or a recipe under way)
      tick = setInterval(() => { if (win?.open) { const t = thingOf(); if (t?.machine?.job || t?.job || me()?.crafting) win.render(); } }, 250);
    },
    refresh() { if (win?.open) win.render(); },
    get isOpen() { return !!win?.open; },
    get current() { return cur; },
  };
}
