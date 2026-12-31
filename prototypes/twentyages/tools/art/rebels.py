"""The rebel line: fighters, casters, hunters, riders, giants and their guns. Ragged cloth, bone and dark iron, with the player's colour on scarves and shields."""
import math
from kitmath import V, norm, rx, ry, rz
import rigs
from kit import Model, circle
from gear import *
import people as P, creatures as C, heroes as H, fortress as F, empire as E
from people import B, side, HANDR, HANDL, basic, big, bpad, tusks, BHR, BHL, skirt, pad, hood, hair, helm, belt
from heroes import robed, mantle, pole, skull, crystal_staff, longbow, crown_band
from fortress import horns, breast, pauldron, fan
from empire import variant, swapped, tinted, rider, barding, field_gun

def fighter(name, skin='l', face='face_mean', shirt='c_rag', sleeve=None, fore='l_dark', pants='c_dark', armour=None, headgear='scarf', weapon=None, off=None, pads=None, extra=None, w=1.0, rig='human', k=1.0, armk=1.05, clip='attack'):
    def make():
        m = Model(name)
        with m.at(scale=k):
            basic(m, skin, face, shirt=shirt, sleeve=sleeve or 'skin_' + skin, fore=fore, pants=pants, boots='l_dark', cuff='bone', beltt='rope', buckle='bone', w=w, armk=armk)
            with m.on(B['hips']): skirt(m, 't_hem', flare=.29, bottom=.52, w=.23)
            with m.on(B['chest']):
                if armour: m.loft([(0, -.006, .86, .236 * w, .180), (0, -.012, 1.00, .268 * w, .196), (0, -.012, 1.14, .296 * w, .212), (0, 0, 1.22, .235, .19)], armour, n=8, sq=2.7, caps=(False, False))
                m.beam((-.24, -.19, 1.20), (.20, -.215, .86), .09, .035, 't_cloth', up=(0, -1, 0)); m.loft([(0, 0, 1.19, .24, .205), (0, 0, 1.30, .175, .175)], 't_cloth', n=8, caps=(False, False))
            if pads: [pad(m, s, pads, .165, .09, 'bone', spike='bone') for s in (-1, 1)]
            with m.on(B['head']):
                if headgear == 'scarf': hair(m, 'h_brown', 'short', 'short'); m.loft([(0, 0, 1.62, .225, .218), (0, 0, 1.70, .222, .215)], 't_cloth', n=8, sq=2.3, caps=(False, False)); m.tube([(0, .20, 1.66), (.05, .32, 1.58), (.10, .36, 1.40)], [.045, .05, 0], 't_cloth', n=4)
                elif headgear == 'skullcap': m.loft([(0, -.02, 1.58, .235, .235), (0, .0, 1.72, .205, .205), (0, 0, 1.82, .08, .08), (0, 0, 1.84, 0)], 'bone', n=8, caps=(False, False)); [m.box((.07, .03, .06), 'void', (s * .09, -.235, 1.655)) for s in (-1, 1)]; horns(m, .9, 'horn', 1.68); hair(m, 'h_black', 'none', 'full')
                elif headgear == 'hood': hood(m, 'c_dark', k=1.05)
                elif headgear == 'iron': helm(m, 'irondark', 'bone', 'nasal'); horns(m, .9, 'horn', 1.62)
                elif headgear == 'mohawk': m.loft([(0, -.17, 1.68, .03, .03), (0, -.10, 1.94, .035, .09), (0, .10, 1.94, .035, .10), (0, .24, 1.62, .02, .04)], 't_plume', n=5, auto=True, up=(1, 0, 0)); hair(m, 'h_black', 'none', 'short')
            if extra: extra(m)
            if weapon: hold(m, HANDR, B['weaponR'], weapon)
            if off == 'bow': longbow(m, .74, 'bone', 'horn'); quiv(m)
            elif off == 'shield': shield(m, HANDL, B['weaponL'], ROUND(.27, 8), 't_shield', 'irondark', .05, 'bone')
            elif off: hold(m, HANDL, B['weaponL'], off)
        return m, rig, clip
    return make
def quiv(m):
    with m.on(B['back']): quiver(m, (.10, .25, 1.10), ry(24), 'l_dark', 4)

