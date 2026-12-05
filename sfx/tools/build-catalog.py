#!/usr/bin/env python3
"""
Builds sfx/data/catalog.json.

The catalog is the single list of logical sound ids a game asks for ("spell.fire.impact",
"ui.click", "ambience.cave"). Each entry says which category it belongs to (categories set the
loudness target), whether it loops, an optional manual trim in dB, and one block per method
describing how that method makes the sound:

  "synth"   -> { dur, jitter, layers: [...] }   data-driven Web Audio recipe (see js/methods/synth.js)
  "library" -> { files: [...], pitch: [lo,hi] } sample files under sfx/assets/ (omitted = no sample)
  "retro"   -> { pattern, ... }                 chiptune recipe (see js/methods/retro.js)

Run:  python3 sfx/tools/build-catalog.py
Then: node --test sfx/tests/sfx.test.js
"""
import json, os, math

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', 'data', 'catalog.json')

# Elements and statuses are mirrored from avatar-3d/js/spellfx.js (ELEMENTS / STATUS_FX).
# The node test checks that these two lists still match that module.
ELEMENTS = ['fire', 'ice', 'shadow', 'holy', 'nature', 'arcane', 'lightning', 'physical', 'poison', 'bleed', 'true']
STATUSES = ['burn', 'poison', 'bleed', 'freeze', 'stun', 'sleep', 'confused', 'dazed', 'blind', 'slow',
            'marked', 'barrier', 'regen', 'sunder', 'curse', 'silence', 'disarm', 'root', 'rally',
            'haste', 'enchant', 'block', 'deflect']
RARITIES = ['common', 'normal', 'uncommon', 'magic', 'rare', 'epic', 'legendary']
AMBIENCES = ['forest', 'cave', 'town', 'marsh', 'mountain', 'void', 'fire', 'wind']

# ---------------------------------------------------------------------------------------------
# layer helpers — every one returns a plain dict the browser renderer understands


def noise(dur, f0, f1=None, q=1.0, ftype='bandpass', color='white', gain=0.8, a=0.004, d=None,
          delay=0.0, curve='exp'):
    return {'type': 'noise', 'color': color, 'dur': dur, 'delay': delay, 'gain': gain,
            'filter': {'type': ftype, 'f0': f0, 'f1': f1 if f1 is not None else f0, 'q': q},
            'env': {'a': a, 'd': d if d is not None else dur, 'curve': curve}}


def tone(dur, f0, f1=None, wave='sine', gain=0.6, a=0.003, d=None, delay=0.0, curve='exp', vib=None):
    l = {'type': 'tone', 'wave': wave, 'dur': dur, 'delay': delay, 'gain': gain,
         'f0': f0, 'f1': f1 if f1 is not None else f0,
         'env': {'a': a, 'd': d if d is not None else dur, 'curve': curve}}
    if vib:
        l['vib'] = {'rate': vib[0], 'depth': vib[1]}
    return l


def fm(dur, f0, f1=None, ratio=2.0, index=200, index1=0, gain=0.6, a=0.004, d=None, delay=0.0,
       wave='sine'):
    return {'type': 'fm', 'wave': wave, 'dur': dur, 'delay': delay, 'gain': gain,
            'f0': f0, 'f1': f1 if f1 is not None else f0, 'ratio': ratio,
            'index': index, 'index1': index1,
            'env': {'a': a, 'd': d if d is not None else dur, 'curve': 'exp'}}


def pluck(dur, freq, damp=0.5, gain=0.6, delay=0.0):
    return {'type': 'pluck', 'dur': dur, 'delay': delay, 'gain': gain, 'freq': freq, 'damp': damp}


def grain(dur, n, flo, fhi, glo=0.01, ghi=0.035, wave='sine', gain=0.4, delay=0.0, spread=1.0,
          sweep=1.0, noisy=False):
    return {'type': 'grain', 'dur': dur, 'delay': delay, 'gain': gain, 'n': n,
            'freq': [flo, fhi], 'gdur': [glo, ghi], 'wave': wave, 'spread': spread,
            'sweep': sweep, 'noisy': noisy}


def chord(dur, freqs, wave='sine', gain=0.45, stagger=0.05, delay=0.0, a=0.01, d=None):
    return {'type': 'chord', 'dur': dur, 'delay': delay, 'gain': gain, 'freqs': freqs,
            'wave': wave, 'stagger': stagger,
            'env': {'a': a, 'd': d if d is not None else dur, 'curve': 'exp'}}


def drone(dur, f0, f1, q=0.8, color='pink', gain=0.6, lfo=0.13, depth=0.5, ftype='bandpass'):
    """A steady bed for looping sounds: filtered noise whose filter drifts on a slow LFO."""
    return {'type': 'drone', 'dur': dur, 'gain': gain, 'color': color,
            'filter': {'type': ftype, 'f0': f0, 'f1': f1, 'q': q},
            'lfo': lfo, 'depth': depth}


# ---------------------------------------------------------------------------------------------
# element voices: (launch layers, travel layers, impact layers)

