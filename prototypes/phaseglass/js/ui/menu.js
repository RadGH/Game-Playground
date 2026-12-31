// Phaseglass windows: the ☰ menu and Settings (UI Kit windows in the game's theme). Report a bug and Send a lag
// report are the kit's own windows; What's new and Credits are the shared ones.
import { icon } from './icons.js';
import { SETTING_CHOICES } from '../save.js';
import { frameText } from '../frametime.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = {
  sound: { off: 'Off', soft: 'Soft', full: 'Full' },
  visuals: { calm: 'Calm', vivid: 'Vivid', wild: 'Wild' },
  quality: { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High' },
  fps: { 30: '30', 60: '60' },
  motion: { false: 'Off', true: 'On' },
  buzz: { false: 'Off', true: 'On' },
};
const VISUAL_NOTES = { calm: 'Slow ripples and soft colour. No trails.', vivid: 'Trails, glow and slow colour drift.', wild: 'Long swirling trails, banded light and strong colour.' };

export function openMenu(app) {
  const inPlay = app.mode === 'play', inFree = app.mode === 'free';
  const row = (act, ico, label, extra = '') => `<button type="button" class="pg-row" data-act="${act}">${icon(ico, 20)}<span>${esc(label)}</span>${extra}</button>`;
  return app.windows.open({
    id: 'menu', title: 'Menu', size: 'narrow', cls: 'pg-menu',
    render(body) {
      body.innerHTML = `<div class="pg-rows">
        ${inPlay ? row('resume', 'resume', 'Keep playing') + row('hint', 'hint', 'Show a hint') + row('restart', 'restart', 'Start over') : ''}
        ${inFree ? row('resume', 'resume', 'Back to the water') + row('restart', 'restart', 'Start over') : ''}
        ${!inFree && app.freeOpen() ? row('free', 'wave', 'Open Water') : ''}
        ${app.mode !== 'levels' ? row('levels', 'levels', 'Levels') : ''}
        ${row('settings', 'settings', 'Settings')}
        ${row('news', 'news', "What's new", `<i class="pg-dot" ${app.unread > 0 ? '' : 'hidden'}></i>`)}
        ${row('credits', 'credits', 'Credits')}
        <div class="pg-row-pair">${row('report', 'bug', 'Report a bug')}${row('lag', 'gauge', 'Send a lag report')}</div>
        ${app.mode !== 'title' ? row('title', 'home', 'Back to the title') : ''}
      </div>`;
      body.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        if (['resume', 'hint', 'restart', 'levels', 'title', 'free'].includes(act)) app.windows.find('menu')?.close();
        if (act !== 'resume') app.act(act);
      };
    },
  });
}

export function openSettings(app) {
  const kind = app.haptics?.kind || 'none', canBuzz = kind !== 'none';
  const seg = (key, values) => `<div class="pg-seg" role="group">${values.map(v => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${String(app.save.settings[key]) === String(v)}">${NAMES[key][v]}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'pg-settings',
    render(body) {
      const s = app.save.settings;
      body.innerHTML = `
        <section class="pg-set"><h3>Sound</h3>${seg('sound', SETTING_CHOICES.sound)}</section>
        <section class="pg-set"><h3>Visuals</h3>${seg('visuals', SETTING_CHOICES.visuals)}<p class="uk-dim">${VISUAL_NOTES[s.visuals]}</p></section>
        <section class="pg-set"><h3>Reduce motion</h3>${seg('motion', [false, true])}<p class="uk-dim">Nearly stops the ripples and turns trails off, at any strength.</p></section>
        <section class="pg-set"><h3>Picture quality</h3>${seg('quality', SETTING_CHOICES.quality)}<p class="uk-dim">${s.quality === 'auto' ? `Auto is using ${NAMES.quality[app.view.quality]} on this device.` : 'Lower is easier on the battery.'}</p><p class="uk-dim" data-frametime>${frameText(app.frameAvg)}</p></section>
        <section class="pg-set"><h3>Frames a second</h3>${seg('fps', SETTING_CHOICES.fps)}</section>
        ${canBuzz ? `<section class="pg-set"><h3>${kind === 'tick' ? 'Touch ticks' : 'Vibration'}</h3>${seg('buzz', [false, true])}<p class="uk-dim">${kind === 'tick' ? 'A light tick when you tap a light or a level is solved. It works on some iPhones only.' : 'A short buzz when you take or tap a light, when a target fills and when a level is solved.'}</p></section>` : ''}
        <section class="pg-set pg-set-end"><button type="button" class="uk-btn uk-ghost" data-clear>Clear progress</button></section>`;
      body.onclick = async e => {
        const b = e.target.closest('[data-set]');
        if (b) { const k = b.dataset.set, raw = b.dataset.v; app.setSetting(k, k === 'fps' ? Number(raw) : raw === 'true' ? true : raw === 'false' ? false : raw); app.windows.find('settings')?.render(); return; }
        if (e.target.closest('[data-clear]')) app.act('clear');
      };
    },
  });
}
