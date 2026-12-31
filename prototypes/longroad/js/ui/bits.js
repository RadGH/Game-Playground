// The Long Road: small shared bits for the screens.
export const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const TRUST = { '-3': 'Has had enough of you', '-2': 'Won\'t take risks for you', '-1': 'Is having doubts', 0: 'Is making up their mind', 1: 'Trusts you', 2: 'Believes in you', 3: 'Would follow you anywhere' };
const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const MENU = svg('<path d="M4 7h16M4 12h16M4 17h16"/>'), FAST = svg('<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z" fill="currentColor"/>'), BACK = svg('<path d="M15 5l-7 7 7 7"/>'), MAP = svg('<path d="M3 6l6-2.4 6 2.4 6-2.4v14.4l-6 2.4-6-2.4-6 2.4zM9 3.6V18M15 6v14.4"/>');
