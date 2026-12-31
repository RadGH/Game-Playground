// The Long Road: start-up, the frame loop, and the journey itself: walk, stop, choose, roll, live with it. Rules: js/rules.js and js/story;
// the picture: js/stage.js and js/render; the screens: js/ui.
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { ask } from '../../../shared/dialog.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createWindows, SHARED_DIALOGS } from '../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { openLagReport } from '../../../uikit/js/lagreport.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { makeData, newJourney, roll, react, apply, travel, here, member } from './rules.js';
import { buildEvent, ENDINGS } from './story/events.js';
import { banter, MOODS } from './story/banter.js';
import { createView, PRESETS } from './render/view.js';
import { createStage, STOP_X } from './stage.js';
import { createUi } from './ui/ui.js';
import { openMenu, openSettings, openHelp } from './ui/menu.js';
import { createAudio } from './audio.js';
import { createSaves } from './save.js';

const app = { mode: 'boot', S: null, unread: 0, fast: false, run: 0, quality: 'high', skipping: false }; window.gameEye = { app, state: () => ({ mode: app.mode, stop: app.S?.stop, route: app.S?.route, flags: app.S?.flags, food: app.S?.food, party: app.S?.party, panel: app.ui?.panelOpen(), at: app.at, end: app.S?.flags.end }) };
const LEG = [['morning', 'ambience.forest'], ['noon', 'ambience.wind'], ['dusk', 'ambience.wind'], ['night', 'ambience.night'], ['mist', 'ambience.mountain'], ['storm', 'ambience.rain.heavy']], ROADS = ['The green road', 'The autumn woods', 'The long moor', 'Before dark', 'The gorge', 'Under the mountain'];
boot().catch(e => { console.error(e); const t = document.getElementById('boot-text'); if (t) t.textContent = 'The Long Road could not start on this browser.'; });

