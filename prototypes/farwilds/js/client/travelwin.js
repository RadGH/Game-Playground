// Far Wilds F2 — the travel windows behind ☰: Travel skills (each skill's level, its bar to the next, what it gives now
// and at the next level, and what each artifact adds), Artifacts (the five, found or where to look), Companions (the
// animals you tamed, which one follows you, the food you carry and who likes what).
import { esc } from '../../../../uikit/js/windows.js';
import { fmt } from '../../../../shared/format.js';
import { icon } from './icons.js';
import { skillRows, travelState, animalOf, mountOf } from '../rules/travel.js';

const num = (v, unit) => (unit === '×' ? `${(Math.round(v * 100) / 100).toFixed(2)}×` : `${Math.round(v * 10) / 10} ${unit}`);

export function openSkills(app) {
  const { D } = app;
  return app.windows.open({
    id: 'skills', title: 'Travel skills', size: 'narrow', cls: 'fw-skillwin',
    render(body) {
      const rows = skillRows(D, app.char.fw);
      body.innerHTML = `<div class="fw-skills"><p class="fw-dim">Every way of getting around gets better as you use it. Artifacts add to them for good.</p>
        ${rows.map(r => `<article class="fw-skill">
          <header>${icon(r.icon, 30)}<div><h4>${esc(r.name)} <b>Level ${fmt(r.level)}</b></h4><p>${esc(r.about)}</p></div></header>
          ${r.need ? `<div class="fw-achbar"><i style="width:${Math.round(r.into / r.need * 100)}%"></i></div><small class="fw-dim">${fmt(Math.floor(r.into))} of ${fmt(r.need)} ${esc(r.per)} to level ${fmt(r.level + 1)}</small>` : '<small class="fw-dim">The highest level.</small>'}
          <table class="fw-gives"><tbody>${r.gives.map(g => `<tr><th>${esc(g.label)}</th><td><b>${esc(num(g.total, g.unit))}</b>${g.next != null ? `<small>next level ${esc(num(g.next + g.art, g.unit))}</small>` : ''}</td></tr>
            ${g.arts.map(a => `<tr class="fw-artrow"><th>${icon('relic', 16)} ${esc(a.name)}</th><td>${a.add > 0 ? '+' : '−'}${esc(num(Math.abs(a.add), g.unit))}</td></tr>`).join('')}`).join('')}</tbody></table>
        </article>`).join('')}</div>`;
    },
  });
}

export function openArtifacts(app) {
  const { D } = app;
  return app.windows.open({
    id: 'artifacts', title: 'Artifacts', size: 'narrow', cls: 'fw-artwin',
    render(body) {
      const t = travelState(app.char.fw), rings = Object.fromEntries(D.bands.rings.map(r => [r.id, r.name]));
      const SK = { glideSink: 'glide', glideSpeed: 'glide', swimSpeed: 'swim', breath: 'swim', rideSpeed: 'ride', climbStamina: 'climb', climbSpeed: 'climb', sailSpeed: 'sail' };
      body.innerHTML = `<div class="fw-arts"><p class="fw-h">${fmt(t.artifacts.length)} of ${fmt(D.travel.artifacts.length)} found</p>
        <p class="fw-dim">One rests on high ground in every ring, under a beam of light you can see from far off. Climb or glide to it and take it: what it gives is yours for good.</p>
        ${D.travel.artifacts.map(a => {
          const got = t.artifacts.includes(a.id), seen = t.seen.includes(a.id);
          const adds = Object.entries(a.adds).map(([k, v]) => { const S = D.travel.skills[SK[k]], g = S?.gives[k]; return g ? `${esc(g.label)} ${v > 0 ? '+' : '−'}${esc(num(Math.abs(v), g.unit))}` : ''; }).filter(Boolean).join(' · ');
          return `<article class="fw-art${got ? ' fw-got' : ''}" style="--art:${a.colour}">${icon(got ? 'relic' : 'lock', 34)}<div>
            <h4>${got || seen ? esc(a.name) : 'Not found yet'}</h4>
            <p>${got ? esc(a.about) : seen ? 'You have seen its light: it waits on the high ground.' : `Somewhere on high ground in ${esc(rings[a.ring] || a.ring)}.`}</p>
            ${got ? `<small>${adds}</small>` : ''}</div></article>`;
        }).join('')}</div>`;
    },
  });
}

export function openCompanions(app) {
  const { D } = app;
  return app.windows.open({
    id: 'companions', title: 'Companions', size: 'narrow', cls: 'fw-petwin',
    render(body) {
      const t = travelState(app.char.fw), TR = app.play?.travel;
      body.innerHTML = `<div class="fw-pets">
        ${t.pets.length ? `<h4 class="fw-h">Your animals</h4><ul class="fw-petlist">${t.pets.map(p => {
          const A = animalOf(D, p.kind), m = mountOf(D, p.kind), on = t.active === p.id;
          return `<li class="${on ? 'fw-on' : ''}">${icon(m ? 'ride' : 'paw', 28)}<div><b>${esc(p.name)}</b><span>${m ? `A mount. ${esc(m.skillText)}` : 'Follows you and fights beside you.'}</span></div>
            ${on ? '<span class="fw-dim">With you</span>' : `<button type="button" class="uk-btn fw-main" data-call="${esc(p.id)}">Call it</button>`}</li>`;
        }).join('')}</ul><p class="fw-dim">One animal is with you at a time. Use beside a mount to ride it; Use again gets off.</p>` : '<p class="fw-dim">No animals yet. Every wild animal has a favourite food: carry some, walk up to one and Use to feed it.</p>'}
        <h4 class="fw-h">Who likes what</h4>
        <ul class="fw-foodlist">${D.travel.animals.map(A => { const F = D.travel.foods[A.food]; return `<li><i style="background:${F.colour}"></i><div><b>${esc(A.name)}</b><span>${esc(D.bands.rings.find(r => r.id === A.ring)?.name || '')} · likes ${esc(F.plural)} (${F.node ? 'they grow near it' : 'beaten monsters drop them'})${A.mount ? ` · a mount: ${esc(A.mount.skillText)}` : ''}</span></div><em>${fmt(t.food[A.food] || 0)}</em></li>`; }).join('')}</ul>
      </div>`;
      body.onclick = e => {
        const b = e.target.closest('[data-call]'); if (!b) return;
        TR?.setActive(b.dataset.call); app.cue('ui.click');
        app.windows.find('companions')?.render();
      };
    },
  });
}
