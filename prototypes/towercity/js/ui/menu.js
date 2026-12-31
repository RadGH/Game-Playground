// Tower City windows: the ☰ menu, Settings, Graphics (game-standards 16.4) and How to play (UI Kit windows in the game's
// theme). Report a bug and Send a lag report are the kit's own windows; What's new and Credits are the shared ones.
import { icon } from './icons.js';
import { SETTING_CHOICES, GFX_CHOICES } from '../save.js';
import { pieceIcon } from './screens.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const NAMES = {
  sound: { off: 'Off', soft: 'Soft', full: 'Full' }, quality: { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', custom: 'Custom' },
  fps: { 30: '30', 60: '60', 120: '120', 0: 'No limit' }, shake: { false: 'Off', true: 'On' }, hints: { false: 'Off', true: 'On' },
};
const QUALITY_NOTES = { low: 'A slightly softer picture, coarser shadows, fewer flying bits, the near city only. Easiest on the battery.', medium: 'Adds glow round lit windows, a film-like colour finish and smooth edges.', high: 'Soft, finer shadows and the most dust and debris. For a strong phone or a computer.' };

export function openMenu(app) {
  const play = app.mode === 'play';
  const row = (act, ico, label, extra = '') => `<button type="button" class="ll-row" data-act="${act}">${icon(ico, 20)}<span>${esc(label)}</span>${extra}</button>`;
  return app.windows.open({
    id: 'menu', title: 'Menu', size: 'narrow', cls: 'll-menu',
    render(body) {
      body.innerHTML = `<div class="ll-rows">
        ${play && !app.sim?.result ? row('resume', 'play', 'Back to the tower') + row('finish', 'flag', 'Finish here and score it') : ''}
        ${play ? row('restart', 'restart', 'Start this run again') : ''}
        ${app.mode !== 'levels' ? row('levels', 'levels', 'Levels') : ''}
        ${row('board', 'trophy', 'Leaderboards')}
        ${row('help', 'help', 'How to play')}
        ${row('settings', 'settings', 'Settings')}
        ${row('news', 'news', "What's new", `<i class="ll-dot" ${app.unread ? '' : 'hidden'}></i>`)}
        ${row('credits', 'credits', 'Credits')}
        <div class="ll-row-pair">${row('report', 'bug', 'Report a bug')}${row('lag', 'gauge', 'Send a lag report')}</div>
        ${row('account', app.user ? 'verified' : 'user', app.user ? `Signed in as ${app.user.username || app.user.name}` : 'Sign in (optional)')}
        ${app.mode !== 'title' ? row('title', 'home', 'Back to the title') : ''}
      </div>`;
      body.onclick = e => {
        const b = e.target.closest('[data-act]'); if (!b) return;
        const act = b.dataset.act;
        if (['resume', 'restart', 'levels', 'title', 'help', 'board', 'finish', 'settings'].includes(act)) app.windows.find('menu')?.close();
        if (act !== 'resume') app.act(act, { from: 'menu' });
      };
    },
  });
}

