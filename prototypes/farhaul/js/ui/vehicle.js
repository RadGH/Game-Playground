// Farhaul — the vehicle screen (design §6.2; H8): one UI Kit window per vehicle, opened with I beside it, the dash's
// Vehicle button (☰) while driving, or the map's vehicle list. Every change is a sim command; the window draws the view
// that comes back.
//   Status — health and fuel bars with numbers; Repair (hold 3 s beside it: R, controller X, the button) and Refuel saying
//            exactly what they cost and what is missing; the numbers (top speed, seats, cargo, damage taken)
//   Cargo  — its slots beside your bag: drag between them, or tap a stack to send it across; Fill from / Empty into the
//            storage within 12 m
//   Modules — its slots; every module that fits, each tier's before → after numbers (the game's and Drive Kit's: lessons
//            32), install / change / remove (paid back), the reason when a tier is locked
//   Look   — name, paint (Vehicle Kit swatches)
//   Way out — Recall to base (cost or free near a road), Recover to road / last safe spot (60 s), Show on map
//
//   const vs = createVehicleScreen(app)   vs.open(id) · vs.refresh() · vs.current (the open vehicle's id) · vs.isOpen
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { itemOf, displayName } from '../sim/items.js';
import { reasonText } from '../sim/text.js';
import { count } from '../sim/bag.js';
import { vehicleStats, moduleLines, kindOf, moduleOf, maxTier, fits, repairCost, cargoMass } from '../sim/vehicles.js';
import { storagesNear } from '../sim/yard.js';
import { applyModules, moduleReport } from '../../../../drivekit/js/fleet.js';
import { modelSpec } from '../../../../vehiclekit/js/spec.js';
import { PAINTS } from '../../../../vehiclekit/js/kit.js';
import { realmRoads } from '../../../../drivekit/js/realm-ground.js';
import { itemIcon } from './icons.js';
import { gateText } from '../sim/levels.js';

const ROMAN = ['I', 'II', 'III'];
const DRAG_PX = 8;

