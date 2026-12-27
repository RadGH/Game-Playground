// Girderfall R6 (owner reports #332, #333, 12-26, iPhone Chrome 402×538): which house is the middle one and where the
// edges are (target / keep-safe marks and labels, the site edge on the ground), objectives that never cover the play view
// on a phone (the compact strip), and a bug report's picture that shows the scene (not all black).
// Sizes: iPhone at the owner's 402×538, a 390×844 phone, the same phone in landscape (844×390), a desktop; WebKit as an
// iPhone 13 too. Jobs: old-party, old-square, and the jobs with the most goals. Pictures in shots/r6/.
//   node prototypes/girderfall/tests/r6-look.mjs [--base http://localhost:8401] [--tag after] [--only chromium|webkit]
import { chromium, webkit, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'shots', 'r6'); mkdirSync(OUT, { recursive: true });
const arg = (n, d) => (process.argv.includes(n) ? process.argv[process.argv.indexOf(n) + 1] : d);
const TAG = arg('--tag', 'after'), BASE = arg('--base', 'http://localhost:8401');
let failed = 0; const errors = [], report = [];
const check = (ok, what) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what); report.push({ ok: !!ok, what }); };

const SIZES = [
  { tag: 'owner', engine: 'chromium', vp: { width: 402, height: 538 }, phone: true },
  { tag: 'phone', engine: 'chromium', vp: { width: 390, height: 844 }, phone: true },
  { tag: 'land', engine: 'chromium', vp: { width: 844, height: 390 }, phone: true },
  { tag: 'desk', engine: 'chromium', vp: { width: 1366, height: 860 }, phone: false },
  { tag: 'iphone13', engine: 'webkit', device: 'iPhone 13' },
];
const JOBS = ['old-party', 'old-square', 'mine-domino', 'tower'];

