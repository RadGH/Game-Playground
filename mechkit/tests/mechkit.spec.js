// Mech Kit in a real browser: every part builds and bakes, the upper body sits on the legs' hip in every direction
// and frame, paint tints only the painted areas, and the dress-up page works on a desktop and a phone.
// Run alone (WebGL-heavy): flock /tmp/claude-1000/pw.lock npx playwright test mechkit/tests/mechkit.spec.js --workers=1
import { test, expect } from '@playwright/test';
import { screenTextProblems } from '../../shared/test/screen-text.js';

test.setTimeout(900000);

const STARTER = { head: 'celerity-head-2', core: 'celerity-core-2', arms: 'celerity-arms-1', legs: 'celerity-legs-2', booster: 'celerity-booster-2', generator: 'celerity-generator-2', cooling: 'celerity-cooling-1', cpu: 'celerity-cpu-1',
  weapons: { armL: 'sliver-laser-blade', armR: 'glint-laser-rifle', shoulderL: 'hornet-swarm-pod', shoulderR: 'farsight-sniper-cannon' } };

async function open(page) {
  const errs = []; page.on('pageerror', e => errs.push(e.message)); page.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await page.addInitScript(() => { try { localStorage.removeItem('mechkit:state'); } catch { /* */ } });
  await page.goto('/mechkit/');
  await page.waitForFunction(() => window.mechkit?.mb, null, { timeout: 60000 });
  return errs;
}

test('every part builds and bakes a picture', async ({ page }) => {
  const errs = await open(page);
  const bad = await page.evaluate(async (STARTER) => {
    const { mb, PARTS } = window.mechkit;
    const solid = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++; return n; };
    const out = [];
    for (const p of Object.values(PARTS)) {
      try {
        // on its own (icons, the parts sheet)
        const I = mb.icon(p.id);
        if (solid(I.day) < 40) out.push(`${p.id}: empty icon`);
        // fitted to a mech, in its own layer
        if (p.slot === 'legs') { const L = mb.legs(p.id, 'walk', 3, 5); if (solid(L.day) < 200) out.push(`${p.id}: empty legs layer`); continue; }
        if (['generator', 'cooling', 'cpu'].includes(p.slot)) continue;
        const b = JSON.parse(JSON.stringify(STARTER));
        let key;
        if (p.slot === 'weapon') {
          const slot = p.mount === 'shoulder' ? 'shoulderR' : 'armR'; b.weapons[slot] = p.id; if (p.hand === 'two') b.weapons.armL = null;
          key = p.mount === 'shoulder' ? 'wShR' : 'wArmR';
        } else { b[p.slot] = p.id; key = p.slot === 'arms' ? 'armR' : p.slot; }
        const U = mb.upper(b, 'idle', 0, 5);
        const layer = U.layers.find(l => l.key === key);
        if (!layer) out.push(`${p.id}: no ${key} layer`); else if (solid(layer.day) < 20) out.push(`${p.id}: empty ${key} layer`);
        if (p.slot === 'weapon' && !layer?.muzzle) out.push(`${p.id}: no muzzle`);
      } catch (e) { out.push(`${p.id}: ${e.message}`); }
    }
    return out;
  }, STARTER);
  expect(bad).toEqual([]);
  expect(errs).toEqual([]);
});

