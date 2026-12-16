// Drive Kit — the Fleet panel (H6): what the fleet hooks do, on the review page, for the vehicle you are in (or near):
// modules on / off by tier with their before → after numbers (lessons rule 32), cargo mass, health (a test hit, repair),
// Recover, the ground grip table with what is under the wheels now. A game makes its own screens from the same calls
// (drive.setModules / moduleReport / setCargo / damage / setHealth / recover).
//
//   const fp = createFleetPanel({ host, drive, getVehicle, say })   fp.toggle(on?) · fp.refresh() · fp.tick() (4× a second)
import { MODULES, GRIP } from './fleet.js';
import { fmt } from '../../shared/format.js';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TIER = ['Off', 'I', 'II', 'III'];
const GROUND = { paved: 'Paved road', gravel: 'Gravel', dirt: 'Dirt', grass: 'Grass', mud: 'Mud', sand: 'Sand', rock: 'Rock', snow: 'Snow', worked: 'Bare earth', pad: 'Pad' };
const NUM = [['topSpeed', 'Top speed', 'km/h', 0], ['pull', 'Pull in first gear', 'kN', 2], ['mass', 'Weight', 'kg', 0], ['droop', 'Suspension droop', 'm', 2], ['comY', 'Centre of mass height', 'm', 2], ['grip', 'Tyre grip (peak)', '', 2]];

