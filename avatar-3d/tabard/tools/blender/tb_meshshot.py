# Tabard mesh pictures (G21 mesh + UV cleanup): what an artist sees in Blender — the model shaded with its texture and
# its wireframe on top (only the edges the camera can see), and the UV layout drawn over the texture.
#   blender -b --python tb_meshshot.py -- <out dir> <label> <glb…>
#     -> <out>/<label>_<id>_wire.png  (front | side | low, one strip)   <out>/<label>_<id>_uv.png
#   TB_SHOT_VIEWS=front,side,low,back,top,closeup  TB_SHOT_SIZE=640  TB_SHOT_ONLY=<node,…> (wire on those only)
#   TB_SHOT_QUADS=1 (triangles joined back into quads, as the review kit's .blend shows them)   TB_CLOSEUP="x,y,z,dist,az,el" (closeup view: a point
#   in Blender space, distance, azimuth and elevation in degrees)
import bpy, bmesh, math, os, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from bpy_extras.object_utils import world_to_camera_view
from PIL import Image, ImageDraw

a = sys.argv[sys.argv.index("--") + 1:]
OUT, LABEL, GLBS = os.path.abspath(a[0]), a[1], [os.path.abspath(x) for x in a[2:]]
os.makedirs(OUT, exist_ok=True)
SIZE = int(os.environ.get("TB_SHOT_SIZE", 640))
VIEWS = os.environ.get("TB_SHOT_VIEWS", "front,side,low").split(",")
# azimuth (0 = in front, the props face -Y), elevation (degrees)
ANG = {"front": (0, 8), "side": (90, 8), "low": (30, -35), "back": (180, 10), "top": (20, 60), "three": (40, 15)}


def clear():
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)


def render_view(objs, view, path):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"; sc.display.shading.light = "STUDIO"; sc.display.shading.color_type = "TEXTURE"
    sc.display.shading.show_backface_culling = False; sc.display.shading.show_specular_highlight = True
    sc.render.resolution_x = sc.render.resolution_y = SIZE; sc.render.resolution_percentage = 100
    sc.render.film_transparent = False; sc.render.image_settings.file_format = "PNG"
    sc.world = sc.world or bpy.data.worlds.new("w"); sc.world.color = (0.16, 0.16, 0.18)
    sc.view_settings.view_transform = "Standard"
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    c = (lo + hi) / 2; r = (hi - lo).length / 2
    if view == "closeup":
        x, y, z, d, az, el = [float(v) for v in os.environ["TB_CLOSEUP"].split(",")]; c = Vector((x, y, z)); r = d / 2.4
    else:
        az, el = ANG[view]
    cd = bpy.data.cameras.new("cam"); cd.type = "ORTHO"; cd.ortho_scale = r * 2.15; cd.clip_start = 0.001; cd.clip_end = 100
    cam = bpy.data.objects.new("cam", cd); sc.collection.objects.link(cam); sc.camera = cam
    A, E = math.radians(az), math.radians(el)
    pos = c + Vector((math.sin(A) * math.cos(E), -math.cos(A) * math.cos(E), math.sin(E))) * (r * 4 + 0.5)
    cam.location = pos; cam.rotation_euler = (c - pos).to_track_quat("-Z", "Y").to_euler()
    bpy.context.view_layer.update()
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
    # the wireframe: every edge whose middle the camera can see (a ray from the camera hits nothing nearer)
    verts, polys = [], []
    for o in objs:
        base = len(verts); verts += [o.matrix_world @ v.co for v in o.data.vertices]
        polys += [tuple(base + i for i in p.vertices) for p in o.data.polygons]
    bvh = BVHTree.FromPolygons(verts, polys)
    im = Image.open(path).convert("RGB"); dr = ImageDraw.Draw(im)
    S = SIZE

    def px(p):
        q = world_to_camera_view(sc, cam, p); return (q.x * S, (1 - q.y) * S)
    fwd = (c - pos).normalized()
    for o in objs:
        mw = o.matrix_world
        for e in o.data.edges:
            p0, p1 = mw @ o.data.vertices[e.vertices[0]].co, mw @ o.data.vertices[e.vertices[1]].co
            vis = 0
            for t in (0.25, 0.5, 0.75):
                m = p0.lerp(p1, t); o_ = m - fwd * 5
                hit = bvh.ray_cast(o_, fwd, 10)
                if hit[0] is None or (hit[0] - m).length < 0.0012 or hit[3] >= (m - o_).length - 0.0012: vis += 1
            if vis >= 2: dr.line([px(p0), px(p1)], fill=(10, 10, 12), width=1)
    im.save(path)
    bpy.data.objects.remove(cam)
    return path