def caster(name, robe, trim, gem, face='face_l', skin='l', headgear='hood', extra=None, sleeve=None, bone=False, clip='attack', eyes=None):
    def make():
        m = Model(name); robed(m, skin, face, robe=robe, front=robe, sleeve=sleeve or robe, cuff=trim, beltt=trim, buckle=gem, hem='t_plain', bottom=.12, flare=.33, glove='bone' if bone else None, ears=not bone, nose=not bone)
        with m.on(B['hips']): m.box((.21, .035, .52), 't_hem', (0, -.258, .52), shear=(0, .08), taper=(.8, 1))
        with m.on(B['chest']): mantle(m, 't_cloth', trim, r=.355); m.ball((0, -.245, 1.13), (.055, .035, .065), gem, n=6, rows=1)
        with m.on(B['head']):
            if headgear == 'hood': hood(m, robe, k=1.05)
            elif headgear == 'hat':
                m.loft([(0, -.01, 1.65, .40, .39), (0, 0, 1.70, .22, .22), (0, .03, 1.92, .14, .14), (0, .12, 2.12, .06, .06), (0, .26, 2.14, 0, 0)], robe, n=9, caps=(True, False)); m.loft([(0, 0, 1.69, .232), (0, 0, 1.75, .220)], 't_plain', n=9, caps=(False, False)); hair(m, 'h_grey', 'short', 'full')
            elif headgear == 'horned': hood(m, robe, k=1.05); horns(m, 1.1, 'horn', 1.66)
            elif headgear == 'mask':                               # a carved mask with feathers
                m.loft([(0, -.20, 1.28, .10, .05), (0, -.225, 1.45, .19, .07), (0, -.20, 1.72, .21, .08), (0, -.16, 1.84, .10, .06)], 'bone', n=7); [m.box((.075, .03, .05), gem, (s * .085, -.30, 1.56), faces='yxXzZ') for s in (-1, 1)]; m.box((.14, .03, .05), 'void', (0, -.275, 1.38)); hair(m, 'h_black', 'long')
                for i in range(7):
                    a = math.radians(-66 + 22 * i)
                    with m.at((math.sin(a) * .16, -.08, 1.72 + math.cos(a) * .05), ry(math.degrees(a)) @ rx(-10)): m.plate([(-.03, 0), (.03, 0), (.055, .26), (0, .44), (-.055, .26)], .018, ('t_plume', 'white')[i % 2], edge='')
            elif headgear == 'crown': crown_band(m, trim, 1.62, gem, 1.08); [m.loft([(math.sin(a) * .21, -math.cos(a) * .21, 1.66, .035), (math.sin(a) * .25, -math.cos(a) * .25, 1.94, 0)], trim, n=4) for a in (i * math.pi / 4 for i in range(8))]
        if extra: extra(m)
        cape(m, 't_hem', .33, .92, z=1.25, y=.18, flare=1.4, inner='c_dark'); return m, 'human', clip
    return make
def stick(gem, tile='deadbark', top='claws'):
    def f(m):
        pole(m, .90, .60, tile, .032, 'bone')
        if top == 'skull': skull(m, (0, 0, 1.03), 1.25, gem); [m.tube([(0, s * .09, 1.10), (0, s * .22, 1.18), (0, s * .20, 1.38)], [.035, .03, 0], 'horn', n=4) for s in (-1, 1)]
        else: [m.tube([(0, 0, .86), (math.cos(a) * .15, math.sin(a) * .15, .98), (math.cos(a) * .10, math.sin(a) * .10, 1.24)], [.035, .03, 0], 'horn', n=4) for a in (0, 2.1, 4.2)]; m.ball((0, 0, 1.06), .095, gem, n=7, rows=2)
    return f
def staff(gem, tile='deadbark', top='claws', orb=None):
    def f(m):
        hold(m, HANDR, B['weaponR'], stick(gem, tile, top))
        if orb:
            with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .12)): m.loft([(0, 0, -.10, .05), (0, 0, .01, .10), (.02, 0, .20, 0)], orb, n=6)
    return f
def lich_parts(m):
    with m.on(B['head']): skull(m, (0, -.07, 1.52), 1.55, 'water')
    with m.on(B['chest']): fan(m, 6, -100, 100, .20, .40, 1.24, 1.66, .03, 'c_purple', 'c_dark', .14)
    staff('water', 'irondark', 'claws', 'water')(m)
def warlock_parts(m):
    [E.pad(m, s, 'irondark', .16, .08, 'fire', spike='horn') for s in (-1, 1)]; staff('fire', 'deadbark', 'skull', 'fire')(m)
