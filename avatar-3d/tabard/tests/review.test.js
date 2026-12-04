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
import { T, sha1, zipFiles, readJSON, pyImages } from '../tools/review-lib.mjs';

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

test('review kit v2: four sets with helmet + weapon, sheets + outlines + textures, plain names, fingerprints match', async () => {
  const latest = readJSON(path.join(T, 'review-kit/latest.json'));
  const zp = path.join(T, 'review-kit', latest.file);
  assert.ok(fs.statSync(zp).size <= 40_000_000, 'zip over the ~40 MB aim');
  assert.equal(latest.format, 'tabard-review-kit/2');
  const files = await zipFiles(fs.readFileSync(zp));
  const m = JSON.parse(Buffer.from(files.get('manifest.json')).toString('utf8'));
  for (const f of m.files) {
    if (f.alt) { assert.ok(!files.has(f.path), 'an alt name is not in the zip: ' + f.path); assert.ok(files.has(f.alt), f.alt); continue; }
    assert.equal(sha1(files.get(f.path)), f.sha1, f.path);
  }
  assert.deepEqual(m.sets.map(s => s.id), ['highmoor', 'stonereach', 'nightjar', 'bellflower']);
  assert.deepEqual(m.sets.map(s => s.material), ['plate', 'mail', 'leather', 'cloth']);
  assert.ok(m.sets.some(s => s.body === 'male') && m.sets.some(s => s.body === 'female'), 'man / woman mix');
  const w = m.sets[0];
  assert.ok(w.warrior && w.body === 'male' && w.weapon === 'wpn_gsword_highland_2h', 'the plate warrior with the claymore');
  for (const s of m.sets) {
    const slots = new Set(s.items.map(i => i.slot));
    for (const k of ['head', 'shoulders', 'chest', 'belt', 'bracers', 'hands', 'legs', 'feet', 'mainhand']) assert.ok(slots.has(k), `${s.id} lacks ${k}`);
    assert.ok(!slots.has('offhand'), s.id + ': one weapon, no shield');
  }
  for (const b of ['male', 'female']) { assert.ok(files.has(`bodies/${b}.glb`)); assert.ok(files.has(`textures/bodies/${b}/highmoor.png`)); assert.ok(files.has(`textures/bodies/${b}/skin.png`)); }
  // every texture has its sheet, every sheet its outline (same size) and its .png name
  const sheets = m.files.filter(f => f.kind === 'paint-sheet' && !f.alt);
  assert.ok(sheets.length >= 40, sheets.length + ' sheets');
  for (const f of m.files.filter(f => ['body-painting', 'prop-painting'].includes(f.kind))) assert.ok(f.sheet && files.has(f.sheet), f.path + ' has a sheet');
  for (const sh of sheets) {
    assert.match(sh.path, /^paint-sheets\/(helmet|shoulders|belt|bracers|gloves-cuff|boots-cuff|weapon|body)_[a-z0-9_-]+\.jpg$/, sh.path);
    assert.ok(files.has(sh.outline), sh.outline); assert.ok(m.files.some(f => f.alt === sh.path), sh.path + ' png name');
    assert.ok(/^ref\/(prop_[\w-]+\/paint|(male|female)\/\w+)\.png$/.test(sh.source), sh.source);
  }
  const sal = m.files.find(f => f.path === 'paint-sheets/helmet_sallet_highmoor.jpg');
  assert.ok(sal, 'the helmet sheet by a plain name'); assert.equal(sal.source, 'ref/prop_sallet_highmoor/paint.png');
  assert.equal(m.files.find(f => f.path === 'textures/props/sallet_highmoor.png').sheet, sal.path);
  assert.equal(m.files.find(f => f.path === 'paint-sheets/weapon_gsword_highland.jpg')?.prop, 'wpn_gsword_highland', 'the claymore copy is baked from its original');
  assert.ok(m.files.find(f => f.path === 'paint-sheets/weapon_gsword_highland.jpg').rebuilds.includes('wpn_gsword_highland_2h'));
  const sizes = pyImagesInfo([files.get(sal.path), files.get(sal.outline)]);
  assert.deepEqual(sizes[0].size, sizes[1].size, 'the outline lies 1:1 over the sheet'); assert.ok(sizes[1].alpha, 'outline see-through');
  // props link their texture by name, under textures/props/
  for (const f of m.files.filter(f => f.kind === 'prop')) {
    const g = parseGlb(files.get(f.path));
    for (const im of g.json.images) { assert.match(im.uri, /^\.\.\/textures\/props\//); assert.ok(files.has(im.uri.slice(3)), `${f.path} links ${im.uri}`); }
  }
  const contents = Buffer.from(files.get('CONTENTS.txt')).toString('utf8'), readme = Buffer.from(files.get('README.txt')).toString('utf8');
  assert.match(contents, /Helmet \(Highmoor Sallet\)\r?\n\s+paint sheet:\s+paint-sheets\/helmet_sallet_highmoor\.jpg\r?\n\s+outline:\s+paint-sheets\/helmet_sallet_highmoor_outline\.png\r?\n\s+texture:\s+textures\/props\/sallet_highmoor\.png\r?\n\s+model:\s+props\/sallet_highmoor\.glb/);
  assert.match(readme, /A\) RECOMMENDED: paint on the PAINT SHEETS/); assert.match(readme, /B\) Paint directly on the model/);
  assert.match(readme, /changing the outline does not change the model/); assert.match(readme, /projected layout/);
  assert.match(readme, /Helmet \(Highmoor Sallet\):/, 'the README index');
  assert.ok(files.has('sets.blend') && m.blend === 'sets.blend');
  assert.equal(Buffer.from(files.get('sets.blend')).subarray(0, 12).toString('latin1'), 'BLENDER-v293', 'saved by Blender 2.93 (opens in 2.93 … 5.x)');
});

