// House Kit review page — the "Trades & farm" tab (2026-11-30): every workyard (styles.json industry, js/trades.js) on
// one field, each labelled over the 3D view (no browser tooltips): the blacksmith's forge, charcoal burner, butcher and
// smokehouse, tannery, carpenter, cooper, potter, weaver and dyer, baker, brewer; pig sty, sheep fold, cattle byre,
// stable yard, hen yard, kitchen garden, farmyard. Built through the public entry point: build({ workyards }).
// ?mode=trades&tgroup=all|trade|farm&tseed=<n>
import { industryList } from './trades.js';

export function tradesTab(P) {
  const { state, $, el, fmt } = P;
  const Q = new URLSearchParams(location.search);
  state.tgroup = ['all', 'trade', 'farm'].includes(Q.get('tgroup')) ? Q.get('tgroup') : 'all';
  state.tseed = +(Q.get('tseed') || 1);
  function build() {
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
  function sync() {
    const chips = (box, items, get, set) => box.replaceChildren(...items.map(([v, text]) => {
      const b = el('button', { type: 'button', class: 'hk-chip', role: 'radio', 'aria-checked': String(get() === v), text });
      b.addEventListener('click', () => { set(v); P.syncPanel(); P.rebuild(); });
      return b;
    }));
    chips($('tgroup'), [['all', 'All'], ['trade', 'Trades'], ['farm', 'Farm']], () => state.tgroup, v => { state.tgroup = v; });
    $('tseed').textContent = String(state.tseed);
  }
  function wire() {
    $('tseed-prev').addEventListener('click', () => { state.tseed = Math.max(1, state.tseed - 1); P.syncPanel(); P.rebuild(); });
    $('tseed-next').addEventListener('click', () => { state.tseed++; P.syncPanel(); P.rebuild(); });
  }
  function url(u) { if (state.mode === 'trades') { u.searchParams.set('tgroup', state.tgroup); u.searchParams.set('tseed', state.tseed); } else { u.searchParams.delete('tgroup'); u.searchParams.delete('tseed'); } }
  return { build, sync, wire, url };
}
