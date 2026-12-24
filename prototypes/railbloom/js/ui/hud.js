// The in-game HUD, phone first: the top bar (☰, town, money with its payday bar, date + age), the row under it (demand,
// Reach, power / water pills — placed from the bar's measured height, lessons 14), the right column (council, feed,
// views, speed), the tool dock with its options row, the ghost's status line, the touch Build / Cancel bar and the
// one-line guide to the next step.
import { icon } from './icons.js';
import { fmt, pct } from '../../../../shared/format.js';
import { tip } from '../../../../shared/tooltip.js';
import { ZONE, zoneOf, MONTH_NAMES, DAYS_PER_MONTH } from '../sim/consts.js';
import { parcelOf, N, LAND_KEY } from '../sim/worldgen.js';
import { nextReach, burntLastYear } from '../sim/growth.js';
import { MILESTONES } from '../sim/towns.js';
import { shortfalls, shortText, lateGoal, fireText } from './short.js';
import { retiredWhy } from '../sim/build.js';
import { SERVICE_REACH } from '../sim/utilities.js';
import { graphOf } from '../sim/rail.js';
import { planFor, moveText } from './ageplan.js';
import { monthName, span } from '../sim/ageplan.js';

export const money = n => (n < 0 ? '−₡' : '₡') + fmt(Math.abs(Math.round(n)));
export const short = n => { const a = Math.abs(n); const s = a >= 1e6 ? fmt(a / 1e6, { decimals: 2 }) + 'M' : a >= 1e4 ? fmt(a / 1e3, { decimals: 0 }) + 'k' : fmt(Math.round(a)); return (n < 0 ? '−' : '') + s; };
export function dateOf(T, day) { const y = T.startYear + Math.floor(day / 360), m = Math.floor((day % 360) / DAYS_PER_MONTH); return `${MONTH_NAMES[m]} ${y}`; }

const TOOLS = [
  { id: 'land', label: 'Land', icon: 'map' },
  { id: 'roads', label: 'Roads', icon: 'route' },
  { id: 'rail', label: 'Rail', icon: 'train-front' },
  { id: 'zones', label: 'Zones', icon: 'square-dashed' },
  { id: 'utility', label: 'Power', icon: 'zap' },
  { id: 'services', label: 'Services', icon: 'heart-pulse' },
  { id: 'clear', label: 'Clear', icon: 'eraser' },
];

