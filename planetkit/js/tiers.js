// Planet Kit — quality tiers. Phones and desktops are first-class: every tier aims at 60 frames a second on its device.
// N = squares along a patch side; K = how early a patch splits (bigger = finer ground further out); maxLevel = the
// finest patch (level 15 ≈ 29 m patches, 0.9 m between points; 16 ≈ 0.45 m; 17 ≈ 0.22 m); patches = how many built
// patches stay in memory; air = scattering steps (sky, ground haze); cloudOct = cloud noise layers; cloudLayers =
// how many cloud shells (each costs a full pass over the sky part of the screen); stars = how many stars.
export const TIERS = {
  low: { label: 'Low (phones)', N: 32, K: 1.5, maxLevel: 15, workers: 2, pixelRatio: 1.25, patches: 1100, skySteps: 10, airSteps: 4, cloudOct: 3, cloudLayers: 1, cloudGrid: 32, stars: 2600, detail: true },
  // (M6) Medium: 64 × 64 patches split half as early and one level less deep — the same 0.45 m finest spacing and the same
  // spacing at every distance, in less than half the patches: the pad draws ~90 ground patches on screen (was ~200)
  medium: { label: 'Medium', N: 64, K: 0.8, maxLevel: 15, workers: 3, pixelRatio: 1.5, patches: 560, skySteps: 14, airSteps: 6, cloudOct: 4, cloudLayers: 1, cloudGrid: 48, stars: 5000, detail: true },
  high: { label: 'High', N: 32, K: 2.4, maxLevel: 17, workers: 4, pixelRatio: 2, patches: 2600, skySteps: 20, airSteps: 8, cloudOct: 5, cloudLayers: 2, cloudGrid: 64, stars: 8000, detail: true },
};

/** The tier a device starts on: phones and small touch screens Low, other screens Medium. `?quality=` wins. */
export function pickTier(search = '') {
  const q = new URLSearchParams(search).get('quality');
  if (q && TIERS[q]) return q;
  try { const s = localStorage.getItem('planetkit.quality'); if (s && TIERS[s]) return s; } catch { /* private mode */ }
  const touch = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
  const small = typeof innerWidth !== 'undefined' && Math.min(innerWidth, innerHeight) < 600;
  return touch || small ? 'low' : 'medium';
}
