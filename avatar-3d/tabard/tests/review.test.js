// Tabard art review: zip reader / writer, .glb picture swaps, the createTabard override hook, the importer.
// node --test avatar-3d/tabard/tests/review.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { readZip, writeZip, stripRoot, crc32 } from '../js/zip.js';
import { parseGlb, buildGlb, glbImages, setImage, externalImages, embedImages, glbStats, sniffMime } from '../js/glb.js';
import { normalizeOverrides, overrideResolver, overrideTag } from '../js/asset-overrides.js';
import { T, sha1, zipFiles, readJSON } from '../tools/review-lib.mjs';

const enc = new TextEncoder();
const inflate = u8 => zlib.inflateRawSync(u8);
const deflate = u8 => new Uint8Array(zlib.deflateRawSync(u8));

test('zip: a tiny zip round trip (stored + deflated, nested folder, crc)', async () => {
  const big = enc.encode('tabard '.repeat(500)), small = enc.encode('hi');
  const z = writeZip([{ name: 'kit/a.txt', data: big }, { name: 'kit/sub/b.bin', data: small, store: true }], { deflate });
  const e = readZip(z, { inflate });
  assert.deepEqual(e.map(x => x.name), ['kit/a.txt', 'kit/sub/b.bin']);
  assert.equal(e[0].method, 8); assert.equal(e[1].method, 0);
  assert.deepEqual(await e[0].bytes(), big); assert.deepEqual(await e[1].bytes(), small);
  assert.equal(crc32(enc.encode('123456789')), 0xcbf43926);   // the standard check value
  const s = stripRoot(e);
  assert.deepEqual(s.map(x => x.path), ['a.txt', 'sub/b.bin'], 'one wrapping folder is removed');
  const flat = stripRoot(readZip(writeZip([{ name: 'manifest.json', data: small }, { name: 'props/x.png', data: small }]), { inflate }));
  assert.deepEqual(flat.map(x => x.path), ['manifest.json', 'props/x.png']);
  const junk = stripRoot(readZip(writeZip([{ name: 'k/a', data: small }, { name: '__MACOSX/k/._a', data: small }, { name: 'k/.DS_Store', data: small }]), { inflate }));
  assert.deepEqual(junk.map(x => x.path), ['a'], 'mac leftovers are dropped');
});

test('zip: damaged or unsupported zips say so in plain words', async () => {
  assert.throws(() => readZip(enc.encode('not a zip at all, just text')), /not a zip/);
  const z = writeZip([{ name: 'a', data: enc.encode('hello hello hello') }], { deflate });
  const bad = z.slice(); bad[40] ^= 0xff;                     // flip a byte inside the data
  await assert.rejects(readZip(bad, { inflate })[0].bytes());
});

test('glb: a prop painting goes out to a PNG name and back in, other data untouched', () => {
  const src = fs.readFileSync(path.join(T, 'models/props/sallet_highmoor.glb'));
  const g = parseGlb(src); const st = glbStats(g);
  const [im] = glbImages(g);
  assert.equal(im.mime, 'image/webp'); assert.equal(sniffMime(im.bytes), 'image/webp');
  const out = externalImages(g, () => 'sallet_highmoor.png');
  assert.equal(out.length, 1); assert.equal(g.json.images[0].uri, 'sallet_highmoor.png');
  assert.ok(!g.json.extensionsUsed?.includes('EXT_texture_webp'), 'a linked PNG needs no webp extension');
  const g2 = parseGlb(buildGlb(g));
  assert.deepEqual(glbStats(g2).triangles, st.triangles);
  // back in, as webp
  setImage(g2, 0, out[0].bytes, 'image/webp');
  assert.ok(g2.json.extensionsUsed.includes('EXT_texture_webp'));
  assert.equal(g2.json.textures[0].extensions.EXT_texture_webp.source, 0);
  const g3 = parseGlb(buildGlb(g2));
  assert.equal(sha1(glbImages(g3)[0].bytes), sha1(im.bytes));
  assert.deepEqual(glbStats(g3), st, 'mesh, size and counts as before');
  // a png swapped in: plain texture source
  const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10, 0, 0, 0, 0]);
  setImage(g3, 0, png);
  assert.equal(g3.json.images[0].mimeType, 'image/png'); assert.equal(g3.json.textures[0].source, 0);
});

