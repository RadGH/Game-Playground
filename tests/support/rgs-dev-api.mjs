// Helpers for specs that use the REAL dev games.radgh.com API (rads-game-server/api on this VM, port 8600) rather than
// the in-memory mock. Used by the Farhold and Emberveil 2 cloud-save specs (2026-10-23).
//
//   const api = await devApi();                       // null when the dev API is not running (specs skip)
//   const acct = await api.newAccount('fhcloud');      // { username, password, token, id }
//   await signInContext(context, acct);               // every page in the context starts signed in (Bearer token)
//   const rows = await api.saves(acct, 'farhold');     // [{ slot, state, updated_at, device }]
//   await api.put(acct, 'farhold', 'saves', '…');      // what another device's upload looks like
export const API = process.env.RGS_DEV_API || 'http://localhost:8600/api';

async function post(path, body, token) {
  const headers = { 'content-type': 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const r = await fetch(API + path, { method: 'POST', headers, body: JSON.stringify(body) });
  return r.json();
}

export async function devApi() {
  try {
    const r = await fetch(API + '/health', { signal: AbortSignal.timeout(3000) });
    if (!r.ok) return null;
  } catch { return null; }
  return {
    /**
     * A named test account, reused between runs (the dev API limits sign-ups per address): signs in when it exists,
     * makes it otherwise, then empties its saves for `game` so every test starts from an empty account.
     */
    async testAccount(username, game) {
      const password = 'password123';
      let j = await post('/auth/token', { login: username, password });
      if (!j.session?.access_token) j = await post('/auth/signup', { username, password });
      if (!j.session?.access_token) throw new Error('test account failed: ' + JSON.stringify(j).slice(0, 200));
      const acct = { username, password, token: j.session.access_token, expires: j.session.expires_at, id: j.session.user?.id || j.user?.id };
      if (game) await post('/db/playground', { table: 'saves', op: 'delete', filters: [['game', 'eq', game]] }, acct.token);
      return acct;
    },
    async newAccount(prefix = 'cs') {
      const username = `${prefix}${Date.now().toString(36).slice(-6)}${Math.floor(Math.random() * 100)}`.slice(0, 20);
      const password = 'password123';
      const j = await post('/auth/signup', { username, password });
      if (!j.session?.access_token) throw new Error('signup failed: ' + JSON.stringify(j).slice(0, 200));
      return { username, password, token: j.session.access_token, expires: j.session.expires_at, id: j.user?.id };
    },
    /** Write one cloud slot directly, as another device would. */
    async put(acct, game, slot, value, device = 'test device') {
      return post('/db/playground', { table: 'saves', op: 'upsert', rows: [{ game, slot, state: { v: value }, device }], onConflict: 'user_id,game,slot', returning: true, columns: 'updated_at' }, acct.token);
    },
    async saves(acct, game) {
      const j = await post('/db/playground', { table: 'saves', op: 'select', columns: 'slot, state, updated_at, device', filters: [['game', 'eq', game]] }, acct.token);
      return j.data || [];
    },
  };
}

/** Start every page in `context` signed in as `acct` (the token the client keeps in localStorage['rgs.session']). */
export async function signInContext(context, acct) {
  await context.addInitScript(([t, e]) => {
    try { if (!localStorage.getItem('rgs.session')) localStorage.setItem('rgs.session', JSON.stringify({ access_token: t, expires_at: e })); } catch {}
  }, [acct.token, acct.expires]);
}
