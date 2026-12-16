// The UI Kit review page: every module, live, in any of the data themes. Also the page the kit's browser test drives
// (window.uikitReview exposes the page's state for it).
import {
  createWindows, createToasts, createPadNav, SHARED_LAYERS, createBindings, bindingTableHtml, wireBindingTable,
  createReporter, openReport, createTouchControls, applyTheme, loadThemes, ask, askCheck, askText, esc,
} from './index.js';
import { stopPageZoom } from '../../shared/no-zoom.js';
import { currentHeader } from '../../shared/tool-header.js';

stopPageZoom();
const W = createWindows();
const toast = createToasts();
const state = { opened: 0, reports: [], touch: { x: 0, y: 0, presses: [], block: false }, pad: false };
window.uikitReview = { state, W };

// ---- looks
const themes = await loadThemes();
const sel = document.getElementById('rv-theme');
sel.innerHTML = Object.entries(themes).filter(([k]) => !k.startsWith('_')).map(([k, t]) => `<option value="${k}">${esc(t.name)}</option>`).join('');
let saved = 'dusk'; try { saved = localStorage.getItem('uikit.review.theme') || 'dusk'; } catch { /* private window */ }
const lookInUrl = new URLSearchParams(location.search).get('look');   // a shared link opens on its look
if (lookInUrl && themes[lookInUrl]) saved = lookInUrl;
if (!themes[saved]) saved = 'dusk';
sel.value = saved; applyTheme(themes[saved]);
sel.onchange = () => { applyTheme(themes[sel.value]); try { localStorage.setItem('uikit.review.theme', sel.value); } catch { /* */ } };
currentHeader()?.setState(() => ({ look: sel.value }));   // Share (the tool header) puts the look in the address

// ---- controller
const nav = createPadNav({ layers: `${SHARED_LAYERS}, .uk-win`, keys: true, back: () => W.back() });
window.uikitReview.nav = nav;
const padBox = document.getElementById('rv-pad');
const padOn = on => { state.pad = on; padBox.classList.toggle('on', on); padBox.textContent = on ? 'Controller ready: d-pad moves the highlight, A presses, B goes back.' : 'No controller yet: press any button on one to wake it.'; };
addEventListener('gamepadconnected', () => padOn(true));
addEventListener('gamepaddisconnected', () => padOn(!!navigator.getGamepads?.().some(p => p)));

// ---- windows
const ITEMS = ['Iron sword', 'Oak shield', 'Travel cloak', 'Healing draught', 'Rope', 'Lantern', 'Bread', 'Map of the vale', 'Copper ring', 'Leather boots', 'Wool hat', 'Fishing rod', 'Whetstone', 'Candles', 'Herb pouch', 'Silver key', 'Old coin', 'Bandages', 'Flint', 'Blanket'];
const HUES = [18, 42, 96, 150, 200, 260, 320];
function bag() {
  let ticks = 0;
  const w = W.open({
    id: 'bag', title: 'Bag', sub: `${ITEMS.length} things`, size: '',
    tabs: () => [{ id: 'all', label: 'All' }, { id: 'gear', label: 'Gear', badge: ticks ? String(ticks) : '' }],
    render: (body, tab) => `<ul class="rv-list">${ITEMS.filter((_, i) => tab === 'all' || i % 3 === 0).map((n, i) => `<li><button type="button" class="rv-item" data-item="${i}"><i class="rv-swatch" style="background:hsl(${HUES[i % HUES.length]} 45% 45%)"></i><b>${esc(n)}</b><small>${(i * 7) % 40 + 1} gold</small></button></li>`).join('')}</ul>`,
    foot: (f, win) => { f.innerHTML = '<button type="button" class="uk-btn uk-ghost" data-close>Close</button><button type="button" class="uk-btn uk-primary" data-redraw>Redraw (keeps scroll)</button>'; f.querySelector('[data-redraw]').onclick = () => { ticks++; win.render(); }; },
  });
  w.body.addEventListener('click', e => { const b = e.target.closest('[data-item]'); if (b) toast(`${ITEMS[+b.dataset.item]} picked`, 'info'); });
  return w;
}
function stack() {
  bag();
  W.open({ id: 'second', title: 'On top', size: 'narrow', render: () => '<p>This window sits on top of the bag. Esc or B closes only this one.</p>', foot: '<button type="button" class="uk-btn uk-primary" data-close>Back to the bag</button>' });
}
function big() {
  W.open({ id: 'big', title: 'A big window', size: 'wide', render: () => `<p class="uk-dim">Taller than the screen, so it goes full screen and its body scrolls.</p>${Array.from({ length: 30 }, (_, i) => `<p>Line ${i + 1} of a long story.</p>`).join('')}`, foot: '<button type="button" class="uk-btn uk-primary" data-close>Done</button>' });
}

