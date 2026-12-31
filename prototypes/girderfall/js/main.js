// Girderfall — start-up, the frame loop and the game around the physics: jobs, tools and money, goals and stars,
// what is picked, the replay. Rules live in js/rules (pure), the physics in js/sim (a worker), the picture in
// js/render, sound in js/audio, screens in js/ui. Plan and the owner's rulings: docs/PLAN.md.
import { stopPageZoom } from '../../../shared/no-zoom.js';
import { loadTuning, tunePanel } from '../../../shared/tune.js';
import { createWhatsNew } from '../../../shared/whats-new.js';
import { createCredits } from '../../../shared/credits.js';
import { ask } from '../../../shared/dialog.js';
import { createLagMeter } from '../../../shared/lagmeter.js';
import { createWindows, SHARED_DIALOGS } from '../../../uikit/js/windows.js';
import { createPadNav, SHARED_LAYERS } from '../../../uikit/js/nav.js';
import { createToasts } from '../../../uikit/js/toast.js';
import { createReporter, openReport } from '../../../uikit/js/report.js';
import { openLagReport } from '../../../uikit/js/lagreport.js';
import { applyTheme } from '../../../uikit/js/theme.js';
import { judge, stars, createKit, TOOL_ORDER } from './rules/goals.js';
import { swingPlan, POWERS } from './rules/crane.js';
import { replayPlan, replayCursor } from './rules/replay.js';
import { VEHICLES, VEHICLES_ON } from './rules/vehicles.js';
import { createSaves, markDone, blankSave, openJobs, nextJob, recordRun } from './save.js';
import { createView } from './render/view.js';
import { createAudio } from './audio/engine.js';
import { createSimLink } from './simlink.js';
import { createInput } from './input.js';
import { createScreens } from './ui/screens.js';
import { openMenu, openSettings, openHelp, openSites } from './ui/menu.js';
import { icon, hasIcon } from './ui/icons.js';
import { openBoard, wasOnBoard } from './ui/board.js';
import { createLeaderboard } from '../../../leaderboardkit/js/kit.js';
import { attachUi } from '../../../leaderboardkit/js/ui.js';
import { scoreRun, offSite, levelHash } from './rules/score.js';

const BUILD = 'r10';
// R5 item 7 (owner 12-25: "add alternate views to vehicles like the crane so you can orient with the crane arm or ball"):
// the views of each machine and of the tower crane, in the order the View button (V, the right stick's click) steps them
export const VIEWS = { arm: ['chase', 'arm', 'tool', 'cab'], crane: ['chase', 'arm', 'tool', 'cab'], plain: ['chase', 'cab', 'high'], tower: ['site', 'jib', 'hook'] };
export const VIEW_NAMES = { chase: 'Chase', arm: 'Along the arm', tool: 'On the tool', cab: 'Cab', high: 'From above', site: 'Free', jib: 'Along the jib', hook: 'On the ball' };
const viewsOf = s => (s?.kind === 'crane' ? VIEWS.tower : s?.kind === 'vehicle' ? (s.def?.arm ? VIEWS.arm : s.def?.crane ? VIEWS.crane : VIEWS.plain) : null);
const viewKey = s => (s.kind === 'crane' ? 'crane' : s.data?.kind || s.def?.kind || 'vehicle');
const THEME = { bg: '#14171c', shade: 'rgba(10, 12, 16, .62)', panel: '#1d2229', panel2: '#272e37', line: '#3a434f', ink: '#f2efe8', dim: '#a9b0ba', accent: '#ffb020', accentInk: '#1b1300',
  good: '#4be08a', bad: '#ff6a55', focus: '#7fd4ff', radius: '14px', font: "'Barlow', system-ui, sans-serif", head: "'Barlow Condensed', 'Barlow', system-ui, sans-serif" };
const REC_LIMIT = 30e6;                                               // bytes of poses kept at the full rate; past it frames are merged (never dropped)
const coarse = matchMedia('(pointer: coarse)').matches;

const MULTI = ['one', 'line', 'floor'], MANY = new Set(['charge', 'cutter']);     // tools that can be placed several at a time
const app = { mode: 'boot', build: BUILD, unread: 0, multi: 'one', power: 2, aim: null, tool: '', sel: null, job: null, sandbox: null, slow: false, replaying: null, frames: [], simMs: 0, overlayAtKey: false };
window.gameEye = { app, state: () => eyeState() };

boot().catch(err => {
  console.error(err);
  const t = document.getElementById('boot-text');
  if (t) t.textContent = 'Girderfall could not start on this browser.';
});

