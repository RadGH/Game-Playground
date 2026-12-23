// Crownmarch — R7's quest and event screens: the trader towns' townsfolk (the quest givers, drawn as Tabard folk) and the
// wandering givers out in the wilds, a gold "!" over every giver who has a quest, a gold marker over your quest's target
// (its monster, the potion on the ground, the Captain when you carry something for him, the town under attack, the cargo
// wagon), an edge arrow with the distance when it is off the screen (lessons rule 67), the corner map's marks (givers,
// your quests, the Black Obelisk, rebel camps, a town under attack, the wagon), the quest offer (tap a giver: what to do,
// where, the reward at your level), the quest log (a tab in the hero's window: yours, what is happening, the givers,
// friends' quests) and the events' banners. Every number is the sim's own (js/sim/quests.js, happen.js).
//
//   const QU = createQuestUI({ app, THREE, scene, units, M, windows, toast, QD, rows, items })
//   QU.update(dt, camera)   QU.event(ev)   QU.tap(px, py) → true when a giver took the tap   QU.offer(id)   QU.log(body, x, w)
//   QU.mapMarks() → [{ x, z, kind }]  (the corner map)   QU.targets() → your quest's targets [{ x, z, y, what }]
import { fmt, short } from '../../../../shared/format.js';
import { esc } from '../../../../uikit/js/windows.js';
import { townPeople, questReward, bigReward, monsterTier } from '../sim/quests.js';

const KIT = new URL('../../../../iconkit/', import.meta.url);
const pic = (id, cls = 'cm-q-ico') => `<img class="${cls}" alt="" onerror="this.remove()" src="${new URL(`layers/abilities/${id}.webp`, KIT).href}">`;
/** The painted picture for each quest type and event (Icon Kit, painted by Codex). */
export const QUEST_PIC = { slay: 'quest-slay', potion: 'item-quest-potion', map: 'item-quest-map', medicine: 'item-quest-medicine', ambush: 'quest-ambush', camp: 'quest-defend', wagon: 'quest-wagon',
  obelisk: 'event-obelisk', rats: 'event-rats', plague: 'plague-cloud', boom: 'event-cradle', rebelCamp: 'event-rebel-camp' };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const metres = d => (d >= 950 ? `${(Math.round(d / 100) / 10).toFixed(1)} km` : `${fmt(Math.round(d / 10) * 10)} m`);