def element_recipes(el):
    # 2026-09-24: the spell voices are sine / triangle only — sawtooth read as grinding metal
    """Returns dict phase -> (dur, layers) for one element."""
    R = {}
    if el == 'fire':
        # 2026-09-24: was a sawtooth and noisy grains up to 4 kHz — "firebolt sounds like metal
        # scraping". Now a soft low whoosh (low-passed, rising), a low thump and a gentle crackle.
        R['launch'] = (0.42, [noise(0.40, 280, 1300, 0.7, ftype='lowpass', color='brown', gain=0.9, a=0.03),
                              tone(0.22, 95, 62, 'sine', gain=0.35),
                              grain(0.36, 6, 380, 1300, 0.01, 0.03, gain=0.18, delay=0.05)])
        R['travel'] = (1.20, [drone(1.20, 420, 1500, 0.9, 'brown', gain=0.7, lfo=3.1, depth=0.55),
                              drone(1.20, 90, 180, 1.4, 'pink', gain=0.35, lfo=1.7, depth=0.4)])
        R['impact'] = (0.72, [noise(0.60, 1400, 220, 0.8, ftype='lowpass', color='brown', gain=1.0),
                              tone(0.36, 120, 44, 'sine', gain=0.85),
                              grain(0.60, 12, 450, 1800, 0.01, 0.04, gain=0.28, delay=0.03)])
    elif el == 'ice':
        R['launch'] = (0.30, [noise(0.26, 5200, 2400, 3.0, gain=0.7),
                              tone(0.22, 2600, 1700, 'triangle', gain=0.35)])
        R['travel'] = (1.20, [drone(1.20, 2600, 5200, 2.2, 'white', gain=0.5, lfo=2.3, depth=0.5)])
        R['impact'] = (0.85, [noise(0.34, 6000, 1400, 1.6, gain=0.9),
                              chord(0.80, [2093, 2794, 3520], 'sine', gain=0.5, stagger=0.02),
                              grain(0.60, 16, 2200, 6500, 0.006, 0.02, gain=0.4, delay=0.02),
                              tone(0.20, 140, 70, 'sine', gain=0.4)])
    elif el == 'shadow':
        R['launch'] = (0.42, [noise(0.40, 300, 120, 1.4, ftype='lowpass', color='brown', gain=0.8),
                              tone(0.34, 210, 92, 'triangle', gain=0.4)])
        R['travel'] = (1.20, [drone(1.20, 130, 420, 1.1, 'brown', gain=0.7, lfo=0.9, depth=0.6),
                              drone(1.20, 900, 1800, 3.0, 'pink', gain=0.2, lfo=2.6, depth=0.7)])
        R['impact'] = (0.95, [tone(0.70, 180, 38, 'triangle', gain=0.8),
                              noise(0.80, 600, 90, 0.8, ftype='lowpass', color='brown', gain=0.85),
                              tone(0.55, 305, 147, 'triangle', gain=0.3, delay=0.04),
                              grain(0.60, 9, 200, 800, 0.03, 0.09, gain=0.3, delay=0.05)])
    elif el == 'holy':
        R['launch'] = (0.40, [chord(0.38, [880, 1320, 1760], 'sine', gain=0.5, stagger=0.03),
                              noise(0.30, 4200, 6800, 1.4, ftype='highpass', gain=0.3)])
        R['travel'] = (1.20, [drone(1.20, 1800, 3600, 1.6, 'white', gain=0.35, lfo=1.1, depth=0.5),
                              drone(1.20, 500, 900, 2.4, 'pink', gain=0.25, lfo=0.6, depth=0.4)])
        R['impact'] = (1.20, [chord(1.10, [523.25, 659.25, 783.99, 1046.5], 'sine', gain=0.6, stagger=0.035),
                              noise(0.45, 3000, 7000, 1.0, ftype='highpass', gain=0.45),
                              tone(0.40, 110, 82, 'sine', gain=0.45)])
    elif el == 'nature':
        R['launch'] = (0.34, [noise(0.28, 1400, 700, 1.8, gain=0.6),
                              pluck(0.30, 330, 0.55, gain=0.55)])
        R['travel'] = (1.20, [drone(1.20, 700, 2200, 1.3, 'pink', gain=0.5, lfo=1.9, depth=0.6)])
        R['impact'] = (0.78, [noise(0.42, 1800, 420, 1.1, color='pink', gain=0.8),
                              pluck(0.70, 196, 0.4, gain=0.6),
                              grain(0.60, 14, 500, 1900, 0.012, 0.05, gain=0.4, delay=0.03),
                              tone(0.26, 96, 52, 'sine', gain=0.5)])
    elif el == 'arcane':
        R['launch'] = (0.38, [fm(0.34, 440, 880, ratio=3.5, index=600, index1=60, gain=0.55),
                              noise(0.24, 3200, 5600, 2.0, ftype='highpass', gain=0.3)])
        R['travel'] = (1.20, [drone(1.20, 900, 2400, 2.6, 'white', gain=0.35, lfo=4.3, depth=0.7),
                              drone(1.20, 220, 500, 1.6, 'pink', gain=0.3, lfo=1.3, depth=0.5)])
        R['impact'] = (0.90, [fm(0.70, 330, 110, ratio=3.51, index=1400, index1=40, gain=0.75),
                              noise(0.44, 5200, 1200, 1.2, gain=0.55),
                              chord(0.70, [349.23, 523.25, 739.99], 'triangle', gain=0.35, stagger=0.02, delay=0.03),
                              tone(0.28, 130, 55, 'sine', gain=0.5)])
    elif el == 'lightning':
        R['launch'] = (0.22, [noise(0.16, 4000, 9000, 0.8, ftype='highpass', gain=0.9),
                              tone(0.14, 1800, 5200, 'square', gain=0.25)])
        R['travel'] = (1.20, [drone(1.20, 3000, 8000, 1.2, 'white', gain=0.35, lfo=11.0, depth=0.8)])
        R['impact'] = (0.75, [noise(0.10, 6000, 2000, 0.5, ftype='highpass', gain=1.0),
                              noise(0.65, 1200, 120, 0.7, ftype='lowpass', color='brown', gain=0.8, a=0.001, delay=0.02),
                              tone(0.30, 90, 38, 'sine', gain=0.7, delay=0.01),
                              grain(0.35, 12, 3000, 9000, 0.003, 0.012, gain=0.45, noisy=True)])
    elif el == 'physical':
        R['launch'] = (0.26, [noise(0.22, 700, 2600, 0.9, gain=0.6, a=0.02, curve='lin')])
        R['travel'] = (1.20, [drone(1.20, 600, 2000, 0.9, 'white', gain=0.3, lfo=5.0, depth=0.6)])
        R['impact'] = (0.45, [noise(0.16, 2600, 400, 0.7, gain=0.95),
                              tone(0.26, 150, 52, 'sine', gain=0.9),
                              noise(0.30, 900, 200, 1.6, color='brown', gain=0.5, delay=0.01)])
    elif el == 'poison':
        R['launch'] = (0.36, [grain(0.34, 10, 260, 900, 0.02, 0.07, gain=0.6, sweep=2.2),
                              noise(0.30, 500, 220, 1.2, ftype='lowpass', color='pink', gain=0.5)])
        R['travel'] = (1.20, [drone(1.20, 300, 900, 1.8, 'pink', gain=0.45, lfo=2.7, depth=0.6)])
        R['impact'] = (0.85, [noise(0.50, 900, 180, 0.9, ftype='lowpass', color='pink', gain=0.8),
                              grain(0.80, 20, 200, 1100, 0.02, 0.09, gain=0.6, sweep=2.4, delay=0.02),
                              tone(0.30, 110, 60, 'sine', gain=0.45)])
    elif el == 'bleed':
        R['launch'] = (0.28, [noise(0.24, 800, 300, 1.0, ftype='lowpass', color='pink', gain=0.65)])
        R['travel'] = (1.20, [drone(1.20, 250, 700, 1.2, 'brown', gain=0.4, lfo=1.6, depth=0.5)])
        R['impact'] = (0.60, [noise(0.26, 1400, 260, 0.8, ftype='lowpass', color='pink', gain=0.9),
                              tone(0.30, 120, 46, 'sine', gain=0.6),
                              grain(0.50, 8, 300, 1200, 0.02, 0.06, gain=0.45, sweep=0.4, delay=0.05)])
    else:  # true
        R['launch'] = (0.30, [tone(0.26, 1200, 2400, 'sine', gain=0.5),
                              noise(0.20, 5000, 9000, 1.0, ftype='highpass', gain=0.3)])
        R['travel'] = (1.20, [drone(1.20, 1500, 3000, 3.0, 'white', gain=0.3, lfo=0.8, depth=0.4)])
        R['impact'] = (0.80, [chord(0.75, [1046.5, 1567.98, 2093], 'sine', gain=0.6, stagger=0.015),
                              noise(0.28, 7000, 2500, 1.1, gain=0.6),
                              tone(0.26, 100, 60, 'sine', gain=0.4)])
    return R


# Statuses: an "apply" sting and a quieter "tick" pulse.
STATUS_RECIPE = {
    'burn':     ('fire', [noise(0.40, 1600, 400, 1.1, color='brown', gain=0.8), grain(0.40, 10, 900, 3200, noisy=True, gain=0.35)]),
    'poison':   ('poison', [grain(0.45, 10, 220, 800, 0.02, 0.08, gain=0.6, sweep=2.2), noise(0.35, 450, 200, 1.2, ftype='lowpass', gain=0.4)]),
    'bleed':    ('bleed', [noise(0.30, 900, 250, 0.9, ftype='lowpass', color='pink', gain=0.7), tone(0.24, 420, 180, 'sine', gain=0.3, delay=0.06)]),
    'freeze':   ('ice', [noise(0.45, 5200, 1100, 1.4, gain=0.7), chord(0.50, [1568, 2093], 'sine', gain=0.4, stagger=0.03)]),
    'stun':     ('physical', [tone(0.55, 660, 330, 'triangle', gain=0.5, vib=(9, 0.06)), noise(0.16, 2400, 600, 0.8, gain=0.5)]),
    'sleep':    ('shadow', [tone(0.70, 300, 130, 'sine', gain=0.45, vib=(3.2, 0.05)), noise(0.50, 400, 180, 1.0, ftype='lowpass', gain=0.3)]),
    'confused': ('arcane', [fm(0.60, 380, 260, ratio=1.41, index=420, index1=120, gain=0.5), tone(0.55, 520, 700, 'triangle', gain=0.25, vib=(7, 0.1))]),
    'dazed':    ('physical', [tone(0.60, 520, 380, 'sine', gain=0.45, vib=(6, 0.08)), noise(0.25, 1600, 700, 1.4, gain=0.35)]),
    'blind':    ('shadow', [noise(0.60, 2400, 220, 0.7, ftype='lowpass', gain=0.7), tone(0.40, 180, 90, 'sine', gain=0.35)]),
    'slow':     ('shadow', [tone(0.75, 330, 110, 'triangle', gain=0.45), noise(0.60, 700, 200, 1.0, ftype='lowpass', gain=0.35)]),
    'marked':   ('physical', [tone(0.22, 880, 880, 'square', gain=0.35), tone(0.22, 1320, 1320, 'square', gain=0.3, delay=0.14)]),
    'barrier':  ('holy', [chord(0.70, [392, 587.33, 784], 'sine', gain=0.5, stagger=0.04), noise(0.35, 1400, 3200, 1.2, ftype='highpass', gain=0.3)]),
    'regen':    ('nature', [chord(0.75, [523.25, 659.25, 880], 'triangle', gain=0.45, stagger=0.07), pluck(0.60, 440, 0.5, gain=0.35)]),
    'sunder':   ('physical', [noise(0.30, 1800, 300, 0.8, color='brown', gain=0.85), tone(0.30, 130, 55, 'sine', gain=0.6), grain(0.35, 8, 400, 1600, 0.01, 0.04, gain=0.4)]),
    'curse':    ('shadow', [tone(0.85, 155, 58, 'triangle', gain=0.6), fm(0.70, 110, 82, ratio=2.51, index=300, gain=0.4), noise(0.60, 600, 140, 0.8, ftype='lowpass', gain=0.45)]),
    'silence':  ('shadow', [noise(0.45, 3000, 180, 0.6, ftype='lowpass', gain=0.6), tone(0.35, 440, 110, 'sine', gain=0.3)]),
    'disarm':   ('physical', [noise(0.30, 3000, 900, 2.2, gain=0.6), tone(0.35, 700, 260, 'triangle', gain=0.4), grain(0.35, 6, 1200, 3600, 0.008, 0.03, gain=0.35)]),
    'root':     ('nature', [noise(0.50, 700, 180, 1.0, ftype='lowpass', color='brown', gain=0.7), pluck(0.45, 147, 0.35, gain=0.45), grain(0.45, 10, 300, 1100, 0.015, 0.05, gain=0.35)]),
    'rally':    ('holy', [chord(0.60, [392, 493.88, 587.33, 784], 'triangle', gain=0.55, stagger=0.05), noise(0.25, 1800, 4000, 1.0, ftype='highpass', gain=0.25)]),
    'haste':    ('lightning', [tone(0.35, 600, 2200, 'triangle', gain=0.45), noise(0.30, 2200, 6000, 1.4, ftype='highpass', gain=0.35), grain(0.35, 10, 2000, 6000, 0.004, 0.014, gain=0.3)]),
    'enchant':  ('arcane', [fm(0.60, 660, 990, ratio=3.5, index=500, index1=50, gain=0.5), chord(0.55, [880, 1174.66], 'sine', gain=0.3, stagger=0.03)]),
    'block':    ('physical', [noise(0.24, 3400, 900, 1.8, gain=0.8), tone(0.30, 220, 120, 'triangle', gain=0.5), tone(0.45, 1760, 1500, 'sine', gain=0.25, delay=0.02)]),
    'deflect':  ('physical', [noise(0.20, 4200, 1400, 2.4, gain=0.7), tone(0.35, 1320, 2000, 'sine', gain=0.35)]),
}