export function createVehicleScreen(app) {
  const { windows, data, link, toast } = app;
  let win = null, cur = null, pressing = false, later = false, tick = 0, roads = null;
  const pick = new Map();          // module id → the tier its card shows
  const view = () => link.view;
  const me = () => link.view?.me;
  const veh = () => view()?.vehicles?.[cur] || null;
  const W = () => app.world.ctl.walker;
  const goods = g => Object.entries(g).map(([k, n]) => `${fmt(n)} ${esc(displayName(data, k, n))}`).join(' + ');
  const send = async (type, fields) => {
    const ev = await link.send(type, fields);
    const r = ev.find(e => e.type === 'refused');
    if (r) toast(r.reason === 'needGoods' && r.item ? `Needs ${fmt(r.need)} ${displayName(data, r.item, r.need)} (you have ${fmt(r.have)})` : r.reason === 'tierLocked' ? lockText(r.tier) : r.reason === 'noCredits' ? `Needs ${fmt(r.need)} credits (you have ${fmt(r.have)})` : reasonText(r.reason), 'warn');
    return ev;
  };
  const townName = t => data.towns.kinds.landing.tiers.find(x => x.tier === t)?.name;
  const lockText = t => `Opens at the Landing’s tier ${fmt(t)}${townName(t) ? ` (${townName(t)})` : ''}`;
  const distTo = v => { const p = app.vehicles?.physOf(v.id)?.state.pos || v.at; return Math.hypot(p[0] - W().x, p[2] - W().z) - (kindOf(data, v.kind).halfLength || 1); };
  const beside = (v, r = app.tune('vehicle.reach')) => app.vehicles?.seated === v.id || distTo(v) <= r;

  // ------------------------------------------------------------------ the parts
  function status(v, K, st) {
    const cargo = view().containers[v.id]?.slots || [];
    const rc = repairCost(data, v.kind), haveOf = g => count(me().bag, g) + count(cargo, g);
    const missing = Object.entries(rc).filter(([g, n]) => haveOf(g) < n);
    const full = v.health >= K.health;
    const reach = app.tune('vehicle.repairReach'), near = distTo(v) <= reach && app.vehicles?.seated !== v.id;
    const r = me().repairing?.vehicle === v.id ? me().repairing : null;
    const share = r ? Math.min(1, Math.max(0, (link.clock.now() - r.startedAt) / Math.max(1, r.doneAt - r.startedAt))) : 0;
    const why = full ? 'It needs no repair.' : missing.length ? `Missing ${missing.map(([g, n]) => `${fmt(n - haveOf(g))} ${esc(displayName(data, g, n - haveOf(g)))}`).join(', ')}` : !near ? (app.vehicles?.seated === v.id ? 'Get out and stand beside it.' : `Stand within ${fmt(reach)} m of it.`) : '';
    const fuelK = K.fuel;
    const cans = count(me().bag, 'fuel_can') + count(cargo, 'fuel_can');
    const want = fuelK ? Math.floor(st.tank - v.fuel + 0.25) : 0;
    const refuelWhy = !fuelK ? '' : want < 1 ? 'The tank is full.' : !cans ? 'No fuel cans in your bag or its cargo.' : !beside(v) ? 'Stand beside it.' : '';
    return `<section class="fa-v-sec"><h3>Status</h3>
      <div class="fa-v-meter"><span>Health</span><i class="fa-bar fa-bar-h ${v.wrecked ? 'bad' : ''}"><i style="width:${Math.round(v.health / K.health * 100)}%"></i></i><b>${fmt(Math.ceil(v.health))} / ${fmt(K.health)}</b></div>
      ${v.wrecked ? `<p class="fa-v-wreck">Wrecked: it won’t drive until repaired to ${fmt(Math.round(app.tune('vehicle.wreckedUntil') * 100))} %.</p>` : ''}
      <div class="fa-v-act">
        <button type="button" class="uk-btn ${why ? '' : 'uk-primary'} fa-v-repair" data-hold-repair ${full || missing.length ? 'disabled' : ''}>${app.hint('repair') ? `<kbd>${esc(app.hint('repair'))}</kbd>` : ''}Hold to repair +${fmt(Math.round(app.tune('vehicle.repairShare') * 100))} %<i class="fa-bar"><i style="width:${Math.round(share * 100)}%"></i></i></button>
        <span>${goods(rc)} · ${fmt(app.tune('vehicle.repairSeconds'))} s${why ? `<br><em class="fa-v-why">${why}</em>` : ''}</span></div>
      ${fuelK ? `<div class="fa-v-meter"><span>Fuel</span><i class="fa-bar fa-bar-f ${v.fuel <= 0 ? 'bad' : ''}"><i style="width:${Math.round(Math.min(1, v.fuel / Math.max(0.01, st.tank)) * 100)}%"></i></i><b>${fmt(v.fuel, { decimals: 1 })} / ${fmt(st.tank, { decimals: 1 })} cans</b></div>
        <p class="fa-dim">A can lasts ${fmt(st.minutesPerCan, { decimals: 1 })} min at ${fmt(K.cruise)} km/h · about ${fmt(Math.round(v.fuel * st.minutesPerCan))} min left</p>
        <div class="fa-v-act"><button type="button" class="uk-btn ${refuelWhy ? '' : 'uk-primary'}" data-refuel ${refuelWhy ? 'disabled' : ''}>Refuel${want >= 1 ? `: ${fmt(Math.min(want, Math.max(1, cans)))} ${esc(displayName(data, 'fuel_can', Math.min(want, Math.max(1, cans))))}` : ''}</button>
        <span>You have ${fmt(cans)} ${esc(displayName(data, 'fuel_can', cans))} (bag + cargo)${refuelWhy ? `<br><em class="fa-v-why">${esc(refuelWhy)}</em>` : ''}</span></div>`
      : '<p class="fa-dim">Pedal power: no fuel.</p>'}
      <ul class="fa-v-nums">
        <li><b>${fmt(st.topSpeed)}</b> km/h top speed</li><li><b>${fmt(st.seats)}</b> ${st.seats === 1 ? 'seat' : 'seats'}</li>
        <li><b>${fmt(st.cargo)}</b> cargo slots</li><li><b>${fmt(cargoMass(data, cargo))}</b> kg of cargo</li>
        <li><b>${fmt(st.damageTaken)} %</b> damage taken</li></ul></section>`;
  }

  const cell = (s, i, c) => {
    const it = s ? itemOf(data, s.item) : null;
    return `<button type="button" class="fa-slot ${s ? 'full' : 'empty'}" data-c="${esc(c)}" data-i="${i}" aria-label="${esc(s ? `${displayName(data, s.item, s.n)}${s.n > 1 ? `, ${fmt(s.n)}` : ''}` : 'Empty slot')}">${s ? `${itemIcon(s.item, it?.kind)}${s.n > 1 ? `<b class="fa-n">${fmt(s.n)}</b>` : ''}` : ''}</button>`;
  };
  function cargoPart(v) {
    const box = view().containers[v.id], near = beside(v);
    const stores = storagesNear({ containers: view().containers }, data, v.at);
    const yardOk = near && stores.length;
    return `<section class="fa-v-sec"><div class="fa-v-hold"><div><h3>Cargo <span class="fa-dim">${fmt(box.slots.filter(Boolean).length)} of ${fmt(box.slots.length)} slots</span></h3>
      <div class="fa-grid fa-v-cargo ${near ? '' : 'far'}">${box.slots.map((s, i) => cell(s, i, v.id)).join('')}</div></div>
      <div><h3>Bag</h3><div class="fa-grid fa-v-bag ${near ? '' : 'far'}">${me().bag.map((s, i) => cell(s, i, 'bag')).join('')}</div></div></div>
      <div class="fa-row fa-v-yard"><button type="button" class="uk-btn uk-small" data-yard="fill" ${yardOk ? '' : 'disabled'}>Fill from the yard</button><button type="button" class="uk-btn uk-small" data-yard="empty" ${yardOk ? '' : 'disabled'}>Empty into the yard</button>
        <span class="fa-dim">${!near ? 'Stand beside it to move cargo.' : stores.length ? `${fmt(stores.length)} ${stores.length === 1 ? 'store' : 'stores'} within ${fmt(app.tune('yard.radius'))} m` : `No storage within ${fmt(app.tune('yard.radius'))} m`}</span></div>
      ${near ? '<p class="fa-dim">Drag a stack between them, or tap it to send it across.</p>' : ''}</section>`;
  }

  function modulesPart(v, K) {
    const P = data.presets[K.preset], spec = modelSpec(K.shell);
    const tierNow = view().towns?.landing?.tier || 1, debug = view().debug;
    const used = v.modules.length;
    const cards = Object.entries(data.vehicles.modules).filter(([, M]) => fits(M, v.kind)).map(([id, M]) => {
      const have = v.modules.find(m => m.id === id), top = maxTier(M, v.kind);
      const t = Math.min(top, pick.get(id) || (have ? have.tier : 1));
      const others = v.modules.filter(m => m.id !== id);
      const game = moduleLines(data, v.kind, others, id, t);          // what it does over the rest (fitted or not)
      const phys = moduleReport(applyModules(P, others), spec, id, t).lines.filter(l => l.key !== 'topSpeed' && l.key !== 'armour');
      const lines = [...game, ...phys].map(l => `<li>${esc(l.text)}</li>`).join('');
      const locked = !debug && tierNow < M.unlock[t - 1];
      const bpLock = locked ? '' : gateText(view(), data, 'module', t);      // H11: Modules I / II / III blueprints
      const cost = M.costs[t - 1], cargo = view().containers[v.id]?.slots || [];
      const short = Object.entries(cost).filter(([g, n]) => count(me().bag, g) + count(cargo, g) < n);
      const fitted = have && have.tier === t;
      const noSlot = !have && used >= K.modules;
      const why = fitted ? '' : locked ? lockText(M.unlock[t - 1]) : bpLock ? esc(bpLock) : noSlot ? 'No free module slot: remove one first.' : short.length ? `Missing ${short.map(([g, n]) => { const h = count(me().bag, g) + count(cargo, g); return `${fmt(n - h)} ${esc(displayName(data, g, n - h))}`; }).join(', ')}` : !beside(v) ? 'Stand beside it.' : '';
      return `<div class="fa-v-mod ${have ? 'on' : ''}">
        <div class="fa-v-mod-h"><b>${esc(M.name)}</b>${have ? `<span class="fa-v-tag">Fitted: ${ROMAN[have.tier - 1]}</span>` : ''}<span class="fa-dim">${esc(M.short)}</span></div>
        ${top > 1 ? `<div class="fa-v-tiers" role="group" aria-label="${esc(M.name)} tier">${Array.from({ length: top }, (_, k) => `<button type="button" class="fa-v-tier ${k + 1 === t ? 'on' : ''}" data-tier="${id}:${k + 1}" aria-pressed="${k + 1 === t}">${ROMAN[k]}</button>`).join('')}</div>` : ''}
        <ul class="fa-v-lines">${lines || '<li class="fa-dim">No change on this vehicle.</li>'}</ul>
        <div class="fa-v-act">${fitted ? `<button type="button" class="uk-btn uk-small" data-off="${id}">Remove (you get ${goods(cost)} back)</button>`
          : `<button type="button" class="uk-btn uk-small ${why ? '' : 'uk-primary'}" data-fit="${id}:${t}" ${why ? 'disabled' : ''}>${have ? 'Change to' : 'Fit'} ${ROMAN[t - 1]}: ${goods(cost)}</button>${why ? `<em class="fa-v-why">${why}</em>` : ''}`}</div>
      </div>`;
    }).join('');
    return `<section class="fa-v-sec"><h3>Modules <span class="fa-dim">${fmt(used)} of ${fmt(K.modules)} ${K.modules === 1 ? 'slot' : 'slots'} used</span></h3><div class="fa-v-mods">${cards}</div></section>`;
  }

  function lookPart(v, K) {
    const P = PAINTS;
    return `<section class="fa-v-sec"><h3>Name and paint</h3>
      <div class="fa-row"><input class="fa-input" data-name maxlength="24" value="${esc(v.name)}" aria-label="Name"><button type="button" class="uk-btn uk-small" data-rename>Rename</button></div>
      <div class="fa-v-paints" role="group" aria-label="Paint">${K.paints.map(p => `<button type="button" class="fa-v-paint ${p === v.paint ? 'on' : ''}" data-paint="${p}" aria-pressed="${p === v.paint}" style="--sw:${esc(P[p]?.hex || '#888')}"><i></i><span>${esc(P[p]?.name || p)}</span></button>`).join('')}</div></section>`;
  }

  function wayOut(v, K) {
    const now = link.clock.now();
    roads ||= realmRoads(app.world.realm);
    const near = !!roads.nearest(v.at[0], v.at[2], app.tune('vehicle.recallFreeRoad'));
    const cost = near ? 0 : K.recall;
    const busy = v.recall ? `On its way: ${fmt(Math.max(0, Math.ceil((v.recall.doneAt - now) / 1000)))} s` : v.driver ? 'Not while someone drives it.' : (me().credits || 0) < cost ? `Needs ${fmt(cost)} credits (you have ${fmt(me().credits || 0)}).` : '';
    const cool = v.recoverReadyAt > now ? `Ready in ${fmt(Math.ceil((v.recoverReadyAt - now) / 1000))} s` : '';
    return `<section class="fa-v-sec"><h3>Stuck or far away?</h3>
      <div class="fa-v-act"><button type="button" class="uk-btn" data-recall ${busy ? 'disabled' : ''}>Recall to base: ${cost ? `${fmt(cost)} credits` : 'free'}</button><span>${busy ? `<em class="fa-v-why">${esc(busy)}</em>` : `${near ? 'Free: it is near a road. ' : ''}In ${fmt(app.tune('vehicle.recallSeconds'))} s it is at ${app.homePadName?.() || 'your vehicle pad, else the Landing’s garage pad'}.`}</span></div>
      <div class="fa-v-act"><button type="button" class="uk-btn" data-recover ${cool || v.recall ? 'disabled' : ''}>Recover to the road</button><span>${cool ? `<em class="fa-v-why">${esc(cool)}</em>` : `Free. The nearest road within ${fmt(app.tune('vehicle.recoverRoad'))} m, else its last safe spot.`}</span></div>
      <div class="fa-v-act"><button type="button" class="uk-btn" data-showmap>Show on map</button><span>You have ${fmt(me().credits || 0)} credits.</span></div></section>`;
  }

  function render(body) {
    const v = veh();
    if (!v) { body.innerHTML = '<p>That vehicle is not here any more.</p>'; return; }
    const K = kindOf(data, v.kind), st = vehicleStats(data, v);
    body.innerHTML = status(v, K, st) + cargoPart(v) + modulesPart(v, K) + lookPart(v, K) + wayOut(v, K);
    wire(body, v);
  }

  function wire(body, v) {
    const hold = body.querySelector('[data-hold-repair]');
    if (hold) {
      const on = e => { e.preventDefault(); pressing = true; app.vehicles.repairHold(true, v.id, 'ui'); };
      const off = () => { pressing = false; app.vehicles.repairHold(false, v.id, 'ui'); if (later) { later = false; win?.render(); } };
      hold.addEventListener('pointerdown', on); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) hold.addEventListener(t, off);
      hold.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) on(e); });
      hold.addEventListener('keyup', e => { if (e.key === 'Enter' || e.key === ' ') off(); });
    }
    body.querySelector('[data-refuel]')?.addEventListener('click', () => send('vehicleRefuel', { vehicle: v.id }).then(ev => { const e = ev.find(x => x.type === 'vehicleRefuelled'); if (e) toast(`Refuelled: ${fmt(e.cans)} ${displayName(data, 'fuel_can', e.cans)}.`, 'info'); }));
    body.querySelectorAll('[data-yard]').forEach(b => b.addEventListener('click', () => send('vehicleYard', { vehicle: v.id, dir: b.dataset.yard }).then(ev => { const e = ev.find(x => x.type === 'vehicleYardMoved'); if (e) toast(`${e.dir === 'fill' ? 'Loaded' : 'Unloaded'} ${fmt(e.moved)} goods.`, 'info'); })));
    body.querySelectorAll('[data-tier]').forEach(b => b.addEventListener('click', () => { const [id, t] = b.dataset.tier.split(':'); pick.set(id, +t); win.render(); }));
    body.querySelectorAll('[data-fit]').forEach(b => b.addEventListener('click', () => { const [id, t] = b.dataset.fit.split(':'); send('vehicleModule', { vehicle: v.id, module: id, tier: +t }).then(ev => { if (ev.some(e => e.type === 'vehicleModules')) toast(`${moduleOf(data, id).name} ${ROMAN[t - 1]} fitted.`, 'info'); }); }));
    body.querySelectorAll('[data-off]').forEach(b => b.addEventListener('click', () => send('vehicleModuleOff', { vehicle: v.id, module: b.dataset.off }).then(ev => { if (ev.some(e => e.type === 'vehicleModules')) toast(`${moduleOf(data, b.dataset.off).name} removed: its parts are back in your bag.`, 'info'); })));
    const nm = body.querySelector('[data-name]');
    const rename = () => { if (nm.value.trim() !== v.name) send('vehicleName', { vehicle: v.id, name: nm.value }); };
    body.querySelector('[data-rename]')?.addEventListener('click', rename);
    nm?.addEventListener('keydown', e => { if (e.key === 'Enter') rename(); e.stopPropagation(); });
    body.querySelectorAll('[data-paint]').forEach(b => b.addEventListener('click', () => send('vehiclePaint', { vehicle: v.id, paint: b.dataset.paint })));
    body.querySelector('[data-recall]')?.addEventListener('click', () => app.vehicles.recall(v.id));
    body.querySelector('[data-recover]')?.addEventListener('click', () => app.vehicles.recover(v.id));
    body.querySelector('[data-showmap]')?.addEventListener('click', () => { win?.close(); app.showOnMap?.(v.id); });
    // cargo: drag between the grids (mouse / touch), a tap sends the stack across
    body.querySelectorAll('.fa-slot[data-c]').forEach(el => el.addEventListener('pointerdown', e => startDrag(e, el, v)));
  }

  function startDrag(e, el, v) {
    if (!beside(v)) return;
    const from = { c: el.dataset.c, i: +el.dataset.i };
    const src = from.c === 'bag' ? me().bag : view().containers[v.id].slots;
    if (!src[from.i]) return;
    pressing = true;
    const x0 = e.clientX, y0 = e.clientY;
    let ghost = null;
    try { el.setPointerCapture(e.pointerId); } catch { /* gone */ }
    const move = ev => {
      if (!ghost && Math.hypot(ev.clientX - x0, ev.clientY - y0) > DRAG_PX) { ghost = document.createElement('div'); ghost.className = 'fa-ghost'; ghost.innerHTML = itemIcon(src[from.i].item, itemOf(data, src[from.i].item)?.kind); document.body.append(ghost); }
      if (ghost) { ghost.style.left = ev.clientX + 'px'; ghost.style.top = ev.clientY + 'px'; }
    };
    const up = async ev => {
      el.removeEventListener('pointermove', move); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
      pressing = false;
      if (ghost) {
        ghost.remove();
        const t = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.fa-slot[data-c]');
        if (t && !(t.dataset.c === from.c && +t.dataset.i === from.i)) await send('bagMove', { from, to: { c: t.dataset.c, i: +t.dataset.i } });
      } else await send('bagQuickMove', { from, to: from.c === 'bag' ? v.id : 'bag' });
      if (later) { later = false; win?.render(); }
    };
    el.addEventListener('pointermove', move); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  }

  return {
    open(id) {
      const v = view()?.vehicles?.[id]; if (!v) return;
      if (win?.open && cur !== id) win.close();
      cur = id;
      win = windows.open({
        id: 'vehicle-' + id, title: v.name, sub: kindOf(data, v.kind).about, cls: 'fa-station-win fa-vehicle-win', size: 'wide',
        render, onClose: () => { win = null; cur = null; clearInterval(tick); app.vehicles?.repairHold(false, id, 'ui'); },
      });
      clearInterval(tick);
      // bars and countdowns move while it is open (a repair hold, a recall, the recover cooldown)
      tick = setInterval(() => { if (win?.open && !pressing && (me()?.repairing || veh()?.recall || veh()?.recoverReadyAt > link.clock.now())) win.render(); }, 250);
    },
    refresh() { if (!win?.open) return; if (pressing) { later = true; return; } const v = veh(); if (v) win.heading = v.name; win.render(); },
    get isOpen() { return !!win?.open; },
    get current() { return cur; },
  };
}
