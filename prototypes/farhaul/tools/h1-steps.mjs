// Farhaul — the H1b numbered checks (README "H1b: what part 2 checks"), run by tools/h1-check.mjs --steps ./h1-steps.mjs
export default async function steps(h) {
  const { page, S, ev, wait, tap, key, esc, shot, check, log, phone } = h;
  const only = (process.env.ONLY || '').split(',').filter(Boolean);
  const want = k => !only.length || only.includes(k);
  const events = () => ev(() => window.gameEye.events.slice());
  const clearEvents = () => ev(() => { window.gameEye.events.length = 0; });
  const bagCount = (item) => ev(i => window.gameEye.state().bag.reduce((n, s) => n + (s && s.item === i ? s.n : 0), 0), item);
  /** Stand `d` metres from (x, z) on the side nearest the walker, facing it, camera behind. */
  const standBy = (x, z, d) => ev(([x, z, d]) => {
    const w = window.gameEye.app.world, W = w.ctl.walker;
    let dx = W.x - x, dz = W.z - z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const px = x + dx * d, pz = z + dz * d;
    w.placeWalker([px, w.realm.groundAt(px, pz), pz]);
    W.yaw = Math.atan2(-(x - px), -(z - pz)); W.camYaw = W.yaw; W.camPitch = -0.3; W.camDist = 6;
  }, [x, z, d]);

  // ---- 2. W walks north (up the screen; the map's north is -z)
  if (want('2')) {
    await ev(() => { const W = window.gameEye.app.world.ctl.walker; W.camYaw = 0; });
    await wait(300);
    const a = await S();
    await key('KeyW', 1200);
    await wait(300);
    const b = await S();
    const dz = b.at[2] - a.at[2], dx = b.at[0] - a.at[0];
    check('2 W walks north', dz < -3 && Math.abs(dx) < Math.abs(dz) * 0.3, `moved x ${dx.toFixed(1)} z ${dz.toFixed(1)} (north = -z)`);
  }

  // ---- 3. chop a tree: swings = ceil(HP / axe damage), logs = ceil(HP / 2.5), the logs fly into the bag
  if (want('3')) {
    const tree = await ev(() => {
      const w = window.gameEye.app.world, W = w.ctl.walker;
      const list = w.trees.near(W.x, W.z, 140).filter(t => !t.soft && t.h > 8).map(t => ({ ...t, d: Math.hypot(t.x - W.x, t.z - W.z) }));
      const birch = list.filter(t => /birch/.test(t.id)).sort((a, b) => a.d - b.d)[0];
      const t = birch || list.sort((a, b) => a.d - b.d)[0];
      return t ? { id: t.id, x: t.x, z: t.z, r: t.r, h: t.h } : null;
    });
    if (!tree) check('3 a tree near the start', false);
    else {
      await standBy(tree.x, tree.z, tree.r + 1.1);
      await wait(600);
      const tg = await ev(() => window.gameEye.state().target);
      const info = await ev(id => { const w = window.gameEye.app.world; const W = w.ctl.walker; const t = w.trees.find(W.x, W.z, 3); return t && { id: t.id, species: t.species, h: t.h, state: t.state }; }, tree.id);
      const hp = await ev(async i => (await import('../../../treekit/js/fell.js')).treeHp(i.species, i.h, i.state), info);
      log('tree', JSON.stringify(info), 'hp', hp, 'target', JSON.stringify(tg));
      await clearEvents();
      const logs0 = await bagCount('log');
      await page.keyboard.down('KeyF');
      let felled = false;
      for (let k = 0; k < 120 && !felled; k++) { await wait(500); felled = (await events()).some(e => e.type === 'felled'); if (k === 4) await shot('chopping'); }
      await page.keyboard.up('KeyF');
      await wait(700); await shot('felled');
      await wait(2500);
      const ev3 = await events();
      const swings = ev3.filter(e => e.type === 'chopped').length, fe = ev3.find(e => e.type === 'felled');
      const logs = (await bagCount('log')) - logs0;
      const wantLogs = Math.max(1, Math.ceil(hp / 2.5 - 1e-9)), wantSwings = Math.ceil(hp - 1e-9);
      check('3 felled with the hand axe', felled && swings === wantSwings, `${info?.species} ${hp} HP: ${swings} swings (want ${wantSwings})`);
      check('3 logs = ceil(HP / 2.5), all in the bag', fe?.logs === wantLogs && logs === wantLogs, `felled gave ${fe?.logs}, bag +${logs} (want ${wantLogs})`);
      const stump = await ev(id => !!window.gameEye.app.world.edits.get(id), tree.id);
      check('3 Tree Kit felled it too (stump in the list)', stump);
      await wait(1500); await shot('after-chop');
    }
  }

  // ---- 4 + 5. a rock pile: 2 a swing, shrinks, empties; a full bag says so once and leaves goods on the ground
  if (want('4')) {
    const pile = await ev(() => { const w = window.gameEye.app.world, W = w.ctl.walker; const sh = window.gameEye.pilesShown(); return sh.filter(e => e.left > 0).map(e => ({ ...e.pile, left: e.left, size: e.size, d: Math.hypot(e.pile.x - W.x, e.pile.z - W.z) })).sort((a, b) => a.d - b.d)[0] || null; });
    if (!pile) check('4 a rock pile near the start', false);
    else {
      log('pile', JSON.stringify(pile));
      await standBy(pile.x, pile.z, 2.4);
      await wait(800);
      await shot('pile');
      await clearEvents();
      await ev(() => { window.__toasts = []; new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.classList?.contains('uk-toast')) window.__toasts.push(n.textContent); }).observe(document.body, { childList: true, subtree: true }); });
      // stacks of 1 so the bag fills from this pile (check 5); back to 50 after
      await ev(() => { const a = window.gameEye.app; a.T['stack.raw'] = 1; a.link.tune('stack.raw', 1); });
      await page.keyboard.down('KeyF');
      for (let k = 0; k < 90; k++) { await wait(600); const e = await events(); if (k === 3) await shot('mining'); if (e.some(x => x.type === 'pileEmptied')) break; }
      await page.keyboard.up('KeyF');
      await standBy(pile.x, pile.z, 0.3);   // walk onto the spot: everything scattered round it is in pick-up reach
      await wait(3500);
      const e4 = await events();
      const mined = e4.filter(e => e.type === 'mined');
      check('4 mined 2 a swing', mined.length > 0 && mined.slice(0, -1).every(m => m.n === 2), mined.map(m => m.n).join(','));
      check('4 the pile emptied', e4.some(e => e.type === 'pileEmptied'), `left ${mined.at(-1)?.left}`);
      const s5 = await S();
      const used = s5.bag.filter(Boolean).length;
      const toasts = await ev(() => window.__toasts.slice());
      const fullToasts = toasts.filter(t => /bag is full/i.test(t)).length;
      check('5 the bag filled and said so (not over and over)', used === 20 && fullToasts >= 1 && fullToasts <= 2, `slots used ${used}, toasts shown ${JSON.stringify(toasts)}`);
      check('5 what did not fit stays on the ground', s5.drops > 0, `${s5.drops} drops`);
      await shot('bag-full');
      // regrow: 3 s instead of 20 min
      await clearEvents();
      await ev(() => { const a = window.gameEye.app; a.T['pile.regrowMinutes'] = 1; a.link.tune('pile.regrowMinutes', 0.05); });
      await wait(4500);
      check('4 an emptied pile comes back (regrow time from tuning)', (await events()).some(e => e.type === 'pileRegrown'));
      await ev(() => { const a = window.gameEye.app; a.T['stack.raw'] = 50; a.link.tune('stack.raw', 50); a.T['pile.regrowMinutes'] = 20; a.link.tune('pile.regrowMinutes', 20); });
    }
  }

  // ---- 6. the bag window
  if (want('6')) {
    // away from goods on the ground first (they would fly in while the bag is being sorted)
    await ev(() => { const w = window.gameEye.app.world, W = w.ctl.walker; w.placeWalker([W.x + 12, 0, W.z + 12]); });
    await wait(800);
    // tidy first: sort merges the stones back into stacks of 50
    await ev(() => window.gameEye.app.link.send('bagSort', { c: 'bag' }));
    await wait(300);
    await key('KeyI'); await page.waitForSelector('.fa-grid');
    await wait(400);
    let st = await S();
    const firstFull = st.bag.findIndex(Boolean);
    check('6 the bag opens with I', firstFull >= 0, `slots ${st.bag.filter(Boolean).length}`);
    // drag slot → an empty slot (mouse)
    const box = async i => page.locator(`.fa-slot[data-i="${i}"]`).boundingBox();
    const drag = async (a, b) => { const A = await box(a), B = await box(b); await page.mouse.move(A.x + A.width / 2, A.y + A.height / 2); await page.mouse.down(); await page.mouse.move(A.x + A.width / 2 + 12, A.y + A.height / 2 + 6, { steps: 3 }); await page.mouse.move(B.x + B.width / 2, B.y + B.height / 2, { steps: 6 }); await page.mouse.up(); await wait(400); };
    const empty = st.bag.findIndex(s => !s);
    const moved = st.bag[firstFull];
    await drag(firstFull, empty);
    st = await S();
    check('6 drag moves a stack', st.bag[empty]?.item === moved.item && !st.bag[firstFull], `${firstFull} → ${empty}`);
    // split by holding
    const big = st.bag.findIndex(s => s && s.n > 1);
    if (big >= 0) {
      const n0 = st.bag[big].n, B = await box(big);
      await page.mouse.move(B.x + B.width / 2, B.y + B.height / 2); await page.mouse.down(); await wait(800); await page.mouse.up(); await wait(400);
      st = await S();
      check('6 hold splits a stack in half', st.bag[big].n === n0 - Math.floor(n0 / 2), `${n0} → ${st.bag[big].n}`);
      // merge back: drag the new half onto it
      const half = st.bag.findIndex((s, i) => i !== big && s && s.item === st.bag[big].item && s.n === Math.floor(n0 / 2));
      if (half >= 0) { await drag(half, big); st = await S(); check('6 drag onto the same goods merges', st.bag[big].n === n0, `half ${half} big ${big}: ${JSON.stringify(st.bag.map(x => x && x.n))}`); } else check('6 the split half is found', false, JSON.stringify(st.bag.map(x => x && x.n)));
      // Shift-click splits too
      await page.keyboard.down('Shift'); await page.locator(`.fa-slot[data-i="${big}"]`).click(); await page.keyboard.up('Shift'); await wait(400);
      st = await S(); check('6 Shift-click splits', st.bag[big].n === n0 - Math.floor(n0 / 2));
      // the card's buttons: select, Split one
      await page.locator(`.fa-slot[data-i="${big}"]`).click(); await wait(300);
      const before = st.bag[big].n;
      await page.locator('.fa-card [data-act=one]').click(); await wait(400);
      st = await S(); check('6 Split one', st.bag[big].n === before - 1);
    }
    await shot('bag');
    // Sort
    await page.locator('[data-sort]').click(); await wait(400);
    st = await S();
    const kinds = st.bag.filter(Boolean).map(s => s.item);
    check('6 Sort packs the stacks to the front', st.bag.slice(0, kinds.length).every(Boolean), kinds.join(','));
    // keys / controller path: arrows + Enter lift and put down (UI Kit pad nav with keys)
    const fi = st.bag.findIndex(Boolean), ei = st.bag.findIndex(s => !s);
    await ev(([a]) => document.querySelector(`.fa-slot[data-i="${a}"]`).click(), [fi]);   // select (as A would)
    await ev(([a]) => document.querySelector(`.fa-slot[data-i="${a}"]`).click(), [fi]);   // A again = lift
    const lifted = await ev(() => window.gameEye.app.bag.lifted);
    await ev(([b]) => document.querySelector(`.fa-slot[data-i="${b}"]`).click(), [ei]);   // A on an empty slot = put
    await wait(400); st = await S();
    check('6 controller: A lifts, A puts down', lifted === fi && !!st.bag[ei] && !st.bag[fi], `lifted ${lifted}`);
    // Drop one stack to the ground
    await page.locator(`.fa-slot[data-i="${ei}"]`).click(); await wait(200);
    const d0 = st.drops;
    await page.locator('.fa-card [data-act=drop]').click(); await wait(500);
    st = await S(); check('6 Drop puts it on the ground', !st.bag[ei] && st.drops > d0);
    await key('KeyI'); await wait(300);
    check('6 I closes the bag', !(await ev(() => !!document.querySelector('.fa-grid'))));
  }

  // ---- touch (phone only): the Use button swings; a finger drags in the bag; tap + Move + tap moves a stack
  if (phone && want('touch')) {
    const pile = await ev(() => { const w = window.gameEye.app.world, W = w.ctl.walker; return window.gameEye.pilesShown().filter(e => e.left > 0).map(e => ({ ...e.pile, d: Math.hypot(e.pile.x - W.x, e.pile.z - W.z) })).sort((a, b) => a.d - b.d)[0] || null; });
    if (pile) {
      await standBy(pile.x, pile.z, 2.4); await wait(800);
      await clearEvents();
      await page.locator('.uk-tb[data-a=use]').tap(); await wait(1600);
      check('touch: the Use button swings', (await events()).some(e => e.type === 'mined'));
    }
    await page.locator('.uk-tb[data-a=bag]').tap(); await page.waitForSelector('.fa-grid'); await wait(500);
    let st = await S();
    const a = st.bag.findIndex(Boolean), b = st.bag.findIndex(s => !s);
    const cdp = await page.context().newCDPSession(page);
    const box = async i => page.locator(`.fa-slot[data-i="${i}"]`).boundingBox();
    const A = await box(a), B = await box(b);
    const pt = (r, k = 0) => [{ x: r.x + r.width / 2 + k, y: r.y + r.height / 2 + k / 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(A) });
    for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: A.x + A.width / 2 + (B.x - A.x) * k / 8, y: A.y + A.height / 2 + (B.y - A.y) * k / 8 }] }); await wait(30); }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait(500); st = await S();
    check('touch: a finger drags a stack', !st.bag[a] && !!st.bag[b], `${a} → ${b}`);
    // tap, Move, tap
    const c = st.bag.findIndex(Boolean), e = st.bag.findIndex(s => !s);
    await page.locator(`.fa-slot[data-i="${c}"]`).tap(); await wait(300);
    log('after tap', JSON.stringify(await ev(() => ({ sel: window.gameEye.app.bag.selected, lifted: window.gameEye.app.bag.lifted, card: document.querySelector('.fa-card')?.textContent }))), c);
    await page.locator('.fa-card [data-act=lift]').tap(); await wait(300);
    await page.locator(`.fa-slot[data-i="${e}"]`).tap(); await wait(500);
    st = await S();
    check('touch: tap, Move, tap moves a stack', !st.bag[c] && !!st.bag[e], `${c} → ${e}`);
    await shot('bag-touch');
    await esc();
  }

  // ---- 8. the menu: Return home (wind-up, cancel by walking, cooldown), Report a bug, What's new, Credits
  if (want('8')) {
    await page.keyboard.press('Escape'); await page.waitForSelector('.fa-menu-list');
    await wait(300); await shot('menu');
    await page.locator('[data-m=report]').click(); await page.waitForSelector('.uk-rep-text');
    const preview = await ev(() => { const r = window.gameEye.app.reporter?.payload?.('(preview)'); return r ? Object.keys(r) : null; });
    check('8 Report a bug opens (not sent from the test)', true, preview ? preview.join(',') : '');
    await shot('report'); await esc();
    await page.keyboard.press('Escape'); await page.waitForSelector('.fa-menu-list'); await page.locator('[data-m=news]').click(); await page.waitForSelector('.wn-modal'); await wait(300);
    check("8 What's new opens", true); await esc();
    await page.keyboard.press('Escape'); await page.waitForSelector('.fa-menu-list'); await page.locator('[data-m=credits]').click(); await page.waitForSelector('.cr-modal'); await wait(600);
    const farhaulCredits = await ev(() => document.querySelector('.cr-modal').textContent.includes('three.js'));
    check('8 Credits open and list three.js', farhaulCredits); await esc();
    // Return home: H, walk → cancelled; H again, wait → home; H → cooldown
    await clearEvents();
    await key('KeyH'); await wait(500);
    const bar = await ev(() => !document.querySelector('.fa-return').hidden);
    await shot('return-home');
    await ev(() => { const W = window.gameEye.app.world.ctl.walker; W.camYaw += Math.PI; });   // walk away from the pile, not into it
    await key('KeyW', 900); await wait(400);
    const e1 = await events();
    check('8 Return home: the bar shows, walking cancels', bar && e1.some(e => e.type === 'returnCancelled' && e.why === 'moved'));
    await clearEvents();
    await key('KeyH'); await wait(3800);
    const e2 = await events(), ret = e2.find(e => e.type === 'returned');
    if (!ret) log('events after H', JSON.stringify(e2.filter(e => e.type !== 'bagChanged')).slice(0, 800), 'clock', (await S()).clock, JSON.stringify(await ev(() => window.gameEye.app.link.view.me.returning)), 'view clock', await ev(() => window.gameEye.app.link.view.clock));
    const at = (await S()).at;
    check('8 Return home lands at the start spot', !!ret && Math.hypot(at[0] - ret.at[0], at[2] - ret.at[2]) < 1, JSON.stringify(ret?.at));
    await clearEvents(); await key('KeyH'); await wait(500);
    const cool = (await events()).find(e => e.type === 'refused' && e.reason === 'cooldown');
    const toast = await ev(() => [...document.querySelectorAll('.uk-toast')].map(t => t.textContent).join(' | '));
    check('8 then it cools down, and says when it is ready', !!cool && /ready in/.test(toast), toast);
  }

  // ---- 9. layout: nothing on top of anything; the map; the tuning panel
  if (want('9')) {
    await esc();
    const rects = await ev(() => {
      const r = s => { const e = document.querySelector(s); if (!e || e.hidden || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return null; const b = e.getBoundingClientRect(); return b.width ? { s, x: b.x, y: b.y, w: b.width, h: b.height } : null; };
      return ['.fa-menu-btn', '.fa-health', '.fa-top-btns', '.rk-mini', '.fa-hotbar', '.fa-prompt', '.uk-stick', '.uk-tbtns', '.fa-gains'].map(r).filter(Boolean);
    });
    const hits = [];
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) { const a = rects[i], b = rects[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) hits.push(a.s + ' × ' + b.s); }
    check('9 nothing in the HUD overlaps', !hits.length, hits.join('; ') + ' ' + JSON.stringify(rects.map(r => [r.s, Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h)])));
    const wide = await ev(() => document.documentElement.scrollWidth <= innerWidth + 1);
    check('9 no sideways scroll', wide);
    await key('KeyM'); await wait(2500);
    const mapOn = (await S()).map;
    await shot('map');
    await key('KeyW', 500); await wait(300);
    await key('KeyM'); await wait(500);
    check('9 M opens and closes the full map', mapOn && !(await S()).map);
    if (!phone) {
      await page.keyboard.press('Backquote'); await wait(500);
      const tuneOn = await ev(() => { const p = document.querySelector('.tune-panel, .tune'); return !!p && getComputedStyle(p).display !== 'none'; });
      check('9 the tuning panel opens with `', tuneOn);
      await shot('tune');
      await page.keyboard.press('Backquote'); await wait(300);
    }
  }
}
