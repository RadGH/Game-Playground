"""The frames, slots, buttons and the stand of the globes, made as real bronze in Blender and photographed from straight above.
Run by tools/ui/make.py. One unit = 100 pixels. Each piece draws round 0,0; x right, y up, z towards the viewer."""
import bpy, math, sys, os, random
from mathutils import Vector
OUT = sys.argv[sys.argv.index('--') + 1]; ONLY = sys.argv[sys.argv.index('--') + 2:]
S = bpy.context.scene; PI = math.pi
def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)
# ---------------------------------------------------------------- what things are made of
def metal(name, base, edge, dirt, rough=.34, bump=.25, scale=9.):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; P = N['Principled BSDF']; P.inputs['Metallic'].default_value = 1
    g = N.new('ShaderNodeNewGeometry'); r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .44; r.color_ramp.elements[1].position = .56; r.color_ramp.elements[0].color = (*dirt, 1); r.color_ramp.elements[1].color = (*edge, 1); k = r.color_ramp.elements.new(.5); k.color = (*base, 1); L.new(g.outputs['Pointiness'], r.inputs[0])
    ao = N.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .16; ao.samples = 8; mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; pw = N.new('ShaderNodeMath'); pw.operation = 'POWER'; pw.inputs[1].default_value = 1.7; L.new(ao.outputs['AO'], pw.inputs[0]); L.new(pw.outputs[0], mx.inputs['Factor']); mx.inputs[6].default_value = (*[c * .35 for c in dirt], 1); L.new(r.outputs[0], mx.inputs[7]); L.new(mx.outputs[2], P.inputs['Base Color'])
    t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 7; co = N.new('ShaderNodeTexCoord'); L.new(co.outputs['Object'], t.inputs['Vector']); rr = N.new('ShaderNodeMapRange'); rr.inputs[3].default_value = rough - .12; rr.inputs[4].default_value = rough + .25; L.new(t.outputs['Fac'], rr.inputs[0]); L.new(rr.outputs[0], P.inputs['Roughness']); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .02; L.new(t.outputs['Fac'], b.inputs['Height']); L.new(b.outputs[0], P.inputs['Normal']); return m
def flat(name, col, rough=.7, bump=.4, scale=30., metallic=0., emit=0.):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; P = N['Principled BSDF']; P.inputs['Base Color'].default_value = (*col, 1); P.inputs['Roughness'].default_value = rough; P.inputs['Metallic'].default_value = metallic; t = N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = 8; co = N.new('ShaderNodeTexCoord'); L.new(co.outputs['Object'], t.inputs['Vector']); mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (*[c * .6 for c in col], 1); mx.inputs[7].default_value = (*[min(1, c * 1.35) for c in col], 1); L.new(t.outputs['Fac'], mx.inputs['Factor']); L.new(mx.outputs[2], P.inputs['Base Color']); b = N.new('ShaderNodeBump'); b.inputs['Strength'].default_value = bump; b.inputs['Distance'].default_value = .02; L.new(t.outputs['Fac'], b.inputs['Height']); L.new(b.outputs[0], P.inputs['Normal'])
    if emit: P.inputs['Emission Color'].default_value = (*col, 1); P.inputs['Emission Strength'].default_value = emit
    return m
def gemstone(name, col):
    m = flat(name, col, .06, 0, emit=.35); P = m.node_tree.nodes['Principled BSDF']; P.inputs['Coat Weight'].default_value = 1; return m
M = {}
def mats():
    M.update(bronze=metal('bronze', (.34, .20, .085), (.95, .66, .30), (.045, .028, .016)), gold=metal('gold', (.72, .44, .12), (1., .82, .42), (.13, .06, .015), .26), iron=metal('iron', (.16, .145, .13), (.50, .45, .40), (.03, .026, .022), .42), steel=metal('steel', (.24, .36, .58), (.70, .86, 1.), (.03, .05, .10), .28), copper=metal('copper', (.70, .24, .06), (1., .62, .25), (.14, .03, .01), .26),
        well=flat('well', (.018, .014, .011), .75, .5, 26), leather=flat('leather', (.060, .036, .022), .55, .7, 22), oxblood=flat('oxblood', (.13, .026, .018), .45, .6, 24), scarlet=flat('scarlet', (.26, .034, .020), .40, .6, 24), amber=flat('amberplate', (.46, .24, .055), .34, .35, 16, .85), stone=flat('stone', (.055, .050, .047), .82, 1., 11),
        ruby=gemstone('ruby', (.75, .02, .03)), sapphire=gemstone('sapphire', (.03, .14, .85)), topaz=gemstone('topaz', (1., .48, .05)), jade=gemstone('jade', (.05, .55, .18)))
