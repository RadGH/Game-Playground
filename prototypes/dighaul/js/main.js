// Dig and Haul: start-up, the frame loop and the game round the simulation: the title, driving and building input,
// what happened this step turned into pictures, sound and words, the windows, saving. Rules live in js/sim (pure,
// fixed-step), the picture in js/render, screens in js/ui. Plan: docs/PLAN.md.
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { ask, tell } from '../../../shared/dialog.js';
import { fmt } from '../../../shared/format.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createWindows, SHARED_DIALOGS } from '../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { openLagReport } from '../../../uikit/js/lagreport.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { createSim, DT } from './sim/sim.js';
import { W, H, G, HEADS, HEAD_NAME, buildDefs, depthM } from './sim/defs.js';
import { createView } from './render/view.js';
import { createHud } from './ui/hud.js';
import { openMenu, openSettings, openGraphics, openHelp } from './ui/menu.js';
import { openHq, openMap, hqSig } from './ui/hqui.js';
import { nextGoal } from './ui/goals.js';
import { icon } from './ui/icons.js';
import { openBoard, boardScore, keepBest, betterRun, wasOnBoard } from './ui/board.js';
import { createLeaderboard } from '../../../leaderboardkit/js/kit.js';
import { attachUi } from '../../../leaderboardkit/js/ui.js';
import { createInput } from './input.js';
import { createAudio } from './audio/audio.js';
import { createSaves, createSaveWarning, exportText, importText, describeGame, DAMAGED_TEXT, DAMAGED_NO_COPY_TEXT, SAVE_FAILED_TEXT } from './save.js';
import { strokeDir, startsOnSame } from './ui/stroke.js';

const BUILD = 'r1';
const THEME = { bg: '#11131a', shade: 'rgba(8, 9, 14, .68)', panel: '#1f2430', panel2: '#2a303d', line: '#3d4658', ink: '#f1f4f8', dim: '#a9b3c2', accent: '#f2b233', accentInk: '#1d1400',
  good: '#7de69a', bad: '#ff7a62', focus: '#8fd3ff', radius: '14px', font: "'Barlow', system-ui, sans-serif", head: "'Barlow Condensed', 'Barlow', system-ui, sans-serif" };
const coarse = matchMedia('(pointer: coarse)').matches;
const app = { mode: 'boot', build: { on: false, tool: null, dir: 1, dir4: 3, hand: false, lay: false }, laySig: '', cursor: -1, unread: 0, sim: null, frames: [], banners: [], stroke: null };
window.gameEye = { app, state: () => eyeState() };

boot().catch(err => { console.error(err); const t = document.getElementById('boot-text'); if (t) t.textContent = 'Dig and Haul could not start on this browser.'; });

