// Drive Kit — the Tuning panel: every Jolt setting of the vehicle you are in (js/tuning.js), live, grouped and named in
// plain words; Reset; per-vehicle presets (the stock preset, its variants in data/vehicles.json, and "My tuning" kept
// in this browser); the world's gravity; the frame numbers (physics ms a frame, Jolt load time, ground patches).
//
//   const panel = createTuningPanel({ host, drive, getVehicle: () => veh, onChange })
//   panel.toggle(on?) · panel.refresh() (another vehicle) · panel.el
import { tuningControls, getAt, setAt, WORLD_CONTROLS } from './tuning.js';
import { PRESETS, CRAFT, applyVariant } from './drive.js';
import { fmt } from '../../shared/format.js';

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('drivekit.' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('drivekit.' + k, JSON.stringify(v)); } catch { /* private mode */ } },
};
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const decimals = step => (step >= 1 ? 0 : step >= 0.1 ? 1 : 2);
const show = (c, v) => `${fmt(v, { decimals: decimals(c.step) })}${c.unit ? ' ' + c.unit : ''}`;

export function createTuningPanel({ host = document.body, drive, getVehicle, onChange = () => {} }) {
  const el = document.createElement('aside');
  el.className = 'dk-panel'; el.hidden = true; el.setAttribute('aria-label', 'Tuning');
  host.append(el);
  let veh = null, controls = [], open = new Set(['Body']);
  // H6: by the vehicle's preset (the motorbike's model is the bicycle's until its own exists)
  const baseOf = v => (v.craft ? CRAFT[v.preset] || CRAFT[v.model] : null) || PRESETS[v.preset] || PRESETS[v.model] || Object.values(PRESETS).find(p => p.model === v.model);
  const key = v => 'mine.' + (v.preset || v.model);

  function apply(why) {
    const r = veh.tune();
    el.querySelector('[data-note]').textContent = r === 'rebuilt' ? 'Rebuilt in place (shape, centre of mass, wheel contact or gear count changed).' : '';
    store.set(key(veh), veh.def);
    onChange(why, r);
  }
  function setDef(def) {
    // H6: modules on: the new preset is their base, the modules go back on top
    if (veh.modules?.length) { drive.setModules(veh, veh.modules, def); onChange('preset', 'live'); render(); return; }
    // keep the same object Drive Kit holds; copy every value across
    const d = veh.def;
    for (const k of Object.keys(def)) d[k] = structuredClone(def[k]);
    apply('preset');
    render();
  }
  function render() {
    veh = getVehicle();
    if (!veh) { el.innerHTML = '<div class="dk-p-head"><b>Tuning</b><button type="button" data-close aria-label="Close">×</button></div><p class="dk-p-note">Get in a vehicle to tune it.</p>'; return; }
    controls = tuningControls(veh.def);
    const base = baseOf(veh), variants = Object.keys(base.variants || {});
    const groups = [...new Set(controls.map(c => c.group)), 'World', 'Frame numbers'];
    el.innerHTML = `
      <div class="dk-p-head"><b>Tuning · ${esc(veh.name)}</b><button type="button" data-close aria-label="Close">×</button></div>
      <div class="dk-p-row dk-p-presets">
        <label><span>Preset</span><select data-preset>
          <option value="stock">Stock</option>${variants.map(v => `<option value="v:${esc(v)}">${esc(v)}</option>`).join('')}
          ${store.get(key(veh)) ? '<option value="mine">My tuning</option>' : ''}
        </select></label>
        <button type="button" data-reset>Reset</button>
      </div>
      <p class="dk-p-note">${veh.craft ? 'Drive Kit\'s own craft settings on a Jolt body (buoyancy, drag, strokes). Changes apply at once.' : 'Jolt Physics\' own vehicle settings. Changes apply at once.'}</p>
      <p class="dk-p-note dk-p-rebuilt" data-note></p>
      ${groups.map(g => `<details data-g="${esc(g)}"${open.has(g) ? ' open' : ''}><summary>${esc(g)}</summary><div class="dk-p-group">${
        g === 'World' ? WORLD_CONTROLS.map(c => row(c, -drive.world.gravity, 'w:' + c.id)).join('') + '<div class="dk-p-row"><button type="button" data-g0="9.81">Normal gravity</button><button type="button" data-g0="1.62">Light (a moon)</button></div>'
          : g === 'Frame numbers' ? '<dl class="dk-p-stats" data-stats></dl>'
            : controls.filter(c => c.group === g).map(c => c.kind === 'select'
              ? `<label class="dk-p-ctl"><span>${esc(c.label)}</span><select data-id="${c.id}">${c.options.map(([v, l]) => `<option value="${v}"${getAt(veh.def, c.path) === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`
              : row(c, getAt(veh.def, c.path), c.id)).join('')
      }</div></details>`).join('')}`;
  }
  function row(c, v, id) {
    return `<label class="dk-p-ctl"><span>${esc(c.label)}</span><input type="range" data-id="${id}" min="${c.min}" max="${c.max}" step="${c.step}" value="${v}"><output>${show(c, v)}</output></label>`;
  }
  el.addEventListener('input', e => {
    const id = e.target.dataset.id; if (!id || !veh) return;
    if (id.startsWith('w:')) {
      const c = WORLD_CONTROLS.find(o => 'w:' + o.id === id), v = +e.target.value;
      drive.setGravity(-v); e.target.nextElementSibling.textContent = show(c, v); onChange('gravity'); return;
    }
    const c = controls.find(o => o.id === id); if (!c) return;
    const v = c.kind === 'select' ? e.target.value : +e.target.value;
    setAt(veh.def, c.path, v);
    if (c.kind !== 'select') e.target.nextElementSibling.textContent = show(c, v);
    if (c.path[0] === 'gearbox' && c.path[1] === 'mode') { apply(id); return; }
    apply(id);
  });
  el.addEventListener('change', e => {
    if (e.target.dataset.preset == null || !veh) return;
    const p = e.target.value, base = baseOf(veh);
    if (p === 'stock') setDef(structuredClone(base));
    else if (p === 'mine') setDef(store.get(key(veh)));
    else setDef(applyVariant(base, base.variants[p.slice(2)]));
    el.querySelector('[data-preset]').value = p;
  });
  el.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) api.toggle(false);
    else if (e.target.closest('[data-reset]') && veh) { setDef(structuredClone(baseOf(veh))); drive.setGravity(-9.81); render(); }
    else if (e.target.dataset.g0) { drive.setGravity(-+e.target.dataset.g0); render(); onChange('gravity'); }
  });
  el.addEventListener('toggle', e => { const g = e.target.dataset?.g; if (g) { if (e.target.open) open.add(g); else open.delete(g); } }, true);
  const api = {
    el,
    get open() { return !el.hidden; },
    toggle(on = el.hidden) { el.hidden = !on; if (on) render(); },
    refresh() { if (!el.hidden) render(); },
    /** The frame numbers (call ~4× a second while open). */
    stats(lines) { const dl = el.querySelector('[data-stats]'); if (dl) dl.innerHTML = lines.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join(''); },
  };
  return api;
}
