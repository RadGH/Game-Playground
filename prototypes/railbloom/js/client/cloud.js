// Cloud saves through the shared account (shared/rgs-cloudsave.js) with the whole conflict kit (game-standards §3):
// describe() shows what each copy holds and when the GAME last saved it (never "now"); the copy not chosen is kept as a
// backup; a tab that wakes after a minute away (or every few minutes) asks before it saves over a newer copy.
const fmt = n => Math.round(n || 0).toLocaleString('en-US');
export const CLOUD = { keys: { index: 'railbloom.saves' }, prefixes: { saves: 'railbloom.save.' } };

/** values = { index, saves… } as the cloud-save module carries them → { playedAt, lines } */
export function describeSaves(values) {
  let list = null; try { list = JSON.parse(values?.index || 'null'); } catch { list = null; }
  const saves = Array.isArray(list) ? list.filter(s => s && s.slot && s.savedAt) : [];
  if (!saves.length) return { playedAt: 0, lines: ['No saved regions'] };
  const sorted = [...saves].sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
  const lines = sorted.slice(0, 4).map(s => `${s.name || 'Region'}: ${fmt(s.towns)} ${s.towns === 1 ? 'town' : 'towns'}, ${fmt(s.pop)} people, ${s.age || 'Today'}${s.when ? ` (${s.when})` : ''}`);
  if (sorted.length > 4) lines.push(`+ ${sorted.length - 4} more`);
  return { playedAt: sorted[0].savedAt || 0, lines };
}

export async function startCloud(app) {
  try {
    const { cloudSave } = await import('../../../../shared/rgs-cloudsave.js');
    app.cloud = cloudSave({ describe: describeSaves, game: 'railbloom', keys: CLOUD.keys, prefixes: CLOUD.prefixes, canRestore: () => app.mode === 'title', onRestore: () => location.reload() });
  } catch (e) { console.info('[railbloom] cloud saves unavailable', e?.message); }
  addEventListener('visibilitychange', () => {
    if (document.hidden) { app.hiddenAt = Date.now(); return; }
    if (app.mode === 'play' && app.hiddenAt && Date.now() - app.hiddenAt > 60e3) checkStale(app);
  });
  setInterval(() => { if (!document.hidden && app.mode === 'play') checkStale(app); }, 5 * 60e3);
}

/** A tab left running is a stale copy: if another device saved since, pause, stop autosaving and ask (lessons 8). */
export async function checkStale(app) {
  if (app.staleAsked || !app.cloud?.peek || app.host?.kind !== 'local') return;
  const p = await app.cloud.peek().catch(() => null);
  if (!p?.newer || p.sameDevice || app.mode !== 'play') return;
  app.staleAsked = true; app.noAutosave = true;
  const was = app.speed; app.setSpeed(0);
  const { ask } = await import('../../../../shared/dialog.js');
  const mins = Math.max(1, Math.round((Date.now() - Date.parse(p.at)) / 60e3));
  const load = await ask({ title: 'A newer save is in your account',
    text: `Your regions were saved from ${p.device} ${mins < 90 ? `${mins} min` : `${Math.round(mins / 60)} h`} ago, after this tab last checked. This tab has been running an older copy. Load the newer copy? (This tab's saves are kept as a backup.)`,
    ok: 'Load the newer copy', cancel: 'Keep playing this tab' });
  if (load) { app.mode = 'title'; await app.cloud.pull(); return; }
  app.noAutosave = false; app.staleAsked = false; app.setSpeed(was || 1);
}
