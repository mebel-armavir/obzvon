"""Предметная съёмка часов для магазина «Секунда» (Blender 4.2, Cycles).

Берёт модель из watch_lux.py (корпус, безель, циферблат, браслет) и снимает её как фотограф:
часы стоят на застёгнутом браслете на бежевом бесшовном фоне или на тёмном камне,
большой тёплый софтбокс, полосы-отражатели для граней стали, чёрные флаги для контраста, мягкая тень.

Варианты моделей (цвет циферблата, безель, браслет, механизм) — словарь PRODUCTS.
Запуск:  /путь/python watch_photo.py --only grafit,izumrud --views p34,pfront --samples 160 --out DIR
Виды: hero (широкий, камень), herom (вертикальный, камень), p34, pfront, pside (карточки), dial (макро).
Файлы: <id>_<вид>.jpg
"""
import sys, os, math, argparse
import bpy, bmesh
from mathutils import Vector, Matrix, noise

HERE = os.path.dirname(os.path.abspath(__file__))
argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument("--only", default="")
ap.add_argument("--views", default="p34,pfront,pside")
ap.add_argument("--samples", type=int, default=160)
ap.add_argument("--pct", type=int, default=100, help="процент разрешения (для пробных)")
ap.add_argument("--out", default=os.path.join(HERE, "..", "..", "magazin", "sekunda", "img"))
ap.add_argument("--save-blend", action="store_true")
ap.add_argument("--frames", type=int, default=72, help="кадров в обороте turn")
ap.add_argument("--glb", default="", help="только выгрузить модель со всеми вариантами деталей в GLB и выйти")
A = ap.parse_args(argv)
OUT = os.path.abspath(A.out)
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- модель из watch_lux.py (без её света и рендера)
src = open(os.path.join(HERE, "watch_lux.py"), encoding="utf-8").read()
src = src[:src.index("# ---------------------------------------------------------------- свет и фон")]
_argv = sys.argv
sys.argv = ["watch_lux.py", "--no-render", "--out", "/tmp"]
G = {"__file__": os.path.join(HERE, "watch_lux.py"), "__name__": "watch_lux"}
exec(compile(src, "watch_lux.py", "exec"), G)
sys.argv = _argv

scene = bpy.context.scene
coll = scene.collection
ROOT = G["ROOT"]
OB = bpy.data.objects

# гладкий полированный безель (для вариантов без рифления)
smooth = G["revolve_z"]("Bezel_Smooth", [
    (17.0, 3.3), (17.0, 5.3), (17.3, 5.85), (18.0, 6.0),
    (18.6, 5.9), (19.3, 5.55), (19.85, 5.0), (20.25, 4.35),
    (20.45, 3.75), (20.45, 3.3)], 384, G["M_POL"], lambda i, j, r, n: (r, None), smooth_angle=70)

# браслет «устрица» (3 широких звена): центральное звено на месте двух маленьких и среднего
GAP = G["GAP"]
oyster = []
for ob in list(OB):
    if ob.name.startswith("Bracelet_") and ob.name.endswith("_OuterL"):
        base = ob.name[:-len("_OuterL")]
        cen = OB.get(base + "_Center")
        if not cen:
            continue
        ys = [v.co.y for v in ob.data.vertices]
        L = max(ys) - min(ys)
        w = abs(ob.location.x) / 0.365
        wc = w - 2 * 0.27 * w - 2 * GAP
        o = G["link_piece"](base + "_OysterCenter", wc, L, G["THICK"], G["M_POL"], 0.45, 0.5)
        o.location = (0, cen.location.y, cen.location.z)
        o.rotation_euler = cen.rotation_euler.copy()
        o.parent = cen.parent
        oyster.append(o)
JUBILEE = [o for o in OB if o.name.startswith("Bracelet_") and ("_Small" in o.name or o.name.endswith("_Center"))]

# ---------------------------------------------------------------- материалы фото-студии
def mat_diffuse(name, col, rough=0.9):
    m, nt, b = G["node_mat"](name)
    b.inputs["Base Color"].default_value = col
    b.inputs["Roughness"].default_value = rough
    return m, nt, b

