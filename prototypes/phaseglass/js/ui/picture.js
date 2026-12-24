// Phaseglass: the picture of a solve. "Save picture" on the solved card copies what is on the water at that moment
// (the mandala the solve folded into), sets the level's name under it, and shows it in a small window with Share (the
// phone's own share sheet, where the browser has one for files — iPhone does) and Download. No browser popups: the
// share sheet is the device's, and it is opened by its own button (a tap), never by itself.
// The crop and the file name are pure (the node test reads them); the rest needs a page.
import { icon } from './icons.js';

export const PICTURE = { w: 1080, h: 1350 };                       // 4 : 5, the shape photo apps like

/**
 * The part of the drawn canvas that becomes the picture: 4 : 5, as much of the field as fits, centred on the field's
 * middle and kept inside the canvas. All in canvas pixels. → { x, y, w, h }
 */
export function pictureCrop(cw, ch, cx, cy, scale) {
  let w = Math.min(cw, 10.4 * scale), h = w * PICTURE.h / PICTURE.w;
  if (h > ch) { h = ch; w = h * PICTURE.w / PICTURE.h; }
  const x = Math.min(cw - w, Math.max(0, cx - w / 2)), y = Math.min(ch - h, Math.max(0, cy - h / 2));
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

/** The file's name: phaseglass-<level id>.png (only letters, digits and dashes). */
export const pictureName = level => `phaseglass-${String(level?.id || 'water').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}.png`;

/**
 * Copy the water into a new 1080 × 1350 canvas, now (the GL canvas keeps its picture only until the browser shows it).
 * `gl` = the game's canvas, just drawn; view = render/view.js (where the field is on it).
 */
export function grabWater(gl, view) {
  const k = gl.width / Math.max(1, view.css.w), c = pictureCrop(gl.width, gl.height, view.center.x * k, view.center.y * k, view.scale * k);
  const out = document.createElement('canvas'); out.width = PICTURE.w; out.height = PICTURE.h;
  const g = out.getContext('2d');
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  g.drawImage(gl, c.x, c.y, c.w, c.h, 0, 0, PICTURE.w, PICTURE.h);
  return out;
}

/** Set the level's name, its chapter and the game's name along the foot of the picture. */
export function captionPicture(canvas, level, accent = '#ffd98a') {
  const g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, pad = 64;
  const shade = g.createLinearGradient(0, H - 380, 0, H);
  shade.addColorStop(0, 'rgba(4, 3, 12, 0)'); shade.addColorStop(1, 'rgba(4, 3, 12, .78)');
  g.fillStyle = shade; g.fillRect(0, H - 380, W, 380);
  const font = (weight, px) => `${weight} ${px}px Outfit, system-ui, sans-serif`;
  const spaced = (text, x, y, gap, align = 'left') => {             // letter-spaced capitals, drawn a letter at a time (canvas letterSpacing is not on every phone)
    const chars = [...text.toUpperCase()], widths = chars.map(c => g.measureText(c).width + gap), total = widths.reduce((a, b) => a + b, 0) - gap;
    let cx = align === 'right' ? x - total : x;
    g.textAlign = 'left';
    chars.forEach((c, i) => { g.fillText(c, cx, y); cx += widths[i]; });
  };
  g.textBaseline = 'alphabetic';
  g.fillStyle = accent; g.font = font(500, 26);
  spaced(level.free ? level.moodName || 'Phaseglass' : `${level.chapterName} · ${level.no} of ${level.of}`, pad, H - pad - 84, 6);
  g.fillStyle = '#f6f3ff'; g.font = font(300, 76); g.textAlign = 'left';
  let name = level.name;
  while (g.measureText(name).width > W - pad * 2 - 250 && name.length > 4) name = `${name.slice(0, -2).trimEnd()}…`;
  g.fillText(name, pad - 3, H - pad);
  g.fillStyle = 'rgba(246, 243, 255, .74)'; g.font = font(300, 28);
  spaced('Phaseglass', W - pad, H - pad - 2, 9, 'right');
  return canvas;
}

const toBlob = canvas => new Promise(ok => canvas.toBlob(ok, 'image/png'));

/**
 * Make the picture and show it. app = the game (view, play, windows, toast, audio); the canvas must have been drawn
 * THIS task (main.js draws a frame and calls this at once).
 */
export async function openPicture(app, glCanvas) {
  const level = app.play.level, shot = grabWater(glCanvas, app.view);
  try { await Promise.race([document.fonts?.load?.("300 76px Outfit"), new Promise(r => setTimeout(r, 700))]); } catch { /* the system font will do */ }
  captionPicture(shot, level, getComputedStyle(document.documentElement).getPropertyValue('--pg-gold').trim() || '#ffd98a');
  const blob = await toBlob(shot);
  if (!blob) { app.toast('The picture could not be made'); return null; }
  const name = pictureName(level), file = new File([blob], name, { type: 'image/png' }), url = URL.createObjectURL(blob);
  let canShare = false;
  try { canShare = !!navigator.canShare?.({ files: [file] }) && typeof navigator.share === 'function'; } catch { /* no share sheet */ }
  const win = app.windows.open({
    id: 'picture', title: 'Your picture', size: 'narrow', cls: 'pg-picture',
    render(body) {
      body.innerHTML = `
        <figure class="pg-pic"><img src="${url}" width="${PICTURE.w}" height="${PICTURE.h}" alt="${level.free ? 'Your open water' : `The water of ${level.name.replace(/[&<>"]/g, '')}, solved`}" draggable="false"></figure>
        <div class="pg-pic-row">
          ${canShare ? `<button type="button" class="pg-btn pg-main" data-pic="share">${icon('share', 18)}<span><b>Share</b></span></button>` : ''}
          <a class="pg-btn ${canShare ? '' : 'pg-main'}" data-pic="save" href="${url}" download="${name}">${icon('download', 18)}<span><b>${canShare ? 'Download' : 'Save picture'}</b></span></a>
        </div>`;
      body.onclick = async e => {
        const b = e.target.closest('[data-pic]'); if (!b) return;
        if (b.dataset.pic === 'save') { app.toast('Picture saved to your downloads'); return; }      // (the link itself downloads)
        e.preventDefault();
        try { await navigator.share({ files: [file], title: `Phaseglass · ${level.name}` }); }
        catch (err) { if (err?.name !== 'AbortError') body.querySelector('[data-pic="save"]')?.click(); }          // the sheet would not open: download instead
      };
    },
    onClose() { setTimeout(() => URL.revokeObjectURL(url), 4000); },
  });
  return { win, blob, name, url };
}