test('the upper body sits on the hip: every leg part, animation frame and direction', async ({ page }) => {
  const errs = await open(page);
  const report = await page.evaluate(async () => {
    const THREE = await import('three');
    const { headingOf, DIRS } = await import('/mechkit/js/bake-mech.js');
    const { LEG_ANIMS, PARTS } = await import('/mechkit/js/rig.js');
    const { PX_PER_UNIT } = await import('/citykit/js/iso.js');
    const { mb } = window.mechkit;
    const UP = new THREE.Vector3(0, 1, 0);
    const legsIds = Object.values(PARTS).filter(p => p.slot === 'legs').map(p => p.id);
    const cam = mb.baker.camera;
    const out = { math: 0, mathBad: [], onLegs: [], marker: [], core: [], arms: [], compose: [], checks: 0 };

    // A. maths, every combination: the hip pixel the bake reports (toScreen) = the baker camera's own projection,
    //    and the hip socket touches the legs' geometry (the core rests ON the legs, not in the air)
    const k = PX_PER_UNIT * mb.scale;
    const box = new THREE.Box3();
    for (const id of legsIds) {
      const rig = mb.legRig(id);
      for (const [anim, A] of Object.entries(LEG_ANIMS)) for (let f = 0; f < A.frames; f++) {
        const { hip } = rig.pose(anim, f / A.frames);
        // the nearest legs geometry to the socket
        let best = Infinity; const H = new THREE.Vector3(...hip);
        rig.group.rotation.set(0, 0, 0); rig.group.updateMatrixWorld(true);
        rig.group.traverse(o => { if (!o.isMesh) return; box.setFromObject(o); best = Math.min(best, box.distanceToPoint(H)); });
        if (best > 0.03) out.onLegs.push(`${id} ${anim} ${f}: hip ${best.toFixed(3)} from the legs`);
        for (let dir = 0; dir < DIRS; dir++) {
          const hw = H.clone().applyAxisAngle(UP, -headingOf(dir));
          const v = hw.clone().applyMatrix4(cam.matrixWorldInverse), o = new THREE.Vector3().applyMatrix4(cam.matrixWorldInverse);
          const viaCam = [(v.x - o.x) * k, -(v.y - o.y) * k];
          const via = mb._px(hw);
          out.math++;
          if (Math.hypot(via[0] - viaCam[0], via[1] - viaCam[1]) > 0.05) out.mathBad.push(`${id} ${anim} ${f} dir ${dir}`);
        }
      }
    }

    // a marker bake: everything black, a red dot drawn on top at a world point, in a layer's own frame
    const black = new THREE.MeshBasicMaterial({ color: 0x000000, toneMapped: false });
    const red = new THREE.MeshBasicMaterial({ color: 0xff0000, depthTest: false, toneMapped: false });
    function markerAt(obj, frame, p) {
      const wrap = new THREE.Group(); wrap.add(obj);
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.01, 12, 8), red); m.position.copy(p); m.renderOrder = 999; wrap.add(m);
      const swapped = []; obj.traverse(o => { if (o.isMesh) { swapped.push([o, o.material]); o.material = black; } });
      const r = mb.baker.bake(wrap, { layer: 'day', shadow: false, frame });
      for (const [o, mat] of swapped) o.material = mat;
      const d = r.canvas.getContext('2d').getImageData(0, 0, r.w, r.h).data;
      let sx = 0, sy = 0, n = 0;
      for (let y = 0; y < r.h; y++) for (let x = 0; x < r.w; x++) { const i = (y * r.w + x) * 4; if (d[i] > 40 && d[i + 1] < 25 && d[i + 2] < 25 && d[i + 3] > 40) { const w = d[i]; sx += (x + 0.5) * w; sy += (y + 0.5) * w; n += w; } }
      return n ? [sx / n, sy / n] : null;
    }
    const near = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) <= 1;

    // B. pixels: the legs' hip pixel is where the hip really is in the picture
    for (const id of legsIds) for (const anim of ['idle', 'walk', 'jump', 'down']) for (const dir of [1, 6, 10, 13]) {
      const A = LEG_ANIMS[anim], f = Math.floor(A.frames / 2);
      const L = mb.legs(id, anim, f, dir);
      const rig = mb.legRig(id); const { hip } = rig.pose(anim, f / A.frames); rig.group.rotation.set(0, -headingOf(dir), 0);
      const px = markerAt(rig.group, L.frame, new THREE.Vector3(...hip).applyAxisAngle(UP, -headingOf(dir)));
      out.checks++;
      if (!near(px, L.hip)) out.marker.push(`${id} ${anim} ${f} dir ${dir}: marker ${px?.map(v => v.toFixed(1))} vs hip ${L.hip.map(v => v.toFixed(1))}`);
    }

    // C. pixels: every core's anchor is its attach point; every arm meets the core's shoulder socket
    const cores = Object.values(PARTS).filter(p => p.slot === 'core'), armsList = Object.values(PARTS).filter(p => p.slot === 'arms');
    const base = { head: null, booster: null, weapons: {} };
    const solo = part => { const c = part.clone(true); part.matrixWorld.decompose(c.position, c.quaternion, c.scale); return c; };
    // each core with its maker's first arms, a rotating stranger's arms, and its own line's arms (every frame line's
    // matching set is checked, so a new line's shoulders must meet its own core)
    const armsFor = core => [...new Set([armsList.find(a => a.maker === core.maker), armsList[(cores.indexOf(core) * 5) % armsList.length], armsList.find(a => a.line === core.line)].filter(Boolean))];
    for (const core of cores) for (const arms of armsFor(core)) for (const dir of [0, 5, 9, 14]) {
      const b = { ...base, core: core.id, arms: arms.id, legs: 'celerity-legs-1' };
      const U = mb.upper(b, 'idle', 0, dir);
      const rig = mb.upperRig(b); rig.pose('idle', 0); rig.group.position.set(0, mb.hipRef, 0); rig.group.rotation.set(0, -headingOf(dir), 0); rig.group.updateMatrixWorld(true);
      const coreL = U.layers.find(l => l.key === 'core'), armL = U.layers.find(l => l.key === 'armR');
      const attach = rig.parts.core.getWorldPosition(new THREE.Vector3());
      const pc = markerAt(solo(rig.parts.core), coreL.frame, attach);
      out.checks++;
      if (!near(pc, [coreL.ax, coreL.ay])) out.core.push(`${core.id} dir ${dir}: attach ${pc?.map(v => v.toFixed(1))} vs anchor ${coreL.ax},${coreL.ay}`);
      const sock = new THREE.Vector3(...rig.sockets.shoulderR).applyMatrix4(rig.torso.matrixWorld);
      const inCore = markerAt(solo(rig.parts.core), coreL.frame, sock), inArm = markerAt(solo(rig.parts.armR), armL.frame, sock);
      out.checks++;
      if (!inCore || !inArm || !near([inCore[0] - coreL.ax, inCore[1] - coreL.ay], [inArm[0] - armL.ax, inArm[1] - armL.ay])) out.arms.push(`${arms.id} on ${core.id} dir ${dir}`);
    }

    // D. composeMech: every leg part × every core (+ its maker's arms), walking, in 4 directions — the core is drawn
    //    with its attach pixel on the hip, which is where the camera sees the hip
    const cvs = document.createElement('canvas'); cvs.width = cvs.height = 400; const ctx = cvs.getContext('2d');
    for (const id of legsIds) for (const core of cores) for (const dir of [2, 7, 11, 14]) for (const f of [0, 3]) {
      const b = { ...base, core: core.id, arms: armsList.find(a => a.maker === core.maker).id, legs: id };
      const res = window.mechkit.composeMech(ctx, window.mechkit.mechLayers(mb, b), dir, (dir + 5) % 16, { legs: ['walk', f], upper: ['idle', 0] }, 'maker', 0, { x: 200, y: 300, zoom: 1, shadow: false });
      const coreL = res.upper.layers.find(l => l.key === 'core');
      const L = res.legs, expectHip = [200 + L.hip[0] - L.ax, 300 + L.hip[1] - L.ay];
      const drawnAttach = [res.hip[0], res.hip[1]];   // composeMech draws every upper layer with its anchor (the attach pixel) here
      out.checks++;
      if (!near(drawnAttach, expectHip) || !coreL) out.compose.push(`${id} + ${core.id} dir ${dir} f ${f}: ${drawnAttach} vs ${expectHip}`);
    }
    return out;
  });
  expect(report.math).toBeGreaterThan(5000);
  expect(report.mathBad).toEqual([]);
  expect(report.onLegs).toEqual([]);
  expect(report.marker).toEqual([]);
  expect(report.core).toEqual([]);
  expect(report.arms).toEqual([]);
  expect(report.compose).toEqual([]);
  expect(errs).toEqual([]);
});

