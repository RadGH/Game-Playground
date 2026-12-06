// Settings, kept per device (app.settings → localStorage): Game (camera, aiming, what shows over the world),
// Graphics (quality), Sound, and Controls — every action from the one binding table (input/bindings.js) with its keys
// and controller button, each rebindable (a key moves from any action that had it: one owner per key) and a reset.
import { openWin, esc, closeAll } from './kit.js';
import { glyph } from './icons.js';
import { fmt } from '../../../../../shared/format.js';
import { BINDINGS } from '../input/bindings.js';
import { bindingTableHtml, wireBindingTable } from '../../../../../uikit/js/rebind.js';
import { lookPanelHtml, bindLookPanel } from './look-panel.js';
import { displayOfLook } from '../../game/tabard-look.js';
import { getTextureFilter, setTextureFilter } from '../../../../../shared/texfilter.js';
import { FPS_CHOICES, FPS_DEFAULT, SCALE_CHOICES } from '../render/frame-pace.js';

const TABS = [{ id: 'game', label: 'Game' }, { id: 'graphics', label: 'Graphics' }, { id: 'sound', label: 'Sound' }, { id: 'controls', label: 'Controls' }];
// Developer (owner #221, 2026-12-01: "Move the Tune Camera feature to a developer mode panel that only shows if dev mode
// enabled in the settings. We can add other troubleshooting features there. Let's keep lag report on the main settings
// screen"): the tab shows only while Settings → Game → Developer mode is on.
const DEV_TAB = { id: 'dev', label: 'Developer' };
const tabsFor = S => (S.devMode ? [...TABS, DEV_TAB] : TABS);
/** Foliage density (owner 2026-11-30): grass round you, bushes and saplings, leaf litter, falling leaves. */
export const FOLIAGE = Object.freeze({ sparse: 0.5, normal: 1, dense: 1.3, lush: 1.6 });
const FOLIAGE_ROWS = [['sparse', 'Sparse', 'Half the grass and bushes: for slow phones'], ['normal', 'Normal', 'As the quality setting draws it'], ['dense', 'Dense', 'A third more grass, bushes and leaves'], ['lush', 'Lush', 'Thick grass and undergrowth: needs a strong graphics card']];
// Textures (owner O9 2026-12-05: "I do like the crisp pixels more than the blur"): kept on this device for every game
// (shared/texfilter.js), applied live
const TEXTURES = [['crisp', 'Crisp', 'Painted pixels stay sharp squares up close, like classic games; far away still blends so nothing sparkles'], ['smooth', 'Smooth', 'Painted pixels blend softly into each other up close']];
// Frame rate limit + Render scale (P1 2026-12-05, a friend's GTX 1070 "kicked into overdrive"): a 144-240 Hz screen
// drew 144-240 frames a second on every tier, and sharp desktop screens drew 2-4x the pixels
const FPS_ROWS = FPS_CHOICES.map(f => [f, f ? `${f} a second` : 'Unlimited', f === 30 ? 'Coolest and quietest; fine for calm play' : f === 60 ? 'Smooth, and the graphics card gets time to rest (recommended)' : f === 120 ? 'For fast screens; works the graphics card about twice as hard' : 'As fast as your screen refreshes: the graphics card runs flat out']);
const SCALE_ROWS = SCALE_CHOICES.map(v => [v, v === 'auto' ? 'Auto' : `${v}%`, v === 'auto' ? 'As the quality setting draws it (on a computer: at most one picture pixel per screen pixel on Low and Medium)' : v === 100 ? 'Every pixel of the screen: sharpest, the most work on high-resolution screens' : `${v}% of the screen's pixels: softer, ${v <= 50 ? 'much ' : ''}less work for the graphics card`]);
const QUALITY = [['low', 'Low', 'Simpler trees, fewer plants and stones, no shadows or after-effects: smoothest on phones'], ['medium', 'Medium', 'Shadows near you, colour grading and a soft glow, most plants'], ['high', 'High', 'Every plant, longer sharper shadows, soft shade where things meet the ground']];