# ---------------------------------------------------------------- shapes
def link(o, mat, z=0.):
    S.collection.objects.link(o); o.location.z += z
    if mat: o.data.materials.append(M[mat])
    return o
def wire(pts, r, mat, z=0., closed=False, radii=None, res=5, smooth=True):
    c = bpy.data.curves.new('w', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = res; c.use_fill_caps = True; s = c.splines.new('NURBS' if smooth else 'POLY'); s.points.add(len(pts) - 1)
    for i, p in enumerate(pts): s.points[i].co = (p[0], p[1], p[2] if len(p) > 2 else 0, 1); s.points[i].radius = radii[i] if radii else 1
    s.use_cyclic_u = closed
    if smooth: s.order_u = 3; s.use_endpoint_u = not closed; c.resolution_u = 6
    return link(bpy.data.objects.new('w', c), mat, z)
def rr(w, h, r, n=10):
    """A rectangle with round corners, anticlockwise."""
    out = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, PI / 2), (-w / 2 + r, -h / 2 + r, PI), (w / 2 - r, -h / 2 + r, PI * 1.5)):
        for i in range(n + 1): a = a0 + PI / 2 * i / n; out.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return out
def notch(w, h, c):
    """A rectangle whose corners are bitten out round."""
    out = []
    for sx, sy, a0 in ((1, 1, PI * 1.5), (-1, 1, 0), (-1, -1, PI / 2), (1, -1, PI)):
        q = [(sx * w / 2 + c * math.cos(a0 - PI / 2 * i / 8), sy * h / 2 + c * math.sin(a0 - PI / 2 * i / 8)) for i in range(9)]; out += q
    return out
def plate(outline, t, mat, z=0., bev=.04, holes=()):
    c = bpy.data.curves.new('p', 'CURVE'); c.dimensions = '2D'; c.fill_mode = 'BOTH'; c.extrude = t / 2; c.bevel_depth = bev; c.bevel_resolution = 4
    for l in (outline, *holes):
        s = c.splines.new('POLY'); s.points.add(len(l) - 1); s.use_cyclic_u = True
        for i, p in enumerate(l): s.points[i].co = (p[0], p[1], 0, 1)
    return link(bpy.data.objects.new('p', c), mat, z)
def ball(p, r, mat, flatz=1., seg=32, sub=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=seg, ring_count=seg // 2, radius=r, location=p); o = bpy.context.object; o.scale.z = flatz; bpy.ops.object.shade_smooth(); o.data.materials.append(M[mat]); return o
def gem(p, r, mat, set_='gold', n=8, asp=1.):
    """A cut stone in its setting."""
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r * .55, depth=r * .6, location=(p[0], p[1], p[2] + r * .25)); o = bpy.context.object; o.rotation_euler.z = PI / n; o.scale.y = asp; o.data.materials.append(M[mat])
    wire([(p[0] + r * 1.08 * math.cos(a * PI / 12), p[1] + r * 1.08 * asp * math.sin(a * PI / 12)) for a in range(24)], r * .2, set_, p[2] + r * .05, True)
