// Basic-attack swing check (owner report #138): the hero swings each weapon kind at a still dummy in the real game
// scene through the client's own path (look.pressAttack -> actor.act('attack') -> render/swings.js), photographed
// through the stroke. It also measures, in the game: (1) that the trail's head rides the REAL blade tip (the weapon
// held in the hand, this frame) — mean / worst distance over the stroke; (2) shader programs before / after a fight
// (no growth after warm-up: lessons rule 29); (3) the kit's draw calls with three swings at once. LAN dev server only
// (dev-only devTp / devDummy). One browser at a time: flock /tmp/oathwild-browser.lock.
//   node prototypes/oathwild/tests/ui/swing-shots.mjs [--base http://localhost:8401] [--only one_hand,fist] [--repeat 3] [--phone] [--quality low]
// Writes test-results/oathwild-swings[-phone]/<kind>-<n>.png.
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { mkdirSync, readFileSync } from 'node:fs';
const arg = (n, d) => { const i = process.argv.indexOf('--' + n); return i > 0 ? process.argv[i + 1] : d; };
const base = arg('base', 'http://localhost:8401');
const only = arg('only', '') ? arg('only').split(',') : null;
const phone = process.argv.includes('--phone');
// (--out: Playwright suites wipe test-results/ when they start; another helper's run can take the pictures with it)
const out = (arg('out', '') ? arg('out').replace(/\/?$/, '/') : fileURLToPath(new URL(`../../../../test-results/oathwild-swings${phone ? '-phone' : ''}/`, import.meta.url))); mkdirSync(out, { recursive: true });
const data = JSON.parse(readFileSync(new URL('../../data/swing-visuals.json', import.meta.url), 'utf8'));
// one weapon per kind (the server's gear form: base key, subtype, category, two-handed)
const WEAPONS = {
  one_hand: { b: 'arming_sword', s: 'sword', c: 'light' }, blunt: { b: 'mace', s: 'mace', c: 'heavy' },
  two_hand: { b: 'greataxe', s: 'axe2h', c: 'heavy', two: true }, polearm: { b: 'halberd', s: 'polearm', c: 'heavy', two: true },
  dagger: { b: 'dagger', s: 'dagger', c: 'light' }, spear: { b: 'spear', s: 'spear', c: 'light' },
  fist: null, bow: { b: 'shortbow', s: 'bow', c: 'light', two: true },
};

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1280, height: 720 } })).newPage();
const errors = [];
page.on('pageerror', e => { errors.push(e.message); console.log('page error', e.message); });
await page.goto(`${base}/prototypes/oathwild/?quality=${arg('quality', 'low')}`);
await page.waitForFunction(() => window.gameEye?.state().screen === 'title', null, { timeout: 120000 });
await page.evaluate(async () => {
  const app = window.app;
  const c = await app.net.request({ t: 'charNew', name: 'Swing Check', cls: 'warrior', background: 'farmhand', attributes: { str: 15, dex: 12, con: 14, int: 10, wis: 10, cha: 10 }, look: { body: 'male' } }, 'chars');
  const w = await app.net.request({ t: 'worldNew', name: 'Swings', public: false }, 'worlds');
  app.net.world = w.made; app.net.char = c.made;
  const e = await new Promise(res => { const off = app.on('enter', m => { off(); res(m); }); app.net.send({ t: 'join', code: w.made, char: c.made }); });
  app.go('play', { enter: e });
});
await page.waitForFunction(() => window.gameEye.state().me, null, { timeout: 90000 });
await page.evaluate(() => window.app.net.send({ t: 'devTp', x: -330, z: -30 }));
await page.waitForTimeout(6000);
await page.evaluate(() => window.app.net.send({ t: 'devDummy', n: 3 }));
await page.waitForTimeout(3000);
const SLOW = Number(arg('slow', 10));
// the software renderer draws ~1 frame a second: the WORLD's clock (bodies, clips, moves, the kit) runs SLOW x slower
await page.evaluate(k => { const look = window.app.look, u = look.update.bind(look); look.update = dt => u(dt) / k; window.__slow = k; }, SLOW);
const programs0 = await page.evaluate(() => window.app.view.renderer.info.programs?.length ?? -1);
globalThis.__seen = new Set(await page.evaluate(() => (window.app.view.renderer.info.programs || []).map(p => p.name + '#' + p.id)));

/** put a weapon in my hand (the look + the unit info the swing kind is read from) */
async function hold(w) {
  await page.evaluate(w => {
    const app = window.app, S = app.play.S, u = S.units.get(S.meId);
    const gear = { ...(u.info.gear || {}) };
    if (w) gear.weapon = w; else delete gear.weapon;
    delete gear.offhand;
    u.info = { ...u.info, gear };
    app.actors.unit(S.meId, u.info);
  }, w);
  await page.waitForTimeout(4000);
}

