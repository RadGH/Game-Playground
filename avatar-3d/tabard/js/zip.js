// Tabard art review: a small zip reader / writer that runs in the browser and in Node (no library, no CDN).
// Reading: stored (0) and deflate (8) entries; deflate goes through the native DecompressionStream('deflate-raw') in
// the browser, or the `inflate` you pass (Node: zlib.inflateRawSync). Writing: stored, or deflate with the `deflate`
// you pass (Node: zlib.deflateRawSync). No zip64, no encryption, no multi-disk — plain zips from Explorer, macOS,
// 7-Zip and Photoshop/Blender users' tools are all of this kind.
//   readZip(bytes, { inflate }) → [{ name, size, csize, method, crc, dir, bytes: async () => Uint8Array }]
//   writeZip([{ name, data: Uint8Array, store? }], { deflate }) → Uint8Array

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
export function crc32(u8) {
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const dec = new TextDecoder(), enc = new TextEncoder();

/** Inflate raw deflate data with the browser's own stream (Chrome 103+, Safari 16.4+, Firefox 113+). */
async function nativeInflate(u8) {
  const ds = new DecompressionStream('deflate-raw');
  const out = new Response(new Blob([u8]).stream().pipeThrough(ds));
  return new Uint8Array(await out.arrayBuffer());
}

/** List a zip's entries. Names use forward slashes; a leading folder that wraps everything is kept (see stripRoot). */
export function readZip(bytes, { inflate = null } = {}) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  // end of central directory: the last 0x06054b50 within the final 64 KB + 22
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw new Error('This is not a zip file (no zip directory found).');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  if (p === 0xffffffff) throw new Error('This zip uses the large-file format (zip64), which is not supported. Zip it again with a normal zip tool.');
  const out = [];
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('The zip directory is damaged.');
    const flags = dv.getUint16(p + 8, true), method = dv.getUint16(p + 10, true), crc = dv.getUint32(p + 16, true);
    const csize = dv.getUint32(p + 20, true), size = dv.getUint32(p + 24, true);
    const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen)).replace(/\\/g, '/');
    p += 46 + nlen + xlen + clen;
    if (flags & 1) throw new Error(`"${name}" is password-protected. Zip it again without a password.`);
    const dir = name.endsWith('/');
    const entry = { name, size, csize, method, crc, dir, bytes: async () => {
      const ln = dv.getUint16(local + 26, true), lx = dv.getUint16(local + 28, true);
      const raw = u8.subarray(local + 30 + ln + lx, local + 30 + ln + lx + csize);
      let data;
      if (method === 0) data = raw.slice();
      else if (method === 8) data = inflate ? new Uint8Array(await inflate(raw)) : await nativeInflate(raw);
      else throw new Error(`"${name}" uses a compression this page cannot read (method ${method}). Zip it again with the normal "deflate" setting.`);
      if (data.length !== size) throw new Error(`"${name}" did not unpack to its full size.`);
      if (crc32(data) !== crc) throw new Error(`"${name}" is damaged (its checksum does not match).`);
      return data;
    } };
    out.push(entry);
  }
  return out;
}

/** When every file sits inside one folder (a zipped folder), the names without it. Skips OS junk (__MACOSX, .DS_Store). */
export function stripRoot(entries) {
  const files = entries.filter(e => !e.dir && !/(^|\/)(__MACOSX\/|\.DS_Store$|Thumbs\.db$|desktop\.ini$)/i.test(e.name));
  const first = files[0]?.name.split('/')[0];
  const wrapped = !!first && files.every(e => e.name.includes('/') && e.name.split('/')[0] === first);
  const top = wrapped && !files.some(e => e.name === 'manifest.json');   // the manifest already at the top: nothing wraps
  return files.map(e => ({ ...e, path: top ? e.name.slice(first.length + 1) : e.name }));
}

/** Build a zip. `deflate(u8) → u8` (raw deflate) is used for every entry not marked `store`; without it all are stored. */
export function writeZip(files, { deflate = null, date = new Date(2026, 0, 1) } = {}) {
  const dosTime = ((date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)) & 0xffff;
  const dosDate = (((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()) & 0xffff;
  const parts = [], central = []; let off = 0;
  for (const f of files) {
    const name = enc.encode(f.name), data = f.data, crc = crc32(data);
    let body = data, method = 0;
    if (deflate && !f.store) { const d = deflate(data); if (d.length < data.length) { body = d; method = 8; } }
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, method, true);
    h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
    h.setUint32(18, body.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, body);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
    c.setUint16(10, method, true); c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
    c.setUint32(20, body.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
    c.setUint32(38, f.name.endsWith('/') ? 0x10 : 0, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + body.length;
  }
  const csize = central.reduce((s, b) => s + b.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, csize, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)];
  const out = new Uint8Array(all.reduce((s, b) => s + b.length, 0)); let q = 0;
  for (const b of all) { out.set(b, q); q += b.length; }
  return out;
}
