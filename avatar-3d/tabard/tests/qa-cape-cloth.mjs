// Cape cloth v2 checks (owner F4, 2026-12-03: capes looked stiff; CPU only). For each cape shape (plain cape, mantle,
// split riding cape, hooded cloak) on both bodies, old cloth (v1) vs new cloth on the crowd grid (low) and the player's
// fine grid (high), the body is driven the way a game drives it — the root moves through the world:
//   run      the new run at its planned ground speed, 2.5 s straight      -> how far the hem trails and lifts
//   turn     running, a 180° turn over 0.4 s                               -> how far the hem swings out
//   stop     1.5 s run, then idle 1.6 s                                    -> the hem swings on forward, then settles
//   attacks  slash, chop, overhead2h, thrust2h, poleSpin, spinSweep, bow in place (each with a weapon of its kind)
//   gale     idle in a gale (wind strength 1)
// Every 2nd frame: the share of cape vertices inside the body (the cloth's own body capsules shrunk 1 cm — the same
// count as qa-cape-shots), points gone wild (not finite or > 1.6 m from the chest) and the cloth's own cost (ms per cape
// per frame, timed around cloth.update). Pass = no NaN / wild points, and v2's worst inside-share per cape x body no
// more than POKE_MAX (2 %, the hem's own thickness) or v1's on the same case + 0.5 %.
//   node avatar-3d/tabard/tests/qa-cape-cloth.mjs [numbers|strips|crowd] [port]
//     numbers -> build/qa_capes.json (qa.sh report key capes)
//     strips  -> shots/cape-cloth/strip_<case>.png: run / turn / stop, old vs new, frames every 0.2 s from behind-side
//     crowd   -> cost of 48 caped characters (crowd grid) old vs new, and one hero on the fine grid
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
const [mode = 'numbers', port = '8401'] = process.argv.slice(2);
const PAGE = `http://localhost:${port}/avatar-3d/tabard/index.html`;
const POKE_MAX = 0.02;
const CAPES = (process.env.CAPES || 'cape_wanderer,cape_mantle_frostpine,cape_split_kestrel,cape_hooded_greywatch').split(',');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [];
const HIDE = '.tb-side,header,nav,#loading,.tb-tabs{display:none!important} #stage{position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important}';

