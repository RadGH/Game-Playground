// Cloud saves through the shared games.radgh.com account (shared/rgs-cloudsave.js) with the whole conflict kit
// (game-standards §3, copied from Railbloom): describe() shows what each copy holds and when the GAME last saved it (never
// "now"); the copy not chosen is kept as a backup the player can bring back (Load → Bring these saves back); a tab that
// wakes after a minute away (or every few minutes) asks before it saves over a newer copy. Signed out: nothing changes.
const fmt = n => Math.round(n || 0).toLocaleString('en-US');
export const CLOUD = { keys: { index: 'cairnhollow.saves' }, prefixes: { saves: 'cairnhollow.save.', regions: 'cairnhollow.region.' } };
const PEOPLES = { dwarf: 'dwarves', elf: 'elves', human: 'humans' };

/** values = { index, saves… } as the cloud-save module carries them → { playedAt, lines } */
export function describeSaves(values) {
  let list = null; try { list = JSON.parse(values?.index || 'null'); } catch { list = null; }
  const saves = Array.isArray(list) ? list.filter(s => s && s.slot && s.when && s.pop != null) : [];
  if (!saves.length) return { playedAt: 0, lines: ['No saved settlements'] };
  const sorted = [...saves].sort((a, b) => (b.when || 0) - (a.when || 0));
  const lines = sorted.slice(0, 4).map(s => `${s.name || 'Settlement'}: ${fmt(s.pop)} ${PEOPLES[s.race] || 'people'}, day ${fmt(Math.floor(s.day || 0) + 1)}`);
  if (sorted.length > 4) lines.push(`+ ${sorted.length - 4} more`);
  // the region: sister towns and wagons on the road (R4c)
  let towns = 0, wagons = 0; try { for (const r of Object.values(JSON.parse(values?.regions || '{}') || {})) { const o = typeof r === 'string' ? JSON.parse(r) : r; towns += Math.max(0, (o?.towns?.length || 0) - 1); wagons += o?.shipments?.length || 0; } } catch { /* an old copy without regions */ }
  if (towns) lines.push(`${fmt(towns)} sister ${towns === 1 ? 'town' : 'towns'}${wagons ? `, ${fmt(wagons)} ${wagons === 1 ? 'wagon' : 'wagons'} on the road` : ''}`);
  return { playedAt: sorted[0].when || 0, lines };
}

export async function startCloud(app) {
  try {
    const { cloudSave } = await import('../../../../shared/rgs-cloudsave.js');
    app.cloud = cloudSave({ describe: describeSaves, game: 'cairnhollow', keys: CLOUD.keys, prefixes: CLOUD.prefixes, canRestore: () => app.mode === 'title' || app.mode === 'boot', onRestore: () => location.reload() });
  } catch (e) { console.info('[cairnhollow] cloud saves unavailable', e?.message); }
  addEventListener('visibilitychange', () => {
    if (document.hidden) { app.hiddenAt = Date.now(); return; }
    if (app.mode === 'play' && app.hiddenAt && Date.now() - app.hiddenAt > 60e3) checkStale(app);
  });
  setInterval(() => { if (!document.hidden && app.mode === 'play') checkStale(app); }, 5 * 60e3);
}

/** A tab left running is a stale copy: if another device saved since, pause, stop autosaving and ask (lessons 8). */
export async function checkStale(app) {
  if (app.staleAsked || !app.cloud?.peek) return;
  const p = await app.cloud.peek().catch(() => null);
  if (!p?.newer || p.sameDevice || app.mode !== 'play') return;
  app.staleAsked = true; app.noAutosave = true;
  const was = app.speed; app.setSpeed(0);
  const { ask } = await import('../../../../shared/dialog.js');
  const mins = Math.max(1, Math.round((Date.now() - Date.parse(p.at)) / 60e3));
  const load = await ask({ title: 'A newer save is in your account',
    text: `Your settlements were saved from ${p.device} ${mins < 90 ? `${mins} min` : `${Math.round(mins / 60)} h`} ago, after this tab last checked. This tab has been playing an older copy. Load the newer copy? (This tab's saves are kept as a backup.)`,
    ok: 'Load the newer copy', cancel: 'Keep playing this tab' });
  if (load) { app.mode = 'title'; await app.cloud.pull(); return; }
  app.noAutosave = false; app.staleAsked = false; app.setSpeed(was || 1);
}