def status_tick(layers):
    """A tick is the apply sting, shorter and softer: one layer, half the length."""
    base = dict(layers[0])
    base = json.loads(json.dumps(base))
    base['gain'] = round(base.get('gain', 0.6) * 0.55, 3)
    if 'dur' in base:
        base['dur'] = round(base['dur'] * 0.5, 3)
    if 'env' in base:
        base['env']['d'] = round(base['env']['d'] * 0.5, 3)
    return base


# ---------------------------------------------------------------------------------------------
# library mapping (Kenney CC0 packs vendored under sfx/assets/kenney/)

def f(pack, *names):
    return ['kenney/%s/%s' % (pack, n) for n in names]


def series(pack, stem, lo, hi, width=3, ext='ogg'):
    return ['kenney/%s/%s%s.%s' % (pack, stem, str(i).zfill(width), ext) for i in range(lo, hi + 1)]


LIBRARY = {
    'spell.physical.launch': f('rpg', 'knifeSlice.ogg', 'knifeSlice2.ogg', 'chop.ogg'),
    'spell.physical.impact': series('impact', 'impactPunch_medium_', 0, 4),
    'spell.ice.impact':      series('impact', 'impactGlass_medium_', 0, 4),
    'spell.nature.impact':   series('impact', 'impactWood_medium_', 0, 4),
    'spell.bleed.impact':    series('impact', 'impactSoft_medium_', 0, 4),
    'spell.holy.impact':     series('impact', 'impactBell_heavy_', 0, 4),
    'spell.true.impact':     series('impact', 'impactGlass_light_', 0, 4),

    'melee.swing': f('rpg', 'knifeSlice.ogg', 'knifeSlice2.ogg', 'drawKnife1.ogg', 'drawKnife2.ogg', 'drawKnife3.ogg'),
    'melee.hit':   series('impact', 'impactPunch_medium_', 0, 4),
    'melee.crit':  series('impact', 'impactPunch_heavy_', 0, 4),
    'melee.miss':  f('rpg', 'cloth1.ogg', 'cloth2.ogg', 'cloth3.ogg', 'cloth4.ogg'),
    'melee.block': series('impact', 'impactMetal_medium_', 0, 4),

    'death.humanoid':  series('impact', 'impactSoft_heavy_', 0, 2),
    'death.beast':     series('impact', 'impactSoft_heavy_', 3, 4),
    'death.construct': series('impact', 'impactPlate_heavy_', 0, 4),

    'status.freeze.apply': series('impact', 'impactGlass_light_', 0, 4),
    'status.stun.apply':   f('impact', 'impactBell_heavy_004.ogg'),
    'status.block.apply':  series('impact', 'impactMetal_light_', 0, 4),
    'status.sunder.apply': series('impact', 'impactPlank_medium_', 0, 4),

    'levelup':        series('interface', 'confirmation_', 1, 4),
    'quest.complete': f('interface', 'bong_001.ogg', 'maximize_005.ogg', 'maximize_009.ogg'),
    'heal':           f('interface', 'pluck_001.ogg', 'pluck_002.ogg'),
    'revive':         f('interface', 'confirmation_004.ogg', 'maximize_008.ogg'),

    'loot.common':    f('rpg', 'dropLeather.ogg', 'handleSmallLeather.ogg', 'handleSmallLeather2.ogg'),
    'loot.normal':    f('rpg', 'dropLeather.ogg', 'handleSmallLeather.ogg', 'handleSmallLeather2.ogg'),
    'loot.uncommon':  series('interface', 'drop_', 1, 4),
    'loot.magic':     series('interface', 'drop_', 1, 4),
    'loot.rare':      f('interface', 'glass_001.ogg', 'glass_003.ogg', 'glass_005.ogg'),
    'loot.epic':      f('interface', 'glass_002.ogg', 'glass_004.ogg', 'glass_006.ogg'),
    'loot.legendary': f('interface', 'bong_001.ogg') + f('impact', 'impactBell_heavy_000.ogg'),

    'coin':  f('rpg', 'handleCoins.ogg', 'handleCoins2.ogg'),
    'equip': f('rpg', 'beltHandle1.ogg', 'beltHandle2.ogg', 'clothBelt.ogg', 'clothBelt2.ogg', 'metalLatch.ogg', 'metalClick.ogg'),

    'ui.click': series('interface', 'click_', 1, 5),
    'ui.hover': f('interface', 'tick_001.ogg', 'tick_002.ogg', 'tick_004.ogg'),
    'ui.tab':   series('interface', 'select_', 1, 5),
    'ui.open':  series('interface', 'open_', 1, 4),
    'ui.close': series('interface', 'close_', 1, 4),
    'ui.error': series('interface', 'error_', 1, 4),

    # Hunters vs Farmers (Bannerline, 2026-10-04): real wood, plank and metal hits where the pack has them
    'wood.chop':   f('rpg', 'chop.ogg') + series('impact', 'impactWood_heavy_', 0, 4),
    'build.place': series('impact', 'impactPlank_medium_', 0, 4),
    'trap.snap':   series('impact', 'impactMetal_light_', 0, 4) + f('rpg', 'metalLatch.ogg'),
    'travel.step': f('rpg', *['footstep0%d.ogg' % i for i in range(10)]) + series('impact', 'footstep_grass_', 0, 4),
}

# ---------------------------------------------------------------------------------------------
# retro (chiptune) patterns: one per category, tuned per id by a hash of the id.

RETRO_PATTERN = {
    'spell':     {'pattern': 'arp', 'wave': 'square', 'dur': 0.30},
    'impact':    {'pattern': 'hit', 'wave': 'noise',  'dur': 0.22},
    'status':    {'pattern': 'blip', 'wave': 'square', 'dur': 0.22},
    'melee':     {'pattern': 'hit', 'wave': 'noise',  'dur': 0.16},
    'death':     {'pattern': 'fall', 'wave': 'square', 'dur': 0.5},
    'sting':     {'pattern': 'fanfare', 'wave': 'square', 'dur': 0.7},
    'loot':      {'pattern': 'rise', 'wave': 'triangle', 'dur': 0.3},
    'ui':        {'pattern': 'blip', 'wave': 'square', 'dur': 0.08},
    'ambience':  {'pattern': 'hum', 'wave': 'triangle', 'dur': 1.2},
    'world':     {'pattern': 'blip', 'wave': 'noise', 'dur': 0.12},
}


# ---------------------------------------------------------------------------------------------
# recordings: sfx/data/recordings/*.json map an id to real CC0 recordings under sfx/assets/ (mostly
# fs/ = freesound.org, each file with a .json credit beside it). They win over the Kenney table.
RECORDINGS = {}
_RDIR = os.path.join(HERE, '..', 'data', 'recordings')
if os.path.isdir(_RDIR):
    for _name in sorted(os.listdir(_RDIR)):
        if _name.endswith('.json'):
            RECORDINGS.update(json.load(open(os.path.join(_RDIR, _name))))


def entry(sid, category, label, synth_dur, layers, loop=False, trim=0.0, retro_over=None):
    e = {'id': sid, 'category': category, 'label': label, 'loop': loop, 'trim': trim,
         'synth': {'dur': round(synth_dur, 3), 'jitter': 0.06, 'layers': layers}}
    if sid in RECORDINGS:
        e['library'] = {'files': RECORDINGS[sid]['files'], 'pitch': [1, 1] if loop else [0.95, 1.05]}
    elif sid in LIBRARY:
        e['library'] = {'files': LIBRARY[sid], 'pitch': [0.94, 1.06]}
    r = dict(RETRO_PATTERN.get(category, RETRO_PATTERN['ui']))
    if retro_over:
        r.update(retro_over)
    r['loop'] = loop
    e['retro'] = r
    return e


