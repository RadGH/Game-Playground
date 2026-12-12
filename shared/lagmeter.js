// The lag recorder (shared since 2026-12-10; made for Oathwild, owner 2026-11-26: "severe stalls/lag on desktop … How
// can we capture that info to investigate?"; Realm Kit uses it too). Always on and cheap: the last two minutes of frame
// times, and every stall (a frame of 50 ms or more) with what was going on in it, so a "Send a lag report" (Oathwild's
// ☰ menu, ui/win-lag.js; Realm Kit's panel) carries real evidence.
//
//   const lag = createLagMeter(app, view)       once per world. view = { renderer }; app is optional: app.play.me() → { x, z }
//                                               (where the player stands), app.settings (graphics settings) go into reports
//   lag.onStall = row => …                      (optional) called after each real stall (not a hidden-tab gap)
//   lag.begin(t)  … game update …  lag.mid()  … view.render() …  lag.end()       (every frame)
//   lag.skip()                                  a frame the page itself held back (its frame-rate cap or idle rate, Realm
//                                               Kit R6): call it in place of begin…end. The wait is not lag: the next drawn
//                                               frame is timed from the last held-back one, so a 20 fps idle rate no longer
//                                               shows as a stream of 50 ms "stalls" (lag report #319) and the median / p95 /
//                                               p99 are the frames' real cost. A held-back tick that itself came late (the
//                                               browser busy, a memory clean-up) still counts: the drawn frame is at least
//                                               that long.
//   lag.note('what')                            mark an event in the current frame (a tile built, a model loaded…)
//   lag.summary()                               the short numbers (every bug report carries them too)
//   lag.report()                                the whole record for a lag report (≈ 40 KB of JSON)
//
// What a stall row says (each one helps point at a cause):
//   ms / update / render   the frame, the game's own work (input, network, sim, HUD) and the drawing of the picture
//   programs               new shader programs compiled this frame (a shader compile is the classic 100-500 ms stall)
//   geometries / textures  new GPU buffers or pictures uploaded this frame (a model or a ground tile loaded)
//   heapMB                 the change in memory (a big drop = the browser cleaning up memory: a "GC" pause)
//   calls / tris           draw calls and triangles that frame (a sudden jump = a lot of new things in view)
//   notes                  events other code marked with lag.note()
//   outside                ms of the frame spent OUTSIDE our update + render: the browser busy elsewhere (a canvas
//                          flush, an image decode, the GPU, another task such as a model finishing loading)
//   scripts                Chrome only: the scripts that ran long in that frame (long-animation-frame timing). Chrome
//                          hands these over AFTER the frame, so they are matched to the stall when the report is made
//                          (until 2026-11-27 they were looked up at once and were always empty)
//   loaf                   Chrome only: that frame's blocking ms and its non-script part (canvas / style / GPU work)
//   newPrograms            the names of the shaders compiled in that frame (which material cost the compile)
//   gap                    true when the page was hidden or the tab was in the background (not a real stall)

const SEC = 120, CAP = SEC * 75;                      // two minutes at up to 75 frames a second
const STALL_MS = 50, KEEP_STALLS = 200;

