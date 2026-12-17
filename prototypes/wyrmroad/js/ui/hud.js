// The play HUD. One row of hero panels ABOVE the street (portrait from the 3D model, name, level, lives, health with
// numbers, and the hero's one spell in a round slot whose ring fills as it charges, with this player's key — round 3:
// no mana, no second spell, no Breaker) — fixed height: nothing that comes and goes changes it. Over the top edge of
// the street (owner #91: the street must never change size when a bar appears) a see-through info row — the speech strip (story lines, queued, never the same line
// twice at once — rule 42), the last enemy hit and the boss bar (name, title, phase marks) — with the level-up banner
// stacked under it. Elsewhere on the street only small things at its edges: GO →, arrows to heroes and enemies off
// screen, at most three loot toasts. Updated in place every frame (no redraws — lessons H3).
import { icon } from './icons.js';
import { pic, actionPic, fillActionFace } from './pictures.js';
import { esc, itemName, rarityName, rarityColor } from './text.js';
import { hp as n } from '../../../../shared/format.js';
import { keyLabel } from '../input/bindings.js';
import { actionOf } from '../sim/brawl.js';
import { hintScheme } from './party.js';

const LINE_TIME = 3.4;

export function createHud(app, session, partyIn, root) {
  let party = partyIn;
  const { data } = app;
  const G = () => session.G;
  const top = root.querySelector('.wr-hud-top .wr-panels'), info = root.querySelector('.wr-hud-info'), stage = root.querySelector('.wr-stage'), stageTop = root.querySelector('.wr-stage-top');
  const slotOf = pid => party.find(s => s.pid === pid) || { pid, device: 'kb', color: '#ccc' };
  const panels = new Map();
  const touchOn = () => root.classList.contains('wr-touch-on');

  // ---------------------------------------------------------- hero panels
  function buildPanels() {
    top.innerHTML = '';
    panels.clear();
    // R9.12: two or more heroes on a phone → compact panels in two columns (four full panels covered half the street)
    top.classList.toggle('wr-panels-many', G().heroes.length >= 2);
    top.style.setProperty('--n', G().heroes.length);
    for (const h of G().heroes) {
      const s = slotOf(h.pid);
      const el = document.createElement('div');
      el.className = `wr-hp${s.bot || h.ctrl === 'bot' ? ' wr-hp-bot' : ''}`;
      el.style.setProperty('--pc', s.color || '#ccc');
      el.innerHTML = `<div class="wr-portrait wr-portrait-sm"><span class="wr-portrait-wait"></span></div>
        <div class="wr-hp-main">
          <p class="wr-hp-name"><b>${esc(h.name)}</b><span class="wr-hp-lv"></span><span class="wr-hp-lives"></span><span class="wr-hp-ko"></span></p>
          <div class="wr-meter wr-meter-hp"><i></i><span></span></div>
          <p class="wr-hp-note"></p>
        </div>
        <div class="wr-hp-acts"><div class="wr-sp" data-sp="0"><i class="wr-sp-ring"></i><span class="wr-sp-ic"></span><small class="wr-sp-mp"></small><kbd></kbd></div></div>`;
      top.append(el);
      const P = { el, h, s, last: {}, q: sel => el.querySelector(sel) };
      P.lv = P.q('.wr-hp-lv'); P.lives = P.q('.wr-hp-lives'); P.ko = P.q('.wr-hp-ko'); P.hpI = P.q('.wr-meter-hp i'); P.hpT = P.q('.wr-meter-hp span'); P.note = P.q('.wr-hp-note');
      P.sp = { el: P.q('[data-sp="0"]'), ic: P.q('.wr-sp-ic'), ring: P.q('.wr-sp-ring'), mp: P.q('.wr-sp-mp'), kbd: P.q('[data-sp="0"] kbd') };
      panels.set(h.id, P);
      app.portrait({ hero: { cls: h.cls, gear: h.gear || {}, preset: h.preset || null } }, 96).then(url => { if (url) P.q('.wr-portrait').innerHTML = `<img src="${url}" alt="">`; });
    }
    keys();
  }
  /** Every key hint follows the device each player is using right now (rule 18). */
  function keys() {
    for (const P of panels.values()) {
      const sch = P.s.bot || P.h.ctrl === 'bot' ? 'touch' : hintScheme(P.s, app.input.last);
      const hide = sch === 'touch';
      P.sp.kbd.textContent = hide ? '' : keyLabel(sch, 'spell');
      P.el.classList.toggle('wr-hp-nokeys', hide);
    }
  }
  const offDev = app.input.onDevice(keys);
  const set = (P, k, v, fn) => { if (P.last[k] !== v) { P.last[k] = v; fn(v); } };

  function updatePanels() {
    for (const h of G().heroes) {
      const P = panels.get(h.id); if (!P) continue;
      set(P, 'lv', h.level, v => { P.lv.textContent = `Level ${n(v)}`; });
      // R4: the KO count — every foe this hero has felled this chapter
      set(P, 'ko', h.kills || 0, v => { P.ko.textContent = `KOs ${n(v)}`; });
      set(P, 'lives', h.lives, v => { P.lives.textContent = `Lives ${n(Math.max(0, v))}`; P.lives.classList.toggle('wr-low', v <= 1); });
      const hp = Math.max(0, Math.round(h.hp));
      set(P, 'hp', `${hp}/${h.max}`, () => { P.hpI.style.width = `${Math.max(0, Math.min(100, hp / h.max * 100))}%`; P.hpT.textContent = `${n(hp)} / ${n(h.max)}`; P.el.classList.toggle('wr-hp-low', hp < h.max * 0.3); });
      // the one spell: its ring fills as it charges; ready = lit. Something in reach (a road weapon at your feet, from the
      // choices round a spot to talk to) takes the button: the slot says what it does now ("Pick up")
      const S = data.classes.spells[h.spell], E = P.sp, left = Math.max(0, h.charge || 0), frac = S ? 1 - left / (h.chargeMax || S.charge || 1) : 0;
      const A = h.state === 'out' || h.state === 'gone' ? null : actionOf(G(), h), act = A && A.kind !== 'spell' ? A : null;
      const spKey = act ? `act:${act.kind}:${act.prop?.pickup || act.prop?.who || ''}` : h.spell;
      set(P, 'sp', spKey, () => { E.ic.innerHTML = act ? actionPic(act) : S ? pic(h.spell) : icon('spell'); E.el.dataset.name = act ? act.label : S?.name || ''; if (act) fillActionFace(act, E.ic, () => P.last.sp === spKey); });
      set(P, 'spt', act ? act.label : left > 0 ? Math.ceil(left) : 0, v => { E.mp.textContent = typeof v === 'string' ? v : v ? `${n(v)} s` : 'Ready'; });
      E.el.classList.toggle('wr-sp-ready', !!act || left <= 0);
      set(P, 'spf', act ? 40 : Math.round(frac * 40), v => { E.ring.style.setProperty('--fill', v / 40); });
      // the note line: down / reviving / out of lives / holding a road weapon
      let note = '', cls = '';
      if (h.state === 'gone') { note = 'Out of lives'; cls = 'wr-bad'; }
      else if (h.state === 'out') {
        const partner = G().heroes.some(o => o !== h && !['out', 'gone', 'dead'].includes(o.state)) || G().foes.some(f => f.side === 'ally' && f.state !== 'dead');
        note = h.reviveT > 0.05 ? `Getting up… ${n(Math.round(h.reviveT / app.T.reviveTime * 100))}%` : partner ? `Down: stand by them to help up · ${n(Math.ceil(Math.max(0, h.downClock)))} s` : `Down: back in ${n(Math.ceil(Math.max(0, h.downClock)))} s`;
        cls = 'wr-bad';
      } else if (h.pickup) { const pk = data.chapters.pickups[h.pickup.id]; note = `${pk?.name || 'Road weapon'}: ${n(h.pickup.uses)} swings left · Heavy throws it`; }
      set(P, 'note', note + cls, () => { P.note.textContent = note; P.note.className = `wr-hp-note ${cls}`; });
      P.el.classList.toggle('wr-hp-out', h.state === 'out' || h.state === 'gone');
    }
  }

  // ---------------------------------------------------------- the info row: speech strip, last enemy, boss
  info.innerHTML = `<div class="wr-speech" hidden><div class="wr-portrait wr-portrait-xs"></div><p><b></b><span></span></p></div>
    <div class="wr-foebar" hidden><p><b></b><span></span></p><div class="wr-meter wr-meter-foe"><i></i></div></div>
    <div class="wr-bosses" hidden></div>`;
  const sp = { el: info.querySelector('.wr-speech'), face: info.querySelector('.wr-speech .wr-portrait'), who: info.querySelector('.wr-speech b'), text: info.querySelector('.wr-speech span') };
  const queue = [], said = new Set(); let speaking = null, speakT = 0;
  function sayLine(id) {
    const lines = data.story.lines[id]; if (!lines) return;
    for (const [who, text] of lines) { const key = `${id}|${text}`; if (said.has(key) || queue.some(q => q.key === key) || speaking?.key === key) continue; queue.push({ key, who, text }); }
  }
  function speaker(who) {
    if (who === 'hero') { const h = G().heroes.find(x => x.ctrl !== 'bot') || G().heroes[0]; return { name: h?.name || 'You', spec: h ? { hero: { cls: h.cls, gear: h.gear || {}, preset: h.preset || null } } : null }; }
    const s = data.story.speakers[who] || { name: 'Someone' };
    const face = s.boss || s.look ? { who } : null;
    return { name: s.name, spec: face, voice: !face };
  }
  function updateSpeech(dt) {
    if (speaking) { speakT -= dt; if (speakT > 0) return; said.add(speaking.key); speaking = null; sp.el.hidden = true; }
    const q = queue.shift(); if (!q) return;
    speaking = q; speakT = LINE_TIME + q.text.length / 40;
    const who = speaker(q.who);
    sp.who.textContent = who.name; sp.text.textContent = q.text; sp.el.hidden = false; sp.el.classList.toggle('wr-speech-voice', !!who.voice);
    sp.face.innerHTML = who.voice ? '<span class="wr-voice-mark"></span>' : '';
    if (who.spec) app.portrait(who.spec, 96).then(url => { if (url && speaking === q) sp.face.innerHTML = `<img src="${url}" alt="">`; });
  }

  const fb = { el: info.querySelector('.wr-foebar'), name: info.querySelector('.wr-foebar b'), hp: info.querySelector('.wr-foebar span'), bar: info.querySelector('.wr-meter-foe i') };
  // boss bars: one per boss on the street, stacked (a boss pair shows two — owner batch 2); all over the street, so a
  // second bar never moves anything. A boss that calms down (Ossmara, Maddened) says so on its bar, never "defeated".
  const bossBox = info.querySelector('.wr-bosses');
  const bosses = [];                 // { id, el, bar, calm, goneT }
  function addBoss(e) {
    if (!e.partnerOf) { bosses.length = 0; bossBox.innerHTML = ''; }
    if (bosses.some(b => b.id === e.id)) return;
    const el = document.createElement('div');
    el.className = 'wr-bossbar';
    el.innerHTML = `<p><b>${esc(e.name || 'Boss')}</b><span>${esc(e.title || '')}</span></p><div class="wr-meter wr-meter-boss"><i></i><em>${((data.enemies.bosses[e.boss] || {}).phases || []).map(p => `<s style="left:${p * 100}%"></s>`).join('')}</em></div>`;
    bossBox.append(el);
    bosses.push({ id: e.id, el, bar: el.querySelector('i'), calm: false, goneT: 0 });
  }
  let foeId = null, foeT = 0;
  // R4: an officer's own bar (name, title, health) while he stands — at most two, under the boss bars; found from the
  // foes themselves, so an online player who joins mid-fight sees them too
  const officers = [];                // { id, el, bar, goneT }
  function updateOfficers(g, dt) {
    const live = g.foes.filter(f => f.officer && f.team === 1 && f.state !== 'dead' && f.state !== 'gone' && Math.abs(f.x - g.camX) < (app.T.viewWidth || 17) / 2 + 3);
    for (const f of live) {
      if (officers.some(O => O.id === f.id) || officers.filter(O => !O.goneT).length >= (root.clientWidth < 600 ? 1 : 2)) continue;   // (one on a phone: the street stays in view)
      const el = document.createElement('div'); el.className = 'wr-bossbar wr-offbar';
      el.innerHTML = `<p><b>${esc(f.name)}</b><span>${esc(f.officer)}</span></p><div class="wr-meter wr-meter-off"><i></i></div>`;
      bossBox.append(el); officers.push({ id: f.id, el, bar: el.querySelector('i'), goneT: 0 });
    }
    for (const O of [...officers]) {
      const f = g.foes.find(x => x.id === O.id);
      if (f && f.state !== 'dead') O.bar.style.width = `${Math.max(0, f.hp / f.max * 100)}%`;
      else if (!O.goneT) { O.goneT = 0.8; O.bar.style.width = '0%'; O.el.classList.add('wr-off-down'); }
      if (O.goneT) { O.goneT -= dt; if (O.goneT <= 0) { O.el.remove(); officers.splice(officers.indexOf(O), 1); } }
    }
  }
  function updateBars(dt) {
    const g = G();
    updateOfficers(g, dt);
    for (const B of [...bosses]) {
      const f = g.foes.find(x => x.id === B.id);
      if (f && f.state === 'calm' && !B.calm) { B.calm = true; B.el.classList.add('wr-boss-calm'); B.el.querySelector('span').textContent = 'Calm: the fight is over'; B.goneT = 3; }
      if (f && !B.calm && f.state !== 'dead') B.bar.style.width = `${Math.max(0, f.hp / f.max * 100)}%`;
      if ((!f || f.state === 'dead') && !B.goneT) B.goneT = 0.6;
      if (B.goneT) { B.goneT -= dt; if (B.goneT <= 0) { B.el.remove(); bosses.splice(bosses.indexOf(B), 1); } }
    }
    bossBox.hidden = !bosses.length && !officers.length;
    foeT -= dt;
    const f = foeId != null && g.foes.find(x => x.id === foeId);
    if (f && !bosses.some(B => B.id === f.id) && !officers.some(O => O.id === f.id) && (f.state !== 'dead' || foeT > 1.5) && foeT > 0) {
      fb.el.hidden = false; fb.name.textContent = f.name; fb.hp.textContent = `${n(Math.max(0, f.hp))} / ${n(f.max)}`;
      fb.bar.style.width = `${Math.max(0, f.hp / f.max * 100)}%`;
    } else fb.el.hidden = true;
    info.classList.toggle('wr-info-empty', sp.el.hidden && fb.el.hidden && bossBox.hidden);   // an overlay: changes no layout
  }

  // ---------------------------------------------------------- the stage edges: GO, pointers, toasts, banner
  stage.insertAdjacentHTML('beforeend', `<div class="wr-go" hidden><b>GO</b>${icon('next')}</div><div class="wr-pointers"></div><div class="wr-toasts" aria-live="polite"></div>`);
  stageTop.insertAdjacentHTML('beforeend', '<div class="wr-banner" hidden></div>');
  const goEl = stage.querySelector('.wr-go'), ptrBox = stage.querySelector('.wr-pointers'), toasts = stage.querySelector('.wr-toasts'), banner = stageTop.querySelector('.wr-banner');
  let goT = 0, bannerT = 0;
  const pool = [];
  function updatePointers() {
    const g = G(), W = stage.clientWidth, H = stage.clientHeight; let k = 0;
    const want = [...g.heroes.filter(h => h.state !== 'gone').map(h => ({ e: h, c: slotOf(h.pid).color || '#ccc', hero: true })),
      ...g.foes.filter(f => f.team === 1 && f.state !== 'dead' && f.state !== 'enter').map(f => ({ e: f, c: '#e0645a', hero: false }))];
    for (const w of want) {
      const p = app.view.project(w.e.x, (w.e.y || 0) + 1, w.e.z);
      if (!p || (p.x >= 8 && p.x <= W - 8)) continue;
      if (!Number.isFinite(p.x) || p.x === -1 && p.y === -1) continue;
      const el = pool[k] || (pool[k] = Object.assign(document.createElement('i'), { className: 'wr-ptr' }));
      if (!el.isConnected) ptrBox.append(el);
      const left = p.x < 8;
      el.className = `wr-ptr ${left ? 'wr-ptr-l' : 'wr-ptr-r'}${w.hero ? ' wr-ptr-hero' : ''}`;
      el.style.setProperty('--pc', w.c); el.style.top = `${Math.max(14, Math.min(H - 14, p.y))}px`;
      el.hidden = false; k++;
      if (k >= 12) break;
    }
    for (let i = k; i < pool.length; i++) pool[i].hidden = true;
  }
  const lastToast = new Map();
  function toast(html, color, key = null, cls = '') {
    if (key && lastToast.get(key)?.isConnected) { const t = lastToast.get(key); t.innerHTML = html; t.dataset.t = performance.now(); return; }
    const t = document.createElement('div'); t.className = 'wr-toast' + (cls ? ' ' + cls : ''); t.style.setProperty('--tc', color); t.innerHTML = html; t.dataset.t = performance.now();
    toasts.append(t); if (key) lastToast.set(key, t);
    while (toasts.children.length > 3) toasts.firstElementChild.remove();
  }
  const goldSum = new Map();
  let volleySeen = false;
  function showBanner(text, sub = '') { banner.innerHTML = `<b>${esc(text)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`; banner.hidden = false; bannerT = 2.6; }

  // ---------------------------------------------------------- events
  const heroById = id => G().heroes.find(h => h.id === id);
  function handle(events) {
    const multi = G().heroes.length > 1;
    for (const e of events) {
      switch (e.type) {
        case 'line': sayLine(e.line); break;
        case 'boss': addBoss(e); break;
        case 'calm': { const f = G().foes.find(x => x.id === e.id), nm = f?.name || data.enemies.bosses[e.kind]?.name || 'The wyrm'; showBanner(`${nm.split(',')[0]} calms`, 'The fight is over'); break; }
        case 'hit': { const by = heroById(e.by); if (by && G().foes.some(f => f.id === e.id && f.team === 1)) { foeId = e.id; foeT = 4; } break; }
        case 'go': goT = 5; goEl.hidden = false; break;
        case 'fight': goT = 0; goEl.hidden = true; volleySeen = false; break;
        // R4: squads — an officer comes on, an officer falls (his squad breaks), the first volley of a fight
        case 'officer': if (bannerT > 1) toast(`<b>${esc(e.name)}</b> <span>${esc(e.title || 'Officer')}</span>`, '#f0c040'); else showBanner('Officer approaches', `${e.name} · ${e.title || 'Officer'}`); break;
        case 'squadBreak': showBanner('Officer defeated', `${e.name} falls${e.fled ? ` · ${n(e.fled)} of his squad run` : ' · his squad fights on'}`); break;
        case 'volley': if (!volleySeen && e.n >= 2) { volleySeen = true; toast(`<b>Volley!</b> <span>Step out of the glowing lane, or block</span>`, '#ff7a5a', 'volley'); } break;
        case 'loot': {
          const h = G().heroes.find(x => x.pid === e.pid); if (!h || h.ctrl === 'bot') break;
          toast(`${app.render?.itemIconHtml(data, e.item, 28) || ''}${multi ? `<em>${esc(h.name)}</em> ` : ''}<b>${esc(itemName(data.items, e.item))}</b> <span>${esc(rarityName(data.items, e.item))}</span>`, rarityColor(data.items, e.item));
          break;
        }
        case 'gold': {
          const h = G().heroes.find(x => x.pid === e.pid); if (!h || h.ctrl === 'bot') break;
          const g = (goldSum.get(e.pid) || 0) + e.amount; goldSum.set(e.pid, g);
          toast(`${icon('gold')}<b>+${n(g)} gold</b>${multi ? ` <em>${esc(h.name)}</em>` : ''}`, '#f0c050', `gold${e.pid}`);
          break;
        }
        case 'levelUp': {
          const h = heroById(e.id) || G().heroes.find(x => x.pid === e.pid); if (!h) break;
          // what this level brought: what grew in the spell (round 3: one spell that grows — classes.json spellRanks)
          // and a new Defend move (`learnedMove`)
          const parts = [];
          if (e.spellGrew) parts.push(e.spellGrew);
          if (e.learnedMove) parts.push(`New move: ${e.learnedMove}`);
          showBanner(`${h.name} reached level ${n(e.level)}`, parts.join(' · ') || `Health ${n(h.max)}, power ${n(h.stats?.power || 0)}`);
          break;
        }
        case 'pickup': { const pk = data.chapters.pickups[e.pickup]; const h = heroById(e.id); if (pk && h) toast(`${icon('weapon')}<b>${esc(pk.name)}</b> <span>${multi ? esc(h.name) : 'picked up'}</span>`, '#d8c8a0'); break; }
        case 'cooldown': { const P = panels.get(e.id); if (P) { P.sp.el.classList.add('wr-sp-shake'); setTimeout(() => P.sp.el.classList.remove('wr-sp-shake'), 350); } break; }
      }
    }
  }
  function note(n2) { if (n2.kind === 'bagFull') toast(`${icon('bag')}<b>Bag full</b> <span>${esc(itemName(data.items, n2.item))} sold for ${n(n2.gold)} gold</span>`, '#c8c4bc'); }

  buildPanels();
  let goldClock = 0;
  return {
    handle, note, keys, toast, rebuild(p) { if (p) party = p; buildPanels(); },
    update(dt) {
      updatePanels(); updateSpeech(dt); updateBars(dt); updatePointers();
      if (goT > 0) { goT -= dt; if (goT <= 0 || G().phase === 'fight') goEl.hidden = true; }
      if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) banner.hidden = true; }
      const now = performance.now();
      for (const t of [...toasts.children]) if (now - +t.dataset.t > 3200) t.remove();
      goldClock += dt; if (goldClock > 2.5) { goldClock = 0; goldSum.clear(); }
    },
    destroy() { offDev(); },
    get speaking() { return speaking?.text || null; },
  };
}