const GFX = [
  ['shadows', 'Shadows', { off: 'Off', sharp: 'Sharp', soft: 'Soft' }, 'Shadows of the tower, the crane and the street. Soft costs the most.'],
  ['glow', 'Glow', { false: 'Off', true: 'On' }, 'Lit windows, lamps and signs glow round their edges.'],
  ['grade', 'Colour grade', { false: 'Off', true: 'On' }, 'A film-like colour finish and a soft vignette.'],
  ['aa', 'Smooth edges', { false: 'Off', true: 'On' }, 'Anti-aliasing: no jagged edges on floors and the crane.'],
  ['particles', 'Dust and debris', { few: 'Few', normal: 'Normal', many: 'Many' }, 'Dust when pieces land, chips when joints break, wind streaks.'],
  ['clouds', 'Clouds', { false: 'Off', true: 'On' }, 'Clouds at every height; the tall towers climb through them.'],
  ['fog', 'Haze', { false: 'Off', true: 'On' }, 'Haze near the ground that thins as you climb.'],
  ['distance', 'City size', { near: 'Near', far: 'Far' }, 'How much of the city behind is drawn.'],
  ['scale', 'Render scale', { 0.5: '50%', 0.75: '75%', 1: '100%' }, 'Fewer pixels drawn: a softer picture, much quicker on a phone.'],
];
export function openGraphics(app) {
  return app.windows.open({
    id: 'graphics', title: 'Graphics', size: 'narrow', cls: 'll-settings',
    render(body) {
      const s = app.save.settings, now = app.graphicsNow(), q = app.view.quality, eff = { ...app.view.gfx, ...now };
      const seg = (attr, values, names, cur) => `<div class="ll-seg" role="group">${values.map(v => `<button type="button" ${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${names[v]}</button>`).join('')}</div>`;
      body.innerHTML = `
        <section class="ll-set"><h3>Preset</h3>${seg('data-preset', SETTING_CHOICES.quality, NAMES.quality, s.quality)}<p class="uk-dim">${s.quality === 'auto' ? `Auto picks for this device (now ${NAMES.quality[q]}) and steps down if frames get slow. ` : ''}${s.quality === 'custom' ? `Your switches below, on top of ${NAMES.quality[now.base]}.` : QUALITY_NOTES[q] || ''}</p></section>
        ${GFX.map(([k, label, names, note]) => `<section class="ll-set"><h3>${label}</h3>${seg(`data-g="${k}" data-v`, GFX_CHOICES[k], names, eff[k])}<p class="uk-dim">${note}</p></section>`).join('')}
        <section class="ll-set"><h3>Frame rate limit</h3>${seg('data-fps', SETTING_CHOICES.fps, NAMES.fps, s.fps)}</section>
        <section class="ll-set"><h3>Show frame time</h3>${seg('data-ft', [false, true], NAMES.shake, s.frameTime)}<p class="uk-dim">A small readout: the usual and the slow frame in milliseconds, draw calls and triangles.</p></section>`;
      body.onclick = e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.preset) app.setSetting('quality', b.dataset.preset);
        else if (b.dataset.g) { const k = b.dataset.g, raw = b.dataset.v, v = raw === 'true' ? true : raw === 'false' ? false : k === 'scale' ? Number(raw) : raw; const was = app.save.settings; app.save.settings.gfx = was.quality === 'custom' ? { ...was.gfx, base: was.gfx.base || q, [k]: v } : { base: q, [k]: v }; app.setSetting('quality', 'custom'); }
        else if (b.dataset.fps) app.setSetting('fps', Number(b.dataset.fps));
        else if (b.dataset.ft) app.setSetting('frameTime', b.dataset.ft === 'true');
        else return;
        app.windows.find('graphics')?.render();
      };
    },
  });
}

export function openSettings(app) {
  const seg = (key, values) => `<div class="ll-seg" role="group">${values.map(v => `<button type="button" data-set="${key}" data-v="${v}" aria-pressed="${String(app.save.settings[key]) === String(v)}">${NAMES[key][v]}</button>`).join('')}</div>`;
  return app.windows.open({
    id: 'settings', title: 'Settings', size: 'narrow', cls: 'll-settings',
    render(body) {
      const s = app.save.settings, q = app.view.quality;
      body.innerHTML = `
        <section class="ll-set"><h3>Sound</h3>${seg('sound', SETTING_CHOICES.sound)}</section>
        <section class="ll-set"><h3>Graphics</h3><p class="uk-dim">${NAMES.quality[s.quality]}${s.quality === 'auto' ? `: ${NAMES.quality[q]} on this device` : ''}. ${s.quality === 'custom' ? 'Your own switches.' : QUALITY_NOTES[q] || ''}</p><button type="button" class="uk-btn" data-gfx>${icon('settings', 18)} Graphics settings</button></section>
        <section class="ll-set"><h3>Camera shake</h3>${seg('shake', [false, true])}<p class="uk-dim">When a heavy piece lands, a joint breaks or the tower comes down.</p></section>
        <section class="ll-set"><h3>Button hints</h3>${seg('hints', [false, true])}<p class="uk-dim">The key or controller button on each button.</p></section>
        <section class="ll-set" data-lbset></section>`;
      app.lbui?.mountSettings(body.querySelector('[data-lbset]'));        // the leaderboard: join / leave, name, remove my scores (Leaderboard Kit)
      body.onclick = e => {
        if (e.target.closest('[data-gfx]')) { openGraphics(app); return; }
        const b = e.target.closest('[data-set]'); if (!b) return;
        const k = b.dataset.set, raw = b.dataset.v; app.setSetting(k, raw === 'true' ? true : raw === 'false' ? false : raw);
        app.windows.find('settings')?.render();
      };
    },
  });
}

