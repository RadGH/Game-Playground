// Tabard art review → games.radgh.com accounts, against a LOCAL rgs-api (never the live one): the artist signs in,
// sends the changed files with a note and credit, a repeat send is refused as "nothing new", the owner opens the send
// from the server in the compare page and approves it with a comment, the artist sees it, the admin page lists it.
//
// Needs a local Postgres role that can create databases and an RGS checkout WITH the art routes and its npm packages
// (RGS_REPO; default: the art-submissions worktree ../rgs-art-submissions if it exists, else ../rads-game-server):
//   RGS_TEST_PGPORT=55432 npx playwright test avatar-3d/tabard/tests/review-submit.spec.js
// (PGHOST / PGUSER / PGPASSWORD default to 127.0.0.1 / rgs_test / rgs_test like the API's own tests.)
// Skipped without RGS_TEST_PGPORT. Shots: avatar-3d/tabard/shots/review-tool/send_*.png.
import { test, expect } from '@playwright/test';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeFixture } from './review-fixture.mjs';

const PGPORT = process.env.RGS_TEST_PGPORT;
const RGS = path.resolve(process.env.RGS_REPO || ['../rgs-art-submissions', '../rads-game-server'].find(d => fs.existsSync(path.join(d, 'api/src/art.js'))) || '../rads-game-server');
const PLAY = path.resolve('.');
const DB = 'rgs_art_page_test', API_PORT = 8619, SITE_PORT = 8618;
const SECRET = 'page-test-secret-0123456789abcdef';
const SHOTS = 'avatar-3d/tabard/shots/review-tool';
test.skip(!PGPORT, 'set RGS_TEST_PGPORT to a local Postgres (see the header)');

