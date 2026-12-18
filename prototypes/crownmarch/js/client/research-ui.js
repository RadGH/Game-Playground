// Crownmarch — R5's screens for the science lab, the empire's strength and power: the research screen (every one of the
// 16 lines on its page, what each level gives in numbers, what the next costs and how long it takes at today's science,
// what is locked and why, the tech lines' tiers with the units they open), the lab's card on the command bar, the
// strength chooser at the wagon (or once at the town hall of an empire that began before strengths), and the power
// lines on building cards. Every number is the sim's own rule (js/sim/research.js) — lessons rule 64.
//
//   const RU = createResearchUI({ app, data, ages, research, windows, toast })
//   RU.open(page?)          the research screen (Research / Tech)         RU.refresh()   redraw it when the numbers change
//   RU.labCard(b, btn)      → { lines, acts } for the lab's card          RU.powerLine(b) → card line for a powered building / plant
//   RU.chooseStrength()     → Promise<profile id | null>                  RU.strengthLine(e) → the town panel's line
import { fmt, short } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { points, rate, refusal, effectText, maxed } from '../sim/research.js';

const clock = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return h ? `${h} h ${m} min` : m >= 10 ? `${m} min` : m ? `${m} min ${r} s` : `${r} s`; };

// The Icon Kit's painted pictures for the lines and strengths (iconkit/data/ability-maps/crownmarch.json; shown as they are,
// corners rounded — no frame or plate: the owner's icon rule)
const ICONS = new URL('../../../../iconkit/', import.meta.url);