/** How to play: the controls for the device in hand, then what the city rewards (from the data, with numbers). */
export function openHelp(app) {
  const d = app.screens.dev, touch = d === 'touch', pad = d === 'pad', D = app.data;
  const line = (ico, head, text) => `<li>${icon(ico, 22)}<div><b>${head}</b><span>${text}</span></div></li>`;
  const pct = m => `${m > 1 ? '+' : '−'}${Math.round(Math.abs(m - 1) * 100)}%`;
  return app.windows.open({
    id: 'help', title: 'How to play', size: 'wide', cls: 'll-help',
    render(body) {
      body.innerHTML = `<ul class="ll-helplist">
        ${line('crane', 'Move the crane', `${touch ? 'Drag sideways on the picture and the trolley follows your finger, or hold the arrows at the sides.' : pad ? 'The left stick or the d-pad drives the trolley along the crane arm.' : 'Hold A or D (or the arrow keys) to drive the trolley along the crane arm, or drag sideways with the mouse.'} It reaches the whole plot every time. The hook swings under it: a quick start or stop swings it harder, and it settles back after a few swings. The faint line under the trolley marks the middle of the swing.`)}
        ${line('drop', 'Drop', touch ? 'Tap the picture (or Drop) to let go of the piece. It falls straight down, carrying a little of the swing: let go at the end of a swing for a precise drop.' : pad ? 'Press A to let go of the piece. Let go at the end of a swing for a precise drop.' : 'Press Space (or click the picture) to let go of the piece. Let go at the end of a swing for a precise drop.')}
        ${line('levels', 'Build wide, then tall', 'A wide base stands up to the wind far better: pieces behind others on the same storey are sheltered from it, and the tower gets stiffer with every column. A tower one or two pieces wide sways and tips long before the pieces run out.')}
        ${line('turn', 'Turn', `${touch ? 'Turn' : pad ? 'X' : 'Q'} turns the piece on the hook a quarter turn.`)}
        ${line('tilt', 'Keep it level', 'A piece that has just landed slides on a slope. Watch the tilt and the balance: past the edge of the footing the tower tips.')}
        ${line('wind', 'Wind', 'It grows with height and comes in gusts. The tower sways; dampers calm it, cores and trusses stiffen it.')}
        ${line('stress', 'Stress', `${touch ? 'Stress' : pad ? 'Y' : 'X'} shows how hard every joint works. ${touch ? 'Tap' : 'Click'} a part for its numbers.`)}
        ${line('up', 'Look round', touch ? 'Drag up or down to look at the lower floors; Back to the top returns. Pinch to zoom in or out.' : pad ? 'The right stick looks down; RB comes back.' : 'Scroll, or the Up and Down keys, to look down; T comes back. Ctrl + scroll (or + and -) zooms.')}
        ${line('flag', 'Finish', 'Score the tower when you like (☰ → Finish). A tower that comes down scores what is left standing.')}
      </ul>
      <h3 class="ll-h3">Neighbours</h3>
      <ul class="ll-rules">${Object.values(D.upgrades).map(u => `<li><b>${esc(u.name)}</b><span>${esc(u.who.map(w => ({ home: 'Homes', office: 'Offices', shop: 'Shops' }[w])).join(' and '))} ${esc(u.text)}: ${[u.pop ? `people ${pct(u.pop)}` : '', u.jobs ? `jobs ${pct(u.jobs)}` : '', u.beauty ? `beauty ${u.beauty > 0 ? '+' : ''}${u.beauty}` : ''].filter(Boolean).join(', ')}</span></li>`).join('')}</ul>
      <h3 class="ll-h3">Merges</h3>
      <ul class="ll-rules">${Object.values(D.merges).map(m => `<li><b>${esc(m.name)}</b><span>${esc(m.text)}: ${[m.pop ? `people ${pct(m.pop)}` : '', m.jobs ? `jobs ${pct(m.jobs)}` : '', m.beauty ? `beauty +${m.beauty}` : ''].filter(Boolean).join(', ')}; joints between them ${m.strength} times as strong.</span></li>`).join('')}</ul>
      <h3 class="ll-h3">Pieces</h3>
      <ul class="ll-pieces">${Object.entries(D.kinds).map(([k, p]) => `<li>${pieceIcon(D, k, 0, 10)}<div><b>${esc(p.name)}</b><span>${esc(p.blurb)} ${p.mass * p.cells.length} t.</span></div></li>`).join('')}</ul>`;
    },
  });
}