M_PAPER, nt, b = mat_diffuse("Paper_Beige", (0.78, 0.71, 0.62, 1), 0.85)
# лёгкая фактура бумаги
tc = nt.nodes.new("ShaderNodeTexCoord"); nz = nt.nodes.new("ShaderNodeTexNoise")
nz.inputs["Scale"].default_value = 900; nz.inputs["Detail"].default_value = 2
nt.links.new(tc.outputs["Object"], nz.inputs["Vector"])
bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.04
nt.links.new(nz.outputs["Fac"], bp.inputs["Height"]); nt.links.new(bp.outputs[0], b.inputs["Normal"])

def stone_mat():
    m, nt, b = G["node_mat"]("Stone_Granite")
    tc = nt.nodes.new("ShaderNodeTexCoord")
    n1 = nt.nodes.new("ShaderNodeTexNoise"); n1.inputs["Scale"].default_value = 18; n1.inputs["Detail"].default_value = 12
    n1.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], n1.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.35; ramp.color_ramp.elements[0].color = (0.035, 0.033, 0.031, 1)
    ramp.color_ramp.elements[1].position = 0.7; ramp.color_ramp.elements[1].color = (0.16, 0.15, 0.14, 1)
    nt.links.new(n1.outputs["Fac"], ramp.inputs[0])
    vor = nt.nodes.new("ShaderNodeTexVoronoi"); vor.inputs["Scale"].default_value = 260
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])
    sp = nt.nodes.new("ShaderNodeMapRange"); sp.inputs["From Min"].default_value = 0.0; sp.inputs["From Max"].default_value = 0.08
    sp.inputs["To Min"].default_value = 0.35; sp.inputs["To Max"].default_value = 0.0
    nt.links.new(vor.outputs["Distance"], sp.inputs["Value"])
    mix = nt.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    nt.links.new(sp.outputs[0], mix.inputs["Factor"])
    nt.links.new(ramp.outputs[0], mix.inputs["A"])
    mix.inputs["B"].default_value = (0.42, 0.40, 0.37, 1)
    nt.links.new(mix.outputs["Result"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.72
    n2 = nt.nodes.new("ShaderNodeTexNoise"); n2.inputs["Scale"].default_value = 140; n2.inputs["Detail"].default_value = 8
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
    bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = 0.35; bp.inputs["Distance"].default_value = 0.002
    nt.links.new(n2.outputs["Fac"], bp.inputs["Height"])
    bp2 = nt.nodes.new("ShaderNodeBump"); bp2.inputs["Strength"].default_value = 0.5; bp2.inputs["Distance"].default_value = 0.004
    nt.links.new(n1.outputs["Fac"], bp2.inputs["Height"]); nt.links.new(bp.outputs[0], bp2.inputs["Normal"])
    nt.links.new(bp2.outputs[0], b.inputs["Normal"])
    return m

M_STONE = stone_mat()
M_FLAG = mat_diffuse("Flag_Black", (0.004, 0.004, 0.004, 1), 0.95)[0]

def obj(name, bm, mat, smooth_=True):
    me = bpy.data.meshes.new(name)
    bm.normal_update(); bm.to_mesh(me); bm.free()
    if smooth_:
        for p in me.polygons:
            p.use_smooth = True
    o = bpy.data.objects.new(name, me)
    coll.objects.link(o)
    me.materials.append(mat)
    return o

# бесшовный фон: пол, плавный изгиб, стена
def sweep():
    bm = bmesh.new()
    prof = [(-3.0, 0.0), (0.18, 0.0)]
    R = 0.45
    for k in range(1, 25):
        a = math.pi / 2 * k / 24
        prof.append((0.18 + R * math.sin(a), R - R * math.cos(a)))
    prof.append((0.18 + R, 3.0))
    rows = []
    for x in (-4.0, 4.0):
        rows.append([bm.verts.new((x, y, z)) for y, z in prof])
    for i in range(len(prof) - 1):
        bm.faces.new((rows[0][i], rows[1][i], rows[1][i + 1], rows[0][i + 1]))
    return obj("Backdrop", bm, M_PAPER)

BACKDROP = sweep()

# камень с ровной верхней площадкой
def stone():
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=6, radius=1.0)
    SX, SY, SZ = 0.17, 0.13, 0.075
    TOP = 0.55
    for v in bm.verts:
        p = v.co.copy()
        d = noise.fractal(p * 1.3, 0.55, 2.1, 5) * 0.20 + noise.fractal(p * 5.0 + Vector((3, 1, 2)), 0.5, 2.0, 4) * 0.03
        p = p * (1.0 + d)
        top = TOP + noise.fractal(p * 4.0, 0.5, 2.0, 3) * 0.015
        if p.z > top:
            p.z = top + (p.z - top) * 0.18
        v.co = Vector((p.x * SX, p.y * SY, p.z * SZ))
    o = obj("Stone", bm, M_STONE)
    zt = TOP * SZ
    return o, zt

STONE, STONE_TOP0 = stone()

# чёрные флаги вне кадра: тёмные отражения в полированной стали
FLAGS = []
def flag(name, size, loc, target):
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.5)
    o = obj(name, bm, M_FLAG, False)
    o.scale = (size[0], size[1], 1)
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat("Z", "Y").to_euler()
    o.visible_camera = False
    o.visible_shadow = False
    FLAGS.append(o)
    return o