const results = [];
let warm = null;
// --repeat N swings each kind N times in a row (does a second swing still follow the blade?)
const repeat = Number(arg('repeat', 1)) || 1;
for (const [kind, w] of Object.entries(WEAPONS).filter(([k]) => !only || only.includes(k)).flatMap(e => Array(repeat).fill(e))) {
  await hold(w);
  const K = data.kinds[kind];
  const ok = await page.evaluate(kind => {
    const app = window.app, p = app.play, S = p.S, me = p.meState(), kit = app.fx.kit;
    if (app.swings.kindOf(S.units.get(S.meId).info.gear) !== kind) return `kind is ${app.swings.kindOf(S.units.get(S.meId).info.gear)}`;
    const foes = p.unitsState().filter(u => u.hostile).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z));
    const f = foes[0];
    const a = app.actors.get(S.meId);
    const face = f ? Math.atan2(f.x - me.x, f.z - me.z) : a.root.rotation.y;
    // see the stroke from the front-left of the hero, a little above
    p.cam.setYaw(face + Math.PI * 0.78); p.cam.state.pitch = 0.32; p.cam.state.wantDist = 4.2;
    window.__t0 = kit.time; window.__track = [];
    const g = a.body.group, holders = a.body.bones.hand_r.children.filter(c => /@/.test(c.name)), holder = holders[holders.length - 1];
    window.__holders = holders.map(h => h.name).join(',');
    // every drawn frame: the trail's tip (the kit effect's 'tip' anchor) next to the real blade tip this frame
    const T = window.THREE_V || (window.THREE_V = {});
    const rec = () => {
      if (kit.time - window.__t0 > 2.5) return;
      // only while the stroke is drawn (after it the ribbon has faded but its sparks keep the effect alive)
      for (const fx of kit.effects) if (fx.pathArc && fx.weapon === g && fx.t <= (fx.pathArc.t1 - fx.pathArc.t0) / fx.pathArc.speed) {
        const tr = fx.tip.clone().applyMatrix4(g.matrixWorld);
        let real = null;
        if (holder) { const b1 = holder.userData.swingBlade?.[1] ?? 0.9; real = tr.clone().set(0, 0, b1).applyMatrix4(holder.matrixWorld); }
        else { real = tr.clone(); a.body.bones[fx.pathArc.path === app.swings.data.kinds.fist_jab.path ? 'hand_l' : 'hand_r'].getWorldPosition(real); }
        // and the grip: where the path says the hand is vs where the weapon's grip is this frame
        const gp = fx.tip.clone(); { const P = fx.pathArc.path, t = fx.pathArc.t0 + fx.t * fx.pathArc.speed; let i = 0; while (i < P.length - 2 && P[i + 1][0] < t) i++; gp.set(P[i][1], P[i][2], P[i][3]).applyMatrix4(g.matrixWorld); }
        const rg = holder ? gp.clone().setFromMatrixPosition(holder.matrixWorld) : gp.clone();
        window.__track.push([kit.time - window.__t0, tr.x, tr.y, tr.z, real.x, real.y, real.z, gp.distanceTo(rg), fx.t]);
      }
      requestAnimationFrame(rec);
    };
    requestAnimationFrame(rec);
    S.units.get(S.meId).drawFacing = face;     // standing still: the hero keeps this facing
    app.look.pressAttack(kind === 'bow' ? 'shoot' : 'swing');
    a.onceUntil = performance.now() + 1e9;   // the clip's hold is on the wall clock, which the slowed world outlasts: hold it (let go below)
    if (kind === 'bow' && f) {   // the arrow the server would send: the kit's arrow from the hand to the dummy
      const h = new a.root.position.constructor(); a.body.bones.hand_r.getWorldPosition(h);
      kit.wait(app.swings.data.kinds.bow.contact).then(() => kit.missile(h, [f.x, app.ground.y(f.x, f.z) + 1.2, f.z], 'arrow', {}));
    }
    // the server's hit (a round trip after the press): the contact burst waits for the blade
    if (f) setTimeout(() => app.swings.event({ t: 'hit', from: S.meId, to: f.id, amount: 20 }), 60);
    return true;
  }, kind);
  if (ok !== true) { console.log(kind.padEnd(9), 'skipped:', ok); continue; }
  const sp = K.speed || 1, t0 = (K.path?.[0][0] ?? K.contact) / sp, tc = K.contact / sp, t1 = (K.path?.at(-1)[0] ?? K.contact + 0.2) / sp;
  const times = K.path ? [t0 + (tc - t0) * 0.6, tc + 0.02, t1 + 0.03] : [tc - 0.05, tc + 0.04, tc + 0.25];
  for (let i = 0; i < times.length; i++) {
    await page.waitForFunction(t => window.app.fx.kit.time - window.__t0 >= t, times[i], { timeout: 600000, polling: 30 });
    await page.screenshot({ path: `${out}${kind}-${i + 1}.png`, timeout: 180000 });
  }
  await page.waitForFunction(() => window.app.fx.kit.time - window.__t0 >= 1.2, null, { timeout: 600000, polling: 100 });
  await page.evaluate(() => { const a = window.app.actors.get(window.app.play.S.meId); a.onceUntil = 0; });
  const r = await page.evaluate(() => {
    const T = window.__track; if (!T.length) return { n: 0 };
    const d = T.map(q => Math.hypot(q[1] - q[4], q[2] - q[5], q[3] - q[6]));
    // the direction the trail ran vs the direction the real tip ran (first to last sample)
    const a = T[0], b = T[T.length - 1];
    const tv = [b[1] - a[1], b[2] - a[2], b[3] - a[3]], rv = [b[4] - a[4], b[5] - a[5], b[6] - a[6]];
    const cos = (tv[0] * rv[0] + tv[1] * rv[1] + tv[2] * rv[2]) / ((Math.hypot(...tv) * Math.hypot(...rv)) || 1);
    return { n: T.length, mean: d.reduce((s, x) => s + x, 0) / d.length, worst: Math.max(...d), cos, grip: T.reduce((s, q) => s + q[7], 0) / T.length, holders: window.__holders, rows: T.filter((q, i) => i % 6 === 0).map(q => [q[8].toFixed(3), q[7].toFixed(2), Math.hypot(q[1] - q[4], q[2] - q[5], q[3] - q[6]).toFixed(2)].join(' ')) };
  });
  results.push([kind, r]);
  console.log(kind.padEnd(9), r.n ? `${r.n} frames, trail tip vs real blade tip: mean ${r.mean.toFixed(2)} m, worst ${r.worst.toFixed(2)} m, same way ${r.cos.toFixed(2)} (1 = exactly); grip off by ${r.grip.toFixed(2)} m` : 'no trail (release flash)');
  if (process.argv.includes('--verbose') && r.n) console.log('          holders', r.holders, '| t grip tip:', r.rows.join(' / '));
  const progs = await page.evaluate(() => (window.app.view.renderer.info.programs || []).map(p => p.name + '#' + p.id));
  if (!warm) warm = progs.length;
  const fresh = progs.filter(x => !globalThis.__seen.has(x));
  if (fresh.length) console.log('          new shader programs:', fresh.join(' | '));
  globalThis.__seen = new Set(progs);
}