export function open(app, opts = {}) {
  const S = app.settings;
  const set = (k, v) => {
    S[k] = v; app.saveSettings();
    if (k === 'quality') { if (S.qualityAuto === false) { S.autoScale = 1; if (app.view) app.view.autoScale = 1; app.saveSettings(); } app.view?.setQuality?.(v); }
    if (k === 'renderScale') { S.autoScale = 1; app.saveSettings(); app.view?.setRenderScale?.(v, 1); }
    if (k === 'foliage') app.emit('foliage', v);   // play.js redraws the world with the new density
    if (k === 'volume') app.sound?.setVolume?.(v);
    if (k === 'sfxOn' && app.sound) app.sound.setVolume?.(v ? S.volume : 0);
  };
  const toggle = (k, label, help) => `<label class="ow-check ow-set-row"><input type="checkbox" data-bool="${k}" ${S[k] ? 'checked' : ''}><span><b>${esc(label)}</b>${help ? `<small>${esc(help)}</small>` : ''}</span></label>`;
  const slider = (k, label, min, max, step, shown) => `<label class="ow-set-row ow-set-slide"><span><b>${esc(label)}</b><small data-out="${k}">${esc(shown(S[k]))}</small></span><input type="range" class="ow-range" data-num="${k}" min="${min}" max="${max}" step="${step}" value="${S[k]}"></label>`;
  const SHOW = { sens: v => `${fmt(v, { decimals: 1 })}×`, fov: v => `${fmt(v)}°`, cameraDist: v => `${fmt(v, { decimals: 1 })} m`, volume: v => `${fmt(Math.round(v * 100))}%`, musicVolume: v => `${fmt(Math.round(v * 100))}%` };
  const w = openWin({
    id: 'settings', title: 'Settings', size: 'wide', cls: 'ow-set', tabs: () => tabsFor(S), tab: opts.tab || 'game',
    render(body, tab, win) {
      if (tab === 'game') {
        body.innerHTML = `<section class="ow-section"><h3>Camera and aim</h3>
          ${slider('sens', 'Turning speed', 0.3, 3, 0.1, SHOW.sens)}
          ${toggle('invertY', 'Invert up and down', 'Push forward to look down')}
          ${slider('fov', 'Field of view', 50, 90, 1, SHOW.fov)}
          ${slider('cameraDist', 'Camera distance', 2.5, 9, 0.1, SHOW.cameraDist)}
          ${toggle('quickCast', 'Quick-cast ground spells', 'Ground spells land at the crosshair as soon as you press them, without showing where first')}
          ${toggle('shake', 'Camera shake on big hits', '')}
        </section>${heroHtml(app)}<section class="ow-section"><h3>Over the world</h3>
          ${toggle('names', 'Name tags', 'Names and health bars over people and monsters near you')}
          ${toggle('numbers', 'Damage numbers', 'The numbers that rise from every hit and heal')}
        </section><section class="ow-section"><h3>Cards</h3>
          ${toggle('advancedTips', 'Advanced tooltips', 'Spell and item cards also show how each number is worked out')}
        </section><section class="ow-section"><h3>Troubleshooting</h3>
          ${app.world ? btnRow('lag', 'refresh', 'Lag report', 'Sends the last two minutes of frame times to the developer', 'Send a lag report') : ''}
          ${toggle('devMode', 'Developer mode', 'Adds a Developer tab: camera tuning, game-feel numbers and other troubleshooting tools')}
        </section>`;
      } else if (tab === 'graphics') {
        body.innerHTML = `<section class="ow-section"><h3>Quality</h3><div class="ow-set-choices">${QUALITY.map(([id, name, help]) => `<button type="button" class="ow-set-choice${S.quality === id ? ' ow-set-on' : ''}" data-quality="${id}" ${S.quality === id ? 'data-primary' : ''}><b>${esc(name)}</b><small>${esc(help)}</small></button>`).join('')}</div></section>`
          + `<section class="ow-section"><h3>Frame rate limit</h3><div class="ow-set-choices">${FPS_ROWS.map(([v, name, help]) => { const on = (S.fpsCap ?? FPS_DEFAULT) === v; return `<button type="button" class="ow-set-choice${on ? ' ow-set-on' : ''}" data-fps="${v}" ${on ? 'data-primary' : ''}><b>${esc(name)}</b><small>${esc(help)}</small></button>`; }).join('')}</div></section>`
          + `<section class="ow-section"><h3>Render scale</h3><div class="ow-set-choices">${SCALE_ROWS.map(([v, name, help]) => { const on = (S.renderScale ?? 'auto') === v; return `<button type="button" class="ow-set-choice${on ? ' ow-set-on' : ''}" data-scale="${v}" ${on ? 'data-primary' : ''}><b>${esc(name)}</b><small>${esc(help)}</small></button>`; }).join('')}</div></section>`
          + `<section class="ow-section"><h3>Textures</h3><div class="ow-set-choices">${TEXTURES.map(([id, name, help]) => `<button type="button" class="ow-set-choice${getTextureFilter() === id ? ' ow-set-on' : ''}" data-texfilter="${id}" ${getTextureFilter() === id ? 'data-primary' : ''}><b>${esc(name)}</b><small>${esc(help)}</small></button>`).join('')}</div></section>`
          + `<section class="ow-section"><h3>Grass and foliage</h3><div class="ow-set-choices">${FOLIAGE_ROWS.map(([id, name, help]) => `<button type="button" class="ow-set-choice${(S.foliage || 'normal') === id ? ' ow-set-on' : ''}" data-foliage="${id}" ${(S.foliage || 'normal') === id ? 'data-primary' : ''}><b>${esc(name)}</b><small>${esc(help)}</small></button>`).join('')}</div></section>`
          + lookPanelHtml(S.look, { quality: S.quality });   // the Look: presets, Custom sliders, effects with their phone cost
        bindLookPanel(body, { get: () => app.settings.look || { id: 'classic' }, set: next => { S.look = next; app.saveSettings(); app.lookStyle?.set(next); }, rerender: () => win.render() });
      } else if (tab === 'dev' && S.devMode) {
        body.innerHTML = devHtml(app);
      } else if (tab === 'sound') {
        body.innerHTML = `<section class="ow-section"><h3>Sound</h3>${toggle('sfxOn', 'Sound effects', '')}${slider('volume', 'Volume', 0, 1, 0.05, SHOW.volume)}</section>`
          + `<section class="ow-section"><h3>Music</h3>${toggle('musicOn', 'Music', 'Changes with where you are and what you are doing: towns, the wilds, dungeons, fights and bosses')}${slider('musicVolume', 'Music volume', 0, 1, 0.05, SHOW.musicVolume)}</section>`;
      } else {
        body.innerHTML = controlsHtml(app);
      }
      body.querySelectorAll('[data-bool]').forEach(i => { i.onchange = () => { set(i.dataset.bool, i.checked); if (i.dataset.bool === 'devMode') { if (!i.checked && win.tab === 'dev') win.tab = 'game'; win.render(); } }; });
      body.querySelectorAll('[data-dev]').forEach(b => { b.onclick = () => devAction(app, win, b.dataset.dev); });
      body.querySelectorAll('[data-hero]').forEach(i => { i.onchange = () => heroDisplay(app, win, i.dataset.hero, i.checked); });
      body.querySelectorAll('[data-num]').forEach(i => { i.oninput = () => { const k = i.dataset.num; set(k, +i.value); const o = body.querySelector(`[data-out="${k}"]`); if (o) o.textContent = SHOW[k](+i.value); }; });
      body.querySelectorAll('[data-texfilter]').forEach(b => { b.onclick = () => { setTextureFilter(b.dataset.texfilter); win.render(); }; });
      body.querySelectorAll('[data-foliage]').forEach(b => { b.onclick = () => { set('foliage', b.dataset.foliage); win.render(); }; });
      body.querySelectorAll('[data-fps]').forEach(b => { b.onclick = () => { set('fpsCap', Number(b.dataset.fps)); win.render(); }; });
      body.querySelectorAll('[data-scale]').forEach(b => { b.onclick = () => { set('renderScale', b.dataset.scale === 'auto' ? 'auto' : Number(b.dataset.scale)); win.render(); }; });
      body.querySelectorAll('[data-quality]').forEach(b => { b.onclick = () => { app.settings.qualityAuto = false; set('quality', b.dataset.quality); win.render(); }; });   // the player's own pick: never changed for them again
      // Controls: the kit's rebinding screen (a key moves from any action that had it; Esc / Cancel keeps the old one)
      wireBindingTable(body, { B: BINDINGS, bindings: app.bindings, onChange: (b, changed) => { if (changed) app.emit('bindings', app.bindings); win.render(); } });
    },
  });
  return w;
}