# ---------------------------------------------------------------- свет
for o in list(OB):
    if o.type == "LIGHT":
        bpy.data.objects.remove(o)
RIG = bpy.data.objects.new("PhotoRig", None)
coll.objects.link(RIG)

def area(name, size, size_y, loc, power, target, color=(1, 1, 1), spread=180, visible=False):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = "RECTANGLE"; ld.size, ld.size_y = size, size_y
    ld.energy = power * LK; ld.color = color; ld.spread = math.radians(spread)
    o = bpy.data.objects.new(name, ld)
    coll.objects.link(o)
    o.parent = RIG
    o.location = loc
    d = Vector(target) - Vector(loc)
    o.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    o.visible_camera = visible
    return o

WARM = (1.0, 0.93, 0.84)
LK = 0.035
LIGHTS = {
    "key": area("Key_Window", 0.9, 1.1, (-0.75, 0.05, 0.45), 65, (0, 0, 0.04), WARM),
    "fill": area("Fill_Card", 1.0, 0.5, (0.6, -0.9, 0.15), 6, (0, 0, 0.04), (1.0, 0.97, 0.93)),
    "strip_l": area("Strip_L", 0.05, 0.7, (-0.30, -0.10, 0.12), 9, (0, 0, 0.04)),
    "strip_r": area("Strip_R", 0.05, 0.7, (0.32, -0.02, 0.16), 11, (0, 0, 0.04)),
    "top": area("Top_Strip", 0.6, 0.04, (0.0, -0.05, 0.6), 5, (0, 0, 0.04)),
    "rim": area("Rim", 0.6, 0.12, (0.15, 0.45, 0.30), 18, (0, 0, 0.04), WARM),
    "wall": area("Wall_Wash", 1.2, 0.8, (0.5, -0.2, 0.9), 220, (0.3, 0.65, 0.35), WARM),
}
flag("Flag_L", (0.25, 0.5), (-0.22, 0.12, 0.10), (0, 0, 0.04))
flag("Flag_R", (0.25, 0.5), (0.24, 0.18, 0.10), (0, 0, 0.04))
flag("Flag_Top", (0.3, 0.12), (0.06, 0.2, 0.32), (0, 0, 0.04))

world = bpy.data.worlds.new("Room")
scene.world = world
world.use_nodes = True
bgn = world.node_tree.nodes["Background"]
bgn.inputs["Color"].default_value = (0.011, 0.0095, 0.008, 1)
bgn.inputs["Strength"].default_value = 1.0

# ---------------------------------------------------------------- рендер
cy = scene.cycles
scene.render.engine = "CYCLES"
cy.device = "CPU"
cy.samples = A.samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.012
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.max_bounces = 14
cy.glossy_bounces = 10
cy.transmission_bounces = 12
cy.diffuse_bounces = 4
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.blur_glossy = 0.6
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX"
try:
    scene.view_settings.look = "AgX - High Contrast"
except TypeError:
    pass
scene.view_settings.exposure = 0.0
scene.render.use_persistent_data = True
scene.render.image_settings.file_format = "JPEG"
scene.render.image_settings.quality = 90

cam_d = bpy.data.cameras.new("PhotoCam")
cam_d.sensor_fit = "VERTICAL"
cam_d.sensor_height = 24
cam_d.clip_start = 0.01
cam_d.dof.use_dof = True
CAM = bpy.data.objects.new("PhotoCam", cam_d)
coll.objects.link(CAM)
scene.camera = CAM

