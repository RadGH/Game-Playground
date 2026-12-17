// The ☰ menu on every screen (game-standards §4) plus the Settings and Controls sheets it opens. In a chapter it is
// the pause menu (Resume first; online the fight keeps going behind it). Every item is a real button, reachable by
// mouse, touch, keys and controller.
import { account } from '../../../../shared/rgs-account.js';
import { ask } from '../../../../shared/dialog.js';
import { icon } from './icons.js';
import { esc } from './text.js';
import { fmt } from '../../../../shared/format.js';
import { openSheet } from './kit.js';
import { openControls } from './controls.js';
import { displayOfHero, setDisplay } from '../render/tabard-look.js';
import { getTextureFilter, setTextureFilter } from '../../../../shared/texfilter.js';

export function openMenu(app, { onClose = null } = {}) {
  const inPlay = app.screen === 'play', online = !!app.session?.online;
  const lead = currentHero(app);
  const items = [
    inPlay && ['resume', 'play', 'Resume', 'wr-primary'],
    lead && (inPlay || app.screen === 'map') && ['bag', 'bag', 'Bag and gear'],
    ['settings', 'cog', 'Settings'], ['controls', 'keyboard', 'Controls'], ['whatsnew', 'scroll', "What's new"], ['report', 'bug', 'Report a bug'], ['lag', 'clock', 'Send a lag report'],
    ['stats', 'trophy', 'My games'], ['credits', 'star', 'Credits'], ['account', 'user', app.user ? `Sign out (${app.user.username || 'account'})` : 'Sign in'],
    inPlay ? ['leave', 'map', online ? 'Leave the room' : 'Leave chapter', 'wr-ghost'] : app.screen !== 'title' && ['title', 'back', app.screen === 'online' ? 'Leave online co-op' : 'Title screen', 'wr-ghost'],
  ].filter(Boolean);
  const sh = openSheet({ title: inPlay ? (online ? 'Menu (the fight goes on)' : 'Paused') : 'Menu', cls: 'wr-menu', onClose, closeLabel: inPlay ? 'Resume' : 'Close',
    body: `<nav class="wr-menu-list">${items.map(([act, ic, label, cls = '']) => `<button type="button" class="wr-btn wr-menu-item ${cls}" data-act="${act}">${icon(ic)}<span>${esc(label)}</span>${act === 'whatsnew' ? '<i class="wr-dot" hidden></i>' : ''}</button>`).join('')}</nav>` });
  if (inPlay && online && app.session.connection) {
    // the connection detail lives here, never as a badge over the scores (game-standards §7)
    const c = app.session.connection() || {};
    sh.body.insertAdjacentHTML('afterbegin', `<p class="wr-conn"><span class="wr-conn-dot wr-conn-${esc(c.state || 'open')}"></span><span>${c.state === 'open' || !c.state ? 'Connected' : esc(c.state === 'closed' ? 'Disconnected' : 'Reconnecting…')}${c.code ? ` · room ${esc(c.code)}` : ''}${Number.isFinite(c.rtt) ? ` · ${fmt(Math.round(c.rtt))} ms` : ''}</span></p>`);
  }
  const dot = sh.body.querySelector('.wr-dot'); if (dot) app.whatsNew.onUnread(n => { dot.hidden = !n; });
  sh.body.addEventListener('click', async e => {
    const b = e.target.closest('[data-act]'); if (!b) return;
    app.audio.play('ui.click');
    switch (b.dataset.act) {
      case 'resume': sh.close(); break;
      case 'bag': (await import('./inventory.js')).openInventory(app, lead, { live: inPlay }); break;
      case 'settings': openSettings(app); break;
      case 'controls': openControls(app); break;
      case 'whatsnew': app.whatsNew.open(); break;
      case 'report': (await import('./report.js')).openReport(app); break;
      case 'lag': (await import('./report.js')).openLagReport(app); break;
      case 'credits': app.credits.open(); break;
      case 'stats': (await import('./stats.js')).openStats(app); break;
      case 'account':
        if (app.user) { if (await ask({ title: 'Sign out?', text: 'Your heroes stay on this device.', ok: 'Sign out' })) { await account.signOut().catch(() => {}); app.user = null; sh.close(); } }
        else { sh.close(); app.signIn(); }
        break;
      case 'leave':
        if (online ? await ask({ title: 'Leave the room?', text: 'What you found and the levels you gained are kept. The others play on without you.', ok: 'Leave the room', danger: true })
          : await ask({ title: 'Leave this chapter?', text: 'What you found and the levels you gained are kept. The chapter starts from the beginning next time.', ok: 'Leave chapter', danger: true })) app.leaveChapter?.();
        break;
      case 'title': if (app.screen === 'online' && app.leaveOnline) { sh.close(); app.leaveOnline(); } else app.go('title'); break;
    }
  });
  return sh;
}

