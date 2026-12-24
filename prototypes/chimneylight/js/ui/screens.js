// Chimneylight screens: the title, the map of villages, the flying HUD with its gift buttons and first lessons, the
// village card, and the card after midnight. One element each inside #ui; body[data-mode] shows the one in use.
import { fmt } from '../../../../shared/format.js';
import { spriteUrl } from '../render/sprites.js';
import { icon, iconUrl } from './icons.js';
import { HINTS } from '../input.js';
import { openVillages, totalStars, totalScore } from '../save.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const whole = n => fmt(Math.round(n), { decimals: 0 });
const LESSONS = {
  fly: { touch: 'Drag up and down to fly', keys: 'Fly with W and S, or the arrow keys', pad: 'Fly with the left stick' },
  drop: { touch: 'Tap a gift when the dotted line meets the chimney', keys: 'Press 1 when the dotted line meets the chimney', pad: 'Press B when the dotted line meets the chimney' },
  match: { touch: 'This house asks for a colour. Drop that one', keys: 'This house asks for a colour: 1 red, 2 green, 3 gold', pad: 'This house asks for a colour: B red, A green, Y gold' },
};

export function createScreens(app) {
  const ui = document.getElementById('ui');
  const stars = (n, size = 4) => [0, 1, 2].map(i => `<img class="cl-star" data-on="${i < n}" src="${spriteUrl(i < n ? 'star' : 'starOff', size)}" alt="">`).join('');
  const gift = c => spriteUrl(c, 5);
  ui.innerHTML = `
  <main class="cl-screen cl-title" data-screen="title">
    <div class="cl-title-top">
      <h1 class="cl-logo"><span>Chimney</span><span>light</span></h1>
      <p class="cl-tag">One night. Six villages. Every chimney.</p>
    </div>
    <div class="cl-title-menu">
      <button type="button" class="cl-btn cl-primary" data-act="play" data-primary>${icon('play', '#2b1606')}<span data-play-label>Play</span></button>
      <div class="cl-two-row">
        <button type="button" class="cl-btn" data-act="map">${icon('map')}<span>Villages</span></button>
        <button type="button" class="cl-btn" data-act="settings">${icon('settings')}<span>Settings</span></button>
      </div>
      <div class="cl-small-row">
        <button type="button" class="cl-chip" data-act="news">${icon('news')}<span>What's new</span><i class="cl-dot" data-news-dot hidden></i></button>
        <button type="button" class="cl-chip" data-act="credits">${icon('credits')}<span>Credits</span></button>
        <button type="button" class="cl-chip" data-act="mute" data-mute aria-label="Sound"></button>
      </div>
    </div>
  </main>

  <main class="cl-screen cl-map" data-screen="map">
    <header class="cl-map-head"><button type="button" class="cl-chip" data-act="title">${icon('home')}<span>Title</span></button><h2>The night's round</h2><div class="cl-total" data-total></div></header>
    <div class="cl-map-list" data-map></div>
  </main>

  <div class="cl-screen cl-play" data-screen="play">
    <div class="cl-hud">
      <button type="button" class="cl-burger" data-act="menu" aria-label="Menu"><i></i><i></i><i></i></button>
      <div class="cl-stat" aria-label="Houses lit"><img src="${iconUrl('house', '#ffd97a')}" alt=""><b data-lit>0</b><span data-houses>/0</span></div>
      <div class="cl-stat" aria-label="Bells"><img src="${spriteUrl('bell', 2)}" alt=""><b data-bells>0</b></div>
      <div class="cl-stat cl-score" aria-label="Score"><b data-score>0</b></div>
      <div class="cl-stat cl-clock" aria-label="The time"><img src="${iconUrl('clock', '#cfdcf5')}" alt=""><b data-clock>6:00</b></div>
    </div>
    <div class="cl-progress"><i data-progress></i></div>
    <div class="cl-streak" data-streak hidden></div>
    <div class="cl-place" data-place hidden></div>
    <div class="cl-tip" data-tip hidden><img data-tip-icon alt=""><span data-tip-text></span></div>
    <div class="cl-gifts" data-gifts>
      ${['red', 'green', 'gold'].map(c => `<button type="button" class="cl-gift" data-gift="${c}" aria-label="Drop a ${c} gift"><img src="${gift(c)}" alt=""><kbd data-hint="${c}"></kbd></button>`).join('')}
    </div>
  </div>

  <div class="cl-screen cl-result" data-screen="result">
    <section class="cl-card" data-result></section>
  </div>

  <div class="cl-screen cl-ending" data-screen="ending">
    <button type="button" class="cl-skip" data-act="ending-skip" data-skip>Skip</button>
    <section class="cl-card cl-endcard" data-end hidden></section>
  </div>`;

  const $ = sel => ui.querySelector(sel);
  const el = { lit: $('[data-lit]'), houses: $('[data-houses]'), bells: $('[data-bells]'), score: $('[data-score]'), clock: $('[data-clock]'), progress: $('[data-progress]'), streak: $('[data-streak]'),
    place: $('[data-place]'), tip: $('[data-tip]'), tipText: $('[data-tip-text]'), tipIcon: $('[data-tip-icon]'), gifts: $('[data-gifts]'), map: $('[data-map]'), total: $('[data-total]'), result: $('[data-result]'), end: $('[data-end]'),
    mute: $('[data-mute]'), dot: $('[data-news-dot]'), playLabel: $('[data-play-label]'), skip: $('[data-skip]') };
  const shown = {};
  const set = (node, key, text) => { if (shown[key] !== text) { shown[key] = text; node.textContent = text; } };

  // every button with data-act goes to app.act; gift buttons drop on the press itself (no wait for the finger to lift)
  ui.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b || b.disabled) return; app.act(b.dataset.act, { ...b.dataset }); });
  el.gifts.addEventListener('pointerdown', e => { const b = e.target.closest('[data-gift]'); if (!b) return; e.preventDefault(); app.audio.unlock(); app.input.drop(b.dataset.gift); });
  el.gifts.addEventListener('click', e => { if (e.detail === 0) { const b = e.target.closest('[data-gift]'); if (b) app.input.drop(b.dataset.gift); } });      // (keyboard / controller press of the button)
  el.gifts.addEventListener('contextmenu', e => e.preventDefault());

  const S = {};
  S.show = mode => {
    document.body.dataset.mode = mode;
    for (const n of ui.querySelectorAll('[data-screen]')) { const on = n.dataset.screen === mode; n.hidden = !on; n.toggleAttribute('inert', !on); }
    if (mode === 'title') { S.titleScreen(); requestAnimationFrame(() => $('.cl-title [data-primary]')?.focus({ preventScroll: true })); }
    if (mode === 'map') S.mapList();
    if (mode === 'ending') { el.end.hidden = true; el.skip.hidden = false; }
  };
  S.titleScreen = () => {
    const any = Object.keys(app.save.villages).length > 0;
    el.playLabel.textContent = any ? `Fly on: ${app.nextVillage().name}` : 'Play';
    S.mute();
  };
  S.mute = () => { const m = app.save.settings.mute; el.mute.innerHTML = `${icon(m ? 'quiet' : 'sound')}<span>${m ? 'Off' : 'Sound'}</span>`; el.mute.setAttribute('aria-pressed', String(!m)); };
  S.newsDot = n => { el.dot.hidden = !(n > 0); };

  S.mapList = () => {
    const V = app.book.villages, open = openVillages(V, app.save);
    el.total.innerHTML = `<img src="${spriteUrl('star', 2)}" alt=""><b>${totalStars(app.save)}</b><span>/ ${V.length * 3}</span>`;
    el.map.innerHTML = V.map((v, i) => {
      const row = app.save.villages[v.id], isOpen = open.has(v.id), next = isOpen && !(row?.stars >= 1);
      return `<button type="button" class="cl-node" data-act="village" data-village="${v.id}" data-side="${i % 2 ? 'right' : 'left'}" data-state="${isOpen ? (next ? 'next' : 'done') : 'locked'}" ${isOpen ? '' : 'disabled'}>
        <span class="cl-node-no">${isOpen ? i + 1 : icon('lock', '#8a93c4')}</span>
        <span class="cl-node-text"><b>${esc(v.name)}</b><small>${isOpen ? esc(v.kind) : `Earn a star in ${esc(V[i - 1].name)}`}</small></span>
        <span class="cl-node-score">${isOpen ? `<span class="cl-stars">${stars(row?.stars || 0, 2)}</span>${row?.plays ? `<small>Best ${whole(row.score)}</small>` : '<small>Not flown yet</small>'}` : ''}</span>
      </button>`;
    }).join('') + (app.save.ended ? `<button type="button" class="cl-node cl-node-end" data-act="ending" data-side="left" data-state="done"><span class="cl-node-no">${icon('clock', '#ffd97a')}</span><span class="cl-node-text"><b>Midnight</b><small>Watch the bells again</small></span><span></span></button>` : '');
    requestAnimationFrame(() => (el.map.querySelector('[data-state="next"]') || el.map.querySelector('.cl-node:not([disabled])'))?.focus({ preventScroll: false }));
  };

  // ---- flying
  S.startVillage = (plan, no) => {
    for (const k of Object.keys(shown)) delete shown[k];
    set(el.houses, 'houses', `/${plan.houses}`); el.streak.hidden = true; S.tip(null);
    el.place.innerHTML = `<small>Village ${no} of ${app.book.villages.length}</small><b>${esc(plan.name)}</b>`; el.place.hidden = false; el.place.dataset.at = String(performance.now());
    S.pulse(null);
  };
  S.hud = (run, clock) => {
    set(el.lit, 'lit', String(run.right + run.mixups)); set(el.bells, 'bells', String(run.bells)); set(el.score, 'score', whole(run.score)); set(el.clock, 'clock', clock);
    const share = Math.min(1, run.sleigh.x / run.plan.length), w = `${Math.round(share * 1000) / 10}%`;
    if (shown.progress !== w) { shown.progress = w; el.progress.style.width = w; }
    const mult = Math.min(app.tuning.comboMax, run.combo), text = run.combo >= 2 ? `x${mult} streak` : '';
    if (shown.streak !== text) { shown.streak = text; el.streak.hidden = !text; el.streak.textContent = text; if (text) { el.streak.classList.remove('cl-bump'); void el.streak.offsetWidth; el.streak.classList.add('cl-bump'); } }
    if (!el.place.hidden && performance.now() - Number(el.place.dataset.at) > 2600) el.place.hidden = true;
  };
  S.selected = colour => { for (const b of el.gifts.children) b.setAttribute('aria-pressed', String(b.dataset.gift === colour)); };
  S.pulse = colour => { for (const b of el.gifts.children) b.classList.toggle('cl-pulse', colour === 'all' || b.dataset.gift === colour); };
  S.device = d => {
    document.body.dataset.device = d;
    for (const k of el.gifts.querySelectorAll('[data-hint]')) { const t = HINTS[d][k.dataset.hint]; k.textContent = t; k.hidden = !t; }
    if (S.lesson) S.tip(S.lesson);
  };
  /** The first lessons: a short line under the HUD, in the words of the device in hand. */
  S.tip = name => {
    S.lesson = name;
    if (!name) { el.tip.hidden = true; return; }
    const d = document.body.dataset.device || 'touch';
    el.tipText.textContent = LESSONS[name][d]; el.tipIcon.src = name === 'fly' ? spriteUrl(d === 'touch' ? 'hand' : 'key', 3) : spriteUrl(name === 'match' ? 'gold' : 'red', 3);
    el.tip.hidden = false; el.tip.dataset.lesson = name;
  };

  // ---- the village card
  S.result = (plan, res, what, more) => {
    const cleared = res.stars >= 1, last = more.last;
    el.result.innerHTML = `
      <small class="cl-card-over">${esc(plan.kind)}</small>
      <h2>${esc(plan.name)}</h2>
      <div class="cl-stars cl-stars-big">${stars(res.stars, 6)}</div>
      <p class="cl-card-line">${cleared ? (res.stars === 3 ? 'Every window is glowing.' : 'The village is glowing.') : `Light at least half the houses to fly on.`}</p>
      <dl class="cl-tally">
        <div><dt>Houses lit</dt><dd>${res.lit} / ${res.houses}</dd></div>
        ${res.mixups ? `<div><dt>Mixed-up colours</dt><dd>${res.mixups}</dd></div>` : ''}
        <div><dt>Perfect drops</dt><dd>${res.perfects}</dd></div>
        <div><dt>Longest streak</dt><dd>${res.bestCombo}</dd></div>
        <div><dt>Bells</dt><dd>${res.bells} / ${res.bellsOf}</dd></div>
        <div class="cl-tally-score"><dt>Score</dt><dd>${whole(res.score)}${what.newBest ? '<em>New best</em>' : ''}</dd></div>
      </dl>
      <div class="cl-card-btns">
        ${cleared && !last ? `<button type="button" class="cl-btn cl-primary" data-act="next" data-primary>${icon('play', '#2b1606')}<span>Next village</span></button>` : ''}
        ${cleared && last ? `<button type="button" class="cl-btn cl-primary" data-act="ending" data-primary>${icon('clock', '#2b1606')}<span>Midnight</span></button>` : ''}
        <button type="button" class="cl-btn ${cleared ? '' : 'cl-primary'}" data-act="again" ${cleared ? '' : 'data-primary'}>${icon('again', cleared ? undefined : '#2b1606')}<span>Fly it again</span></button>
        <button type="button" class="cl-btn" data-act="map">${icon('map')}<span>Villages</span></button>
      </div>`;
    const imgs = [...el.result.querySelectorAll('.cl-stars-big .cl-star')];
    imgs.forEach((im, i) => { if (i < res.stars) { im.style.animationDelay = `${0.35 + i * 0.3}s`; setTimeout(() => { if (document.body.dataset.mode === 'result') app.audio.sfx('star', { n: i }); }, 350 + i * 300); } });
    requestAnimationFrame(() => el.result.querySelector('[data-primary]')?.focus({ preventScroll: true }));
  };

  // ---- after midnight
  S.endCard = () => {
    const V = app.book.villages;
    el.skip.hidden = true;
    el.end.innerHTML = `
      <small class="cl-card-over">Midnight</small>
      <h2>Merry Christmas</h2>
      <p class="cl-card-line">Every village is asleep, and every chimney is warm.</p>
      <dl class="cl-tally">
        <div><dt>Stars</dt><dd>${totalStars(app.save)} / ${V.length * 3}</dd></div>
        <div class="cl-tally-score"><dt>The night's score</dt><dd>${whole(totalScore(app.save))}</dd></div>
      </dl>
      <div class="cl-card-btns">
        <button type="button" class="cl-btn cl-primary" data-act="map" data-primary>${icon('map', '#2b1606')}<span>Villages</span></button>
        <button type="button" class="cl-btn" data-act="ending">${icon('again')}<span>Watch again</span></button>
      </div>`;
    el.end.hidden = false;
    requestAnimationFrame(() => el.end.querySelector('[data-primary]')?.focus({ preventScroll: true }));
  };
  return S;
}