# стекло с просветлением: отражает слабее, циферблат виден глубже
G["M_GLASS"].node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0.1

# стекло пропускает прямой свет к циферблату (иначе без каустики под стеклом всё в тени)
def shadow_transparent(m):
    nt = m.node_tree
    out = [n for n in nt.nodes if n.type == "OUTPUT_MATERIAL"][0]
    src = out.inputs[0].links[0].from_socket
    lp = nt.nodes.new("ShaderNodeLightPath")
    tr = nt.nodes.new("ShaderNodeBsdfTransparent")
    mx = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Shadow Ray"], mx.inputs[0])
    nt.links.new(src, mx.inputs[1])
    nt.links.new(tr.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs[0])
shadow_transparent(G["M_GLASS"])

# лупа над датой в фото не нужна: через неё окно даты читается как кольцо
OB["Crystal_Cyclops"].hide_render = True

# ---------------------------------------------------------------- варианты
PRODUCTS = {
    "grafit":   dict(dial=(0.10, 0.105, 0.115), ink="light", bezel="fluted", br="jubilee", mech="auto"),
    "izumrud":  dict(dial=(0.035, 0.16, 0.085), ink="light", bezel="fluted", br="jubilee", mech="auto"),
    "okean":    dict(dial=(0.03, 0.085, 0.26), ink="light", bezel="smooth", br="oyster", mech="auto"),
    "serebro":  dict(dial=(0.80, 0.805, 0.81), ink="dark", bezel="smooth", br="oyster", mech="quartz"),
    "shampan":  dict(dial=(0.78, 0.62, 0.40), ink="dark", bezel="fluted", br="jubilee", mech="quartz"),
    "noch":     dict(dial=(0.035, 0.036, 0.04), ink="light", bezel="smooth", br="oyster", mech="auto"),
}

def set_variant(p):
    db = G["M_DIAL"].node_tree.nodes["Principled BSDF"]
    db.inputs["Base Color"].default_value = (*p["dial"], 1)
    # светлые циферблаты — лак поверх светлой основы: меньше металла, иначе они отражают тёмную студию и сереют
    db.inputs["Metallic"].default_value = 1.0 if p["ink"] == "light" else 0.3
    ink = (0.86, 0.865, 0.87, 1) if p["ink"] == "light" else (0.03, 0.032, 0.036, 1)
    G["M_PRINT_W"].node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = ink
    fl = p["bezel"] == "fluted"
    OB["Bezel_Fluted"].hide_render = not fl
    smooth.hide_render = fl
    jub = p["br"] == "jubilee"
    for o in JUBILEE:
        o.hide_render = not jub
    for o in oyster:
        o.hide_render = jub
    OB["Dial_Sub"].data.body = "AUTOMATIC" if p["mech"] == "auto" else "QUARTZ"
    OB["Dial_Sub2"].hide_render = p["mech"] != "auto"

