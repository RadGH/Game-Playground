// Who lives where: the matrix as a readable table (biomes × animals, coloured by how common), each animal's model status,
// the survey of model sources and the costed fal.ai proposal. Plain HTML — no 3D on this view.
import { FAUNA, faunaList, STATUS_LABEL, LEVELS } from '../plan.js';
import { biomeList } from '../../../biomekit/js/kit.js';

export async function mount(ctx) {
  const { ui } = ctx;
  const el = ctx.sheet;
  const kinds = faunaList();
  const biomes = biomeList();
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let filter = 'all';

  el.appendChild(h('h2', null, 'Who lives where'));
  const intro = h('p', 'fk-about', `${biomes.length} biomes × ${kinds.length} animals. A coloured square = it lives there; the letter and colour say how common. The dot under each animal's name says whether its model is ready.`);
  el.appendChild(intro);
  const filters = h('div', 'fk-filters');
  const seg = h('div', 'fk-seg'); seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Animals shown');
  const groups = [['all', 'All animals'], ['bird', 'Birds'], ['mammal', 'Large animals'], ['small', 'Small animals'], ['insect', 'Insects'], ['cold', 'Reptiles, frogs, fish'], ['fantasy', 'Fantasy']];
  for (const [v, t] of groups) { const b = h('button', null, t); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = v; b.onclick = () => { filter = v; for (const x of seg.children) x.setAttribute('aria-checked', String(x === b)); draw(); }; seg.appendChild(b); }
  seg.children[0].setAttribute('aria-checked', 'true');
  filters.appendChild(seg); el.appendChild(filters);
  const legend = h('div', 'fk-legend');
  for (const [k, v] of Object.entries(LEVELS)) { const s = h('span'); const i = h('i'); i.style.background = `var(--c-${k})`; s.append(i, `${k.toUpperCase()} = ${v.label}`); legend.appendChild(s); }
  for (const [k, v] of Object.entries(STATUS_LABEL)) { const s = h('span'); const i = h('i', 'dot-' + k); i.style.borderRadius = '50%'; s.append(i, v); legend.appendChild(s); }
  el.appendChild(legend);
  const wrap = h('div', 'fk-table-wrap'); el.appendChild(wrap);

  function draw() {
    const show = kinds.filter(k => filter === 'all' || (filter === 'fantasy' ? k.fantasy : k.class === filter && !k.fantasy) || (filter === 'bird' && k.drawn === 'bird'));
    const t = h('table', 'fk-matrix'), thead = h('thead'), tr = h('tr');
    tr.appendChild(h('th', 'bio', 'Biome'));
    for (const k of show) { const th = h('th', 'ani' + (k.fantasy ? ' fant' : '')); const d = h('div', null, k.label); th.appendChild(d); th.appendChild(h('b', 'dot-' + k.status)); tr.appendChild(th); }
    thead.appendChild(tr); t.appendChild(thead);
    const tb = h('tbody');
    for (const b of biomes) {
      const row = h('tr'), th = h('th', 'bio', b.label); th.appendChild(h('small', null, `${Object.keys(FAUNA.biomes[b.id] || {}).length} animals${b.kind === 'fantasy' ? ' · fantasy' : ''}`)); row.appendChild(th);
      const m = FAUNA.biomes[b.id] || {};
      for (const k of show) { const v = m[k.id], c = v ? (typeof v === 'string' ? v : v.c) : null; const td = h('td', c || '', c ? c.toUpperCase() : ''); row.appendChild(td); }
      tb.appendChild(row);
    }
    t.appendChild(tb); wrap.replaceChildren(t);
  }
  draw();

  // per-animal source table
  el.appendChild(h('h2', null, 'Every animal: where its model comes from'));
  const st = h('table', 'fk-plain'), sh = h('tr');
  for (const c of ['Animal', 'Status', 'Model now', 'Recommended path', 'Looks']) sh.appendChild(h('th', null, c));
  const sthead = h('thead'); sthead.appendChild(sh); st.appendChild(sthead);
  const sb = h('tbody');
  for (const k of kinds) {
    const K = FAUNA.kinds[k.id], r = h('tr');
    r.appendChild(h('td', null, K.label));
    const s = h('td'); s.appendChild(h('span', 'fk-tag ' + K.status, STATUS_LABEL[K.status])); r.appendChild(s);
    r.appendChild(h('td', null, K.source.kind === 'procedural' ? 'built in code here' : K.source.kind === 'code' ? 'rigged model built in code here' : K.source.kind === 'fal' ? 'fal.ai model (paid already)' : K.source.kind === 'quaternius' ? 'free Quaternius model (blocky)' : 'none'));
    r.appendChild(h('td', null, K.recommend));
    r.appendChild(h('td', null, K.variations.length + ''));
    sb.appendChild(r);
  }
  st.appendChild(sb); el.appendChild(h('div', 'fk-table-wrap')).appendChild(st);

  // the consistent set: which model each animal uses today, and the one chosen for the long term
  el.appendChild(h('h2', null, 'Consistent set: which model each animal uses'));
  el.appendChild(h('p', 'fk-about', 'Owner 2026-11-30: fal.ai models for regular animals too, CC0 as the fallback, so the set can become one family. "Today" is what a game gets now; "Long term" is the chosen set.'));
  const SET = { fal: 'fal.ai', cc0: 'Free CC0', procedural: 'Our code', none: 'None yet' };
  const ROLE = { scenery: 'Wild', farm: 'Farm & village', monster: 'Monster', mount: 'Mount' };
  const ct = h('table', 'fk-plain'), chd = h('thead'), chr = h('tr');
  for (const c of ['Animal', 'Role', 'Today', 'Long term', 'fal.ai models', 'Free CC0 models']) chr.appendChild(h('th', null, c));
  chd.appendChild(chr); ct.appendChild(chd);
  const cb = h('tbody');
  for (const k of kinds) {
    const K = FAUNA.kinds[k.id], S = K.set || {}, r = h('tr');
    r.appendChild(h('td', null, K.label)); r.appendChild(h('td', null, ROLE[K.role] || ''));
    const td = h('td'); td.appendChild(h('span', 'fk-tag ' + (S.today === 'none' ? 'needs-paid' : S.today === S.longTerm ? 'ready' : 'free-model'), SET[S.today] || '')); r.appendChild(td);
    r.appendChild(h('td', null, SET[S.longTerm] || ''));
    r.appendChild(h('td', null, (S.fal || []).map(m => m.model + (m.role === 'monster' ? ' (monster)' : m.dress ? ' (' + m.dress + ')' : '')).join(', ')));
    r.appendChild(h('td', null, (S.cc0 || []).map(m => m.model).join(', ')));
    cb.appendChild(r);
  }
  ct.appendChild(cb); el.appendChild(h('div', 'fk-table-wrap')).appendChild(ct);

  // survey
  el.appendChild(h('h2', null, 'Where good models could come from'));
  const sv = h('table', 'fk-plain'), svh = h('tr');
  for (const c of ['Source', 'Licence', 'What it has', 'Verdict']) svh.appendChild(h('th', null, c));
  const svt = h('thead'); svt.appendChild(svh); sv.appendChild(svt);
  const svb = h('tbody');
  for (const s of FAUNA.sources) { const r = h('tr'); for (const v of [s.name, s.licence, s.what, s.verdict]) r.appendChild(h('td', null, v)); svb.appendChild(r); }
  sv.appendChild(svb); el.appendChild(h('div', 'fk-table-wrap')).appendChild(sv);

  // costed proposal
  const P = FAUNA.proposal;
  el.appendChild(h('h2', null, 'Proposal: paid models for the large animals (not spent)'));
  el.appendChild(h('p', 'fk-about', P._about));
  const pt = h('table', 'fk-plain'), ph = h('tr');
  for (const c of ['Model', 'Why', 'Priority', 'Price', 'With retries']) ph.appendChild(h('th', null, c));
  const pth = h('thead'); pth.appendChild(ph); pt.appendChild(pth);
  const pb = h('tbody');
  const money = v => 'US$' + v.toFixed(2);
  const tot = { must: 0, should: 0, nice: 0 };
  for (const r of P.rows) {
    const tr2 = h('tr');
    tr2.appendChild(h('td', null, r.model)); tr2.appendChild(h('td', null, r.note)); tr2.appendChild(h('td', null, r.priority));
    tr2.appendChild(h('td', 'num', money(P.price))); tr2.appendChild(h('td', 'num', money(P.price * (1 + P.retry))));
    tot[r.priority] += P.price; pb.appendChild(tr2);
  }
  let run = 0;
  for (const [k, label] of [['must', 'Must-haves'], ['should', '+ should-haves'], ['nice', '+ nice-to-haves (everything)']]) {
    run += tot[k];
    const tr3 = h('tr', 'total'); tr3.appendChild(h('td', null, label)); tr3.appendChild(h('td')); tr3.appendChild(h('td'));
    tr3.appendChild(h('td', 'num', money(run))); tr3.appendChild(h('td', 'num', money(run * (1 + P.retry)))); pb.appendChild(tr3);
  }
  pt.appendChild(pb); el.appendChild(h('div', 'fk-table-wrap')).appendChild(pt);

  return { stats: () => ({ biomes: biomes.length, kinds: kinds.length, proposal: P.rows.length, total: run }) };
}