async function boot() {
  stopPageZoom();
  applyTheme(THEME);
  const say = t => { const el = document.getElementById('boot-text'); if (el) el.textContent = t; };
  const get = name => fetch(new URL(`../data/${name}`, import.meta.url)).then(r => r.json());
  const [book, tools, materials, T] = await Promise.all([get('levels.json'), get('tools.json'), get('materials.json'), loadTuning(new URL('../data/tuning.json', import.meta.url), { game: 'girderfall' })]);
  // (the machines are behind a switch until they are finished: with it off no site ever gets one)
  if (!VEHICLES_ON) book.jobs = book.jobs.filter(j => !j.machinesOnly).map(j => (j.site.vehicles ? { ...j, site: { ...j.site, vehicles: undefined } } : j));
  app.jobs = book.jobs; app.sandboxSites = (book.sandbox || []).map(j => (VEHICLES_ON || !j.site.vehicles ? j : { ...j, site: { ...j.site, vehicles: undefined } })); app.chapters = book.chapters || [{ id: 'first', name: 'Jobs', blurb: '', art: book.jobs[0].id }]; app.acts = book.acts || {}; app.chapter = null; app.tools = tools; app.tuning = T;
  app.saves = createSaves(); app.save = app.saves.load(); app.settings = app.save.settings;
  // R4: the online leaderboard; since 12-28 on the Leaderboard Kit: nothing goes up until the player joins (players who
  // were on the boards before count as joined)
  app.lb = createLeaderboard({ game: 'girderfall', gameName: 'Girderfall', legacy: o => wasOnBoard(app, o) });
  app.board = app.lb.board;
  app.persist = () => app.saves.write(app.save);
  app.nextJob = () => nextJob(app.jobs, app.save);

  // ---- the picture, sound, windows
  say('Mixing concrete');
  const canvas = document.getElementById('view');
  let screens = null;
  const view = app.view = createView(canvas, { reserve: () => screens?.reserve() || { top: 0, bottom: 0 }, dustScale: () => T.dust });
  { const resize = view.resize; view.resize = (...a) => { app.still = 0; return resize(...a); }; }   // (a resized canvas is blank until drawn: see the job list in frame())
  const lag = app.lag = createLagMeter(app, { renderer: view.renderer });
  const audio = app.audio = createAudio({ volume: app.save.settings.sound });
  const windows = app.windows = createWindows({ closeIcon: '×' });
  const toast = app.toast = createToasts();
  app.lbui = attachUi(app.lb, { windows, icon, hasIcon, toast, host: document.getElementById('ui'), place: 'top-right', tick: () => audio.tick() });
  // (2026-12-28, owner: a signed-in player on a new browser never saw the join card) offered on the title / job list too
  app.lbui.offer({ calm: () => (app.mode === 'title' || app.mode === 'jobs') && !app.replaying });
  const news = createWhatsNew({ url: new URL('../data/changelog.json', import.meta.url), key: 'girderfall' });
  const credits = createCredits({ game: 'girderfall', made: 'Girderfall by Radley Sustaire, built with Claude. Every building and texture is made by code; the crashes are real recordings from freesound.org (CC0). Physics by Jolt Physics, drawn with three.js.', sounds: false });
  const reporter = createReporter({ game: 'girderfall', context: () => ({ build: BUILD, mode: app.mode, job: app.job?.level.id || null, sandbox: app.sandbox, spent: app.job?.kit.spent ?? 0, settings: app.save.settings, quality: view.quality, simMs: Math.round(app.simMs * 10) / 10, counts: app.counts || null, lag: lag.summary() }),
    // R6: the picture is drawn and copied in one go (reading the canvas later gave all-black pictures)
    capture: () => view.shot() });
  app.reporter = reporter;
  const overlay = () => windows.count() > 0 || !!document.querySelector(SHARED_DIALOGS);
  addEventListener('keydown', () => { app.overlayAtKey = overlay(); }, true);
  const uiRoot = document.getElementById('ui');
  const syncOverlay = () => { const on = overlay(); uiRoot.toggleAttribute('inert', on); if (on) uiRoot.setAttribute('aria-hidden', 'true'); else uiRoot.removeAttribute('aria-hidden'); document.body.classList.toggle('gf-under', on); };
  windows.onChange(syncOverlay); new MutationObserver(syncOverlay).observe(document.body, { childList: true });

  // ---- the physics (not waited for: the title shows first; a job asked for early waits under the loading screen)
  const bootEl = document.getElementById('boot');
  const loadingScreen = text => { document.body.append(bootEl); say(text); };
  const simConfig = () => ({ materials, tools, tuning: { ...T } });
  const link = app.link = createSimLink({ config: simConfig(), onFrame: m => onFrame(m), onError: text => { console.error(text); toast('The physics stopped. Start the job again.', 'bad', 6000); } });
  link.ready.catch(err => { console.error(err); app.waiting = true; loadingScreen('Girderfall could not start on this browser.'); });

  screens = app.screens = createScreens(app);
  app.layout = () => { document.documentElement.style.setProperty('--gf-low', `${screens.reserve().bottom}px`); view.resize(); };
  const inJob = () => app.mode === 'play' || app.mode === 'sandbox';
  const canPlay = () => inJob() && !overlay() && !app.replaying && !screens.cardOpen() && app.job && !app.job.loading;
  news.onUnread(n => { app.unread = n; screens.newsDot(n); });

  // ---- settings
  const autoQuality = () => app.autoQuality || (coarse || Math.min(innerWidth, innerHeight) < 600 ? 'medium' : 'high');
  const startQuality = () => { const q = app.save.settings.quality; return q === 'auto' ? autoQuality() : q === 'custom' ? app.save.settings.gfx.base || autoQuality() : q; };
  // (R5: Custom = the preset in gfx.base with the Graphics menu's switches on top; any other choice is the plain preset)
  app.graphicsNow = () => (app.save.settings.quality === 'custom' ? { ...app.save.settings.gfx, base: startQuality() } : { base: startQuality() });
  let gfxSig = '';
  const applySettings = () => { const s = app.save.settings, g = app.graphicsNow(), sig = JSON.stringify(g); if (sig !== gfxSig) { gfxSig = sig; view.setGraphics(g); } screens.frameTime?.(!!s.frameTime); view.shakeOn = !!s.shake; view.shakeScale = T.shake; audio.setVolume(s.sound); };
  app.setSetting = (k, v) => { app.save.settings[k] = v; if (k === 'quality') app.autoQuality = null; if (k === 'sound' && v !== 'off') audio.unlock(); applySettings(); app.persist(); };
  applySettings();

  // ---- sound for what happens (far things are quieter, duller and late)
  const camDist = at => Math.hypot(at[0] - view.camera.position.x, at[1] - view.camera.position.y, at[2] - view.camera.position.z);
  function sounds(events, replay = false) {
    for (const e of events) {
      switch (e.type) {
        case 'fire': audio.boom(0.8, camDist(e.at)); view.shake?.(0.2); break;
        case 'boom': audio.boom(e.kind === 'blast' ? 1.7 : e.kind === 'charge' ? 0.9 : 0.5, camDist(e.at)); break;
        case 'shatter': audio.glass(camDist(e.at), Math.min(1.4, (e.size[0] + e.size[2]) * e.size[1] / 8)); break;
        case 'break': if (e.m === 'steel') audio.clang(0.5, camDist(e.at)); else if (e.m === 'wood') audio.crack(0.6, camDist(e.at)); else audio.crumble(0.35, e.m, camDist(e.at)); break;
        case 'yield': case 'groan': audio.groan(e.power ?? 0.5, camDist(e.at)); break;
        case 'burst': audio.slam(1, 'concrete', camDist(e.at)); audio.crumble(1, 'concrete', camDist(e.at)); break;
        case 'fracture': if (e.m === 'wood') audio.crack(0.9, camDist(e.at)); else audio.crumble(Math.min(1, 0.4 + e.size[0] * e.size[1] * e.size[2] * 0.2), e.m, camDist(e.at)); break;
        case 'crumble': if (!e.quiet) audio.crumble(0.3, e.m, camDist(e.at)); break;
        case 'impact': { const d = camDist(e.at), hard = m => m === 'brick' || m === 'concrete', a = hard(e.m), b = hard(e.m2); if (a || b) audio.slam(e.power, e.m === 'brick' || e.m2 === 'brick' ? 'brick' : 'concrete', d); else if (e.m === 'steel' || e.m2 === 'steel') audio.clang(e.power, d); else if (e.m === 'wood') audio.crack(e.power, d); else audio.thud(e.power, d); if ((a || b) && (e.m === 'steel' || e.m2 === 'steel') && e.power > 0.3) audio.clang(e.power * 0.6, d); break; }
        case 'smash': audio.slam(Math.max(0.65, e.power), e.m, camDist(e.at)); audio.thud(1, camDist(e.at)); view.shake?.(e.power * 0.5); break;
        case 'dent': audio.clang(0.9, camDist(e.at)); break;
        case 'cut': audio.clang(1, camDist(e.at)); break;
        case 'ropeCut': if (e.why !== 'gone' && e.why !== 'lost') audio.snap(camDist(e.a)); break;
        case 'armed': if (!replay) audio.horn(1); break;
        default: break;
      }
    }
  }

  // ---- a job
  const siteOf = level => ({ ...level.site, watch: level.goals.filter(g => g.type === 'below').map(g => ({ building: g.building, line: g.line })) });
  app.startJob = async (id, { sandbox = false, brief = true } = {}) => {
    const level = app.jobs.find(j => j.id === id) || (sandbox && app.sandboxSites.find(j => j.id === id)) || app.jobs[0];
    if (!sandbox && !openJobs(app.jobs, app.save).has(level.id)) return false;
    stopHolds(); app.replaying = null; screens.replay(false);
    app.sandbox = sandbox ? level.id : null;
    const kitLevel = sandbox ? { tools: null, budget: Infinity } : level;
    const J = app.job = { level, kit: createKit(kitLevel, tools), loading: true, result: null, wonAt: 0, lostAt: 0, acted: false, craneRan: {}, vehicleRan: {}, said: '', rec: null, stats: null, coach: 0, started: performance.now(), time: 0, quiet: 0, goes: 0 };
    app.tool = ''; app.sel = null; app.rope = null; app.slow = false; app.counts = null;
    app.mode = sandbox ? 'sandbox' : 'play'; screens.show(app.mode); screens.hud(level); screens.brief(null); screens.result(null);
    view.ghost(null); view.tying(null);
    if (!link.isReady) { app.waiting = true; loadingScreen('Starting the physics'); }
    const m = await link.load(siteOf(level), { ...T });
    if (app.waiting) { app.waiting = false; bootEl.remove(); }
    if (app.job !== J) return false;
    buildScene(level, m);
    J.rec = { load: m, frames: [], bytes: 0, full: false };
    J.loading = false; J.stats = m.stats;
    view.frame(view.siteBounds(), { snap: true, yaw: level.camera?.yaw ?? 0.6, pitch: level.camera?.pitch ?? 0.25 });
    view.cam.auto = 0;
    if (!sandbox) { app.save.last = level.id; app.persist(); screens.goals(judge(level, m.stats)); if (brief) screens.brief(level); else coach('start'); }
    else { app.save.sandbox = level.id; app.persist(); }
    screens.tools(); screens.money(); view.resize(); view.warm();
    return true;
  };
  const stageOf = level => ({ half: level.half || 34, look: level.look || 'golden', seed: app.jobs.indexOf(level) + 3, tall: level.tall || 0 });
  function buildScene(level, m, quiet = false) {
    view.reset({ ...stageOf(level), goals: app.sandbox ? [] : level.goals, zones: level.site.zones || [] });
    view.fx.muted = quiet; view.apply(m.events); view.snapPoses(m.poses); view.setExtras(m.extras); view.markGoals(); view.fx.muted = false;
  }
  const coach = when => { const J = app.job, c = J?.level.coach; if (!c || app.sandbox) return; const i = c.findIndex(s => s.when === when); if (i < 0 && when === 'drive') { screens.coach(''); return; }  /* (the machine is taken: 'tap it to drive it' has done its job) */ if (i >= J.coach || when === 'start') { J.coach = i + 1; screens.coach(c[i]?.text || ''); } };

  // ---- what the worker reports
  function onFrame(m) {
    const J = app.job; if (!J || J.loading || app.replaying) return;
    app.simMs = app.simMs * 0.9 + m.ms * 0.1; J.time = m.time; J.quiet = m.quiet; J.lastAction = m.lastAction;
    if (m.events.length) { view.apply(m.events); sounds(m.events); refunds(m.events); if (m.events.some(e => e.type === 'boom' || e.type === 'ropeCut')) J.acted = true; }
    if (m.steps) view.setPoses(m.poses, m.steps / 60 / (app.slow ? T.slowmo : 1));
    view.setExtras(m.extras);
    audio.rumble(Math.min(1, (m.moving || 0) / 60));
    record(J, m);
    if (m.counts) app.counts = m.counts;
    if (m.stats) { J.stats = m.stats; judgeNow(J, m); }
    crane(J, m.extras); hire(J, m.extras);
    if (app.craneBusy && !m.extras.cranes.some(c => c.phase)) audio.motor(false);
    app.craneBusy = m.extras.cranes.some(c => c.phase);
  }
  // The recording is the worker's own messages, every one of them (R4, owner: "sometimes replays don't match what
  // happened" — a big collapse used to fill the recording and the rest of it was never recorded). Past REC_LIMIT the
  // messages are merged into one every 0.1-0.4 s: each body's newest pose and every event in order, so nothing is lost.
  function record(J, m) {
    const R = J.rec; if (!R || (!m.steps && !m.events.length)) return;
    if (R.bytes < REC_LIMIT && !R.merge) { R.frames.push({ t: m.time, poses: m.poses, events: m.events, extras: m.extras, moving: m.moving || 0 }); R.bytes += m.poses.byteLength + 400; return; }
    const M = R.merge ||= { t0: m.time, poses: new Map(), events: [], extras: null, moving: 0 };
    for (let i = 0; i < m.poses.length; i += 8) M.poses.set(m.poses[i], m.poses.subarray(i, i + 8));
    if (m.events.length) M.events.push(...m.events);
    M.extras = m.extras; M.moving = Math.max(M.moving, m.moving || 0); M.t = m.time;
    if (m.time - M.t0 >= Math.min(0.4, 0.1 * R.bytes / REC_LIMIT)) flushRec(R);
  }
  function flushRec(R) {
    const M = R?.merge; if (!M) return;
    const poses = new Float32Array(M.poses.size * 8); let i = 0; for (const p of M.poses.values()) { poses.set(p, i); i += 8; }
    R.frames.push({ t: M.t ?? M.t0, poses, events: M.events, extras: M.extras, moving: M.moving }); R.bytes += poses.byteLength + 400;
    R.merge = null;
  }
  /** A charge whose part was gone before it could fire is handed back: nothing is paid for that did nothing. */
  function refunds(events) {
    const J = app.job; let n = 0, kind = '';
    for (const e of events) if (e.type === 'unplaced' && e.refund && J?.kit.refund(e.refund)) { n++; kind = e.refund; }
    if (n) { toast(n > 1 ? `${n} charges lost their part before they fired: money back` : `A ${tools[kind].short.toLowerCase()} lost its part before it fired: money back`, 'good'); screens.tools(); screens.money(); }
  }
  function afterAct(r) { if (!r) return; if (r.events?.length) { view.apply(r.events); sounds(r.events); refunds(r.events); const J = app.job; if (J?.rec) { flushRec(J.rec); J.rec.frames.push({ t: J.time, poses: new Float32Array(0), events: r.events, extras: r.extras, moving: 0 }); } } view.setExtras(r.extras); screens.tools(); }
  const send = cmd => link.act(cmd).then(r => { afterAct(r); app.why = r.why || ''; return r.result; });

  /** Machines are hired by the second they work. */
  function hire(J, ex) {
    for (const v of ex.vehicles || []) {
      const was = J.vehicleRan[v.id] || 0; if (v.ran <= was) continue;
      J.vehicleRan[v.id] = v.ran; J.acted = true;
      if (!app.sandbox) { J.kit.charge((v.ran - was) * VEHICLES[v.kind].perSecond); screens.money(); if (J.kit.left() <= 0) { stopHolds(); toast('Out of money: the machines have stopped'); } }
      if (v.said && v.said !== J.said) { J.said = v.said; toast(v.said); }
    }
  }
  function crane(J, ex) {
    for (const c of ex.cranes) {
      const was = J.craneRan[c.id] || 0; if (c.ran <= was) continue;
      J.craneRan[c.id] = c.ran; J.acted = true;
      if (!app.sandbox) { J.kit.charge((c.ran - was) * tools.crane.perSecond); screens.money(); if (J.kit.left() <= 0) { stopHolds(); toast('Out of money: the crane has stopped'); } }
    }
  }
  /** Is anything left to try? (When not, and the goals are not met, the job is over.) */
  function nothingLeft(J) {
    const ex = view.extras;
    if (ex.charges.length) return false;
    if (TOOL_ORDER.some(id => J.level.tools?.[id] != null && J.kit.can(id).ok)) return false;
    if (ex.cranes.some(c => !c.dropped) && J.kit.left() > 0) return false;
    if (ex.vehicles?.length && J.kit.left() > 0) return false;
    if (ex.ropes.some(r => !r.crane && (r.placed || (J.level.cuts || []).length))) return false;
    return true;
  }
  // A job is over unwon only when the site has been quiet a while AND some seconds have passed since the last blast, cut or
  // blow (R3, owner 12-25: "Before it even collapsed I got a game over screen"); and if the card is up and the goals are
  // met after all, it turns into Job done (the world keeps running behind it).
  const QUIET_FOR = 6, AFTER_ACTION = 8, KEEP_JUDGING = 20;
  function judgeNow(J, m) {
    if (app.sandbox) return;
    if (J.result) {
      if (J.result.won || J.result.lost || m.time - J.result.at > KEEP_JUDGING) return;
      const late = judge(J.level, m.stats);
      if (late.won && !late.lost) { J.result = null; finish(J, late); }
      return;
    }
    const v = judge(J.level, m.stats), now = performance.now();
    J.verdict = v; J.moved ||= Object.values(m.stats || {}).some(s => s.standing != null && s.standing < 0.97);   // (something has come down: the labels go quiet)
    screens.goals(v); view.setGoalStates(v.goals);
    if (v.lost) { J.lostAt ||= now; if (now - J.lostAt > 2200) finish(J, v); return; }
    if (v.won) { J.wonAt ||= now; if (m.quiet >= T.winAfter || now - J.wonAt > 7000) finish(J, v); return; }
    J.wonAt = 0;
    if (J.acted && m.quiet >= QUIET_FOR && m.time - (m.lastAction ?? -99) >= AFTER_ACTION && m.time >= (J.watchUntil || 0) && nothingLeft(J)) finish(J, v);
  }
  /** "Wait and watch" on the Still standing card: close it and keep judging (not again for a while). */
  function watchOn() { const J = app.job; if (!J?.result || J.result.won || J.result.lost) return false; J.watchUntil = J.time + 12; J.result = null; screens.result(null); view.resize(); return true; }
  function finish(J, v) {
    stopHolds();
    const won = v.won && !v.lost, n = stars(J.level, J.kit.spent, won);
    J.result = { won, lost: v.lost, goals: v.goals, spent: J.kit.spent, stars: n, canReplay: J.rec.frames.length > 4, at: J.time };
    if (won) {
      // R5: points (rules/score.js). Time = the job's own clock (it stops while a card or menu is open); money in whole
      // dollars rounded up, time in tenths: the numbers the leaderboard checks
      const L = J.level, stats = J.stats || {}, others = L.site.buildings.filter(b => (b.role || 'target') !== 'target').every(b => !stats[b.id]?.hurt && (stats[b.id]?.standing ?? 1) >= 0.99);
      const pieces = [...view.pieces.values()].filter(pc => pc.bid && pc.kind !== 'vehicle').map(pc => ({ at: pc.pos, home: pc.kind === 'part' ? pc.home : null, size: pc.size }));
      const run = { stars: n, spent: Math.ceil(J.kit.spent - 1e-6), time: Math.round(J.time * 10) / 10, others, off: offSite(pieces, L.half || 34), explosives: (J.kit.used.charge || 0) + (J.kit.used.cutter || 0) + (J.kit.used.blast || 0), goes: J.goes };
      const sc = scoreRun(L, run);
      J.result.run = run; J.result.score = sc; J.result.points = sc.total; J.result.time = run.time;
      J.result.best = recordRun(app.save, L.id, { at: Date.now(), stars: n, spent: run.spent, points: sc.total, time: run.time });
      markDone(app.save, L.id, { stars: n, spent: J.kit.spent, at: Date.now() }); app.persist(); audio.horn(2);
    }
    app.sel = null; app.tool = ''; screens.ctx(null); screens.coach(''); view.ghost(null); view.tying(null); app.rope = null;
    if (won && app.save.settings.replay && J.result.canReplay) { J.result.auto = true; startReplay(); }
    else showResult();
  }
  function showResult() { const J = app.job; if (!J?.result) return; screens.result(J.result); if (J.result.won && !J.submitted) { J.submitted = true; setTimeout(() => submitRun(J), 400); } if (J.result.won) for (let i = 0; i < J.result.stars; i++) setTimeout(() => { if (app.job === J && !app.replaying) audio.star(i); }, 250 + i * 320); view.resize(); }

  // ---- the online leaderboard (R4, scores R5): a won job sends its stars, money, points and time when it is a new best on
  // this device on any of the three (the server keeps each player's best of each); offline it is kept and sent later
  // (shared/rgs-board.js). No replays go up (owner 12-25: "That could be a massive sink hole for the server").
  async function submitRun(J, again = false) {
    const res = J.result, id = J.level.id; if (!res.run) return;
    if (!again && !(res.best || []).length) return;
    // (the kit keeps it on the device until the player joins, asks once in a corner card, and asks for a name if needed)
    const r = await app.lb.submit(id, { score: { stars: res.stars, spent: res.run.spent, points: res.points, time: res.time }, hash: levelHash(J.level), version: BUILD });
    if (r.held) { res.board = { held: true }; if (app.job === J && J.result === res && !app.replaying) screens.resultBoard(res); return; }
    if (r.kept || r.needName) { toast('Kept on this device: it goes on the leaderboard once you pick a name'); return; }
    if (r.sent || r.ok) {
      res.board = { ranks: r.ranks || {}, of: r.of || {}, improved: r.improved || {}, above: r.above || {} };
      if (app.job === J && J.result === res && !app.replaying) screens.resultBoard(res);
    } else if (r.queued) { res.board = { queued: true }; if (app.job === J && J.result === res) screens.resultBoard(res); }
    else if (r.refused) toast(r.message || 'The leaderboard did not take that run');
    if (app.windows.find('lb-board')) openBoard(app, id);
  }
  app.openBoard = id => openBoard(app, id || app.job?.level?.id || app.save.last || app.jobs[0].id);

  // ---- the replay: the same messages again at real speed (slow motion only round the big moments, rules/replay.js), the camera drifting round
  function startReplay() {
    const J = app.job, R = J?.rec; if (!R || R.frames.length < 2 || app.replaying) return false;
    stopHolds(); flushRec(R);
    // real speed, slowed only round the big moments, fast through a machine's drive in and a long collapse's tail; it
    // ends when the site has gone still (rules/replay.js), and every recorded frame is shown in order
    const plan = R.plan || replayPlan(R.frames), cur = replayCursor(R.frames, plan, { slowmo: T.replaySpeed, speed: app.replaySpeed || 1 });
    buildScene(J.level, R.load, true);
    view.fx.muted = true;
    for (const f of cur.start()) { view.apply(f.events); if (f.poses.length) view.snapPoses(f.poses); view.setExtras(f.extras); }
    view.fx.muted = false;
    app.replaying = { cur, t: cur.t, end: plan.end, slow: plan.slow, plan, speed: cur.speed, last: cur.t };
    screens.replaySpeed(app.replaying.speed);
    view.showGoals(false); view.cam.auto = 0.11; view.frame(view.siteBounds(), {});
    screens.replay(true); screens.result(null); screens.ctx(null);
    return true;
  }
  function tickReplay(dt) {
    const P = app.replaying, c = P.cur; c.speed = P.speed;
    const { frames, rate } = c.step(dt);
    for (const f of frames) {
      if (f.events.length) { view.apply(f.events); sounds(f.events, true); }
      if (f.poses.length) view.setPoses(f.poses, Math.max(1 / 60, f.t - P.last) / rate);
      if (f.extras) view.setExtras(f.extras);
      P.last = f.t;
    }
    P.t = c.t;
    if (c.done()) endReplay();
  }
  function endReplay() {
    const P = app.replaying; if (!P) return;
    view.fx.muted = true;
    for (const f of P.cur.rest()) { view.apply(f.events); if (f.poses.length) view.snapPoses(f.poses); if (f.extras) view.setExtras(f.extras); }
    view.fx.muted = false;
    app.replaying = null; view.cam.auto = 0; view.showGoals(true); screens.replay(false); showResult();
  }

  // ---- placing tools, picking things
  const stopHolds = () => { audio.motor(false); app.ctl = ''; for (const v of view.extras?.vehicles || []) if (v.busy || v.throttle || v.steer || v.work) link.act({ type: 'drive', id: v.id, throttle: 0, steer: 0, boom: 0, reach: 0, work: false }); for (const r of view.extras?.ropes || []) if (r.winch) link.act({ type: 'winch', id: r.id, dir: 0 }); for (const c of view.extras?.cranes || []) link.act({ type: 'crane', id: c.id, slew: 0, hoist: 0 }); app.holding = null; };
  const selData = () => {
    const s = app.sel, ex = view.extras; if (!s) return null;
    const list = s.kind === 'charge' ? ex.charges : s.kind === 'rope' ? ex.ropes : s.kind === 'vehicle' ? ex.vehicles : ex.cranes; let d = list.find(x => x.id === s.id);
    // (a group of charges stays picked while any of it is left)
    if (!d && s.kind === 'charge' && s.group) { d = list.find(x => x.group === s.group); if (d) s.id = d.id; }
    if (!d) return null;
    if (s.kind === 'charge') s.group = d.group;
    return { kind: s.kind, id: s.id, data: d, count: s.kind === 'charge' && d.group ? list.filter(x => x.group === d.group).length : 1, aim: app.aim && (app.aim.kind || 'crane') === s.kind && app.aim.id === s.id ? app.aim : null, power: POWERS[app.power], def: s.kind === 'vehicle' ? VEHICLES[d.kind] : null, view: s.view || null, viewName: VIEW_NAMES[s.view] || null };
  };
  const pick = (kind, id) => { stopHolds(); if (app.aim && !(kind === (app.aim.kind || 'crane') && app.aim.id === id)) { app.aim = null; view.swingGhost(null); } app.sel = kind ? { kind, id } : null; if (kind === 'crane' && !app.aim) toast('Tap where the ball should hit, then tap it again to swing'); view.chase(kind === 'vehicle' ? id : null); { const sd = selData(), list = viewsOf(sd), mode = list ? (list.includes(app.save.views?.[viewKey(sd)]) ? app.save.views[viewKey(sd)] : list[0]) : null; view.camView(list ? { kind, id, mode } : null); if (sd) app.sel.view = mode; } if (kind !== 'vehicle' && app.wasDriving) { app.wasDriving = false; view.frame(view.siteBounds(), {}); } if (kind === 'vehicle') { app.wasDriving = true; coach('drive'); if (VEHICLES[selData()?.data.kind]?.crane && !app.aim) toast('Tap where the ball should hit: it drives there and swings'); } screens.ctx(selData()); screens.tools(); audio.tick(); };
  function tap(x, y) {
    if (!canPlay()) return;
    audio.unlock();
    const hit = view.pick(x, y), J = app.job;
    if (!app.tool && hit?.kind === 'vehicle' && !J.result) { const v = view.extras.vehicles.find(x => x.piece === hit.piece); if (v) { pick('vehicle', v.id); return; } }
    // R7: a ball is aimed with a tap; a second tap on the same spot sends it
    if (!app.tool && hit && !J.result && (app.sel?.kind === 'crane' || (app.sel?.kind === 'vehicle' && VEHICLES[selData()?.data.kind]?.crane))) {
      const A = app.aim, car = app.sel.kind === 'vehicle';
      if (A && A.id === app.sel.id && Math.hypot(hit.at[0] - A.at[0], hit.at[1] - A.at[1], hit.at[2] - A.at[2]) < 2.5) { app.act(car ? 'vprimary' : 'swing'); return; }
      if (car) aimBall(hit); else aimAt(hit);
      return;
    }
    if (!app.tool && app.sel?.kind === 'vehicle') return;             // (a stray tap never drops the machine you are driving: Leave does)
    if (!app.tool && !app.sel && hit?.piece) { const b = view.pieces.get(hit.piece)?.bid; if (b) screens.focusTag(b); }   // (R6b: a tap on a goal building shows its label)
    if (!app.tool) { if (app.sel) pick(null); return; }
    if (J.result) return;
    if (!hit) { audio.deny(); return; }
    if (app.tool === 'rope') {
      if (!app.rope) { app.rope = hit; audio.place(); coach('ropeA'); toast(hit.piece ? 'Now tap where the other end goes' : 'Now tap what to tie it to'); return; }
      const a = app.rope, b = hit; app.rope = null; view.tying(null);
      if ((a.piece || 0) === (b.piece || 0) && a.piece) { audio.deny(); toast('Pick two different things'); return; }
      const c = J.kit.take('rope'); if (!c.ok) { audio.deny(); toast(c.why); return; }
      send({ type: 'rope', a: a.piece ? { piece: a.piece, at: a.at } : { at: a.at }, b: b.piece ? { piece: b.piece, at: b.at } : { at: b.at }, slack: 0.3 }).then(id => {
        if (!id) { J.kit.refund('rope'); audio.deny(); toast(`A rope reaches ${tools.rope.longest} m at most`); } else { audio.place(); app.tool = ''; pick('rope', id); coach('roped'); }
        screens.tools(); screens.money();
      });
      return;
    }
    if (app.tool === 'cannon') {                                     // R7: fired from where the player is looking
      const c = J.kit.take('cannon'); if (!c.ok) { audio.deny(); toast(c.why); return; }
      const e = view.eye(), d = [e[0] - hit.at[0], e[1] - hit.at[1], e[2] - hit.at[2]], n = Math.hypot(...d) || 1, far = Math.max(4, Math.min(n - 3, 45));
      if (app.sel) { app.sel = null; screens.ctx(null); }
      J.acted = true; J.goes++; coach('armed');
      send({ type: 'fire', at: hit.at, from: [hit.at[0] + d[0] / n * far, Math.max(1.2, hit.at[1] + d[1] / n * far), hit.at[2] + d[2] / n * far] }).then(ok => { if (!ok) { J.kit.refund('cannon'); audio.deny(); toast(app.why || 'It cannot fire from here'); } if (!J.kit.can('cannon').ok) app.tool = ''; screens.tools(); screens.money(); });
      return;
    }
    if (!hit.piece) { audio.deny(); toast('Stick it on a part of a building'); return; }
    if (app.sel) { app.sel = null; screens.ctx(null); }
    if (MANY.has(app.tool) && app.multi === 'floor' && hit.kind === 'part') { link.act({ type: 'floorSpots', piece: hit.piece }).then(r => placeGroup(app.tool, r.result?.length ? r.result : [{ piece: hit.piece, at: hit.at }])); return; }
    const c = J.kit.take(app.tool); if (!c.ok) { audio.deny(); toast(c.why); return; }
    const tool = app.tool;
    send({ type: 'place', tool, piece: hit.piece, at: [hit.at[0] + hit.normal[0] * 0.08, hit.at[1] + hit.normal[1] * 0.08, hit.at[2] + hit.normal[2] * 0.08] }).then(id => {
      if (!id) { J.kit.refund(tool); audio.deny(); toast(app.why || 'It will not stick there'); } else { audio.place(); coach('placed'); }
      if (!J.kit.can(tool).ok) app.tool = '';
      screens.tools(); screens.money();
    });
  }
  /** Aim the picked crane's ball at what was tapped: the path it will swing shows, the Swing button sends it. */
  function aimAt(hit, quiet = false) {
    const id = app.sel.id, def = view.craneDef(id); if (!def) return false;
    const plan = swingPlan(def, hit.at, hit.normal, POWERS[app.power].power, T.gravity * (T.ballFall ?? 1));
    if (!plan.ok) { if (!quiet) { audio.deny(); toast(plan.why); } return false; }
    app.aim = { id, at: hit.at, normal: hit.normal, plan }; view.swingGhost(plan, { ball: def.ball }); if (!quiet) audio.place(); screens.ctx(selData());
    return true;
  }
  /** R7: the ball crane's target: it drives itself there and swings (Swing, or a second tap). */
  function aimBall(hit) {
    const s = selData(); if (!s?.def?.crane) return false;
    if (!hit.piece) { audio.deny(); toast('Tap a part of a building'); return false; }
    if (hit.at[1] > s.def.crane.height - 3) { audio.deny(); toast('Too high for this crane: aim lower'); return false; }
    app.aim = { kind: 'vehicle', id: s.id, at: hit.at, normal: hit.normal }; view.target(hit.at, s.def.crane.ball); audio.place(); screens.ctx(selData());
    return true;
  }
  /** Several at once (a line across columns, a whole floor): one group, one fuse. Each is paid for only if it stuck. */
  async function placeGroup(tool, spots) {
    const J = app.job, take = [];
    for (const s of spots) { if (!J.kit.take(tool).ok) break; take.push({ piece: s.piece, at: s.at }); }
    if (!take.length) { audio.deny(); toast(J.kit.can(tool).why || 'Nothing there to stick it on'); return 0; }
    const r = await link.act(take.length === 1 ? { type: 'place', tool, piece: take[0].piece, at: take[0].at } : { type: 'placeMany', tool, spots: take });
    const ids = take.length === 1 ? [r.result] : r.result; let ok = 0, first = 0;
    for (const id of ids) { if (id) { ok++; first ||= id; } else J.kit.refund(tool); }
    afterAct(r);
    const name = tools[tool].short.toLowerCase();
    if (!ok) { audio.deny(); toast(r.why || 'Nothing there to stick it on'); }
    else {
      audio.place(); coach('placed');
      if (take.length < spots.length) toast(`${ok} of ${spots.length} placed: ${J.kit.can(tool).why.toLowerCase() || 'that is all there is'}`);
      else if (ok < ids.length) toast(`${ok} placed. ${r.why}`);
      else if (ok > 1) toast(`${ok} ${name}s placed as one group: one fuse, one tap to take them off`, 'good');
      pick('charge', first);
    }
    if (!J.kit.can(tool).ok) app.tool = '';
    screens.tools(); screens.money();
    return ok;
  }
  app.placeGroup = placeGroup;
  /** What a line drawn across the screen would take: every column it goes through (also the ones behind), else the parts in front. */
  function lineSpots(x0, y0, x1, y1) {
    const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6)), front = new Map(), cols = new Map(), tool = app.tool;
    for (let i = 0; i <= n; i++) {
      const all = []; view.pick(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, all); if (!all.length) continue;
      all.sort((a, b) => a.t - b.t);
      if (!front.has(all[0].piece)) front.set(all[0].piece, all[0]);
      if (tool === 'cutter') for (const h of all) if (h.tag === 'column' && !cols.has(h.piece)) cols.set(h.piece, h);
    }
    let spots = [...(cols.size ? cols : front).values()];
    // charges break what is round them: one every two metres is plenty
    if (tool !== 'cutter') { const keep = []; for (const s of spots) if (!keep.some(k => Math.hypot(k.at[0] - s.at[0], k.at[1] - s.at[1], k.at[2] - s.at[2]) < 2)) keep.push(s); spots = keep; }
    return spots.slice(0, 60);
  }
  const lineOk = () => canPlay() && MANY.has(app.tool) && app.multi === 'line' && !app.job.result;
  function lineStart(x, y) { if (!lineOk()) return false; const hit = view.pick(x, y); return !!hit?.piece && hit.kind === 'part'; }
  function onLine(x0, y0, x1, y1, done) {
    if (x0 == null || !lineOk()) { view.preview(null); screens.line(null); return; }
    const spots = lineSpots(x0, y0, x1, y1), J = app.job, t = tools[app.tool];
    if (done) { view.preview(null); screens.line(null); if (spots.length) placeGroup(app.tool, spots); else { audio.deny(); toast('The line crossed nothing to stick it on'); } return; }
    const can = app.sandbox ? spots.length : Math.min(spots.length, J.kit.counts[app.tool] ?? Infinity, Math.floor(J.kit.left() / t.price));
    view.preview(spots.map((s, i) => ({ ...s, ok: i < can }))); view.ghost(null);
    screens.line([x0, y0, x1, y1], spots.length ? `${spots.length} ${spots.length === 1 ? t.short.toLowerCase() : `${t.short.toLowerCase()}s`}${app.sandbox ? '' : ` · $${Math.round(Math.min(can, spots.length) * t.price).toLocaleString('en-US')}`}${can < spots.length ? ` · only ${can} left` : ''}` : 'Nothing here');
  }
  function hover(x, y) {
    if (!canPlay() || !app.tool || app.job.result) { view.ghost(null); view.tying(null); return; }
    const hit = view.pick(x, y);
    view.ghost(hit, app.tool === 'rope' ? !!hit : !!hit?.piece);
    if (app.tool === 'rope' && app.rope && hit) view.tying(app.rope.at, hit.at); else view.tying(null);
  }

  // ---- moving between screens
  app.go = mode => {
    stopHolds(); app.mode = mode; app.replaying = null; app.still = 0;
    if (mode === 'title') { screens.titleScreen(); attract(); }
    if (mode === 'jobs') screens.jobs();
    screens.show(mode); view.resize();
  };
  /** Behind the title and the job list: a site turning slowly. */
  async function attract() {
    const level = app.jobs.find(j => j.id === (app.save.last || 'glasstower')) || app.jobs[0];
    if (app.job?.level === level && !app.job.acted && !app.job.result) { view.cam.auto = app.job.loading ? 0 : 0.06; view.showGoals(false); return; }
    const J = app.job = { level, kit: createKit({ tools: null, budget: Infinity }, tools), loading: true, attract: true, craneRan: {}, rec: null };
    app.sandbox = null; app.sel = null; app.tool = '';
    // (before the physics is ready: the same site's sky, ground and city, standing still, without its building)
    const early = !link.isReady;
    if (early) { view.reset(stageOf(level)); frameAttract(); view.cam.auto = 0; }
    const m = await link.load(siteOf(level), { ...T }); if (app.job !== J) return;
    const still = early ? snapshot() : null;
    buildScene(level, m); view.showGoals(false); J.loading = false;
    frameAttract(); view.cam.auto = 0.06;
    if (still) fadeFrom(still);
  }
  function frameAttract() { view.frame(view.siteBounds(), { snap: true, yaw: 0.7, pitch: 0.16 }); view.cam.tDist *= 0.9; view.cam.dist = view.cam.tDist; }
  /** A copy of the picture as it is now, to lay over the canvas and fade away. */
  function snapshot() {
    view.update(0);
    const c = document.createElement('canvas'); c.className = 'gf-fade'; c.width = canvas.width; c.height = canvas.height; c.getContext('2d').drawImage(canvas, 0, 0);
    return c;
  }
  function fadeFrom(still) {
    view.warm(); canvas.after(still);
    still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 400, fill: 'forwards' }).onfinish = () => still.remove();
  }

  app.act = (name, data = {}) => {
    const J = app.job, fromKey = data.from === 'key';
    if (app.waiting) return false;                                  // (the loading screen is up: nothing under it answers)
    switch (name) {
      case 'play': audio.unlock(); audio.tick(true); return app.startJob(app.nextJob().id);
      case 'job': audio.unlock(); audio.tick(true); return app.startJob(data.job);
      case 'begin': audio.unlock(); audio.tick(true); screens.brief(null); coach('start'); if (!app.save.helped && app.jobs.indexOf(J.level) === 0) { app.save.helped = true; app.persist(); } view.resize(); return true;
      case 'next': { const nx = app.jobs[app.jobs.indexOf(J.level) + 1]; audio.tick(true); if (!nx || !openJobs(app.jobs, app.save).has(nx.id)) return app.act('jobs'); return app.startJob(nx.id); }
      case 'jobs': audio.tick(); windows.closeAll(); app.chapter = data.all ? null : (inJob() && J && !J.attract ? J.level.chapter : app.save.last ? app.jobs.find(j => j.id === app.save.last)?.chapter ?? null : null); return app.go('jobs');
      case 'chapter': audio.tick(true); app.chapter = data.chapter; screens.jobs(); return true;
      case 'act': audio.tick(); app.actShown = Number(data.n) || 1; screens.jobs(); return true;
      case 'jobs-back': audio.tick(); if (app.chapter != null && app.chapters.length > 1) { app.chapter = null; screens.jobs(); return true; } return app.go('title');
      case 'title': audio.tick(); windows.closeAll(); return app.go('title');
      case 'sandbox': audio.unlock(); audio.tick(true); windows.closeAll(); return app.startJob(data.site || app.save.sandbox || 'office', { sandbox: true });
      case 'sites': return openSites(app);
      case 'board': audio.tick(); windows.find('menu')?.close(); return app.openBoard(data.job);
      case 'watch': audio.tick(); return watchOn();
      case 'goals': audio.tick(); screens.goalList(); return true;
      case 'goalfocus': audio.tick(); screens.goalList(false); screens.focusTag(data.building); return true;   // (the list closes so the lit building is seen)
      case 'view': { const sd = selData(), list = viewsOf(sd); if (!list) return false; const now = app.sel.view || list[0], next = list[(list.indexOf(now) + 1) % list.length]; app.sel.view = next; (app.save.views ||= {})[viewKey(sd)] = next; app.persist(); view.camView({ kind: sd.kind, id: sd.id, mode: next }); audio.tick(); toast(`View: ${VIEW_NAMES[next]}`); screens.ctx(selData()); return true; }
      case 'details': { audio.tick(); const el = document.querySelector('[data-brief]'); const on = el.classList.toggle('open'); el.querySelector('[data-act="details"]')?.setAttribute('aria-expanded', on); el.querySelector('[data-act="details"] span').textContent = on ? 'Less' : 'See details'; if (on) el.querySelector('.gf-brief-more')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); return true; }
      case 'play-job': audio.tick(true); return app.startJob(data.job || J?.level.id);
      case 'restart': if (!inJob() || !J) return false; audio.tick(); document.activeElement?.blur?.(); return app.startJob(J.level.id, { sandbox: !!app.sandbox, brief: false });
      case 'menu':
        if (fromKey && app.overlayAtKey) return false;                // Esc closed a window: that press is spent
        if (windows.count()) { windows.closeAll(); return true; }
        if (app.mode === 'boot' || document.querySelector(SHARED_DIALOGS)) return false;
        if (fromKey && inJob() && (app.rope || app.tool || app.sel)) return app.act('deselect');      // Esc puts the tool down first
        if (fromKey && inJob() && J && !J.result && screens.briefOpen()) return app.act('jobs');       // R5: Esc on the job card goes back to the Jobs list
        stopHolds(); document.activeElement?.blur?.(); openMenu(app); return true;
      case 'settings': return openSettings(app);
      case 'help': return openHelp(app);
      case 'news': return news.open();
      case 'credits': return credits.open();
      case 'report': windows.find('menu')?.close(); return openReport({ reporter, open: windows.open, sendIcon: icon('bug', 18) });
      case 'lag': windows.find('menu')?.close(); return openLagReport({ reporter, lag, open: windows.open, renderer: view.renderer, settings: { ...app.save.settings, qualityNow: view.quality }, frameCap: app.save.settings.fps, extra: { simMs: Math.round(app.simMs * 10) / 10, counts: app.counts, fx: view.counts() } });
      case 'clear':
        return ask({ title: 'Clear progress?', text: 'Every star is forgotten on this device. Settings stay.', ok: 'Clear', cancel: 'Keep', danger: true }).then(yes => {
          if (!yes) return; const keep = app.save.settings; app.save = blankSave(); app.save.settings = keep; app.settings = keep; app.persist(); windows.closeAll(); toast('Progress cleared'); app.go('title');
        });
      default: break;
    }
    if (!canPlay() && !(name === 'replay' || name === 'replay-skip' || name === 'replay-speed')) return false;
    switch (name) {
      case 'tool': { const id = data.tool || ''; if (id && !app.sandbox && J.level.tools?.[id] == null) return false; if (id) { const c = J.kit.can(id); if (!c.ok) { audio.deny(); toast(c.why); return false; } } app.tool = app.tool === id ? '' : id; app.rope = null; view.tying(null); view.ghost(null); if (app.tool) { pick(null); coach('tool'); } audio.tick(); screens.tools(); return true; }
      case 'tool-step': { const have = ['', ...TOOL_ORDER.filter(id => app.sandbox || J.level.tools?.[id] != null)], i = have.indexOf(app.tool); return app.act('tool', { tool: have[(i + data.d + have.length) % have.length] || '' }) || app.act('tool', { tool: '' }); }
      case 'multi': { if (!MULTI.includes(data.mode)) return false; app.multi = data.mode; audio.tick(); screens.tools(); return true; }
      case 'multi-step': return MANY.has(app.tool) ? app.act('multi', { mode: MULTI[(MULTI.indexOf(app.multi) + 1) % MULTI.length] }) : false;
      case 'deselect': app.tool = ''; app.rope = null; view.tying(null); view.ghost(null); pick(null); screens.tools(); return true;
      case 'pick': if (app.tool) { app.tool = ''; app.rope = null; view.tying(null); view.ghost(null); screens.tools(); } pick(data.kind, Number(data.id) || data.id); return true;
      case 'detonate': { if (J.result) return false; if (data.from !== 'ui' && app.sel?.kind === 'crane' && app.aim) return app.act('swing'); if (data.from !== 'ui' && app.sel?.kind === 'vehicle') return app.act('vprimary'); const n = view.extras.charges.filter(c => !c.armed).length; if (!n) { if (data.from !== 'ui') { audio.deny(); toast('Place a charge first'); } return false; } J.acted = true; J.goes++; app.tool = ''; view.ghost(null); send({ type: 'detonate' }); coach('armed'); return true; }
      case 'fuse': { const s = selData(); if (s?.kind !== 'charge' || s.data.armed) return false; const d = Math.max(0, Math.min(T.maxDelay, Math.round((s.data.delay + Number(data.d)) * 2) / 2)); audio.tick(d > s.data.delay); send({ type: 'delay', id: s.id, delay: d }).then(() => screens.ctx(selData())); return true; }
      case 'remove': { const s = selData(); if (!s) return false; if (s.kind === 'charge' && !s.data.armed) { send({ type: 'unplace', id: s.id }).then(kinds => { if (kinds) { for (const k of kinds) J.kit.refund(k); screens.tools(); screens.money(); } }); pick(null); return true; } if (s.kind === 'rope' && s.data.placed && !s.data.used) { send({ type: 'unrope', id: s.id }).then(ok => { if (ok) { J.kit.refund('rope'); screens.tools(); screens.money(); } }); pick(null); return true; } return false; }
      case 'cut': { const s = selData(); if (s?.kind !== 'rope') return false; J.acted = true; send({ type: 'cut', id: s.id }); pick(null); return true; }
      case 'winch': { const s = selData(); if (s?.kind !== 'rope') return false; const on = data.on !== false && data.on !== 'false'; send({ type: 'winch', id: s.id, dir: on ? Number(data.dir) : 0 }); audio.motor(on); if (on) J.acted = true; return true; }
      case 'crane': { const s = selData(); if (s?.kind !== 'crane') return false; const on = data.on !== false && data.on !== 'false'; if (on && !app.sandbox && J.kit.left() <= 0) { audio.deny(); toast('No money left for crane time'); return false; } const ax = k => (data[k] != null ? (on ? Number(data[k]) : 0) : undefined), sl = ax('slew'); send({ type: 'crane', id: s.id, slew: sl ? view.craneSlew(s.id, sl) : sl, hoist: ax('hoist'), trolley: ax('trolley') }); audio.motor(on); return true; }
      case 'power': { if (app.sel?.kind === 'vehicle') { app.power = Math.max(0, Math.min(POWERS.length - 1, app.power + Number(data.d))); audio.tick(Number(data.d) > 0); screens.ctx(selData()); return true; } app.power = Math.max(0, Math.min(POWERS.length - 1, app.power + Number(data.d))); audio.tick(Number(data.d) > 0); if (app.aim && app.sel?.kind === 'crane') aimAt(app.aim, true); screens.ctx(selData()); return true; }
      case 'swing': {
        const s = selData(); if (s?.kind !== 'crane' || J.result) return false;
        if (!app.aim) { audio.deny(); toast('Tap where the ball should hit first'); return false; }
        if (s.data.phase) return false;
        if (!app.sandbox && J.kit.left() <= 0) { audio.deny(); toast('No money left for crane time'); return false; }
        J.acted = true; send({ type: 'craneSwing', id: s.id, at: app.aim.at, normal: app.aim.normal, power: POWERS[app.power].power }).then(ok => { if (!ok) { audio.deny(); toast(app.why || 'The crane cannot do that'); } else audio.motor(true); });
        return true;
      }
      case 'leave': pick(null); view.frame(view.siteBounds(), {}); return true;
      case 'vtool': { const s = selData(); if (s?.kind !== 'vehicle' || !s.def.arm || s.def.arm.heads.length < 2) return false; send({ type: 'vact', id: s.id, action: 'head' }).then(h => { if (h) toast(h === 'shears' ? 'Shears: they cut steel and wood' : 'Breaker: it breaks concrete and brick, and bends steel'); }); audio.tick(true); return true; }
      case 'vprimary': {
        const s = selData(); if (s?.kind !== 'vehicle' || J.result) return false;
        if (!app.sandbox && J.kit.left() <= 0) { audio.deny(); toast('No money left to hire it'); return false; }
        if (s.def.crane) { if (s.data.phase) return false; J.acted = true; send({ type: 'vact', id: s.id, action: 'swing', at: app.aim?.kind === 'vehicle' && app.aim.id === s.id ? app.aim.at : undefined, power: POWERS[app.power].power }).then(ok => { if (!ok) { audio.deny(); toast(app.why || 'It cannot swing from here'); } else audio.motor(true); }); return true; }
        if (s.def.bed) { send({ type: 'vact', id: s.id, action: 'load' }).then(n => { if (!n) { audio.deny(); toast(app.why || 'No rubble in front of the truck'); } else { audio.place(); toast(`${n} ${n === 1 ? 'piece' : 'pieces'} loaded`, 'good'); } }); return true; }
        return false;
      }
      case 'vhoist': { const s = selData(); if (s?.kind !== 'vehicle' || !s.def.crane) return false; const on = data.on !== false && data.on !== 'false'; send({ type: 'vact', id: s.id, action: 'hoist', dir: on ? Number(data.dir) : 0 }); audio.motor(on); return true; }
      case 'drop': { const s = selData(); if (s?.kind !== 'crane') return false; J.acted = true; send({ type: 'drop', id: s.id }).then(() => screens.ctx(selData())); return true; }
      case 'slow': app.slow = !app.slow; screens.slow(app.slow); audio.tick(app.slow); return true;
      case 'frame': view.frame(view.siteBounds(), {}); audio.tick(); return true;
      case 'replay': return startReplay();
      case 'replay-skip': endReplay(); return true;
      case 'replay-speed': app.replaySpeed = (app.replaySpeed || 1) === 1 ? 2 : 1; if (app.replaying) app.replaying.speed = app.replaySpeed; screens.replaySpeed(app.replaySpeed); audio.tick(); return true;
      default: return false;
    }
  };

  const input = app.input = createInput({ canvas, view, active: () => (canPlay() || (app.replaying && !overlay())), act: (n, d) => app.act(n, d), onTap: (x, y) => { if (app.replaying) endReplay(); else tap(x, y); }, onHover: hover, lineStart, onLine, driving: () => canPlay() && app.sel?.kind === 'vehicle', onDevice: d => screens.setDevice(d), onTouch: () => audio.unlock() });
  addEventListener('pointerdown', () => audio.unlock(), true);
  createPadNav({ layers: `${SHARED_LAYERS}, .uk-win`, busy: () => canPlay() || !!app.replaying, back: () => { const w = windows.top(); if (w) { w.close(); return true; } if (app.mode === 'jobs') { app.act('jobs-back'); return true; } if (inJob() && screens.cardOpen() && !app.job?.result) { app.act('jobs'); return true; } return false; } });
  tunePanel({ game: 'girderfall', tuning: T });
  document.addEventListener('visibilitychange', () => { audio.hush(document.hidden); if (document.hidden) stopHolds(); });
  addEventListener('resize', () => { app.still = 0; view.resize(); });

  // ---- frames
  let last = performance.now(), slowSince = 0, heldKeys = '';
  const recent = [];
  function frame(now) {
    requestAnimationFrame(frame);
    const cap = overlay() ? 30 : app.save.settings.fps;
    if (now - last < 1000 / cap - 3) { lag.skip(); return; }
    // The job list covers the site behind it with a blurred sheet: after a few frames the picture is left as it is,
    // so a phone doesn't draw (and step) a hidden 3D scene 60 times a second while someone reads the list.
    if (app.mode === 'jobs' && !app.replaying && !app.job?.loading) { if (app.still >= 3) { last = now; lag.skip(); return; } app.still++; } else app.still = 0;
    const raw = now - last, dt = Math.min(0.05, Math.max(0.001, raw / 1000));
    last = now;
    lag.begin(now); audio.tickPour(dt);
    input.frame(dt);
    const J = app.job;
    if (J && !J.loading) {
      if (app.replaying) tickReplay(dt);
      else if (!overlay() || J.attract) link.advance(dt * (app.slow ? T.slowmo : 1));
      // held keys steer what is picked: a crane (swing, rope) or a rope (pull in, let out)
      const s = canPlay() ? selData() : null, ax = input.axis, sig = s ? `${s.kind}:${s.id}:${ax.x}:${ax.y}:${ax.lift}` : '';
      if (sig !== heldKeys && !screens.holding()) {
        heldKeys = sig;
        if (s?.kind === 'vehicle') { /* driven below */ }
        else if (s?.kind === 'crane') { const on = !!(ax.x || ax.y || ax.lift) && (app.sandbox || J.kit.left() > 0); if (!ax.x) app.slewDir = 0; else if (!app.slewDir) app.slewDir = view.craneSlew(s.id, 1); link.act({ type: 'crane', id: s.id, slew: on ? ax.x * app.slewDir : 0, trolley: on ? ax.y : 0, hoist: on ? -ax.lift : 0 }); audio.motor(on); }
        else if (s?.kind === 'rope') { link.act({ type: 'winch', id: s.id, dir: ax.x }); audio.motor(!!ax.x); if (ax.x) J.acted = true; }
      }
      // a machine that is picked is driven: the stick (or W A S D, or the left stick of a controller) moves it, the second stick its boom
      const drv = canPlay() && !J.result ? selData() : null;
      if (drv?.kind === 'vehicle') {
        const st = screens.sticks(), q = v => Math.round(Math.max(-1, Math.min(1, v)) * 10) / 10, broke = !app.sandbox && J.kit.left() <= 0;
        const c = broke ? { throttle: 0, steer: 0, boom: 0, reach: 0, work: false } : { throttle: q(ax.y + st.ly), steer: q(ax.x + st.lx), boom: q(ax.boom + ax.lift + st.ry), reach: q(ax.reach + st.rx), work: !!(ax.work || st.work) };
        const sig = `${drv.id}:${c.throttle}:${c.steer}:${c.boom}:${c.reach}:${c.work}`;
        if (sig !== app.ctl) { app.ctl = sig; link.act({ type: 'drive', id: drv.id, ...c }); audio.motor(!!(c.throttle || c.steer || c.boom || c.reach || c.work)); }
      } else if (app.ctl) { app.ctl = ''; }
      if (inJob() && !app.replaying) { screens.marks(view.extras, view, app.sel); const sd = selData(); if (app.sel && !sd) { app.sel = null; screens.ctx(null); } else if (sd) screens.ctx(sd); }
      if (inJob()) screens.tags(view, J.verdict, J.goes > 0 || J.moved || view.cam.dist < 24);   // (after the marks: labels keep off their buttons)
      screens.cursor(input.cursor.x, input.cursor.y, input.cursor.on && canPlay());
    }
    lag.mid();
    view.update(dt, now);
    lag.end();
    // Auto quality: a run of slow frames steps the picture down once, and says so
    if (app.save.settings.quality === 'auto' && !document.hidden && raw < 250) {
      recent.push(raw); if (recent.length > 90) recent.shift();
      const mid = recent.length >= 60 ? [...recent].sort((a, b) => a - b)[recent.length >> 1] : 0, limit = Math.max(24, 1000 / cap + 7);
      if (mid > limit) slowSince ||= now; else slowSince = 0;
      if (slowSince && now - slowSince > 2500 && view.quality !== 'low') { app.autoQuality = view.quality === 'high' ? 'medium' : 'low'; applySettings(); recent.length = 0; slowSince = 0; toast('Picture quality lowered to keep things smooth'); }
    }
    app.frameMs = raw; app.frames.push(raw); if (app.frames.length > 900) app.frames.shift();
    if (app.save.settings.frameTime && now - (app.ftAt || 0) > 500) { app.ftAt = now; const f = app.frames.slice(-120).sort((a, b) => a - b); screens.frameTimeShow?.({ median: f[f.length >> 1], slow: f[Math.floor(f.length * 0.95)], draws: view.stats.draws, tris: view.stats.tris }); }
  }
  bootEl.remove();
  app.go('title');
  requestAnimationFrame(frame);
}