async function boot() {
  stopPageZoom(); applyTheme({ bg: '#14131a', shade: 'rgba(8,7,12,.7)', panel: '#232029', panel2: '#302b38', line: '#4b4354', ink: '#f7f0e0', dim: '#b9afbd', accent: '#f2b233', accentInk: '#241602', good: '#8bd48a', bad: '#ff8a72', focus: '#8fd3ff', radius: '14px', font: "'Alegreya Sans', system-ui, sans-serif", head: "'Alegreya SC', Georgia, serif" });
  const D = app.D = makeData(await fetch(new URL('../data/people.json', import.meta.url)).then(r => r.json())); await Promise.race([document.fonts.load('700 20px "Alegreya SC"'), new Promise(r => setTimeout(r, 1500))]).catch(() => {});
  const saves = app.saves = createSaves(); app.settings = saves.settings(); const canvas = document.getElementById('view'), V = app.view = createView(canvas), audio = app.audio = createAudio(app), G = app.stage = createStage(V, audio), windows = app.windows = createWindows({ closeIcon: '×' }), lag = app.lag = createLagMeter(app, { renderer: null }); let pad = false; app.padding = () => pad; const ui = app.ui = createUi(app); V.onThunder = () => audio.play('thunder', { gain: 0.35 });
  const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'longroad' }), credits = createCredits({ game: 'longroad', made: 'The Long Road by Radley Sustaire, built with Claude. Every person, creature, mountain and icon is painted in code; sound and music from the Sound Lab.' }), reporter = createReporter({ game: 'longroad', context: () => ({ state: window.gameEye.state(), settings: app.settings, quality: app.quality, lag: lag.summary() }) }); news.onUnread(n => { app.unread = n; ui.dots(n); });
  app.overlay = () => windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  const coarse = matchMedia('(pointer: coarse)').matches; app.applySettings = () => { const s = app.settings; app.quality = s.quality === 'auto' ? app.auto || (coarse ? 'medium' : 'high') : s.quality; const p = PRESETS[app.quality]; V.setGraphics({ base: app.quality, clouds: s.clouds && p.clouds, light: s.light && p.light, front: s.front && p.front }); V.shakeOn = s.shake; audio.setVolume(); if (!s.frameTime) ui.ft(''); }; app.setSetting = (k, v) => { app.settings[k] = v; if (k === 'quality') { app.auto = null; if (v !== 'low') Object.assign(app.settings, { clouds: true, light: true, front: true }); } saves.writeSettings(app.settings); app.applySettings(); };
  // the interface keeps its own clock (a die still rolls while the stage walks fast)
  const tweens = []; app.tween = (s, fn) => new Promise(ok => tweens.push({ t: 0, s, fn, ok })); const live = run => { if (run !== app.run) throw new Error('stale'); };

  // ---- the journey
  app.start = async (S, resumed) => { const run = ++app.run; app.S = S; ui.reset(); ui.noScreen(); app.mode = 'play'; document.body.dataset.mode = 'play'; app.fast = false; ui.fastBtn(false); G.speed = 1; G.reset(S, D); V.setSky(LEG[S.stop][0], 0); V.fade = 1; V.fadeTo = 0; ui.hud(); saves.write(S);
    try { while (S.stop < S.route.length && here(S).length) await stop(S, run, resumed && S.stop === 0 ? false : resumed); live(run); await ending(S, run); } catch (e) { if (e.message !== 'stale') { console.error(e); throw e; } } };
  const sleep = async (s, run) => { await G.wait(s); live(run); }, tellGone = (S, out) => { for (const f of out) if (f.k === 'dead' || f.k === 'left') { G.gone(f.id, f.k); if (f.k === 'dead') audio.play('bell.toll', { gain: 0.7 }); } };
  async function stop(S, run) {
    const i = S.stop, id = S.route[i]; app.at = 'road'; V.setSky(LEG[i][0], i ? 9 : 0.1); audio.bed(LEG[i][1]); audio.mood(id === 'camp' ? 'night' : i >= 4 ? 'dungeon' : 'explore'); G.tidy(); if (i >= 4) V.giants = [{ x: 22.5 }, { x: 25.4 }]; ui.sign?.(ROADS[i]); G.speed = app.fast ? 3 : 1;
    if (i) { const r = travel(S, D); tellGone(S, r.out); ui.hud(); if (r.hungry) app.note('The food sacks are empty. Everyone feels it.'); if (!here(S).length) return; }
    const said = app.said ||= new Set(); let walking = true; const walk = G.travelTo(i).then(() => { walking = false; }); (async () => { await G.wait(2.6); for (let n = 0; n < 3 && walking && run === app.run; n++) { const b = banter(S, D, said); if (b) ui.say(b.id, b.text); await G.wait(5.4); } })().catch(() => {}); await walk; live(run); ui.clearSay(); app.at = id; G.speed = 1;
    if (id === 'dragon') { app.skipping = false; ui.skipBtn(true); document.body.classList.add('lr-film'); let done = false; const film = G.breaking().then(() => { done = true; }, () => {}); while (!done && !app.skipping) await new Promise(r => setTimeout(r, 60)); void film; ui.skipBtn(false); document.body.classList.remove('lr-film'); live(run); if (!done) { G.token++; for (const j of G.jobs) j.no(new Error('stale')); G.jobs = []; G.broken(); for (const a of G.people.values()) { a.base = 'idle'; } } for (const a of G.people.values()) G.act(a.id, ['grukka', 'hob'].includes(a.id) ? 'guard' : 'idle'); audio.mood('boss'); }
    let evId = id, note = null, built = null; S.flags.seen = []; if (id !== 'dragon') { G.gather(id); await G.settle(); live(run); }
    while (evId) {
      const e = buildEvent(evId, S, D); let enterNote = ''; if (e.enter && built !== evId) { const out = apply(S, D, e.enter); tellGone(S, out); ui.hud(); enterNote = out.length && !note ? '' : ''; if (!here(S).length) return; } const fresh = built !== evId; built = evId; void enterNote;
      if (fresh && e.cast) G.gather('camp', e.cast), await G.settle(), live(run); if (fresh) { const l = e.lines.filter(q => q[0]); if (l[0]) { ui.say(l[0][0], l[0][1], 5); G.act(l[0][0], 'talk', 3); } if (l[1]) setTimeout(() => { if (run === app.run && ui.panelOpen()) ui.say(l[1][0], l[1][1], 5); }, 2600); if (evId === 'dragon') audio.play('dragon.roar', { gain: 0.3 }); }
      const pick = await ui.choose(e, note); live(run); if (!pick) return; note = null; const { o, who } = pick; ui.clearSay();
      if (o.cost) apply(S, D, Object.entries(o.cost).map(([k, n]) => [k, -n])); const moods = react(S, D, o.tags); (S.flags.seen ||= []).push(o.id); let r = { ok: true };
      if (o.skill) { r = roll(S, D, who, o); G.act(who, { might: 'guard', stealth: 'sneak', insight: 'look', charm: 'talk', survival: 'kneel', craft: 'work', lore: 'cast' }[o.skill], 3.5); if (!['camp', 'night'].includes(evId) && G.actor(who)) { G.actor(who).tx = STOP_X(i) + (id === 'dragon' ? -1.9 : -0.7); G.actor(who).face = 1; } await ui.roll(o, who, r); live(run); if (o.skill === 'might' && evId !== 'ruin') G.act(who, 'strike', 0.8); } else if (o.talent && G.actor(o.talent)) { if (id !== 'camp') G.actor(o.talent).tx = STOP_X(i) - 0.7; G.act(o.talent, { nose: 'look', lock: 'work', calm: 'kneel', stone: 'cheer', heal: 'kneel', fix: 'work' }[D.byId[o.talent].talent.id] || 'talk', 3); }
      const out = r.ok ? o.ok : o.bad, w = who || o.talent, put = t => t.replaceAll('{who}', w ? D.byId[w].short : ''), fx = apply(S, D, (out.fx || []).map(f => f.map(q => (typeof q === 'string' ? put(q) : q))), w); ui.hud(); G.egg = !!S.flags.egg;
      if (out.cue) { ui.hidePanel(); await G.cue(out.cue, who); live(run); } for (const f of fx) if (f.k === 'hp' && f.n < 0) { G.act(f.id, 'hurt', 2); audio.play('melee.hit', { gain: 0.5 }); } tellGone(S, fx);
      moods.slice(0, 2).forEach((m, k) => setTimeout(() => { const t = (m.n > 0 ? MOODS.up : MOODS.down)[m.tag]; if (run === app.run && t && !member(S, m.id).gone) ui.say(m.id, t, 3.2); G.mood(m.id, m.n); }, k * 900));
      if (out.stay) { note = put(out.text) + (fx.length ? ` (${fx.map(f => f.text).join(', ')})` : ''); evId = here(S).length ? evId : null; } else { await ui.result(put(out.text), fx, moods, e.title); live(run); if (out.next) S.flags.seen = []; evId = here(S).length ? out.next || null : null; }
      if (out.end) break;
    }
    ui.hidePanel(); ui.clearSay(); S.flags.seen = []; S.stop++; if (S.stop < S.route.length && here(S).length) saves.write(S); void sleep;
  }
  async function ending(S, run) { if (!here(S).length) S.flags.end = 'lost'; const end = S.flags.end; app.at = 'end'; saves.clear(); audio.mood('explore'); audio.bed(end === 'fire' ? 'ambience.fire' : 'ambience.wind'); if (end !== 'lost') await G.finale(end); live(run); audio.sting(end === 'lost' || end === 'fire' ? 'defeat' : 'victory'); V.barsTo = 0; app.mode = 'end'; document.body.dataset.mode = 'end'; ui.hud(); ui.ending(S, ENDINGS[end]); }
  let noteEl = 0; app.note = t => { clearTimeout(noteEl); let e = document.querySelector('.lr-toast'); if (!e) { e = document.createElement('div'); e.className = 'lr-toast'; e.setAttribute('role', 'status'); ui.root.append(e); } e.textContent = t; e.classList.add('on'); noteEl = setTimeout(() => e.classList.remove('on'), 3600); }; ui.sign = t => app.note(t);

  // ---- the title: the caravan walks by itself behind it
  app.title = () => { app.run++; ui.reset(); app.mode = 'title'; document.body.dataset.mode = 'title'; ui.hud(); const ids = D.people.map(p => p.id).sort(() => Math.random() - 0.5).slice(0, 4), S = newJourney(D, ids, 7); G.reset(S, D); G.props = {}; G.npcs.clear(); G.wolves = []; V.gap = null; G.x = 14; for (const a of G.people.values()) a.x += 10; G.walking = true; G.tx = 1e5; V.setSky('peace', 0); V.cam.x = G.x + 2; V.cam.zoom = V.cam.tz = 0.9; V.fade = 0; app.S = null; ui.title(saves.journey(D)); audio.mood('menu'); audio.bed('ambience.wind'); };
  app.act = async (n, d = {}) => { audio.unlock(); switch (n) {
    case 'menu': return windows.count() ? windows.closeAll() : openMenu(app); case 'settings': return openSettings(app); case 'help': return openHelp(app); case 'news': return news.open(); case 'credits': return credits.open(); case 'report': return openReport({ reporter, open: windows.open }); case 'lag': return openLagReport({ reporter, lag, open: windows.open, renderer: null, settings: { ...app.settings, now: app.quality, canvas: `${canvas.width}x${canvas.height}` }, frameCap: app.settings.fps, extra: () => ({ tiles: V.tiles.size, bits: V.bits.length }) });
    case 'title': return app.title(); case 'person': return ui.person(d.id); case 'skip': app.skipping = true; return; case 'fast': app.fast = !app.fast; ui.fastBtn(app.fast); G.speed = app.fast && app.at === 'road' ? 3 : 1; return;
    case 'continue': { const S = saves.journey(D); if (S) app.start(S, true); return; } case 'again': case 'new': { if (saves.journey(D) && !(await ask({ title: 'Start a new journey?', text: 'The one you are on will be left behind.', ok: 'New journey', cancel: 'Keep it' }))) return; const ids = await ui.pick(); if (!ids) return app.title(); app.said = new Set(); app.start(newJourney(D, ids, d.seed ?? (Math.random() * 4294967296) >>> 0)); return; } default: } };
  ui.root.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (!b) return; audio.unlock(); audio.play('ui.click', { gain: 0.5 }); app.act(b.dataset.act, { id: b.dataset.id }); }); addEventListener('pointerdown', () => { pad = false; audio.unlock(); }, true);
  addEventListener('keydown', e => { pad = false; if (app.overlay()) return; if (e.key === 'Escape') { e.preventDefault(); app.act('menu'); return; } if (app.mode !== 'play' || e.repeat) return; if (/^[1-9]$/.test(e.key)) ui.pressKey(e.key); else if (e.key === ' ' && !ui.panelOpen()) { e.preventDefault(); app.act(document.body.classList.contains('lr-film') ? 'skip' : 'fast'); } else if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') document.querySelector('.lr-panel .lr-go')?.click(); });
  addEventListener('gamepadconnected', () => { pad = true; }); createPadNav({ layers: `${SHARED_LAYERS}, .uk-win, .lr-screen:not([hidden]), .lr-panel:not([hidden])`, busy: () => false, back: () => { const w = windows.top(); if (w) { w.close(); return true; } app.act('menu'); return true; } });
  document.addEventListener('visibilitychange', () => audio.away(document.hidden)); let rz = 0; addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { V.resize(); ui.fit(); }); });

  // ---- frames
  let last = performance.now(), slow = 0, ftAt = 0; const recent = []; function frame(now) { requestAnimationFrame(frame); const cap = app.mode === 'title' ? 30 : app.settings.fps || 1000; if (now - last < 1000 / cap - 3) { lag.skip(); return; } const raw = now - last, dt = Math.min(0.08, Math.max(0.001, raw / 1000)) * (app.rate || 1); last = now; lag.begin(now); const pause = windows.count() > 0 && app.mode === 'play';
    for (const t of tweens.slice()) { t.t += dt; t.fn(Math.min(1, t.t / t.s)); if (t.t >= t.s) { tweens.splice(tweens.indexOf(t), 1); t.ok(); } } if (!pause) { V.update(dt * (app.fast && app.at === 'road' ? 1.6 : 1)); G.update(dt); if (app.mode === 'title') { V.cam.tx = G.x + 2; if (G.x > 236) app.title(); } ui.frame(dt); } lag.mid?.(); const a = performance.now(); V.draw(G); const cost = performance.now() - a; lag.end?.();
    if (!document.hidden && app.settings.quality === 'auto') { slow = cost > 24 || raw > 45 ? slow + dt : Math.max(0, slow - dt * 2); if (slow > 5 && app.quality !== 'low') { slow = 0; app.auto = app.quality === 'high' ? 'medium' : 'low'; app.applySettings(); } } if (app.settings.frameTime) { recent.push(cost); if (recent.length > 60) recent.shift(); if (now - ftAt > 500) { ftAt = now; const s = [...recent].sort((x, y) => x - y); ui.ft(`${s[30 % s.length].toFixed(1)} ms, slow ${s[s.length - 1].toFixed(1)} ms`); } } }
  app.applySettings(); app.title(); V.update(0.01); V.warm(); document.getElementById('boot').remove(); requestAnimationFrame(frame);
}