const clock = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function createQuestUI({ app, THREE, scene, units, M, windows, toast, QD, rows, items: I }) {
  const people = townPeople(M);
  const Q = () => app.empire?.quests || null;
  const HP = () => app.empire?.happen || null;
  const hero = () => app.empire?.hero || null;
  const heroAt = () => { const r = app.heroId != null ? units.byId.get(app.heroId) : null; if (r && !r.dead) return [r.x, r.z]; const h = hero(); return h ? [h.x, h.z] : M.places.crossing.at; };
  const send = async msg => { const r = await units.hero(app.seat, msg); if (r && !r.ok) toast(r.reason, 'bad'); return r; };
  const monsterName = k => (rows[k]?.name || 'beast').replace(/^the /, '');
  const tierKinds = L => QD.monsters.tiers[monsterTier(QD, L)].kinds.map(monsterName);

  // ---------------------------------------------------------------- the townsfolk (always there) and the wandering givers
  const folk = [];               // { s (army extra), x, z, yaw, town }
  for (const tp of people) for (const f of tp.folk) { const s = units.extra('folk', 0); s.x = s.px = f.at[0]; s.z = s.pz = f.at[1]; s.yaw = f.yaw; s.fixed = true; folk.push({ s, x: f.at[0], z: f.at[1], town: tp.town }); }
  const wanderers = new Map();   // giver id → extra
  function syncWanderers(list) {
    const want = new Set(list.filter(g => g.wander).map(g => g.id));
    for (const [id, s] of wanderers) if (!want.has(id)) { units.dropExtra(s); wanderers.delete(id); }
    for (const g of list) if (g.wander && !wanderers.has(g.id)) { const s = units.extra('folk', 0); s.x = s.px = g.x; s.z = s.pz = g.z; s.yaw = Math.PI - g.yaw; s.fixed = true; wanderers.set(g.id, s); }
  }

  // ---------------------------------------------------------------- markers in the world: a gold "!" over a giver, a gold arrow over your target
  const gold = new THREE.MeshBasicMaterial({ color: '#ffcf3a' }), dark = new THREE.MeshBasicMaterial({ color: '#2a1c08', side: THREE.BackSide });
  const barGeo = new THREE.CylinderGeometry(0.2, 0.13, 1.05, 10).translate(0, 0.78, 0), dotGeo = new THREE.SphereGeometry(0.17, 12, 8);
  const coneGeo = new THREE.ConeGeometry(0.55, 1.1, 4).rotateX(Math.PI).translate(0, 0.55, 0);
  const mk = (geo, mat, n, order) => { const m = new THREE.InstancedMesh(geo, mat, n); m.count = 0; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };
  const bars = mk(barGeo, gold, 40, 9), dots = mk(dotGeo, gold, 40, 9), barsO = mk(barGeo, dark, 40, 8), dotsO = mk(dotGeo, dark, 40, 8);
  const cones = mk(coneGeo, gold, 12, 9), conesO = mk(coneGeo, dark, 12, 8);
  const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), camPos = new THREE.Vector3();
  let t = 0;

  /** Your quest's targets in the world: what to walk to now. */
  function targets() {
    const q = Q(), out = []; if (!q) return out;
    const h = hero();
    const carrying = !!h?.bag?.some(s => s && /^quest_/.test(s.id));
    for (const m of q.mine) {
      if (m.state === 'waiting' || m.state === 'done' || m.state === 'failed') continue;
      if (m.state === 'potion' && carrying) continue;
      if ((m.type === 'map' || m.type === 'medicine') && carrying) continue;
      if (m.type === 'camp' || m.type === 'wagon') continue;           // (the events below)
      let at = m.place;
      const u = m.unit != null ? units.byId.get(m.unit) : null;
      if (u && !u.dead) at = [u.x, u.z];
      if (at) out.push({ x: at[0], z: at[1], what: m.state === 'potion' ? 'The magical potion' : m.monster ? `Quest: ${m.monster}` : m.name, q: m.id, h: u ? 2.2 * (u.size || 1) + 1.4 : 1.6 });
    }
    if (carrying) { const c = q.captains.reduce((a, b) => (dist(b.at, heroAt()) < dist(a.at, heroAt()) ? b : a)); out.push({ x: c.at[0], z: c.at[1], what: `Captain, ${c.name}`, h: 3.6 }); }
    if (q.camp) out.push({ x: q.camp.kidsAt[0], z: q.camp.kidsAt[1], what: 'The children', h: 2.6 });
    if (q.wagon?.at) { const u = q.wagon.id != null ? units.byId.get(q.wagon.id) : null; out.push({ x: u ? u.x : q.wagon.at[0], z: u ? u.z : q.wagon.at[1], what: 'The cargo wagon', h: 4 }); }
    return out;
  }
  function drawMarkers(camera) {
    camera.getWorldPosition(camPos);
    const q = Q(); const givers = q?.givers || [];
    syncWanderers(givers);
    let n = 0;
    const bob = Math.sin(t * 2.4) * 0.18;
    for (const g of givers) {
      if (n >= 40) break;
      const y = M.walkY(g.x, g.z), k = Math.max(1.5, Math.min(3.6, Math.hypot(g.x - camPos.x, g.z - camPos.z, y - camPos.y) / 28));
      _p.set(g.x, y + 2.05 + 0.35 * k + bob * k, g.z); _q.setFromAxisAngle(_s.set(0, 1, 0), t * 1.2);
      _s.set(k, k, k); _m.compose(_p, _q, _s); bars.setMatrixAt(n, _m); dots.setMatrixAt(n, _m);
      _s.set(k * 1.28, k * 1.12, k * 1.28); _m.compose(_p, _q, _s); barsO.setMatrixAt(n, _m); dotsO.setMatrixAt(n, _m);
      n++;
    }
    for (const m of [bars, dots, barsO, dotsO]) { m.count = n; m.instanceMatrix.needsUpdate = true; }
    let c = 0;
    for (const tg of targets()) {
      if (c >= 12) break;
      const y = M.walkY(tg.x, tg.z), k = Math.max(1, Math.min(3.4, Math.hypot(tg.x - camPos.x, tg.z - camPos.z, y - camPos.y) / 38));
      _p.set(tg.x, y + tg.h + 0.6 * k + Math.abs(bob) * 2 * k, tg.z); _q.setFromAxisAngle(_s.set(0, 1, 0), t * 1.6);
      _s.set(k, k, k); _m.compose(_p, _q, _s); cones.setMatrixAt(c, _m);
      _s.set(k * 1.25, k * 1.18, k * 1.25); _m.compose(_p, _q, _s); conesO.setMatrixAt(c, _m);
      c++;
    }
    for (const m of [cones, conesO]) { m.count = c; m.instanceMatrix.needsUpdate = true; }
  }

  // ---------------------------------------------------------------- the edge arrow: the nearest target off the screen, its distance
  let arrowEl = null, arrowAt = null, arrowT = 0, hudEl = null;
  function edgeArrow() {
    const hud = hudEl?.isConnected ? hudEl : (hudEl = document.querySelector('#hud')); if (!hud) return;
    const list = app.mode === 'play' && !app.blocked() ? targets() : [];
    const W = innerWidth, H = innerHeight, me = heroAt();
    let best = null, bd = Infinity;
    for (const tg of list) {
      const p = app.screenOf([tg.x, tg.z]);
      if (p && p[0] > 30 && p[0] < W - 30 && p[1] > 80 && p[1] < H - 170) continue;          // on the screen: its marker shows it
      const d = dist([tg.x, tg.z], me); if (d < bd) { bd = d; best = tg; }
    }
    if (!best) { if (arrowEl) arrowEl.hidden = true; return; }
    if (!arrowEl) {
      arrowEl = document.createElement('button'); arrowEl.type = 'button'; arrowEl.className = 'cm-qarrow';
      arrowEl.innerHTML = '<i class="cm-qarrow-head" aria-hidden="true"></i><span></span>';
      arrowEl.onclick = e => { e.stopPropagation(); if (arrowAt) app.jumpTo(arrowAt[0], arrowAt[1]); };
      hud.append(arrowEl);
    }
    arrowEl.hidden = false; arrowAt = [best.x, best.z];
    // the direction on the screen from the middle toward the target (projected when it can be)
    // (a point too far behind the view does not project: try one part of the way toward it)
    const cx = app.cam?.x ?? me[0], cz = app.cam?.z ?? me[1], c = app.screenOf([cx, cz]) || [W / 2, H / 2];
    let p = null; for (const f of [1, 0.5, 0.25, 0.1]) { p = app.screenOf([cx + (best.x - cx) * f, cz + (best.z - cz) * f]); if (p) break; }
    let dx = p ? p[0] - c[0] : 0, dy = p ? p[1] - c[1] : -1;
    const L = Math.hypot(dx, dy) || 1; dx /= L; dy /= L;
    const k = Math.min((W / 2 - 70) / Math.max(1e-6, Math.abs(dx)), (H / 2 - 120) / Math.max(1e-6, Math.abs(dy)));
    arrowEl.querySelector('i').style.transform = `rotate(${Math.atan2(dy, dx)}rad)`;
    arrowEl.querySelector('span').textContent = `${best.what} · ${metres(bd)}`;
    // kept whole on the screen: its box centred on the edge point, then pushed inside
    const bw = arrowEl.offsetWidth || 160, bh = arrowEl.offsetHeight || 44;
    let ax = Math.max(8, Math.min(W - bw - 8, W / 2 + dx * k - bw / 2)), ay = Math.max(70, Math.min(H - bh - 8, H / 2 + dy * k - bh / 2));
    // never over a banner: moved above it (or below, when there is no room above)
    const bn = document.querySelector('.cm-banner:not([hidden])')?.getBoundingClientRect();
    if (bn && ax < bn.right && ax + bw > bn.left && ay < bn.bottom && ay + bh > bn.top) ay = bn.top - bh - 8 > 70 ? bn.top - bh - 8 : bn.bottom + 8;
    arrowEl.style.transform = `translate(${Math.round(ax)}px, ${Math.round(ay)}px)`;
    arrowEl.setAttribute('aria-label', `${best.what}, ${metres(bd)} away: look there`);
  }

  // ---------------------------------------------------------------- the corner map's marks
  let markedUntil = 0, marked = [];
  function mapMarks() {
    const q = Q(), hp = HP(), out = [];
    if (q) {
      for (const g of q.givers) out.push({ x: g.x, z: g.z, kind: 'giver' });
      for (const tg of targets()) out.push({ x: tg.x, z: tg.z, kind: 'quest' });
      if (q.camp) out.push({ x: q.camp.at[0], z: q.camp.at[1], kind: 'campAttack' });
      if (q.wagon?.at) { const u = q.wagon.id != null ? units.byId.get(q.wagon.id) : null; out.push({ x: u ? u.x : q.wagon.at[0], z: u ? u.z : q.wagon.at[1], kind: 'wagon' }); }
    }
    if (hp) {
      if (hp.obelisk) out.push({ x: hp.obelisk.at[0], z: hp.obelisk.at[1], kind: 'obelisk' });
      for (const c of hp.camps) out.push({ x: c.at[0], z: c.at[1], kind: 'rebelCamp' });
    }
    // Mark the Map: for 15 s also every other quest's monster and the Captains
    if (performance.now() < markedUntil) for (const s of marked) if (s.kind === 'questOther' || s.kind === 'town') out.push({ x: s.at[0], z: s.at[1], kind: s.kind === 'town' ? 'captain' : 'questOther' });
    return out;
  }

  // ---------------------------------------------------------------- tapping a giver opens his offer
  function tap(px, py) {
    const q = Q(); if (!q?.givers.length) return false;
    let best = null, bd = 44;
    for (const g of q.givers) {
      const y = M.walkY(g.x, g.z);
      for (const hgt of [0.9, 2.6]) {
        const p = app.screenOfXYZ ? app.screenOfXYZ(g.x, y + hgt, g.z) : app.screenOf([g.x, g.z]); if (!p) continue;
        const d = Math.hypot(p[0] - px, p[1] - py); if (d < bd) { bd = d; best = g; }
      }
    }
    if (!best) return false;
    offer(best.id);
    return true;
  }

  // ---------------------------------------------------------------- the quest offer
  function describe(type, { L, town = null, other = null, kind = null } = {}) {
    const T = QD.types[type]; let s = T.about;
    const kinds = tierKinds(L);
    const beast = kind ? `${monsterName(kind)}` : `beast fitting your level (${kinds.slice(0, -1).join(', ')} or ${kinds.at(-1)})`;
    s = s.replace(/\{monster\}/g, beast).replace(/\{place\}/g, 'a quiet lair in the wilds').replace(/\{town\}/g, town || 'a trader town').replace(/\{other\}/g, other || 'the other town');
    return s;
  }
  function rewardLine(kind, L) {
    const n = kind === 'big' ? bigReward(L) : questReward(L);
    return { n, text: `+${fmt(n)} experience for your hero (level ${fmt(L)})`, note: kind === 'big' ? 'Every hero near when it is done gets it too, each at his own level.' : 'Every hero near when it is done gets the same, each at his own level.' };
  }
  function offer(id) {
    windows.open({ id: 'questoffer', title: 'A quest', size: 'normal', cls: 'cm-q-offerwin', render(body, _t, w) {
      const q = Q(), g = q?.givers.find(o => o.id === id), h = hero();
      if (!g) { body.innerHTML = `<p class="cm-dim">That quest has been taken.</p><div class="cm-q-acts"><button type="button" class="cm-btn" data-q="close">Close</button></div>`; body.onclick = e => { if (e.target.closest('[data-q=close]')) w.close(); }; return; }
      const L = h?.level || 1, T = QD.types[g.type], R = rewardLine(T.reward, L), me = heroAt(), d = dist([g.x, g.z], me);
      const towns = M.places.towns.map(t => t.name);
      const where = g.type === 'camp' ? 'Westford or Eastmere (whichever the soldiers march on)' : g.type === 'wagon' ? 'The road between Westford and Eastmere' : g.type === 'map' || g.type === 'medicine' ? 'To the Captain in Westford or Eastmere' : g.type === 'ambush' ? 'Here, the moment you take it' : 'A quiet lair in the wilds — your map shows it once it is out';
      const busy = q.waiting && ['slay', 'potion', 'ambush'].includes(g.type) || q.waiting;
      const why = !h ? 'Quests are for heroes: you play only an empire.' : h.reviving ? 'Your hero is down: he is back in a moment.' : busy ? 'Another quest\'s monster is still being sent out: a few seconds.' : '';
      body.innerHTML = `<article class="cm-q-offer">
          ${pic(QUEST_PIC[g.type], 'cm-q-big')}
          <div class="cm-q-offer-text">
            <p class="cm-q-who">${esc(g.name)}${g.town ? `, ${esc(g.place)}` : ` · ${esc(g.place)}`}</p>
            <h3>${esc(T.name)}</h3>
            <p>${esc(describe(g.type, { L, town: towns[0], other: towns[1] }))}</p>
          </div>
        </article>
        <dl class="cm-q-facts">
          <div><dt>Reward</dt><dd><b class="cm-good">${esc(R.text)}</b><small>${esc(R.note)}</small></dd></div>
          <div><dt>Where</dt><dd>${esc(where)}</dd></div>
          <div><dt>He stands</dt><dd>${esc(metres(d))} from your hero${d > QD.givers.reach ? ' — your hero walks over and takes it' : ''}</dd></div>
        </dl>
        ${why ? `<p class="cm-bad cm-q-why">${esc(why)}</p>` : ''}
        <div class="cm-q-acts"><button type="button" class="cm-btn cm-primary" data-q="take"${why ? ' aria-disabled="true"' : ''}>${d > QD.givers.reach ? `Walk over and take it · ${esc(metres(d))}` : 'Take it'}</button><button type="button" class="cm-btn" data-q="look">Look at him</button><button type="button" class="cm-btn" data-q="close">Not now</button></div>`;
      body.onclick = async e => {
        const b = e.target.closest('[data-q]'); if (!b || b.getAttribute('aria-disabled') === 'true') return;
        if (b.dataset.q === 'close') { w.close(); return; }
        if (b.dataset.q === 'look') { w.close(); app.jumpTo(g.x, g.z); return; }
        const r = await send({ t: 'quest', giver: g.id });
        if (r?.ok) { w.close(); if (r.walking) toast(`Your hero walks to ${g.name} (${metres(r.d)}).`, 'info', 3000); }
      };
    } });
  }

  // ---------------------------------------------------------------- the quest log (the hero's window, tab Quests)
  const STATE = { waiting: 'Being sent out', on: 'Under way', potion: 'Take the potion to a Captain', done: 'Done', failed: 'Failed' };
  function questCard(m, L, me, own = true) {
    const T = QD.types[m.type], R = rewardLine(m.reward, L);
    let todo = '';
    switch (m.type) {
      case 'slay': todo = m.state === 'waiting' ? `A ${m.monster} is on its way to a quiet lair.` : `Slay the ${m.monster}${m.where ? ` ${m.where}` : ''}.`; break;
      case 'potion': todo = m.state === 'potion' ? 'Pick up the magical potion where the monster fell, then take it to a Captain.' : m.state === 'waiting' ? `A ${m.monster} with a magical potion is on its way to a quiet lair.` : `Slay the ${m.monster}${m.where ? ` ${m.where}` : ''} and take its potion.`; break;
      case 'map': case 'medicine': todo = `Carry the ${m.type} to the Captain in Westford or Eastmere (he takes it when you are within ${fmt(Math.round(QD.rewards.handIn))} m).`; break;
      case 'ambush': todo = `Slay the ${m.monster} that ambushed you.`; break;
      case 'camp': todo = 'Keep at least one of the town\'s children alive through the attack.'; break;
      case 'wagon': todo = 'Keep the cargo wagon alive on the road.'; break;
    }
    const live = m.state !== 'done' && m.state !== 'failed';
    const at = m.place, d = at ? dist(at, me) : null;
    const acts = [];
    if (own && live && at && ['slay', 'potion', 'ambush'].includes(m.type)) acts.push(`<button type="button" class="cm-btn cm-small cm-primary" data-q-go="${at[0]},${at[1]}" data-q-mode="${m.state === 'potion' ? 'move' : 'amove'}">${m.state === 'potion' ? 'Go to it' : 'Go and fight'}</button>`);
    if (own && live && (m.type === 'map' || m.type === 'medicine' || m.state === 'potion')) acts.push('<button type="button" class="cm-btn cm-small" data-q-handin>Walk to the Captain</button>');
    if (at) acts.push(`<button type="button" class="cm-btn cm-small" data-q-look="${at[0]},${at[1]}">Look</button>`);
    return `<article class="cm-q-card cm-q-${m.state}">${pic(QUEST_PIC[m.type])}<div>
      <header><b>${esc(T.name)}</b><span class="cm-q-state">${esc(STATE[m.state] || m.state)}</span></header>
      <p>${esc(todo)}</p>
      <p class="cm-q-meta">${esc(live ? R.text : m.state === 'done' ? 'Paid' : 'No reward')} · from ${esc(m.giver)}${d != null && live ? ` · ${esc(metres(d))} away` : ''}</p>
      ${acts.length ? `<div class="cm-q-acts">${acts.join('')}</div>` : ''}</div></article>`;
  }
  function log(body, x, w) {
    const q = Q(), hp = HP(), me = heroAt(), L = x?.level || 1;
    if (!q) { body.innerHTML = '<p class="cm-dim">No quests in this game.</p>'; return; }
    const mine = q.mine.filter(m => m.state !== 'done' && m.state !== 'failed'), past = q.mine.filter(m => m.state === 'done' || m.state === 'failed').slice(0, 4);
    const now = [];
    if (q.camp) now.push(`<article class="cm-q-card cm-q-hot">${pic(QUEST_PIC.camp)}<div><header><b>${esc(q.camp.name)} under attack</b><span class="cm-q-state">${q.camp.phase === 'warn' ? `in ${clock(q.camp.left)}` : `${clock(q.camp.left)} left`}</span></header>
      <p>${q.camp.phase === 'warn' ? 'The Black Keep\'s soldiers come for the town\'s children.' : 'Five soldiers every 7.5 s.'} Children alive: <b>${fmt(q.camp.kids)} of ${fmt(q.camp.of)}</b>. Every hero within 167 m when it ends: <b class="cm-good">+${fmt(bigReward(L))}</b> at your level.</p>
      <div class="cm-q-acts"><button type="button" class="cm-btn cm-small cm-primary" data-q-go="${q.camp.kidsAt[0]},${q.camp.kidsAt[1]}" data-q-mode="amove">Go and defend</button><button type="button" class="cm-btn cm-small" data-q-look="${q.camp.at[0]},${q.camp.at[1]}">Look</button></div></div></article>`);
    if (q.wagon) now.push(`<article class="cm-q-card cm-q-hot">${pic(QUEST_PIC.wagon)}<div><header><b>Cargo wagon: ${esc(q.wagon.fromName)} → ${esc(q.wagon.toName)}</b><span class="cm-q-state">${q.wagon.phase === 'warn' ? `leaves in ${clock(q.wagon.left)}` : `life ${fmt(q.wagon.hp)}%`}</span></header>
      <p>Guard it on the road: every hero within 100 m when it arrives gets <b class="cm-good">+${fmt(bigReward(L))}</b> at your level. Destroyed, the Regent's Strength grows by 1.</p>
      ${q.wagon.at ? `<div class="cm-q-acts"><button type="button" class="cm-btn cm-small cm-primary" data-q-go="${q.wagon.at[0]},${q.wagon.at[1]}" data-q-mode="amove">Go to it</button><button type="button" class="cm-btn cm-small" data-q-look="${q.wagon.at[0]},${q.wagon.at[1]}">Look</button></div>` : ''}</div></article>`);
    if (hp?.obelisk) now.push(`<article class="cm-q-card cm-q-hot">${pic(QUEST_PIC.obelisk)}<div><header><b>The Black Obelisk</b><span class="cm-q-state">${clock(hp.obelisk.left)} left</span></header>
      <p>Break it (500 life, ${fmt(hp.obelisk.life)}% left; ${fmt(hp.obelisk.guards)} creeps guard it) before the time runs out, or the Regent's Strength grows by 2.</p>
      <div class="cm-bar cm-q-timer"><i style="width:${Math.round(100 * hp.obelisk.left / QD.obelisk.secs)}%"></i></div>
      <div class="cm-q-acts"><button type="button" class="cm-btn cm-small cm-primary" data-q-go="${hp.obelisk.at[0]},${hp.obelisk.at[1]}" data-q-mode="amove">Go and break it</button><button type="button" class="cm-btn cm-small" data-q-look="${hp.obelisk.at[0]},${hp.obelisk.at[1]}">Look</button></div></div></article>`);
    for (const c of hp?.camps || []) now.push(`<article class="cm-q-card">${pic(QUEST_PIC.rebelCamp)}<div><header><b>Rebel camp</b><span class="cm-q-state">${esc(metres(dist(c.at, me)))} away</span></header>
      <p>${fmt(c.towers)} ${c.towers === 1 ? 'tower' : 'towers'}, ${fmt(c.barracks)} ${c.barracks === 1 ? 'barracks' : 'barracks'}; it sends war bands until it is burnt (250 life, ${fmt(c.life)}% left).</p>
      <div class="cm-q-acts"><button type="button" class="cm-btn cm-small" data-q-look="${c.at[0]},${c.at[1]}">Look</button></div></div></article>`);
    if (hp?.plague) now.push(`<article class="cm-q-card">${pic(QUEST_PIC[hp.plague.kind])}<div><header><b>${hp.plague.kind === 'plague' ? 'Plague' : 'A baby boom'}</b><span class="cm-q-state">${clock(hp.plague.left)} left</span></header>
      <p>${hp.plague.kind === 'plague' ? 'Every house loses 2% of its people every 7.5 s.' : 'Every house gains 3% more people every 7.5 s.'}</p></div></article>`);
    const givers = q.givers.map(g => ({ g, d: dist([g.x, g.z], me) })).sort((a, b) => a.d - b.d);
    body.innerHTML = `<section class="cm-q-log">
      <p class="cm-q-pay">At level ${fmt(L)} a quest pays <b>+${fmt(questReward(L))}</b> experience; defending a town or the cargo wagon <b>+${fmt(bigReward(L))}</b>. Every hero near when it is done is paid, each at his own level.</p>
      <h3>Your quests</h3>${mine.length ? mine.map(m => questCard(m, L, me)).join('') : '<p class="cm-dim">None yet. Townsfolk with a gold mark over their heads have quests: tap one, or take one below.</p>'}
      ${now.length ? `<h3>Happening now</h3>${now.join('')}` : ''}
      <h3>Quest givers <small class="cm-dim">${fmt(givers.length)} waiting</small></h3>
      ${givers.length ? `<div class="cm-q-givers">${givers.map(({ g, d }) => `<button type="button" class="cm-q-giver" data-q-offer="${g.id}">${pic(QUEST_PIC[g.type])}<span><b>${esc(QD.types[g.type].name)}</b><small>${esc(g.name)} · ${esc(g.town ? g.place : g.place)} · ${esc(metres(d))}</small><small class="cm-good">+${fmt(QD.types[g.type].reward === 'big' ? bigReward(L) : questReward(L))} experience</small></span></button>`).join('')}</div>` : '<p class="cm-dim">Nobody has a quest now. The townsfolk of Westford and Eastmere get new ones every few minutes; later, wanderers wait at quiet places in the wilds.</p>'}
      ${q.open.length ? `<h3>Friends' quests</h3>${q.open.map(m => questCard(m, L, me, false)).join('')}` : ''}
      ${past.length ? `<h3>Finished</h3>${past.map(m => questCard(m, L, me)).join('')}` : ''}
    </section>`;
    body.onclick = async e => {
      const off = e.target.closest('[data-q-offer]'); if (off) { offer(+off.dataset.qOffer); return; }
      const lk = e.target.closest('[data-q-look]'); if (lk) { const [x, z] = lk.dataset.qLook.split(',').map(Number); windows.closeAll(); app.jumpTo(x, z); return; }
      const go = e.target.closest('[data-q-go]');
      if (go && app.heroId != null) { const [x, z] = go.dataset.qGo.split(',').map(Number); const o = await units.order([app.heroId], x, z, go.dataset.qMode || 'amove'); if (o) { windows.closeAll(); app.jumpTo(x, z); toast('Your hero is on his way.', 'info', 2200); } else toast('He cannot get there.', 'bad'); return; }
      if (e.target.closest('[data-q-handin]')) { const r = await send({ t: 'handin' }); if (r?.ok) { windows.closeAll(); toast(`Your hero walks to the Captain (${metres(r.d)}).`, 'info', 2500); } }
    };
    void w;
  }

  // ---------------------------------------------------------------- events
  let sig = '';
  function event(ev) {
    switch (ev.t) {
      case 'questMonster': if (ev.seat === app.seat && ev.at) app.minimap?.ping?.(ev.at[0], ev.at[1], '#ffd23a'); break;
      case 'quest': case 'giver': case 'giver-': case 'handIn': refresh(); break;
      case 'rebelBand': if (ev.at) app.minimap?.ping?.(ev.at[0], ev.at[1], '#ff8a2a'); break;
      case 'cast': if (ev.skill === 'spots' && ev.seat === app.seat) { marked = ev.spots || []; markedUntil = performance.now() + 15000; } break;
    }
  }
  function refresh() { windows.find('hero')?.render?.(); windows.find('questoffer')?.render?.(); app.hud?.card?.(); }
  function update(dt, camera) {
    t += dt;
    drawMarkers(camera);
    // (R12 phone pass: the edge arrow 20 times a second, not every frame — it was 2-3 % of a slowed phone's Keep fight frame)
    arrowT += dt; if (arrowT >= 0.05) { arrowT = 0; edgeArrow(); }
    // the open windows follow the record (twice a second at most)
    const q = Q(), s = q ? JSON.stringify([q.givers.length, q.mine.map(m => m.state + m.id), !!q.camp, !!q.wagon, HP()?.obelisk ? 1 : 0, HP()?.camps.length]) : '';
    if (s !== sig) { sig = s; refresh(); }
  }
  /** How many quests the hero's card shows (yours under way). */
  const count = () => (Q()?.mine || []).filter(m => m.state !== 'done' && m.state !== 'failed').length;
  return { update, event, tap, offer, log, mapMarks, targets, count, folk };
}