export function createResearchUI({ app, data, ages, research: RS, windows, toast }) {
  const L = RS.lines;
  let win = null, page = 'research', sig = '', strengthWin = null, icons = {};
  fetch(new URL('data/ability-maps/crownmarch.json', ICONS)).then(r => r.json()).then(m => { icons = m.map || {}; win?.render(); }).catch(() => {});
  const pic = key => icons[key] ? `<img class="cm-rs-ico" alt="" onerror="this.remove()" src="${new URL(`layers/abilities/${icons[key]}.webp`, ICONS).href}">` : '';
  const e = () => app.empire || null;
  /** The research state as the page sees it (the sim's record, with the offer worked out there). */
  const S = () => e()?.research || null;
  const send = async msg => { const r = await app.units.cmd(app.seat, msg); if (r && !r.ok) toast(r.reason, 'bad'); return r; };

  /** One 2 s tick at today's science: points, gold, and how long a project of `need` points takes. */
  function pace(need) {
    const sci = e()?.sci || 0, r = rate(RS, sci);
    return { sci, ...r, secs: r.points > 0 ? Math.ceil(need / r.points) * RS.tick : Infinity, gold: r.gold * (r.points > 0 ? Math.ceil(need / r.points) : 0), perTick: r.gold };
  }
  const level = k => S()?.lv?.[k] || 0;
  /** A line's state for its card: researching / can start / why not / finished. */
  function stateOf(k) {
    const st = S(); if (!st) return { kind: 'off', why: 'No empire.' };
    if (st.proj?.line === k) return { kind: 'now' };
    if (L[k].max != null && level(k) >= L[k].max) return { kind: 'max' };
    const why = refusal(RS, { lv: st.lv, proj: st.proj }, k, { lab: e()?.lab != null });
    return why ? { kind: 'locked', why } : { kind: 'ready' };
  }

  // ---------------------------------------------------------------- the research screen
  function lineCard(k) {
    const D = L[k], n = level(k), st = stateOf(k), next = points(RS, k, n), p = pace(next);
    const cur = S()?.proj?.line === k ? S().proj : null;
    const max = D.max ?? null;
    const now = n ? effectText(RS, k, n) : 'nothing yet';
    const nextTxt = max != null && n >= max ? 'All levels done.' : `Level ${fmt(n + 1)}: ${effectText(RS, k, n + 1)}`;
    const cost = max != null && n >= max ? '' : `${fmt(next)} points · ${p.points > 0 ? `about ${clock(p.secs)} and ${fmt(p.gold)} gold at today's science` : 'no science people yet'}`;
    const pips = max != null && max <= 10 ? `<span class="cm-rs-pips" aria-hidden="true">${Array.from({ length: max }, (_, i) => `<i class="${i < n ? 'cm-on' : ''}"></i>`).join('')}</span>` : `<span class="cm-rs-lvbar" aria-hidden="true"><i style="width:${max ? Math.round(100 * n / max) : Math.min(100, n * 4)}%"></i></span>`;
    const tiers = D.tiers ? `<ol class="cm-rs-tiers">${D.tiers.map(t => { const has = n >= t.at, ageOk = !t.age || (e()?.age || 1) >= t.age; return `<li class="${has ? 'cm-on' : ''}"><b>Level ${fmt(t.at)}</b><span>${esc(t.unit)}</span><small>${esc(t.about)}${t.age ? ` · ${has && ageOk ? 'open' : `with the ${esc(ages.ages[t.age - 1].name)}`}` : ''}</small></li>`; }).join('')}</ol>` : '';
    const chip = st.kind === 'now' ? '<span class="cm-rs-chip cm-rs-now">Researching</span>' : st.kind === 'max' ? '<span class="cm-rs-chip cm-rs-max">Done</span>' : st.kind === 'ready' ? '<span class="cm-rs-chip cm-rs-ok">Offered</span>' : '<span class="cm-rs-chip">Waiting</span>';
    const prog = cur ? `<div class="cm-rs-prog"><span>${fmt(cur.need - cur.left)} of ${fmt(cur.need)} points · ${fmt(cur.paid)} gold paid</span><div class="cm-bar cm-bar-build"><i style="width:${Math.round(100 * (1 - cur.left / cur.need))}%"></i></div></div>` : '';
    const act = st.kind === 'ready' ? `<button type="button" class="cm-btn cm-primary cm-small" data-rs-start="${k}">Research level ${fmt(n + 1)}</button>`
      : st.kind === 'now' ? `<button type="button" class="cm-btn cm-small" data-rs-abort="1">Drop it<small>everything paid is lost</small></button>`
      : st.kind === 'locked' ? `<p class="cm-rs-why">${esc(st.why)}</p>` : '';
    return `<article class="cm-rs-line cm-rs-${st.kind}" data-line="${k}">
      <header>${pic('research.' + k)}<b>${esc(D.name)}</b>${chip}</header>
      <div class="cm-rs-lv"><span>Level <b>${fmt(n)}</b>${max != null ? ` of ${fmt(max)}` : ''}</span>${pips}</div>
      <p class="cm-rs-what">${esc(D.what)}</p>
      <dl class="cm-rs-nums"><div><dt>Now</dt><dd>${esc(now)}</dd></div>${max != null && n >= max ? '' : `<div><dt>Next</dt><dd>${esc(nextTxt.replace(/^Level \d+: /, ''))}</dd></div><div><dt>Costs</dt><dd>${esc(cost)}</dd></div>`}</dl>
      ${tiers}${prog}${act}
    </article>`;
  }
  function render(body) {
    const E = e();
    if (!E) { body.innerHTML = '<p class="cm-dim">Unpack your wagon and raise a town hall first.</p>'; return; }
    const st = S(), lab = E.lab != null, sci = E.sci || 0, r = rate(RS, sci), cur = st?.proj;
    const head = !lab
      ? `<section class="cm-rs-head cm-rs-nolab"><b>No science lab yet</b><p>Lay a foundation beside a road and make it a Science Lab (from the ${esc(ages.ages[(data.kinds.lab.age || 3) - 1].name)}: ${fmt(data.kinds.lab.gold)} gold, ${fmt(data.kinds.lab.wood)} wood). One an empire. You can read every line here meanwhile.</p></section>`
      : `<section class="cm-rs-head">
          <div class="cm-rs-sci"><span class="cm-tp-k">Science</span><b>${fmt(sci)}</b><span>people · ${fmt(E.split?.science || 0)}% of your town</span>
            <div class="cm-step"><button type="button" class="cm-btn cm-small" data-rs-sci="-5"${(E.split?.science || 0) <= 0 ? ' aria-disabled="true"' : ''} aria-label="Fewer in science">−</button><output>${fmt(E.split?.science || 0)}%</output><button type="button" class="cm-btn cm-small" data-rs-sci="5" aria-label="More in science">+</button></div></div>
          <p class="cm-rs-rate">${r.points > 0 ? `Every 2 s: <b>${fmt(r.points)}</b> points for <b>${fmt(r.gold)}</b> gold (while you have more than that).` : sci > 0 ? 'Under 20 people in science: no progress at all. Put more to science.' : 'Nobody in science: put some of your people to it (they stop making the houses grow).'}</p>
          ${cur ? `<div class="cm-rs-cur"><b>${esc(L[cur.line].name)} → level ${fmt(level(cur.line) + 1)}</b><span>${fmt(cur.need - cur.left)} of ${fmt(cur.need)} points${r.points > 0 ? ` · about ${clock(Math.ceil(cur.left / r.points) * RS.tick)} left` : ''}</span><div class="cm-bar cm-bar-build"><i style="width:${Math.round(100 * (1 - cur.left / cur.need))}%"></i></div></div>`
            : '<p class="cm-rs-rate">The lab is idle: pick a project below. One at a time; dropping one loses all it was paid.</p>'}
        </section>`;
    const tabs = `<div class="cm-rs-tabs" role="tablist">${Object.entries(RS.pages).map(([id, name]) => `<button type="button" role="tab" class="cm-btn cm-small${page === id ? ' cm-on' : ''}" aria-selected="${page === id}" data-rs-page="${id}">${esc(name)}</button>`).join('')}</div>`;
    const lines = Object.keys(L).filter(k => L[k].page === page);
    const rule = page === 'research'
      ? `The lab offers Farming always, the town lines until they are finished, and the ${["no", "one", "two", "three", "four", "five"][RS.offer] || fmt(RS.offer)} least advanced of the six army lines (Weapons, Armour, Defences, Healing, Vigour, Precision).`
      : 'Tech lines strengthen a whole kind of unit; levels 2, 5 and 10 each open an elite unit with its age.';
    body.innerHTML = `<div class="cm-rs">${head}${tabs}<p class="cm-rs-rule">${esc(rule)}</p><div class="cm-rs-grid">${lines.map(lineCard).join('')}</div></div>`;
  }
  async function act(ev) {
    const t = ev.target.closest('[data-rs-start],[data-rs-abort],[data-rs-page],[data-rs-sci]'); if (!t || t.getAttribute('aria-disabled') === 'true') return;
    if (t.dataset.rsPage) { page = t.dataset.rsPage; win?.render(); return; }
    if (t.dataset.rsSci) { const E = e(); await send({ t: 'econ', split: { ...E.split, science: (E.split.science || 0) + +t.dataset.rsSci } }); return; }
    if (t.dataset.rsAbort) { const r = await send({ t: 'abort' }); if (r?.ok) win?.render(); return; }
    const k = t.dataset.rsStart, r = await send({ t: 'research', line: k });
    if (r?.ok) { toast(`The lab starts on ${L[k].name}.`, 'good', 2500); }
  }

  // ---------------------------------------------------------------- the strength chooser
  function chooseStrength() {
    return new Promise(done => {
      let picked = null;
      strengthWin = windows.open({ id: 'strength', title: 'Your empire\'s strength', size: 'wide', cls: 'cm-strwin', render(body) {
        const P = RS.profiles;
        body.innerHTML = `<div class="cm-str"><p class="cm-dim">Every empire is good at one thing, for the whole game. Pick one (it cannot be changed), or let it be picked for you.</p>
          <div class="cm-str-grid">${P.order.map(id => `<button type="button" class="cm-str-card" data-str="${id}">${pic('strength.' + id)}<b>${esc(P[id].name)}</b><span>${esc(P[id].what)}</span><small>${esc(strengthNumbers(id))}</small></button>`).join('')}</div>
          <div class="cm-str-acts"><button type="button" class="cm-btn" data-str="random">Pick one for me</button></div></div>`;
        body.onclick = ev => { const c = ev.target.closest('[data-str]'); if (!c) return; picked = c.dataset.str === 'random' ? null : c.dataset.str; done(picked ?? 'random'); windows.closeAll(); };
      }, onClose: () => { strengthWin = null; if (picked === null) done(null); } });
    });
  }
  function strengthNumbers(id) {
    const P = RS.profiles[id], pc = v => `${Math.round(v * 100)}%`, who = { air: 'flyers', machine: 'machines', foot: 'foot and horse', walls: 'walls, gates and towers', empire: 'the town' }[P.who];
    if (P.income) return `+${pc(P.income)} food, gold and wood every tick`;
    return [`${who}:`, P.life ? `+${pc(P.life)} life` : '', P.haste ? `+${pc(P.haste)} attack speed` : '', P.regen ? `+${pc(P.regen)} healing` : ''].filter(Boolean).join(' ');
  }
  const strengthLine = E => E?.profile ? `<b>${esc(RS.profiles[E.profile].name)}</b> — ${esc(RS.profiles[E.profile].what)}` : '';

  // ---------------------------------------------------------------- cards
  /** The science lab's card: its project with progress, the people in science, a button to the screen. */
  function labCard(b, btn) {
    const lines = [], acts = [];
    if (b.site || b.upgrading) return { lines, acts };
    const st = S(), cur = st?.proj, sci = e()?.sci || 0, r = rate(RS, sci);
    if (cur) {
      lines.push(`<p class="cm-card-line">Researching <b>${esc(L[cur.line].name)}</b> → level ${fmt(level(cur.line) + 1)} · ${fmt(cur.need - cur.left)} of ${fmt(cur.need)} points${r.points > 0 ? ` · about ${clock(Math.ceil(cur.left / r.points) * RS.tick)} left` : ''}</p>`);
      lines.push(`<div class="cm-bar cm-bar-build"><i style="width:${Math.round(100 * (1 - cur.left / cur.need))}%"></i></div>`);
    } else lines.push('<p class="cm-card-line">The lab is idle: choose a project.</p>');
    lines.push(`<p class="cm-card-line cm-dim">${fmt(sci)} people in science · ${r.points > 0 ? `${fmt(r.points)} points and ${fmt(r.gold)} gold every 2 s` : 'too few to make progress (20 at least)'}</p>`);
    acts.push(btn('research', cur ? 'Research' : 'Choose research', { primary: !cur, hint: 'research' }));
    return { lines, acts };
  }
  /** A plant's or a powered building's line. */
  function powerLine(b) {
    const k = data.kinds[b.kind], P = e()?.power;
    if (k.supply) return `<p class="cm-card-line">Makes <b>${fmt(k.supply)}</b> power${P ? ` · your empire makes ${fmt(P.supply)} and needs ${fmt(P.need)}` : ''}.</p>`;
    if (k.power) return P?.off ? `<p class="cm-card-line cm-bad">Stopped: a power cut (you need ${fmt(P.need)} power and make ${fmt(P.supply)}). Build a power plant.</p>` : `<p class="cm-card-line">Needs <b>${fmt(k.power)}</b> power${P ? ` · you make ${fmt(P.supply)}, need ${fmt(P.need)}` : ''}.</p>`;
    return '';
  }

  return {
    open(p = null) {
      if (p) page = p;
      win = windows.open({ id: 'research', title: 'Research', size: 'wide', cls: 'cm-rswin', render(body) { render(body); body.onclick = act; }, onClose: () => { win = null; } });
      sig = '';
      return win;
    },
    refresh() {
      if (!win || !windows.find('research')) { win = null; return; }
      const E = e(); if (!E) return;
      const s = JSON.stringify([E.research, E.sci, E.split, E.lab, E.age, E.gold > 0]);
      if (s !== sig) { sig = s; win.render(); }
    },
    get isOpen() { return !!win; },
    labCard, powerLine, chooseStrength, strengthLine, strengthNumbers,
  };
}
