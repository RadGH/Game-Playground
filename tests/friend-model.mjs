// The unlisted guest-character page (guest/4u49q8dfs3/): screenshots on desktop + phone, and a fit check of every
// Tabard clip on his model, both versions (v1 2026-12-06, v2 2026-12-10), with and without his mask + glove.
// Dev server 8401. Results stay on this machine: test-results/friend-model/.
//   node tests/friend-model.mjs shots     — page pictures (desktop + phone), item close-ups, 0 console errors
//   node tests/friend-model.mjs report    — per version, items off / on: every clip × the held item it fits: biggest vertex
//                                           move per 1/60 s (his vs ours), bone copy error, closest fists; with the items on,
//                                           how the mask + glove sit on him, the Tabard man and the Tabard woman
//   node tests/friend-model.mjs send      — the feedback + "Send a new version" cards against a mocked games.radgh.com API
//   node tests/friend-model.mjs           — shots + report + send
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import zlib from 'node:zlib';

const OUT = new URL('../test-results/friend-model/', import.meta.url);
mkdirSync(OUT, { recursive: true });
const URL0 = 'http://localhost:8401/guest/4u49q8dfs3/';
const mode = process.argv[2] || 'all';
const browser = await chromium.launch();
const errors = [];
async function open(viewport, mock = null, query = '') {
  const page = await browser.newPage({ viewport, deviceScaleFactor: viewport.width < 500 ? 2 : 1, isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console ' + m.text()); });
  // the account server: LAN pages post to the LIVE API (games.radgh.com) since 86a88773a. Catch every API call here so a
  // test never lands in the real report inbox (#325 did, 2026-12-13); answer signed out unless a test mocks more.
  const api = mock || (r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ user: null }) }));
  await page.route('http://localhost:8600/api/**', api);
  await page.route('https://games.radgh.com/api/**', api);
  await page.goto(URL0 + query);
  await page.waitForFunction(() => window.__guest?.ready, null, { timeout: 180000 });
  return page;
}
const shot = (page, name) => page.screenshot({ path: new URL(name + '.png', OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
const top = page => page.evaluate(() => document.querySelector('.gm-panel').scrollTo(0, 0));
/** play a clip from the start once it is built (extra clips are made on first play) */
const start = (page, hold, clip) => page.evaluate(async ([h, c]) => {
  const G = window.__guest; if (h) await G.hold(h); G.play(c, 0);
  for (let i = 0; i < 4; i++) { G.step(1 / 60); await new Promise(r => setTimeout(r, 30)); }
  G.play(c, 0);
}, [hold, clip]);
const settle = (page, s = 1.2) => page.evaluate(s => { const G = window.__guest; G.manual = true; for (let i = 0; i < s * 30; i++) G.step(1 / 30); }, s);
const ev = (page, fn, arg) => page.evaluate(fn, arg);

if (mode === 'all' || mode === 'shots') {
  for (const [label, vp] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    const page = await open(vp);
    const snap = async name => { await top(page); await shot(page, `${label}_${name}`); };
    await settle(page); await snap('v2_idle');
    const url = await page.evaluate(() => location.search);
    if (url) errors.push(`${label}: default url not clean: ${url}`);
    await page.click('#versions [data-id="1"]'); await settle(page, 0.3); await snap('v1_idle');
    if (!/v=1/.test(await page.evaluate(() => location.search))) errors.push(`${label}: ?v=1 not in the url`);
    await page.click('#versions [data-id="2"]');
    await page.click('#mask'); await page.click('#glove'); await settle(page, 0.3); await snap('v2_items');
    await page.click('#beside [data-id="both"]'); await page.waitForFunction(() => window.__guest.woman);
    await start(page, 'sword', 'idle'); await settle(page); await snap('both_sword');
    await page.click('#grip'); await settle(page, 0.3); await snap('both_sword_grip'); await page.click('#grip');
    await start(page, 'shield', 'block'); await settle(page, 0.6); await snap('both_shield_block');
    await start(page, 'none', 'walk'); await settle(page, 0.5); await snap('both_walk');
    await page.click('#beside [data-id="man"]'); await settle(page, 0.2); await snap('man_beside');
    await page.click('#beside [data-id="none"]'); await page.click('#mask'); await page.click('#glove');
    await start(page, 'bow', 'bow'); await settle(page, 1.3); await snap('bow_draw');
    await start(page, 'staff', 'castStaff'); await settle(page, 0.8); await snap('staff_cast');
    await start(page, 'great', 'twohand'); await settle(page, 0.7); await snap('twohand_swing');
    await page.click('#bones'); await start(page, 'none', 'run'); await settle(page, 0.3); await snap('run_bones'); await page.click('#bones');
    await start(page, 'none', 'clap'); await settle(page, 1.0); await snap('clap');
    await start(page, null, 'own'); await settle(page, 1); await snap('v2_own_idle');
    await page.click('#versions [data-id="1"]'); await settle(page, 1); await snap('v1_own_idle');
    await page.click('#versions [data-id="2"]');
    if (label === 'desktop') {   // close-ups of the mask and the glove on all three (front and back)
      await page.click('#mask'); await page.click('#glove'); await page.click('#beside [data-id="both"]'); await start(page, 'none', 'idle'); await settle(page, 1);
      for (const [nm, p, t] of [['heads_front', [0, 1.75, 2.3], [0, 1.62, 0]], ['heads_back', [0, 1.75, -2.3], [0, 1.62, 0]],
        ['gloves_front', [-0.3, 1.2, 2.4], [0, 1.0, 0]], ['gloves_side', [-2.4, 1.3, 0.6], [0, 1.0, 0]]]) {
        await ev(page, ([p, t]) => window.__guest.view(p, t), [p, t]); await settle(page, 0.05); await snap('close_' + nm);
      }
      await ev(page, () => window.__guest.view());
      await page.click('#beside [data-id="none"]'); await page.click('#mask'); await page.click('#glove');
    }
    if (label === 'phone') { await page.evaluate(() => document.querySelector('.gm-panel').scrollTo(0, 99999)); await shot(page, `${label}_panel_end`); }
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) errors.push(`${label}: page scrolls sideways by ${over}px`);
    await page.close();
  }
  // deep link: the old version, both Tabard people, the mask on
  const page = await open({ width: 1366, height: 860 }, null, '?v=1&beside=both&mask=1');
  const st = await page.evaluate(() => ({ v: window.__guest.state.v, beside: window.__guest.state.beside, glove: window.__guest.state.glove, mask: window.__guest.state.mask, url: location.search }));
  if (st.v !== 1 || st.beside !== 'both' || st.glove !== false || st.mask !== true || !/mask=1/.test(st.url)) errors.push('deep link wrong ' + JSON.stringify(st));
  await settle(page); await top(page); await shot(page, 'desktop_deeplink_v1_both_mask');
  await page.close();
}

if (mode === 'all' || mode === 'report') {
  const page = await open({ width: 900, height: 700 });
  const all = {};
  for (const v of [1, 2]) for (const items of [false, true]) {
    const res = await page.evaluate(async ([v, items]) => {
      const G = window.__guest; G.manual = true; G.measuring = true;
      G.setVersion(v); await G.setItem('mask', items); await G.setItem('glove', items); await G.setBeside(items ? 'both' : 'none');
      const { EXTRA, LIBRARY_GROUPS } = await import('../../avatar-3d/tabard/js/anims-catalog.js');
      const THREE = await import('three');
      // which hands each clip is checked with
      const HOLD = { Sword: 'sword', Shield: 'shield', 'Axe & mace': 'sword', Dagger: 'sword', Staff: 'staff', Spear: 'staff', 'Wand, orb & tome': 'staff', 'Bow & crossbow': 'bow', 'Two-handers': 'great', 'Dual wield': 'sword' };
      const lib = Object.values(LIBRARY_GROUPS).flat();
      const names = [...new Set([...lib, ...Object.keys(EXTRA)])].filter(n => !/^(luteIdle|lutePlay)$/.test(n));
      const groupOf = n => EXTRA[n]?.group || Object.entries(LIBRARY_GROUPS).find(([, v]) => v.includes(n))?.[0] || 'Move';
      const vv = new THREE.Vector3();
      const snap = m => { const P = m.geometry.attributes.position, c = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, vv); c[i * 3] = vv.x; c[i * 3 + 1] = vv.y; c[i * 3 + 2] = vv.z; } return c; };
      const most = (p, c) => { let w = 0; for (let i = 0; i < c.length; i += 3) w = Math.max(w, Math.hypot(c[i] - p[i], c[i + 1] - p[i + 1], c[i + 2] - p[i + 2])); return w; };
      const WHO = items ? ['him', 'man', 'woman'] : [];
      const out = []; let held = null;
      for (const name of names) {
        const want = HOLD[groupOf(name)] || 'none';
        if (want !== held) { await G.hold(want); held = want; }
        // let the clip build (extra clips are made on first play), then sample it from the start at 60 steps a second
        G.play(name, 0);
        for (let i = 0; i < 4; i++) { G.step(1 / 60); await new Promise(r => setTimeout(r, 20)); }
        G.play(name, 0);
        G.fitReset();
        const dur = Math.min(4, G.tabard.duration() || 2), steps = Math.round(dur * 60);
        let pg = null, pt = null, jumpHis = 0, jumpOurs = 0, fistHis = 9, fistOurs = 9, boneErr = 0;
        const fit = {};
        for (let s = 0; s < steps; s++) {
          G.step(1 / 60);
          const cg = snap(G.guestMesh), ct = snap(G.tabardBody);
          if (pg && s > 2) { jumpHis = Math.max(jumpHis, most(pg, cg)); jumpOurs = Math.max(jumpOurs, most(pt, ct)); }
          pg = cg; pt = ct;
          const f = G.measure(); fistHis = Math.min(fistHis, f.fists.his); fistOurs = Math.min(fistOurs, f.fists.ours); boneErr = Math.max(boneErr, f.boneError);
          if (WHO.length && s % 6 === 0) for (const who of WHO) for (const kind of ['mask', 'glove']) {
            const r = G.itemFit(kind, who), k = `${kind}_${who}`, o = fit[k] || (fit[k] = { poke: 0, deepestCm: 0, driftCm: 0, gapCm: 0 });
            o.poke = Math.max(o.poke, r.poke); o.deepestCm = Math.max(o.deepestCm, r.deepestCm); o.driftCm = Math.max(o.driftCm, r.driftCm); o.gapCm = Math.max(o.gapCm, r.gapCm);
          }
        }
        const cm = m => +(m * 100).toFixed(1);
        out.push({ name, group: groupOf(name), held: want, seconds: +dur.toFixed(2), reach: !!EXTRA[name]?.reach,
          jumpHisCm: cm(jumpHis), jumpOursCm: cm(jumpOurs), closestFistsHisCm: cm(fistHis), closestFistsOursCm: cm(fistOurs), boneErr: +boneErr.toFixed(5), fit });
      }
      return { clips: out, facts: G.measure() };
    }, [v, items]);
    const key = `v${v}_${items ? 'items' : 'bare'}`; all[key] = res;
    const c = res.clips, by = k => [...c].sort((a, b) => b[k] - a[k]);
    console.log(`== ${key}: clips ${c.length}`);
    console.log(' biggest move of any vertex in 1/60 s (his/ours, cm):', by('jumpHisCm').slice(0, 6).map(r => `${r.name}:${r.jumpHisCm}/${r.jumpOursCm}`).join(' '));
    console.log(' his jump over ours: worst ratio', Math.max(...c.map(r => r.jumpHisCm / Math.max(1, r.jumpOursCm))).toFixed(2), 'clips over 60 cm his', c.filter(r => r.jumpHisCm > 60).length, 'ours', c.filter(r => r.jumpOursCm > 60).length);
    console.log(' bone copy error (largest skin matrix difference, all clips):', Math.max(...c.map(r => r.boneErr)));
    console.log(' hands-meet clips, closest fists his/ours cm:', c.filter(r => r.reach || /clap|pray|crossArms|twohand|thrust2h|reload/.test(r.name)).map(r => `${r.name}:${r.closestFistsHisCm}/${r.closestFistsOursCm}`).join(' '));
    if (items) for (const k of Object.keys(c[0].fit)) {
      const w = f => Math.max(...c.map(r => r.fit[k][f]));
      const worst = [...c].sort((a, b) => b.fit[k].driftCm - a.fit[k].driftCm).slice(0, 3).map(r => `${r.name}:${r.fit[k].driftCm}`).join(' ');
      console.log(` ${k}: most body corners through it ${w('poke')}, deepest ${w('deepestCm')} cm, largest gap ${w('gapCm')} cm, most drift ${w('driftCm')} cm (${worst})`);
    }
    const bad = c.filter(r => r.boneErr > 0.001);
    if (bad.length) errors.push(`${key}: bone copy differs from the Tabard man in ${bad.map(r => r.name).join(', ')}`);
  }
  writeFileSync(new URL('report.json', OUT), JSON.stringify(all, null, 1));
  console.log('facts v2', JSON.stringify({ ...all.v2_items.facts, fists: undefined }));
  await page.close();
}
if (mode === 'all' || mode === 'send') {
  // a tiny stored zip holding the real .glb
  const glb = readFileSync(new URL('../guest/4u49q8dfs3/other-character-v2.glb', import.meta.url));
  const zipOf = (name, data) => {
    const n = Buffer.from(name), crc = zlib.crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(n.length, 26);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(n.length, 28);
    const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(46 + n.length, 12); end.writeUInt32LE(30 + n.length + data.length, 16);
    return Buffer.concat([lh, n, data, ch, n, end]);
  };
  const results = {};
  for (const [label, vp] of [['desktop', { width: 1366, height: 860 }], ['phone', { width: 390, height: 844 }]]) {
    const posts = [];
    let signedIn = false;
    const user = { id: 'u1', username: 'ScottishStump', name: 'ScottishStump' };
    const mock = async route => {
      const req = route.request(), url = new URL(req.url()), p = url.pathname.replace(/^\/api/, '');
      const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
      if (p === '/auth/session' || p === '/auth/user') return json(200, { user: signedIn ? user : null });
      if (p === '/report/general' && req.method() === 'POST') { posts.push(['report', req.postDataJSON()]); return json(200, { ok: true, id: '101' }); }
      if (p === '/art/submissions' && req.method() === 'POST') { const b = req.postDataJSON(); posts.push(['art', { ...b, zip: b.zip.length }]); return json(200, { id: '7', status: 'pending', files: [{ path: 'OtherCharacter.glb', kind: 'model', bytes: glb.length }], skipped: { ignored: [] } }); }
      return json(404, { error: { code: 'not_found', message: 'No such endpoint' } });
    };
    const page = await open(vp, mock);
    await page.waitForFunction(() => window.__guest.send?.ready, null, { timeout: 30000 });
    // feedback, signed out, with a picture
    await page.evaluate(() => window.__guest.play('slash', 0));
    await page.fill('#fb-text', 'Test: the slash pops at the end');
    await page.fill('#fb-name', 'Stump');
    await page.locator('#feedback-card').scrollIntoViewIfNeeded();
    await page.click('#fb-send');
    await page.waitForFunction(() => /Slash/.test(document.querySelector('#fb-state').textContent), null, { timeout: 5000 });
    await page.waitForFunction(() => /Thanks/.test(document.querySelector('#fb-msg').textContent), null, { timeout: 15000 });
    await page.locator('#feedback-card').screenshot({ path: new URL(`${label}_feedback_sent.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
    await page.locator('#upload-card').screenshot({ path: new URL(`${label}_upload_signed_out.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
    const fbPost = posts.find(x => x[0] === 'report')?.[1];
    // sign in (the mock says yes), then a .7z is refused here and a .zip is sent
    signedIn = true;
    await page.evaluate(async () => { const { account } = await import('../../shared/rgs-account.js'); await account.user({ fresh: true }); });
    await page.waitForSelector('#up-file', { state: 'attached', timeout: 15000 });
    await page.setInputFiles('#up-file', { name: 'Other Character Test.7z', mimeType: 'application/x-7z-compressed', buffer: Buffer.from([0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c, 0, 4]) });
    await page.waitForFunction(() => /zip it as a \.zip/.test(document.querySelector('#up-msg').textContent));
    const sevenMsg = await page.textContent('#up-msg');
    await page.locator('#up-msg').scrollIntoViewIfNeeded();
    await page.locator('#upload-card').screenshot({ path: new URL(`${label}_upload_7z_refused.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
    await page.setInputFiles('#up-file', { name: 'Other Character Test.zip', mimeType: 'application/zip', buffer: zipOf('Other Character Test/OtherCharacter.glb', glb) });
    await page.fill('#up-note', 'arms shorter');
    await page.click('#up-send');
    await page.waitForFunction(() => /Radley will load it in/.test(document.querySelector('#up-msg').textContent), null, { timeout: 15000 });
    await page.locator('#up-msg').scrollIntoViewIfNeeded();
    await page.locator('#upload-card').screenshot({ path: new URL(`${label}_upload_sent.png`, OUT).pathname.replace(/^\/([A-Z]:)/, '$1') });
    const artPost = posts.find(x => x[0] === 'art')?.[1];
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (over > 0) errors.push(`${label}: page scrolls sideways by ${over}px`);
    results[label] = { feedback: fbPost && { page: fbPost.page, kind: fbPost.kind, who: fbPost.who, state: fbPost.state, shotKB: fbPost.shot ? Math.round(fbPost.shot.length / 1024) : null, shotType: fbPost.shot?.slice(0, 15) },
      sevenMsg, upload: artPost && { project: artPost.project, page: artPost.page, note: artPost.note, zipChars: artPost.zip } };
    if (!fbPost || fbPost.page !== 'guest-4u49q8dfs3' || fbPost.kind !== 'feedback' || fbPost.state?.clip !== 'slash' || !fbPost.shot || fbPost.shot.length > 400000) errors.push(label + ': feedback post wrong ' + JSON.stringify(results[label].feedback));
    if (!artPost || artPost.project !== 'guest' || artPost.page !== 'guest-4u49q8dfs3') errors.push(label + ': upload post wrong');
    if (posts.filter(x => x[0] === 'art').length !== 1) errors.push(label + ': the .7z was sent');
    await page.close();
  }
  writeFileSync(new URL('send.json', OUT), JSON.stringify(results, null, 1));
  console.log(JSON.stringify(results, null, 1));
}
await browser.close();
writeFileSync(new URL('errors.json', OUT), JSON.stringify(errors, null, 1));
console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : '0 console errors');