export { displayOfHero };
/** The hero the menu's Bag opens: the first local player's (in a chapter) or the map's hero. */
function currentHero(app) {
  const s = app.session;
  if (s) { const slot = (app.party || []).find(p => !p.bot && s.localPids?.includes(p.pid)) || (app.party || []).find(p => !p.bot); return slot ? app.hero(slot.heroId) : null; }
  return app.hero(app.screenOpts?.heroId) || app.hero(app.save.lastHero);
}

/**
 * Settings (R9.2, 2026-12-17), in three groups: Sound — Effects and Music, each its own slider (Music 0 is silent);
 * Graphics — High / Medium / Low (the starting pick follows this device's graphics chip, lessons rule 99; the line under
 * it says so until the player picks), the frame-rate limit (30 / 60 / no limit) and Textures; Play — screen shake and
 * damage numbers. Controls has its own window (four buttons, rebindable). One scroller: the sheet's body.
 */
const QUALITY_TEXT = { high: 'Shadows at their sharpest and every pixel on a sharp screen', medium: 'Shadows and full detail, a lighter load on sharp screens', low: 'No shadows, lighter streets and people: for phones and older computers' };
const FPS_TEXT = { 30: 'Cooler and quieter, lighter on the battery', 60: 'Smooth on most screens (recommended)', 0: 'As fast as the screen goes: more heat and fan noise' };
export function openSettings(app) {
  const S = app.settings;
  const sw = (k, label, sub) => `<div class="wr-set-row"><div><b>${esc(label)}</b><small>${esc(sub)}</small></div><button type="button" class="wr-btn wr-toggle-btn${S[k] ? ' on' : ''}" data-flag="${k}" aria-pressed="${!!S[k]}"><span>${S[k] ? 'On' : 'Off'}</span><i class="wr-switch"></i></button></div>`;
  const slider = (k, label, sub) => `<div class="wr-set-row"><div><b>${esc(label)}</b><small>${esc(sub)}</small></div>
      <div class="wr-range"><input type="range" min="0" max="1" step="0.05" value="${S[k]}" data-vol="${k}" aria-label="${esc(label)} volume"><output>${fmt(Math.round(S[k] * 100))}%</output></div></div>`;
  const seg = (attr, list, cur, label) => `<div class="wr-toggle" role="group" aria-label="${esc(label)}">${list.map(([v, t]) => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${esc(t)}</button>`).join('')}</div>`;
  const qSub = () => (S.qualityAuto ? `Picked for this device: ${({ high: 'High', medium: 'Medium', low: 'Low' })[S.quality]}. ${QUALITY_TEXT[S.quality]}` : QUALITY_TEXT[S.quality]);
  const sh = openSheet({ title: 'Settings', cls: 'wr-settings', body: `
    <section class="wr-set-group"><h3>${icon('sound')}Sound</h3>
      ${slider('volume', 'Effects', 'Blows, spells, footsteps and the places you pass')}
      ${slider('musicVolume', 'Music', 'The road’s music, the fights and the bosses')}
    </section>
    <section class="wr-set-group"><h3>${icon('star')}Graphics</h3>
      <div class="wr-set-row wr-set-stack"><div><b>Detail</b><small data-q-sub>${esc(qSub())}</small></div>
        ${seg('q', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], S.quality, 'Detail')}</div>
      <div class="wr-set-row wr-set-stack"><div><b>Frame rate</b><small data-fps-sub>${esc(FPS_TEXT[S.fpsCap])}</small></div>
        ${seg('fps', [[30, '30 a second'], [60, '60 a second'], [0, 'No limit']], S.fpsCap, 'Frame rate limit')}</div>
      <div class="wr-set-row"><div><b>Textures</b><small data-tex-sub>${esc(TEX_TEXT[getTextureFilter()])}</small></div>
        ${seg('tex', [['crisp', 'Crisp'], ['smooth', 'Smooth']], getTextureFilter(), 'Textures')}</div>
    </section>
    <section class="wr-set-group"><h3>${icon('attack')}Play</h3>
      ${sw('shake', 'Screen shake', 'Big hits and the waking road shake the view')}
      ${sw('damageNumbers', 'Damage numbers', 'Numbers float up from every hit')}
      <button type="button" class="wr-btn wr-set-controls" data-act="controls">${icon('keyboard')}<span><b>Controls</b><small>Keys, controller and touch; change any button</small></span></button>
      <p class="wr-set-note">${icon('bag')}<span>Helmet, cape and face cover: each hero's own, in their Bag.</span></p>
    </section>
    ${backupRow(app)}` });
  const mark = (attr, v) => sh.body.querySelectorAll(`[data-${attr}]`).forEach(b => { const on = b.dataset[attr] === String(v); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  sh.body.querySelectorAll('[data-vol]').forEach(range => {
    const out = range.parentElement.querySelector('output');
    range.addEventListener('input', () => { app.setSetting(range.dataset.vol, +range.value); out.textContent = `${fmt(Math.round(+range.value * 100))}%`; });
    range.addEventListener('change', () => app.audio.play('ui.click'));
  });
  sh.body.addEventListener('click', e => {
    const f = e.target.closest('[data-flag]');
    if (f) { const k = f.dataset.flag; app.setSetting(k, !S[k]); f.classList.toggle('on', S[k]); f.setAttribute('aria-pressed', S[k]); f.querySelector('span').textContent = S[k] ? 'On' : 'Off'; app.audio.play('ui.click'); return; }
    const tx = e.target.closest('[data-tex]');
    if (tx) { setTextureFilter(tx.dataset.tex); app.audio.play('ui.click'); mark('tex', getTextureFilter()); sh.body.querySelector('[data-tex-sub]').textContent = TEX_TEXT[getTextureFilter()]; return; }
    const q = e.target.closest('[data-q]');
    if (q) { app.setSetting('quality', q.dataset.q); app.audio.play('ui.click'); mark('q', S.quality); sh.body.querySelector('[data-q-sub]').textContent = qSub(); return; }
    const fp = e.target.closest('[data-fps]');
    if (fp) { app.setSetting('fpsCap', +fp.dataset.fps); app.audio.play('ui.click'); mark('fps', S.fpsCap); sh.body.querySelector('[data-fps-sub]').textContent = FPS_TEXT[S.fpsCap]; return; }
    if (e.target.closest('[data-act="controls"]')) openControls(app);
    if (e.target.closest('[data-act="restore"]')) restore(app);
  });
  return sh;
}

/**
 * A hero's look (owner F12 2026-12-03): show the helmet, show the cape and — while the helmet shows — open the face
 * cover (a visor tips up, a mask is pulled down; a closed great helm stays shut). Kept in the hero's Tabard preset (so
 * the account copy carries it); in a chapter the hero changes at once, online everyone sees it. R3: the switches live
 * in each hero's Bag (js/ui/inventory.js), next to the armour they show.
 */
export const HERO_FLAGS = { helm: 'showHelm', cape: 'showCape', face: 'faceOpen' };
export function heroLookFlip(app, k, h = currentHero(app)) {
  const key = HERO_FLAGS[k]; if (!h || !key) return;
  const on = !displayOfHero(h)[key];
  setDisplay(h, key, on);
  app.saveNow?.();
  const s = app.session;
  if (s?.online) app.sendOnline?.({ t: 'display', [k]: on });          // the room puts it in the preset every snapshot carries
  else if (s?.G) {                                                       // this device's chapter: the hero changes at once
    const slot = (app.party || []).find(p => !p.bot && p.heroId === h.id);
    for (const e of s.G.heroes) if (slot && e.pid === slot.pid) e.preset = h.preset;
  }
}

/** Textures (owner O9 2026-12-05): kept on this device for every game (shared/texfilter.js), applied live. */
const TEX_TEXT = { crisp: 'Painted pixels stay sharp up close, like classic games', smooth: 'Painted pixels blend softly up close' };

/** "Bring these saves back" (game-standards §3): the copy a sync replaced is kept in this browser; this puts it back. */
function backupRow(app) {
  const b = app.cloud?.backup?.();
  if (!b) return '';
  const when = b.at ? new Date(b.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : 'not recorded';
  return `<div class="wr-set-row wr-backup"><div><b>Saves kept as a backup</b><small>${b.kind === 'account' ? 'Your account\u2019s copy' : 'This device\u2019s copy'}, put aside ${esc(when)}</small>
    <ul>${(b.lines || []).map(l => `<li>${esc(l)}</li>`).join('')}</ul></div><button type="button" class="wr-btn" data-act="restore">${icon('swap')}<span>Bring these saves back</span></button></div>`;
}
async function restore(app) {
  const yes = await ask({ title: 'Bring these saves back?', text: 'Your heroes now are kept as the backup instead, so you can switch again.', ok: 'Bring them back' });
  if (yes) { app.noSave = true; await app.cloud.restoreBackup(); }
}

/** Controls (R9.3): js/ui/controls.js — rebindable, with pictures of the pad and the phone controls. */
export { openControls };