async function boot() {
  stopPageZoom(); applyTheme(THEME);
  const say = t => { const el = document.getElementById('boot-text'); if (el) el.textContent = t; };
  const get = name => fetch(new URL(`../data/${name}`, import.meta.url)).then(r => r.json());
  const [materials, pieces, upgrades] = await Promise.all([get('materials.json'), get('pieces.json'), get('upgrades.json')]);
  const data = app.data = { materials, pieces, upgrades };
  const T = app.tuning = await loadTuning(new URL('../data/tuning.json', import.meta.url), { game: 'dighaul' });
  const spec = await get('tuning.json');
  /** Played with changed tuning numbers (the ` panel)? Then runs stay on this device. */
  app.tuned = () => Object.entries(spec).some(([k, e]) => !k.startsWith('_') && typeof e?.value === 'number' && T[k] !== e.value);
  // the leaderboards (Leaderboard Kit, 12-28): nothing goes up until the player joins (the corner prompt after the first
  // HQ stage, the board's Join, or Settings)
  app.lb = createLeaderboard({ game: 'dighaul', gameName: 'Dig and Haul', legacy: wasOnBoard, better: betterRun });
  app.D = buildDefs(data);
  app.saves = createSaves(); app.settings = app.saves.settings();
  app.persist = () => app.saves.writeSettings(app.settings);
  app.describe = g => describeGame(g, n => app.D.hq[Math.max(1, Math.min(app.D.hq.length, n)) - 1].name);

  say('Painting the rock');
  await new Promise(r => setTimeout(r, 30));
  const canvas = document.getElementById('view');
  let hud = null;
  const view = app.view = createView(canvas, { D: app.D, reserve: () => hud?.reserve() || { top: 0, bottom: 0 } });
  const lag = app.lag = createLagMeter(app, { renderer: null });
  const audio = app.audio = createAudio(app);
  const windows = app.windows = createWindows({ closeIcon: '×' });
  // a toast never sits over an open window (lessons rule 15): it waits and shows once the window is closed
  const rawToast = createToasts(), waiting = [];
  const toast = app.toast = (text, kind = '', ms) => { if (app.overlay && app.overlay()) { if (!waiting.some(w => w[0] === text)) waiting.push([text, kind, ms]); if (waiting.length > 4) waiting.shift(); } else rawToast(text, kind, ms); };
  const flushToasts = () => { if (waiting.length && !app.overlay()) { const w = waiting.shift(); rawToast(w[0], w[1], w[2]); } };
  app.lbui = attachUi(app.lb, { windows, icon, toast: (t, k) => toast(t, k), host: document.getElementById('ui'), place: 'top-right', tick: () => audio.tick(),
    // (in play the card sits just under the top bar, never over the credits or ☰)
    canShow: () => { if (app.overlay() || document.querySelector('.dh-banner')) return false; document.documentElement.style.setProperty('--lb-prompt-top', `${Math.round((hud?.reserve().top || 0) + 10)}px`); return true; }, hint: () => (hud?.dev === 'pad' ? 'Controller: join any time from ☰ → Settings.' : '') });
  // (2026-12-28, owner: a signed-in player on a new browser never saw the join card) offered on the title too
  app.lbui.offer({ calm: () => app.mode === 'title' });
  const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'dighaul' });
  const credits = createCredits({ game: 'dighaul', made: 'Dig and Haul by Radley Sustaire, built with Claude. Every rock, lump, machine and building is painted in code; sound from the Sound Lab.' });
  const reporter = createReporter({ game: 'dighaul', context: () => ({ build: BUILD, mode: app.mode, state: eyeState(), settings: app.settings, quality: view.quality, lag: lag.summary() }) });
  app.overlay = () => windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  const uiRoot = document.getElementById('ui');
  const syncOverlay = () => { const on = app.overlay(); uiRoot.toggleAttribute('inert', on); if (on) uiRoot.setAttribute('aria-hidden', 'true'); else uiRoot.removeAttribute('aria-hidden'); document.body.classList.toggle('dh-under', on); };
  windows.onChange(syncOverlay); new MutationObserver(syncOverlay).observe(document.body, { childList: true });

  // ---- the claim: the saved one, or a fresh one behind the title
  const startSim = (save, seed = null) => { const sim = app.sim = createSim({ data, tuning: T, seed: seed ?? (Math.random() * 4294967296) >>> 0, save }); view.setSim(sim); app.build.on = false; app.build.tool = null; view.ghost = null; app.dirty = false; app.laySig = ''; return sim; };
  // (a trial run on a spare copy: a damaged save must never stop the game starting)
  const saved = app.saves.loadGame(g => { const sim = createSim({ data, tuning: T, save: structuredClone(g) }); sim.step(); sim.serialize(); nextGoal(sim); app.describe(g); });
  startSim(saved.game);
  hud = app.hud = createHud(app);
  const input = app.input = createInput({ canvas, app });
  app.onDevice = d => { hud.setDevice(d); if (windows.find('help')) windows.find('help').render(); };
  news.onUnread(n => { app.unread = n; hud.newsDot(n); });

  // ---- settings
  const autoQuality = () => app.autoQuality || (coarse || Math.min(innerWidth, innerHeight) < 600 ? 'medium' : 'high');
  const startQuality = () => { const q = app.settings.quality; return q === 'auto' ? autoQuality() : q === 'custom' ? app.settings.gfx.base || autoQuality() : q; };
  app.graphicsNow = () => (app.settings.quality === 'custom' ? { ...app.settings.gfx, base: startQuality() } : { base: startQuality() });
  let gfxSig = '';
  const applySettings = () => { const s = app.settings, g = app.graphicsNow(), sig = JSON.stringify(g); if (sig !== gfxSig) { gfxSig = sig; view.setGraphics(g); } hud.frameTime(!!s.frameTime); view.shakeOn = !!s.shake; document.body.classList.toggle('dh-nohints', !s.hints); audio.setVolume(); };
  app.setSetting = (k, v) => { app.settings[k] = v; if (k === 'quality') app.autoQuality = null; if (k === 'sound' && v !== 'off') audio.unlock(); applySettings(); app.persist(); };
  applySettings();
  if (app.settings.zoom) view.cam.zoom = app.settings.zoom; else view.fit();
  app.zoomed = () => { app.settings.zoom = Math.round(view.cam.zoom); clearTimeout(app.zoomT); app.zoomT = setTimeout(app.persist, 800); };

  // ---- saving
  const warnSave = createSaveWarning();
  const saveGame = () => { if (!app.sim) return false; const g = app.sim.serialize(); g.at = Date.now(); const ok = app.saves.writeGame(g); app.dirty = !ok; if (warnSave(ok, !document.hidden)) toast(SAVE_FAILED_TEXT, 'bad', 9000); return ok; };
  app.saveGame = saveGame;
  /** Said once on this device (a first-time hint), then never again. */
  const once = (key, text, kind = '', ms = 6000) => { if (app.settings.told[key]) return; app.settings.told[key] = 1; app.persist(); toast(text, kind, ms); };
  const banner = (head, text) => { app.banners.push({ head, text }); };
  function showBanner() {
    if (!app.banners.length || app.overlay() || document.querySelector('.dh-banner')) return;
    const b = app.banners.shift(), el = document.createElement('div'); el.className = 'dh-banner'; el.innerHTML = '<b></b><span></span>'; el.firstChild.textContent = b.head; el.lastChild.textContent = b.text;
    document.body.append(el); setTimeout(() => el.classList.add('out'), 4400); setTimeout(() => el.remove(), 5200);
  }

  // ---- what happened in a step: the picture, the sound, the words
  let layerSeen = 0;
  // ---- the leaderboards: a run goes up when HQ rises a stage and when the machine first reaches a deeper layer
  let deepLayer = -1;
  function boardRun(board, kind) {
    const S = app.sim.S, sc = boardScore(S, kind); keepBest(board, sc);
    if (app.tuned()) return;
    app.lb.submit(board, { score: sc, version: BUILD }).then(r => { if (r.refused) console.warn('leaderboard:', r.message); }).catch(() => {});
  }
  function deepNews() {
    const S = app.sim.S, li = S.stats.deepest ? app.D.layerAt(S.stats.deepest + G - 1) : 0;
    if (deepLayer < 0) { deepLayer = li; return; }
    if (li > deepLayer) { deepLayer = li; boardRun('deepest', 'deep'); }
  }
  function onEvents(evs) {
    if (!evs.length) return;
    view.events(evs); audio.events(evs, app.D);
    const D = app.D, K = app.sim.K, S = app.sim.S, dev = hud.dev, bkey = dev === 'touch' ? 'Build' : dev === 'pad' ? 'Y' : 'B';
    for (const e of evs) switch (e.type) {
      case 'dug': case 'placed': case 'removed': case 'wreck': case 'blast': case 'upgraded': case 'hq': case 'deliver': app.dirty = true; break;
      default: break;
    }
    for (const e of evs) switch (e.type) {
      case 'dug': if (e.ore && e.by === 'drill') once('lumps', `Ore drops as lumps. They are worth nothing here: build a line to HQ (${bkey}).`, '', 7000); if (D.rocks[e.rock].rubble && !D.rocks[e.rock].flows && e.by === 'drill') once('rubble', `${D.rocks[e.rock].name} drops rubble. It pays ${fmt(K.price(D.lumpId.rubble))} a lump and takes up room on a line: dig round it when you can.`, '', 8000); break;
      case 'needcutter': toast(`${D.rocks[e.rock].name}: only the Cutter head cuts it.${e.have ? ' Swap heads.' : ' It is an upgrade at HQ.'}`, 'bad', 4200); break;
      case 'slowhead': once('slowhead', `Slow going: ${D.rocks[e.rock].name.toLowerCase()} wants the ${HEAD_NAME[HEADS[e.want]]} head${K.headOwned(e.want) ? `. Swap heads (${dev === 'touch' ? 'the head button' : dev === 'pad' ? 'X' : 'Q'}).` : ', an upgrade at HQ.'}`, '', 7000); break;
      case 'nosignal': toast('No signal past here. Build a relay to go on.', 'bad', 3200); break;
      case 'noclimb': once('noclimb', 'It cannot climb bare rock. Put up ladders, or hop: up, then sideways, takes it up one step.', '', 7000); break;
      case 'laypoor': toast(`Out of credits: ${D.piece[e.key].name.toLowerCase()} not laid (${fmt(e.cost)} credits a tile).`, 'bad', 2600); break;
      case 'stranded': toast('The machine has lost the signal. Winch it home from the button under the top bar.', 'bad', 6000); break;
      case 'bedrock': once('bedrock', 'Bedrock. Nothing drills it.', '', 3000); break;
      case 'toohot': toast('Too hot to drill. Back away from the hot rock until the machine cools.', 'bad', 4000); break;
      case 'overheat': once('overheat', 'Overheated. The drill stops and the machine crawls until it cools. Cooling is an upgrade.', 'bad', 7000); break;
      case 'gravelfall': once('gravel', 'Loose gravel falls when the tile under it is opened, and comes down as rubble. Tap a tile to see what it is before you dig under it.', 'bad', 9000); break;
      case 'sunk': once('sunk', 'A lump sank into the wet clay and is lost. Dig the clay floor out and lay platforms, or a belt or chute, before the ore drops.', 'bad', 9000); break;
      case 'burning': once('burning', 'That belt is beside hot rock and will burn out. Chutes, platforms and tubes do not burn.', 'bad', 8000); break;
      case 'burnt': toast('A belt has burnt out beside hot rock.', 'bad', 4000); break;
      case 'tooheavy': once('tooheavy', 'That lump is too heavy for the lift. Heavy buckets are an upgrade; tubes carry anything.', 'bad', 8000); break;
      case 'newlump': { const L = D.lumps[e.k]; if (L.key !== 'rubble') toast(`First ${L.name.toLowerCase()} home: ${fmt(K.price(e.k))} credits a lump.`, 'good', 3600); break; }
      case 'deliver': if (S.stats.delivered === 1) once('firsthome', 'The first lump is home. Keep the line fed: every lump pays.', 'good', 6000); break;
      case 'upgraded': { const l = D.line[e.key]; toast(`${l.name}: ${l.text.replace(/\{[vn]\}/g, fmt(K.shown(e.key), { decimals: 1 }))}`, 'good', 4200); break; }
      case 'newhead': once('heads', `A new drill head. ${dev === 'touch' ? 'The head button' : dev === 'pad' ? 'X' : 'Q'} swaps heads.`, 'good', 6000); break;
      case 'hq': { const st = D.hq[e.level - 1]; banner(st.name, e.done ? 'HQ is complete. The deep is yours.' : st.text); boardRun(`stage-${e.level}`, 'stage'); boardRun('deepest', 'deep'); break; }
      case 'wreck': once('wreck', 'The blast wrecked a piece of the rig. Nothing comes back for it.', 'bad', 5000); break;
      case 'recall': toast(e.fee ? `Winched home for ${fmt(e.fee)} credits.` : 'Winched home.', '', 3000); break;
      default: break;
    }
  }
  /** Coming into a layer for the first time: its name and its trouble, once. */
  function layerNews() {
    const S = app.sim.S, li = app.D.layerAt(Math.max(G, S.m.y)); if (S.m.y < G || li <= layerSeen) return;
    layerSeen = li; const L = app.D.layers[li]; if (li > 0 && !app.settings.told[`layer${li}`]) { app.settings.told[`layer${li}`] = 1; app.persist(); banner(L.name, L.problem); }
  }
  /** Play on at full speed (tests): the events reach the picture and the HUD as in play. */
  app.advance = (seconds, ix = 0, iy = 0) => { const sim = app.sim; syncLay(); sim.setInput(ix, iy); for (let i = 0; i < seconds * 30; i++) onEvents(sim.step()); sim.setInput(0, 0); };

  // ---- building
  const dirFor = key => (app.D.piece[key]?.dir === 'v4' ? app.build.dir4 : app.build.dir);
  /** Lay as I drive (report #337): the sim lays the picked piece along the machine's path while the bar is open. */
  app.canLay = () => { const B = app.build, def = app.D.piece[B.tool]; return !!(B.on && def && def.run && app.sim.K.unlocked(B.tool)); };
  function syncLay() { const B = app.build, want = B.lay && app.canLay() ? `${B.tool}:${dirFor(B.tool)}` : ''; if (want === app.laySig) return; app.laySig = want; app.sim.act('lay', want ? B.tool : null, dirFor(B.tool)); }
  app.hover = c => {
    const B = app.build; app.cursor = c;
    if (!B.on || !B.tool || c < 0) { view.ghost = null; hud.tip(); return; }
    if (B.tool === 'remove') { const S = app.sim.S, o = S.objs.get(c), def = o ? app.D.mainById[o.id] : S.back[c] && !S.tile[c] ? app.D.piece[app.sim.rig.backKey(S.back[c])] : null; view.ghost = { c, remove: true, ok: !!def, name: def?.name, back: def && !(o && o.burnt) ? def.cost : 0 }; }
    else { const r = app.sim.rig.canPlace(B.tool, c, dirFor(B.tool)); view.ghost = { key: B.tool, c, dir: dirFor(B.tool), ok: r.ok, why: r.why, note: r.note }; }
    hud.tip();
  };
  app.buildAt = (c, how) => {
    const B = app.build; if (c < 0 || !B.tool) return false;
    if (B.tool === 'remove') return app.removeAt(c, how === 'drag');
    const r = app.sim.rig.canPlace(B.tool, c, dirFor(B.tool));
    if (r.turn && B.tool === 'lift' && how === 'drag') return false;   // (dragging along a lift never turns it: report #345)
    if (!r.ok) { app.hover(c); app.refused = performance.now(); if (how !== 'drag') audio.play('ui.error', { gain: 0.35 }); return false; }   // (the line over the picture says why)
    app.sim.act('place', B.tool, c, dirFor(B.tool)); if (how !== 'drag') app.hover(c); return true;
  };
  /** A drag from one tile to the next lays a run (js/ui/stroke.js says which way: report #338). */
  app.strokeTo = (from, to) => {
    const B = app.build, def = app.D.piece[B.tool], st = app.stroke; if (!st) return;
    if (B.tool === 'remove') { if (!st.n) app.removeAt(from, true); st.n++; app.removeAt(to, true); return; }
    if (!def || !def.run) return;
    if (st.keep == null) st.keep = startsOnSame(app.sim, B.tool, st.first >= 0 ? st.first : from);
    const nd = strokeDir(def, from, to, { dir: B.dir, dir4: B.dir4, keep: st.keep });
    if (nd.dir !== B.dir || nd.dir4 !== B.dir4) { B.dir = nd.dir; B.dir4 = nd.dir4; hud.traySig = ''; }
    if (!st.n) app.buildAt(from, 'drag');
    st.n++; app.buildAt(to, 'drag'); app.hover(to);
  };
  app.removeAt = (c, quiet = false) => { if (c < 0) return false; const name = app.sim.act('remove', c); if (!name && !quiet) toast('Nothing to take down there.', '', 1800); if (hud.cardCell === c) hud.inspect(-1); return !!name; };
  app.tapCell = c => { if (c < 0) return; if (app.build.on && app.build.hand) return; hud.inspect(hud.cardCell === c ? -1 : c); };
  app.moveCursor = (dx, dy) => { let c = app.cursor >= 0 ? app.cursor : app.sim.S.m.y * W + app.sim.S.m.x; const x = Math.max(1, Math.min(W - 2, (c % W) + dx)), y = Math.max(0, Math.min(H - 1, ((c / W) | 0) + dy)); c = y * W + x; view.cam.free = true; view.cam.x += (x + 0.5 - view.cam.x) * 0.5; view.cam.y += (y + 0.5 - view.cam.y) * 0.5; app.hover(c); };

  // ---- moving between screens, and every button
  app.go = mode => { app.mode = mode; hud.show(mode); view.resize(); if (mode === 'play') { view.follow(); hud.sig = ''; hud.setDevice(input.device === 'mouse' && coarse ? 'touch' : input.device); } };
  const inPlay = () => app.mode === 'play' && !app.overlay();
  const setBuild = on => { const B = app.build; B.on = on; if (!on) { B.tool = null; B.hand = false; view.ghost = null; app.stroke = null; } else hud.inspect(-1); hud.traySig = ''; hud.sig = ''; hud.tray(); view.resize(); };
  app.act = (name, d = {}) => {
    audio.unlock();
    switch (name) {
      case 'back': if (app.overlay()) return false; if (hud.cardCell >= 0 || hud.infoKey) { hud.inspect(-1); return true; } if (app.build.on) { if (app.build.tool) { app.build.tool = null; view.ghost = null; hud.traySig = ''; hud.tray(); } else setBuild(false); return true; } return app.act('menu', d);
      case 'menu': if (d.from === 'key' && app.overlay()) return false; if (windows.count()) { windows.closeAll(); return true; } if (document.querySelector(SHARED_DIALOGS)) return false; audio.tick(); openMenu(app); return true;
      case 'help': return openHelp(app);
      case 'settings': return openSettings(app);
      case 'board': windows.find('menu')?.close(); audio.tick(); return openBoard(app, d.board || null);
      case 'graphics': return openGraphics(app);
      case 'news': return news.open();
      case 'credits': return credits.open();
      case 'report': return openReport({ reporter, open: windows.open, sendIcon: icon('bug', 18) });
      case 'lag': return openLagReport({ reporter, lag, open: windows.open, renderer: null, settings: { ...app.settings, qualityNow: view.quality, canvas: `${canvas.width}x${canvas.height}`, zoom: Math.round(view.cam.zoom) }, frameCap: app.settings.fps, extra: () => ({ draws: view.draws, particles: view.parts.length, lumps: app.sim.S.lumps, pieces: app.sim.S.objs.size }) });
      case 'continue': audio.tick(); app.go('play'); return true;
      case 'newgame': {
        const fresh = () => { app.saves.clearGame(); layerSeen = 0; deepLayer = -1; startSim(null, d.seed ?? null); app.go('play'); saveGame(); };   // (d.seed: a test asks for a known claim)
        if (!app.saves.game()) { audio.tick(); fresh(); return true; }
        return ask({ title: 'Start a new claim?', text: 'The claim you have now is replaced. Save it to a file first (☰, Save to a file) if you want to keep it.', ok: 'Start again', cancel: 'Keep my claim', danger: true }).then(y => { if (y) fresh(); });
      }
      case 'title': saveGame(); windows.closeAll(); setBuild(false); app.go('title'); return true;
      case 'export': { saveGame(); const g = app.saves.game(); if (!g) return false; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([exportText(g)], { type: 'application/json' })); a.download = `dig-and-haul-${new Date().toISOString().slice(0, 10)}.json`; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); toast('Saved to a file in your downloads', 'good'); return true; }
      case 'import': { const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,application/json'; inp.onchange = async () => { const f = inp.files?.[0]; if (!f) return; app.loadText(await f.text()); }; inp.click(); return true; }
      default: break;
    }
    if (app.mode !== 'play') return false;
    switch (name) {
      case 'hq': windows.find('menu')?.close(); audio.tick(); return openHq(app, d.tab || windows.find('hq')?.tab || 'hq');
      case 'map': audio.tick(); return openMap(app);
      case 'goal': { const g = nextGoal(app.sim, hud.dev); if (g.act === 'hq') return openHq(app, 'hq'); if (g.key === 'rig' || g.key === 'relay') { setBuild(true); return true; } toast(g.sub, '', 4200); return true; }
      case 'upgrade': { const ok = app.sim.act('upgrade', d.key); if (!ok) audio.play('ui.error', { gain: 0.4 }); hud.traySig = ''; return ok; }
      case 'hqup': { const ok = app.sim.act('hqup'); if (!ok) audio.play('ui.error', { gain: 0.4 }); return ok; }
      case 'recall': { const S = app.sim.S, lost = !S.sig[S.m.y * W + S.m.x]; const go = () => { app.sim.act('recall'); view.follow(); }; if (lost || d.sure) { go(); return true; } return ask({ title: 'Winch the machine home?', text: `It comes straight back to HQ for ${fmt(Math.min(T.recallCost, S.hq.credits))} credits.`, ok: 'Winch it home', cancel: 'Stay here' }).then(y => { if (y) go(); }); }
      case 'inspectClose': hud.inspect(-1); return true;
      case 'info': { const key = d.key || app.build.tool; if (!app.D.piece[key]) return false; audio.tick(); hud.info(hud.infoKey === key && d.from !== 'button' ? null : key); return true; }
      case 'infoPick': { const key = hud.infoKey; hud.inspect(-1); return key ? app.act('tool', { key, pick: true }) : false; }
      case 'removeAt': return app.removeAt(d.c);
      case 'flipAt': { const ok = app.sim.act('flip', d.c); hud.cardSig = ''; return ok; }
      case 'hopper': { const ok = app.sim.act('hopper', d.c, Number(d.v)); hud.cardSig = ''; hud.card(); return ok; }
      case 'sorter': { const ok = app.sim.act('sorter', d.c, d.v); hud.cardSig = ''; hud.card(); return ok; }
      default: break;
    }
    if (!inPlay()) return false;
    const B = app.build;
    switch (name) {
      case 'head': view.follow(); if (app.sim.K.val('autohead')) { toast('Auto head: the machine fits the right head itself.', '', 2600); return false; } return app.sim.act('head');
      case 'charge': { view.follow(); const S = app.sim.S; if (!(app.sim.K.val('charges') > 0)) return false; if (S.tick < S.m.chargeAt) { toast(`The next charge is ready in ${fmt(Math.ceil((S.m.chargeAt - S.tick) / 30))} s.`, '', 2000); return false; } if (S.hq.credits < T.chargeCost) { toast(`A charge costs ${fmt(T.chargeCost)} credits.`, 'bad', 2600); return false; } const ok = app.sim.act('charge'); if (ok) once('chargeset', 'Charge set. Get clear: it wrecks any rig in the blast.', '', 5000); return ok; }
      case 'centre': view.follow(); hud.sig = ''; return true;
      case 'zoomin': view.zoomBy(1.2); app.zoomed(); return true;
      case 'zoomout': view.zoomBy(1 / 1.2); app.zoomed(); return true;
      case 'build': audio.tick(); setBuild(!B.on); return true;
      case 'tool': { if (!B.on) setBuild(true); const def = app.D.piece[d.key]; if (!def) return false; if (!app.sim.K.unlocked(d.key)) { toast(`${def.name}: buy it at HQ (${app.D.line[def.need].branch === 'rig' ? 'Rig' : 'Machine'} upgrades).`, '', 3600); return false; } B.tool = B.tool === d.key && !d.pick ? null : d.key; B.hand = false; hud.inspect(-1); if (app.cursor >= 0 && hud.dev !== 'touch') app.hover(app.cursor); else { view.ghost = null; hud.tip(); } hud.traySig = ''; hud.tray(); return true; }
      case 'flip': { if (!B.on) return false; const def = app.D.piece[B.tool]; if (def && def.dir === 'v4') B.dir4 = (B.dir4 + 1) % 4; else B.dir = -B.dir; if (app.cursor >= 0) app.hover(app.cursor); hud.traySig = ''; hud.tray(); return true; }
      case 'removeTool': { if (!B.on) setBuild(true); B.tool = B.tool === 'remove' ? null : 'remove'; B.hand = false; view.ghost = null; hud.traySig = ''; hud.tray(); return true; }
      case 'hand': B.hand = !B.hand; hud.traySig = ''; hud.tray(); return true;
      case 'lay': { if (!B.on) return false; if (!app.canLay()) { toast(B.tool ? `${app.D.piece[B.tool]?.name || 'That'} is placed one at a time.` : 'Pick a piece first, then Lay as I drive puts it down along the way you drive.', '', 3000); return false; } B.lay = !B.lay; audio.tick(); hud.traySig = ''; hud.tray(); syncLay(); return true; }
      case 'padA': return B.on ? app.buildAt(app.cursor >= 0 ? app.cursor : app.sim.S.m.y * W + app.sim.S.m.x, 'tap') : app.act('hq');
      case 'padX': return B.on ? app.removeAt(app.cursor) : app.act('head');
      case 'padLB': case 'padRB': { if (!B.on) return app.act(name === 'padRB' ? 'zoomin' : 'zoomout'); const all = app.D.pieces.filter(p => app.sim.K.unlocked(p.key)), i = all.findIndex(p => p.key === B.tool), nx = all[(i + (name === 'padRB' ? 1 : all.length - 1) + (i < 0 && name === 'padLB' ? 1 : 0)) % all.length]; B.tool = nx.key; app.hover(app.cursor >= 0 ? app.cursor : app.sim.S.m.y * W + app.sim.S.m.x); hud.traySig = ''; hud.tray(); return true; }
      default: if (/^pick\d$/.test(name) && B.on) { const p = app.D.pieces[Number(name.slice(4)) - 1]; return p ? app.act('tool', { key: p.key }) : false; } return false;
    }
  };
  /** Load a claim from the text of a saved file (the menu's Load a file, and tests). */
  app.loadText = async text => {
    const g = importText(text); if (!g) { tell({ title: 'That file is not a claim', text: 'Pick a file saved from Dig and Haul (☰, Save to a file).' }); return false; }
    const y = !app.saves.game() || await ask({ title: 'Load this claim?', text: 'It replaces the claim on this device.', ok: 'Load it', cancel: 'Cancel', danger: true }); if (!y) return false;
    try { layerSeen = 0; deepLayer = -1; startSim(g); saveGame(); app.go('play'); toast('Claim loaded', 'good'); return true; } catch (err) { console.error(err); startSim(app.saves.game()); tell({ title: 'That file could not be loaded', text: 'It may be from a newer version of the game.' }); return false; }
  };
  addEventListener('pointerdown', () => audio.unlock(), true);
  createPadNav({ layers: `${SHARED_LAYERS}, .uk-win`, busy: () => inPlay(), back: () => { const w = windows.top(); if (w) { w.close(); return true; } return false; } });
  tunePanel({ game: 'dighaul', tuning: T });
  document.addEventListener('visibilitychange', () => { audio.hush(document.hidden); if (document.hidden && app.mode === 'play') saveGame(); });
  addEventListener('pagehide', () => { if (app.mode === 'play') saveGame(); });
  addEventListener('resize', () => view.resize());

  // ---- frames: the simulation at a fixed 30 a second, drawn between its steps
  let last = performance.now(), acc = 0, slowSince = 0, saveAt = last, uiAt = 0, ftAt = 0;
  const recent = [];
  function frame(now) {
    requestAnimationFrame(frame);
    const cap = app.mode !== 'play' ? 30 : app.settings.fps || 1000;
    if (now - last < 1000 / cap - 3) { lag.skip(); return; }
    const raw = now - last, dt = Math.min(0.1, Math.max(0.001, raw / 1000)); last = now;
    lag.begin(now);
    const sim = app.sim;
    input.frame(dt);
    if (app.mode === 'play' && !document.hidden) {
      syncLay(); sim.setInput(input.mx, input.my);
      if (input.mx || input.my) view.follow();
      acc += dt; let n = 0;
      while (acc >= DT && n < 5) { onEvents(sim.step()); acc -= DT; n++; }
      if (n === 5) acc = 0;
      hud.update();
      if (now - uiAt > 200) { uiAt = now; hud.tray(); hud.card(); const w = windows.find('hq'); if (w) { const s = hqSig(app); if (s !== w.sig) { if (w.sig != null) w.render(); w.sig = s; } } showBanner(); flushToasts(); layerNews(); deepNews(); const m = sim.S.m; audio.bed(app.D.layerAt(Math.max(G, m.y)), m.y >= G + 2, true); }
      if (now - saveAt > 20000) { saveAt = now; if (app.dirty) saveGame(); }
    } else if (now - uiAt > 500) { uiAt = now; audio.bed(0, false, false); }
    lag.mid();
    view.draw(app.mode === 'play' ? Math.min(1, acc / DT) : 1, dt);
    lag.end();
    if (app.settings.frameTime && now - ftAt > 500) { ftAt = now; const s = lag.summary(); hud.setFrameText(`${fmt(s.frameMs?.median ?? raw, { decimals: 1 })} ms usual · ${fmt(s.frameMs?.p95 ?? raw, { decimals: 1 })} ms slow · ${view.draws} pictures · ${view.parts.length} bits · ${sim.S.lumps} lumps`); }
    if (app.settings.quality === 'auto' && !document.hidden && raw < 250 && app.mode === 'play') {
      recent.push(raw); if (recent.length > 90) recent.shift();
      const mid = recent.length >= 60 ? [...recent].sort((a, b) => a - b)[recent.length >> 1] : 0, limit = Math.max(24, 1000 / (app.settings.fps || 60) + 7);
      if (mid > limit) slowSince ||= now; else slowSince = 0;
      if (slowSince && now - slowSince > 2500 && view.quality !== 'low') { app.autoQuality = view.quality === 'high' ? 'medium' : 'low'; applySettings(); recent.length = 0; slowSince = 0; toast('Picture quality lowered to keep things smooth'); }
    }
    app.frames.push(raw); if (app.frames.length > 600) app.frames.shift();
  }
  hud.setDevice(coarse ? 'touch' : 'mouse');
  app.go('title');
  document.getElementById('boot')?.remove();
  if (saved.damaged) tell({ title: 'Saved game not loaded', text: saved.kept ? DAMAGED_TEXT : DAMAGED_NO_COPY_TEXT });
  requestAnimationFrame(frame);
}

/** What the game looks like to a test or to a bug report: small, plain numbers. */
function eyeState() {
  const sim = app.sim; if (!sim) return { mode: app.mode };
  const S = sim.S, m = S.m;
  return { mode: app.mode, build: app.build.on ? app.build.tool || 'on' : null, lay: app.laySig || null, dir: app.build.dir, tick: S.tick, machine: { x: m.x, y: m.y, mode: m.mode, head: m.head, heat: Math.round(m.heat), fuel: Math.round(m.fuel * 10) / 10 }, depth: depthM(m.y), credits: S.hq.credits, hq: S.hq.level,
    dug: S.stats.dug, delivered: S.stats.delivered, lost: S.stats.lost, deepest: S.stats.deepest * 3, lumps: S.lumps, pieces: S.objs.size, lifts: S.lifts.length, goal: nextGoal(sim).key, zoom: Math.round(app.view.cam.zoom), cam: [Math.round(app.view.cam.x * 10) / 10, Math.round(app.view.cam.y * 10) / 10] };
}