/**
 * Your hero's look (owner F12 2026-12-03): show the helmet, show the cape and — while the helmet shows — open the face
 * cover (a visor tips up, a mask comes down; a closed great helm stays shut). Saved with the hero on the server (its look
 * and its Tabard preset), so everyone near sees it; only while you are in a world.
 */
function heroHtml(app) {
  const char = app.world && app.me?.char; if (!char) return '';
  const d = displayOfLook(char.look);
  const row = (k, label, help, on) => `<label class="ow-check ow-set-row"><input type="checkbox" data-hero="${k}" ${on ? 'checked' : ''}><span><b>${esc(label)}</b><small>${esc(help)}</small></span></label>`;
  return `<section class="ow-section"><h3>${esc(char.name || 'Your hero')}'s look</h3>
    ${row('helm', 'Show helmet', 'Off: the helmet still counts, only your hair shows', d.showHelm)}
    ${row('cape', 'Show cape', 'Off: the cape still counts, it is just not drawn', d.showCape)}
    ${d.showHelm ? row('face', 'Face cover open', 'A visor tips up and a mask is pulled down to the neck. Closed great helms stay shut', d.faceOpen) : ''}
    ${char.look?.town ? row('town', 'Town clothes', 'Wear the town clothes picked in Change your look over your armour. Your armour still counts', !!char.look.townOn) : ''}
  </section>`;
}
function heroDisplay(app, win, k, on) {
  const char = app.me?.char; if (!char) return;
  const key = { helm: 'showHelm', cape: 'showCape', face: 'faceOpen', town: 'townOn' }[k];
  char.look = { ...(char.look || {}), [key]: on };      // shown at once here; the server's copy comes back with the next update
  app.act('display', { [k]: on });
  if (k === 'helm') win.render();                        // the face cover row shows only with a helmet
}

