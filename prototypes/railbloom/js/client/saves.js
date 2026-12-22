// Saves on this device: a list of regions (name, date in the game, people, towns, age) and each region's data,
// squeezed with gzip where the browser can (a region is ~2 MB as text, ~0.3 MB squeezed) — in localStorage, so the
// shared cloud-save helper can carry them to the player's account later.
const INDEX = 'railbloom.saves', PREFIX = 'railbloom.save.';

const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => { const bin = atob(s), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8; };
async function squeeze(text) {
  if (typeof CompressionStream === 'undefined') return 'js:' + text;
  const cs = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return 'gz:' + b64(new Uint8Array(await new Response(cs).arrayBuffer()));
}
async function unsqueeze(s) {
  if (s.startsWith('js:')) return s.slice(3);
  const ds = new Blob([unb64(s.slice(3))]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(ds).text();
}

export function saveStore() {
  const idx = () => { try { const v = JSON.parse(localStorage.getItem(INDEX) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } };
  const setIdx = (l) => { try { localStorage.setItem(INDEX, JSON.stringify(l)); } catch { /* full */ } };
  return {
    list: () => idx().sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0)),
    latest() { return this.list()[0] || null; },
    newSlot(name) { const slot = 's' + Date.now().toString(36); setIdx([...idx(), { slot, name: String(name).slice(0, 28), savedAt: 0 }]); return slot; },
    async read(slot) {
      try { const s = localStorage.getItem(PREFIX + slot); if (!s) return null; return JSON.parse(await unsqueeze(s)); } catch (e) { console.warn('save read', e); return null; }
    },
    async write(slot, data, meta = {}) {
      try {
        const text = await squeeze(JSON.stringify(data));
        try { localStorage.setItem(PREFIX + slot, text); }
        catch { // full: drop the oldest other saves until it fits
          for (const s of idx().sort((a, b) => (a.savedAt || 0) - (b.savedAt || 0))) { if (s.slot === slot) continue; localStorage.removeItem(PREFIX + s.slot); setIdx(idx().filter(x => x.slot !== s.slot)); try { localStorage.setItem(PREFIX + slot, text); break; } catch { /* still full */ } }
          if (localStorage.getItem(PREFIX + slot) !== text) return false;
        }
        const l = idx(); const e = l.find(s => s.slot === slot);
        if (e) Object.assign(e, meta, { savedAt: Date.now(), size: text.length }); else l.push({ slot, name: 'My region', ...meta, savedAt: Date.now(), size: text.length });
        setIdx(l);
        return true;
      } catch (e) { console.warn('save write', e); return false; }
    },
    remove(slot) { localStorage.removeItem(PREFIX + slot); setIdx(idx().filter(s => s.slot !== slot)); },
  };
}