# ---------------------------------------------------------------- постановка
def world_points():
    bpy.context.view_layer.update()
    pts = []
    for o in OB:
        if o.type == "MESH" and not o.hide_render and o.name.startswith(("Case", "Bezel", "Bracelet", "Clasp", "Crown", "Caseback")):
            mw = o.matrix_world
            vs = o.data.vertices
            step = max(1, len(vs) // 400)
            for i in range(0, len(vs), step):
                pts.append(mw @ vs[i].co)
    return pts

def pose(yaw, tilt, ground):
    """Часы стоят циферблатом к камере (−Y), наклон назад tilt, поворот yaw; браслет касается поверхности ground."""
    ROOT.rotation_mode = "XYZ"
    ROOT.rotation_euler = (math.radians(90 - tilt), 0, math.radians(yaw))
    ROOT.location = (0, 0, 0)
    pts = world_points()
    zmin = min(p.z for p in pts)
    ROOT.location.z = ground - zmin + 0.0002
    pts = world_points()
    lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return lo, hi

def aim(target, elev, azim, frame_h, fill, shift=(0, 0), fstop=8.0, lens=100):
    cam_d.lens = lens
    vfov = 2 * math.atan(cam_d.sensor_height / 2 / lens)
    dist = (frame_h / 2) / math.tan(vfov / 2) / fill
    e, a = math.radians(elev), math.radians(azim)
    d = Vector((math.sin(a) * math.cos(e), -math.cos(a) * math.cos(e), math.sin(e)))
    CAM.location = Vector(target) + d * dist
    CAM.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    cam_d.shift_x, cam_d.shift_y = shift
    bpy.context.view_layer.update()
    cam_d.dof.focus_distance = (ROOT.matrix_world.translation - CAM.location).length   # резкость — по циферблату
    cam_d.dof.aperture_fstop = fstop

STONE_Y = 0.02
def shot(view):
    """Возвращает (ширина, высота) кадра."""
    on_stone = view in ("hero", "herom")
    STONE.hide_render = not on_stone
    STONE.location = (0.07, 0.09, -0.028) if on_stone else (0, 0, -1)
    ground = (STONE.location.z + STONE_TOP0) if on_stone else 0.0
    BACKDROP.location = (0, 0.10 if on_stone else 0.05, 0)
    if view == "hero":
        lo, hi = pose(-24, 16, ground)
        c = (lo + hi) / 2
        aim((c.x, c.y, c.z), 13, -6, hi.z - ground + 0.02, 0.92, (-0.20, 0.0), 9)
        return 2400, 1500
    if view == "herom":
        lo, hi = pose(-24, 16, ground)
        c = (lo + hi) / 2
        aim((c.x, c.y, c.z - 0.006), 7, -6, hi.z - ground + 0.035, 0.74, (0, 0), 9)
        return 1200, 1500
    if view == "p34":
        lo, hi = pose(-30, 16, 0.0)
        c = (lo + hi) / 2
        aim((c.x, c.y, c.z), 14, -4, hi.z, 0.72, (0, 0.01), 10)
        return 1000, 1250
    if view == "pfront":
        lo, hi = pose(0, 6, 0.0)
        c = (lo + hi) / 2
        aim((c.x, c.y, c.z), 5, 0, hi.z, 0.72, (0, 0.01), 10)
        return 1000, 1250
    if view == "pside":
        lo, hi = pose(-72, 8, 0.0)
        c = (lo + hi) / 2
        aim((c.x, c.y, c.z), 8, -4, hi.z, 0.72, (0, 0.01), 10)
        return 1000, 1250
    if view == "dial":
        lo, hi = pose(-14, 12, 0.0)
        cc = ROOT.matrix_world @ Vector((0, 0, 0.0))
        aim((cc.x, cc.y, cc.z), 14, -10, 0.034, 1.0, (0, 0), 5.6, 100)
        return 2400, 1500
    raise SystemExit("неизвестный вид " + view)

if A.glb:
    # модель для сайта: оба безеля и оба браслета (сайт плавно переключает их прозрачностью), без студии
    bpy.ops.object.select_all(action="DESELECT")
    for o in [ROOT] + list(ROOT.children_recursive):
        o.hide_render = False
        o.hide_set(False)
        o.select_set(True)
    ROOT.rotation_euler = (0, 0, 0); ROOT.location = (0, 0, 0)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(A.glb), export_format="GLB", use_selection=True,
                              export_apply=True, export_cameras=False, export_lights=False)
    print("glb", A.glb)
    raise SystemExit(0)

# ---------------------------------------------------------------- прозрачные кадры для сайта-витрины
# coll — поза «три четверти» (как p34) на прозрачном фоне с тенью; turn — оборот 360° (кадры для прокрутки),
# последний кадр оборота совпадает с coll; fronthi — фронт крупно (для наезда на детали); back — задняя крышка без логотипа.
from bpy_extras.object_utils import world_to_camera_view
import json
TRANSP = ("coll", "turn", "fronthi", "back")
catcher = None
def transparent(on):
    global catcher
    scene.render.film_transparent = on
    scene.render.image_settings.file_format = "PNG" if on else "JPEG"
    scene.render.image_settings.color_mode = "RGBA" if on else "RGB"
    BACKDROP.visible_camera = not on          # фон остаётся в отражениях стали, но не в кадре
    BACKDROP.visible_shadow = not on          # и не затеняет ловушку тени
    if on and catcher is None:
        bm = bmesh.new(); bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=0.22)
        catcher = obj("ShadowCatcher", bm, M_PAPER, False)
        catcher.location.z = 0.0003
        catcher.is_shadow_catcher = True
    if catcher:
        catcher.hide_render = not on