// three swings at once (three heroes' worth: three trails on one body + three contact bursts) — the kit's draws
await hold(WEAPONS.one_hand);
const draws = await page.evaluate(async () => {
  const app = window.app, kit = app.fx.kit, S = app.play.S, a = app.actors.get(S.meId), K = app.swings.data.kinds.one_hand;
  const idle = kit.stats().draws;
  const r = app.view.renderer; r.info.autoReset = true;
  for (let i = 0; i < 3; i++) kit.pathSwing(a.body.group, K.visual, { path: K.path, b0: 0.25, b1: 0.95 });
  const p = a.root.position.clone(); p.y += 1.1;
  for (let i = 0; i < 3; i++) kit.impact(p.clone().setX(p.x + i), K.hit, {});
  const t0 = kit.time; await new Promise(ok => { const f = () => (kit.time - t0 >= 0.07 ? ok() : requestAnimationFrame(f)); f(); });
  return { idle, three: kit.stats().draws, frameCalls: r.info.render.calls, particles: kit.stats().particles };
});
const programs1 = await page.evaluate(() => window.app.view.renderer.info.programs?.length ?? -1);
console.log(`kit draws: idle ${draws.idle}, three swings at once ${draws.three} (+${draws.three - draws.idle}); whole frame ${draws.frameCalls} calls; ${draws.particles} particles`);
console.log(`shader programs: start ${programs0}, after the first swing ${warm}, after every kind + 3 at once ${programs1}${programs1 > warm ? '  GREW' : ' (no growth)'}`);
console.log(errors.length ? `errors: ${errors.slice(0, 5).join(' | ')}` : 'no page errors');
await browser.close();
const bad = results.filter(([, r]) => r.n && (r.mean > 0.25 || r.cos < 0.7));
if (bad.length || errors.length || programs1 > warm) process.exit(1);