def mage_parts(m):
    pauldron(m, -1, 'platedark', 'gold', r=.21, spikes=2, layers=2, out=.05); pauldron(m, 1, 'platedark', 'gold', r=.21, spikes=2, layers=2, out=.05); hold(m, HANDR, B['weaponR'], crystal_staff, .98, 'magic', 'irondark', 'gold', .14)
    with m.on(B['back']): [m.loft([(x, .30, z, 0), (x * 1.05, .34, z + .13, .055), (x * 1.1, .34, z + .42, 0)], 'magic', n=5) for x, z in ((-.40, 1.40), (.40, 1.40), (0, 1.78))]
    with m.on(B['weaponL']), m.at(HANDL + V(0, -.12, .12)): m.ball((0, 0, 0), .11, 'magic', n=7, rows=2)

def raider(name, fel=False):
    def make():
        m = Model(name); g = 'glowgreen' if fel else None; C.horse(m, hide='coal_hide' if fel else 'h_black', mane=g or 'h_red', sock='horn' if fel else 'h_black', bridle='irondark')
        rider(m, 'face_mean', 'skin_l' if not fel else 'skin_troll', 'l_stud', 'skin_l' if not fel else 'skin_troll', 'l_dark', 'c_dark')
        with C.riding(), m.at((0, rigs.RDY, rigs.RDZ)):
            with m.on(B['head']): helm(m, 'irondark', 'bone' if not fel else 'glowgreen', 'nasal'); horns(m, 1.05, 'horn' if not fel else 'bone', 1.62)
            for s in (-1, 1): pad(m, s, 'irondark', .165, .09, 'bone', spike='bone')
            hold(m, HANDR, B['weaponR'], axe, .95, .34, 'irondark' if not fel else 'glowgreen', 'deadbark', True); shield(m, HANDL, B['weaponL'], ROUND(.26, 7), 't_shield', 'irondark', .05, 'bone'); cape(m, 't_hem', .24, .58, flare=1.3)
        R = C.R
        with m.on(R['head']): m.loft([(0, -.92, 1.90, .045), (0, -1.12, 2.16, 0)], 'horn', n=5) if not fel else [m.tube([(s * .08, -.80, 1.90), (s * .22, -.84, 2.04), (s * .20, -.98, 2.18)], [.045, .035, 0], 'horn', n=5) for s in (-1, 1)]
        with m.on(R['body']): [m.loft([(s * .20, -.60 + .05 * i, 1.06 + .13 * i, .05), (s * .34, -.78, 1.10 + .16 * i, 0)], 'bone', n=4, auto=True) for s in (-1, 1) for i in range(2)]; m.loft([(0, -.42, 1.08, .262, .315), (0, -.60, 1.13, .205, .25)], 'irondark', n=8, auto=True, up=(0, 0, 1), sq=2.3)
        if fel: barding(m, 'platedark', 'glowgreen')
        return m, 'horse', 'attack'
    return make
def crusher():
    m = Model('rebel-crusher'); big(m, 'skin_l', 'face_mean', pants='c_dark', belly=.07, boots='irondark')
    with m.on(B['chest']): m.loft([(0, -.01, .90, .345, .325), (0, -.03, 1.20, .425, .365), (0, -.02, 1.46, .468, .325)], 'irondark', n=8, sq=2.7, caps=(False, False)); m.beam((-.36, -.33, 1.60), (.30, -.40, 1.02), .14, .05, 't_cloth', up=(0, -1, 0)); m.loft([(0, .04, 1.50, .46, .32), (0, .06, 1.66, .40, .29), (0, .04, 1.80, .20, .18)], 'f_brown', n=9, sq=2.4)
    with m.on(B['hips']): m.box((.40, .05, .50), 't_hem', (0, -.33, .70), shear=(0, .07), taper=(.85, 1)); m.box((.40, .05, .46), 't_hem', (0, .36, .72), shear=(0, -.07), taper=(.85, 1))
    with m.on(B['head']): m.loft([(0, -.28, 1.80, .258, .253), (0, -.25, 1.92, .235, .235), (0, -.22, 2.05, .09, .10), (0, -.22, 2.07, 0, 0)], 'irondark', n=8, sq=2.4, caps=(False, False)); m.loft([(0, -.22, 2.02, .04), (0, -.22, 2.22, 0)], 'bone', n=5); m.box((.05, .06, .16), 'bone', (0, -.53, 1.80)); [m.tube([(s * .20, -.22, 1.86), (s * .38, -.20, 1.92), (s * .44, -.30, 2.12)], [.07, .055, 0], 'horn', n=6) for s in (-1, 1)]; m.loft([(0, -.42, 1.50, .11, .09), (0, -.42, 1.63, .21, .115), (0, -.40, 1.68, .215, .10)], 'h_red', n=6)
    [bpad(m, s, 'irondark', .27, 'bone', 'bone') for s in (-1, 1)]
    def maul(m): m.loft([(0, 0, -.40, .035), (0, 0, .85, .035)], 'wood', n=6); m.box((.24, .46, .28), 'rock', (0, 0, .95), taper=(.95, .95)); [m.box((.26, .06, .30), 'irondark', (0, y, .95)) for y in (-.15, .15)]; [m.loft([(0, s * .22, .95, .06), (0, s * .36, .95, 0)], 'iron', n=4, auto=True) for s in (-1, 1)]
    with m.on(B['weaponR']), m.at(BHR, FWD, 1.45): maul(m)
    return m, 'brute', 'attack2'
