// Farhaul — the map's layers on screen (H13, docs/haulroad.md §11.2, §5.5): every layer of js/maplayers.js on Realm Kit's
// full map and corner map (realmkit/js/maplayers.js: shapes, colours, labels, a filter chip each with its count, a card
// on tap / A), the player's own pins (Add pin on a place card or controller X: 8 shapes × 8 colours, a short label, 60
// at most) and the chips turned off — both saved through the sim (pinsSet, mapFilters); the scanner's rings drawn under
// the pins; the "Go home" button and the vehicle list inside the map's box (the box the pins and taps share: lessons
// 69); Mark route through the kit's route line (it follows a moving vehicle).
//
//   const ml = createMapLayers(app)   after the world and the sim are up
//   ml.update()                       each frame: the layers drawn again when the sim's view changed (≤ 4 a second)
//   ml.open(on)                       the map opened / closed: the Go home button and the vehicle list in its box
//   ml.showVehicle(id)                the map at a vehicle with its card and its route marked (the vehicle screen)
//   ml.routeTo                        the vehicle a route is marked to (or null)
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { layerDefs, buildItems } from '../maplayers.js';
import { kindOf } from '../sim/vehicles.js';

export function createMapLayers(app) {
  const { data, tune } = app, maps = app.world.maps;
  const debug = new URLSearchParams(location.search).get('debug') === '1';
  let items = null, itemsView = null, itemsAt = 0, lastView = null, lastRefresh = 0, isOpen = false;
  /** Every layer's items, worked out at most ~4 times a second (and when the sim's view changes). */
  function all() {
    const v = app.link?.view, t = performance.now();
    if (!items || v !== itemsView || t - itemsAt > 250) {
      const W = app.world.ctl.walker;
      items = buildItems(data, v, { you: { x: W.x, z: W.z }, debug, marks: app.scanner?.marks || [], now: app.link?.clock.now() ?? 0 });
      itemsView = v; itemsAt = t;
    }
    return items;
  }
  const dropGoods = !!app.link.view?.world.settings?.dropGoodsOnDeath;
  for (const L of layerDefs(data)) {
    if (L.dropGoodsOnly && !dropGoods) continue;       // sacks only in a world that drops carried goods (design §11.2)
    // (creature areas on the corner map only when near: lessons 67, foes only when close)
    maps.layers.add({ ...L, items: () => all()[L.id] || [], miniRange: L.id === 'spawns' ? tune('map.spawnMiniRange') : Infinity, onAction: (id, item) => onAction(L.id, id, item) });
  }
  // the scanner's rings running out (no chip: an effect, not a filter)
  maps.layers.add({ id: 'scan-rings', chip: false, items: [], order: 50, draw: (ctx, v, w, h) => app.scanner?.drawMap(ctx, v, w, h) });
  // your own pins and the chips you turned off: kept in the save
  const me = app.link.view?.me;
  maps.pins.enable({ list: me?.pins || [], max: Math.floor(tune('map.maxPins')), labelMax: Math.floor(tune('map.pinLabel')), group: 'You', order: 3.5,
    onChange: list => app.link.send('pinsSet', { pins: list }) });
  maps.layers.setHidden(me?.mapHidden || []);
  maps.layers.onChange(hidden => app.link.send('mapFilters', { hidden }));
  maps.onRoute(() => { if (isOpen) vehicleList(true); });

  function onAction(layer, id, item) {
    if (layer === 'home' && id === 'home') { app.toggleMap(false); app.returnHome(); return; }
    if (layer === 'vehicles' && id === 'open') { app.toggleMap(false); app.vehicleScreen.open(item.id); }
  }

  // ---------------------------------------------------------------- the Go home button (design §5.5) inside the map's box
  function homeButton(on) {
    maps.full.slot.querySelector('.fa-map-home')?.remove();
    if (!on) return;
    const v = app.link.view?.me, now = app.link.clock.now(), cool = v && v.homeReadyAt > now;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'uk-btn uk-primary fa-map-home';
    b.innerHTML = `Go home <span>${cool ? `ready in ${fmt(Math.ceil((v.homeReadyAt - now) / 1000))} s` : v?.bed ? 'to your bed' : 'to the Landing'}</span>${app.hint('home') ? `<kbd>${esc(app.hint('home'))}</kbd>` : ''}`;
    b.addEventListener('click', () => { app.toggleMap(false); app.returnHome(); });
    maps.full.slot.append(b);
  }
  // ---------------------------------------------------------------- your vehicles: health, fuel, Mark route, Open
  const routeTo = () => (maps.route?.layer === 'vehicles' ? maps.route.id : null);
  function vehicleList(on) {
    maps.full.slot.querySelector('.fa-map-veh')?.remove();
    const list = Object.values(app.link?.view?.vehicles || {}).filter(v => v.owner === app.link.view.me.id);
    if (!on || !list.length) return;
    const el = document.createElement('div');
    el.className = 'fa-map-veh';
    const W = app.world.ctl.walker;
    el.innerHTML = `<h3>Your vehicles</h3><ul>${list.map(v => {
      const K = kindOf(data, v.kind), d = Math.hypot(v.at[0] - W.x, v.at[2] - W.z), marked = routeTo() === v.id;
      return `<li><div><b>${esc(v.name)}</b><span>${fmt(Math.round(v.health / K.health * 100))} % health${K.fuel ? ` · fuel ${fmt(v.fuel, { decimals: 1 })} cans` : ''} · ${d < 1000 ? `${fmt(Math.round(d))} m` : `${fmt(d / 1000, { decimals: 1 })} km`} away${v.recall ? ' · on its way' : v.wrecked ? ' · wrecked' : ''}</span></div>
        <button type="button" class="uk-btn uk-small ${marked ? 'uk-primary' : ''}" data-route="${v.id}" aria-pressed="${marked}">${marked ? 'Route marked' : 'Mark route'}</button><button type="button" class="uk-btn uk-small" data-vopen="${v.id}">Open</button></li>`;
    }).join('')}</ul>`;
    el.addEventListener('click', e => {
      const r = e.target.closest('[data-route]'), o = e.target.closest('[data-vopen]');
      if (r) { maps.setRoute(routeTo() === r.dataset.route ? null : { layer: 'vehicles', id: r.dataset.route }); maps.layers.show('vehicles', true); }
      if (o) { app.toggleMap(false); app.vehicleScreen.open(o.dataset.vopen); }
    });
    maps.full.slot.append(el);
  }

  return {
    update() {
      const v = app.link?.view, t = performance.now();
      if (v !== lastView && t - lastRefresh > 250) { lastView = v; lastRefresh = t; maps.layers.refresh(); }
    },
    open(on) { isOpen = on; homeButton(on); vehicleList(on); },
    showVehicle(id) {
      const v = app.link.view.vehicles?.[id]; if (!v) return;
      maps.setRoute({ layer: 'vehicles', id }); maps.layers.show('vehicles', true);
      const at = v.recall ? v.recall.to.at : v.at;
      app.toggleMap(true);
      maps.full.open({ x: at[0], z: at[2], mpp: 4 });
      items = null; maps.full.openItem('vehicles', id);
    },
    get routeTo() { return routeTo(); },
    all,
  };
}
