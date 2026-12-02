// Screen preview from the mock snapshot (tests/fixtures/mock-state.json) — how tests/walk.mjs opens every screen
// before app.js feeds live state, and a quick look for anyone: index.html?ui=shop (once app.js forwards ?ui=, see the
// checklist) or from the console: (await import('./js/client/ui/preview.js')).preview('shop').
// It builds one UI over the page's #ui / #hud, feeds every mock message, then shows the asked screen.
import { createUi, loadUiData } from './index.js';
import { closeAll } from './kit.js';
import './screens.js';

const MOCK_FARMS = [
  { id: 'farm_mock', name: 'Lark Hollow', lines: ['Spring 5, year 1', '1,240 coins · Farm Level 2', 'Played 1 h 30 min · solo'], badges: ['device'] },
  { id: 'farm_two', name: 'Thistle Croft', lines: ['Summer 12, year 2', '48,210 coins · Farm Level 8', 'Played 31 h · 3 players'], badges: ['device', 'account'] },
];
let ui = null, mockMsgs = null;

export async function previewUi() {
  if (ui) return ui;
  const data = await loadUiData();
  ui = createUi({ data, send: msg => { (window.larkfieldSent ||= []).push(msg); } });
  mockMsgs = (await (await fetch(new URL('../../../tests/fixtures/mock-state.json', import.meta.url))).json()).messages;
  // the shop / summary / talk windows open from their own messages: feed the world first, open those on request
  for (const m of mockMsgs) if (!['ui', 'day'].includes(m.type)) ui.feed(m);
  for (const m of mockMsgs) if (m.type === 'ui' || m.type === 'day') ui.state.feed(m);
  const loop = t => { ui.frame(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  document.querySelectorAll('.lf-title').forEach(n => n.remove());     // main.js's round-0 card (app.js replaces it in L6)
  window.larkfield = { ...(window.larkfield || {}), screen: () => ui.current(), ui };
  return ui;
}

/** Show one screen from the mock: front screens by name, windows by name, 'play' = the HUD. */
export async function preview(name, opts = {}) {
  const u = await previewUi();
  closeAll();
  const front = { title: { farms: MOCK_FARMS, last: 'farm_mock' }, farms: { farms: MOCK_FARMS }, creator: {}, naming: {}, loading: { farm: 'Lark Hollow' } };
  if (name in front) {
    const r = u.show(name, { ...front[name], ...opts });
    if (name === 'loading') { r.done('valley'); r.set('farm', 0.6); }
    return u;
  }
  u.show('play');
  if (name !== 'play' && name !== 'hud') u.open(name, opts);
  return u;
}
