// House Kit review page — the "Trades & farm" tab (2026-11-30): every workyard (styles.json industry, js/trades.js) on
// one field, each labelled over the 3D view (no browser tooltips): the blacksmith's forge, charcoal burner, butcher and
// smokehouse, tannery, carpenter, cooper, potter, weaver and dyer, baker, brewer; pig sty, sheep fold, cattle byre,
// stable yard, hen yard, kitchen garden, farmyard. Built through the public entry point: build({ workyards }).
// ?mode=trades&tgroup=all|trade|farm|era|town&tseed=<n>   (era = the era town pieces + project before / after looks, 2026-12-01;
// town = round-3 furniture, shop signs (every pictogram), window displays, awnings and the town's extra pieces, 2026-12-02)
import { industryList } from './trades.js';
import { TOWN_PIECES, SIGN_ICONS, WINDOW_GOODS } from './town-pieces.js';

export function tradesTab(P) {
  const { state, $, el, fmt } = P;
  const Q = new URLSearchParams(location.search);
  state.tgroup = ['all', 'trade', 'farm', 'era', 'town'].includes(Q.get('tgroup')) ? Q.get('tgroup') : 'all';
  state.tseed = +(Q.get('tseed') || 1);
  function build() {
    if (state.tgroup === 'era') return buildEra(ERA);
    if (state.tgroup === 'town') return buildEra(TOWN, 14);
    const S = P.styles(), list = industryList(S).filter(w => state.tgroup === 'all' || w.group === state.tgroup);
    const phone = P.stageWidth() < 700, cols = phone ? 3 : 4, cw = 22, cd = 19;
    const rows = Math.ceil(list.length / cols);
    const desc = { seed: state.tseed, culture: state.culture, quality: state.quality, workyards: list.map((w, i) => ({ kind: w.id, at: [(i % cols) * cw, Math.floor(i / cols) * cd], facing: Math.PI })) };
    const res = P.hk().build(desc, {});
    P.addBuilt(res);
    list.forEach((w, i) => P.label(w.label, [(i % cols) * cw, 9, Math.floor(i / cols) * cd + w.size[1] / 2 - 1], 'row'));
    const W = (cols - 1) * cw, D = (rows - 1) * cd;
    P.content.add(P.groundMesh(-cw / 2 - 2, -cd / 2 - 2, W + cw / 2 + 2, D + cd / 2 + 2, () => -0.03, 4));
    P.showDesc(desc, 'workyards: any of hk.names().workyards — a planner reads their sizes there');
    P.statRows($('tstats'), [['Workyards', fmt(list.length)], ['Buildings', fmt(res.stats.houses)], ['Collision boxes', fmt(res.stats.boxes)], ['Triangles', fmt(res.stats.triangles)]]);
    P.frame(Math.max(W, D) * 0.6 + 12, P.v3(W / 2, 0, D / 2), true);
    const c = P.controls(), cam = P.camera();
    c.target.set(W / 2, 0, D / 2); cam.position.set(W / 2 - 8, Math.max(W, D) * 0.75 + 18, D / 2 + Math.max(W, D) * 0.75 + 12); c.update();
  }
  /** Era & projects (2026-12-01, Larkfield): the era town pieces and the town projects' before / after looks, a broken and a mended bridge. */
  function buildEra(list = ERA, cell = 20) {
    const town = list === TOWN, phone = P.stageWidth() < 700, cols = phone ? 3 : town ? 8 : 4, cw = town ? (phone ? 14 : cell) : 30, cd = town ? 14 : 30, rows = Math.ceil(list.length / cols) + (town ? 0 : 1);
    const at = i => [(i % cols) * cw, Math.floor(i / cols) * cd];
    const desc = { seed: state.tseed, culture: state.culture, quality: state.quality, props: list.map(([kind, , extra], i) => ({ kind, at: at(i), facing: Math.PI, ...(extra || {}) })),
      bridges: town ? [] : [{ a: [0, rows * cd - cd + 4], b: [24, rows * cd - cd + 4], y: 1.6, base: -1, kind: 'stone', width: 6, broken: true }, { a: [36, rows * cd - cd + 4], b: [60, rows * cd - cd + 4], y: 1.6, base: -1, kind: 'stone', width: 6 }] };
    const res = P.hk().build(desc, {});
    P.addBuilt(res);
    list.forEach(([, label], i) => P.label(label, [at(i)[0], 7, at(i)[1] + 6], 'row'));
    if (!town) { P.label('Broken bridge (before)', [12, 6, rows * cd - cd + 9], 'row'); P.label('Mended (after)', [48, 6, rows * cd - cd + 9], 'row'); }
    const W = Math.max((cols - 1) * cw, 60), D = rows * cd;
    P.content.add(P.groundMesh(-cw / 2 - 2, -cd / 2 - 2, W + cw / 2 + 2, D, () => -0.03, 4));
    P.showDesc(desc, 'props: the era pieces (TRADE_PROPS); bridges: broken: true for the before look');
    P.statRows($('tstats'), [['Pieces', fmt(list.length)], ['Collision boxes', fmt(res.stats.boxes)], ['Triangles', fmt(res.stats.triangles)]]);
    P.frame(Math.max(W, D) * 0.6 + 12, P.v3(W / 2, 0, D / 2), true);
    const c = P.controls(), cam = P.camera();
    c.target.set(W / 2, 0, D / 2); cam.position.set(W / 2 - 8, Math.max(W, D) * 0.75 + 18, D / 2 + Math.max(W, D) * 0.75 + 12); c.update();
  }
  function sync() {
    const chips = (box, items, get, set) => box.replaceChildren(...items.map(([v, text]) => {
      const b = el('button', { type: 'button', class: 'hk-chip', role: 'radio', 'aria-checked': String(get() === v), text });
      b.addEventListener('click', () => { set(v); P.syncPanel(); P.rebuild(); });
      return b;
    }));
    chips($('tgroup'), [['all', 'All'], ['trade', 'Trades'], ['farm', 'Farm'], ['era', 'Era & projects'], ['town', 'Town & rooms']], () => state.tgroup, v => { state.tgroup = v; });
    $('tseed').textContent = String(state.tseed);
  }
  function wire() {
    $('tseed-prev').addEventListener('click', () => { state.tseed = Math.max(1, state.tseed - 1); P.syncPanel(); P.rebuild(); });
    $('tseed-next').addEventListener('click', () => { state.tseed++; P.syncPanel(); P.rebuild(); });
  }
  function url(u) { if (state.mode === 'trades') { u.searchParams.set('tgroup', state.tgroup); u.searchParams.set('tseed', state.tseed); } else { u.searchParams.delete('tgroup'); u.searchParams.delete('tseed'); } }
  return { build, sync, wire, url };
}