let api = null, site = null, zip = null, artDir = null;
const env = () => ({ ...process.env, PGHOST: process.env.PGHOST || '127.0.0.1', PGUSER: process.env.PGUSER || 'rgs_test', PGPASSWORD: process.env.PGPASSWORD || 'rgs_test', PGPORT });
async function apiCall(method, p, body, token) {
  const r = await fetch(`http://127.0.0.1:${API_PORT}/api${p}`, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
}

test.beforeAll(async () => {
  test.setTimeout(120_000);
  zip = (await makeFixture()).out;
  const pg = createRequire(path.join(RGS, 'api/package.json'))('pg');
  Object.assign(process.env, env());
  const c = new pg.Client({ database: 'postgres' }); await c.connect();
  await c.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`); await c.query(`CREATE DATABASE ${DB}`); await c.end();
  artDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rgs-art-page-'));
  const e = { ...env(), PGDATABASE: DB, RGS_PORT: String(API_PORT), RGS_HOST: '127.0.0.1', RGS_PEPPER: 'page-test', RGS_NO_RATE_LIMIT: '1', RGS_ADMIN_SECRET: SECRET, RGS_ART_DIR: artDir, RGS_SENDGRID_API_KEY: '' };
  await new Promise((ok, fail) => { const m = spawn(process.execPath, [path.join(RGS, 'api/src/migrate.js')], { env: e, stdio: 'inherit' }); m.on('exit', code => (code ? fail(new Error('migrate ' + code)) : ok())); });
  api = spawn(process.execPath, [path.join(RGS, 'api/src/server.js')], { env: e, stdio: ['ignore', 'pipe', 'inherit'] });
  await new Promise(ok => api.stdout.on('data', d => { if (/listening/.test(String(d))) ok(); }));
  // the admin page as on the droplet: the RGS site at /, the playground snapshot at /playground/
  site = http.createServer((req, res) => {
    const u = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let f = u.startsWith('/playground/') ? path.join(PLAY, u.slice('/playground/'.length)) : path.join(RGS, 'site', u);
    if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
    if (!fs.existsSync(f)) { res.writeHead(404); return res.end('no'); }
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }[path.extname(f)] || 'application/octet-stream';
    res.writeHead(200, { 'content-type': type }); fs.createReadStream(f).pipe(res);
  });
  await new Promise(ok => site.listen(SITE_PORT, '127.0.0.1', ok));
});
test.afterAll(async () => { api?.kill(); site?.close(); if (artDir) fs.rmSync(artDir, { recursive: true, force: true }); });

/** Open a page signed in as `token` against the local API. */
async function signedIn(page, url, token) {
  const origin = new URL(url).origin;
  await page.goto(origin + '/favicon.ico').catch(() => {});
  await page.evaluate(([api, t]) => { localStorage.setItem('rgs.api', api); if (t) localStorage.setItem('rgs.session', JSON.stringify({ access_token: t })); else localStorage.removeItem('rgs.session'); }, [`http://127.0.0.1:${API_PORT}/api`, token]);
  await page.goto(url);
}

for (const [name, size] of Object.entries({ desktop: { width: 1366, height: 860 }, phone: { width: 390, height: 844 } })) {
  test(`send to the owner (${name}): sign in, send, duplicates, approve, status`, async ({ page }) => {
    test.setTimeout(240_000);
    await page.setViewportSize(size);
    const artist = (await apiCall('POST', '/auth/signup', { username: `bea_${name}`, password: 'correct horse' })).json.session.access_token;
    const owner = (await apiCall('POST', '/auth/signup', { username: `own_${name}`, password: 'correct horse' })).json.session.access_token;
    const pg = createRequire(path.join(RGS, 'api/package.json'))('pg');
    const c = new pg.Client({ database: DB }); await c.connect(); await c.query(`UPDATE rgs.users SET admin = true WHERE username = $1`, [`own_${name}`]); await c.end();

    // signed out: the page still compares, the card asks to sign in
    await signedIn(page, 'http://localhost:8401/avatar-3d/tabard/review/', null);
    await page.waitForFunction(() => window.__review?.ready);
    await expect(page.locator('#private')).toContainText('nothing is uploaded unless you sign in');
    await page.setInputFiles('#zip-input', zip);
    await page.waitForFunction(() => window.__review.actors?.length === 2, null, { timeout: 120_000 });
    await expect(page.locator('#send-signin')).toBeVisible();

    // signed in as the artist
    await signedIn(page, 'http://localhost:8401/avatar-3d/tabard/review/', artist);
    await page.waitForFunction(() => window.__review?.ready && window.__review.submit);
    await page.setInputFiles('#zip-input', zip);
    await page.waitForFunction(() => window.__review.actors?.length === 2, null, { timeout: 120_000 });
    await expect(page.locator('#send-btn')).toBeEnabled();
    await expect(page.locator('#credit-name')).toHaveValue(`bea_${name}`);
    await page.locator('#send-note').fill('Red stripe test, bigger sallet');
    await page.locator('#credit-name').fill('Bea Painter');
    await page.locator('#credit-github').fill('-bad-');
    await expect(page.locator('.rv-hint')).toHaveClass(/rv-bad/);
    await page.locator('#send-btn').click();
    await expect(page.locator('#send-msg')).toContainText('Fix the GitHub username');
    await page.locator('#credit-github').fill('bea-paints');
    await page.locator('#send-btn').click();
    await expect(page.locator('#send-msg')).toContainText('3 changed files kept', { timeout: 30_000 });   // texture, model, paint sheet (.jpg: the API takes JPEG since kit v2)
    const id = await page.evaluate(() => window.__review.submit.last.id);
    await expect(page.locator(`#my-sends [data-id="${id}"]`)).toContainText('Waiting for the owner');
    await page.locator('#send-card').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${SHOTS}/send_${name}_sent.png` });
    // the same zip again: nothing new
    await page.locator('#send-btn').click();
    await expect(page.locator('#send-msg')).toContainText('already sent', { timeout: 30_000 });

    // the owner opens it from the server and approves it
    await signedIn(page, `http://localhost:8401/avatar-3d/tabard/review/?submission=${id}`, owner);
    await page.waitForFunction(() => window.__review?.ready && window.__review.actors?.length === 2, null, { timeout: 120_000 });
    const ch = await page.evaluate(() => window.__review.changes.map(c => c.path).sort());
    expect(ch).toEqual(['paint-sheets/belt_highmoor.jpg', 'props/sallet_highmoor.glb', 'textures/bodies/male/highmoor.png']);
    await expect(page.locator('#owner-card')).toContainText('Bea Painter (GitHub bea-paints)');
    await page.locator('#review-comment').fill('Great, thanks!');
    await page.locator('#owner-card [data-status=approved]').click();
    await expect(page.locator('#review-msg')).toContainText('Marked approved');
    await page.screenshot({ path: `${SHOTS}/send_${name}_owner.png` });

    // the admin page lists it
    await signedIn(page, `http://127.0.0.1:${SITE_PORT}/admin/#art`, owner);
    await page.locator('select[data-filter=art-status]').selectOption('all');
    await expect(page.locator(`[data-art="${id}"]`)).toContainText(`bea_${name}`);
    await expect(page.locator(`[data-art="${id}"]`)).toContainText('2 changed files');
    await expect(page.locator(`[data-art="${id}"] a`)).toHaveAttribute('href', new RegExp(`review/\\?submission=${id}$`));
    await page.screenshot({ path: `${SHOTS}/send_${name}_admin.png`, fullPage: true });

    // the artist sees the status and the comment
    await signedIn(page, 'http://localhost:8401/avatar-3d/tabard/review/', artist);
    await expect(page.locator(`#my-sends [data-id="${id}"]`)).toContainText('Approved', { timeout: 30_000 });
    await expect(page.locator(`#my-sends [data-id="${id}"]`)).toContainText('Great, thanks!');
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
    expect(await page.evaluate(() => window.__review.errors)).toEqual([]);
  });
}
