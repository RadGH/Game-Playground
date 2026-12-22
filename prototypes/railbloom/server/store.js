// Railbloom — playing together: the saved regions on disk (copied from Crownmarch server/store.js). One gzipped JSON
// file a region (<dir>/rooms/<CODE>.json.gz, written to a temporary file and renamed, so a crash mid-write never leaves
// half a save) and an index of every region's card (<dir>/index.json: name, seats with their owners' tokens / accounts,
// day, towns) so the "your regions" and public lists work without loading every region. Old regions no one has visited for `keepDays` are removed at start.
//   const st = createStore(dir)   st.write(code, blob, meta)   st.read(code) → blob | null   st.remove(code)   st.index → Map
import { mkdirSync, writeFileSync, readFileSync, renameSync, existsSync, unlinkSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { cleanCode } from '../js/client/net-host.js';

export function createStore(dir, { keepDays = 60, log = () => {} } = {}) {
  const rooms = join(dir, 'rooms'), indexFile = join(dir, 'index.json');
  mkdirSync(rooms, { recursive: true });
  const index = new Map();
  if (existsSync(indexFile)) { try { for (const m of JSON.parse(readFileSync(indexFile, 'utf8'))) if (cleanCode(m.code)) index.set(m.code, m); } catch (e) { log('store.index-bad', { err: String(e.message || e) }); } }
  // a region whose file is gone is dropped from the index; one not visited for keepDays is removed
  const cut = Date.now() - keepDays * 86400000;
  for (const [code, m] of [...index]) {
    if (!existsSync(file(code))) index.delete(code);
    else if ((m.lastActive || 0) < cut || m.ended) { try { unlinkSync(file(code)); } catch { /* gone */ } index.delete(code); }
  }
  function file(code) { return join(rooms, code + '.json.gz'); }
  function writeIndex() {
    const tmp = indexFile + '.tmp';
    writeFileSync(tmp, JSON.stringify([...index.values()]));
    renameSync(tmp, indexFile);
  }
  const stats = { writes: 0, lastBytes: 0, lastMs: 0 };
  return {
    index, stats,
    write(code, blob, meta) {
      const t = performance.now();
      const gz = gzipSync(JSON.stringify(blob), { level: 4 });
      const tmp = file(code) + '.tmp';
      writeFileSync(tmp, gz); renameSync(tmp, file(code));
      index.set(code, meta); writeIndex();
      stats.writes++; stats.lastBytes = gz.length; stats.lastMs = Math.round((performance.now() - t) * 10) / 10;
      return gz.length;
    },
    read(code) {
      if (!existsSync(file(code))) return null;
      return JSON.parse(gunzipSync(readFileSync(file(code))).toString('utf8'));
    },
    remove(code) { try { unlinkSync(file(code)); } catch { /* gone */ } index.delete(code); writeIndex(); },
    has: code => existsSync(file(code)),
    codes: () => readdirSync(rooms).filter(f => f.endsWith('.json.gz')).map(f => f.slice(0, -8)),
  };
}