def rebel_guardian():
    m = Model('rebel-guardian'); big(m, 'skin_d', 'face_d', pants='irondark', belly=.05, boots='platedark')
    with m.on(B['chest']): m.loft([(0, -.01, .90, .350, .33), (0, -.03, 1.20, .43, .37), (0, -.02, 1.50, .478, .33)], 'platedark', n=8, sq=2.7, caps=(False, False), front='t_plate'); m.loft([(0, -.01, .87, .36, .34), (0, -.01, .97, .375, .35)], 'bronze', n=8, sq=2.7, caps=(False, False))
    with m.on(B['hips']): m.box((.40, .05, .52), 't_hem', (0, -.33, .69), shear=(0, .07), taper=(.85, 1)); m.box((.40, .05, .48), 't_hem', (0, .36, .71), shear=(0, -.07), taper=(.85, 1))
    with m.on(B['head']): m.loft([(0, -.28, 1.56, .25, .235), (0, -.28, 1.76, .27, .265), (0, -.25, 1.94, .235, .235), (0, -.22, 2.06, .09, .10)], 'platedark', n=8, sq=2.5); m.box((.34, .05, .06), 'void', (0, -.535, 1.79)); m.box((.05, .06, .40), 'bronze', (0, -.55, 1.76)); m.loft([(0, -.40, 2.03, .04, .04), (0, -.24, 2.24, .05, .11), (0, .02, 2.18, .05, .11), (0, .12, 1.90, 0, 0)], 't_plume', n=5, auto=True, up=(1, 0, 0))
    [bpad(m, s, 't_plate', .28, 'bronze', 'iron') for s in (-1, 1)]
    for S, h in (('foreR', BHR), ('foreL', BHL)):
        with m.on(B[S]): m.loft([(h[0] * .985, h[1] + .02, h[2] + .08, .135), (h[0] * .97, h[1] + .06, h[2] + .32, .18)], 'platedark', n=7)
    with m.on(B['weaponR']), m.at(BHR + V(0, -.18, .0)): m.ball((0, 0, 0), .20, 'irondark', n=8, rows=2); [m.loft([(*(V(*d) * .17), .05), (*(V(*d) * .34), 0)], 'bone', n=4, auto=True) for d in ((1, 0, .2), (-1, 0, .2), (0, -1, 0), (.3, 0, 1), (-.4, -.3, -.9), (.5, -.5, -.6))]
    with m.on(B['back']): [m.ball((x, .46, z), .19, 'irondark', n=7, rows=2) for x, z in ((-.22, 1.28), (.22, 1.28), (0, 1.62))]; m.box((.80, .10, .10), 'l_dark', (0, .30, 1.46))
    return m, 'brute', 'throw'
def chaos_soldier():
    m = Model('rebel-chaos-soldier')
    with m.at(scale=2.1 / 1.8):
        basic(m, 'dead', 'face_mean', shirt='platedark', sleeve='irondark', fore='platedark', pants='c_red', boots='platedark', glove='irondark', cuff='redmetal', knee='bone', w=1.12, armk=1.2, beltt='redmetal', buckle='bone')
        with m.on(B['chest']): breast(m, 'platedark', 'redmetal', core='fire')
        with m.on(B['hips']): skirt(m, 't_hem', flare=.31, bottom=.46, w=.24)
        pauldron(m, -1, 'platedark', 'redmetal', r=.23, spikes=3, layers=2, out=.08); pauldron(m, 1, 'platedark', 'redmetal', r=.21, spikes=2, layers=2, out=.08)
        with m.on(B['head']): F.greathelm(m, 'platedark', 'redmetal'); horns(m, 1.25, 'horn'); m.loft([(0, -.17, 1.80, .035, .05), (0, 0, 2.02, .05, .12), (0, .26, 1.84, .05, .10), (0, .34, 1.50, 0, 0)], 't_plume', n=5, auto=True, up=(1, 0, 0))
        cape(m, 't_hem', .38, 1.02, z=1.28, y=.20); hold(m, HANDR, B['weaponR'], axe, 1.20, .40, 'irondark', 'deadbark', True)
    return m, 'hero', 'attack2'
