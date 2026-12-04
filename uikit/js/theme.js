// Data-driven look: a theme is a plain object (or a row of data/themes.json) that becomes CSS variables on a root
// element; css/uikit.css draws every kit window, button, toast, stick and focus ring from those variables, so each game
// keeps its own colours, corners and fonts without new CSS. A game that already has its own window CSS (Oathwild,
// Wyrmroad) keeps it and passes its class names to createWindows instead — both roads are "the game's look".
//
//   applyTheme({ bg: '#10141c', panel: '#1b2130', ink: '#e8e2d4', accent: '#e0a84a', radius: '14px' })
//   applyTheme(themes.parchment, someElement)     themeVars(theme) → { '--uk-bg': '#10141c', … } (pure)

export const THEME_KEYS = {
  bg: 'Page behind the windows', shade: 'Backdrop over the game', panel: 'Window', panel2: 'Window, second shade', line: 'Borders',
  ink: 'Text', dim: 'Quiet text', accent: 'Main buttons and highlights', accentInk: 'Text on main buttons', good: 'Good news', bad: 'Bad news',
  focus: 'Controller highlight', radius: 'Corner size', font: 'Body font', head: 'Heading font', tap: 'Smallest tap size',
};

/** Theme object → CSS variables. Unknown keys are ignored; a value of null removes the variable. */
export function themeVars(theme = {}) {
  const out = {};
  for (const k of Object.keys(THEME_KEYS)) if (k in theme) out[`--uk-${k.replace(/[A-Z]/g, c => '-' + c.toLowerCase())}`] = theme[k];
  return out;
}

export function applyTheme(theme, el = document.documentElement) {
  for (const [k, v] of Object.entries(themeVars(theme))) { if (v == null) el.style.removeProperty(k); else el.style.setProperty(k, String(v)); }
  return el;
}

export async function loadThemes(url = new URL('../data/themes.json', import.meta.url)) {
  const r = await fetch(url); return r.json();
}
