// The windows the HUD opens (UI Kit windows: one scroller, full screen on a phone when they fill it, Esc / B closes):
// the town card (demand, Reach and where it comes from, links, specialties, taxes), the budget, data views, the
// inspector (what you tapped), a land tile's card, power and water, the ages.
import { icon } from './icons.js';
import { fmt, pct } from '../../../../shared/format.js';
import { money, short, dateOf } from './hud.js';
import { ZONE_NAMES, zoneOf, denOf, BST, STRUCT } from '../sim/consts.js';
import { LAND, WATER, N, PN, parcelOf } from '../sim/worldgen.js';
import { parcelPrice } from '../sim/build.js';
import { levelFor, nextReach, LEVEL_NAMES } from '../sim/growth.js';
import { SPEC_NAMES } from '../sim/towns.js';
import { fireRadius } from '../sim/maps.js';
import { planFor, headline, moveText, doMove, togetherText } from './ageplan.js';
import { monthName, span } from '../sim/ageplan.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const LAND_NAMES = ['Grass', 'Forest', 'Farmland', 'Rock', 'Sand', 'Ore'];
const TRAIT_NAMES = { plain: 'Open country', water: 'Mostly water', ore: 'Ore in the hills', beach: 'Beach', mountain: 'Mountains', port: 'River or harbour', forest: 'Forest', farm: 'Farmland', hills: 'Hills (good for wind)' };
const KIND_NAMES = { res: ['', 'Houses', 'Apartments', 'Apartment block', 'Residential tower', 'Arcology'], com: ['', 'Shops', 'Offices', 'Office block', 'Office tower', 'Arcology'], ind: ['', 'Workshop', 'Factory', 'Heavy industry'] };
const MODE_NAMES = { road: 'Road', rail: 'Rail', fast: 'High-speed rail', ferry: 'Ferry', air: 'Air', loop: 'Hyperloop' };

export const VIEWS = [
  { id: 'none', name: 'Zones', icon: 'square-dashed' },
  { id: 'traffic', name: 'Traffic', icon: 'traffic-cone', onlyRoads: true, ramp: 'heat' },
  { id: 'lv', name: 'Land value', icon: 'gauge', ramp: 'value' },
  { id: 'pol', name: 'Pollution', icon: 'cloud', ramp: 'heat', skipZero: true },
  { id: 'noise', name: 'Noise', icon: 'volume-2', ramp: 'heat', skipZero: true },
  { id: 'fire', name: 'Fire cover', icon: 'flame', ramp: 'cover', skipZero: true },
  { id: 'health', name: 'Health cover', icon: 'heart-pulse', ramp: 'cover', skipZero: true },
  { id: 'school', name: 'Schools', icon: 'graduation-cap', ramp: 'cover', skipZero: true },
  { id: 'park', name: 'Parks', icon: 'trees', ramp: 'cover', skipZero: true },
  { id: 'bus', name: 'Bus cover', icon: 'bus', ramp: 'cover', skipZero: true },
  { id: 'transit', name: 'Stations', icon: 'train-front', ramp: 'cover', skipZero: true },
  // R7: where power and water reach (drawn from the page's own copy of the map: green has it, red does not)
  { id: 'power', name: 'Power', icon: 'zap', ramp: 'onoff', skipZero: true, bit: 1, ends: ['Without', 'Has power'] },
  { id: 'water', name: 'Water', icon: 'droplet', ramp: 'onoff', skipZero: true, bit: 2, ends: ['Without', 'Has water'] },
];
export const RAMPS = {
  heat: t => [Math.round(60 + 195 * t), Math.round(200 - 140 * t), Math.round(90 - 60 * t)],
  value: t => [Math.round(220 - 170 * t), Math.round(80 + 140 * t), Math.round(120 + 60 * t)],
  cover: t => [Math.round(60 + 20 * t), Math.round(140 + 100 * t), Math.round(200 + 40 * t)],
  onoff: t => t > 0.5 ? [70, 214, 140] : [255, 96, 96],
};