def curl(p, a, size, side=1, r=.05, mat='bronze', z=0., turns=1.25, lead=.5, leaf=True):
    """A scroll: starts at p going in direction a, runs out and rolls up to one side."""
    x, y = p; pts, rad = [], []; n = 34
    for i in range(n + 1):
        t = i / n; pts.append((x, y)); rad.append(1.15 * (1 - t) ** .55 * (.45 + .55 * min(1, t * 5)) + .16); step = size * (1.9 / n) * (1 - .72 * t); a += side * (2 * PI * turns / n) * (t ** 1.1 * 1.9) * (1 if t > lead * .25 else .25); x += math.cos(a) * step; y += math.sin(a) * step
    wire(pts, r, mat, z, radii=rad); ball((pts[-1][0], pts[-1][1], z), r * 1.15, mat, .8, 16)
    if leaf:
        for j, k in ((8, 1), (14, .8)):
            q = pts[j]; d = math.atan2(pts[j + 1][1] - q[1], pts[j + 1][0] - q[0]) - side * .75; l = size * .36 * k; wire([q, (q[0] + math.cos(d) * l * .5, q[1] + math.sin(d) * l * .5), (q[0] + math.cos(d + side * .5) * l, q[1] + math.sin(d + side * .5) * l)], r * .8, mat, z - r * .2, radii=[.9, .95, .12])
def crown(p, k, mat='gold', z=0., stones=True):
    x0, y0 = p; band = [(x0 - 1.0 * k, y0), (x0 - .5 * k, y0 - .10 * k), (x0, y0 - .13 * k), (x0 + .5 * k, y0 - .10 * k), (x0 + 1.0 * k, y0)]
    wire(band, .085 * k, mat, z); wire([(x, y + .24 * k) for x, y in band], .06 * k, mat, z); plate([(x, y) for x, y in band] + [(x, y + .24 * k) for x, y in band[::-1]], .06 * k, mat, z - .03 * k, .01)
    for i, (x, h) in enumerate(((-1.0, .62), (-.52, .82), (0, 1.08), (.52, .82), (1.0, .62))):
        b = y0 + .22 * k - .12 * k * (1 - abs(x)); w = .20 * k; tx = x0 + x * k * 1.10; plate([(x0 + x * k * .97 - w, b), (x0 + x * k * .97 + w, b), (tx + w * .35, b + h * k * .55), (tx, b + h * k), (tx - w * .35, b + h * k * .55)], .05 * k, mat, z, .025 * k); ball((tx, b + h * k + .05 * k, z + .02), .085 * k, mat, 1, 20)
        if stones and i % 2 == 0: gem((x0 + x * k * .9, y0 + .11 * k - .11 * k * (1 - abs(x)), z + .07 * k), .085 * k, 'ruby' if i == 2 else 'sapphire', mat)
def mould(path, w, mat='bronze', z=0., inner='gold'):
    """A moulded edge along a closed path: two beads with a hollow between."""
    n = len(path); nx = []
    for i in range(n): a, b = Vector(path[i - 1]), Vector(path[(i + 1) % n]); d = (b - a).normalized(); nx.append((d.y, -d.x))
    off = lambda k: [(path[i][0] + nx[i][0] * k, path[i][1] + nx[i][1] * k) for i in range(n)]
    wire(off(w * .34), w * .20, mat, z + w * .10, True, smooth=False); wire(off(-w * .40), w * .13, inner, z + w * .06, True, smooth=False); wire(off(0), w * .30, mat, z - w * .16, True, smooth=False)
# ---------------------------------------------------------------- the camera and the light
def shoot(name, w, h, samples=72):
    global S
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(w, h) / 100; co = bpy.data.objects.new('c', cam); co.location = (0, 0, 20); S.collection.objects.link(co); S.camera = co
    for loc, size, e, col in (((-3.5, 7, 7), 6, 520, (1, .90, .76)), ((6, 3, 5), 3, 120, (.70, .82, 1)), ((0, -8, 4), 7, 110, (1, .55, .28))):
        l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = e; l.color = col; o = bpy.data.objects.new('l', l); o.location = loc; o.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); S.collection.objects.link(o)
    W = bpy.data.worlds.new('w'); S.world = W; W.use_nodes = True; N, L = W.node_tree.nodes, W.node_tree.links; bg = N['Background']; co2 = N.new('ShaderNodeTexCoord'); sp = N.new('ShaderNodeSeparateXYZ'); r = N.new('ShaderNodeValToRGB'); e = r.color_ramp.elements; e[0].position = .18; e[0].color = (.10, .045, .02, 1); e[1].position = .95; e[1].color = (.30, .27, .24, 1); k = e.new(.50); k.color = (.03, .028, .03, 1); k = e.new(.74); k.color = (1.0, .88, .72, 1); m = N.new('ShaderNodeMapRange'); m.inputs[1].default_value = -1; L.new(co2.outputs['Generated'], sp.inputs[0]); L.new(sp.outputs['Y'], m.inputs[0]); L.new(m.outputs[0], r.inputs[0]); L.new(r.outputs[0], bg.inputs[0]); bg.inputs[1].default_value = .9
    S.render.engine = 'CYCLES'; C = S.cycles; C.samples = samples; C.use_denoising = True; C.max_bounces = 5; S.render.film_transparent = True; S.render.resolution_x = w; S.render.resolution_y = h; S.view_settings.view_transform = 'AgX'; S.view_settings.look = 'AgX - Medium High Contrast'; S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'
    P = bpy.context.preferences.addons['cycles'].preferences
    for t in ('OPTIX', 'CUDA'):
        try: P.compute_device_type = t; P.get_devices(); break
        except Exception: pass
    for d in P.devices: d.use = d.type != 'CPU'
    C.device = 'GPU'; S.render.filepath = os.path.join(OUT, name + '.png'); bpy.ops.render.render(write_still=True); print('UI', name, w, h)
