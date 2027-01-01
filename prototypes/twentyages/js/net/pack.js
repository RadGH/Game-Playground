// One message to a page: a block of plain data (JSON) and a block of 12-byte rows for everything that moved or changed.
// Row: id u32, x u16, y u16 (map corner + n * 0.375), facing u8, health u8 (0-255 share), doing u8, extra u8 (rank, stunned...)
export const DOING = ['idle', 'walk', 'attack', 'work', 'chop', 'carry'];
export const stepOf = map => map.w > 193 ? .5 : .375;   // places fit 16 bits on the largest land too
const te = new TextEncoder(), td = new TextDecoder();
export function pack(json, rows) { const j = te.encode(JSON.stringify(json)), out = new Uint8Array(4 + j.length + rows.length * 12), v = new DataView(out.buffer); v.setUint32(0, j.length, true); out.set(j, 4); let o = 4 + j.length; for (const r of rows) { v.setUint32(o, r[0], true); v.setUint16(o + 4, r[1], true); v.setUint16(o + 6, r[2], true); out[o + 8] = r[3]; out[o + 9] = r[4]; out[o + 10] = r[5]; out[o + 11] = r[6]; o += 12; } return out; }
export function unpack(u8) { const v = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = v.getUint32(0, true), json = JSON.parse(td.decode(u8.subarray(4, 4 + n))), rows = []; for (let o = 4 + n; o + 12 <= u8.length; o += 12) rows.push([v.getUint32(o, true), v.getUint16(o + 4, true), v.getUint16(o + 6, true), u8[o + 8], u8[o + 9], u8[o + 10], u8[o + 11]]); return { json, rows }; }
export function squeeze(a) { // runs of equal values, for the sight map
  const out = []; for (let i = 0; i < a.length;) { let j = i; while (j < a.length && a[j] === a[i]) j++; out.push(a[i], j - i); i = j; } return out; }
export function stretch(r, n) { const out = new Uint8Array(n); let o = 0; for (let i = 0; i < r.length; i += 2) { out.fill(r[i], o, o + r[i + 1]); o += r[i + 1]; } return out; }