export function createPanels(app) {
  const { mirror, windows, T, D } = app;
  const open = (o) => windows.open(o);
  let live = [];       // windows that redraw on change: [{ w, sig }]
  const follow = (w, sig) => { live.push({ w, sig, last: sig() }); };

  function bar(frac, warn = 0.85) { const f = Math.max(0, Math.min(1, frac)); return `<div class="rb-bar${frac > 1 ? ' bad' : frac >= warn ? ' warn' : ''}"><i style="width:${f * 100}%"></i></div>`; }
  const demandRow = (name, v, col) => `<div class="rb-slider"><span>${name}</span>${`<div class="rb-bar"><i style="width:${Math.abs(v) * 100}%;background:${v < 0 ? 'var(--rb-coral)' : col}"></i></div>`}<b>${v > 0 ? '+' : ''}${fmt(v * 100, { decimals: 0 })}</b></div>`;

  // ---------------------------------------------------------------- the town card
  function town(tid = app.hud.townId) {
    const w = open({ id: 'town', title: 'Town', size: 'narrow', tabs: [{ id: 'overview', label: 'Overview' }, { id: 'reach', label: 'Reach & links' }, { id: 'taxes', label: 'Taxes' }, { id: 'towns', label: 'All towns' }],
      render(body, tab, win) {
        const t = mirror.towns[tid];
        if (!t) return `<p class="rb-note">Buy a land tile and place a Town Hall to found your first town.</p>`;
        win.heading = t.name;
        if (tab === 'overview') {
          return `<div class="rb-kv"><span>People</span><b>${fmt(t.pop)}</b><span>Jobs</span><b>${fmt(t.jobs)}</b><span>Workers</span><b>${fmt(t.workers)}</b><span>Founded</span><b>${dateOf(T, t.founded)}</b><span>Owner</span><b>${esc(mirror.players[t.owner]?.name)}</b></div>
            <div class="rb-h3">Demand</div>${demandRow('Homes', t.demand.r, 'var(--rb-res)')}${demandRow('Shops', t.demand.c, 'var(--rb-com)')}${demandRow('Industry', t.demand.i, 'var(--rb-ind)')}
            <div class="rb-h3">Known for</div><div>${t.spec?.length ? t.spec.map(s => `<span class="rb-tag">${SPEC_NAMES[s]}</span>`).join('') : '<span class="rb-note">Nothing yet — towns earn a specialty from what they build and the land they stand on.</span>'}</div>
            <div class="rb-h3">This month</div><div class="rb-kv"><span>Taxes</span><b class="rb-good">${money(t.month?.income || 0)}</b>${t.month?.grant ? `<span>New-town grant</span><b class="rb-good">${money(t.month.grant)}</b>` : ''}<span>Upkeep</span><b class="rb-badtxt">${money(-(t.month?.upkeep || 0))}</b>${t.month?.services ? `<span>City services</span><b class="rb-badtxt">${money(-t.month.services)}</b>` : ''}<span>Research</span><b>${fmt(t.research || 0)} a month</b>${t.goods ? `<span>Goods by rail</span><b>${fmt(t.goods)} loads a month</b>` : ''}</div>
            ${t.owner === app.pid ? `<button class="rb-btn rb-small" data-rename>${icon('sparkles', 16)}Rename</button>` : ''}`;
        }
        if (tab === 'reach') {
          const nx = nextReach(mirror, t), rp = t.reachParts || { own: 0, links: 0, outside: 0 };
          const links = (t.links || []).slice().sort((a, b) => b.q - a.q);
          return `<p class="rb-note">Reach is how many people a town can draw on. Bigger buildings open with it.</p>
            <div class="rb-kv"><span>Own people × ${fmt(T.reachOwnShare)}</span><b>${fmt(Math.round(rp.own))}</b><span>Linked towns</span><b>${fmt(Math.round(rp.links))}</b><span>Outside links</span><b>${fmt(Math.round(rp.outside))}</b><span><b>Reach</b></span><b class="rb-good">${fmt(t.reach)}</b></div>
            ${nx ? `<div class="rb-h3">${nx.name} at ${fmt(nx.at)}</div>${bar(t.reach / nx.at, 2)}` : '<div class="rb-h3 rb-good">Everything is open to this town</div>'}
            <div class="rb-h3">Links</div>
            ${links.length ? `<div class="rb-list">${links.map(l => { const o = mirror.towns[l.town]; return `<div class="rb-li">${icon(l.mode === 'road' ? 'route' : l.mode === 'ferry' ? 'ship' : l.mode === 'air' ? 'plane' : 'train-front', 18)}<div class="rb-grow"><b>${esc(o?.name)}</b><small>${MODE_NAMES[l.mode] || l.mode} · ${fmt(o?.pop || 0)} people</small></div><b>${pct(l.q)}</b></div>`; }).join('')}</div>`
              : `<p class="rb-note">No links yet. A road to another town counts a little; a rail line counts a lot.</p>`}
            ${t.outside ? `<p class="rb-note">${icon('globe', 14)} Linked to the outside by road (${pct(t.outside)}).</p>` : ''}`;
        }
        if (tab === 'taxes') {
          const mine = t.owner === app.pid || mirror.options.sharedMoney;
          const row = (k, name) => `<div class="rb-slider"><span>${name}</span><input type="range" min="0" max="20" step="1" value="${t.tax[k]}" data-tax="${k}" ${mine ? '' : 'disabled'}><b>${t.tax[k]}%</b></div>`;
          return `${row('r', 'Homes')}${row('c', 'Shops')}${row('i', 'Industry')}<p class="rb-note">Above 9 % people and firms want to come less; below it, more.</p>`;
        }
        if (tab === 'towns') {
          return `<div class="rb-list">${mirror.towns.map(o => `<button class="rb-li rb-btn" data-goto="${o.id}" style="justify-content:flex-start">${icon('landmark', 18)}<span class="rb-grow" style="text-align:left"><b>${esc(o.name)}</b><small>${fmt(o.pop)} people · Reach ${fmt(o.reach)} · ${esc(mirror.players[o.owner]?.name)}</small></span></button>`).join('') || '<p class="rb-note">No towns yet.</p>'}</div>`;
        }
      } });
    w.el.addEventListener('input', e => { const k = e.target.dataset.tax; if (k) { e.target.parentElement.querySelector('b').textContent = e.target.value + '%'; } });
    w.el.addEventListener('change', e => { const k = e.target.dataset.tax; if (k) app.host.command({ type: 'tax', town: tid, kind: k, value: +e.target.value }); });
    w.el.addEventListener('click', async e => {
      const g = e.target.closest('[data-goto]'); if (g) { const o = mirror.towns[+g.dataset.goto]; w.close(); app.view.flyTo(o.hall[0], o.hall[1], 60); return; }
      if (e.target.closest('[data-rename]')) { const { askText } = await import('../../../../shared/dialog.js'); const n = await askText({ title: 'Rename town', value: mirror.towns[tid].name, maxLength: 28 }); if (n) { const r = await app.host.command({ type: 'rename', town: tid, name: n }); if (!r.ok) app.toast(r.why, 'bad'); w.render(); } }
    });
    follow(w, () => JSON.stringify(mirror.towns[tid] || null).length + '|' + Math.floor(mirror.day / 30));
    return w;
  }

  // ---------------------------------------------------------------- budget
  function budget() {
    const w = open({ id: 'budget', title: 'Money', size: 'narrow', render() {
      const b = mirror.budget?.[app.pid] || {};
      const log = (mirror.log || []).slice(-1);
      const mine = mirror.towns.filter(t => t.owner === app.pid || mirror.options.sharedMoney);
      return `<div class="rb-kv"><span>${mirror.options.sharedMoney ? 'Shared purse' : 'Your money'}</span><b class="rb-warntxt">${money(mirror.money(app.pid))}</b><span>Next payday</span><b>${30 - (mirror.day % 30)} days</b></div>
        ${bar((mirror.day % 30) / 30, 2)}
        <div class="rb-h3">Last month</div>
        <div class="rb-kv"><span>Taxes and grants</span><b class="rb-good">${money(b.income || 0)}</b><span>Buildings' upkeep</span><b class="rb-badtxt">${money(-(b.upkeep || 0))}</b><span>Roads</span><b class="rb-badtxt">${money(-(b.roads || 0))}</b>${b.services ? `<span>City services</span><b class="rb-badtxt">${money(-b.services)}</b>` : ''}<span><b>Each month</b></span><b class="${(b.net || 0) >= 0 ? 'rb-good' : 'rb-badtxt'}">${money(b.net || 0)}</b></div>
        ${b.services ? `<p class="rb-note">City services — street lights, bins, police — are free for a town's first ${fmt(T.servicesFreePop)} people, then cost more a head as the town grows and in each later age.</p>` : ''}<div class="rb-h3">By town</div>
        <div class="rb-list">${mine.map(t => `<div class="rb-li"><div class="rb-grow"><b>${esc(t.name)}</b><small>${fmt(t.pop)} people · taxes ${t.tax.r}/${t.tax.c}/${t.tax.i} %</small></div><b class="${(t.month?.net || 0) >= 0 ? 'rb-good' : 'rb-badtxt'}">${money(t.month?.net || 0)}</b></div>`).join('') || '<p class="rb-note">No towns yet.</p>'}</div>`;
    } });
    follow(w, () => String(Math.floor(mirror.day / 30)) + mirror.money(app.pid));
  }

  // ---------------------------------------------------------------- data views
  function views() {
    const w = open({ id: 'views', title: 'Views', size: 'narrow', render() {
      const cur = app.viewId || 'none', v = VIEWS.find(x => x.id === cur);
      return `<div class="rb-views">${VIEWS.map(x => `<button class="rb-btn rb-small" data-view="${x.id}" aria-pressed="${x.id === cur}">${icon(x.icon, 18)}${x.name}</button>`).join('')}</div>
        ${v && v.ramp ? `<div class="rb-legend"><span>${v.ends?.[0] || 'Low'}</span><i style="background:linear-gradient(90deg, rgb(${RAMPS[v.ramp](0)}), rgb(${RAMPS[v.ramp](0.5)}), rgb(${RAMPS[v.ramp](1)}))"></i><span>${v.ends?.[1] || 'High'}</span></div>` : ''}`;
    } });
    w.el.addEventListener('click', e => { const b = e.target.closest('[data-view]'); if (b) { app.setView(b.dataset.view); w.render(); } });
  }

  // ---------------------------------------------------------------- land tile card
  function parcel(pi) {
    const w = open({ id: 'parcel', title: 'Land tile', size: 'narrow', render() {
      const P = mirror.parcels[pi], wp = mirror.world.parcels[pi];
      const price = parcelPrice(mirror, app.pid, pi), can = mirror.money(app.pid) >= price;
      const owner = P.owner ? mirror.players[P.owner] : null, town = P.town >= 0 ? mirror.towns[P.town] : null;
      const firstTown = !mirror.towns.some(t => t.owner === app.pid);
      let foot = '';
      if (!P.owner && wp.trait !== 'water') foot = `<button class="rb-btn rb-primary rb-block" data-buy ${can ? '' : 'disabled'}>${icon('coins', 18)}Buy for ${money(price)}</button>${can ? '' : `<p class="rb-note rb-badtxt">You have ${money(mirror.money(app.pid))}.</p>`}`;
      else if (P.owner === app.pid && P.town < 0) foot = `<button class="rb-btn rb-primary rb-block" data-hall>${icon('landmark', 18)}Place a Town Hall here</button>`;
      return `<div class="rb-kv"><span>Land</span><b>${TRAIT_NAMES[wp.trait] || wp.trait}${wp.priceX !== 1 && wp.trait !== 'water' ? ` <small class="${wp.priceX < 1 ? 'rb-good' : 'rb-warntxt'}">price × ${fmt(wp.priceX, { decimals: 1 })}</small>` : ''}</b><span>Owner</span><b>${owner ? esc(owner.name) : 'Nobody'}</b><span>Town</span><b>${town ? esc(town.name) : '—'}</b>${!P.owner ? `<span>Price</span><b class="rb-warntxt">${money(price)}</b>` : ''}</div>
        ${!P.owner && !firstTown && !mirror.parcels.some((q, j) => q.owner === app.pid && q.town >= 0 && Math.abs((j % PN) - (pi % PN)) + Math.abs(Math.floor(j / PN) - Math.floor(pi / PN)) === 1) ? `<p class="rb-note">${icon('sparkles', 14)} Away from your towns: half price, and a new town here earns a grant for its first year.</p>` : ''}
        ${foot}
        ${P.owner === app.pid && mirror.order.length > 1 ? `<div class="rb-h3">Who may build here</div><div class="rb-list">${mirror.order.filter(id => id !== app.pid).map(id => `<label class="rb-li"><span class="rb-grow">${esc(mirror.players[id].name)}</span><input type="checkbox" data-share="${id}" ${P.access.includes(id) ? 'checked' : ''}></label>`).join('')}</div>` : ''}`;
    } });
    w.el.addEventListener('click', async e => {
      if (e.target.closest('[data-buy]')) { const r = await app.host.command({ type: 'buy', parcel: pi }); if (!r.ok) app.toast(r.why, 'bad'); else { app.sound('buy'); app.terrain.paintParcels(app.pid); } w.render(); }
      if (e.target.closest('[data-hall]')) { w.close(); app.hud.setGroup('services'); app.tools.set({ kind: 'place', id: 'townhall' }); app.hud.opts(); const x = (pi % PN) * 32 + 16, z = Math.floor(pi / PN) * 32 + 16; app.view.flyTo(x, z, 70); }
    });
    w.el.addEventListener('change', async e => { const s = e.target.dataset.share; if (s) await app.host.command({ type: 'share', parcel: pi, who: s, on: e.target.checked }); });
    follow(w, () => JSON.stringify(mirror.parcels[pi]) + mirror.money(app.pid));
  }

  // ---------------------------------------------------------------- inspector
  function inspect(p) {
    const i = p.tz * N + p.tx;
    if (i < 0 || i >= N * N) return;
    const bid = mirror.bld[i];
    if (bid >= 0 && mirror.buildings[bid]) return building(bid);
    const W = mirror.world, z = mirror.zone[i], pi = parcelOf(p.tx, p.tz), P = mirror.parcels[pi];
    open({ id: 'inspect', title: W.water[i] ? (['', 'Sea', 'Lake', 'River'][W.water[i]]) : mirror.road[i] ? ['', 'Street', 'Avenue', 'Highway'][mirror.road[i]] : z ? `${ZONE_NAMES[zoneOf(z)]} zone` : LAND_NAMES[W.land[i]], size: 'narrow', render() {
      const lv = mirror.maps.lv?.[i] ?? 0, tr = mirror.maps.traffic?.[i] ?? 0;
      return `<div class="rb-kv">
        ${mirror.road[i] ? `<span>Traffic</span><b>${pct(tr / 128)} of capacity</b><span>Kind</span><b>${['On the ground', 'Bridge', 'Tunnel'][mirror.struct[i]]}</b>` : ''}
        ${z ? `<span>Wanted density</span><b>${['', 'Low', 'Medium', 'High'][denOf(z)]}</b><span>Power</span><b class="${mirror.util[i] & 1 ? 'rb-good' : 'rb-badtxt'}">${mirror.util[i] & 1 ? 'Yes' : 'No'}</b><span>Water</span><b class="${mirror.util[i] & 2 ? 'rb-good' : 'rb-warntxt'}">${mirror.util[i] & 2 ? 'Yes' : 'No'}</b>` : ''}
        <span>Land value</span><b>${fmt(lv)}</b><span>Height</span><b>${fmt(Math.round(W.H[p.tz * (N + 1) + p.tx]))} m</b><span>Land tile</span><b>${P.owner ? esc(mirror.players[P.owner]?.name) : 'For sale'}</b></div>
        ${z && !(mirror.util[i] & 1) ? '<p class="rb-note rb-badtxt">Nothing grows without power. A plant has to stand within 3 tiles of this zone or of a street that leads here.</p>' : ''}`;
    } });
  }
  function building(id) {
    const w = open({ id: 'inspect', title: 'Building', size: 'narrow', render(body, tab, win) {
      const b = mirror.buildings[id];
      if (!b) return '<p class="rb-note">It is gone.</p>';
      const D0 = b.civic ? D.byId[b.kind] : null;
      win.heading = D0 ? D0.name : `${KIND_NAMES[b.kind][b.lvl]}`;
      const town = mirror.towns[b.town];
      const state = b.s === BST.BUILDING ? '<span class="rb-tag amber">Being built</span>' : b.s === BST.ABANDONED ? '<span class="rb-tag" style="color:var(--rb-coral)">Empty</span>' : b.s === BST.FIRE ? '<span class="rb-tag" style="color:var(--rb-coral)">On fire</span>' : '';
      let rows = `<span>Town</span><b>${esc(town?.name || '—')}</b><span>Age</span><b>${D.ages[b.age]?.name}</b>`;
      if (!b.civic) rows += `<span>${b.kind === 'res' ? 'People' : 'Jobs'}</span><b>${fmt(b.kind === 'res' ? b.pop : b.jobs)} of ${fmt(b.cap)}</b><span>Storeys</span><b>${fmt(b.st)}</b><span>Density</span><b>${LEVEL_NAMES[b.lvl]}</b>`;
      if (D0?.power) rows += `<span>Makes</span><b>${fmt(D0.power)} MW</b>`;
      if (D0?.water) rows += `<span>Pumps</span><b>${fmt(D0.water)} kL a day</b><span>Enough for</span><b>${fmt(Math.round(D0.water / 0.06 / 100) * 100)} people</b>`;
      if (D0?.cover) rows += Object.entries(D0.cover).filter(([k]) => k !== 'civic').map(([k, r]) => `<span>Covers (${k})</span><b>${fmt(Math.round((k === 'fire' ? fireRadius(mirror, D0) : r) * 16))} m</b>`).join('');
      if (D0?.upkeep) rows += `<span>Upkeep</span><b>${money(D0.upkeep)} a month</b>`;
      rows += `<span>Power</span><b class="${b.pw ? 'rb-good' : 'rb-badtxt'}">${b.pw ? 'Yes' : 'No'}</b><span>Water</span><b class="${b.wt ? 'rb-good' : 'rb-warntxt'}">${b.wt ? 'Yes' : 'No'}</b>`;
      let grow = '';
      if (!b.civic && town) {
        const i0 = b.z * N + b.x, want = levelFor(mirror, town, { res: 1, com: 2, ind: 3 }[b.kind], denOf(mirror.zone[i0]) || 1, !!b.wt);
        const nx = nextReach(mirror, town);
        if (want > b.lvl) grow = `<p class="rb-note rb-good">${icon('trending-up', 14)} Can grow to ${LEVEL_NAMES[want]} when demand allows.</p>`;
        else if (!b.wt && b.lvl === 1) grow = `<p class="rb-note rb-warntxt">Needs water to grow bigger than ${LEVEL_NAMES[1].toLowerCase()} density.</p>`;
        else if (denOf(mirror.zone[i0]) <= b.lvl && b.lvl < 3) grow = `<p class="rb-note">Zoned ${['', 'low', 'medium', 'high'][denOf(mirror.zone[i0])]} density — rezone higher to let it grow.</p>`;
        else if (nx) grow = `<p class="rb-note">${nx.name} open at Reach ${fmt(nx.at)} (${esc(town.name)}: ${fmt(town.reach)}). Link towns to raise it.</p>`;
      }
      return `${state}<div class="rb-kv">${rows}</div>${grow}`;
    } });
    follow(w, () => JSON.stringify(mirror.buildings[id] || null));
  }

  // ---------------------------------------------------------------- power / water
  function utility(kind) {
    const w = open({ id: 'util', title: kind === 'power' ? 'Power' : 'Water', size: 'narrow', render() {
      const unit = kind === 'power' ? 'MW' : 'kL a day';
      const grids = (mirror.grids || []).filter(G => G[kind].supply || G[kind].use > 2);
      if (!grids.length) return `<p class="rb-note">No ${kind === 'power' ? 'power plants' : 'water'} yet.</p>`;
      return grids.map(G => {
        const g = G[kind], r = g.supply ? g.use / g.supply : 2;
        const names = G.towns.map(t => mirror.towns[t]?.name).filter(Boolean).join(', ') || 'No town';
        return `<div class="rb-h3">${icon(kind === 'power' ? 'zap' : 'droplet', 16)}${esc(names)}</div>
          <div class="rb-kv"><span>Used</span><b>${fmt(Math.round(g.use))} ${unit}</b><span>Made</span><b>${fmt(Math.round(g.supply))} ${unit}</b></div>${bar(r)}
          ${r > 1 ? `<p class="rb-note rb-badtxt">${pct(1 - 1 / r)} of buildings go without. Build more, or link this grid to another by road or rail.</p>` : r >= 0.85 ? '<p class="rb-note rb-warntxt">Nearly full — build more before it runs out.</p>' : ''}`;
      }).join('') + `<p class="rb-note">${kind === 'power' ? 'Power' : 'Water'} runs along roads, rails and zoned land: towns joined by a road or rail line share one grid.</p>`;
    } });
    follow(w, () => JSON.stringify(mirror.grids || []).length + '|' + Math.floor(mirror.day / 30));
  }

  // ---------------------------------------------------------------- ages
  function ages() {
    let plan = null;
    const w = open({ id: 'ages', title: 'Ages', size: 'narrow', render() {
      const year = T.startYear + Math.floor(mirror.day / 360), rp = mirror.researchParts || { towns: 0, links: 0 };
      const P = plan = planFor(app);
      // R8 — the road to the next age: when it comes either way, and what would bring it sooner (a waiting player
      // had a date and nothing to do about it)
      const road = !P ? '' : `<div class="rb-road">
          <div class="rb-h3">${icon('sparkles', 16)}The road to the ${P.next.name}</div>
          <p class="rb-road-say">${headline(app, P)}</p>
          <div class="rb-road-two">
            <div class="${P.first === 'research' ? 'first' : ''}"><small>By research</small><b>${P.byResearch === Infinity ? 'Never' : monthName(mirror, P.byResearch)}</b><small>${fmt(P.research)} of ${fmt(P.next.research)} · +${fmt(P.rate)} a month</small></div>
            <div class="${P.first === 'calendar' ? 'first' : ''}"><small>By the calendar</small><b>${monthName(mirror, P.byCalendar)}</b><small>in ${span(P.byCalendar)}</small></div>
          </div>
          ${P.moves.length ? `<div class="rb-h3">What would bring it sooner</div><div class="rb-list">${P.moves.map((m, i) => { const t = moveText(app, P, m); return `<button class="rb-li rb-btn rb-move${t.locked ? ' locked' : ''}" data-move="${i}">${icon(t.locked ? 'lock' : t.icon, 20)}<span class="rb-grow"><b>${esc(t.title)}</b><small>${esc(t.sub)}</small>${t.locked ? `<small class="rb-warntxt">${esc(t.locked)}</small>` : t.gain ? `<small class="${m.sooner > 0 ? 'rb-good' : ''}">${esc(t.gain)}</small>` : ''}</span>${icon('chevron-right', 16)}</button>`; }).join('')}</div>${P.together ? `<p class="rb-note rb-good">${icon('trending-up', 14)} ${esc(togetherText(app, P))}</p>` : ''}` : ''}
        </div>`;
      return `${road}<div class="rb-h3">${icon('flask-conical', 16)}Research</div><div class="rb-kv"><span>So far</span><b>${fmt(mirror.research)}</b><span>This month</span><b>+${fmt(mirror.researchMonth || 0)}</b><span>From towns and their labs</span><b>${fmt(rp.towns)}</b><span>From links between towns</span><b class="rb-good">${fmt(rp.links)}</b></div>
        <div class="rb-h3">${icon('calendar', 16)}The four ages</div><div class="rb-list">${D.ages.map(a => {
          const done = mirror.age >= a.id, cur = mirror.age === a.id;
          return `<div class="rb-li" style="${cur ? 'border-color:var(--rb-mint)' : ''}"><div class="rb-grow"><b>${a.name}</b><small>${a.blurb}</small>${!done ? `<small>Arrives in ${a.year} or at ${fmt(a.research)} research</small>${bar(Math.max(mirror.research / a.research, (year - T.startYear) / (a.year - T.startYear)), 2)}` : ''}</div>${done ? icon('check', 18) : ''}</div>`;
        }).join('')}</div>
        <p class="rb-note">Every passenger travelling between your towns brings ideas home. A lone town waits for the calendar.</p>`;
    } });
    w.el.addEventListener('click', (e) => { const b = e.target.closest('[data-move]'); if (!b || !plan) return; const m = plan.moves[+b.dataset.move]; if (!m) return; w.close(); doMove(app, m); });
    follow(w, () => String(mirror.research) + mirror.age + '|' + Math.round(mirror.money(app.pid) / 10000));
  }

  return {
    town, budget, views, parcel, inspect, building, utility, ages,
    refresh() {
      live = live.filter(l => l.w.open);
      for (const l of live) { const s = l.sig(); if (s !== l.last) { l.last = s; l.w.render(); } }
    },
  };
}