test('paint tints only the painted areas, and lights keep their colour unless asked', async ({ page }) => {
  const errs = await open(page);
  const r = await page.evaluate(async (STARTER) => {
    const { tinted } = await import('/mechkit/js/bake-mech.js');
    const { mb } = window.mechkit;
    const out = [];
    const layers = [mb.legs(STARTER.legs, 'idle', 0, 6), ...mb.upper(STARTER, 'idle', 0, 6).layers];
    for (const L of layers) {
      const A = tinted(L, { primary: '#ff2020', secondary: '#20ff20', accent: '#2020ff' }), B = tinted(L, { primary: '#203040', secondary: '#f0e0a0', accent: '#a020f0' });
      const a = A.day.getContext('2d').getImageData(0, 0, L.w, L.h).data, b = B.day.getContext('2d').getImageData(0, 0, L.w, L.h).data, m = L.mask.data;
      let outside = 0, inside = 0, painted = 0;
      for (let i = 0; i < a.length; i += 4) {
        const diff = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        const paint = m[i] + m[i + 1] + m[i + 2] - 3 * Math.min(m[i], m[i + 1], m[i + 2]);
        if (paint === 0) { if (diff > 0) outside++; } else { painted++; if (diff > 12) inside++; }
      }
      out.push({ key: L.key, outside, inside, painted, sameLights: A.lights === L.lights || !L.lights });
    }
    // a glow colour recolours the lights
    const core = layers.find(l => l.key === 'core');
    const G = tinted(core, { primary: '#888888', glow: '#ff0000' });
    const gl = G.lights.getContext('2d').getImageData(0, 0, core.w, core.h).data;
    let redder = 0; for (let i = 0; i < gl.length; i += 4) if (gl[i] > 60 && gl[i + 1] < gl[i] * 0.2) redder++;
    return { out, redder };
  }, STARTER);
  for (const o of r.out) {
    expect(o.outside, `${o.key}: unpainted pixels changed`).toBe(0);
    expect(o.painted, `${o.key}: nothing painted`).toBeGreaterThan(30);
    expect(o.inside, `${o.key}: paint did not change`).toBeGreaterThan(o.painted * 0.5);
    expect(o.sameLights).toBe(true);
  }
  expect(r.redder).toBeGreaterThan(10);
  expect(errs).toEqual([]);
});