def build():
    out = []
    labels = {'launch': 'launch', 'travel': 'in flight', 'impact': 'impact'}
    for el in ELEMENTS:
        R = element_recipes(el)
        for phase in ('launch', 'travel', 'impact'):
            dur, layers = R[phase]
            cat = 'impact' if phase == 'impact' else 'spell'
            out.append(entry('spell.%s.%s' % (el, phase), cat,
                             '%s %s' % (el.capitalize(), labels[phase]),
                             dur, layers))  # 'travel' is a one-shot whoosh: a loop nobody stopped hung on forever
    for st in STATUSES:
        el, layers = STATUS_RECIPE[st]
        dur = max(l.get('dur', 0.3) + l.get('delay', 0) for l in layers)
        out.append(entry('status.%s.apply' % st, 'status', '%s applied' % st.capitalize(), dur, layers))
        tick = status_tick(layers)
        out.append(entry('status.%s.tick' % st, 'status', '%s tick' % st.capitalize(),
                         tick.get('dur', 0.2), [tick], trim=-3.0))

    out.append(entry('cast.start', 'spell', 'Cast start', 0.55, [
        fm(0.50, 220, 660, ratio=2.5, index=300, index1=80, gain=0.55),
        noise(0.45, 600, 3400, 1.6, gain=0.4, a=0.12, curve='lin'),
        chord(0.45, [440, 554.37], 'sine', gain=0.25, stagger=0.04, delay=0.05)]))
    out.append(entry('heal', 'sting', 'Heal', 0.90, [
        chord(0.85, [523.25, 659.25, 783.99], 'sine', gain=0.55, stagger=0.06, a=0.02),
        noise(0.50, 2400, 5200, 1.2, ftype='highpass', gain=0.28, a=0.1, curve='lin'),
        pluck(0.60, 880, 0.6, gain=0.3, delay=0.05)]))
    out.append(entry('revive', 'sting', 'Revive', 1.40, [
        chord(1.30, [261.63, 392, 523.25, 783.99], 'sine', gain=0.6, stagger=0.10, a=0.03),
        noise(0.90, 1200, 5600, 1.0, ftype='highpass', gain=0.3, a=0.35, curve='lin'),
        tone(0.70, 65.41, 130.81, 'triangle', gain=0.35)]))

    out.append(entry('melee.swing', 'melee', 'Melee swing', 0.26, [
        noise(0.22, 600, 2800, 1.0, gain=0.7, a=0.03, curve='lin'),
        noise(0.20, 2800, 500, 1.2, gain=0.4, delay=0.05)]))
    out.append(entry('melee.hit', 'melee', 'Melee hit', 0.40, [
        noise(0.14, 2400, 500, 0.8, gain=0.95),
        tone(0.26, 160, 55, 'sine', gain=0.85),
        noise(0.28, 800, 220, 1.4, color='brown', gain=0.5, delay=0.01)]))
    out.append(entry('melee.crit', 'melee', 'Melee crit', 0.60, [
        noise(0.18, 3600, 500, 0.7, gain=1.0),
        tone(0.40, 190, 44, 'sine', gain=1.0),
        noise(0.45, 1100, 180, 1.1, color='brown', gain=0.6, delay=0.02),
        grain(0.40, 8, 800, 3200, 0.006, 0.02, gain=0.35, delay=0.02)], trim=1.0))
    out.append(entry('melee.miss', 'melee', 'Melee miss', 0.30, [
        noise(0.26, 400, 1800, 0.8, gain=0.55, a=0.06, curve='lin')], trim=-2.0))
    out.append(entry('melee.block', 'melee', 'Block', 0.55, [
        noise(0.16, 3800, 1000, 1.8, gain=0.85),
        tone(0.45, 1760, 1400, 'sine', gain=0.35, delay=0.01),
        tone(0.30, 230, 120, 'triangle', gain=0.55)]))

    out.append(entry('death.humanoid', 'death', 'Death (humanoid)', 0.90, [
        noise(0.55, 900, 180, 0.8, ftype='lowpass', color='pink', gain=0.8),
        tone(0.70, 180, 52, 'sawtooth', gain=0.5),
        noise(0.35, 500, 160, 1.2, color='brown', gain=0.45, delay=0.35)]))
    out.append(entry('death.beast', 'death', 'Death (beast)', 1.00, [
        fm(0.80, 150, 62, ratio=1.51, index=420, index1=40, gain=0.7),
        noise(0.70, 1400, 260, 0.9, ftype='lowpass', color='brown', gain=0.65),
        tone(0.50, 240, 90, 'sawtooth', gain=0.35, delay=0.10, vib=(7, 0.08))]))
    out.append(entry('death.construct', 'death', 'Death (construct)', 1.10, [
        noise(0.30, 3200, 700, 1.4, gain=0.85),
        grain(0.95, 20, 300, 2600, 0.01, 0.06, gain=0.6, delay=0.05),
        tone(0.45, 110, 40, 'sine', gain=0.6)]))

    out.append(entry('levelup', 'sting', 'Level up', 1.20, [
        chord(1.10, [523.25, 659.25, 783.99, 1046.5], 'triangle', gain=0.6, stagger=0.09, a=0.01),
        noise(0.50, 2000, 6000, 1.0, ftype='highpass', gain=0.3, a=0.2, curve='lin')]))
    # 2026-11-28 (Oathwild #171): a low bell toll, not a rising major jingle — the fanfares were banned as cartoony
    out.append(entry('quest.complete', 'sting', 'Quest complete', 2.20, [
        tone(2.10, 130.81, 130.81, 'sine', gain=0.6, a=0.004, vib=(3, 0.002)),
        tone(1.60, 261.63, 261.63, 'sine', gain=0.3, a=0.004),
        tone(1.10, 327.0, 327.0, 'sine', gain=0.18, a=0.004),
        noise(0.06, 2400, 900, 1.2, gain=0.25, a=0.001)], retro_over={'pattern': 'hum', 'wave': 'triangle', 'dur': 1.4}))
    out.append(entry('night.ambush', 'sting', 'Night ambush', 1.30, [
        tone(1.10, 110, 55, 'sawtooth', gain=0.7, vib=(5.5, 0.04)),
        noise(1.00, 1800, 200, 0.7, ftype='lowpass', color='brown', gain=0.6, a=0.25, curve='lin'),
        tone(0.80, 165, 82, 'triangle', gain=0.35, delay=0.15)], trim=1.0))

    for r in RARITIES:
        bright = {'common': 0, 'normal': 0, 'uncommon': 1, 'magic': 1, 'rare': 2, 'epic': 3, 'legendary': 4}[r]
        base = 440 * (2 ** (bright / 12.0))
        layers = [chord(0.45 + bright * 0.12, [base, base * 1.5, base * 2][:1 + min(2, bright)], 'sine',
                        gain=0.5, stagger=0.04),
                  noise(0.28, 1800 + bright * 900, 4200 + bright * 1200, 1.2, ftype='highpass', gain=0.3)]
        if bright >= 3:
            layers.append(tone(0.7, base / 4, base / 4, 'triangle', gain=0.3, delay=0.06))
        out.append(entry('loot.%s' % r, 'loot', 'Loot: %s' % r, 0.5 + bright * 0.15, layers))

    out.append(entry('coin', 'loot', 'Coins', 0.50, [
        grain(0.45, 9, 2400, 6400, 0.006, 0.022, gain=0.6, spread=1.0),
        noise(0.20, 3800, 2200, 3.0, gain=0.35)], trim=-2.0))
    out.append(entry('equip', 'world', 'Equip', 0.45, [
        noise(0.18, 2600, 900, 1.6, gain=0.6),
        noise(0.30, 700, 260, 1.2, color='brown', gain=0.5, delay=0.05),
        tone(0.22, 320, 180, 'triangle', gain=0.3, delay=0.04)]))

    out.append(entry('ui.click', 'ui', 'UI click', 0.10, [
        noise(0.05, 2600, 1400, 3.0, gain=0.7),
        tone(0.08, 900, 620, 'triangle', gain=0.35)]))
    out.append(entry('ui.hover', 'ui', 'UI hover', 0.07, [
        tone(0.05, 1400, 1600, 'sine', gain=0.3),
        noise(0.04, 4200, 3400, 4.0, gain=0.2)], trim=-6.0))
    out.append(entry('ui.tab', 'ui', 'UI tab', 0.14, [
        tone(0.11, 620, 880, 'triangle', gain=0.4),
        noise(0.06, 2200, 3000, 2.5, gain=0.25)]))
    out.append(entry('ui.open', 'ui', 'UI open', 0.26, [
        tone(0.22, 330, 740, 'triangle', gain=0.4),
        noise(0.18, 900, 3000, 1.4, gain=0.3, a=0.05, curve='lin')]))
    out.append(entry('ui.close', 'ui', 'UI close', 0.26, [
        tone(0.22, 740, 300, 'triangle', gain=0.4),
        noise(0.18, 3000, 800, 1.4, gain=0.3)]))
    out.append(entry('ui.error', 'ui', 'UI error', 0.32, [
        tone(0.14, 220, 220, 'square', gain=0.4),
        tone(0.16, 165, 150, 'square', gain=0.4, delay=0.13)]))

    out.append(entry('travel.step', 'world', 'Travel step', 0.28, [
        noise(0.12, 1200, 300, 1.0, color='brown', gain=0.7),
        noise(0.22, 400, 160, 1.4, ftype='lowpass', gain=0.4, delay=0.01),
        grain(0.20, 5, 600, 2400, 0.006, 0.02, gain=0.3, noisy=True)], trim=-3.0))
    # 2026-09-24: footsteps on grass and earth — "too loud and do not sound like running on
    # grass/dirt". Synth only (no recorded sample, so every method makes the same soft thing):
    # a low, short, muffled thud and the faintest brush of grass, trimmed well under the old step.
    out.append(entry('travel.step.soft', 'world', 'Travel step (grass / earth)', 0.20, [
        noise(0.09, 260, 110, 0.8, ftype='lowpass', color='brown', gain=0.75, a=0.006),
        noise(0.12, 2600, 3400, 0.9, ftype='highpass', color='pink', gain=0.07, a=0.02, delay=0.01),
        tone(0.06, 70, 52, 'sine', gain=0.18)], trim=-9.0))
    out.append(entry('camp.fire', 'ambience', 'Campfire (loop)', 2.40, [
        drone(2.40, 260, 900, 0.9, 'brown', gain=0.55, lfo=0.7, depth=0.5),
        grain(2.40, 26, 900, 4200, 0.004, 0.02, gain=0.35, noisy=True),
        drone(2.40, 60, 150, 1.2, 'brown', gain=0.3, lfo=0.31, depth=0.4)], loop=True))

    AMB = {
        'forest':   [drone(3.0, 300, 1400, 0.8, 'pink', gain=0.5, lfo=0.18, depth=0.55),
                     grain(3.0, 12, 1800, 5200, 0.02, 0.12, gain=0.22, spread=1.0),
                     drone(3.0, 80, 240, 1.0, 'brown', gain=0.25, lfo=0.09, depth=0.4)],
        'cave':     [drone(3.0, 90, 380, 1.1, 'brown', gain=0.6, lfo=0.07, depth=0.5),
                     grain(3.0, 7, 400, 1600, 0.03, 0.14, gain=0.25, sweep=0.5),
                     drone(3.0, 900, 1800, 3.0, 'pink', gain=0.15, lfo=0.21, depth=0.6)],
        'town':     [drone(3.0, 200, 900, 0.7, 'pink', gain=0.45, lfo=0.26, depth=0.5),
                     grain(3.0, 16, 300, 1200, 0.05, 0.2, gain=0.28, sweep=1.3),
                     drone(3.0, 1200, 2600, 2.0, 'white', gain=0.12, lfo=0.4, depth=0.5)],
        'marsh':    [drone(3.0, 140, 560, 1.0, 'brown', gain=0.5, lfo=0.12, depth=0.5),
                     grain(3.0, 14, 200, 900, 0.03, 0.16, gain=0.3, sweep=2.0),
                     drone(3.0, 2200, 4200, 2.4, 'white', gain=0.12, lfo=0.33, depth=0.6)],
        'mountain': [drone(3.0, 400, 2400, 0.6, 'white', gain=0.55, lfo=0.15, depth=0.7),
                     drone(3.0, 70, 200, 0.9, 'brown', gain=0.3, lfo=0.06, depth=0.5)],
        'void':     [drone(3.0, 60, 260, 1.4, 'brown', gain=0.55, lfo=0.04, depth=0.5),
                     drone(3.0, 700, 1500, 4.0, 'pink', gain=0.25, lfo=0.11, depth=0.8),
                     drone(3.0, 2400, 5200, 6.0, 'white', gain=0.12, lfo=0.23, depth=0.9)],
        'fire':     [drone(3.0, 240, 1100, 0.9, 'brown', gain=0.55, lfo=0.55, depth=0.55),
                     grain(3.0, 30, 800, 4600, 0.004, 0.02, gain=0.32, noisy=True),
                     drone(3.0, 55, 140, 1.1, 'brown', gain=0.3, lfo=0.19, depth=0.4)],
        'wind':     [drone(3.0, 300, 1800, 0.6, 'pink', gain=0.55, lfo=0.13, depth=0.7),
                     drone(3.0, 90, 260, 1.0, 'brown', gain=0.25, lfo=0.05, depth=0.5)],
    }
    for k, layers in AMB.items():
        out.append(entry('ambience.%s' % k, 'ambience', 'Ambience: %s' % k, 3.0, layers, loop=True))

    out.extend(world_sounds())
    return out


