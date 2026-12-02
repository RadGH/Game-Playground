# Tabard: stand-in for chibi4's c4lib.shot when avatar-3d/chibi4 is not present (the published copy of the repo
# leaves deprecated folders out). Same call: shot(prefix, views, center, dist, size, lens) → <prefix>_<view>.png.
# Renders with Cycles on the CPU, so it works on a machine with no graphics card (a cloud container).
import bpy, math
from mathutils import Vector

ANGLES = {"front": 0, "three_quarter": 35, "left": 90, "side": 90, "back": 180, "right": -90}


def shot(prefix, views=("front",), center=(0, 0, 1), dist=3.0, size=512, lens=50, height=0.0, samples=24):
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"; sc.cycles.samples = samples; sc.cycles.use_denoising = False
    sc.render.resolution_x = sc.render.resolution_y = size; sc.render.resolution_percentage = 100
    sc.render.film_transparent = False; sc.render.image_settings.file_format = "PNG"
    cd = bpy.data.cameras.new("tb_shot_cam"); cd.lens = lens
    cam = bpy.data.objects.new("tb_shot_cam", cd); sc.collection.objects.link(cam); sc.camera = cam
    c = Vector(center)
    for v in views:
        a = math.radians(ANGLES.get(v, 0))
        # the bodies face -Y in Blender (glTF +Z forward); "left" = the character's left side
        pos = c + Vector((math.sin(a) * dist, -math.cos(a) * dist, height))
        cam.location = pos
        cam.rotation_euler = (c - pos).to_track_quat("-Z", "Y").to_euler()
        sc.render.filepath = f"{prefix}_{v}.png"
        bpy.ops.render.render(write_still=True)
    bpy.data.objects.remove(cam)