for (const vp of [{ name: 'desktop', width: 1280, height: 800 }, { name: 'phone', width: 390, height: 844 }]) {
  test(`the dress-up page works on a ${vp.name}`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    const errs = await open(page);
    await page.waitForTimeout(800);
    expect(await page.evaluate(screenTextProblems)).toEqual([]);
    // choose a core from the list
    await page.locator('.mk-slot[data-slot="core"] .mk-pick').click();
    await page.locator('.mk-slot[data-slot="core"] .mk-list button', { hasText: 'Mountain Core' }).click();
    expect(await page.evaluate(() => window.mechkit.state.build.core)).toBe('brannoch-core-3');
    await expect(page.locator('.mk-slot[data-slot="core"] .mk-pick b')).toHaveText('Mountain Core');
    // the stats follow: the heavy core puts it over the legs' carry limit
    await expect(page.locator('#problems')).toContainText('carry limit');
    // ‹ › cycle, a two-hander frees the other hand
    await page.locator('.mk-slot[data-slot="legs"] button[aria-label="Next legs"]').click();
    expect(await page.evaluate(() => window.mechkit.state.build.legs)).not.toBe('celerity-legs-2');
    await page.evaluate(() => window.mechkit.equip('armR', 'needle-railgun'));
    expect(await page.evaluate(() => window.mechkit.state.build.weapons.armL)).toBe(null);
    // turn the legs (keys) and aim (dial keys) separately
    await page.locator('#aim-follow').uncheck();
    const before = await page.evaluate(() => [window.mechkit.state.legDir, window.mechkit.state.aimDir]);
    await page.locator('#view').click({ position: { x: 10, y: 10 } });
    await page.keyboard.press('KeyD');
    await page.locator('#dial-aim').focus(); await page.keyboard.press('ArrowLeft');
    const after = await page.evaluate(() => [window.mechkit.state.legDir, window.mechkit.state.aimDir]);
    expect(after[0]).toBe((before[0] + 1) % 16); expect(after[1]).toBe((before[1] + 15) % 16);
    // every animation plays without errors
    for (const a of ['idle', 'walk', 'boost', 'jump', 'hover', 'land', 'quickboost', 'down']) { await page.selectOption('#anim-legs', a); await page.waitForTimeout(150); }
    for (const a of ['fire-L', 'fire-R', 'fire-shoulder', 'down', 'idle']) { await page.selectOption('#anim-upper', a); await page.waitForTimeout(150); }
    // paint preset, night, random build
    await page.locator('.mk-presets button', { hasText: 'Hazard' }).click();
    expect(await page.evaluate(() => window.mechkit.state.paint.primary)).toBe('#f2c230');
    await page.locator('#time').fill('1');
    await page.locator('#random').click();
    expect(await page.evaluate(() => window.mechkit.buildStats(window.mechkit.state.build, window.mechkit.PARTS).problems.filter(p => /empty|mounts|two-handed/.test(p)))).toEqual([]);
    await page.waitForTimeout(500);
    expect(await page.evaluate(screenTextProblems)).toEqual([]);
    await page.screenshot({ path: `test-results/mechkit-${vp.name}.png`, fullPage: vp.name === 'phone' });
    // the parts sheet and the line-up draw their cards
    for (const v of ['sheet', 'lineup']) {
      await page.getByRole('tab', { name: v === 'sheet' ? 'Parts sheet' : 'Line-up' }).click();
      await page.waitForTimeout(4000);
      const cards = await page.locator(`#${v === 'sheet' ? 'sheet-grid' : 'lineup-grid'} .mk-card`).count();
      expect(cards).toBeGreaterThan(8);
      expect(await page.evaluate(screenTextProblems)).toEqual([]);
      await page.screenshot({ path: `test-results/mechkit-${vp.name}-${v}.png` });
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(wide).toBeLessThanOrEqual(1);
    expect(errs).toEqual([]);
  });
}
