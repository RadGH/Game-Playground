// Fetch every data file (the browser twin of tests/load.mjs).
const FILES = ['materials', 'reactions', 'creatures', 'spells', 'biomes', 'buildings', 'grimoire', 'discoveries', 'levels'];
export async function loadData() {
  const base = new URL('../../data/', import.meta.url);
  const parts = await Promise.all(FILES.map(async (f) => {
    const r = await fetch(new URL(f + '.json', base), { cache: 'no-cache' });
    if (!r.ok) throw new Error('Could not load ' + f);
    return [f, await r.json()];
  }));
  return Object.fromEntries(parts);
}