test('glb: embedImages reads a linked picture by name', async () => {
  const g = parseGlb(fs.readFileSync(path.join(T, 'models/props/sallet_highmoor.glb')));
  const [im] = externalImages(g, () => 'pic.png');
  let asked = null;
  await embedImages(g, uri => { asked = uri; return im.bytes; });
  assert.equal(asked, 'pic.png'); assert.equal(g.json.images[0].uri, undefined);
  assert.equal(sha1(glbImages(g)[0].bytes), sha1(im.bytes));
});

test('assetOverrides: the createTabard hook maps paths to URLs and tags shared paints', () => {
  assert.equal(normalizeOverrides(null), null); assert.equal(normalizeOverrides({}), null);
  const map = { './models/props/x.glb': 'blob:a', 'models/male/highmoor.webp': 'blob:b', bad: 3 };
  assert.deepEqual(normalizeOverrides(map), { 'models/props/x.glb': 'blob:a', 'models/male/highmoor.webp': 'blob:b' });
  const r = overrideResolver(map);
  assert.equal(r('models/props/x.glb'), 'blob:a'); assert.equal(r('models/props/y.glb'), 'models/props/y.glb');
  assert.equal(overrideResolver(null)('models/male.glb'), 'models/male.glb');
  assert.equal(overrideTag(null), '');
  const tag = overrideTag(map, k => k.startsWith('models/male/'));
  assert.match(tag, /highmoor\.webp=blob:b/); assert.doesNotMatch(tag, /x\.glb/);
  assert.equal(overrideTag(map, k => k.startsWith('models/female/')), '', 'no override for that body: the plain shared paint');
  // tabard.js really uses the hook (a source check: createTabard needs a browser, the page test drives it)
  const src = fs.readFileSync(path.join(T, 'js/tabard.js'), 'utf8');
  assert.match(src, /assetOverrides = null/); assert.match(src, /glb\(res\(`models\/\$\{body\}\.glb`\)\)/);
  assert.match(src, /res\(`models\/props\/\$\{pid\}\.glb`\)/); assert.match(src, /image\(res\(`models\/\$\{body\}\/\$\{p\}\.webp`\)\)/);
  assert.match(src, /\$\{ovPaint\}`/, 'the shared body paint key includes the override tag');
});

test('review kit: under 5 MB, the warrior is whole, manifest fingerprints match the zip', async () => {
  const latest = readJSON(path.join(T, 'review-kit/latest.json'));
  const zp = path.join(T, 'review-kit', latest.file);
  assert.ok(fs.statSync(zp).size <= 5_000_000, 'zip over 5 MB');
  const files = await zipFiles(fs.readFileSync(zp));
  const m = JSON.parse(Buffer.from(files.get('manifest.json')).toString('utf8'));
  for (const f of m.files) assert.equal(sha1(files.get(f.path)), f.sha1, f.path);
  const w = m.sets.find(s => s.id === 'warrior');
  assert.ok(w, 'the example warrior');
  const slots = new Set(w.items.map(i => i.slot));
  for (const s of ['head', 'shoulders', 'chest', 'belt', 'bracers', 'hands', 'legs', 'feet', 'mainhand']) assert.ok(slots.has(s), 'warrior lacks ' + s);
  assert.ok(!slots.has('offhand'), 'a two-hander: no shield');
  for (const b of ['male', 'female']) { assert.ok(files.has(`bodies/${b}.glb`)); assert.ok(files.has(`body-paintings/${b}/highmoor.png`)); }
  for (const f of m.files.filter(f => f.kind === 'prop')) {
    const g = parseGlb(files.get(f.path));
    for (const im of g.json.images) assert.ok(files.has('props/' + im.uri), `${f.path} links ${im.uri}`);
  }
  assert.ok(files.has('README.txt'));
});

test('importer: a returned zip lands in the right files (temp copy of the repo files)', async () => {
  const { makeFixture } = await import('./review-fixture.mjs');
  const { applyReturn, changedFiles } = await import('../tools/review-import.mjs');
  const { out } = await makeFixture({ out: path.join(T, 'build/review-test/return-unit.zip') });
  const files = await zipFiles(fs.readFileSync(out));
  const m = JSON.parse(Buffer.from(files.get('manifest.json')).toString('utf8'));
  const ch = changedFiles(files, m);
  assert.deepEqual(ch.changed.map(c => c.path).sort(), ['body-paintings/male/highmoor.png', 'props/sallet_highmoor.glb']);
  assert.deepEqual(ch.other, ['body-paintings/male/highmoor.psd']);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-review-'));
  for (const p of ['models/male/highmoor.webp', 'models/props/sallet_highmoor.glb']) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.copyFileSync(path.join(T, p), path.join(root, p)); }
  const r = applyReturn(files, { root, manifest: m, credit: { name: 'Test Artist' } });
  assert.equal(r.refused.length, 0, JSON.stringify(r.refused));
  assert.deepEqual(r.steps.map(s => s.target).sort(), ['models/male/highmoor.webp', 'models/props/sallet_highmoor.glb']);
  const webp = fs.readFileSync(path.join(root, 'models/male/highmoor.webp'));
  assert.equal(sniffMime(webp), 'image/webp');
  assert.notEqual(sha1(webp), sha1(fs.readFileSync(path.join(T, 'models/male/highmoor.webp'))));
  const g = parseGlb(fs.readFileSync(path.join(root, 'models/props/sallet_highmoor.glb')));
  assert.equal(glbImages(g)[0].mime, 'image/webp', 'the picture is embedded as webp again');
  assert.equal(glbImages(g)[0].uri, null);
  const before = glbStats(parseGlb(fs.readFileSync(path.join(T, 'models/props/sallet_highmoor.glb'))));
  assert.ok(Math.abs((g.json.accessors.find(a => a.max)?.max[1] ?? 0)) > 0);
  assert.ok(glbStats(g).bbox.max[0] > before.bbox.max[0] * 1.05, 'the reshaped (bigger) sallet');
  const log = readJSON(path.join(root, 'ref/handpainted/applied.json'));
  assert.equal(log.applied.length, 2); assert.equal(log.applied[0].credit.name, 'Test Artist');
  assert.ok(fs.existsSync(path.join(root, 'ref/handpainted/male/highmoor.png')));
  // the repo copy moved on since the kit: refused unless forced
  fs.writeFileSync(path.join(root, 'models/male/highmoor.webp'), Buffer.from('changed meanwhile'));
  const r2 = applyReturn(files, { root, manifest: m, dry: true });
  assert.ok(r2.refused.some(x => /changed in the repo/.test(x.why)));
  fs.rmSync(root, { recursive: true, force: true });
});

test('credit: commit author, noreply address, trailer, anonymous', async () => {
  const { creditFor, commitMessage, validGithub } = await import('../tools/review-import.mjs');
  for (const ok of ['a', 'pip-99', 'x'.repeat(39)]) assert.ok(validGithub(ok), ok);
  for (const bad of ['', '-a', 'a-', 'a--b', 'x'.repeat(40), 'a b', 'a_b', 'a@b']) assert.ok(!validGithub(bad), bad);
  const a = creditFor({ name: 'Bea Painter', github: 'bea-paints', public: true }, 12, { githubId: 4242 });
  assert.equal(a.author, 'Bea Painter <4242+bea-paints@users.noreply.github.com>');
  assert.equal(a.trailer, 'Co-authored-by: Bea Painter <4242+bea-paints@users.noreply.github.com>');
  assert.equal(a.line, 'Art by Bea Painter (submission #12)');
  const b = creditFor({ name: 'Bea', github: 'bea-paints' }, 12);
  assert.equal(b.email, 'bea-paints@users.noreply.github.com', 'no numeric id: the plain noreply form');
  const c = creditFor({ name: 'Bea <bea@mail.example>', github: null, public: true }, 7);
  assert.equal(c.author, 'Bea bea@mail.example <art-submission-7@games.radgh.com>', 'a placeholder, never an address typed into the name');
  assert.equal(c.trailer, null);
  const bad = creditFor({ name: 'Bea', github: 'not valid!' }, 7);
  assert.equal(bad.email, 'art-submission-7@games.radgh.com'); assert.equal(bad.trailer, null);
  const anon = creditFor({ name: 'Bea', github: 'bea-paints', public: false }, 9, { githubId: 4242 });
  assert.equal(anon.author, 'Anonymous artist <anonymous-artist@games.radgh.com>');
  assert.equal(anon.trailer, null); assert.equal(anon.line, 'Art by Anonymous artist (submission #9)');
  const msg = commitMessage({ id: 12, kit_version: '2026-12-03' }, a, [{ target: 'models/male/highmoor.webp' }]);
  assert.match(msg, /^Tabard: art review — 1 file from submission #12\n/);
  assert.match(msg, /\nArt by Bea Painter \(submission #12\), review kit 2026-12-03\.\n\nCo-authored-by: Bea Painter <4242\+bea-paints@users\.noreply\.github\.com>$/);
  assert.doesNotMatch(commitMessage({ id: 9 }, anon, [{ target: 'x' }]), /Co-authored-by|bea/i);
});

test('importer: an approved submission is applied and committed with the artist as author', async () => {
  const { execFileSync } = await import('node:child_process');
  const { applySubmission } = await import('../tools/review-import.mjs');
  const { makeFixture } = await import('./review-fixture.mjs');
  const { out } = await makeFixture({ out: path.join(T, 'build/review-test/return-sub.zip') });
  const files = await zipFiles(fs.readFileSync(out));
  const manifest = JSON.parse(Buffer.from(files.get('manifest.json')).toString('utf8'));
  const sent = ['body-paintings/male/highmoor.png', 'props/sallet_highmoor.glb'];
  const sub = { id: '31', who: 'bea', status: 'approved', note: 'stripe', kit_version: manifest.version, manifest, credit: { name: 'Bea', github: 'bea-paints', public: true },
    files: sent.map(p => ({ path: p, sha1: sha1(files.get(p)) })) };
  const posted = [];
  const src = { json: async p => { assert.equal(p, '/submissions/31'); return sub; }, bytes: async p => files.get(sent.find(x => p.endsWith(sha1(files.get(x))))), post: async (p, b) => { posted.push([p, b]); return { ok: true }; } };
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-sub-'));
  const g = (...a) => execFileSync('git', ['-C', root, ...a], { encoding: 'utf8' }).replace(/\n$/, '');
  g('init', '-q'); g('config', 'user.name', 'Repo Owner'); g('config', 'user.email', 'owner@example.invalid');
  for (const p of ['models/male/highmoor.webp', 'models/props/sallet_highmoor.glb']) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.copyFileSync(path.join(T, p), path.join(root, p)); }
  fs.writeFileSync(path.join(root, 'README.md'), '# T\n\n<!-- art-credits:start -->\nNone yet.\n<!-- art-credits:end -->\n');
  g('add', '-A'); g('commit', '-qm', 'base');
  const r = await applySubmission(src, '31', { root, githubId: 4242 });
  assert.equal(r.steps.length, 2);
  assert.equal(g('log', '-1', '--format=%an <%ae>'), 'Bea <4242+bea-paints@users.noreply.github.com>');
  assert.equal(g('log', '-1', '--format=%cn'), 'Repo Owner', 'the committer stays the repo identity');
  const body = g('log', '-1', '--format=%B');
  assert.match(body, /Art by Bea \(submission #31\)/); assert.match(body, /Co-authored-by: Bea <4242\+bea-paints@users\.noreply\.github\.com>/);
  assert.deepEqual(g('show', '--name-only', '--format=', 'HEAD').trim().split('\n').sort(),
    ['README.md', 'data/art-credits.json', 'models/male/highmoor.webp', 'models/props/sallet_highmoor.glb', 'ref/handpainted/applied.json', 'ref/handpainted/male/highmoor.png', 'ref/handpainted/props/sallet_highmoor.glb']);
  const credits = readJSON(path.join(root, 'data/art-credits.json')).credits;
  assert.equal(credits[0].name, 'Bea'); assert.equal(credits[0].submission, '31');
  assert.match(fs.readFileSync(path.join(root, 'README.md'), 'utf8'), /\*\*Bea\*\* \(\[@bea-paints\]\(https:\/\/github\.com\/bea-paints\)\) — male\/highmoor, props\/sallet_highmoor/);
  assert.deepEqual(posted, [['/submissions/31/applied', { commit: r.commit }]]);
  // an anonymous send: no name anywhere, no credits entry
  sub.id = '32'; sub.credit = { name: 'Bea', github: 'bea-paints', public: false };
  src.json = async () => sub;
  fs.copyFileSync(path.join(T, 'models/male/highmoor.webp'), path.join(root, 'models/male/highmoor.webp'));
  fs.copyFileSync(path.join(T, 'models/props/sallet_highmoor.glb'), path.join(root, 'models/props/sallet_highmoor.glb'));
  g('commit', '-qam', 'reset');
  await applySubmission(src, '32', { root, githubId: 4242 });
  assert.equal(g('log', '-1', '--format=%an <%ae>'), 'Anonymous artist <anonymous-artist@games.radgh.com>');
  assert.doesNotMatch(g('log', '-1', '--format=%B'), /bea|Co-authored/i);
  assert.equal(readJSON(path.join(root, 'data/art-credits.json')).credits.length, 1, 'anonymous sends are not listed');
  fs.rmSync(root, { recursive: true, force: true });
});