export function createHud(app) {
  const { mirror, T, D } = app;
  const root = document.getElementById('hud');
  root.hidden = false;
  root.innerHTML = `
    <div class="rb-top" data-top>
      <button class="rb-chip rb-round" data-act="menu" aria-label="Menu">${icon('menu', 22)}</button>
      <button class="rb-chip rb-town" data-act="town"><span data-town-name><b>—</b></span>${icon('chevron-down', 16)}</button>
      <button class="rb-chip rb-money" data-act="budget"><b data-money>₡0</b><div class="rb-pay"><i data-pay></i></div><small data-net></small></button>
      <div class="rb-chip rb-date" data-act="ages"><b data-date></b><small data-age></small></div>
      <div class="rb-spacer"></div>
    </div>
    <div class="rb-sub" data-sub>
      <button class="rb-pill" data-act="demand"><span class="rb-rci" data-rci>${[['Homes', 'res'], ['Shops', 'com'], ['Industry', 'ind']].map(([n, c]) => `<span class="rb-rci-col"><i style="color:var(--rb-${c})"><u></u></i><small>${n}</small></span>`).join('')}</span></button>
      <button class="rb-pill rb-reach" data-act="reach">${icon('users', 16)}<b data-reach>0</b><small data-reach-next></small></button>
      <button class="rb-pill" data-act="power" data-power hidden>${icon('zap', 16)}<span></span></button>
      <button class="rb-pill" data-act="water" data-water hidden>${icon('droplet', 16)}<span></span></button>
      <button class="rb-pill rb-when" data-act="ages">${icon('calendar', 16)}<span data-when></span></button>
    </div>
    <div class="rb-key" data-key hidden></div>
    <div class="rb-side" data-side>
      <button class="rb-chip" data-act="council" aria-label="Council">${icon('users', 22)}<span class="rb-badge" data-badge-council hidden></span></button>
      <button class="rb-chip" data-act="feed" aria-label="Citywire">${icon('message-circle', 22)}<span class="rb-badge" data-badge-feed hidden></span></button>
      <button class="rb-chip" data-act="views" aria-label="Views">${icon('layers', 22)}</button>
      <button class="rb-chip" data-act="drive" aria-label="Take the wheel">${icon('car', 22)}</button>
      <div class="rb-speed" data-speed>
        <button data-speed-v="0" aria-label="Pause">${icon('pause', 16)}</button>
        <button data-speed-v="1" aria-label="Normal speed">${icon('play', 16)}</button>
        <button data-speed-v="2" aria-label="Fast">×2</button>
        <button data-speed-v="4" aria-label="Fastest">×4</button>
      </div>
    </div>
    <button class="rb-guide" data-guide hidden></button>
    <div class="rb-status" data-status hidden></div>
    <div class="rb-confirm" data-confirm hidden></div>
    <div class="rb-dock" data-dock>
      <div class="rb-opts" data-opts></div>
      <nav class="rb-tools" data-tools>${TOOLS.map(t => `<button class="rb-tool" data-tool="${t.id}" aria-pressed="false">${icon(t.icon, 22)}<span>${t.label}</span></button>`).join('')}</nav>
    </div>`;
  const $ = s => root.querySelector(s);
  const top = $('[data-top]'), sub = $('[data-sub]'), side = $('[data-side]'), dock = $('[data-dock]');
  tip($('[data-act=demand]'), 'What the town wants built: a bar above the line means zone more of it, below the line means too much');

  // ---- placing rows from measured sizes (never fixed pixels)
  function layout() {
    const th = top.getBoundingClientRect().bottom;
    document.documentElement.style.setProperty('--rb-top-h', `${Math.round(th + 6)}px`);
    side.style.top = `${Math.round(th + 6)}px`;
    const db = dock.getBoundingClientRect().top;
    // the status line stands above the Build / Cancel bar when both show (R7: on a phone the bar covered it)
    const cb = $('[data-confirm]'), lift = cb.hidden ? 0 : cb.offsetHeight + 6;
    cb.style.bottom = `${Math.round(innerHeight - db + 8)}px`;
    $('[data-status]').style.bottom = `${Math.round(innerHeight - db + 8 + lift)}px`;
    $('[data-guide]').style.bottom = `${Math.round(innerHeight - db + 8)}px`;
    // the Land view's key sits under the pills and must end above the guide line (a short phone: 390 × 664) — it
    // drops its notes, then its foot line, until it fits
    const key = $('[data-key]');
    key.style.top = `${Math.round(Math.max(th, sub.getBoundingClientRect().bottom) + 6)}px`;
    key.classList.remove('rb-key-tight', 'rb-key-tighter', 'rb-key-yield');
    if (!key.hidden && !key.classList.contains('rb-key-shut')) {
      // R10: an advisor's bubble that shares the key's columns (a phone) goes UNDER the key, so the key leaves it room:
      // its notes go, then its foot line, and on a short phone it folds to its heading while the bubble is up
      const bub = document.querySelector('.rb-bubble')?.getBoundingClientRect(), kr = key.getBoundingClientRect();
      const room = bub && bub.left < kr.right && bub.right > kr.left ? bub.height + 6 : 0;
      const floor = Math.min(db, ...['[data-guide]', '[data-status]', '[data-confirm]'].map(q => $(q)).filter(e => !e.hidden && e.offsetHeight).map(e => e.getBoundingClientRect().top)) - 8 - room;
      for (const c of ['rb-key-tight', 'rb-key-tighter', ...(room ? ['rb-key-yield'] : [])]) if (key.getBoundingClientRect().bottom > floor) key.classList.add(c);
    }
    app.council?.place?.();          // …and the bubble takes its place under it (also when the key opens after the bubble)
  }
  new ResizeObserver(layout).observe(top); new ResizeObserver(layout).observe(dock); new ResizeObserver(layout).observe(sub); new ResizeObserver(layout).observe($('[data-guide]'));
  addEventListener('resize', layout);

  // ---- which town the bar shows: the one under the camera, else your first
  let townId = -1;
  function pickTown() {
    const { rig } = app.view;
    const p = mirror.parcels[parcelOf(Math.max(0, Math.min(N - 1, Math.floor(rig.tx))), Math.max(0, Math.min(N - 1, Math.floor(rig.tz))))];
    if (p && p.town >= 0) return p.town;
    const mine = mirror.towns.find(t => t.owner === app.pid);
    return mine ? mine.id : (mirror.towns[0]?.id ?? -1);
  }

  // ---- R9: the Land view's key — what each colour on the map is and what it does to a land tile's price. Open by
  // default in the Land view; the ✕ folds it to a "Map key" button (kept on this device).
  const keyEl = $('[data-key]');
  function landKey() {
    const show = group === 'land';
    keyEl.hidden = !show;
    if (!show) return;
    if (app.settings.landKey === false) { keyEl.className = 'rb-key rb-key-shut'; keyEl.innerHTML = `<button class="rb-pill" data-keytoggle>${icon('map', 16)}Map key</button>`; return; }
    const owned = mirror.parcels.filter(q => q.owner === app.pid).length, base = Math.round(T.parcelBase * Math.pow(T.parcelGrowth, owned) / 100) * 100;
    const x = v => v === 1 ? '× 1' : `× ${fmt(v, { decimals: 1 })}`;
    keyEl.className = 'rb-key';
    keyEl.innerHTML = `<div class="rb-key-h"><b>Map key</b><span>price of a land tile</span><button class="rb-key-x" data-keytoggle aria-label="Hide the map key">${icon('x', 18)}</button></div>`
      + LAND_KEY.map(r => `<div class="rb-key-r"><i style="background:rgb(${r.rgb.join(',')})"></i><span><b>${r.name}</b><small>${r.note}</small></span><em class="${r.priceX < 1 ? 'rb-good' : r.priceX > 1 ? 'rb-warntxt' : ''}">${x(r.priceX)}</em></div>`).join('')
      + `<p class="rb-key-f">× 1 is ${money(base)} now${owned ? ` (each tile you own adds ${fmt(Math.round((T.parcelGrowth - 1) * 100))} %). Away from your towns: half price` : ''}. A tile mostly under water is not for sale.</p>`;
  }
  keyEl.addEventListener('click', (e) => { if (!e.target.closest('[data-keytoggle]')) return; app.settings.landKey = app.settings.landKey === false; app.saveSettings?.(); landKey(); layout(); });
  mirror.on('event', (e) => { if (e.kind === 'buy' && group === 'land') { landKey(); layout(); } });

  // ---- tools and their options
  let group = null, zoneDen = 3;
  function setGroup(g) {
    group = group === g ? null : g;
    root.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tool === group)));
    app.terrain.setGrid(group && group !== 'land' ? 0.55 : 0);
    app.terrain.setLandMode(group === 'land');
    if (group === 'land') app.terrain.paintParcels(app.pid);
    if (group === 'land') app.tools.set({ kind: 'buy' });
    else if (group === 'clear') app.tools.set({ kind: 'clear' });
    else if (group === 'roads') app.tools.set({ kind: 'road', road: app.tools.tool.road || 1 });
    else if (group === 'zones') app.tools.set({ kind: 'zone', zone: app.tools.tool.zone ?? ZONE.RES, den: zoneDen });
    else if (group === 'rail') app.tools.set(app.rail ? app.rail.toolFor() : { kind: 'look' });
    else app.tools.set({ kind: 'look' });
    opts();
    landKey();
    guide(true);
    layout();
  }
  function optBtn(id, title, sub, { pressed = false, locked = '', swatch = '', ic = '', fresh = false } = {}) {
    return `<button class="rb-opt${locked ? ' locked' : ''}" data-opt="${id}" aria-pressed="${pressed}">${swatch ? `<i class="rb-sw" style="background:${swatch}"></i>` : ic ? icon(ic, 20) : ''}<span><b>${title}${fresh ? '<em class="rb-fresh">New</em>' : ''}</b><small>${locked || sub}</small></span></button>`;
  }
  function buildingOpts(groups) {
    const t = app.tools.tool, town = mirror.towns[townId];
    // R9: what this age opened comes first and wears "New" (on a phone the Green Age's Power row began with the Coal Plant)
    const fresh = b => mirror.age > 0 && (b.age || 0) === mirror.age;
    return D.buildings.list.filter(b => groups.includes(b.group) && (b.id !== 'townhall')).sort((a, b) => (fresh(b) - fresh(a)) || (!!retiredWhy(D, a, mirror.age) - !!retiredWhy(D, b, mirror.age))).map(b => {
      // R10: a kind this age has retired stays in the row, greyed, last, with the reason (it could still be built)
      let locked = retiredWhy(D, b, mirror.age) || '';
      if (!locked && (b.age || 0) > mirror.age) locked = `Opens in the ${D.ages[b.age].name}`;
      else if (!locked && b.reach && (!town || town.reach < b.reach)) locked = `Needs Reach ${fmt(b.reach)}`;
      // what a plant or a pump gives goes beside its price (R7: nothing told a Coal Plant from Wind Turbines but the price)
      const gives = b.power > 0 ? ` · ${fmt(b.power)} MW` : b.water > 0 ? ` · ${fmt(b.water)} kL` : '';
      return optBtn('b:' + b.id, b.name, money(b.cost) + gives, { pressed: t.kind === 'place' && t.id === b.id, locked, ic: D.groupIcon[b.group], fresh: fresh(b) });
    }).join('');
  }
  function opts() {
    const el = $('[data-opts]'), t = app.tools.tool;
    let html = '';
    if (group === 'roads') html = [1, 2, 3].map(k => optBtn('road:' + k, ['', 'Street', 'Avenue', 'Highway'][k], money(T[['', 'streetCost', 'avenueCost', 'highwayCost'][k]]) + ' a tile', { pressed: t.road === k, ic: 'route' })).join('');
    else if (group === 'zones') {
      html = [[ZONE.RES, 'Homes', 'var(--rb-res)'], [ZONE.COM, 'Shops & offices', 'var(--rb-com)'], [ZONE.IND, 'Industry', 'var(--rb-ind)']].map(([z, n, c]) => optBtn('zone:' + z, n, money(T.zoneCost) + ' a tile', { pressed: t.zone === z, swatch: c })).join('')
        + optBtn('zone:0', 'Dezone', 'Free', { pressed: t.zone === 0, ic: 'x' })
        + [1, 2, 3].map(d => optBtn('den:' + d, ['', 'Low', 'Medium', 'High'][d], 'density', { pressed: zoneDen === d, ic: d === 1 ? 'house' : d === 2 ? 'building' : 'building-2' })).join('');
    }
    else if (group === 'utility') html = buildingOpts(['power', 'water']);
    else if (group === 'services') {
      const hasTown = mirror.parcels.some(p => p.owner === app.pid && p.town < 0);
      html = (hasTown || !mirror.towns.some(x => x.owner === app.pid) ? optBtn('b:townhall', 'Town Hall', 'Founds a town · free', { pressed: t.kind === 'place' && t.id === 'townhall', ic: 'landmark' }) : '') + buildingOpts(['safety', 'learn', 'parks', 'transit', 'civic']);
    }
    else if (group === 'rail' && app.rail) html = app.rail.opts();
    else if (group === 'land') { const n = mirror.parcels.filter(q => q.owner === app.pid).length; html = optBtn('land:info', n ? `${n} land tile${n > 1 ? 's' : ''} yours` : 'Land for sale', n ? 'land away from your towns is half price' : 'flat land by a river or lake suits a first town', { ic: 'map' }); }
    else if (group === 'clear') html = optBtn('clear:info', 'Drag over what to clear', money(T.bulldozeCost) + ' a tile', { ic: 'eraser' });
    if (t.kind === 'place') html += optBtn('rotate', 'Turn', 'Z key', { ic: 'rotate-cw' });
    const keep = el.scrollLeft;
    el.innerHTML = html;
    el.scrollLeft = keep;
  }
  root.addEventListener('click', (e) => {
    const tb = e.target.closest('[data-tool]');
    if (tb) { setGroup(tb.dataset.tool); return; }
    const ob = e.target.closest('[data-opt]');
    if (ob) {
      const [k, ...rest] = ob.dataset.opt.split(':'), v = rest.join(':');
      if (k === 'road') app.tools.set({ kind: 'road', road: +v });
      else if (k === 'zone') app.tools.set({ kind: 'zone', zone: +v, den: zoneDen });
      else if (k === 'den') { zoneDen = +v; app.tools.set({ kind: 'zone', zone: app.tools.tool.zone ?? ZONE.RES, den: zoneDen }); }
      else if (k === 'b') {
        const def = D.byId[v];
        if ((def.age || 0) > mirror.age) { app.toast(`${def.name} opens in the ${D.ages[def.age].name}`, 'info'); return; }
        const gone = retiredWhy(D, def, mirror.age);
        if (gone) { app.toast(`${def.name}: ${gone[0].toLowerCase()}${gone.slice(1)}. The ones standing keep running`, 'info'); return; }
        app.tools.set({ kind: 'place', id: v });
      }
      else if (k === 'rotate') app.tools.rotate();
      else if (k === 'rail') app.rail?.opt(v);
      opts();
      return;
    }
    const sp = e.target.closest('[data-speed-v]');
    if (sp) { app.setSpeed(+sp.dataset.speedV); return; }
    const a = e.target.closest('[data-act]');
    if (a) app.act(a.dataset.act, a);
  });
  addEventListener('keydown', (e) => { if (e.code === 'KeyZ' && app.tools.tool.kind === 'place' && !e.target.closest?.('input')) app.tools.rotate(); });

  // ---- status line + touch confirm bar
  const status = $('[data-status]'), confirmBar = $('[data-confirm]');
  const ui = {
    status(text, kind = 'ok') { text = text && String(text).split('\n').map(sentence).join('\n'); status.hidden = !text; $('[data-guide]').classList.toggle('rb-hide', !!text); if (text) { status.textContent = text; status.className = `rb-status ${kind}`; } },
    offer(plan) {
      confirmBar.classList.remove('rb-confirm-line');
      if (!plan) { confirmBar.hidden = true; layout(); return; }
      const ok = plan.r?.ok, cost = plan.r?.cost ?? 0;
      confirmBar.innerHTML = `<button class="rb-btn" data-c="no">${icon('x', 18)}Cancel</button>${app.tools.tool.kind === 'place' ? `<button class="rb-btn" data-c="rot" aria-label="Turn">${icon('rotate-cw', 18)}</button>` : ''}<button class="rb-btn rb-primary" data-c="yes" ${ok ? '' : 'disabled'}>${icon('check', 18)}${plan.cmd?.type === 'clear' ? 'Clear' : 'Build'}${cost ? ' ' + money(cost) : ''}</button>`;
      confirmBar.hidden = false; layout();
      confirmBar.onclick = (e) => { const c = e.target.closest('[data-c]')?.dataset.c; if (c === 'no') app.tools.cancel(); else if (c === 'yes') app.tools.commit(); else if (c === 'rot') app.tools.rotate(); };
    },
    toast: (t, k) => app.toast(t, k),
    openParcel: (pi) => app.openParcel(pi),
    toolChanged: () => { if (app.tools.tool.kind === 'look') { group = null; landKey(); root.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-pressed', 'false')); app.terrain.setGrid(0); app.terrain.setLandMode(false); opts(); } },
  };

  // ---- the guide: one line, the next useful step — and a tap on it takes you to the tool it names (R7: it used to
  // stop at "zone", just when a new player needs it: why nothing grows, what to add, the second town, the rail link)
  const pickGroup = (g) => { if (group !== g) setGroup(g); };
  const pickBuilding = (id) => { pickGroup(['power', 'water'].includes(D.byId[id].group) ? 'utility' : 'services'); app.tools.set({ kind: 'place', id }); opts(); };
  const seen = (k) => { try { return localStorage.getItem('railbloom.guide.' + k) === '1'; } catch { return false; } };
  const markSeen = (k) => { try { localStorage.setItem('railbloom.guide.' + k, '1'); } catch { /* private mode */ } };
  function guideStep() {
    const me = app.pid, towns = mirror.towns.filter(t => t.owner === me);
    const owns = mirror.parcels.map(p => p.owner === me);
    if (!owns.some(Boolean)) return group === 'land' ? ['map', 'Tap a land tile on the map to see its price', null] : ['map', 'Buy your first land tile', () => pickGroup('land')];
    if (!towns.length) return ['landmark', 'Place your Town Hall on your land', () => pickBuilding('townhall')];
    const blds = Object.values(mirror.buildings).filter(b => mirror.towns[b.town]?.owner === me);
    const has = id => blds.some(b => b.kind === id), makes = k => blds.some(b => D.byId[b.kind]?.[k] > 0);
    let roads = 0, zoned = 0, dark = 0, dry = 0, freeHomes = 0, frontHomes = 0;
    const street = j => j >= 0 && j < N * N && mirror.road[j] > 0 && mirror.road[j] < 3 && mirror.struct[j] === 0;
    const zk = [0, 0, 0, 0];
    for (let i = 0; i < N * N; i++) {
      const r = mirror.road[i], z = mirror.zone[i];
      if (!r && !z) continue;
      if (!owns[parcelOf(i % N, (i - i % N) / N)]) continue;
      if (r) roads++;
      if (z) {
        zoned++; zk[zoneOf(z)]++; if (!(mirror.util[i] & 1)) dark++; if (!(mirror.util[i] & 2)) dry++;
        if (zoneOf(z) === ZONE.RES && mirror.bld[i] < 0) { freeHomes++; const x = i % N; if ((x > 0 && street(i - 1)) || (x < N - 1 && street(i + 1)) || street(i - N) || street(i + N)) frontHomes++; }
      }
    }
    if (!roads) return ['route', 'Draw streets out from the Town Hall', () => pickGroup('roads')];
    if (!makes('power')) return ['zap', 'Build power: a Coal Plant or Wind Turbines', () => pickGroup('utility')];
    if (!makes('water')) return ['droplet', 'Build water: a Water Tower, or a Pump on the shore', () => pickGroup('utility')];
    if (!zoned) return ['square-dashed', 'Zone homes, shops and industry beside your streets', () => pickGroup('zones')];
    // a town of yours with buildings and no plant on its grid at all (a second town before its plant; a plant lost)
    const unlit = towns.find(t => t.buildings >= 2 && mirror.day > t.founded + 45 && !(mirror.grids || []).some(G => G.towns.includes(t.id) && G.power.supply > 0));
    if (unlit) return ['zap', `${unlit.name} has no power — build a plant there`, () => { app.view.flyTo(unlit.hall[0], unlit.hall[1], 70); pickGroup('utility'); }];
    // short (a grid makes less than it uses) is not the same as not joined up
    const short2 = k => (mirror.grids || []).some(G => G[k].supply > 0 && G[k].use > G[k].supply && G.towns.some(id => mirror.towns[id]?.owner === me));
    // R9: how much is missing and what covers it (it said "build another plant" for ten years of the late game)
    const sf = shortfalls(mirror, D, me);
    const cover = s => [s.kind === 'power' ? 'zap' : 'droplet', shortText(s), () => { const t = mirror.towns[s.town]; if (t) app.view.flyTo(t.hall[0], t.hall[1], 70); app.setView(s.kind); pickBuilding(s.best.def.id); }];
    const sp = sf.find(s => s.kind === 'power'), sw = sf.find(s => s.kind === 'water');
    if (dark > zoned * 0.5 && sp) return cover(sp);
    if (dark > zoned * 0.5 && short2('power')) return ['zap', 'Your town uses more power than it makes — build another plant', () => { app.setView('power'); pickGroup('utility'); }];
    if (dark > zoned * 0.5) return ['zap', `No power reaches your zones — a plant has to stand within ${SERVICE_REACH} tiles of a street`, () => { app.setView('power'); pickGroup('utility'); }];
    const pop = towns.reduce((a, t) => a + t.pop, 0), big = towns.slice().sort((a, b) => b.pop - a.pop)[0];
    if (!blds.some(b => !b.civic)) return app.speed >= 2 ? ['timer', 'Homes rise along the streets — the first families are on their way', null] : ['fast-forward', 'Homes rise along the streets. Tap here to pass the time faster', () => app.setSpeed(4)];
    if (dry > zoned * 0.5 && sw) return cover(sw);
    if (dry > zoned * 0.5 && short2('water')) return ['droplet', 'Your town uses more water than it pumps — add a Water Tower or a Pump', () => { app.setView('water'); pickGroup('utility'); }];
    if (dry > zoned * 0.5) return ['droplet', `No water reaches your zones — a tower has to stand within ${SERVICE_REACH} tiles of a street`, () => { app.setView('water'); pickGroup('utility'); }];
    if (!zk[ZONE.COM] && big.demand.c > 0.2) return ['store', 'People want shops: zone Shops & offices beside a street', () => pickGroup('zones')];
    if (!zk[ZONE.IND] && big.demand.i > 0.2) return ['factory', 'People want work: zone Industry, away from the homes', () => pickGroup('zones')];
    // full up: every home lot beside a street is taken, and people still want in
    if (big.demand.r > 0.25 && !frontHomes) return freeHomes > 8 ? ['route', 'Homes only rise beside a street — draw streets through your empty zones', () => pickGroup('roads')] : ['house', 'Every home is taken and more people want in: zone more Homes beside your streets', () => pickGroup('zones')];
    if (pop > 800 && !has('fire')) return ['flame', 'Add a Fire Station — a fire spreads where no station is near', () => pickBuilding('fire')];
    // R9: a grid that is short at all (not only when half the town is dark), and a town that keeps losing buildings to fire
    if (sf.length && sf[0].ratio > 1.03) return cover(sf[0]);
    // R10: a town that has outgrown its fire stations, with the numbers (a quarter of it out of reach, or it keeps
    // losing buildings) — how many are out of reach, how many stations close the gap, and a tap flies to the best spot
    const gap = towns.map(t => [t, burntLastYear(mirror, t)]).filter(([t, lost]) => t.fire && t.fire.all >= 20 && (t.fire.open > t.fire.all * 0.25 || (lost >= 3 && t.fire.open > t.fire.all * 0.05))).sort((a, b) => (b[1] * 40 + b[0].fire.open) - (a[1] * 40 + a[0].fire.open))[0];
    const ft = gap ? fireText(gap[0], D, gap[1]) : null;
    if (ft) return ['flame', ft.text, () => { const at = ft.at || gap[0].hall; app.view.flyTo(at[0], at[1], 90); app.setView('fire'); pickBuilding(ft.best.id); }];
    const burnt = towns.map(t => [t, burntLastYear(mirror, t)]).sort((a, b) => b[1] - a[1])[0];
    if (burnt && burnt[1] >= 3) return ['flame', `${burnt[0].name} lost ${fmt(burnt[1])} buildings to fire in the last year — see where no station reaches and add one`, () => { app.view.flyTo(burnt[0].hall[0], burnt[0].hall[1], 90); app.setView('fire'); pickBuilding('fire'); }];
    if (towns.length === 1 && pop > 1500) return ['map', 'Found a second town on new land — linked towns grow faster', () => pickGroup('land')];
    if (towns.length >= 2) {
      const railLink = towns.some(t => t.links?.some(l => l.mode !== 'road'));
      if (!railLink) {
        const g = mirror.rail ? graphOf(mirror) : null, st = g ? g.stations().length : 0;
        if (!g || !g.edges().length) return ['train-front', 'Link your towns: pick Rail, then drag from one town to the other', () => pickGroup('rail')];
        if (st < 2) return ['landmark', 'Add a station on the track beside each town (Rail, then Station)', () => { pickGroup('rail'); app.rail.opt('station'); opts(); }];
        if (!mirror.lines.length) return ['route', 'Start the trains: Rail, New line, then tap the stations in order', () => { pickGroup('rail'); app.rail.opt('line'); opts(); }];
      }
    }
    if (pop > 2500 && !seen('drive')) return ['car', 'Your town has jobs for you: take the wheel', () => { markSeen('drive'); app.act('drive'); }];
    // R8 — nothing is wrong and nothing is missing: the next age is what there is to work toward. The line says when
    // it comes and the best move that would bring it sooner; a tap opens the road to it (Ages)
    const P = pop > 800 ? planFor(app) : null;
    if (P && P.months > 6) {
      const best = P.moves.find(m => m.ok && !m.once && m.sooner >= 3);
      const when = `${P.next.name} in ${monthName(mirror, P.months)}`;
      if (best) { const t = moveText(app, P, best); return [t.icon, `${when} — ${span(best.sooner)} sooner: ${t.title[0].toLowerCase()}${t.title.slice(1)}`, () => app.act('ages')]; }
      if (!seen('ages' + mirror.age)) return ['sparkles', `${when}, at +${fmt(P.rate)} research a month — see the road to it`, () => { markSeen('ages' + mirror.age); app.act('ages'); }];
    }
    // R9 — and when nothing is wrong and no age is near: something to build toward (the line went blank in the last age)
    const goal = lateGoal(mirror, D, T, me, { nextReach, milestones: MILESTONES });
    if (goal) return [goal.icon, goal.text, () => {
      const t = mirror.towns[goal.go.town];
      if (t) app.view.flyTo(t.hall[0], t.hall[1], 80);
      if (goal.go.building) pickBuilding(goal.go.building);
      else if (goal.go.act === 'reach') { const w = app.panels.town(t.id); w.setTab?.('reach'); }
      else if (goal.go.act) app.act(goal.go.act);
    }];
    return null;
  }
  let guideAt = 0, guideAct = null, guideKey = '';
  function guide(force = false) {
    const el = $('[data-guide]');
    if (app.hideGuide) { el.hidden = true; return; }
    const now = performance.now();
    if (!force && now - guideAt < 400) return;         // it reads the whole map: a few times a second is plenty
    guideAt = now;
    const g = guideStep();
    if (!g) { el.hidden = true; guideAct = null; guideKey = ''; return; }
    guideAct = g[2];
    const key = g[0] + g[1] + (g[2] ? 1 : 0);
    if (key === guideKey && !el.hidden) return;
    guideKey = key;
    el.hidden = false; el.disabled = !g[2];
    el.innerHTML = `${icon(g[0], 18)}<span>${g[1]}</span>${g[2] ? icon('chevron-right', 16) : ''}`;
  }
  $('[data-guide]').addEventListener('click', () => { const f = guideAct; if (f) { f(); guide(true); } });

  // ---- refresh the numbers (cheap; called on every change message)
  let lastOpts = '';
  function refresh() {
    townId = pickTown();
    const t = mirror.towns[townId];
    $('[data-town-name]').innerHTML = t ? `<b>${esc(t.name)}</b><small>${short(t.pop)}</small>` : '<b>No town yet</b>';
    const m = mirror.money(app.pid);
    $('[data-money]').textContent = money(m);
    $('[data-money]').style.color = m < 0 ? 'var(--rb-coral)' : '';
    $('[data-pay]').style.width = `${((mirror.day % DAYS_PER_MONTH) / DAYS_PER_MONTH) * 100}%`;
    const net = mirror.budget?.[app.pid]?.net;
    const nn = $('[data-net]'); nn.textContent = net == null ? 'payday' : `${net >= 0 ? '+' : '−'}${short(Math.abs(net))} a month`; nn.className = net == null ? '' : net >= 0 ? 'up' : 'down';
    $('[data-date]').textContent = dateOf(T, mirror.day);
    $('[data-age]').textContent = D.ages[mirror.age].name;
    $('[data-when]').textContent = `${dateOf(T, mirror.day)} · ${D.ages[mirror.age].name}`;      // phones: the top bar has no room for the date (R7: it was not shown at all)
    const bars = $('[data-rci]').children;
    ['r', 'c', 'i'].forEach((k, j) => { const v = t ? t.demand[k] : 0; const bar = bars[j].firstElementChild, u = bar.firstElementChild; bar.classList.toggle('neg', v < 0); u.style.height = `${Math.abs(v) * 50}%`; });
    $('[data-reach]').textContent = t ? short(t.reach) : '0';
    const nx = t ? nextReach(mirror, t) : null;
    $('[data-reach-next]').textContent = nx ? (innerWidth < 440 ? `→ ${short(nx.at)}` : `· ${nx.name} at ${short(nx.at)}`) : '';
    // power / water: amber at 85 %, red over (lessons 62)
    for (const [k, sel] of [['power', '[data-power]'], ['water', '[data-water]']]) {
      const el = $(sel);
      const g = (mirror.grids || []).filter(G => G.towns.includes(townId)).reduce((a, G) => ({ s: a.s + G[k].supply, u: a.u + G[k].use }), { s: 0, u: 0 });
      if (!t || (!g.s && !g.u)) { el.hidden = true; continue; }
      const r = g.s ? g.u / g.s : 2;
      el.hidden = false;
      el.className = `rb-pill${r > 1 ? ' bad' : r >= 0.85 ? ' warn' : ''}`;
      el.querySelector('span').textContent = g.s ? pct(Math.min(9.99, r)) : 'None';
    }
    root.querySelectorAll('[data-speed-v]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.speedV === app.speed)));
    const sig = `${mirror.age}|${townId}|${t?.reach}|${app.tools.tool.kind}|${app.tools.tool.id}`;
    if (sig !== lastOpts && (group === 'utility' || group === 'services')) { lastOpts = sig; opts(); }
    guide();
    app.panels?.refresh();
  }
  layout();
  return { ui, refresh, setGroup, layout, get townId() { return townId; }, opts, badge(k, n) { const b = $(`[data-badge-${k}]`); if (!b) return; b.hidden = !n; b.textContent = n > 99 ? '99+' : String(n); } };
}
/** Reasons from the kits arrive as fragments ("stations can't go in a tunnel"): shown as sentences. */
export const sentence = s => s ? String(s)[0].toUpperCase() + String(s).slice(1) : s;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