for g in GLBS:
    clear()
    bpy.ops.import_scene.gltf(filepath=g)
    objs = [o for o in bpy.data.objects if o.type == "MESH" and (not os.environ.get("TB_SHOT_ONLY") or o.name in os.environ["TB_SHOT_ONLY"].split(","))]
    pid = os.path.splitext(os.path.basename(g))[0]
    for o in objs:     # the importer marks seams as sharp etc.; show the mesh as stored (faces as triangles, as exported)
        for p in o.data.polygons: p.use_smooth = True
        if os.environ.get("TB_SHOT_QUADS"):   # as the review kit's .blend shows it: triangles joined back into quads
            bm = bmesh.new(); bm.from_mesh(o.data)
            bmesh.ops.join_triangles(bm, faces=bm.faces, cmp_uvs=True, cmp_seam=False, cmp_sharp=False, cmp_materials=True,
                                     angle_face_threshold=math.radians(60), angle_shape_threshold=math.radians(60))
            bm.to_mesh(o.data); bm.free()
    shots = [render_view(objs, v, os.path.join(OUT, f"_{LABEL}_{pid}_{v}.png")) for v in VIEWS]
    ims = [Image.open(s) for s in shots]
    strip = Image.new("RGB", (SIZE * len(ims), SIZE + 22), (24, 24, 28)); d = ImageDraw.Draw(strip)
    for i, (im, v) in enumerate(zip(ims, VIEWS)):
        strip.paste(im, (i * SIZE, 22)); d.text((i * SIZE + 6, 5), f"{LABEL} {pid} — {v}", fill=(235, 235, 235))
    strip.save(os.path.join(OUT, f"{LABEL}_{pid}_wire.png"))
    for s in shots: os.remove(s)
    # UV layout over the texture
    img = None
    for o in objs:
        for m in o.data.materials:
            if m and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == "TEX_IMAGE" and n.image: img = n.image
    U = 1024
    if img is not None:
        tmp = os.path.join(OUT, f"_{pid}_tex.png"); img.filepath_raw = tmp; img.file_format = "PNG"; img.save()
        bg = Image.open(tmp).convert("RGB").resize((U, U), Image.NEAREST); os.remove(tmp)
    else:
        bg = Image.new("RGB", (U, U), (40, 40, 44))
    d = ImageDraw.Draw(bg)
    cols = [(255, 214, 64), (90, 220, 255)]
    for k, o in enumerate(objs):
        uv = o.data.uv_layers.active.data if o.data.uv_layers else None
        if uv is None: continue
        for p in o.data.polygons:
            q = [(uv[li].uv.x * U, (1 - uv[li].uv.y) * U) for li in p.loop_indices]
            d.line(q + [q[0]], fill=cols[k % 2], width=1)
    d.rectangle([0, 0, 520, 20], fill=(0, 0, 0)); d.text((6, 4), f"{LABEL} {pid} UVs ({', '.join(o.name for o in objs)})", fill=(255, 255, 255))
    bg.save(os.path.join(OUT, f"{LABEL}_{pid}_uv.png"))
    print("RES shot", pid)