function pyImagesInfo(list) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-img-'));
  const jobs = list.map((b, i) => { const p = path.join(d, 'i' + i); fs.writeFileSync(p, b); return { op: 'info', in: p }; });
  const out = pyImages(jobs); fs.rmSync(d, { recursive: true, force: true }); return out;
}

test('importer: a returned zip lands in the right files; a changed sheet is written as PNG and rebaked (temp copy)', async () => {
  const { makeFixture } = await import('./review-fixture.mjs');
  const { applyReturn, changedFiles } = await import('../tools/review-import.mjs');
  const { out } = await makeFixture({ out: path.join(T, 'build/review-test/return-unit.zip') });
  const files = await zipFiles(fs.readFileSync(out));
  const m = JSON.parse(Buffer.from(files.get('manifest.json')).toString('utf8'));
  const ch = changedFiles(files, m);
  assert.deepEqual(ch.changed.map(c => c.path).sort(), ['paint-sheets/belt_highmoor.jpg', 'props/sallet_highmoor.glb', 'textures/bodies/male/highmoor.png']);
  assert.deepEqual(ch.other, ['textures/bodies/male/highmoor.psd']);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-review-'));
  const cp = p => { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.copyFileSync(path.join(T, p), path.join(root, p)); };
  for (const p of ['models/male/highmoor.webp', 'models/props/sallet_highmoor.glb', 'models/props/belt_highmoor.glb', 'ref/prop_belt_highmoor/paint.png', 'data/props.json']) cp(p);
  const calls = [];
  const rebake = (r, args) => { calls.push(args); fs.writeFileSync(path.join(r, 'models/props/belt_highmoor.glb'), 'rebaked'); return { ok: true, out: 'RES rebaked prop belt_highmoor' }; };
  const r = applyReturn(files, { root, manifest: m, credit: { name: 'Test Artist' }, rebake });
  assert.equal(r.refused.length, 0, JSON.stringify(r.refused));
  assert.deepEqual(calls, [['prop', 'belt_highmoor', '-', '--fit-width']], 'one bake for the belt sheet (no trimmed copies; the belt aligns by width, props.json fitWidth)');
  assert.deepEqual(r.rebaked.map(x => [x.sheet, x.ok, x.rebuilt]), [['paint-sheets/belt_highmoor.jpg', true, ['models/props/belt_highmoor.glb']]]);
  assert.deepEqual(r.steps.map(s => s.target).sort(), ['models/male/highmoor.webp', 'models/props/belt_highmoor.glb', 'models/props/sallet_highmoor.glb', 'ref/prop_belt_highmoor/paint.png']);
  const sheet = fs.readFileSync(path.join(root, 'ref/prop_belt_highmoor/paint.png'));
  assert.equal(sniffMime(sheet), 'image/png', 'his JPEG sheet goes into ref/ as PNG');
  assert.notEqual(sha1(sheet), sha1(fs.readFileSync(path.join(T, 'ref/prop_belt_highmoor/paint.png'))));
  assert.ok(fs.existsSync(path.join(root, 'ref/handpainted/sheets/belt_highmoor.png')));
  const webp = fs.readFileSync(path.join(root, 'models/male/highmoor.webp'));
  assert.equal(sniffMime(webp), 'image/webp');
  assert.notEqual(sha1(webp), sha1(fs.readFileSync(path.join(T, 'models/male/highmoor.webp'))));
  const g = parseGlb(fs.readFileSync(path.join(root, 'models/props/sallet_highmoor.glb')));
  assert.equal(glbImages(g)[0].mime, 'image/webp', 'the picture is embedded as webp again');
  assert.equal(glbImages(g)[0].uri, null);
  const before = glbStats(parseGlb(fs.readFileSync(path.join(T, 'models/props/sallet_highmoor.glb'))));
  assert.ok(glbStats(g).bbox.max[0] > before.bbox.max[0] * 1.05, 'the reshaped (bigger) sallet');
  const log = readJSON(path.join(root, 'ref/handpainted/applied.json'));
  assert.equal(log.applied.length, 4); assert.equal(log.applied[0].credit.name, 'Test Artist');
  assert.ok(fs.existsSync(path.join(root, 'ref/handpainted/male/highmoor.png')));
  // the repo copy moved on since the kit: refused unless forced
  fs.writeFileSync(path.join(root, 'models/male/highmoor.webp'), Buffer.from('changed meanwhile'));
  const r2 = applyReturn(files, { root, manifest: m, dry: true });
  assert.ok(r2.refused.some(x => /changed in the repo/.test(x.why)));
  fs.rmSync(root, { recursive: true, force: true });
});