for (const S of SIZES) {
  if (arg('--only') && arg('--only') !== S.engine) continue;
  const browser = await (S.engine === 'webkit' ? webkit : chromium).launch();
  try {
    const opts = S.device ? { ...devices[S.device] } : { viewport: S.vp, isMobile: S.phone, hasTouch: S.phone, deviceScaleFactor: S.phone ? 2 : 1 };
    const ctx = await browser.newContext(opts);
    const page = await ctx.newPage(); page.on('pageerror', e => errors.push(`${S.tag}: ${String(e).slice(0, 300)}`));
    await page.addInitScript(() => localStorage.setItem('rgs.api', 'http://127.0.0.1:9/api'));
    await page.goto(`${BASE}/prototypes/girderfall/`);
    await page.waitForFunction(() => window.gameEye?.state().mode === 'title' && !window.gameEye.state().loading, null, { timeout: 60000 });
    await page.evaluate(() => { const A = window.gameEye.app; A.saves.write = () => {}; for (const j of A.jobs) A.save.jobs[j.id] ||= { stars: 1, spent: 0, at: 1, tries: 1 }; });
    const jobs = S.tag === 'owner' || S.tag === 'iphone13' || S.tag === 'phone' ? JOBS : JOBS.slice(0, 2);
    for (const id of jobs) {
      await page.evaluate(id => window.gameEye.app.startJob(id, { brief: false }), id);
      await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 90000 }); await page.waitForTimeout(2200);
      const shot = `${TAG}-${S.tag}-${id}`;
      await page.screenshot({ path: join(OUT, `${shot}.jpg`), type: 'jpeg', quality: 74 });
      const m = await page.evaluate(() => {
        const top = document.querySelector('[data-top]').getBoundingClientRect(), H = innerHeight;
        const tags = [...document.querySelectorAll('.gf-tag:not([hidden])')].map(e => { const r = e.getBoundingClientRect(); return { text: e.textContent.trim(), r: [r.left, r.top, r.right, r.bottom] }; });
        const btns = [...document.querySelectorAll('.gf-mark:not([hidden]), [data-side] button')].map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; });
        const strip = document.querySelector('[data-goalstrip]'); const sv = strip && !strip.hidden ? strip.textContent.trim() : '';
        return { topH: Math.round(top.bottom), H, tags, btns, strip: sv, goals: window.gameEye.app.job.level.goals.length, edge: !!window.gameEye.app.view.siteEdgeOn?.() };
      });
      const share = m.topH / m.H;
      check(share <= (S.tag === 'desk' ? 0.2 : S.tag === 'land' ? 0.36 : 0.26), `${S.tag} ${id}: the top bar takes ${Math.round(share * 100)}% of the height (${m.topH}px of ${m.H}; ${m.goals} goals${m.strip ? `; strip "${m.strip}"` : ''})`);
      const want = new Set((await page.evaluate(() => window.gameEye.app.job.level.goals.map(g => g.building))));
      check(m.tags.length >= 1 && m.tags.length <= Math.min(3, want.size), `${S.tag} ${id}: ${m.tags.length} labels on the buildings, at most 3 (${m.tags.map(t => t.text).join(' | ')})`);
      const under = m.tags.filter(t => m.btns.some(b => t.r[0] < b[2] && b[0] < t.r[2] && t.r[1] < b[3] && b[1] < t.r[3]));
      check(!under.length, `${S.tag} ${id}: no label under a machine or side button (${under.map(t => t.text).join(' | ')})`);
      let overlap = 0; for (let i = 0; i < m.tags.length; i++) for (let j = i + 1; j < m.tags.length; j++) { const a = m.tags[i].r, b = m.tags[j].r; if (a[0] < b[2] - 1 && b[0] < a[2] - 1 && a[1] < b[3] - 1 && b[1] < a[3] - 1) overlap++; }
      check(overlap === 0, `${S.tag} ${id}: no two labels overlap (${overlap})`);
      check(m.edge, `${S.tag} ${id}: the site edge is drawn`);
      // the full list opens from the strip and closes again
      if (m.strip) {
        await page.click('[data-goalstrip]'); await page.waitForTimeout(400);
        const open = await page.evaluate(() => { const l = document.querySelector('[data-goallist]'); return l && !l.hidden ? l.querySelectorAll('.gf-goal').length : 0; });
        check(open === m.goals, `${S.tag} ${id}: tapping the strip lists all ${m.goals} goals (${open})`);
        const all = await page.evaluate(() => document.querySelectorAll('.gf-tag:not([hidden])').length);
        // (on a short screen the open list covers part of the site: a label with no room near its building is hidden, never misplaced)
        check(all >= Math.ceil(want.size * 0.6), `${S.tag} ${id}: with the list open the goal buildings are labelled where there is room (${all} of ${want.size})`);
        await page.screenshot({ path: join(OUT, `${shot}-list.jpg`), type: 'jpeg', quality: 74 });
        // a row in the list lights its building
        const last = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-goallist] .gf-goal')].pop(); b.click(); return b.dataset.building; });
        await page.waitForTimeout(300);
        const hi = await page.evaluate(() => [...document.querySelectorAll('.gf-tag.hi')].map(e => e.querySelector('b').textContent));
        check(hi.length === 1 && await page.evaluate(() => document.querySelector('[data-goallist]').hidden), `${S.tag} ${id}: tapping a row closes the list and lights that building's label (${last} -> ${hi})`);
        await page.screenshot({ path: join(OUT, `${shot}-lit.jpg`), type: 'jpeg', quality: 74 });
        await page.click('[data-goalstrip]'); await page.waitForTimeout(300); await page.click('[data-goalstrip]'); await page.waitForTimeout(300);
        check(await page.evaluate(() => document.querySelector('[data-goallist]').hidden), `${S.tag} ${id}: tapping the strip again closes it`);
      }
      // the bug report's picture
      if (id === 'old-party') {
        const shotInfo = await page.evaluate(async () => {
          // (as the report window takes it: opened from a tap, between frames; then the window's own note)
          const A = window.gameEye.app; await new Promise(r => setTimeout(r, 50));
          const url = A.reporter.screenshot(); A.act('report'); await new Promise(r => setTimeout(r, 400));
          const note = document.querySelector('.uk-rep-note')?.textContent || ''; A.windows.closeAll();
          if (!/picture/i.test(note)) return { url: false, note };
          if (!url) return { url: false };
          const img = new Image(); img.src = url; await img.decode();
          const c = document.createElement('canvas'); c.width = 48; c.height = 48; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 48, 48);
          const d = g.getImageData(0, 0, 48, 48).data; let max = 0, sum = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; max = Math.max(max, l); sum += l; }
          return { url: true, bytes: url.length, w: img.naturalWidth, h: img.naturalHeight, max, mean: sum / (48 * 48) };
        });
        check(shotInfo.url && shotInfo.mean > 25 && shotInfo.max > 80, `${S.tag}: the bug report's picture shows the scene (${JSON.stringify(shotInfo)})`);
        check(!shotInfo.url || shotInfo.bytes <= 400000, `${S.tag}: the report picture fits 400 kB`);
      }
      // night: a night job's labels and edge (Night Strip)
    }
    if (S.tag === 'owner') {
      // once something has come down the labels go quiet (name only)
      await page.evaluate(() => window.gameEye.app.startJob('old-party', { brief: false }));
      await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 90000 }); await page.waitForTimeout(1500);
      await page.evaluate(() => { window.gameEye.app.job.goes = 1; }); await page.waitForTimeout(500);
      const q = await page.evaluate(() => [...document.querySelectorAll('.gf-tag:not([hidden])')].map(e => e.classList.contains('quiet')));
      check(q.length && q.every(Boolean), `${S.tag} old-party: labels go quiet after the first bang (${q})`);
      await page.screenshot({ path: join(OUT, `${TAG}-${S.tag}-old-party-quiet.jpg`), type: 'jpeg', quality: 74 });
      await page.evaluate(() => window.gameEye.app.startJob('night-hotel', { brief: false }));
      await page.waitForFunction(() => !window.gameEye.state().loading, null, { timeout: 90000 }); await page.waitForTimeout(2200);
      await page.screenshot({ path: join(OUT, `${TAG}-${S.tag}-night-hotel.jpg`), type: 'jpeg', quality: 74 });
    }
  } finally { await browser.close(); }
}
writeFileSync(join(OUT, `report-${TAG}.json`), JSON.stringify({ failed, errors, report }, null, 1));
if (errors.length) { console.log('page errors:'); for (const e of errors) console.log('  ', e); }
console.log(failed || errors.length ? `${failed} failed, ${errors.length} page errors` : 'all ok');
process.exit(failed || errors.length ? 1 : 0);