# ---------------------------------------------------------------- the pieces
def frame():
    a = 5.9; mould(notch(a, a, .42), .24)
    for sx in (-1, 1):
        for sy in (-1, 1):
            c = (sx * (a / 2 - .06), sy * (a / 2 - .06)); gem((c[0], c[1], .10), .13, 'ruby', 'gold', 4 * 2)
            for horiz in (0, 1):
                d = math.atan2(0, -sx) if horiz else math.atan2(-sy, 0); s = (1 if horiz else -1) * sx * sy; st = (c[0] - sx * (.20 if horiz else -.02), c[1] - sy * (-.02 if horiz else .20)); curl(st, d, .62, s, .052, 'gold', .12, 1.1)
            wire([(c[0] - sx * .16, c[1] - sy * .16), (c[0] - sx * .40, c[1] - sy * .40), (c[0] - sx * .62, c[1] - sy * .50)], .05, 'bronze', .06, radii=[1, .9, .1]); wire([(c[0] - sx * .16, c[1] - sy * .16), (c[0] - sx * .40, c[1] - sy * .40), (c[0] - sx * .50, c[1] - sy * .62)], .05, 'bronze', .06, radii=[1, .9, .1])
def crest():
    crown((0, -.42), .78, 'gold', .1)
    for s in (-1, 1):
        curl((s * .86, -.38), 0 if s > 0 else PI, 1.15, s, .075, 'bronze', .02, 1.15); curl((s * .80, -.46), (-.25 if s > 0 else PI + .25), .85, -s, .05, 'gold', .08, 1.05); wire([(s * .7, -.52), (s * 1.7, -.58), (s * 2.9, -.60)], .05, 'bronze', 0, radii=[1, .8, .1]); ball((s * 2.1, -.59, .03), .06, 'gold')
def card():
    a = 3.0; mould(rr(a, a, .10, 4), .11, 'bronze', 0, 'gold')
    for sx in (-1, 1):
        for sy in (-1, 1): plate([(sx * a / 2 + .17, sy * a / 2), (sx * a / 2, sy * a / 2 + .17), (sx * a / 2 - .17, sy * a / 2), (sx * a / 2, sy * a / 2 - .17)], .06, 'gold', .04, .03); gem((sx * a / 2, sy * a / 2, .10), .06, 'topaz', 'gold', 6)
def button(kind):
    w, h = 2.84, 1.04; o = notch(w, h, .17); plate(o, .10, {'btn': 'leather', 'btngo': 'scarlet', 'btnoff': 'stone'}[kind], -.05, .03); mould(o, .10, 'iron' if kind == 'btnoff' else 'bronze', .02, {'btn': 'bronze', 'btngo': 'gold', 'btnoff': 'iron'}[kind])
def slot(mat, trim, stone=None):
    a = 1.34; plate(rr(a + .06, a + .06, .12), .04, 'well', -.10, .01); mould(rr(a, a, .11), .15, mat, .03, trim); wire(rr(a - .17, a - .17, .05, 4), .018, 'well', .05, True, smooth=False)
    for sx in (-1, 1):
        for sy in (-1, 1):
            p = (sx * (a / 2 - .005), sy * (a / 2 - .005)); gem((*p, .09), .065, stone, trim, 6) if stone else ball((*p, .07), .055, trim, .8, 18)