TURN_F = A.frames
def pose_cam(yaw, tilt, elev, azim, fill, fstop=10):
    lo, hi = pose(yaw, tilt, 0.0)
    c = (lo + hi) / 2
    return lo, hi, c

ANCH = {"dial": (0, 0, 1.6), "date": (12.1, 0, 1.6), "bezel": (0, 19.2, 5.4), "crown": (26.3, 0, -0.4),
        "lug": (-12.0, 21.0, 2.4), "bracelet": (0, 40.0, -6.0), "clasp": (0, 0, -49.0),
        "back": (0, 0, -7.15), "back_r": (8.9, 0, -7.15)}
def anchors():
    bpy.context.view_layer.update()
    out = {}
    for k, v in ANCH.items():
        p = world_to_camera_view(scene, CAM, ROOT.matrix_world @ Vector(v))
        out[k] = [round(p.x, 4), round(1 - p.y, 4)]
    return out

def frame_cam():
    """Камера для coll/turn: как p34, но кадр шире, чтобы при обороте браслет не выходил за край."""
    lo, hi = pose(-30, 16, 0.0)
    c = (lo + hi) / 2
    aim((c.x, c.y, c.z), 14, -4, hi.z, 0.66, (0, 0.01), 11)

def render_to(path, w, h, samples):
    scene.render.resolution_x, scene.render.resolution_y = w, h
    scene.render.resolution_percentage = A.pct
    scene.cycles.samples = samples
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

ids = [x for x in A.only.split(",") if x] or list(PRODUCTS)
views = [x for x in A.views.split(",") if x]
AJ = os.path.join(OUT, "anchors.json")
anch = json.load(open(AJ)) if os.path.exists(AJ) else {}
for pid in ids:
    set_variant(PRODUCTS[pid])
    for v in views:
        if v not in TRANSP:
            transparent(False)
            w, h = shot(v)
            scene.render.resolution_x, scene.render.resolution_y = w, h
            scene.render.resolution_percentage = A.pct
            scene.render.filepath = os.path.join(OUT, "%s_%s.jpg" % (pid, v))
            bpy.ops.render.render(write_still=True)
            print("rendered", pid, v, flush=True)
            continue
        transparent(True)
        STONE.hide_render = True
        OB["Caseback_Logo"].hide_render = OB["Caseback_Serial"].hide_render = (v == "back")
        if v == "coll":
            frame_cam(); pose(-30, 16, 0.0)
            render_to(os.path.join(OUT, "%s_coll.png" % pid), 1000, 1250, A.samples)
            anch["coll"] = anchors()
        elif v == "turn":
            os.makedirs(os.path.join(OUT, "turn"), exist_ok=True)
            frame_cam()
            for i in range(TURN_F):
                yaw = -30 - 360 + 360 * i / (TURN_F - 1)
                pose(yaw, 16, 0.0)
                render_to(os.path.join(OUT, "turn", "%s_%03d.png" % (pid, i)), 800, 1000, A.samples)
                print("rendered", pid, "turn", i, flush=True)
        elif v == "fronthi":
            lo, hi = pose(0, 6, 0.0)
            c = (lo + hi) / 2
            aim((c.x, c.y, c.z), 5, 0, hi.z, 0.80, (0, 0.0), 12)
            render_to(os.path.join(OUT, "%s_fronthi.png" % pid), 1400, 1750, A.samples)
            anch["fronthi"] = anchors()
        elif v == "back":
            # без браслета: иначе замкнутый браслет закрывает крышку; голова часов крупно
            hid = [(o, o.hide_render) for o in OB if o.name.startswith(("Bracelet", "Clasp")) or "Oyster" in o.name]
            for o, _ in hid:
                o.hide_render = True
            lo, hi = pose(180, 6, 0.0)
            c = (lo + hi) / 2
            aim((c.x, c.y, c.z), 5, 0, hi.z, 0.66, (0, 0.0), 12)
            render_to(os.path.join(OUT, "%s_back.png" % pid), 1000, 1250, A.samples)
            anch["back"] = anchors()
            for o, h in hid:
                o.hide_render = h
        print("rendered", pid, v, flush=True)
        json.dump(anch, open(AJ, "w"), indent=1)
    OB["Caseback_Logo"].hide_render = OB["Caseback_Serial"].hide_render = False

if A.save_blend:
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "watch_photo.blend"), compress=True)
print("done")