export function createFleetPanel({ host = document.body, drive, getVehicle, say = () => {} }) {
  const el = document.createElement('aside');
  el.className = 'dk-panel dk-fleet'; el.hidden = true; el.setAttribute('aria-label', 'Fleet');
  host.append(el);
  let veh = null;
  const physical = Object.entries(MODULES).filter(([, m]) => !m.game);
  const tierOf = id => veh?.modules.find(m => m.id === id)?.tier || 0;

  function render() {
    veh = getVehicle();
    if (!veh) { el.innerHTML = '<div class="dk-p-head"><b>Fleet</b><button type="button" data-close aria-label="Close">×</button></div><p class="dk-p-note">Get in a vehicle (or stand by one).</p>'; return; }
    const n = drive.numbers(veh), cmax = veh.def.cargoMax ?? (veh.craft ? 300 : 500);
    if (veh.craft) {   // F4: a craft has health, cargo and recover; no engine / tyre / suspension modules
      el.innerHTML = `
      <div class="dk-p-head"><b>Fleet · ${esc(veh.name)}</b><button type="button" data-close aria-label="Close">×</button></div>
      <details open><summary>Health</summary><div class="dk-p-group"><p class="dk-f-health" data-fh></p>
        <div class="dk-p-row"><button type="button" data-hit>Hit it (−25 %)</button><button type="button" data-repair>Repair fully</button><button type="button" data-recover>Recover</button></div></div></details>
      <details open><summary>Cargo</summary><div class="dk-p-group">
        <label class="dk-p-ctl"><span>Cargo weight</span><input type="range" data-cargo min="0" max="${cmax}" step="5" value="${veh.cargo}"><output>${fmt(veh.cargo, { decimals: 0 })} kg</output></label>
        <p class="dk-p-note" data-mass></p></div></details>
      <details open><summary>Numbers now</summary><div class="dk-p-group"><dl class="dk-p-stats">
        <dt>Top speed</dt><dd>${fmt(n.top, { decimals: 0 })} km/h${n.kind === 'sled' ? ' kicking (faster downhill)' : ' on still water'}</dd>
        <dt>Weight with a driver</dt><dd>${fmt(n.mass, { decimals: 0 })} kg</dd>
        ${n.kind === 'boat' ? `<dt>Sits in the water</dt><dd>${fmt(n.draft * 100, { decimals: 0 })} cm</dd><dt>Push a stroke</dt><dd>${fmt(n.push, { decimals: 0 })} N</dd>` : `<dt>Kick</dt><dd>${fmt(n.push, { decimals: 0 })} N</dd>`}
      </dl></div></details>`;
      const h = el.querySelector('[data-fh]'); h.textContent = `Health ${fmt(Math.ceil(veh.health), { decimals: 0 })} / ${fmt(veh.maxHealth, { decimals: 0 })}`;
      el.querySelector('[data-mass]').textContent = `Weight ${fmt(veh.phys.mass, { decimals: 0 })} kg (the craft, its riders and cargo)`;
      return;
    }
    el.innerHTML = `
      <div class="dk-p-head"><b>Fleet · ${esc(veh.name)}</b><button type="button" data-close aria-label="Close">×</button></div>
      <p class="dk-p-note">Drive Kit's hooks for a game: health and damage, cargo, modules (each a set of Jolt settings), recover, ground grip.</p>
      <details open><summary>Health</summary><div class="dk-p-group">
        <p class="dk-f-health" data-fh></p>
        <div class="dk-p-row"><button type="button" data-hit>Hit it (−25 %)</button><button type="button" data-repair>Repair fully</button><button type="button" data-recover>Recover</button></div>
        <p class="dk-p-note">Crashes over 25 km/h hurt: (speed lost − 25) × weight ÷ 400. At 0 it is wrecked and will not drive.</p>
      </div></details>
      <details open><summary>Cargo</summary><div class="dk-p-group">
        <label class="dk-p-ctl"><span>Cargo weight</span><input type="range" data-cargo min="0" max="${cmax}" step="${cmax > 200 ? 10 : 1}" value="${veh.cargo}"><output>${fmt(veh.cargo, { decimals: 0 })} kg</output></label>
        <p class="dk-p-note" data-mass></p>
      </div></details>
      <details open><summary>Modules</summary><div class="dk-p-group">
        ${physical.map(([id, M]) => {
          const t = tierOf(id), rep = drive.moduleReport(veh, id, Math.max(1, t));
          return `<div class="dk-f-mod"><label class="dk-p-ctl"><span>${esc(M.name)}</span><select data-mod="${id}">${TIER.slice(0, M.tiers.length + 1).map((l, i) => `<option value="${i}"${i === t ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
            <ul class="dk-f-lines${t ? ' on' : ''}">${rep.lines.map(l => `<li>${esc(l.text)}</li>`).join('') || '<li>No change on this vehicle</li>'}</ul></div>`;
        }).join('')}
        <p class="dk-p-note">Fuel tank, scanner mast and repair drone are the game's (no physics change).</p>
      </div></details>
      <details><summary>Numbers now</summary><div class="dk-p-group"><dl class="dk-p-stats">${NUM.map(([k, l, u, d]) => `<dt>${l}</dt><dd>${fmt(n[k], { decimals: d })}${u ? ' ' + u : ''}</dd>`).join('')}<dt>Damage taken</dt><dd>${Math.round((1 - n.armour) * 100)} %</dd></dl></div></details>
      <details open><summary>Ground grip</summary><div class="dk-p-group"><dl class="dk-p-stats" data-grip></dl><p class="dk-p-note">Tyre grip × this. Player roads come from the world's road layer; on the test track, the Surfaces lanes.</p></div></details>`;
    tick();
  }
  function tick() {
    if (el.hidden || !veh) return;
    const h = el.querySelector('[data-fh]'); if (!h) return;
    h.textContent = veh.wrecked ? `Wrecked (0 / ${veh.maxHealth}): repair it to drive` : `Health ${fmt(Math.ceil(veh.health), { decimals: 0 })} / ${fmt(veh.maxHealth, { decimals: 0 })}${veh.lastCrash ? ` · last hit ${fmt(veh.lastCrash.kmh, { decimals: 0 })} km/h → −${fmt(veh.lastCrash.damage, { decimals: 0 })}` : ''}`;
    el.querySelector('[data-mass]').textContent = veh.craft ? `Weight ${fmt(veh.phys.mass, { decimals: 0 })} kg (the craft, its riders and cargo)` : `Weight ${fmt(veh.phys.mass, { decimals: 0 })} kg (the vehicle ${fmt(veh.def.body.mass, { decimals: 0 })} + cargo ${fmt(veh.cargo, { decimals: 0 })})`;
    if (veh.craft) return;
    const now = new Set(veh.surfaces.filter(Boolean));
    el.querySelector('[data-grip]').innerHTML = Object.entries(GRIP).filter(([k]) => GROUND[k] && k !== 'pad').map(([k, g]) => `<dt${now.has(k) ? ' class="on"' : ''}>${GROUND[k]}${now.has(k) ? ' · under the wheels' : ''}</dt><dd${now.has(k) ? ' class="on"' : ''}>× ${fmt(g, { decimals: 2 })}</dd>`).join('');
  }
  el.addEventListener('input', e => {
    if (!veh) return;
    if (e.target.dataset.cargo != null) { drive.setCargo(veh, +e.target.value); e.target.nextElementSibling.textContent = fmt(+e.target.value, { decimals: 0 }) + ' kg'; tick(); }
  });
  el.addEventListener('change', e => {
    const id = e.target.dataset.mod; if (!id || !veh) return;
    const t = +e.target.value, list = veh.modules.filter(m => m.id !== id);
    if (t) list.push({ id, tier: t });
    drive.setModules(veh, list);
    const r = t ? drive.moduleReport(veh, id, t) : null;
    say(r ? `${r.name}: ${r.lines.map(l => l.text).join(' · ') || 'no change'}` : `${MODULES[id].name} off`, 3);
    render();
  });
  el.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) api.toggle(false);
    if (!veh) return;
    if (e.target.closest('[data-hit]')) { drive.damage(veh, veh.maxHealth * 0.25, 'test hit'); tick(); }
    else if (e.target.closest('[data-repair]')) { drive.setHealth(veh, veh.maxHealth); tick(); }
    else if (e.target.closest('[data-recover]')) { const r = drive.recover(veh); say(r.kind === 'road' ? 'Lifted to the nearest road' : r.kind === 'safe' ? 'Lifted back to the last safe spot' : 'Set upright here (no road near, no safe spot yet)', 2.4); }
  });
  const api = {
    el,
    get open() { return !el.hidden; },
    toggle(on = el.hidden) { el.hidden = !on; if (on) render(); },
    refresh() { if (!el.hidden) render(); },
    tick,
  };
  return api;
}