/** In the page: helpers on window.__cc (equip a weapon of a kind, run one scenario, measure). */
async function setup(page, body, set = 'highmoor') {
  await page.goto(`${PAGE}?tab=dress&body=${body}&set=${set}&cloth=high&wind=calm`);
  await page.waitForFunction(() => window.__tabard?.ready, null, { timeout: 120000 });
  await page.evaluate(async () => {
    const T = window.__tabard; T.__freeze = true;
    const C = await import('/avatar-3d/tabard/js/cloth.js');
    const { weaponKind } = await import('/avatar-3d/tabard/js/anims-catalog.js');
    const { loadTabardData } = await import('/avatar-3d/tabard/js/tabard.js');
    const D = await loadTabardData();
    const a = T.actors[0];
    const byKind = {};
    for (const [id, it] of Object.entries(D.items.items)) if (it.slot === 'mainhand') { const k = weaponKind(id, it.name); if (!byKind[k]) byKind[k] = id; }
    // time every cloth update (wrapped once per cloth object)
    const cost = { ms: 0, n: 0 };
    const wrap = () => { for (const c of a.debugCloths()) if (!c._timed) { const u = c.update.bind(c); c.update = (dt, ex) => { const t0 = performance.now(); u(dt, ex); cost.ms += performance.now() - t0; cost.n++; }; c._timed = true; } };
    const caps = () => { const out = []; a.group.traverse(o => { if (o.isMesh && /^cape/.test(o.name)) out.push(o); }); return out; };
    function poke() {
      const cl = a.debugCloths()[0]?.colliders?.list || [];
      let inside = 0, n = 0, wild = 0;
      const chest = a.bones.spine_03.getWorldPosition(new (a.group.position.constructor)());
      for (const m of caps()) {
        const p = m.geometry.attributes.position, e = m.matrixWorld.elements;
        for (let i = 0; i < p.count; i += 2) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
          const X = e[0] * x + e[4] * y + e[8] * z + e[12], Y = e[1] * x + e[5] * y + e[9] * z + e[13], Z = e[2] * x + e[6] * y + e[10] * z + e[14];
          n++;
          if (!Number.isFinite(X + Y + Z) || Math.hypot(X - chest.x, Y - chest.y, Z - chest.z) > 1.6) { wild++; continue; }
          for (const c of cl) {
            let cx = c.a[0], cy = c.a[1], cz = c.a[2];
            if (c.b) { const bx = c.b[0] - cx, by = c.b[1] - cy, bz = c.b[2] - cz, L2 = bx * bx + by * by + bz * bz || 1e-9;
              let k = ((X - cx) * bx + (Y - cy) * by + (Z - cz) * bz) / L2; k = Math.max(0, Math.min(1, k)); cx += bx * k; cy += by * k; cz += bz * k; }
            if ((X - cx) ** 2 + (Y - cy) ** 2 + (Z - cz) ** 2 < Math.max(0, c.r - 0.01) ** 2) { inside++; break; }
          }
        }
      }
      return { inside: n ? inside / n : 0, wild };
    }
    /** the hem (lowest grid row) in the body's own frame: how far behind (-z) and how high above the ground, averaged */
    function hem() {
      const c = a.debugCloths()[0]; if (!c) return null;
      const [C, R] = c.grid, V = c.points, inv = a.group.matrixWorld.clone().invert(), v = new (a.group.position.constructor)();
      let back = 0, up = 0;
      for (let i = 0; i < C; i++) { const k = ((R - 1) * C + i) * 3; v.set(V.p[k], V.p[k + 1], V.p[k + 2]).applyMatrix4(inv); back += -v.z; up += v.y; }
      return { back: back / C, up: up / C };
    }
    async function useCape(cape, style, detail) {
      C.CLOTH_STYLE.v = style; await a.equip('back', cape); await a.setClothDetail(detail); wrap();
    }
    async function hold(kind) { await a.equip('offhand', null); await a.equip('mainhand', kind ? byKind[kind] || null : null); wrap(); }
    /** one scenario, stepped at 60 fps; returns its numbers */
    async function scene(name, opts = {}) {
      const x = a._extra, v = x.runSpeed, dt = 1 / 60;
      a.group.position.set(0, 0, 0); a.group.rotation.y = 0; a.group.updateMatrixWorld(true);
      C.setClothWind({ strength: name === 'gale' ? 1 : 0, gust: 0.4, angle: Math.PI / 2 });
      for (const c of a.debugCloths()) c.reset();
      const clip = name === 'run' || name === 'turn' || name === 'stop' ? 'run' : name === 'gale' ? 'idle' : name;
      if (x.preload) await x.preload([clip]);
      a.play('idle', 0); a.update(dt); a.play(clip, 0); a.update(dt);
      if (clip === 'run') x.setCurrentRate(1);
      const T = name === 'run' ? 2.5 : name === 'turn' ? 2.4 : name === 'stop' ? 3.1 : name === 'gale' ? 3 : Math.max(1.2, a.duration() + 0.3);
      cost.ms = 0; cost.n = 0;
      let worst = 0, sum = 0, cnt = 0, wild = 0, yaw = 0, X = 0, Z = 0, stopped = false;
      const hems = [], frames = [];
      for (let f = 0, t = 0; t < T; f++, t += dt) {
        let sp = clip === 'run' ? v : 0;
        if (name === 'turn' && t > 1.0 && t < 1.4) yaw += Math.PI * dt / 0.4;
        if (name === 'stop' && t > 1.5) { sp = 0; if (!stopped) { a.play('idle', 0.2); stopped = true; } }
        X += Math.sin(yaw) * sp * dt; Z += Math.cos(yaw) * sp * dt;
        a.group.position.set(X, 0, Z); a.group.rotation.y = yaw;
        a.update(dt);
        if (opts.snap && opts.snap(t)) frames.push(t);
        if (f % 2) continue;
        const p = poke(); worst = Math.max(worst, p.inside); sum += p.inside; cnt++; wild += p.wild;
        if (t > 0.5) hems.push({ t: +t.toFixed(2), ...hem() });
      }
      const m = k => hems.length ? hems.reduce((s, h) => s + h[k], 0) / hems.length : 0;
      const late = hems.filter(h => h.t > T - 1);
      return { worstIn: +(worst * 100).toFixed(2), meanIn: +(sum / Math.max(1, cnt) * 100).toFixed(2), wild,
        ms: +(cost.ms / Math.max(1, cost.n)).toFixed(3), hemBack: +m('back').toFixed(3), hemUp: +m('up').toFixed(3),
        hemSwing: +(hems.length ? Math.max(...hems.map(h => h.back)) - Math.min(...hems.map(h => h.back)) : 0).toFixed(3),
        hemBackLate: +(late.length ? late.reduce((s, h) => s + h.back, 0) / late.length : 0).toFixed(3) };
    }
    window.__cc = { useCape, hold, scene, C, a, byKind };
  });
}