# ---------------------------------------------------------------------------------------------
# 2026-09-26, ADD-ONLY: world sounds for Lanternfall (prototypes/lanternfall, docs/10 §10.4): rain beds,
# water, steam, fire, ice, stone, levers and doors, ropes, lamps and bells, pickups. Generic enough for
# any game; nothing above this line changed. Tide's spell.water.* is NOT here: the node test allows only
# the elements spellfx.js draws, so Lanternfall registers those recipes itself (its data/sfx-map.json).

def world_sounds():
    W = []
    # rain: two beds the score crossfades by density. Light = a fine high hiss with sparse drops;
    # heavy = a broad roar, denser drops, a low rumble under it.
    W.append(entry('ambience.rain.light', 'ambience', 'Rain (light, loop)', 3.0, [
        drone(3.0, 3200, 7200, 0.7, 'pink', gain=0.45, lfo=0.21, depth=0.35, ftype='highpass'),
        grain(3.0, 40, 2400, 7000, 0.002, 0.008, gain=0.3, noisy=True),
        drone(3.0, 500, 1400, 0.8, 'pink', gain=0.18, lfo=0.09, depth=0.4)], loop=True))
    W.append(entry('ambience.rain.heavy', 'ambience', 'Rain (heavy, loop)', 3.0, [
        drone(3.0, 900, 6000, 0.5, 'white', gain=0.5, lfo=0.17, depth=0.45),
        grain(3.0, 90, 1600, 6500, 0.002, 0.01, gain=0.35, noisy=True),
        drone(3.0, 60, 220, 1.0, 'brown', gain=0.35, lfo=0.07, depth=0.5)], loop=True))
    W.append(entry('rain.tick.metal', 'world', 'Rain on metal', 0.30, [
        tone(0.20, 2600, 2500, 'sine', gain=0.35, a=0.001),
        tone(0.24, 3900, 3800, 'sine', gain=0.2, a=0.001, delay=0.01),
        noise(0.05, 6000, 5000, 3.0, gain=0.3)], trim=-4.0))
    # water
    W.append(entry('water.splash.small', 'world', 'Splash (small)', 0.45, [
        noise(0.30, 2600, 700, 0.9, gain=0.8, a=0.004),
        grain(0.40, 10, 700, 2600, 0.01, 0.04, gain=0.35, sweep=0.6, delay=0.04),
        tone(0.12, 420, 180, 'sine', gain=0.25)]))
    W.append(entry('water.splash.big', 'impact', 'Splash (big)', 0.95, [
        noise(0.70, 1800, 300, 0.7, color='pink', gain=0.9, a=0.006),
        noise(0.25, 5200, 1500, 1.2, gain=0.45),
        grain(0.85, 22, 400, 2200, 0.012, 0.05, gain=0.4, sweep=0.5, delay=0.06),
        tone(0.30, 110, 45, 'sine', gain=0.55)]))
    W.append(entry('water.pour', 'world', 'Water pouring', 1.60, [
        noise(1.55, 900, 1300, 0.8, color='pink', gain=0.7, a=0.15, curve='lin'),
        grain(1.55, 30, 500, 1800, 0.01, 0.04, gain=0.3, sweep=1.2)]))
    W.append(entry('water.drain', 'world', 'Water draining', 1.80, [
        noise(1.75, 1400, 260, 1.2, color='pink', gain=0.7, a=0.2, curve='lin'),
        grain(1.75, 18, 180, 700, 0.03, 0.09, gain=0.45, sweep=0.4),
        tone(1.40, 220, 70, 'sine', gain=0.25, vib=(6, 0.08))]))
    W.append(entry('steam.hiss', 'world', 'Steam hiss', 1.10, [
        noise(1.05, 4200, 2600, 0.8, ftype='highpass', gain=0.8, a=0.03),
        noise(0.80, 1800, 900, 1.4, gain=0.25, delay=0.05)]))
    # fire
    W.append(entry('fire.whoosh', 'world', 'Fire whoosh', 0.70, [
        noise(0.65, 250, 1400, 0.7, ftype='lowpass', color='brown', gain=0.9, a=0.08, curve='lin'),
        tone(0.40, 70, 110, 'sine', gain=0.3),
        grain(0.55, 8, 500, 1600, 0.01, 0.03, gain=0.2, delay=0.1)]))
    W.append(entry('fire.crackle', 'ambience', 'Fire crackle (loop)', 2.40, [
        grain(2.40, 34, 900, 4800, 0.003, 0.016, gain=0.4, noisy=True),
        drone(2.40, 180, 700, 0.9, 'brown', gain=0.4, lfo=0.9, depth=0.5)], loop=True))
    # ice
    W.append(entry('ice.form', 'world', 'Ice forming', 0.80, [
        grain(0.75, 22, 2400, 7200, 0.004, 0.015, gain=0.45, sweep=1.6),
        noise(0.60, 5200, 2600, 2.0, gain=0.35, a=0.1, curve='lin'),
        tone(0.50, 1760, 2349, 'sine', gain=0.18)]))
    W.append(entry('ice.crack', 'impact', 'Ice cracking', 0.60, [
        noise(0.08, 5000, 2200, 0.6, gain=1.0, a=0.001),
        grain(0.50, 14, 1600, 6000, 0.003, 0.012, gain=0.5, delay=0.02),
        tone(0.25, 180, 80, 'sine', gain=0.45)]))
    # stone and falling pieces
    W.append(entry('stone.crumble', 'world', 'Stone crumbling', 1.20, [
        grain(1.15, 26, 180, 1400, 0.01, 0.05, gain=0.6, noisy=True, sweep=0.6),
        noise(1.00, 700, 180, 0.9, ftype='lowpass', color='brown', gain=0.55, a=0.05)]))
    for size, dur, f0, g in (('small', 0.45, 900, 0.8), ('medium', 0.75, 600, 0.9), ('large', 1.20, 380, 1.0)):
        W.append(entry('fragment.crash.%s' % size, 'impact', 'Fragment crash (%s)' % size, dur, [
            noise(dur * 0.8, f0 * 3, f0 / 3, 0.8, color='brown', gain=g),
            tone(dur * 0.5, f0 / 5, f0 / 14, 'sine', gain=0.8),
            grain(dur * 0.9, int(8 + dur * 16), 250, 2200, 0.01, 0.05, gain=0.45, noisy=True, delay=0.03)]))
    # machines
    W.append(entry('lever.pull', 'world', 'Lever pull', 0.55, [
        noise(0.30, 1800, 700, 1.8, gain=0.6),
        tone(0.12, 900, 700, 'triangle', gain=0.35, delay=0.30),
        noise(0.12, 3000, 1200, 2.0, gain=0.5, delay=0.32)]))
    W.append(entry('door.grind', 'world', 'Door grinding', 1.60, [
        noise(1.55, 300, 520, 2.5, color='brown', gain=0.8, a=0.1, curve='lin'),
        fm(1.50, 70, 62, ratio=1.41, index=160, index1=60, gain=0.35),
        grain(1.50, 16, 200, 900, 0.02, 0.07, gain=0.35, noisy=True)]))
    W.append(entry('sluice.open', 'world', 'Sluice opening', 2.00, [
        noise(0.40, 1500, 600, 1.6, gain=0.6),
        noise(1.60, 400, 1500, 0.7, color='pink', gain=0.8, a=0.5, curve='lin', delay=0.35),
        tone(1.20, 55, 48, 'sine', gain=0.35, delay=0.3)]))
    W.append(entry('rope.creak', 'world', 'Rope creak', 0.70, [
        fm(0.60, 240, 180, ratio=2.01, index=120, index1=30, gain=0.4),
        noise(0.55, 1200, 800, 4.0, gain=0.3, a=0.1, curve='lin')], trim=-3.0))
    W.append(entry('grapple.fire', 'world', 'Grapple fire', 0.50, [
        noise(0.08, 3000, 1400, 1.0, gain=0.9, a=0.001),
        noise(0.40, 1800, 5200, 1.2, gain=0.45, a=0.02, delay=0.04),
        grain(0.40, 12, 2400, 5200, 0.004, 0.01, gain=0.3, delay=0.05)]))
    # lamps and bells
    W.append(entry('lamp.relight', 'sting', 'Great Lamp relit', 2.60, [
        noise(0.70, 200, 1800, 0.7, ftype='lowpass', color='brown', gain=0.8, a=0.15, curve='lin'),
        chord(2.40, [146.83, 220, 293.66, 440], 'sine', gain=0.55, stagger=0.18, a=0.05, delay=0.3),
        noise(1.60, 3000, 7000, 1.0, ftype='highpass', gain=0.2, a=0.6, curve='lin', delay=0.4)]))
    W.append(entry('lamp.post', 'sting', 'Lamp-post lit', 1.20, [
        noise(0.35, 300, 1300, 0.8, ftype='lowpass', color='brown', gain=0.7, a=0.04),
        chord(1.00, [293.66, 440], 'sine', gain=0.45, stagger=0.08, delay=0.15)]))
    W.append(entry('lantern.out', 'world', 'Lantern goes out', 0.60, [
        noise(0.45, 1400, 180, 0.8, ftype='lowpass', color='pink', gain=0.7, a=0.01),
        tone(0.40, 330, 110, 'sine', gain=0.3)]))
    W.append(entry('bell.toll', 'sting', 'Bell toll', 4.00, [
        tone(3.90, 110, 110, 'sine', gain=0.7, a=0.004),
        tone(3.20, 303.6, 303.6, 'sine', gain=0.4, a=0.004),
        tone(2.40, 594, 594, 'sine', gain=0.25, a=0.004),
        tone(1.60, 924, 924, 'sine', gain=0.15, a=0.003),
        noise(0.06, 2200, 900, 1.2, gain=0.5)]))
    W.append(entry('gutter.burst', 'impact', 'Wick guttering burst', 0.70, [
        noise(0.50, 2200, 300, 0.7, color='brown', gain=0.9, a=0.002),
        tone(0.35, 140, 50, 'sine', gain=0.7),
        grain(0.55, 16, 800, 3600, 0.005, 0.02, gain=0.4, noisy=True, delay=0.02)]))
    W.append(entry('rekindle', 'sting', 'Rekindle', 1.40, [
        tone(1.20, 180, 540, 'sine', gain=0.4, a=0.3, curve='lin'),
        noise(1.10, 400, 2600, 1.0, gain=0.35, a=0.4, curve='lin'),
        chord(0.70, [587.33, 880], 'sine', gain=0.3, delay=0.65)]))
    # pickups
    W.append(entry('oil.pickup', 'loot', 'Oil pickup', 0.45, [
        tone(0.20, 520, 780, 'sine', gain=0.45, a=0.005),
        grain(0.35, 6, 600, 1400, 0.02, 0.05, gain=0.35, delay=0.05),
        noise(0.20, 900, 500, 1.6, color='pink', gain=0.25)], trim=-2.0))
    W.append(entry('pearl.pickup', 'loot', 'Pearl pickup', 0.60, [
        chord(0.55, [1318.5, 1975.5], 'sine', gain=0.45, stagger=0.06),
        tone(0.20, 2637, 2637, 'sine', gain=0.15, delay=0.1)], trim=-2.0))
    # ---- Hunters vs Farmers (Bannerline, docs/hvf-PLAN.md §14) -----------------------------------
    # Farm animals are the mode's main tell: each call has to be recognisable through the trees and
    # quiet enough to repeat every few seconds without wearing on the ear. No sawtooth anywhere
    # (2026-09-24 rule: it reads as grinding metal); voices are triangle/sine with vibrato + a formant band.
    W.append(entry('animal.sheep.bleat', 'world', 'Sheep bleat', 0.85, [
        tone(0.75, 470, 380, 'triangle', gain=0.55, a=0.05, vib=(7.5, 0.06)),
        tone(0.70, 940, 760, 'sine', gain=0.18, a=0.06, vib=(7.5, 0.06)),
        noise(0.70, 1100, 900, 3.0, color='pink', gain=0.25, a=0.06)]))
    W.append(entry('animal.hen.cluck', 'world', 'Hen cluck', 0.55, [
        fm(0.07, 620, 480, ratio=1.5, index=420, gain=0.5, a=0.004),
        fm(0.07, 640, 470, ratio=1.5, index=420, gain=0.45, a=0.004, delay=0.12),
        fm(0.12, 700, 520, ratio=1.5, index=500, gain=0.5, a=0.004, delay=0.26),
        noise(0.05, 2200, 1600, 2.0, gain=0.25, delay=0.26)], trim=-2.0))
    W.append(entry('animal.pig.oink', 'world', 'Pig oink', 0.65, [
        fm(0.20, 150, 115, ratio=1.48, index=320, index1=120, gain=0.6, a=0.01),
        noise(0.18, 520, 380, 3.0, color='pink', gain=0.5, a=0.01),
        fm(0.22, 170, 120, ratio=1.48, index=320, index1=120, gain=0.55, a=0.01, delay=0.28),
        noise(0.20, 560, 380, 3.0, color='pink', gain=0.45, a=0.01, delay=0.28)]))
    W.append(entry('animal.cow.moo', 'world', 'Cow moo', 1.60, [
        tone(1.50, 135, 108, 'triangle', gain=0.6, a=0.18, vib=(4.2, 0.03)),
        tone(1.40, 270, 216, 'sine', gain=0.25, a=0.2, vib=(4.2, 0.03)),
        noise(1.40, 520, 420, 2.4, color='brown', gain=0.3, a=0.25, curve='lin')]))
    W.append(entry('hvf.bell', 'sting', 'Farm bell (call the flock home)', 1.60, [
        tone(1.50, 880, 880, 'sine', gain=0.5, a=0.002),
        tone(1.10, 2347, 2347, 'sine', gain=0.22, a=0.002),
        tone(0.70, 3960, 3960, 'sine', gain=0.12, a=0.002),
        tone(1.40, 880, 880, 'sine', gain=0.4, a=0.002, delay=0.28),
        noise(0.04, 4200, 2500, 1.5, gain=0.4)], trim=-2.0))
    W.append(entry('hvf.horn', 'sting', 'Hunting horn', 2.00, [
        tone(1.80, 196, 208, 'triangle', gain=0.55, a=0.12, vib=(5.0, 0.012)),
        tone(1.70, 294, 311, 'triangle', gain=0.35, a=0.15, vib=(5.0, 0.012)),
        tone(1.60, 392, 415, 'sine', gain=0.2, a=0.18),
        noise(1.60, 700, 900, 2.0, color='pink', gain=0.15, a=0.2, curve='lin')]))
    W.append(entry('hvf.hawk', 'world', 'Hawk cry', 1.10, [
        tone(0.45, 2400, 1500, 'sine', gain=0.5, a=0.02, vib=(28, 0.025)),
        tone(0.40, 2300, 1400, 'sine', gain=0.42, a=0.02, vib=(28, 0.025), delay=0.55),
        noise(0.40, 3200, 2200, 4.0, gain=0.15, a=0.02)]))
    W.append(entry('wood.chop', 'impact', 'Axe into a tree', 0.55, [
        noise(0.10, 2600, 900, 1.2, gain=0.8, a=0.001),
        tone(0.30, 190, 85, 'sine', gain=0.7),
        noise(0.40, 700, 200, 1.0, ftype='lowpass', color='brown', gain=0.5),
        grain(0.35, 8, 900, 2600, 0.006, 0.02, gain=0.3, noisy=True, delay=0.02)]))
    W.append(entry('trap.snap', 'impact', 'Snare snaps shut', 0.40, [
        noise(0.03, 5200, 2600, 1.5, gain=0.9, a=0.001),
        tone(0.20, 1800, 700, 'triangle', gain=0.4),
        noise(0.30, 1400, 500, 2.0, gain=0.35, delay=0.02)]))
    W.append(entry('ward.pull', 'world', 'Watchstone pulled up', 1.00, [
        noise(0.60, 260, 520, 2.0, color='brown', gain=0.7, a=0.05, curve='lin'),
        fm(0.70, 900, 260, ratio=3.5, index=500, index1=40, gain=0.4, delay=0.25),
        grain(0.50, 10, 300, 1200, 0.02, 0.06, gain=0.3, noisy=True)]))
    W.append(entry('build.place', 'world', 'Building placed', 0.50, [
        tone(0.20, 160, 90, 'sine', gain=0.7),
        noise(0.25, 900, 300, 1.2, color='brown', gain=0.6, a=0.002),
        noise(0.12, 2000, 1200, 1.5, gain=0.3, delay=0.12)]))
    W.append(entry('build.done', 'sting', 'Building finished', 1.00, [
        noise(0.06, 2200, 1200, 1.5, gain=0.5, a=0.001), noise(0.06, 2200, 1200, 1.5, gain=0.5, a=0.001, delay=0.16),
        tone(0.10, 260, 150, 'sine', gain=0.4), tone(0.10, 260, 150, 'sine', gain=0.4, delay=0.16),
        chord(0.70, [392, 523.25, 659.25], 'sine', gain=0.4, stagger=0.06, delay=0.3)]))
    W.append(entry('tower.shot', 'melee', 'Arrow tower shot', 0.45, [
        pluck(0.35, 196, 0.6, gain=0.6),
        noise(0.25, 2500, 5200, 1.2, ftype='highpass', gain=0.35, a=0.01, delay=0.03)], trim=-2.0))
    W.append(entry('hvf.down', 'sting', 'Farmer downed', 1.40, [
        tone(1.20, 330, 165, 'triangle', gain=0.5, a=0.02),
        tone(1.10, 392, 196, 'sine', gain=0.3, a=0.02, delay=0.08),
        tone(0.40, 90, 45, 'sine', gain=0.6),
        noise(0.30, 700, 200, 1.0, ftype='lowpass', color='brown', gain=0.4)]))
    W.append(entry('hvf.revive', 'sting', 'Farmer back on his feet', 1.20, [
        chord(1.10, [293.66, 369.99, 440, 587.33], 'sine', gain=0.5, stagger=0.09, a=0.02),
        noise(0.80, 2500, 6000, 1.0, ftype='highpass', gain=0.2, a=0.3, curve='lin')]))
    W.append(entry('hvf.turn', 'sting', 'The Turn: the hunt changes hands', 2.60, [
        tone(0.60, 70, 45, 'sine', gain=0.8), tone(0.60, 70, 45, 'sine', gain=0.7, delay=0.45),
        chord(2.00, [220, 261.63, 329.63], 'triangle', gain=0.35, stagger=0.04, delay=0.1),
        chord(1.60, [246.94, 311.13, 369.99], 'triangle', gain=0.35, stagger=0.04, delay=0.9),
        noise(2.00, 300, 1200, 0.8, color='pink', gain=0.2, a=0.6, curve='lin')]))
    # --- 2026-10-29: big set pieces for Kindlewild (and anyone else). The recordings carry these;
    # the synth recipe is only the fallback when a file fails to load.
    W.append(entry('explosion.small', 'impact', 'Small explosion', 0.70, [
        noise(0.60, 1800, 200, 0.8, ftype='lowpass', color='brown', gain=0.9, a=0.002),
        tone(0.35, 90, 40, 'sine', gain=0.7)]))
    W.append(entry('explosion.large', 'impact', 'Big explosion', 1.80, [
        noise(1.70, 1400, 90, 0.7, ftype='lowpass', color='brown', gain=1.0, a=0.003),
        tone(0.90, 60, 28, 'sine', gain=0.9),
        grain(1.20, 24, 200, 1800, 0.01, 0.05, gain=0.3, noisy=True, delay=0.1)]))
    W.append(entry('meteor.fall', 'spell', 'Falling star whistle', 1.60, [
        noise(1.50, 600, 2600, 2.0, color='pink', gain=0.6, a=1.2, d=0.3, curve='lin'),
        tone(1.50, 1400, 500, 'sine', gain=0.2, a=1.0, d=0.5)]))
    W.append(entry('thunder', 'impact', 'Thunder crack and rumble', 2.60, [
        noise(0.15, 5000, 2000, 0.7, ftype='highpass', gain=0.9, a=0.001),
        noise(2.50, 400, 60, 0.7, ftype='lowpass', color='brown', gain=0.9, a=0.05, delay=0.05)]))
    W.append(entry('tornado', 'spell', 'Whirlwind', 3.20, [
        drone(3.20, 300, 1400, 1.5, 'pink', gain=0.7, lfo=1.7, depth=0.7),
        noise(3.0, 120, 300, 0.9, ftype='lowpass', color='brown', gain=0.5, a=0.8, curve='lin')]))
    W.append(entry('quake.rumble', 'impact', 'Earthquake rumble', 2.40, [
        noise(2.30, 160, 50, 0.8, ftype='lowpass', color='brown', gain=1.0, a=0.2, curve='lin'),
        grain(2.0, 30, 150, 900, 0.01, 0.05, gain=0.3, noisy=True)]))
    W.append(entry('dragon.roar', 'death', 'Dragon roar', 2.00, [
        fm(1.80, 140, 80, ratio=1.5, index=600, index1=150, gain=0.7, a=0.08),
        noise(1.80, 900, 300, 1.0, color='brown', gain=0.6, a=0.08)]))
    W.append(entry('beast.growl', 'world', 'Monster growl', 1.00, [
        fm(0.90, 90, 70, ratio=1.3, index=300, index1=80, gain=0.7, a=0.05),
        noise(0.90, 500, 250, 1.2, color='brown', gain=0.4, a=0.05)]))
    W.append(entry('wolf.howl', 'world', 'Wolf howl', 2.20, [
        tone(2.10, 420, 560, 'sine', gain=0.6, a=0.3, vib=(5, 8))]))
    W.append(entry('arrow.shot', 'melee', 'Bow shot', 0.45, [
        pluck(0.30, 180, 0.6, gain=0.6),
        noise(0.30, 2500, 5000, 1.2, ftype='highpass', gain=0.35, a=0.01, delay=0.03)]))
    W.append(entry('magic.missile', 'spell', 'Magic dart', 0.30, [
        tone(0.25, 1800, 900, 'sine', gain=0.5), noise(0.2, 4000, 2000, 2.0, gain=0.2)]))
    W.append(entry('lava.bubble', 'world', 'Lava bubbling', 0.50, [
        tone(0.20, 120, 260, 'sine', gain=0.7), tone(0.18, 150, 300, 'sine', gain=0.5, delay=0.2)]))
    W.append(entry('crowd.cheer', 'sting', 'Crowd cheer', 2.00, [
        noise(1.90, 800, 2400, 0.8, color='pink', gain=0.6, a=0.15)]))
    # --- 2026-11-21 (Wyrmroad #100/#108): a light crate break (the axe chop was too boomy for a box), one blade
    # whirl per turn of a spinning attack, and a short grounded victory horn (the fanfares read as cartoons).
    W.append(entry('crate.break', 'world', 'Wooden crate breaks', 0.60, [
        noise(0.05, 3200, 1800, 1.4, gain=0.8, a=0.001),
        grain(0.40, 12, 1200, 3600, 0.006, 0.02, gain=0.4, noisy=True, delay=0.01),
        noise(0.30, 1400, 700, 1.2, gain=0.3, delay=0.03)]))
    W.append(entry('blade.whirl', 'melee', 'Blade whirls round', 0.60, [
        noise(0.50, 900, 3200, 2.0, gain=0.6, a=0.15, curve='lin'),
        noise(0.30, 3200, 1200, 2.0, gain=0.4, delay=0.25)]))
    W.append(entry('victory.horn', 'sting', 'Victory horn', 3.00, [
        tone(2.60, 196, 196, 'triangle', gain=0.5, a=0.2, vib=(4.5, 0.01)),
        tone(2.40, 293.66, 293.66, 'triangle', gain=0.35, a=0.3, vib=(4.5, 0.01), delay=0.15),
        tone(2.00, 392, 392, 'sine', gain=0.2, a=0.4, delay=0.3)]))
    # --- 2026-11-28 (Oathwild #171): the arena's own sounds — a war horn when a wave comes out, the gate winch,
    # the crowd (roar, groan, a murmuring bed) and a war-drum hit to end a breather. No fanfares, no jingles.
    W.append(entry('arena.horn', 'sting', 'Arena war horn', 2.80, [
        tone(2.60, 98, 98, 'sawtooth', gain=0.4, a=0.25, vib=(4, 0.012)),
        tone(2.40, 146.83, 146.83, 'triangle', gain=0.3, a=0.3, vib=(4, 0.01)),
        noise(2.40, 400, 300, 1.0, color='brown', gain=0.2, a=0.3)], retro_over={'pattern': 'hum', 'wave': 'triangle', 'dur': 1.6}))
    W.append(entry('arena.gate', 'world', 'Arena gate rises', 2.40, [
        grain(2.30, 60, 600, 2400, 0.01, 0.03, gain=0.4, noisy=True),
        drone(2.30, 80, 240, 1.0, 'brown', gain=0.4, lfo=2.0, depth=0.5),
        noise(0.30, 300, 120, 1.0, color='brown', gain=0.6, a=0.002, delay=2.0)], retro_over={'pattern': 'hit', 'wave': 'noise', 'dur': 0.9}))
    W.append(entry('crowd.roar', 'sting', 'Arena crowd roars', 3.00, [
        noise(2.90, 700, 2200, 0.7, color='pink', gain=0.7, a=0.25),
        noise(2.90, 200, 600, 0.8, color='brown', gain=0.4, a=0.3)], retro_over={'pattern': 'hit', 'wave': 'noise', 'dur': 1.2}))
    W.append(entry('crowd.groan', 'sting', 'Crowd groans', 2.00, [
        noise(1.90, 900, 400, 1.0, color='pink', gain=0.6, a=0.15, curve='lin')], retro_over={'pattern': 'fall', 'wave': 'triangle', 'dur': 0.9}))
    W.append(entry('arena.drum', 'sting', 'War drum', 1.00, [
        tone(0.90, 90, 45, 'sine', gain=0.9, a=0.002),
        noise(0.20, 400, 120, 1.0, color='brown', gain=0.5, a=0.001)], retro_over={'pattern': 'hit', 'wave': 'noise', 'dur': 0.35}))
    W.append(entry('ambience.arena', 'ambience', 'Ambience: arena crowd', 3.0, [
        drone(3.0, 300, 1400, 0.7, 'pink', gain=0.4, lfo=0.11, depth=0.4),
        drone(3.0, 100, 300, 0.9, 'brown', gain=0.25, lfo=0.05, depth=0.3)], loop=True))
    W.append(entry('ambience.night', 'ambience', 'Ambience: night', 3.0, [
        grain(3.0, 40, 4200, 5200, 0.01, 0.03, gain=0.2), drone(3.0, 200, 600, 0.8, 'pink', gain=0.1)], loop=True))
    W.append(entry('ambience.storm', 'ambience', 'Ambience: storm', 3.0, [
        drone(3.0, 500, 1800, 0.8, 'pink', gain=0.4, lfo=0.2, depth=0.5),
        drone(3.0, 60, 200, 1.0, 'brown', gain=0.4, lfo=0.07, depth=0.5)], loop=True))
    # --- 2026-12-05 (Fellhost F1.4 / F1.5, Oathwild repeat report: the wand played a bow sound): where an arrow
    # lands (earth, a body, mail or plate), a wand's magic bolt that is clearly NOT a bow, a victory fanfare that
    # sounds like winning (victory.horn reads as a defeat) and a low horn for a lost battle. Added on Windows with
    # no Python: tools/freesound.mjs fetched the takes and the same entries were written into catalog.json by hand
    # (byte-for-byte what this function makes) — a future run of this script reproduces them.
    W.append(entry('arrow.hit.ground', 'melee', 'Arrow thuds into earth', 0.35, [
        noise(0.25, 900, 200, 0.9, ftype='lowpass', color='brown', gain=0.9, a=0.001),
        tone(0.18, 140, 70, 'sine', gain=0.5)]))
    W.append(entry('arrow.hit.flesh', 'melee', 'Arrow hits a body', 0.30, [
        noise(0.18, 1400, 500, 1.0, color='pink', gain=0.8, a=0.001),
        tone(0.12, 180, 90, 'sine', gain=0.5)]))
    W.append(entry('arrow.hit.armor', 'melee', 'Arrow glances off armour', 0.35, [
        noise(0.04, 4000, 2500, 1.5, gain=0.7, a=0.001),
        tone(0.30, 2300, 2200, 'triangle', gain=0.25, a=0.001),
        tone(0.25, 3400, 3300, 'sine', gain=0.15, a=0.001)]))
    W.append(entry('wand.bolt', 'spell', 'Wand bolt (magic)', 0.50, [
        tone(0.45, 600, 1800, 'sine', gain=0.4, a=0.01),
        grain(0.45, 14, 2500, 6000, 0.01, 0.03, gain=0.3),
        noise(0.35, 1500, 4000, 2.0, gain=0.2, a=0.02)]))
    W.append(entry('victory.fanfare', 'sting', 'Victory fanfare', 2.60, [
        tone(0.30, 233.08, 233.08, 'sawtooth', gain=0.3, a=0.02),
        tone(1.10, 311.13, 311.13, 'sawtooth', gain=0.35, a=0.03, delay=0.3),
        chord(1.30, [311.13, 392, 466.16], 'triangle', gain=0.3, stagger=0.0, delay=1.3, a=0.03)],
        retro_over={'pattern': 'rise', 'wave': 'square', 'dur': 0.9}))
    W.append(entry('defeat.horn', 'sting', 'Defeat horn (low, sad)', 3.00, [
        tone(2.60, 196, 174.61, 'triangle', gain=0.5, a=0.2, vib=(4.5, 0.01)),
        tone(2.40, 130.81, 116.54, 'triangle', gain=0.35, a=0.3, delay=0.15)],
        retro_over={'pattern': 'fall', 'wave': 'triangle', 'dur': 1.2}))
    return W