def tab(on):
    w, h = 2.3, 1.3; o = [(-w / 2, -h / 2 - .4), (w / 2, -h / 2 - .4), (w / 2 - .06, h / 2 - .30), (w / 2 - .30, h / 2 - .08), (-w / 2 + .30, h / 2 - .08), (-w / 2 + .06, h / 2 - .30)]; plate(o, .08, 'oxblood' if on else 'leather', -.05, .03); wire(o[1:] + o[:1], .05 if on else .035, 'gold' if on else 'bronze', .03, False, smooth=False)
    if on: gem((0, h / 2 - .08, .06), .07, 'ruby', 'gold', 8)
def rule():
    for s in (-1, 1): wire([(s * .30, 0), (s * 1.6, 0), (s * 3.35, 0)], .035, 'bronze', 0, radii=[1.1, .7, .05]); curl((s * .22, .0), 0 if s > 0 else PI, .30, s, .028, 'gold', .04, 1.0, leaf=False); curl((s * .22, .0), 0 if s > 0 else PI, .30, -s, .028, 'gold', .04, 1.0, leaf=False); ball((s * 1.15, 0, .02), .045, 'gold')
    gem((0, 0, .05), .12, 'ruby', 'gold', 4, 1.)
def ring():
    c = lambda r, n=72: [(r * math.cos(i * 2 * PI / n), r * math.sin(i * 2 * PI / n)) for i in range(n)]; mould(c(2.50), .24)
    for i in range(48):
        if i % 12: a = i * PI / 24; ball((2.50 * math.cos(a), 2.50 * math.sin(a), .03), .028, 'gold', 1, 12)
    for i in range(4):
        a = i * PI / 2 + PI / 2; x, y = math.cos(a), math.sin(a); t = a + PI / 2; X, Y = math.cos(t), math.sin(t); plate([(x * 2.92, y * 2.92), (x * 2.52 + X * .17, y * 2.52 + Y * .17), (x * 2.22, y * 2.22), (x * 2.52 - X * .17, y * 2.52 - Y * .17)], .07, 'gold', .08, .03); gem((x * 2.52, y * 2.52, .15), .075, 'ruby' if i == 0 else 'topaz', 'gold', 8)
        for s in (-1, 1): curl((x * 2.58 + X * s * .14, y * 2.58 + Y * s * .14), t if s > 0 else t + PI, .42, s, .036, 'bronze', .08, 1.0, leaf=False)
def bossbar():
    w = 9.6; o = rr(w, .46, .14, 5); plate(rr(w - .1, .40, .12, 5), .04, 'well', -.10, .01); mould(o, .13)
    for s in (-1, 1):
        x = s * (w / 2 + .02); gem((x, 0, .10), .17, 'ruby', 'gold', 8); curl((x + s * .05, .16), PI / 2, .60, -s, .05, 'gold', .06, 1.1); curl((x + s * .05, -.16), -PI / 2, .60, s, .05, 'gold', .06, 1.1); wire([(x + s * .16, 0), (x + s * .42, 0), (x + s * .78, 0)], .07, 'bronze', .04, radii=[1, .7, .05])
def orb():
    c = lambda r, n=72: [(r * math.cos(i * 2 * PI / n), r * math.sin(i * 2 * PI / n)) for i in range(n)]; mould(c(1.60), .25); wire(c(1.45), .025, 'iron', .03, True, smooth=False)
    for i in range(8): a = i * PI / 4 + PI / 8; ball((1.62 * math.cos(a), 1.62 * math.sin(a), .09), .05, 'gold', .9, 16)
def sock():
    c = lambda r, n=40: [(r * math.cos(i * 2 * PI / n), r * math.sin(i * 2 * PI / n)) for i in range(n)]; plate(c(.36), .04, 'well', -.08, .01); mould(c(.38), .10, 'bronze', .02, 'gold')
