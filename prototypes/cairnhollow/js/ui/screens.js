// Cairnhollow — the title (over the living valley), the new-settlement screen (pick your people, name the place, pick a
// valley, calm or normal) and the Load list.
import * as THREE from 'three';
import { fmt } from '../../../../shared/format.js';
import { ask } from '../../../../shared/dialog.js';
import { W, D, H, M, F, FL, GROUND, idx, setMapSize, SIZES } from '../sim/consts.js';
import { generateWorld, MAP_KINDS } from '../sim/world.js';
import { makePerson } from '../sim/people.js';
import { describe } from '../client/saves.js';
import { icon } from './icons.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = ['Cairnhollow', 'Stonemantle', 'Deepbarrow', 'Ironvale', 'Hearthdeep', 'Greyhold', 'Copperhollow', 'Anvilmere', 'Lanternrock', 'Ashbarrow', 'Goldvein', 'Highcairn', 'Mossgate', 'Brightdelving'.replace('delving', 'hold')];
const when = t => { if (!t) return 'not recorded'; const d = new Date(t); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); };

export function createScreens(app) {
  const el = document.getElementById('screens');
  const art = new Map();
  async function raceArt(race) {
    if (art.has(race)) return art.get(race);
    const p = (async () => {
      const [{ createTabard, loadTabardData }, TR, PR, { createPortraitRig }] = await Promise.all([import('../../../../avatar-3d/tabard/js/tabard.js'), import('../../../../avatar-3d/tabard/js/trades.js'), import('../../../../avatar-3d/tabard/js/preset.js'), import('../../../../avatar-3d/tabard/js/portrait.js')]);
      const [Dt, Wd] = await Promise.all([loadTabardData(), TR.loadTrades()]);
      const person = makePerson({ races: app.data.races }, { seed: { dwarf: 41, elf: 17, human: 23 }[race], race, sex: race === 'elf' ? 'female' : 'male' });
      if (race === 'dwarf') { person.look.face.beard = 'braided'; person.look.hair = { id: 'warrior_braids', color: '#a8501e' }; }
      const dress = TR.dressFor({ id: 'race-' + race, seed: 7, job: race === 'dwarf' ? 'smith' : race === 'elf' ? 'bard' : 'farmer' }, Wd, Dt.items, { sex: person.sex, tools: false });
      const t = await createTabard({ body: person.sex, items: dress.items, look: PR.tabardLook(PR.normalizePreset(person.look)), clip: 'idle' });
      t.play('Idle_Loop', 0); for (let i = 0; i < 20; i++) t.update(1 / 30);
      const rig = createPortraitRig({ THREE, renderer: app.view.renderer });
      const c = rig.render(t, { w: 200, h: 220, crop: 'bust', yaw: 20, tilt: 4, frame: 'none', background: ['rgba(0,0,0,0)', 'rgba(0,0,0,0)'], expression: 'smile' });
      const url = c.toDataURL('image/png'); t.dispose?.();
      return url;
    })().catch(e => { console.warn('race art', e); return null; });
    art.set(race, p);
    return p;
  }

  function title() {
    app.mode = 'title'; document.body.dataset.mode = 'title';
    const latest = app.saves.latest();
    el.innerHTML = `<div class="ch-title">
      <h1>Cairnhollow</h1><p class="tag">Dig a home into the mountain, welcome travellers, and keep your people happy.</p>
      <div class="ch-title-menu">
        ${latest ? `<button class="ch-btn ch-primary" data-t="continue">${icon('play', 22)}<span class="cont">Continue<small>${esc(latest.name)} · ${esc(describe(latest).lines.join(' · '))}</small></span></button>` : ''}
        <button class="ch-btn ${latest ? '' : 'ch-primary'}" data-t="new">${icon('sparkles', 22)}New settlement</button>
        <button class="ch-btn" data-t="load" ${app.saves.list().length ? '' : 'disabled'}>${icon('folder-open', 22)}Load</button>
      </div>
      <div class="ch-title-small">
        <button class="ch-btn ch-small" data-t="news">${icon('newspaper', 16)}What's new</button>
        <button class="ch-btn ch-small" data-t="help">${icon('book-open', 16)}How to play</button>
        <button class="ch-btn ch-small" data-t="settings">${icon('settings', 16)}Settings</button>
        <button class="ch-btn ch-small" data-t="credits">${icon('info', 16)}Credits</button>
      </div></div><div class="ch-acct" data-acct></div>`;
    try { import('../../../../shared/rgs-signin.js').then(({ accountButton }) => { const h = el.querySelector('[data-acct]'); if (h && !h.firstChild) h.append(accountButton({ game: 'cairnhollow', gameName: 'Cairnhollow' })); }).catch(() => {}); } catch { /* offline */ }
    app.news.button?.(el.querySelector('[data-t=news]'));
    app.setSpeed(1);
    el.onclick = async (e) => {
      const b = e.target.closest('[data-t]'); if (!b) return;
      app.audio.play('ui.click');
      const t = b.dataset.t;
      if (t === 'continue') { if (await app.loadSlot(latest.slot)) app.play(); }
      else if (t === 'new') newSettlement();
      else if (t === 'load') loadWindow();
      else if (t === 'news') app.news.open();
      else if (t === 'help') app.gw.goals();
      else if (t === 'settings') app.gw.settings();
      else if (t === 'credits') app.credits.open();
    };
  }

  function newSettlement() {
    app.mode = 'new'; document.body.dataset.mode = 'new';
    const st = { race: 'dwarf', seed: Math.floor(Math.random() * 99999) + 1, mode: 'calm', size: 'small', kind: 'valley', name: NAMES[Math.floor(Math.random() * NAMES.length)] };
    const R = app.data.races.races;
    el.innerHTML = `<div class="ch-new"><div class="ch-new-in">
      <h2>${icon('sparkles', 26)}A new settlement</h2>
      <h3>Your people</h3>
      <div class="ch-races">${Object.entries(R).map(([k, r]) => `<button class="ch-race" data-race="${k}" aria-pressed="${k === st.race}" ${r.ready ? '' : 'disabled'}>
        ${r.ready ? '' : '<span class="soon">Coming in the next update</span>'}<div class="pic" data-pic="${k}"></div>
        <div class="t"><b>${esc(r.name)}</b><span>${esc(r.pitch)}</span><span class="dim">Home: ${esc(r.home)}</span></div></button>`).join('')}</div>
      <div class="ch-new-grid">
        <div><h3>The valley</h3>
          <div class="ch-seg" style="margin-bottom:8px">${Object.entries(MAP_KINDS).map(([k, v]) => `<button data-kind="${k}" aria-pressed="${k === 'valley'}"><b>${esc(v.name)}</b><span>${esc(v.blurb)}</span></button>`).join('')}</div>
          <div class="ch-seg" style="margin-bottom:8px">${[['small', 'Small', '40 × 40, easy on phones'], ['medium', 'Medium', '52 × 52'], ['large', 'Large', '64 × 64, room for a city']].map(([k, n, b]) => `<button data-size="${k}" aria-pressed="${k === 'small'}"><b>${n}</b><span>${b}</span></button>`).join('')}</div>
          <canvas class="ch-map" width="400" height="400" data-map></canvas>
          <div class="ch-actions"><button class="ch-btn ch-small" data-reroll>${icon('rotate-cw', 16)}Another valley</button><span class="ch-pill" data-seed></span></div></div>
        <div>
          <h3>Name</h3><div class="ch-field"><div style="display:flex;gap:6px"><input class="ch-input" data-setname maxlength="24" value="${esc(st.name)}" style="flex:1" aria-label="Settlement name"><button class="ch-btn ch-icon" data-renm aria-label="Another name">${icon('dices', 20)}</button></div></div>
          <h3>How hard</h3><div class="ch-seg" data-diffs>
            <button data-diff="calm" aria-pressed="true"><b>Calm</b><span>Nobody dies. Raids are rare and small; you are warned a day ahead.</span></button>
            <button data-diff="normal" aria-pressed="false"><b>Normal</b><span>Bigger raids, and someone who falls alone may not get up.</span></button></div>
          <h3>What you start with</h3>
          <p class="dim" style="margin:0">Seven settlers and a wagon: food and ale for a few days, wood for the first beds, a little coin. The mountain to the north is yours to dig. Travellers walk the road by the river.</p>
        </div>
      </div></div></div>
      <div class="ch-new-foot"><button class="ch-btn" data-back>${icon('chevron-left', 18)}Back</button><button class="ch-btn ch-primary" data-start>${icon('play', 18)}Found the settlement</button></div>`;
    // the preview is made at the chosen size, then the page goes back to the size of the valley behind the menu
    const draw = () => { const was = W; setMapSize(SIZES[st.size]); const g = generateWorld(st.seed, { kind: st.kind }); paintMap(el.querySelector('[data-map]'), g); setMapSize(was); el.querySelector('[data-seed]').textContent = `Valley ${fmt(st.seed, { group: false })}`; };
    requestAnimationFrame(draw);
    for (const k of Object.keys(R)) raceArt(k).then(url => { const p = el.querySelector(`[data-pic="${k}"]`); if (p && url) p.innerHTML = `<img src="${url}" alt="">`; });
    el.onclick = async (e) => {
      const r = e.target.closest('[data-race]'); if (r && !r.disabled) { st.race = r.dataset.race; el.querySelectorAll('[data-race]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.race === st.race))); return; }
      const kd = e.target.closest('[data-kind]'); if (kd) { st.kind = kd.dataset.kind; el.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.kind === st.kind))); draw(); return; }
      const sz = e.target.closest('[data-size]'); if (sz) { st.size = sz.dataset.size; el.querySelectorAll('[data-size]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.size === st.size))); draw(); return; }
      const m = e.target.closest("[data-diff]"); if (m) { st.mode = m.dataset.diff; el.querySelectorAll("[data-diff]").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.diff === st.mode))); return; }
      if (e.target.closest('[data-reroll]')) { st.seed = Math.floor(Math.random() * 99999) + 1; draw(); return; }
      if (e.target.closest('[data-renm]')) { el.querySelector('[data-setname]').value = NAMES[Math.floor(Math.random() * NAMES.length)]; return; }
      if (e.target.closest('[data-back]')) { app.mode = 'title'; document.body.dataset.mode = 'title'; title(); return; }
      if (e.target.closest('[data-start]')) {
        const name = el.querySelector('[data-setname]').value.trim() || 'Cairnhollow';
        el.innerHTML = '';
        await app.newValley({ seed: st.seed, race: st.race, mode: st.mode, name, size: SIZES[st.size], kind: st.kind });
        app.play();
        app.toast(`Welcome to ${name}. Tap the goal at the top for a hand.`, 'good', 6000);
      }
    };
  }

  function loadWindow() {
    app.windows.open({ id: 'load', title: 'Load a settlement', size: 'narrow', render(body) {
      const list = app.saves.list();
      // the copy a cloud sync replaced is kept here; it can be brought back (game-standards §3)
      const bk = app.cloud?.backup?.();
      body.innerHTML = (bk ? `<div class="ch-list-row" style="cursor:default"><span class="face">${icon('rotate-ccw', 22)}</span><span class="who"><b>Bring these saves back</b><span>The ${bk.kind === 'account' ? 'account' : 'this device'} copy from ${esc(when(bk.at))}: ${esc((bk.lines || []).join(' · '))}</span></span><button class="ch-btn ch-small" data-restore>Bring back</button></div>` : '') + list.map(s => `<div class="ch-list-row" style="cursor:default"><span class="face">${icon('castle', 22)}</span><span class="who"><b>${esc(s.name)}</b><span>${esc(describe(s).lines.join(' · '))} · played ${esc(when(s.when))}</span></span>
        <button class="ch-btn ch-small ch-primary" data-load="${s.slot}">Play</button><button class="ch-btn ch-small ch-icon" data-del="${s.slot}" aria-label="Delete">${icon('trash-2', 16)}</button></div>`).join('') || '<p class="dim">No saved settlements.</p>';
      body.onclick = async (e) => {
        if (e.target.closest('[data-restore]')) { if (await ask({ title: 'Bring these saves back?', text: 'The saves on this device now are kept as the new backup.', ok: 'Bring them back' })) app.cloud.restoreBackup(); return; }
        const l = e.target.closest('[data-load]'); if (l) { app.windows.closeAll(); if (await app.loadSlot(l.dataset.load)) app.play(); return; }
        const d = e.target.closest('[data-del]'); if (d) { if (await ask({ title: 'Delete this settlement?', text: 'It cannot be brought back.', ok: 'Delete', danger: true })) { app.saves.remove(d.dataset.del); app.windows.find('load')?.render(); } }
      };
    } });
  }
  return { title, newSettlement, loadWindow, raceArt };
}