def bonework(m):
    with m.on(0):
        for s in (-1, 1): [m.tube([(s * .50, y, .60), (s * .78, y - .05, .80), (s * .74, y - .16, 1.10)], [.06, .05, 0], 'bone', n=5) for y in (-.85, .15)]
        with m.at((0, -1.18, .80)): skull(m, (0, 0, 0), 2.0, 'glowgreen')
def inferno(m):
    with m.on(0):
        with m.at((0, -1.20, .74)): skull(m, (0, 0, 0), 1.9, 'fire')
        for s in (-1, 1): m.tube([(s * .36, -.95, .70), (s * .66, -1.05, .84), (s * .68, -1.22, 1.12)], [.08, .065, 0], 'horn', n=6); m.loft([(s * .30, .30, .80, .10), (s * .32, .34, .98, .12), (s * .30, .42, 1.32, 0)], 'fire', n=6)

REBELS = {
    'rebel-worker': variant(P.worker, 'rebel-worker', None, hay='c_rag', c_linen='c_rag', skin_l='skin_t'), 'rebel-fighter': fighter('rebel-fighter', weapon=lambda m: sword(m, .78, .09, 'irondark', 'wood'), off='shield', armour='l_stud'),
    'rebel-wizard': caster('rebel-wizard', 'c_brown', 'l_dark', 'glowgreen', 'face_old', headgear='hat', extra=staff('glowgreen')), 'rebel-necromancer': caster('rebel-necromancer', 'c_dark', 'bone', 'glowgreen', 'face_dead', 'dead', 'horned', staff('glowgreen', top='skull', orb='glowgreen')),
    'rebel-warlock': caster('rebel-warlock', 'c_red', 'irondark', 'fire', 'face_mean', headgear='horned', extra=warlock_parts), 'rebel-arch-wizard': caster('rebel-arch-wizard', 'c_purple', 'gold', 'magic', 'face_old', headgear='crown', extra=lambda m: (hair_long(m), staff('magic', 'wood', orb='magic')(m))),
    'rebel-shaman': caster('rebel-shaman', 'f_brown', 'bone', 'fire', 'face_t', 't', 'mask', staff('fire', top='skull'), clip='cast', sleeve='c_rag'), 'rebel-lich': caster('rebel-lich', 'rune', 'gold', 'water', 'bone', 'dead', 'crown', lich_parts, bone=True), 'rebel-mage': caster('rebel-mage', 'platedark', 'gold', 'magic', 'face_dead', 'dead', 'horned', mage_parts),
    'rebel-hunter': fighter('rebel-hunter', shirt='l_brown', sleeve='c_green', headgear='mohawk', weapon=lambda m: arrow(m, .86), off='bow', clip='shoot', armour='f_brown'), 'rebel-seeker': fighter('rebel-seeker', 'dead', 'face_dead', shirt='c_dark', sleeve='c_dark', headgear='hood', weapon=lambda m: arrow(m, .86), off='bow', clip='shoot', armour='irondark', pads='irondark', extra=lambda m: cape(m, 't_hem', .30, .85, z=1.25, y=.17)),
    'rebel-raider': raider('rebel-raider'), 'rebel-fel-raider': raider('rebel-fel-raider', True), 'rebel-crusher': crusher, 'rebel-guardian': rebel_guardian, 'rebel-chaos-soldier': chaos_soldier,
    'rebel-catapult': variant(C.catapult, 'rebel-catapult', bonework, wood='deadbark', l_tan='f_brown', planks='shingle'), 'rebel-cannon': variant(field_gun, 'rebel-cannon', bonework, gold='bone'), 'rebel-infernal-cannon': variant(lambda: field_gun('x', 1.22, True), 'rebel-infernal-cannon', inferno, platedark='coal', gold='redmetal', wheel='wheel'),
}
def hair_long(m):
    with m.on(B['head']): hair(m, 'h_grey', 'long', 'full')
SCALE = {'rebel-seeker': 1.12, 'rebel-crusher': 1.12, 'rebel-guardian': 1.1, 'rebel-mage': 1.4, 'rebel-chaos-soldier': 1.05, 'rebel-lich': 1.08, 'rebel-arch-wizard': 1.05}