def main():
    sounds = build()
    doc = {
        'version': 1,
        'generatedBy': 'sfx/tools/build-catalog.py',
        'note': 'Logical sound ids a game asks for. Categories drive the loudness target; see sfx/README.md.',
        'categories': {
            # target = K-weighted loudness the normalizer aims each clip at, in LUFS-ish dBFS.
            'spell':    {'target': -19, 'bus': 'sfx', 'label': 'Spells (cast / flight)'},
            'impact':   {'target': -16, 'bus': 'sfx', 'label': 'Spell impacts'},
            'melee':    {'target': -17, 'bus': 'sfx', 'label': 'Melee'},
            'status':   {'target': -22, 'bus': 'sfx', 'label': 'Status effects'},
            'death':    {'target': -17, 'bus': 'sfx', 'label': 'Deaths'},
            'sting':    {'target': -18, 'bus': 'sfx', 'label': 'Stings (heal, level up, quest)'},
            'loot':     {'target': -19, 'bus': 'sfx', 'label': 'Loot and coins'},
            'world':    {'target': -21, 'bus': 'sfx', 'label': 'World (steps, equip)'},
            'ui':       {'target': -26, 'bus': 'ui',  'label': 'Interface'},
            # ambience sits 10 dB under everything else: a bed plays for a whole act (sfx/js/loudness.js owns this table)
            'ambience': {'target': -40, 'bus': 'ambience', 'label': 'Ambience loops'},
        },
        'peakCeilingDb': -1.0,
        'elements': ELEMENTS,
        'statuses': STATUSES,
        'rarities': RARITIES,
        'ambiences': AMBIENCES,
        'sounds': sounds,
    }
    with open(OUT, 'w') as fh:
        json.dump(doc, fh, indent=1)
    print('wrote %s with %d sounds (%d with library samples)' %
          (os.path.relpath(OUT), len(sounds), sum(1 for s in sounds if 'library' in s)))


if __name__ == '__main__':
    main()