if (mode === 'numbers') {
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  page.on('pageerror', e => errs.push(e.message));
  const SCENES = [['run', null], ['turn', null], ['stop', null], ['gale', null], ['slash', 'sword'], ['chop', 'haft'], ['overhead2h', 'twohander'],
    ['thrust2h', 'spear'], ['poleSpin', 'spear'], ['spinSweep', 'twohander'], ['bow', 'bow']];
  const rows = [];
  for (const body of (process.env.BODIES || 'male,female').split(',')) {
    await setup(page, body);
    for (const cape of CAPES) for (const [style, detail] of [[1, 'low'], [2, 'low'], [2, 'high']]) {
      for (const [sc, kind] of SCENES) {
        const r = await page.evaluate(async ([cape, style, detail, sc, kind]) => {
          const X = window.__cc; await X.hold(kind); await X.useCape(cape, style, detail);
          const g = X.a.debugCloths()[0]?.grid;
          return { grid: g ? g.join('x') : '', ...(await X.scene(sc)) };
        }, [cape, style, detail, sc, kind]);
        rows.push({ body, cape, cloth: style === 1 ? 'old' : 'new-' + detail, scene: sc, ...r });
      }
      const mine = rows.filter(r => r.body === body && r.cape === cape && r.cloth === (style === 1 ? 'old' : 'new-' + detail));
      console.log(body.padEnd(6), cape.padEnd(22), (style === 1 ? 'old' : 'new-' + detail).padEnd(9), mine[0].grid.padEnd(6),
        'worst in', Math.max(...mine.map(r => r.worstIn)).toFixed(2) + '%', 'ms', (mine.reduce((s, r) => s + r.ms, 0) / mine.length).toFixed(3),
        'run hem back/up', mine[0].hemBack, mine[0].hemUp, 'turn swing', mine[1].hemSwing, 'stop swing', mine[2].hemSwing, 'wild', mine.reduce((s, r) => s + r.wild, 0));
    }
  }
  // pass: no wild points; new cloth's worst inside-share <= max(POKE_MAX, old's same case + 0.5 %)
  const bad = [];
  for (const r of rows) {
    if (r.wild) bad.push(`${r.body}/${r.cape}/${r.cloth}/${r.scene}: ${r.wild} wild points`);
    if (r.cloth === 'old') continue;
    const old = rows.find(o => o.cloth === 'old' && o.body === r.body && o.cape === r.cape && o.scene === r.scene);
    const lim = Math.max(POKE_MAX * 100, (old?.worstIn || 0) + 0.5);
    if (r.worstIn > lim) bad.push(`${r.body}/${r.cape}/${r.cloth}/${r.scene}: ${r.worstIn}% inside (limit ${lim.toFixed(2)}%)`);
  }
  mkdirSync('avatar-3d/tabard/build', { recursive: true });
  writeFileSync('avatar-3d/tabard/build/qa_capes.json', JSON.stringify({ ok: !bad.length && !errs.length, bad, errors: errs, rows }, null, 1));
  console.log('capes:', bad.length ? 'PROBLEMS ' + bad.join(' | ') : 'OK', errs.length ? 'ERRORS ' + errs.join(' | ') : '');
}