// ---- key bindings
const ACTIONS = [
  { group: 'Move', id: 'jump', name: 'Jump', keys: ['Space'], pad: [0] },
  { group: 'Move', id: 'dodge', name: 'Dodge', keys: ['KeyQ'], pad: [1] },
  { group: 'Move', id: 'sneak', name: 'Sneak (on / off)', keys: ['KeyX'], pad: [10] },
  { group: 'Fight', id: 'attack', name: 'Attack', keys: ['Mouse0', 'KeyJ'], pad: [7] },
  { group: 'Fight', id: 'block', name: 'Block (hold)', keys: ['ShiftLeft'], pad: [6], mode: 'hold' },
  { group: 'Fight', id: 'use', name: 'Talk / use', keys: ['KeyE'], pad: [2] },
  { group: 'Windows', id: 'bag', name: 'Bag', keys: ['KeyB', 'KeyI'], pad: [13] },
  { group: 'Windows', id: 'map', name: 'Map', keys: ['KeyM'], pad: [14] },
];
const B = createBindings({ game: 'uikit-review', actions: ACTIONS });
const bindings = B.load();
window.uikitReview.bindings = bindings;
function showHints() {
  const c = B.conflicts(bindings);
  document.getElementById('rv-conflicts').textContent = c.length ? `${c.length} key${c.length > 1 ? 's' : ''} on two actions` : 'Every key has one owner.';
  document.getElementById('rv-hints').innerHTML = ['jump', 'attack', 'use', 'bag'].map(id => `${esc(B.byId[id].name)} <kbd>${esc(B.hint(bindings, id, state.pad ? 'pad' : 'keys'))}</kbd>`).join(' · ');
}
function controls() {
  const w = W.open({
    id: 'controls', title: 'Controls', size: 'wide',
    render(body, tab, win) {
      body.innerHTML = bindingTableHtml({ B, bindings, prefix: 'uk' });
      wireBindingTable(body, { B, bindings, onChange: () => { win.render(); showHints(); } });
    },
  });
  return w;
}
showHints();

// ---- report (a practice run: nothing leaves the device)
const cvs = document.getElementById('rv-canvas'), g = cvs.getContext('2d');
const grad = g.createLinearGradient(0, 0, 320, 120); grad.addColorStop(0, '#2b6b8a'); grad.addColorStop(1, '#e2aa4c');
g.fillStyle = grad; g.fillRect(0, 0, 320, 120); g.fillStyle = '#fff'; g.font = '600 20px system-ui'; g.fillText('A picture of the game', 60, 66);
const reporter = createReporter({
  game: 'uikit-review', context: () => ({ build: 'review', theme: sel.value }),
  fetch: async (url, opts) => { state.reports.push({ url, body: JSON.parse(opts.body) }); return { ok: true }; },
});
function report() {
  return openReport({ reporter, open: W.open, prefix: 'uk', text: { sent: 'Practice run: the report was built and would have been sent.' } });
}

// ---- touch
const hero = document.getElementById('rv-hero'), out = document.getElementById('rv-touch-out');
const pos = { x: 0.5, y: 0.4 };
createTouchControls({
  host: document.getElementById('rv-field'),
  layout: { stick: { size: 120 }, buttons: [{ id: 'attack', label: 'Attack', big: true }, { id: 'jump', label: 'Jump' }, { id: 'block', label: 'Block' }] },
  onMove: (x, y) => { state.touch.x = x; state.touch.y = y; },
  onDown: id => { state.touch.presses.push(id); if (id === 'block') { state.touch.block = true; hero.classList.add('blocking'); } out.textContent = id === 'block' ? 'Blocking' : `${id[0].toUpperCase()}${id.slice(1)}!`; },
  onUp: id => { if (id === 'block') { state.touch.block = false; hero.classList.remove('blocking'); out.textContent = 'Ready'; } },
});
let last = performance.now();
(function step(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  pos.x = Math.min(0.95, Math.max(0.05, pos.x + state.touch.x * dt * 0.5));
  pos.y = Math.min(0.9, Math.max(0.08, pos.y + state.touch.y * dt * 0.5));
  hero.style.left = `${pos.x * 100}%`; hero.style.top = `${pos.y * 100}%`;
  state.touch.pos = { ...pos };
  requestAnimationFrame(step);
})(last);

// ---- wiring
const OPEN = { bag, stack, big, controls, report };
document.addEventListener('click', async e => {
  const o = e.target.closest('[data-open]'); if (o && !o.closest('.uk-win')) { state.opened++; OPEN[o.dataset.open](); return; }
  const t = e.target.closest('[data-toast]'); if (t) { toast(t.dataset.toast, t.dataset.kind); return; }
  const d = e.target.closest('[data-dlg]'); if (!d) return;
  const outEl = document.getElementById('rv-dlg-out');
  if (d.dataset.dlg === 'ask') outEl.textContent = (await ask({ title: 'Sell the lantern?', text: 'You get 12 gold for it.', ok: 'Sell it' })) ? 'Sold.' : 'Kept it.';
  if (d.dataset.dlg === 'check') { const r = await askCheck({ title: 'Leave the shop?', text: 'Your basket empties.', check: "Don't ask again until I close the shop", ok: 'Leave' }); outEl.textContent = r.ok ? `Left${r.checked ? ', and will not be asked again' : ''}.` : 'Stayed.'; }
  if (d.dataset.dlg === 'text') { const n = await askText({ title: 'Name your horse', value: 'Clover', ok: 'Name it' }); outEl.textContent = n ? `Your horse is ${n}.` : 'No name yet.'; }
});
addEventListener('keydown', e => { if (e.code === 'KeyB' && !W.count() && !e.target.closest('input, textarea, select')) bag(); });
window.uikitReview.ready = true;