test('importer: sheet + texture of one piece → the sheet wins; a re-saved sheet is skipped; .png name accepted; dry run bakes nothing', async () => {
  const { makeFixture } = await import('./review-fixture.mjs');
  const { applyReturn, rebakePlan } = await import('../tools/review-import.mjs');
  const latest = readJSON(path.join(T, 'review-kit/latest.json'));
  const kit = await zipFiles(fs.readFileSync(path.join(T, 'review-kit', latest.file)));
  // his belt texture changed too (a different picture), and the helmet sheet saved again untouched as PNG
  const tmp = path.join(T, 'build/review-test'); fs.mkdirSync(tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'belt.png'), kit.get('textures/props/belt_highmoor.png'));
  pyImages([{ op: 'rect', in: path.join(tmp, 'belt.png'), out: path.join(tmp, 'belt2.png'), box: [10, 10, 80, 80], color: [0, 255, 0] }]);
  fs.writeFileSync(path.join(tmp, 'sal.jpg'), kit.get('paint-sheets/helmet_sallet_highmoor.jpg'));
  pyImages([{ op: 'topng', in: path.join(tmp, 'sal.jpg'), out: path.join(tmp, 'sal.png') }]);
  const { out } = await makeFixture({ out: path.join(T, 'build/review-test/return-both.zip'), sheetAs: 'png', reshape: null, texture: null,
    extra: [['textures/props/belt_highmoor.png', new Uint8Array(fs.readFileSync(path.join(tmp, 'belt2.png')))], ['paint-sheets/helmet_sallet_highmoor.png', new Uint8Array(fs.readFileSync(path.join(tmp, 'sal.png')))]] });
  const files = await zipFiles(fs.readFileSync(out));
  const m = JSON.parse(Buffer.from(files.get('manifest.json')).toString('utf8'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-both-'));
  for (const p of ['models/props/belt_highmoor.glb', 'models/props/sallet_highmoor.glb', 'ref/prop_belt_highmoor/paint.png', 'ref/prop_sallet_highmoor/paint.png', 'data/props.json']) { fs.mkdirSync(path.dirname(path.join(root, p)), { recursive: true }); fs.copyFileSync(path.join(T, p), path.join(root, p)); }
  const r = applyReturn(files, { root, manifest: m, dry: true, rebake: () => { throw new Error('a dry run never bakes'); } });
  assert.deepEqual(r.overridden, [{ file: 'textures/props/belt_highmoor.png', by: 'paint-sheets/belt_highmoor.png' }]);
  assert.deepEqual(r.same, ['paint-sheets/helmet_sallet_highmoor.png'], 'a PNG copy of the untouched sheet is not a change');
  assert.deepEqual(r.rebaked.map(x => [x.sheet, x.cmd]), [['paint-sheets/belt_highmoor.png', 'tools/review-rebake.sh prop belt_highmoor - --fit-width']]);
  assert.deepEqual(r.steps.map(s => s.target), ['ref/prop_belt_highmoor/paint.png']);
  assert.equal(sha1(fs.readFileSync(path.join(root, 'ref/prop_belt_highmoor/paint.png'))), sha1(fs.readFileSync(path.join(T, 'ref/prop_belt_highmoor/paint.png'))), 'dry: nothing written');
  // the plans: a trimmed copy is rebuilt with its original; a body sheet bakes that outfit
  const claymore = m.files.find(f => f.path === 'paint-sheets/weapon_gsword_highland.jpg');
  const p = rebakePlan(claymore);
  assert.deepEqual(p.args.slice(0, 2), ['prop', 'wpn_gsword_highland']); assert.match(p.args[2], /wpn_gsword_highland_2h/);
  assert.ok(p.targets.includes('models/props/wpn_gsword_highland_2h.glb'));
  assert.deepEqual(rebakePlan(m.files.find(f => f.path === 'paint-sheets/body_bellflower_robe_female.jpg')), { args: ['body', 'female', 'bellflower_robe'], targets: ['models/female/bellflower_robe.webp'] });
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
  const sent = ['textures/bodies/male/highmoor.png', 'props/sallet_highmoor.glb'];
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