export function createLagMeter(app, view) {
  const renderer = view.renderer;
  const ms = new Float32Array(CAP), up = new Float32Array(CAP);
  let n = 0, head = 0;                               // ring buffer of frame times (total, update)
  const stalls = [];
  const notes = [];
  let t0 = 0, tMid = 0, lastEnd = 0, hiddenAt = 0, skipWorst = 0;
  let last = snapInfo(); last.progList = last.progs.slice();
  const started = performance.now();
  const scripts = [];                                // long-animation-frame entries (Chrome 123+)
  let po = null;

  try {
    po = new PerformanceObserver(list => {
      for (const e of list.getEntries()) {
        if (e.duration < STALL_MS) continue;
        const sc = (e.scripts || []).map(s => ({ ms: Math.round(s.duration), fn: s.sourceFunctionName || '', src: shortSrc(s.sourceURL), kind: s.invokerType || '', by: String(s.invoker || '').slice(0, 60) }));
        scripts.push({ at: e.startTime, end: e.startTime + e.duration, ms: Math.round(e.duration), blocking: Math.round(e.blockingDuration || 0),
          scriptMs: sc.reduce((a, x) => a + x.ms, 0), s: sc.sort((a, b) => b.ms - a.ms).slice(0, 4) });
        if (scripts.length > 300) scripts.shift();
      }
    });
    po.observe({ type: 'long-animation-frame', buffered: false });
  } catch { /* not Chrome: the stall rows still carry everything else */ }
  const doc = typeof document !== 'undefined' ? document : { hidden: false };
  const onVis = () => { if (doc.hidden) hiddenAt = performance.now(); };
  if (typeof addEventListener === 'function') addEventListener('visibilitychange', onVis);

  function snapInfo() {
    const i = renderer?.info || {};
    return { programs: i.programs?.length ?? 0, progs: i.programs || [], geometries: i.memory?.geometries ?? 0, textures: i.memory?.textures ?? 0,
      heap: performance.memory ? performance.memory.usedJSHeapSize / 1048576 : null };
  }

  /** Chrome's long-frame entries arrive after the frame: match each stall to the entries that overlap it now. */
  function withScripts(rows) {
    return rows.map(r => {
      if (r.t == null) return r;
      const { t, ...row } = r;
      const hit = scripts.filter(s => s.end > t - r.ms - 5 && s.at < t + 5);
      if (!hit.length) return row;
      row.scripts = hit.flatMap(s => s.s).sort((a, b) => b.ms - a.ms).slice(0, 4);
      const blocking = hit.reduce((a, s) => a + s.blocking, 0), sc = hit.reduce((a, s) => a + s.scriptMs, 0);
      row.loaf = { blocking, scriptMs: sc, notScriptMs: Math.max(0, hit.reduce((a, s) => a + s.ms, 0) - sc) };
      return row;
    });
  }

  const lag = {
    capMs: 0,                                           // the frame interval the frame-rate limit draws at now (play.js)
    held: 0,                                            // frames held back by the page's own cap (skip())
    begin(t) { t0 = performance.now(); },
    skip() {
      const now = performance.now();
      if (lastEnd) skipWorst = Math.max(skipWorst, now - lastEnd);
      lastEnd = now; lag.held++;
    },
    mid() { tMid = performance.now(); },
    note(what) { notes.push({ at: performance.now(), what: String(what).slice(0, 80) }); if (notes.length > 400) notes.shift(); },
    end() {
      const now = performance.now();
      // wall time since the last frame ended (or the last tick the page held back) = what the player felt
      const frame = lastEnd ? Math.max(now - lastEnd, skipWorst) : 16.7;
      lastEnd = now; skipWorst = 0;
      const update = (tMid || now) - t0;
      ms[head] = frame; up[head] = update; head = (head + 1) % CAP; n = Math.min(CAP, n + 1);
      const info = snapInfo();
      if (frame >= STALL_MS && now - started > 1500) {
        // (a frame held back on purpose — the frame-rate limit while hidden / unfocused / under a window, P1 — is a gap too)
        const gap = doc.hidden || (hiddenAt && now - hiddenAt < frame + 50) || (lag.capMs >= 30 && frame < lag.capMs + 50);
        const ri = renderer?.info?.render || {};
        const me = app?.play?.me?.() ?? null;
        const row = {
          at: Math.round((now - started) / 100) / 10, ms: Math.round(frame), update: Math.round(update), render: Math.round(now - (tMid || now)),
          programs: info.programs - last.programs, geometries: info.geometries - last.geometries, textures: info.textures - last.textures,
          heapMB: info.heap != null && last.heap != null ? Math.round((info.heap - last.heap) * 10) / 10 : null,
          calls: ri.calls ?? null, tris: ri.triangles ?? null,
          notes: notes.filter(x => x.at > now - frame - 5).map(x => x.what),
          scripts: [], t: now, outside: Math.max(0, Math.round(frame - update - (now - (tMid || now)))),
          where: me ? [Math.round(me.x), Math.round(me.z)] : null,
          quality: app?.settings?.quality ?? null,
        };
        if (gap) row.gap = true;
        if (info.programs > last.programs) {
          const had = new Set(last.progList || []);
          // the name and the END of the key too: the light counts and the flag masks (skinned, two-sided, see-through…) are
          // at the end, and they tell which material it was (lag reports #197/#206/#207 only had "basic,highp,srgb,…")
          row.newPrograms = info.progs.filter(p => !had.has(p)).slice(0, 6).map(p => { const k = String(p.cacheKey || ''); return (p.name ? p.name + ' | ' : '') + (k.length > 150 ? k.slice(0, 40) + '…' + k.slice(-110) : k); });
        }
        stalls.push(row); if (stalls.length > KEEP_STALLS) stalls.shift();
        if (!row.gap && lag.onStall) { try { lag.onStall(row); } catch { /* a listener's problem, not the recorder's */ } }
      }
      info.progList = info.programs !== last.programs ? info.progs.slice() : last.progList;
      last = info;
    },
    frames() { const out = []; for (let i = 0; i < n; i++) { const k = (head - n + i + CAP) % CAP; out.push(Math.round(ms[k])); } return out; },
    summary() {
      const f = lag.frames().filter(x => x > 0).sort((a, b) => a - b);
      const real = stalls.filter(s => !s.gap);
      const q = p => f.length ? f[Math.min(f.length - 1, Math.floor(f.length * p))] : null;
      return {
        seconds: Math.round(f.reduce((s, x) => s + x, 0) / 1000), fps: q(0.5) ? Math.round(1000 / q(0.5)) : null,
        frameMs: { median: q(0.5), p95: q(0.95), p99: q(0.99), worst: f[f.length - 1] ?? null },
        stalls: { total: real.length, over100: real.filter(s => s.ms >= 100).length, over250: real.filter(s => s.ms >= 250).length,
          withCompile: real.filter(s => s.programs > 0).length, withUploads: real.filter(s => s.geometries > 0 || s.textures > 0).length,
          withMemoryDrop: real.filter(s => s.heapMB != null && s.heapMB < -8).length, mostlyUpdate: real.filter(s => s.update > s.render).length },
      };
    },
    stalls: () => withScripts(stalls.slice()),
    stop() { try { po?.disconnect(); } catch { /* gone */ } if (typeof removeEventListener === 'function') removeEventListener('visibilitychange', onVis); },
    report() {
      const ri = renderer?.info || {};
      return {
        lag: {
          summary: lag.summary(), stalls: withScripts(stalls.slice(-KEEP_STALLS)), frames: lag.frames(),
          gpu: gpuName(renderer), pixelRatio: renderer?.getPixelRatio?.() ?? null, size: renderer ? [renderer.domElement.width, renderer.domElement.height] : null,
          programs: ri.programs?.length ?? null, geometries: ri.memory?.geometries ?? null, textures: ri.memory?.textures ?? null,
          heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, cores: navigator.hardwareConcurrency || null,
          deviceMemoryGB: navigator.deviceMemory || null, settings: app?.settings ?? null, chromeScripts: scripts.length > 0,
        },
      };
    },
  };
  return lag;
}

function shortSrc(u) { if (!u) return ''; try { const p = new URL(u).pathname; return p.split('/').slice(-3).join('/'); } catch { return String(u).slice(-60); } }
function gpuName(renderer) {
  try { const gl = renderer.getContext(); const ext = gl.getExtension('WEBGL_debug_renderer_info'); return ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER); } catch { return null; }
}
