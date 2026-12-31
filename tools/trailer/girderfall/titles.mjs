// The words of the trailer: which, when, where. Each becomes one transparent picture (titles-<cut>/<id>.png); assemble.py
// moves them in. Film seconds; `x`, `y` are the anchor as parts of the frame; `from` the side they slide in from.
import { T, HALF, SHOTS } from './shots.mjs';
const S = Object.fromEntries(SHOTS.map(s => [s.id, s])), on = (id, dt = 0.12) => S[id].at + dt, off = id => S[id].at + S[id].dur;
const L = [];
const t = (id, html, at, to, o = {}) => L.push({ id, html, at, to, x: 0.055, y: 0.84, from: 'left', ...o });
t('everything', 'EVERYTHING', 2.0, 4.2); t('down', 'COMES <b>DOWN</b>', 5.35, T.a(0));
t('swing', '<b>SWING</b> IT', on('ball'), off('ball')); t('shoot', '<b>SHOOT</b> IT', on('cannon'), off('cannon')); t('drive', '<b>DRIVE</b> THROUGH IT', on('dozer'), off('dozer')); t('cut', '<b>CUT</b> IT', on('shears'), off('shears'));
t('charges', 'THREE CHARGES', T.b(0) + 0.25, T.b(0) + 1.72, { y: 0.5, tall: { x: 0.08, y: 0.18 } }); t('physics', '<b>REAL</b> PHYSICS', T.b(0) + 1.8, T.b(1) + HALF, { y: 0.5, tall: { x: 0.08, y: 0.18 } });
t('one', '<b>ONE</b> CHARGE', on('dominoes'), off('dominoes')); t('house', 'KEEP THE <b>HOUSE</b>', on('house', 0.3), off('house'));
t('cooling', 'COOLING TOWERS', on('cooling'), off('cooling')); t('ships', 'SHIPS', on('ship'), off('ship')); t('bridges', 'BRIDGES', on('bridge'), off('bridge')); t('sky', '<b>SKYSCRAPERS</b>', on('crown'), off('crown'));
t('jobs', '<i>89 JOBS</i> &nbsp;·&nbsp; PLAY FREE IN YOUR BROWSER', T.title + 0.7, T.collapse + 0.05, { size: 0.46, x: 0.5, y: 0.79, from: 'up', tall: { size: 0.44, y: 0.66 } });
t('url', 'games.radgh.com/girderfall', T.title + 1.25, T.end - 1, { size: 0.6, x: 0.5, y: 0.89, from: 'up', plain: true, tall: { size: 0.52, y: 0.71 } });
t('end', '<b>GIRDERFALL</b><br><span style="font-size:.5em;text-transform:none;letter-spacing:.01em">games.radgh.com/girderfall</span><br><span style="font-size:.2em;font-weight:500;text-transform:none;letter-spacing:.02em;opacity:.7">Phone, tablet or computer. No download. &nbsp; Music: Simulacra by Scott Buckley (CC BY 4.0)</span>', T.end - 0.75, T.end + 2, { x: 0.5, y: 0.5, from: 'fade', center: true, tall: { size: 0.72 } });
export const TITLES = L;