function eyeState() {
  const J = app.job, v = app.view, ex = v?.extras || { ropes: [], charges: [], cranes: [] };
  const r1 = x => Math.round(x * 10) / 10, v_screen = x => { const p = v?.vehicleAt?.(x.id); return p ? v.project(p).map(Math.round) : null; };
  return {
    mode: app.mode, build: BUILD, job: J?.level.id || null, sandbox: app.sandbox, loading: !!J?.loading, tool: app.tool, multi: app.multi, sel: app.sel, slow: app.slow, replaying: !!app.replaying, replay: app.replaying ? { t: r1(app.replaying.t), end: r1(app.replaying.end), speed: app.replaying.speed, slow: app.replaying.slow.map(s => s.map(r1)) } : null,
    spent: J?.kit?.spent ?? 0, budget: J?.kit?.budget === Infinity ? null : J?.kit?.budget ?? null, counts: J?.kit ? { ...J.kit.counts } : null,
    result: J?.result ? { won: J.result.won, lost: J.result.lost, stars: J.result.stars, spent: J.result.spent } : null,
    stats: J?.stats ? Object.fromEntries(Object.entries(J.stats).map(([k, s]) => [k, { above: Math.round(s.above * 100) / 100, standing: Math.round(s.standing * 100) / 100, top: r1(s.top) }])) : null,
    time: r1(J?.time || 0), quiet: J?.quiet || 0, acted: !!J?.acted, simMs: r1(app.simMs), sim: app.counts || null, quality: v?.quality, look: v?.look, device: app.screens?.dev, frameMs: r1(app.frameMs || 0),
    windows: app.windows?.count() || 0, card: app.screens?.cardOpen() || false, fx: v?.counts(), draws: v?.stats.draws, tris: v?.stats.tris, sounds: { ...app.audio?.played }, audio: !!app.audio?.running,
    charges: ex.charges.map(c => ({ id: c.id, kind: c.kind, delay: c.delay, armed: c.armed, group: c.group, screen: v.project(c.at).map(Math.round) })),
    ropes: ex.ropes.map(r => ({ id: r.id, len: r1(r.len), tension: r.tension, winch: r.winch, placed: r.placed, crane: r.crane })),
    aim: app.aim ? { at: app.aim.at.map(r1), speed: r1(app.aim.plan?.speed || 0) } : null, power: POWERS[app.power].id,
    vehicles: (ex.vehicles || []).map(v => ({ id: v.id, kind: v.kind, at: v.at.map(r1), heading: Math.round(v.heading * 100) / 100, ran: r1(v.ran), busy: v.busy, load: v.load, head: v.head?.map(r1) || null, headKind: v.headKind, ext: r1(v.ext), elev: Math.round(v.elev * 100) / 100, phase: v.phase, screen: v_screen(v) })),
    cranes: ex.cranes.map(c => ({ id: c.id, phase: c.phase, swings: c.swings, ball: c.ball?.map(r1), radius: r1(c.radius || 0), angle: Math.round(c.angle * 100) / 100, ran: r1(c.ran), rope: r1(c.rope), dropped: c.dropped })),
    stars: Object.fromEntries(Object.entries(app.save?.jobs || {}).map(([k, r]) => [k, r.stars])),
  };
}