def stand():
    """Between and under the two globes. 48 pixels are one em of the page; the slots lie on it."""
    E = .48; Y0 = -1.92; y = lambda e: Y0 + e * E; x = lambda e: e * E
    top = [(x(-11.6), y(4.15)), (x(-9.5), y(4.75)), (x(-5), y(4.95)), (x(0), y(5.0)), (x(5), y(4.95)), (x(9.5), y(4.75)), (x(11.6), y(4.15))]; o = [(x(-15.5), y(-.6)), (x(15.5), y(-.6)), (x(13.2), y(1.4))] + top[::-1] + [(x(-13.2), y(1.4))]; plate(o, .10, 'leather', -.22, .03)
    inner = [(x(-11.1), y(.18)), (x(11.1), y(.18)), (x(11.1), y(4.15)), (x(-11.1), y(4.15))]; wire(inner, .022, 'bronze', -.15, True, smooth=False)
    wire(top, .085, 'bronze', -.06); wire([(a, b + .085) for a, b in top], .035, 'gold', -.01); wire([(a, b - .09) for a, b in top], .03, 'gold', -.02); wire([(x(-15.8), y(.05)), (x(-6), y(.05)), (x(6), y(.05)), (x(15.8), y(.05))], .06, 'bronze', -.08)
    crown((0, y(5.10)), .30, 'gold', .05)
    for s in (-1, 1):
        d = 0 if s > 0 else PI; curl((x(s * .9), y(5.15)), d, .62, s, .04, 'gold', .03, 1.1); curl((x(s * 3.2), y(5.12)), d, .5, s, .034, 'bronze', .0, 1.1)
        gx, gy, R = x(s * 14.6), y(3.95), x(3.5); wire([(gx + R * math.cos(a), gy + R * math.sin(a)) for a in [PI * (1.0 + i / 20 * 1.0) for i in range(21)]], .12, 'bronze', -.14)   # the cup
        for a, k in ((-2.45, 1.), (-PI / 2, 1.15), (-.69, 1.)):   # three claws that hold the globe
            p = [(gx + (R + .30) * math.cos(a + q * .30), gy + (R + .30) * math.sin(a + q * .30)) for q in (-1, 1)]; m = (gx + (R + .26) * math.cos(a), gy + (R + .26) * math.sin(a)); tip = (gx + (R - .52) * math.cos(a), gy + (R - .52) * math.sin(a)); wire([p[0], ((p[0][0] + m[0]) / 2, (p[0][1] + m[1]) / 2), m], .07 * k, 'bronze', -.05, radii=[.3, .9, 1.1]); wire([p[1], ((p[1][0] + m[0]) / 2, (p[1][1] + m[1]) / 2), m], .07 * k, 'bronze', -.05, radii=[.3, .9, 1.1]); wire([m, ((m[0] + tip[0]) / 2, (m[1] + tip[1]) / 2, .22), (*tip, .16)], .10 * k, 'gold', .02, radii=[1.1, .85, .12])
        out = 0 if s > 0 else PI; curl((gx + s * R * .80, gy - R * .86), out, .95, s, .065, 'bronze', -.02, 1.2); curl((gx + s * R * .98, gy - R * .25), out + s * .9, .62, s, .05, 'gold', .0, 1.1)
PIECES = dict(frame=(frame, 640, 640), crest=(crest, 720, 240), card=(card, 340, 340), btn=(lambda: button('btn'), 300, 120), btngo=(lambda: button('btngo'), 300, 120), btnoff=(lambda: button('btnoff'), 300, 120), slot0=(lambda: slot('iron', 'iron'), 160, 160), slot1=(lambda: slot('bronze', 'gold'), 160, 160), slot2=(lambda: slot('steel', 'steel'), 160, 160), slot3=(lambda: slot('gold', 'gold', 'topaz'), 160, 160), slot4=(lambda: slot('copper', 'gold', 'ruby'), 160, 160),
    tab=(lambda: tab(0), 240, 130), tabon=(lambda: tab(1), 240, 130), rule=(rule, 700, 90), ring=(ring, 620, 620), boss=(bossbar, 1160, 180), orb=(orb, 360, 360), sock=(sock, 100, 100), stand=(stand, 1968, 384))
for k, (f, w, h) in PIECES.items():
    if ONLY and k not in ONLY: continue
    clear(); S = bpy.context.scene; random.seed(7); mats(); f(); shoot(k, w, h)
