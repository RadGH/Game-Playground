// UI Kit lag report: diagnostics() (device + drawing numbers, every number rounded, nothing breaks without WebGL),
// the posted payload's shape, the tiles, the hidden-tab seconds.
//   node --test uikit/tests/lagreport.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { diagnostics, lagPayload, lagTiles, gpuInfo, hiddenSeconds, LAG_TEXT } from '../js/lagreport.js';
import { createReporter } from '../js/report.js';

const memStore = () => { const m = new Map(); return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };

// a stand-in WebGL context + three.js renderer
const EXT = { UNMASKED_VENDOR_WEBGL: 0x9245, UNMASKED_RENDERER_WEBGL: 0x9246 };
const fakeGl = ({ debug = true } = {}) => ({
  VENDOR: 0x1f00, RENDERER: 0x1f01, MAX_TEXTURE_SIZE: 0x0d33,
  getExtension: n => (n === 'WEBGL_debug_renderer_info' && debug ? EXT : null),
  getParameter: p => ({ [EXT.UNMASKED_VENDOR_WEBGL]: 'NVIDIA Corporation', [EXT.UNMASKED_RENDERER_WEBGL]: 'NVIDIA GeForce RTX 3080 Ti', 0x1f00: 'WebKit', 0x1f01: 'WebKit WebGL', 0x0d33: 16384.4 }[p]),
});
const fakeRenderer = gl => ({
  getContext: () => gl, getPixelRatio: () => 1.4999999, capabilities: { isWebGL2: true },
  domElement: { width: 1919.6, height: 1080.2 },
  info: { render: { calls: 412.3, triangles: 1234567.8 }, memory: { geometries: 88, textures: 41.2 }, programs: new Array(37) },
});
const env = {
  navigator: { userAgent: 'TestAgent/1', hardwareConcurrency: 8, deviceMemory: 8, connection: { saveData: false } },
  screen: { width: 2560, height: 1440 }, performance: { memory: { usedJSHeapSize: 251.4 * 1048576, jsHeapSizeLimit: 4096 * 1048576 } },
  innerWidth: 1366.4, innerHeight: 860, devicePixelRatio: 1.25, matchMedia: q => ({ matches: q.includes('reduce') }),
  document: { hidden: false }, battery: { level: 0.456, charging: false },
};

const allRounded = (v, path = '') => {
  if (typeof v === 'number') { const ok = Number.isInteger(v) || Math.abs(v * 100 - Math.round(v * 100)) < 1e-9; assert.ok(ok, `${path} = ${v} is not rounded`); return; }
  if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) allRounded(x, `${path}.${k}`);
};

test('diagnostics: graphics card, WebGL, sizes, settings, draw numbers, memory, device, power — every number rounded', () => {
  const d = diagnostics(fakeRenderer(fakeGl()), { settings: { quality: 'medium' }, lag: { capMs: 1000 / 60 }, env });
  assert.deepEqual(d.gpu, { vendor: 'NVIDIA Corporation', renderer: 'NVIDIA GeForce RTX 3080 Ti', masked: false });
  assert.equal(d.webgl, 2);
  assert.equal(d.maxTexture, 16384);
  assert.deepEqual(d.canvas, [1920, 1080]);
  assert.equal(d.pixelRatio, 1.5);
  assert.equal(d.devicePixelRatio, 1.25);
  assert.deepEqual(d.window, [1366, 860]);
  assert.deepEqual(d.screen, [2560, 1440]);
  assert.deepEqual(d.settings, { quality: 'medium' });
  assert.equal(d.frameCap, 60);
  assert.deepEqual(d.draw, { calls: 412, triangles: 1234568, geometries: 88, textures: 41, programs: 37 });
  assert.deepEqual(d.memoryMB, { used: 251, limit: 4096 });
  assert.equal(d.cores, 8); assert.equal(d.deviceMemoryGB, 8);
  assert.equal(d.ua, 'TestAgent/1');
  assert.deepEqual(d.power, { battery: { level: 46, charging: false }, saveData: false, reducedMotion: true });
  assert.deepEqual(d.hidden, { now: false, seconds: 0 });
  allRounded(d, 'diag');
  assert.ok(JSON.stringify(d).length < 2000, 'small');
});

test('diagnostics: settings may be a function; a page without WebGL or a browser that hides the card still answers', () => {
  const masked = diagnostics(fakeRenderer(fakeGl({ debug: false })), { settings: () => ({ quality: 'low' }), frameCap: 30, env });
  assert.deepEqual(masked.gpu, { vendor: 'WebKit', renderer: 'WebKit WebGL', masked: true });
  assert.deepEqual(masked.settings, { quality: 'low' });
  assert.equal(masked.frameCap, 30);
  const none = diagnostics(null, { env: { navigator: {}, screen: {}, performance: {} } });
  assert.deepEqual(none.gpu, { vendor: null, renderer: null });
  assert.equal(none.draw, null); assert.equal(none.canvas, null); assert.equal(none.memoryMB, null); assert.equal(none.frameCap, null);
  const lost = diagnostics({ getContext: () => { throw new Error('context lost'); } }, { env });
  assert.equal(lost.gpu.renderer, null);
  assert.deepEqual(gpuInfo({ getExtension: () => { throw new Error('x'); } }), { vendor: null, renderer: null });
});

test('lag payload: kind lag, the words (or a stand-in), the recorder record at .lag, the device at .diag, the game context', () => {
  const R = createReporter({ game: 'tg', storage: memStore(), context: () => ({ build: 'b7', lag: 'summary-only' }) });
  const record = { summary: { fps: 58 }, stalls: [{ ms: 120 }], frames: [16, 17, 120] };
  const lag = { report: () => ({ lag: record }) };
  const p = lagPayload(R, '  turning the camera ', lag, { gpu: { renderer: 'X' } }, { where: [1, 2] });
  assert.equal(p.kind, 'lag');
  assert.equal(p.text, 'turning the camera');
  assert.equal(p.page, 'tg');
  assert.equal(p.build, 'b7');
  assert.deepEqual(p.lag, record, 'the whole record, not the bug report\'s summary');
  assert.deepEqual(p.diag, { gpu: { renderer: 'X' } });
  assert.deepEqual(p.where, [1, 2]);
  assert.equal(p.shot, null, 'no picture');
  assert.equal(lagPayload(R, '', lag).text, LAG_TEXT.empty);
  assert.equal(lagPayload(R, 'x', null).lag, null, 'no recorder: still a valid report');
  assert.ok(JSON.parse(JSON.stringify(p)), 'JSON-safe');
});

test('lag tiles: typical fps, slowest 1 in 100, stalls, worst; rounded with thousands; warnings', () => {
  const t = lagTiles({ fps: 24.6, frameMs: { p99: 1234.4, worst: 250 }, stalls: { total: 3 } });
  assert.deepEqual(t.map(x => x.id), ['fps', 'p99', 'stalls', 'worst']);
  assert.deepEqual(t.map(x => x.value), ['25', '1,234 ms', '3', '250 ms']);
  assert.deepEqual(t.map(x => x.warn), [true, true, true, false]);
  assert.deepEqual(lagTiles({}).map(x => x.value), ['–', '–', '0', '–']);
});

test('hidden seconds: only the part inside the last two minutes, a tab still hidden counts to now', () => {
  const now = 200000;
  assert.equal(hiddenSeconds({ spans: [[10000, 20000]], since: null, now }), 0, 'before the window');
  assert.equal(hiddenSeconds({ spans: [[70000, 90000]], since: null, now }), 10, 'half inside');
  assert.equal(hiddenSeconds({ spans: [], since: 195000, now }), 5);
});