/** The valley from above: grass and rock by height, the river, woods, the road, the wagon. */
export function paintMap(cv, g) {
  const ctx = cv.getContext('2d'), s = cv.width / W;
  const tree = new Set(g.trees.map(t => t.cell % (W * D)));
  for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) {
    const h = g.top[z * W + x], c = idx(x, Math.min(H - 1, h + 1), z), top = g.mat[idx(x, Math.max(0, h), z)];
    let col = [92, 132, 70];
    if (g.fkind[idx(x, h + 1 < H ? h + 1 : h, z)] === F.LAVA || (h === 0 && g.fkind[idx(x, 1, z)] === F.LAVA)) col = [230, 96, 30];
    else if (g.fkind[idx(x, h, z)] === F.WATER || g.fkind[idx(x, GROUND - 1, z)] === F.WATER && h < GROUND - 1) col = [58, 120, 168];
    else if (g.flags[c] & FL.ASH) col = [96, 84, 80];
    else if (top === M.STONE || top === M.DARK) col = [128, 124, 120];
    else if (top === M.SAND) col = [196, 178, 128];
    if (g.flags[c] & FL.ROAD) col = [168, 140, 100];
    const k = 0.78 + (h - GROUND + 2) * 0.1;
    col = col.map(v => Math.min(255, v * k));
    ctx.fillStyle = `rgb(${col.join(',')})`; ctx.fillRect(x * s, z * s, s + 0.5, s + 0.5);
    if (tree.has(z * W + x)) { ctx.fillStyle = 'rgba(30,70,34,.85)'; ctx.beginPath(); ctx.arc(x * s + s / 2, z * s + s / 2, s * 0.62, 0, 7); ctx.fill(); }
  }
  // the wagon
  const w = g.spots.wagon, wx = w % W, wz = Math.floor(w / W) % D;
  ctx.fillStyle = '#ffcc66'; ctx.strokeStyle = '#3a2410'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(wx * s + s / 2, wz * s + s / 2, s * 0.9, 0, 7); ctx.fill(); ctx.stroke();
}