if (mode === 'strips') {
  const out = 'avatar-3d/tabard/shots/cape-cloth';
  mkdirSync(out, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 240, height: 300 } });
  page.on('pageerror', e => errs.push(e.message));
  const CASES = (process.env.STRIP_CASES || 'cape_wanderer:male,cape_split_kestrel:female,cape_hooded_greywatch:male').split(',').map(s => s.split(':'));
  for (const [cape, body] of CASES) {
    await setup(page, body, 'nightjar');
    await page.addStyleTag({ content: HIDE }); await page.evaluate(() => window.dispatchEvent(new Event('resize')));
    for (const sc of ['run', 'turn', 'stop']) {
      const rowsOf = {};
      for (const [style, detail, label] of [[1, 'low', 'old'], [2, 'high', 'new']]) {
        const times = sc === 'run' ? [0.6, 0.8, 1.0, 1.2, 1.4, 1.6] : sc === 'turn' ? [0.9, 1.1, 1.3, 1.5, 1.7, 1.9] : [1.4, 1.6, 1.8, 2.0, 2.3, 2.7];
        const tiles = [];
        await page.evaluate(async ([cape, style, detail]) => { const X = window.__cc; await X.hold(null); await X.useCape(cape, style, detail); }, [cape, style, detail]);
        for (const at of times) {
          // replay the scene up to `at` each time (same input, same frames), then shoot from behind-side, camera following
          await page.evaluate(async ([sc, at]) => {
            const X = window.__cc, a = X.a; let stopAt = null;
            await X.scene(sc, { snap: t => { if (stopAt == null && t >= at) { stopAt = t; throw 'stop'; } return false; } }).catch(e => { if (e !== 'stop') throw e; });
            const v = window.__tabard.view, p = a.group.position, yaw = a.group.rotation.y;
            const bx = -Math.sin(yaw), bz = -Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
            v.controls.target.set(p.x, 1.0, p.z);
            v.camera.position.set(p.x + bx * 2.6 + sx * 1.6, 1.45, p.z + bz * 2.6 + sz * 1.6); v.controls.update();
          }, [sc, at]);
          await page.waitForTimeout(120);
          tiles.push({ t: at, b64: (await page.screenshot({ type: 'jpeg', quality: 84 })).toString('base64') });
        }
        rowsOf[label] = tiles;
      }
      const p = await browser.newPage({ viewport: { width: 6 * 202 + 70, height: 100 } });
      const row = (label, tiles) => `<div style="display:flex;gap:2px;align-items:center"><b style="width:66px">${label}</b>${tiles.map(t => `<div style="position:relative"><img src="data:image/jpeg;base64,${t.b64}" width=200 height=250><span style="position:absolute;left:3px;top:2px;background:#000a;padding:1px 3px">${t.t.toFixed(1)} s</span></div>`).join('')}</div>`;
      const what = { run: 'running straight (new run at its own ground speed)', turn: 'running, turning round between 1.0 and 1.4 s', stop: 'running, stopping at 1.5 s' }[sc];
      await p.setContent(`<body style="margin:0;background:#111;color:#eee;font:12px sans-serif"><div style="padding:4px 6px">${cape} · ${body === 'male' ? 'man' : 'woman'} · ${what} · old cloth vs new cloth (fine grid)</div>${row('Old', rowsOf.old)}${row('New', rowsOf.new)}</body>`);
      const file = `${out}/strip_${sc}_${cape.replace('cape_', '')}_${body}.png`;
      await p.screenshot({ path: file, fullPage: true }); await p.close(); console.log('shot', file);
    }
  }
}

if (mode === 'crowd') {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', e => errs.push(e.message));
  await setup(page, 'male');
  const res = await page.evaluate(async capes => {
    const X = window.__cc, C = X.C;
    const { createTabard } = await import('/avatar-3d/tabard/js/tabard.js');
    const sets = ['nightjar', 'stonereach', 'highmoor', 'bellflower'];
    const made = [];
    for (let i = 0; i < 48; i++) {
      const t = await createTabard({ body: i % 2 ? 'female' : 'male', items: [], clip: i % 3 ? 'walk' : 'idle' });
      await t.wearSet(sets[i % 4]); await t.equip('back', capes[i % capes.length]);
      t.group.position.set((i % 8) * 1.2, 0, Math.floor(i / 8) * 1.2); made.push(t);
    }
    const out = {};
    for (const style of [1, 2]) {
      C.CLOTH_STYLE.v = style;
      for (const t of made) await t.setClothDetail('low');
      let cloth = 0, n = 0;
      for (const t of made) for (const c of t.debugCloths()) { const u = c.update.bind(c); c.update = (dt, ex) => { const t0 = performance.now(); u(dt, ex); cloth += performance.now() - t0; n++; }; }
      for (let f = 0; f < 30; f++) for (const t of made) { t.group.position.z += 0.02; t.update(1 / 60); }   // warm
      cloth = 0; n = 0; const t0 = performance.now();
      for (let f = 0; f < 120; f++) for (const t of made) { t.group.position.z += 0.02; t.update(1 / 60); }
      const all = performance.now() - t0;
      out['v' + style] = { capes: made.length, frames: 120, clothMsPerFrame: +(cloth / 120).toFixed(3), clothMsPerCape: +(cloth / Math.max(1, n)).toFixed(4), updateMsPerFrame: +(all / 120).toFixed(2) };
    }
    // one hero on the fine grid
    C.CLOTH_STYLE.v = 2;
    const me = made[0]; await me.setClothDetail('high');
    let ms = 0, n = 0; for (const c of me.debugCloths()) { const u = c.update.bind(c); c.update = (dt, ex) => { const t0 = performance.now(); u(dt, ex); ms += performance.now() - t0; n++; }; }
    for (let f = 0; f < 120; f++) { me.group.position.z += 0.05; me.update(1 / 60); }
    out.heroHigh = { grid: me.debugCloths()[0].grid.join('x'), clothMsPerCape: +(ms / Math.max(1, n)).toFixed(4) };
    return out;
  }, CAPES);
  console.log(JSON.stringify(res, null, 1));
  writeFileSync('avatar-3d/tabard/build/qa_capes_crowd.json', JSON.stringify(res, null, 1));
}
console.log(errs.length ? 'ERRORS ' + errs.join(' | ') : 'no page errors');
await browser.close();
