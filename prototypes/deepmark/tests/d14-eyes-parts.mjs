// Deepmark D14 fresh eyes — the parts of the walk after the opening (see d14-eyes.mjs).
export function parts(t) {
  const { page, dev, phone, W, H, shot, note, wait, st, P, hero, proj, pressWorld, walkTo, spots, foes, texts, hudWords, toasts, fight, tap, toPlay, resume, save, BASE, cls, arg } = t;
  const people = () => P(() => window.deepmark.play.place.npcs.map(n => ({ id: n.id, name: n.name, x: n.x, z: n.z })));
  const wins = async () => (await st()).windows;
  const key = k => page.keyboard.press(k);
  const esc = async () => { if (phone) { const c = page.locator('.uk-win [data-act=close], .uk-win .uk-win-x, .uk-win-close').first(); if (await c.count()) await c.tap().catch(() => {}); else await P(() => window.deepmark.windows.closeAll()); } else await key('Escape'); await wait(350); };
  const winText = () => page.evaluate(() => [...document.querySelectorAll('.uk-win')].map(w => w.innerText.replace(/\s+/g, ' ').slice(0, 900)));
  /** Click / tap a person or a spot on the screen once it is in view (walk nearer first). */
  async function goUse(x, z, name) {
    const ok = await walkTo(x, z, 6, 60); note('walk to ' + name, ok);
    await wait(500); const s = await proj(x, z);
    if (phone) await page.touchscreen.tap(s.x, s.y - 14); else await page.mouse.click(s.x, s.y - 14);
    await wait(2200);
  }

  const watchToasts = () => P(() => { if (window.__tl) return; window.__tl = []; const seen = new WeakSet(); setInterval(() => { for (const t of document.querySelectorAll('.uk-toasts > *')) if (!seen.has(t)) { seen.add(t); window.__tl.push([Math.round(performance.now() / 1000), t.textContent]); } const c = document.querySelector('.dm-levelcard, [class*=levelcard]'); if (c && !seen.has(c) && c.offsetParent) { seen.add(c); window.__tl.push([Math.round(performance.now() / 1000), 'LEVELCARD ' + c.innerText.replace(/\s+/g, ' ')]); } }, 200); });
  /** Play a dungeon like a player: go to the nearest foe, fight, pick things up, look at what drops; pictures on the way. */
  async function delve(secs) {
    const t0 = Date.now(); let lastLevel = (await hero()).level, lastShot = 0, k = 0, deaths = 0, lastKills = 0, idle = 0;
    while (Date.now() - t0 < secs * 1000) {
      const s = (await st()); const pl = s.play; if (!pl) break;
      if (pl.dead) { deaths++; await shot('dead-' + deaths); note('dead', { at: pl.at, killed: pl.killed, windows: s.windows, words: await texts('.dm-dead, [class*=dead], .uk-win') }); await wait(6500); const b = page.locator('[data-act=rise]').first(); if (await b.count()) { if (phone) await b.tap().catch(() => {}); else await b.click().catch(() => {}); } await wait(4000); await shot('after-death-' + deaths); await toPlay().catch(() => {}); note('after death', (await st()).play); break; }
      if (s.windows.length) { note('a window opened by itself', { windows: s.windows, text: await winText() }); await shot('window-' + k); await esc(); await P(() => window.deepmark.windows.closeAll()); }
      if (pl.level !== lastLevel) { lastLevel = pl.level; await wait(150); await shot('level-' + pl.level); note('level', { level: pl.level, seconds: (Date.now() - t0) / 1000, hud: await hudWords() }); }
      const F = await foes();
      if (F.length && F[0].d < 11) { const r = await fight(11, 25); if (Date.now() - lastShot > 30000) { lastShot = Date.now(); await shot('fight-' + (++k)); } if (r === 'clear') { await wait(500); if (await P(() => window.deepmark.play.drops.count())) { await shot('drops-' + k); for (let i = 0; i < 6 && await P(() => window.deepmark.play.drops.count()); i++) { if (phone) await page.locator('.dm-tb[data-a=grab]').tap().catch(() => {}); else await key('KeyE'); await wait(700); } } } }
      else if (F.length) { await walkTo(F[0].x, F[0].z, 9, 6); }
      else { note('no foes left', pl); await shot('cleared'); break; }
      if (pl.killed === lastKills) idle++; else { idle = 0; lastKills = pl.killed; }
      if (idle > 40) { note('nothing killed for a long while', pl); await shot('idle'); break; }
    }
    const pl = (await st()).play; note('delve end', { seconds: (Date.now() - t0) / 1000, deaths, ...pl });
    note('toast log', await P(() => window.__tl));
    await shot('end');
    // what did the hero pick up: the bag, a piece's card, the skills window with points to spend
    if (!phone) await key('KeyI'); else await page.locator('#hud [data-act=bag]').first().tap(); await wait(900); await shot('bag');
    const it = page.locator('[data-bi]').first(); if (await it.count()) { if (phone) await it.tap(); else await it.click(); await wait(600); await shot('bag-piece'); note('bag text', await winText()); }
    await esc(); await P(() => window.deepmark.windows.closeAll());
    if (!phone) await key('KeyK'); else await page.locator('#hud [data-act=skills]').first().tap(); await wait(900); await shot('skills'); await esc(); await P(() => window.deepmark.windows.closeAll());
    if (!phone) await key('KeyC'); else await page.locator('#hud [data-act=sheet]').first().tap(); await wait(900); await shot('sheet'); await esc(); await P(() => window.deepmark.windows.closeAll());
  }
  return {
    // Millbridge: find the reeve from the toast alone, take the task, look at every window a new player would open
    async town() {
      await resume(); await shot('continue');
      const ppl = await people(); note('people', ppl); note('hero', await hero());
      const reeve = ppl.find(p => /Aldous/.test(p.name));
      const h = await hero(); note('metres to the reeve', Math.hypot(reeve.x - h.x, reeve.z - h.z));
      // every window from where you stand
      if (!phone) {
        for (const [k, nm] of [['KeyC', 'sheet'], ['KeyK', 'skills'], ['KeyI', 'bag'], ['KeyM', 'worldmap'], ['KeyL', 'quests'], ['Tab', 'map']]) { await key(k); await wait(900); note(nm + ' windows', await wins()); await shot('win-' + nm); if (k !== 'Tab') await esc(); else { await key('Tab'); await key('Tab'); } }
      } else {
        const btns = await page.$$('.dm-corner button, .dm-top button, [data-act=sheet], [data-act=skills], [data-act=bag], [data-act=menu]');
        note('corner buttons', btns.length);
        for (const a of ['sheet', 'skills', 'bag', 'menu']) { const b = page.locator(`#hud [data-act=${a}]`).first(); if (await b.count()) { await b.tap(); await wait(900); note(a + ' windows', await wins()); await shot('win-' + a); await esc(); await P(() => window.deepmark.windows.closeAll()); await wait(300); } else note('no button', a); }
      }
      // skills: spend the first point like a player would
      if (!phone) await key('KeyK'); else await page.locator('#hud [data-act=skills]').first().tap();
      await wait(800); note('skills text', await winText());
      await esc();
      await goUse(reeve.x, reeve.z, 'the reeve'); await shot('at-reeve'); note('windows at reeve', await wins()); note('talk text', await winText());
      await shot('reeve-talk');
      note('talk buttons', await texts('.uk-win button'));
    },
    // take the reeve's task, cross the town to the cellar door, go down and fight the first rooms with real input
    async cellar() {
      await resume();
      await watchToasts();
      const ppl = await people(); const reeve = ppl.find(p => /Aldous/.test(p.name));
      await goUse(reeve.x, reeve.z, 'the reeve');
      for (let i = 0; i < 24 && (await wins()).length; i++) { note('talk ' + i, await winText()); if (i < 3) await shot('talk-' + i); const b = page.locator('.uk-win .dm-main, .uk-win button.dm-btn').first(); if (!(await b.count())) break; if (phone) await b.tap(); else await b.click(); await wait(900); }
      await wait(800); await shot('after-talk'); note('toasts after talk', await toasts()); note('hud after talk', await hudWords());
      await wait(5000); await shot('task-5s-later');
      const sp = (await spots()).find(s => s.id === 'cellar');
      const t0 = Date.now();
      await walkTo(sp.x, sp.z, 30, 60); await shot('half-way');
      const ok = await walkTo(sp.x, sp.z, 5, 90); note('reached the cellar door', { ok, seconds: (Date.now() - t0) / 1000 });
      // (a click on the door's name walks there and goes down: no question asked)
      try {
        await wait(600); await shot('at-door'); note('hud at door', await hudWords());
        const s = await proj(sp.x, sp.z); if (phone) await page.touchscreen.tap(s.x, s.y); else await page.mouse.click(s.x, s.y);
        await wait(2500); note('windows at door', await wins()); note('door text', await winText()); await shot('door-clicked');
        if ((await st()).mode === 'play' && (await st()).play?.kind !== 'dungeon') { if (!phone) await key('KeyE'); else await page.locator('.dm-tb[data-a=grab]').tap().catch(() => {}); await wait(1500); }
      } catch (e) { note('went down while walking up to the door', e.message.slice(0, 80)); }
      await page.waitForFunction(() => window.gameEye.state().play?.kind === 'dungeon' && window.deepmark.play.started(), null, { timeout: 240000 });
      await wait(2500); await shot('cellar-start'); note('cellar state', (await st()).play); note('hud in cellar', await hudWords());
      await delve(Number(arg('secs', 240)));
    },
    async more() { await resume(); await watchToasts(); note('state', (await st()).play); await shot('resumed'); await delve(Number(arg('secs', 240))); },

    // later play, sampled through ?go= links (the opening was played honestly first): an act 2 town, an act 3 zone, a boss's
    // dungeon, the Endless Deep. A look at each as it opens, what the guide says, then half a minute of real input.
    async later() {
      const stops = [
        ['stonecross', BASE + '?go=stonecross&cls=' + cls + '&town=7&lvl=11&open=1', 'town'],
        ['reedwater', BASE + '?go=reedwater&cls=' + cls + '&town=7&lvl=11&open=1', 'fields'],
        ['highmere', BASE + '?go=highmere&cls=' + cls + '&town=7&lvl=21&open=1', 'town'],
        ['rimewood', BASE + '?go=rimewood&cls=' + cls + '&town=7&lvl=23&open=1', 'fields'],
        ['deep-3', BASE + '?go=deep&cls=' + cls + '&depth=3&lvl=30&seed=5', 'dungeon'],
      ].filter(x => !arg('stop') || arg('stop').split(',').includes(x[0]));
      for (const [name, url, kind] of stops) {
        await page.goto(url);
        await page.waitForFunction(k => window.gameEye?.state().mode === 'play' && window.deepmark.play?.S.kind === k && window.deepmark.play?.started(), kind, { timeout: 300000 });
        await wait(2500); await shot(name + '-arrive');
        note(name, { state: (await st()).play, guide: await P(() => window.deepmark.hud.guide?.()), hud: await hudWords(), toasts: await toasts(), people: await people(), spots: (await spots()).map(s => s.id + ':' + s.name) });
        if (kind === 'town') { const g = await P(() => window.deepmark.hud.guide?.()); if (g?.step?.to) { await walkTo(g.step.to.x, g.step.to.z, 7, 40); await wait(700); await shot(name + '-at-guide'); } if (!phone) { await key('KeyM'); await wait(900); await shot(name + '-worldmap'); await esc(); } continue; }
        await watchToasts();
        const t0 = Date.now(); let k = 0;
        while (Date.now() - t0 < 40000) { const s = await st(); if (!s.play || s.play.dead) break; const F = await foes(); if (!F.length) break; if (F[0].d < 11) { await fight(11, 12); if (!k++) await shot(name + '-fight'); } else await walkTo(F[0].x, F[0].z, 9, 6); }
        await shot(name + '-after'); note(name + ' after', { state: (await st()).play, toasts: await P(() => window.__tl) });
      }
    },

  
    // round D15: act 1 → act 2 with fresh eyes. A hero who has finished act 1 stands in Millbridge; from there ONLY what the
    // screen says is followed, with real clicks: the guide's line and pointer, the use key / a tap, the talk's buttons, the
    // main button of whatever window opens. Notes every step, pictures at each change.
    //   node tests/d14-eyes.mjs --dev desktop --part act2 --out d15/eyes [--secs 300]
    async act2() {
      // (--from town: Millbridge with act 1's zones cleared; default: the hero walks into Stonecross, act 2's town, at level 11)
      await page.goto(BASE + (arg('from') === 'town' ? '?go=town&cls=' + cls + '&town=7&lvl=10&open=1' : '?go=stonecross&cls=' + cls + '&town=7&lvl=11&open=1'));
      await page.waitForFunction(() => window.gameEye?.state().mode === 'play' && window.deepmark.play?.started(), null, { timeout: 300000 });
      await wait(2500); await watchToasts(); await shot('millbridge-act1-done');
      const guide = () => P(() => window.deepmark.hud.guide?.());
      const place = async () => { const s = (await st()).play; return s ? s.kind + ':' + (s.place || s.name || s.zone || '') : ''; };
      const t0 = Date.now(), secs = Number(arg('secs', 300)); let here = await place(), k = 0, talks = 0, lastKey = '', same = 0, fights = 0;
      note('start', { state: (await st()).play, guide: await guide(), hud: await hudWords() });
      while (Date.now() - t0 < secs * 1000 && k < 60) {
        k++;
        const s = await st(); if (!s.play) break;
        if (s.play.dead) { await shot('dead'); note('dead', s.play); await wait(7000); const b = page.locator('[data-act=rise]').first(); if (await b.count()) await tap('[data-act=rise]'); await wait(3000); continue; }
        const now = await place(); if (now !== here) { here = now; await wait(2500); await shot('arrive-' + k); note('arrived', { place: now, guide: await guide(), hud: await hudWords(), toasts: await toasts() }); }
        // a window: a talk is read and answered (Skip all, then the first reply); anything else: its main button, else close
        if (s.windows.length) {
          if (await page.locator('.dm-talkwin').count()) {
            talks++; await wait(600); await shot('talk-' + talks);
            let presses = 0; const said = [];
            for (let i = 0; i < 12 && await page.locator('.dm-talkwin').count(); i++) {
              if (await page.locator('.dm-talkwin [data-talk=all]').count()) { await tap('.dm-talkwin [data-talk=all]'); presses++; await wait(350); continue; }
              if (await page.locator('.dm-talkwin [data-rep=skip], .dm-talkwin [data-rep=next]').count()) { await tap('.dm-talkwin [data-rep=skip], .dm-talkwin [data-rep=next]'); presses++; await wait(350); continue; }
              said.push(await page.evaluate(() => document.querySelector('.dm-talkwin .dm-say')?.innerText.replace(/\s+/g, ' ').slice(0, 700)));
              if (i < 3) await shot('talk-' + talks + '-card');
              await tap('.dm-talkwin .dm-replies [data-rep]'); presses++; await wait(900);
            }
            note('talk ' + talks, { presses, said, toasts: await toasts(), guide: await guide() });
            continue;
          }
          await wait(500); await shot('window-' + k); note('window', { windows: s.windows, text: await winText() });
          const main = page.locator('.uk-win .dm-btn.dm-main:not([disabled])').first();
          if (await main.count()) { await main.scrollIntoViewIfNeeded().catch(() => {}); if (phone) await main.tap().catch(() => {}); else await main.click().catch(() => {}); await wait(1200); await shot('window-' + k + '-after'); if ((await st()).windows.length) { await esc(); await P(() => window.deepmark.windows.closeAll()); } }
          else { await esc(); await P(() => window.deepmark.windows.closeAll()); }
          continue;
        }
        // foes close by: fight them first (and look at it once per place)
        const F = await foes();
        if (F.length && F[0].d < 11) { const r = await fight(11, 25); fights++; if (fights <= 4) await shot('fight-' + fights); note('fight', { r, hero: await hero(), toasts: await toasts() }); continue; }
        const g = await guide(); const key2 = (g?.step?.text || '') + '|' + here;
        if (key2 === lastKey) same++; else { same = 0; lastKey = key2; note('guide', { place: here, step: g?.step, pointer: g?.pointer }); }
        if (same > 5) { await shot('stuck-' + k); note('the same line after six tries: stopping', { g, hud: await hudWords(), toasts: await toasts(), spots: await spots(), people: await people() }); break; }
        if (g?.step?.kind === 'tip') { await shot('tip-' + k); note('tip', g.step.text); await tap('.dm-guide'); await wait(900); continue; }
        if (!g?.step) { await shot('no-guide-' + k); note('no guide line', { hud: await hudWords() }); break; }
        if (g.step.to) {
          // the pointer is a button: press it once, then walk by clicks until there; then use what is there
          if (same === 0 && await page.locator('.dm-gptr:not([hidden])').count()) { await tap('.dm-gptr').catch(() => {}); await wait(600); }
          const ok = await walkTo(g.step.to.x, g.step.to.z, 2.4, 50);
          await wait(500); if (same === 0) await shot('at-' + k);
          note('walked', { ok, to: g.step.to, hero: await hero(), hint: await texts('.dm-usehint, .dm-hint, [class*=usehint]') });
          if (phone) { const sp = await proj(g.step.to.x, g.step.to.z); await page.touchscreen.tap(sp.x, sp.y - 10); } else await key('KeyE');
          await wait(2200);
        } else if (F.length) { await walkTo(F[0].x, F[0].z, 9, 8); }
        else { await shot('no-target-' + k); note('a line with nowhere to go and nobody to fight', g); break; }
      }
      note('end', { seconds: (Date.now() - t0) / 1000, state: (await st()).play, guide: await guide(), talks, fights, toastLog: await P(() => window.__tl) });
      await shot('end');
      if (!phone) await key('KeyK'); else await page.locator('#hud [data-act=skills]').first().tap(); await wait(900); await shot('skills'); await esc(); await P(() => window.deepmark.windows.closeAll());
      if (!phone) await key('KeyM'); else await P(() => window.deepmark.map()); await wait(900); await shot('worldmap'); await esc(); await P(() => window.deepmark.windows.closeAll());
    },

  };
}