const ERA = [['phone-box', 'Phone box'], ['bus-stop', 'Bus stop'], ['bandstand', 'Bandstand'], ['chalkboard', 'Chalkboard'], ['lamp-post', 'Street lamp'], ['notice-board', 'Notice board'],
  // the town projects, before → after (scaffold = the 3 build days) — round 3, Larkfield A10
  ['fallen-trees', 'Mill Road: fallen trees (before)'], ['log-pile', 'Mill Road: cleared (after)'],
  ['road-washout', 'Upper road: washed out (before)'], ['road-mended', 'Upper road: mended (after)'],
  ['ferry-beached', 'Ferry: beached (before)'], ['ferry-moored', 'Ferry: mended at its jetty (after)'],
  ['boarded', 'Halt: boarded (before)'], ['halt-platform', 'Halt: platform + water tower (after)'],
  ['flower-clock', 'Flower clock (before)'], ['flower-clock', 'Flower clock (after)', { look: 'planted' }],
  ['radio-mast', 'Radio mast (before)'], ['radio-mast', 'Radio mast (after)', { look: 'new' }],
  ['glasshouse-ruin', 'Glasshouse ruin (before)'], ['glasshouse', 'Glasshouse (after)'],
  ['square-lamps', 'Square lamps: bare (before)', { look: 'bare', w: 16, d: 12 }], ['square-lamps', 'Square lamps: lit (after)', { look: 'lit', w: 16, d: 12 }],
  ['market-tables', 'Market tables: stacked (before)', { look: 'stacked' }], ['market-tables', 'Market: set out (after)', { look: 'set' }],
  ['timber-pile', 'Fire lookout: timber (before)'], ['lookout-tower', 'Fire lookout (after)'],
  ['kitchen-annex', "The Kettle's new kitchen (after)"], ['animal-annex', "Ruben's animal clinic (after)"], ['valley-sign', 'Valley Fair sign (after)'], ['bunting', 'Bunting (reopened halls)'],
  ['scaffold', 'Scaffold (the build days)', { w: 9, d: 6, h: 7.5 }], ['scaffold', 'Scaffold round a piece', { w: 6, d: 4, h: 4 }]];

/** Town & rooms (2026-12-02): every round-3 town piece — furniture, a shop sign per pictogram, a window display per goods kind, awnings, the extras. */
const TOWN = [
  ...Object.keys(TOWN_PIECES).filter(k => !['shop-sign', 'window-display', 'awning', 'glasshouse', 'pier', 'lookout-tower'].includes(k)).map(k => [k, k.replace(/-/g, ' ')]),
  ...SIGN_ICONS.map(icon => ['shop-sign', 'sign: ' + icon, { icon }]),
  ...WINDOW_GOODS.map(goods => ['window-display', 'window: ' + goods, { goods }]),
  ['awning', 'awning'], ['lookout-tower', 'fire lookout'], ['glasshouse', 'glasshouse'], ['pier', 'pier', { len: 12 }],
];
