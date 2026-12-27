// Eugene Drive — the Roadmap (owner 2026-12-27): the goals and iterations with their status, and every place drawn
// simpler than the real one, grouped (simplified interchanges, wrong type of road, missing details, landmarks to render
// later, other) with counts, open / fixed chips and a Go there for each. Data: data/roadmap.json (the bake adds its own
// findings; looks add theirs).
import { fmt } from '../../../../shared/format.js';
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const GOAL = { done: 'Done', progress: 'In progress', planned: 'Planned' };
const STATUS = { open: 'Open', fixed: 'Fixed', wontfix: "Won't fix" };

export function openRoadmap(app) {
  const R = app.roadmap || { goals: [], places: [], categories: [] };
  const v = { tab: 'places', filter: 'open', cat: 'all' };
  return app.windows.open({
    id: 'roadmap', title: 'Roadmap', size: 'wide', cls: 'eu-win eu-roadmap',
    tabs: [{ id: 'places', label: 'Places' }, { id: 'goals', label: 'Goals' }], tab: 'places',
    render(body, tab) {
      v.tab = tab || v.tab;
      if (v.tab === 'goals') {
        body.innerHTML = `<p class="eu-dim">What was asked for and how far along it is.</p><ul class="eu-goals">${R.goals.map(g => `<li class="eu-goal is-${g.status}"><span class="eu-tag">${GOAL[g.status] || g.status}</span><div><b>${esc(g.title)}</b><span>${esc(g.text)}</span></div><em>${esc(g.iteration || '')}</em></li>`).join('')}</ul>`;
        return;
      }
      const counts = s => R.places.filter(p => (v.cat === 'all' || p.category === v.cat) && (s === 'all' || p.status === s)).length;
      const list = R.places.filter(p => (v.cat === 'all' || p.category === v.cat) && (v.filter === 'all' || p.status === v.filter));
      const byCat = R.categories.map(c => ({ ...c, items: list.filter(p => p.category === c.id), total: R.places.filter(p => p.category === c.id && (v.filter === 'all' || p.status === v.filter)).length }));
      body.innerHTML = `
        <div class="eu-chips" role="group" aria-label="Show">${['open', 'fixed', 'wontfix', 'all'].map(s => `<button type="button" data-f="${s}" aria-pressed="${v.filter === s}">${s === 'all' ? 'All' : STATUS[s]} <em>${counts(s)}</em></button>`).join('')}</div>
        <div class="eu-chips" role="group" aria-label="Category"><button type="button" data-c="all" aria-pressed="${v.cat === 'all'}">Every kind</button>${R.categories.map(c => `<button type="button" data-c="${c.id}" aria-pressed="${v.cat === c.id}">${esc(c.label)} <em>${R.places.filter(p => p.category === c.id && (v.filter === 'all' || p.status === v.filter)).length}</em></button>`).join('')}</div>
        ${byCat.filter(c => c.items.length).map(c => `<section class="eu-rm-cat"><h3>${esc(c.label)} <em>${c.items.length}</em></h3><ul class="eu-rm">${c.items.map(p => `
          <li class="eu-rm-item is-${p.status}">
            <div class="eu-rm-text"><b>${esc(p.name)}</b><span>${esc(p.what)}</span>
              <small>${STATUS[p.status] || p.status}${p.fixedIn ? ' in ' + esc(p.fixedIn) : ''}${p.note ? ' · ' + esc(p.note) : ''} · found ${esc(p.found)} by ${p.by === 'bake' ? 'the map check' : 'looking'}${p.latlon ? ` · ${fmt(p.latlon[0], { decimals: 4, group: false })}, ${fmt(p.latlon[1], { decimals: 4, group: false })}` : ''}</small></div>
            <div class="eu-rm-go"><button type="button" class="eu-primary" data-go="${esc(p.id)}">Go there</button><button type="button" data-foot="${esc(p.id)}">On foot</button></div>
          </li>`).join('')}</ul></section>`).join('') || '<p class="eu-dim">Nothing here.</p>'}`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.f) { v.filter = b.dataset.f; app.windows.find('roadmap')?.render(); return; }
        if (b.dataset.c) { v.cat = b.dataset.c; app.windows.find('roadmap')?.render(); return; }
        const id = b.dataset.go || b.dataset.foot, p = R.places.find(q => q.id === id); if (!p) return;
        app.goTo(p.at.x, p.at.z, p.name, { foot: !!b.dataset.foot });
      };
    },
  });
}
