// Farm wardrobe colours — the T7 dye test (Larkfield round 2, 2026-12-03). Two ways to offer a cloth outfit in other
// colours, compared like for like (README "Dye test"):
//   (a) DYE AT LOAD: one grey mask per painting (models/<body>/<outfit>_dye.png, half size, 4–33 KB) says which pixels
//       are the dyeable cloth; dyeOutfit() recolours the painting in the browser and hands back a picture URL that
//       createTabard({ assetOverrides }) paints from. Any of the 16 palette dyes (data/dye.json).
//   (b) COLOUR VARIANTS: the same colours made ahead (tools/dye_test.py variants → models/<body>/<outfit>_<dye>.webp,
//       items <piece>_<dye>), loaded like any other painting.
// The recolour (the same maths as tools/dye_test.py recolour): in OKLab the cloth's anchor colour lands on the dye; each
// pixel keeps its painted light and shade (its lightness offset from the anchor) and its own colourfulness.
const ROOT = new URL('../', import.meta.url);
export let DYE_DATA = { palette: [], outfits: {} };
try { DYE_DATA = await (await fetch(new URL('data/dye.json', ROOT))).json(); } catch { /* not in a browser: tests import the maths only */ }
/** What the Farm & town tab offers per test outfit: the colours (variants made ahead), and a note with the method. */
export const DYE = Object.fromEntries(Object.entries(DYE_DATA.outfits || {}).map(([o, s]) => [o, {
  item: s.item, colours: s.variants.map(id => DYE_DATA.palette.find(p => p.id === id)).filter(Boolean),
  note: 'Dye test: the shirt, cardigan or coat in another colour. Colours made ahead as their own paintings, or dyed when the character loads (?fdye=mask: any of the 16 dyes).',
}]));

const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/** sRGB 0..255 -> OKLab [L, a, b] */
export function oklab(r, g, b) {
  r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
/** OKLab -> sRGB 0..255 (clamped) */
export function rgb(L, a, b) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
  const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  return c.map(x => Math.round(Math.min(255, Math.max(0, gam(Math.min(1, Math.max(0, x))) * 255))));
}
export const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
/** Recolour RGBA pixels in place where the mask (one byte per pixel, same size) says so. anchor / target: OKLab. */
export function dyePixels(px, mask, anchor, target) {
  const [AL, Aa, Ab] = anchor, [TL, Ta, Tb] = target;
  const room = Math.min(1.25, Math.max(0.55, Math.min(TL, 1 - TL) / Math.max(0.05, Math.min(AL, 1 - AL))));
  const ca = Math.hypot(Aa, Ab);
  for (let i = 0, j = 0; j < mask.length; i += 4, j++) {
    const w = mask[j] / 255; if (w < 0.004) continue;
    const [L, a, b] = oklab(px[i], px[i + 1], px[i + 2]);
    const s = Math.min(1.8, Math.max(0.4, (Math.hypot(a, b) + 0.01) / (ca + 0.01)));
    const o = rgb(L * (1 - w) + (TL + (L - AL) * room) * w, a * (1 - w) + Ta * s * w, b * (1 - w) + Tb * s * w);
    px[i] = o[0]; px[i + 1] = o[1]; px[i + 2] = o[2];
  }
  return px;
}
const img = url => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('no picture ' + url)); i.src = url; });
/**
 * (a) Dye at load: the outfit's painting recoloured to `dyeId` (a palette id or '#rrggbb'). Returns { url, ms: { fetch,
 * dye, encode, total }, bytes: { mask } } — url is an object URL for createTabard's assetOverrides
 * ({ [`models/${body}/${outfit}.webp`]: url }); revoke it when the character goes.
 */
export async function dyeOutfit(body, outfit, dyeId) {
  const spec = DYE_DATA.outfits[outfit]; if (!spec) throw new Error('no dye mask for ' + outfit);
  const hex = dyeId.startsWith('#') ? dyeId : DYE_DATA.palette.find(p => p.id === dyeId)?.hex;
  const t0 = performance.now();
  const mu = new URL(`models/${body}/${outfit}_dye.png`, ROOT), mres = await fetch(mu), mblob = await mres.blob();
  const [pic, mk] = await Promise.all([img(new URL(`models/${body}/${outfit}.webp`, ROOT).href), img(URL.createObjectURL(mblob))]);
  const t1 = performance.now();
  const S = pic.naturalWidth, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(mk, 0, 0, S, S);
  const md = g.getImageData(0, 0, S, S).data, mask = new Uint8Array(S * S); for (let j = 0; j < mask.length; j++) mask[j] = md[j * 4];
  g.drawImage(pic, 0, 0); const im = g.getImageData(0, 0, S, S);
  dyePixels(im.data, mask, spec.anchor[body], oklab(...hexRgb(hex)));
  g.putImageData(im, 0, 0);
  const t2 = performance.now();
  const blob = await new Promise(r => cv.toBlob(r, 'image/webp', 0.88));
  const t3 = performance.now();
  cv.width = cv.height = 1;
  return { url: URL.createObjectURL(blob), ms: { fetch: t1 - t0, dye: t2 - t1, encode: t3 - t2, total: t3 - t0 }, bytes: { mask: mblob.size, out: blob.size } };
}
