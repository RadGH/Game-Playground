// Settings (PLAN §3.22): tabs, one scroller, per-device values (shared/store.js in try / catch, rule 43), a side sheet
// with the world visible so changes show live. Each change goes to ui.setSetting → the 'settings' event (the lead's
// renderer, sound and input read ui.settings). Rows whose reader isn't built yet carry `later` and are hidden (PLAN C4:
// "unbuilt options hidden"); flip `later` off as the reader lands.
import { openWin, esc } from './kit.js';
import { glyph } from './icons.js';
import { registerWindow } from './index.js';
import { pct, fmt } from '../../../../../shared/format.js';

// kind: slider (0..1) | toggle | choice ([value, label]…)
export const SETTINGS = [
  { tab: 'sound', label: 'Sound', rows: [
    { key: 'master', label: 'Master', kind: 'slider' }, { key: 'effects', label: 'Effects', kind: 'slider' }, { key: 'ambience', label: 'Ambience', kind: 'slider' },
    { key: 'music', label: 'Music', kind: 'slider' }, { key: 'radio', label: 'Radio and TV', kind: 'slider' }, { key: 'blip', label: 'Soft blip while people talk', kind: 'toggle' } ] },
  { tab: 'graphics', label: 'Graphics', rows: [
    { key: 'quality', label: 'Quality', kind: 'choice', options: [['auto', 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High']] },
    { key: 'pixel', label: 'Pixel size', kind: 'choice', options: [['chunky', 'Chunky'], ['normal', 'Normal'], ['fine', 'Fine']] },
    { key: 'colours', label: 'Colours', kind: 'choice', options: [['palette', 'Palette'], ['full', 'Full']] },
    { key: 'outline', label: 'Outlines', kind: 'toggle' },
    { key: 'dither', label: 'Dither', kind: 'choice', options: [['off', 'Off'], ['soft', 'Soft'], ['strong', 'Strong']] },
    { key: 'shadows', label: 'Shadows', kind: 'toggle' },
    { key: 'weatherFx', label: 'Weather effects', kind: 'choice', options: [['full', 'Full'], ['light', 'Light']] },
    { key: 'frameCap', label: 'Frame cap', kind: 'choice', options: [[30, '30 a second'], [60, '60 a second'], [0, 'No cap']] } ] },
  { tab: 'controls', label: 'Controls', rows: [
    { key: 'driving', label: 'Driving', kind: 'choice', options: [['point', 'Point and go'], ['classic', 'Classic']], later: true },
    { key: 'holdRepeat', label: 'Hold to work along the row', kind: 'toggle' },
    { key: 'tapWalk', label: 'Tap the world to walk there', kind: 'toggle' },
    { key: 'leftHanded', label: 'Left-handed (stick right, button left)', kind: 'toggle' },
    { key: 'stickSize', label: 'Stick size', kind: 'choice', options: [['small', 'Small'], ['normal', 'Normal'], ['large', 'Large']] },
    { key: 'vibration', label: 'Controller rumble', kind: 'toggle' },
    { key: 'hints', label: 'Button hints', kind: 'toggle' },
    { key: 'rebind', label: 'Change keys and buttons', kind: 'action', later: true } ] },
  { tab: 'camera', label: 'Camera', rows: [
    { key: 'zoom', label: 'Starting zoom', kind: 'choice', options: [['near', 'Near'], ['normal', 'Normal'], ['far', 'Far']] },
    { key: 'lookAhead', label: 'Look ahead where you walk', kind: 'toggle' },
    { key: 'shake', label: 'Camera shake (lightning only)', kind: 'toggle' } ] },
  { tab: 'access', label: 'Accessibility', rows: [
    { key: 'textSize', label: 'Text size', kind: 'choice', options: [[100, '100%'], [115, '115%'], [130, '130%']] },
    { key: 'calmLightning', label: 'Calm lightning (no flash)', kind: 'toggle' },
    { key: 'ripeMarker', label: 'Ripe crops show', kind: 'choice', options: [['sparkle', 'A sparkle'], ['outline', 'A sparkle and an outline']] },
    { key: 'reduceMotion', label: 'Reduce motion', kind: 'toggle' } ] },
  { tab: 'game', label: 'Game', rows: [
    { key: 'typewriter', label: 'Talking speed', kind: 'choice', options: [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast'], ['instant', 'Instant']] },
    { key: 'dayLength', label: 'Length of a day', kind: 'choice', options: [[12, '12 minutes'], [16, '16 minutes'], [20, '20 minutes']] },
    { key: 'pauseInMenus', label: 'Pause while a menu is open', kind: 'toggle' },
    { key: 'lightningTrees', label: 'Lightning can strike fruit trees', kind: 'toggle' },
    { key: 'resumeEvery', label: 'Keep a resume point every', kind: 'choice', options: [[60, '1 minute'], [120, '2 minutes'], [300, '5 minutes']] } ] },
  { tab: 'notify', label: 'Notifications', rows: [
    { key: 'forecastWarnings', label: 'Storm and heat warnings', kind: 'toggle' },
    { key: 'coopArrivals', label: 'Friends arriving and leaving', kind: 'toggle', later: true } ] },
  { tab: 'account', label: 'Account', rows: [{ key: 'account', label: 'Sign in to keep your farms in your account', kind: 'account' }] },
];

/** Pure: the tabs and rows a player sees (hidden: rows whose reader is a later round; tabs left empty). */
export function visibleSettings(list = SETTINGS) {
  return list.map(t => ({ ...t, rows: t.rows.filter(r => !r.later) })).filter(t => t.rows.length);
}

function rowHtml(r, v) {
  const id = `lf-set-${r.key}`;
  if (r.kind === 'slider') return `<label class="lf-set-row" for="${id}"><span>${esc(r.label)}</span><input id="${id}" type="range" min="0" max="1" step="0.05" value="${+v}" data-key="${r.key}" data-kind="slider"><b class="lf-set-val">${pct(+v)}</b></label>`;
  if (r.kind === 'toggle') return `<div class="lf-set-row"><span id="${id}">${esc(r.label)}</span><button type="button" class="lf-set-tog" role="switch" aria-checked="${!!v}" aria-labelledby="${id}" data-key="${r.key}" data-kind="toggle"><i></i><b>${v ? 'On' : 'Off'}</b></button></div>`;
  if (r.kind === 'choice') return `<div class="lf-set-row"><span id="${id}">${esc(r.label)}</span><div class="lf-set-seg" role="radiogroup" aria-labelledby="${id}">${r.options.map(([val, l]) => `<button type="button" class="lf-set-opt" role="radio" aria-checked="${String(val) === String(v)}" data-key="${r.key}" data-kind="choice" data-val="${esc(String(val))}">${esc(l)}</button>`).join('')}</div></div>`;
  if (r.kind === 'account') return `<div class="lf-set-row lf-set-acct"><span>${esc(r.label)}</span><span class="lf-set-acct-slot"></span></div>`;
  return '';
}

function openSettings(ui) {
  const tabs = visibleSettings();
  const w = openWin({
    id: 'settings', title: 'Settings', size: 'side', cls: 'lf-set', menu: ui.front === 'play' ? () => ui.open('menu') : null,
    tabs: tabs.map(t => ({ id: t.tab, label: t.label })),
    render(body, tab) {
      const t = tabs.find(x => x.tab === tab) || tabs[0];
      body.innerHTML = `<div class="lf-set-list">${t.rows.map(r => rowHtml(r, ui.settings[r.key])).join('')}</div>`;
      const slot = body.querySelector('.lf-set-acct-slot');
      if (slot) import('../../../../../shared/rgs-signin.js').then(m => { if (slot.isConnected) slot.append(m.accountButton({ game: 'larkfield', gameName: 'Larkfield' })); }).catch(() => {});
    },
  });
  w.body.addEventListener('input', e => { const i = e.target.closest('[data-kind="slider"]'); if (!i) return; ui.setSetting(i.dataset.key, +i.value); i.parentElement.querySelector('.lf-set-val').textContent = pct(+i.value); });
  w.body.addEventListener('click', e => {
    const b = e.target.closest('[data-kind]'); if (!b || b.dataset.kind === 'slider') return;
    const row = SETTINGS.flatMap(t => t.rows).find(r => r.key === b.dataset.key);
    if (b.dataset.kind === 'toggle') ui.setSetting(row.key, !ui.settings[row.key]);
    if (b.dataset.kind === 'choice') { const o = row.options.find(([v]) => String(v) === b.dataset.val); ui.setSetting(row.key, o[0]); }
    w.render();
  });
  return w;
}
registerWindow('settings', openSettings);
export { fmt };