/** A settings row with a button on the right (a tool, not a value). */
function btnRow(act, icon, name, help, label, off = false) {
  return `<div class="ow-set-row ow-set-btnrow"><span><b>${esc(name)}</b><small>${esc(help)}</small></span><button type="button" class="ow-btn ow-small" data-dev="${act}" ${off ? 'disabled' : ''}>${glyph(icon, 16)}<span>${esc(label)}</span></button></div>`;
}
/** The Developer tab: tuning and troubleshooting tools (only while Developer mode is on). */
function devHtml(app) {
  const inWorld = !!(app.world && app.play);
  const me = app.play?.S?.units?.get(app.play.S.meId);
  const sum = inWorld ? app.lag?.summary?.() : null;
  return `<section class="ow-section"><h3>Tuning</h3>
      ${btnRow('camera', 'eye', 'Tune camera', inWorld ? 'Height, tilt, look-ahead and zoom limits beside the live world; Send to Claude keeps them' : 'Join a world first: the camera is tuned beside the live world', 'Tune camera', !inWorld)}
      ${btnRow('tune', 'gear', 'Game-feel numbers', 'Every feel number in one panel (also the ` key on a keyboard)', 'Open the panel', !app.tuner)}
    </section><section class="ow-section"><h3>Troubleshooting</h3>
      ${btnRow('lag', 'refresh', 'Lag report', 'Sends the last two minutes of frame times', 'Send a lag report', !inWorld)}
      ${btnRow('where', 'globe', 'Where am I', me ? `${fmt(me.x, { decimals: 1 })}, ${fmt(me.z, { decimals: 1 })} in ${app.W?.region || 'the world'}` : 'Join a world to see your position', 'Copy position', !me)}
      ${sum ? `<div class="ow-set-row"><span><b>Frame rate</b><small>${esc(`${fmt(sum.fps)} frames a second · slowest frame ${fmt(sum.frameMs?.worst)} ms · ${fmt(sum.stalls?.total)} stalls in ${fmt(sum.seconds)} s`)}</small></span></div>` : ''}
    </section>`;
}
function devAction(app, win, act) {
  const leave = () => closeAll();   // the settings and the ☰ menu under it: the tool needs the world in view
  if (act === 'camera') { leave(); app.cameraTuner?.open(); }
  else if (act === 'tune') { leave(); app.tuner?.open(); }
  else if (act === 'lag') { leave(); app.openWindow('lag'); }
  else if (act === 'where') {
    const me = app.play?.S?.units?.get(app.play.S.meId); if (!me) return;
    const text = `${me.x.toFixed(1)}, ${me.z.toFixed(1)} · ${app.W?.region || 'world'}`;
    if (navigator.clipboard) navigator.clipboard.writeText(text).then(() => app.toast?.(`Copied: ${text}`, 'info', 2500), () => app.toast?.(text, 'info', 4000));
    else app.toast?.(text, 'info', 4000);
  }
}

/** Every action from the one binding table, by group, in Oathwild's look (.ow-set-*); spells on the pad are LB / RB chords. */
function controlsHtml(app) {
  const slot = id => { const m = /^slot(\d)$/.exec(id); return m ? `${+m[1] <= 4 ? 'LB' : 'RB'} + ${['A', 'B', 'X', 'Y'][(+m[1] - 1) % 4]}` : null; };
  return bindingTableHtml({ B: BINDINGS, bindings: app.bindings, prefix: 'ow', padText: slot, icons: { keys: glyph('keyboard', 16), pad: glyph('pad', 16), reset: glyph('refresh', 16) } });
}
