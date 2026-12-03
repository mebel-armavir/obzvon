"""Мужские часы из нержавеющей стали: процедурная модель + студийные рендеры (Blender 4.2, Cycles).

Запуск:  python watch_steel.py [--res 7680x4320] [--samples 96] [--views front,side,back,angle45] [--out DIR]
(через модуль bpy) или  blender -b -P watch_steel.py -- [те же ключи].
Сохраняет: watch_steel.blend, watch_steel.glb и рендеры watch_<вид>.jpg/.png.

Размеры в миллиметрах, всё прикреплено к пустышке «Watch» с масштабом 0.001 (часы 40 мм в реальном размере).
Корпус 40 мм, высота 12 мм, ширина браслета 21 → 17.5 мм. Каждое звено, каждая шпилька, каждая метка —
отдельный объект. Циферблат: серебристый «солнечный луч» (анизотропное отражение с радиальной касательной).
"""
import sys, os, math, argparse
import bpy, bmesh
from mathutils import Vector, Matrix, Euler

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:]
ap = argparse.ArgumentParser()
ap.add_argument("--res", default="1920x1080")
ap.add_argument("--samples", type=int, default=64)
ap.add_argument("--views", default="front,side,back,angle45")
ap.add_argument("--out", default=os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "watch"))
ap.add_argument("--no-render", action="store_true")
ap.add_argument("--fmt", default="JPEG")
A = ap.parse_args(argv)
OUT = os.path.abspath(A.out)
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- сцена
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
coll = scene.collection
ROOT = bpy.data.objects.new("Watch", None)
coll.objects.link(ROOT)
ROOT.scale = (0.001, 0.001, 0.001)

def link(obj, parent=ROOT):
    coll.objects.link(obj)
    obj.parent = parent
    return obj

def mesh_obj(name, bm, mat=None, parent=ROOT, smooth_angle=32):
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    link(ob, parent)
    if mat:
        me.materials.append(mat)
    if smooth_angle is not None:
        for p in me.polygons:
            p.use_smooth = True
        me.set_sharp_from_angle(angle=math.radians(smooth_angle))
    return ob

def bevel(ob, width, seg=3, angle=40):
    m = ob.modifiers.new("Bevel", "BEVEL")
    m.width = width
    m.segments = seg
    m.limit_method = "ANGLE"
    m.angle_limit = math.radians(angle)
    m.harden_normals = True
    m.miter_outer = "MITER_ARC"
    w = ob.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL")
    w.keep_sharp = True
    return ob

def revolve(name, prof, n=192, mat=None, axis_rot=None, rmod=None, closed=True, smooth_angle=34):
    """Тело вращения вокруг Z. prof: [(r, z), ...] по контуру. r == 0 -> полюс.
    rmod(i, j, r) -> новый радиус (для насечки)."""
    bm = bmesh.new()
    rings = []
    for j, (r, z) in enumerate(prof):
        if r <= 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
            continue
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            rr = rmod(i, j, r) if rmod else r
            ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
        rings.append(ring)
    m = len(rings)
    for j in range(m if closed else m - 1):
        A_, B_ = rings[j], rings[(j + 1) % m]
        if len(A_) == 1 and len(B_) == 1:
            continue
        for i in range(n):
            if len(A_) == 1:
                bm.faces.new((A_[0], B_[i], B_[(i + 1) % n]))
            elif len(B_) == 1:
                bm.faces.new((A_[i], A_[(i + 1) % n], B_[0]))
            else:
                bm.faces.new((A_[i], A_[(i + 1) % n], B_[(i + 1) % n], B_[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, mat, smooth_angle=smooth_angle)
    return ob

def box(name, sx, sy, sz, mat=None, loc=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * sx, v.co.y * sy, v.co.z * sz))
    ob = mesh_obj(name, bm, mat, smooth_angle=None)
    ob.location = loc
    return ob

def prism(name, outline, z0, z1, mat=None, smooth_angle=None):
    """Призма по контуру в XY (против часовой) от z0 до z1."""
    bm = bmesh.new()
    lo = [bm.verts.new((x, y, z0)) for x, y in outline]
    hi = [bm.verts.new((x, y, z1)) for x, y in outline]
    bm.faces.new(hi)
    bm.faces.new(list(reversed(lo)))
    k = len(outline)
    for i in range(k):
        bm.faces.new((lo[i], lo[(i + 1) % k], hi[(i + 1) % k], hi[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, mat, smooth_angle=smooth_angle)

# ---------------------------------------------------------------- материалы
def node_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    return m, nt, bsdf

STEEL = (0.80, 0.80, 0.81, 1)

def micro(nt, bsdf, rough_lo, rough_hi, scratch=0.10, bump=0.015, scale=1.0):
    """Микронеровности, разброс шероховатости и тонкие царапины (рёбра Вороного)."""
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 3.0 * scale
    noise.inputs["Detail"].default_value = 8
    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = rough_lo
    mr.inputs["To Max"].default_value = rough_hi
    nt.links.new(noise.outputs["Fac"], mr.inputs["Value"])
    # царапины
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.feature = "DISTANCE_TO_EDGE"
    vor.inputs["Scale"].default_value = 0.9 * scale
    vor.inputs["Randomness"].default_value = 1.0
    mp = nt.nodes.new("ShaderNodeMapping")
    mp.inputs["Scale"].default_value = (1.0, 7.0, 1.0)
    mp.inputs["Rotation"].default_value = (0.3, 0.2, 0.7)
    nt.links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nt.links.new(mp.outputs["Vector"], vor.inputs["Vector"])
    sc = nt.nodes.new("ShaderNodeMapRange")
    sc.inputs["From Min"].default_value = 0.0
    sc.inputs["From Max"].default_value = 0.012
    sc.inputs["To Min"].default_value = scratch
    sc.inputs["To Max"].default_value = 0.0
    nt.links.new(vor.outputs["Distance"], sc.inputs["Value"])
    add = nt.nodes.new("ShaderNodeMath")
    add.operation = "ADD"
    add.use_clamp = True
    nt.links.new(mr.outputs[0], add.inputs[0])
    nt.links.new(sc.outputs[0], add.inputs[1])
    nt.links.new(add.outputs[0], bsdf.inputs["Roughness"])
    # микрорельеф
    n2 = nt.nodes.new("ShaderNodeTexNoise")
    n2.inputs["Scale"].default_value = 120.0 * scale
    n2.inputs["Detail"].default_value = 4
    nt.links.new(tc.outputs["Object"], n2.inputs["Vector"])
    bp = nt.nodes.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = bump
    bp.inputs["Distance"].default_value = 0.002
    nt.links.new(n2.outputs["Fac"], bp.inputs["Height"])
    bp2 = nt.nodes.new("ShaderNodeBump")
    bp2.inputs["Strength"].default_value = bump * 2
    bp2.inputs["Distance"].default_value = 0.002
    nt.links.new(sc.outputs[0], bp2.inputs["Height"])
    nt.links.new(bp.outputs[0], bp2.inputs["Normal"])
    nt.links.new(bp2.outputs[0], bsdf.inputs["Normal"])

def steel_polished():
    m, nt, b = node_mat("Steel_Polished")
    b.inputs["Base Color"].default_value = STEEL
    b.inputs["Metallic"].default_value = 1.0
    micro(nt, b, 0.035, 0.075, scratch=0.10, bump=0.01)
    return m

def steel_brushed(axis="X", name="Steel_Brushed"):
    m, nt, b = node_mat(name)
    b.inputs["Base Color"].default_value = (0.74, 0.745, 0.75, 1)
    b.inputs["Metallic"].default_value = 1.0
    b.inputs["Anisotropic"].default_value = 0.85
    t = nt.nodes.new("ShaderNodeTangent")
    t.direction_type = "RADIAL"
    t.axis = axis
    nt.links.new(t.outputs[0], b.inputs["Tangent"])
    micro(nt, b, 0.20, 0.30, scratch=0.08, bump=0.02)
    return m

def dial_sunburst():
    m, nt, b = node_mat("Dial_Sunburst")
    b.inputs["Base Color"].default_value = (0.88, 0.885, 0.9, 1)
    b.inputs["Metallic"].default_value = 1.0
    b.inputs["Anisotropic"].default_value = 0.95
    t = nt.nodes.new("ShaderNodeTangent")
    t.direction_type = "RADIAL"
    t.axis = "Z"
    nt.links.new(t.outputs[0], b.inputs["Tangent"])
    # тонкие радиальные штрихи: шум по углу
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])
    at = nt.nodes.new("ShaderNodeMath")
    at.operation = "ARCTAN2"
    nt.links.new(sep.outputs[1], at.inputs[0])
    nt.links.new(sep.outputs[0], at.inputs[1])
    comb = nt.nodes.new("ShaderNodeCombineXYZ")
    mul = nt.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY"
    mul.inputs[1].default_value = 260.0
    nt.links.new(at.outputs[0], mul.inputs[0])
    nt.links.new(mul.outputs[0], comb.inputs[0])
    nz = nt.nodes.new("ShaderNodeTexNoise")
    nz.inputs["Scale"].default_value = 1.0
    nz.inputs["Detail"].default_value = 3
    nt.links.new(comb.outputs[0], nz.inputs["Vector"])
    mr = nt.nodes.new("ShaderNodeMapRange")
    mr.inputs["To Min"].default_value = 0.09
    mr.inputs["To Max"].default_value = 0.17
    nt.links.new(nz.outputs["Fac"], mr.inputs["Value"])
    nt.links.new(mr.outputs[0], b.inputs["Roughness"])
    bp = nt.nodes.new("ShaderNodeBump")
    bp.inputs["Strength"].default_value = 0.05
    bp.inputs["Distance"].default_value = 0.002
    nt.links.new(nz.outputs["Fac"], bp.inputs["Height"])
    nt.links.new(bp.outputs[0], b.inputs["Normal"])
    return m

def print_ink(name="Print_Ink", col=(0.025, 0.027, 0.03, 1), rough=0.45):
    m, nt, b = node_mat(name)
    b.inputs["Base Color"].default_value = col
    b.inputs["Roughness"].default_value = rough
    return m

def glass():
    m, nt, b = node_mat("Sapphire_Glass")
    b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    b.inputs["Roughness"].default_value = 0.0
    b.inputs["Transmission Weight"].default_value = 1.0
    b.inputs["IOR"].default_value = 1.76
    # лёгкое просветляющее покрытие: голубоватый отблеск
    b.inputs["Coat Weight"].default_value = 0.0
    b.inputs["Specular Tint"].default_value = (0.86, 0.92, 1.0, 1)
    return m

def engraved():
    m, nt, b = node_mat("Steel_Engraved")
    b.inputs["Base Color"].default_value = (0.45, 0.45, 0.46, 1)
    b.inputs["Metallic"].default_value = 1.0
    b.inputs["Roughness"].default_value = 0.55
    return m

M_POL = steel_polished()
M_BRU = steel_brushed("X")
M_BRUZ = steel_brushed("Z", "Steel_Brushed_Circular")
M_DIAL = dial_sunburst()
M_INK = print_ink()
M_RED = print_ink("Print_Accent", (0.55, 0.05, 0.04, 1), 0.4)
M_GLASS = glass()
M_ENG = engraved()
M_GASKET = print_ink("Gasket", (0.01, 0.01, 0.01, 1), 0.6)

# ---------------------------------------------------------------- корпус
case = revolve("Case_Middle", [
    (17.3, -4.4), (18.6, -4.4), (19.6, -4.0), (20.3, -3.1), (20.55, -1.6), (20.55, 1.6),
    (20.3, 2.55), (19.8, 2.95), (17.3, 2.95), (17.3, 1.4), (17.05, 1.4), (17.05, -4.4)], mat=M_POL)

bezel = revolve("Bezel", [
    (19.75, 2.9), (19.95, 3.25), (19.85, 3.75), (19.35, 4.3), (18.5, 4.68), (17.4, 4.8),
    (16.85, 4.72), (16.75, 4.4), (16.75, 2.9)], mat=M_POL, smooth_angle=60)

crystal = revolve("Crystal", [
    (0, 4.95), (8.0, 4.93), (14.5, 4.82), (16.6, 4.62), (16.78, 4.45), (16.78, 3.15), (0, 3.15)],
    n=192, mat=M_GLASS, smooth_angle=50)

gasket = revolve("Crystal_Gasket", [(16.78, 3.0), (17.3, 3.0), (17.3, 4.5), (16.78, 4.5)], mat=M_GASKET)

# задняя крышка: ступени, гладкий центр, круговая сатинировка
back = revolve("Caseback", [
    (0, -6.25), (9.2, -6.25), (9.45, -6.15), (13.6, -6.0), (13.9, -5.75), (16.2, -5.55),
    (16.6, -5.2), (17.25, -4.75), (17.25, -4.35), (0, -4.35)], mat=M_BRUZ, smooth_angle=30)
back_center = revolve("Caseback_Medallion", [(0, -6.3), (9.1, -6.3), (9.1, -6.2), (0, -6.2)], mat=M_POL)
# насечки для ключа на крышке (отдельные выемки-рёбра)
for i in range(6):
    a = i * math.pi / 3 + math.pi / 6
    ob = box("Caseback_Notch_%d" % i, 2.6, 1.1, 0.5, M_ENG, (15.1 * math.cos(a), 15.1 * math.sin(a), -5.55))
    ob.rotation_euler = (0, 0, a)
    bevel(ob, 0.2, 2)

# ушки
def lug(name, sx, sy):
    pts = []
    # профиль сбоку (y, z_top, z_bot)
    st = [(14.0, 2.5, -3.6), (17.0, 2.45, -3.4), (20.0, 2.1, -3.0), (23.0, 1.4, -2.5), (24.8, 0.9, -2.2)]
    bm = bmesh.new()
    xs = (11.05, 14.4)
    grid = []
    for (y, zt, zb) in st:
        row = [bm.verts.new((sx * xs[0], sy * y, zb)), bm.verts.new((sx * xs[1], sy * y, zb)),
               bm.verts.new((sx * xs[1], sy * y, zt)), bm.verts.new((sx * xs[0], sy * y, zt))]
        grid.append(row)
    for k in range(len(st) - 1):
        a_, b_ = grid[k], grid[k + 1]
        for i in range(4):
            bm.faces.new((a_[i], a_[(i + 1) % 4], b_[(i + 1) % 4], b_[i]))
    bm.faces.new(grid[0][::-1])
    bm.faces.new(grid[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, M_BRU, smooth_angle=None)
    bevel(ob, 0.55, 4, 30)
    return ob

for sx in (1, -1):
    for sy in (1, -1):
        lug("Lug_%s%s" % ("R" if sx > 0 else "L", "T" if sy > 0 else "B"), sx, sy)

# заводная головка с насечкой (ось +X)
def crown_rmod(i, j, r):
    return r * (0.955 if (i % 4 in (2, 3)) and 2 <= j <= 5 else 1.0)
crown = revolve("Crown", [
    (0, 25.2), (2.2, 25.2), (2.75, 25.0), (3.05, 24.6), (3.1, 24.3), (3.1, 22.6), (3.05, 22.3),
    (2.8, 22.0), (1.6, 21.9), (1.6, 21.5), (0, 21.5)], n=160, mat=M_POL, rmod=crown_rmod, smooth_angle=40)
crown.rotation_euler = (0, math.radians(90), 0)
crown_cap = revolve("Crown_Logo_Ring", [(0, 25.22), (1.4, 25.22), (1.4, 25.25), (0, 25.25)], mat=M_BRUZ)
crown_cap.rotation_euler = (0, math.radians(90), 0)
tube = revolve("Crown_Tube", [(1.15, 20.2), (1.65, 20.2), (1.65, 21.6), (1.15, 21.6)], mat=M_POL)
tube.rotation_euler = (0, math.radians(90), 0)
# стержень головки уходит в корпус (без «плавающих» частей)
stem = revolve("Crown_Stem", [(0, 17.0), (0.45, 17.0), (0.45, 21.6), (0, 21.6)], n=32, mat=M_POL)
stem.rotation_euler = (0, math.radians(90), 0)

# ---------------------------------------------------------------- циферблат
dial = revolve("Dial", [(0, 1.42), (17.0, 1.42), (17.05, 1.3), (17.05, 0.6), (0, 0.6)], n=256, mat=M_DIAL)
flange = revolve("Dial_Flange", [(15.9, 1.42), (16.75, 2.9), (17.05, 2.9), (17.05, 1.42)], n=192, mat=M_DIAL)

DZ = 1.42
def dial_xy(r, deg):
    a = math.radians(90 - deg)
    return r * math.cos(a), r * math.sin(a)

# минутная разметка (печать)
for i in range(60):
    long_ = i % 5 == 0
    L = 0.95 if long_ else 0.55
    W = 0.16 if long_ else 0.09
    x, y = dial_xy(15.55 - L / 2, i * 6)
    ob = box("Minute_Track_%02d" % i, W, L, 0.012, M_INK, (x, y, DZ + 0.006))
    ob.rotation_euler = (0, 0, math.radians(-i * 6))

# прикладные часовые метки: прямоугольные, с гранями
def index_marker(name, w, l, h, x, y, rot):
    bm = bmesh.new()
    # верх с продольным ребром (зеркальная грань)
    hw, hl = w / 2, l / 2
    vb = [bm.verts.new(c) for c in [(-hw, -hl, 0), (hw, -hl, 0), (hw, hl, 0), (-hw, hl, 0)]]
    vt = [bm.verts.new(c) for c in [(-hw, -hl, h * 0.8), (hw, -hl, h * 0.8), (hw, hl, h * 0.8), (-hw, hl, h * 0.8)]]
    rf, rb = bm.verts.new((0, -hl, h)), bm.verts.new((0, hl, h))
    bm.faces.new(vb[::-1])
    bm.faces.new((vb[0], vb[1], vt[1], vt[0]))
    bm.faces.new((vb[1], vb[2], vt[2], vt[1]))
    bm.faces.new((vb[2], vb[3], vt[3], vt[2]))
    bm.faces.new((vb[3], vb[0], vt[0], vt[3]))
    bm.faces.new((vt[0], vt[1], rf))
    bm.faces.new((vt[1], vt[2], rb, rf))
    bm.faces.new((vt[2], vt[3], rb))
    bm.faces.new((vt[3], vt[0], rf, rb))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, M_POL, smooth_angle=None)
    ob.location = (x, y, DZ)
    ob.rotation_euler = (0, 0, rot)
    bevel(ob, 0.06, 2, 20)
    return ob

for h in range(12):
    deg = h * 30
    if h == 0:
        for off in (-0.85, 0.85):
            x, y = dial_xy(12.6, 0)
            index_marker("Index_12_%s" % ("L" if off < 0 else "R"), 1.15, 4.2, 0.5, x + off, y, 0)
        continue
    x, y = dial_xy(12.8, deg)
    index_marker("Index_%02d" % h, 1.2, 4.0 if h % 3 == 0 else 3.4, 0.5, x, y, math.radians(-deg))

# надписи (вымышленная марка) — печать на циферблате
def text_obj(name, s, size, mat, loc, rot=(0, 0, 0), extrude=0.01, font_bold=False, spacing=1.0, align="CENTER"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = s
    cu.size = size
    cu.extrude = extrude
    cu.align_x = align
    cu.align_y = "CENTER"
    cu.space_character = spacing
    ob = bpy.data.objects.new(name, cu)
    link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    cu.materials.append(mat)
    return ob

text_obj("Dial_Brand", "SEKUNDA", 1.55, M_INK, (0, 6.6, DZ + 0.012), spacing=1.25)
text_obj("Dial_Sub", "AUTOMATIC", 0.82, M_INK, (0, -6.2, DZ + 0.012), spacing=1.35)
text_obj("Dial_Sub2", "CHRONOMETER  ·  100 M", 0.55, M_INK, (0, -7.5, DZ + 0.012), spacing=1.2)

# ---------------------------------------------------------------- стрелки
def hand(name, stations, thick, ridge, z, deg, mat=M_POL):
    """stations: [(y, halfwidth)] вдоль стрелки (от хвоста к острию). Сверху — две грани с продольным ребром."""
    bm = bmesh.new()
    rows = []
    for y, hw in stations:
        rows.append([bm.verts.new((-hw, y, 0)), bm.verts.new((hw, y, 0)),
                     bm.verts.new((hw, y, thick)), bm.verts.new((0, y, thick + ridge)), bm.verts.new((-hw, y, thick))])
    for k in range(len(rows) - 1):
        a_, b_ = rows[k], rows[k + 1]
        for i in range(5):
            bm.faces.new((a_[i], a_[(i + 1) % 5], b_[(i + 1) % 5], b_[i]))
    bm.faces.new(rows[0][::-1])
    bm.faces.new(rows[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, mat, smooth_angle=None)
    ob.location = (0, 0, z)
    ob.rotation_euler = (0, 0, math.radians(-deg))
    bevel(ob, 0.03, 1, 25)
    return ob

H, Mi, S = 10, 9, 36  # 10:09:36 — классическая витринная позиция
deg_h = (H % 12) * 30 + Mi * 0.5
deg_m = Mi * 6 + S * 0.1
deg_s = S * 6
hand("Hand_Hour", [(-1.6, 0.75), (0, 0.85), (7.6, 0.72), (8.9, 0.02)], 0.28, 0.14, 1.95, deg_h)
hand("Hand_Minute", [(-2.0, 0.65), (0, 0.7), (13.6, 0.5), (14.8, 0.02)], 0.24, 0.12, 2.3, deg_m)
hand("Hand_Second", [(-4.4, 0.32), (-1.0, 0.16), (0, 0.13), (14.6, 0.07), (15.4, 0.02)], 0.12, 0.05, 2.62, deg_s)
# противовес секундной
cw = revolve("Hand_Second_Counterweight", [(0, 2.62), (0.55, 2.62), (0.55, 2.79), (0, 2.79)], n=48, mat=M_POL)
x, y = dial_xy(-3.6, deg_s)
cw.location = (x, y, 0)
# ось и колпачок
revolve("Hand_Pinion", [(0, 1.42), (0.45, 1.42), (0.45, 2.62), (0, 2.62)], n=48, mat=M_POL)
revolve("Hand_Cap", [(0, 2.95), (0.55, 2.93), (0.75, 2.82), (0.78, 2.62), (0, 2.62)], n=64, mat=M_POL)

# ---------------------------------------------------------------- браслет
# Путь: прямой участок, затем плавная дуга вниз. s — длина пути от центра корпуса по Y.
ZC = -0.9      # ось звеньев
S0, R = 34.0, 42.0

def path(s):
    if s <= S0:
        return Vector((0, s, ZC)), 0.0
    th = (s - S0) / R
    return Vector((0, S0 + R * math.sin(th), ZC - R * (1 - math.cos(th)))), th

def place(ob, s, side):
    p, th = path(s)
    ob.location = (p.x, side * p.y, p.z)
    ob.rotation_euler = (-side * th, 0, 0)

def link_piece(name, w, l, t, mat, chamfer=0.35):
    """Звено: скруглённый брусок, слегка выпуклый сверху."""
    bm = bmesh.new()
    nx, ny = 8, 4
    # выпуклая верхняя поверхность: z_top = t/2 + crown*(1-(x/hw)^2)
    crown_h = 0.18
    hw, hl = w / 2, l / 2
    top, bot = [], []
    for j in range(ny + 1):
        yy = -hl + l * j / ny
        rt, rb = [], []
        for i in range(nx + 1):
            xx = -hw + w * i / nx
            rt.append(bm.verts.new((xx, yy, t / 2 + crown_h * (1 - (xx / hw) ** 2))))
            rb.append(bm.verts.new((xx, yy, -t / 2)))
        top.append(rt)
        bot.append(rb)
    for j in range(ny):
        for i in range(nx):
            bm.faces.new((top[j][i], top[j][i + 1], top[j + 1][i + 1], top[j + 1][i]))
            bm.faces.new((bot[j][i], bot[j + 1][i], bot[j + 1][i + 1], bot[j][i + 1]))
    for i in range(nx):
        bm.faces.new((bot[0][i], bot[0][i + 1], top[0][i + 1], top[0][i]))
        bm.faces.new((top[ny][i], top[ny][i + 1], bot[ny][i + 1], bot[ny][i]))
    for j in range(ny):
        bm.faces.new((bot[j][0], top[j][0], top[j + 1][0], bot[j + 1][0]))
        bm.faces.new((top[j][nx], bot[j][nx], bot[j + 1][nx], top[j + 1][nx]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, mat, smooth_angle=None)
    bevel(ob, chamfer, 4, 35)
    return ob

def pin(name, length, s, side, r=0.55):
    ob = revolve(name, [(0, -length / 2), (r, -length / 2), (r, length / 2), (0, length / 2)], n=24, mat=M_POL)
    ob.rotation_euler = (0, math.radians(90), 0)
    holder = bpy.data.objects.new(name + "_Pivot", None)
    link(holder)
    ob.parent = holder
    place(holder, s, side)
    holder.location.z -= 0.0
    return ob

PITCH, GAP, THICK = 7.1, 0.32, 2.5
END0 = 20.4   # торец концевого звена прижат к корпусу

def bracelet_half(side, n_rows, tag):
    # концевое (цельное) звено между ушками
    end_len = 8.4
    e = link_piece("Bracelet_%s_EndLink" % tag, 21.9, end_len, 2.9, M_BRU, 0.45)
    place(e, END0 + end_len / 2, side)
    # шпилька в ушках (пружинный штифт), входит в ушки
    pin("Bracelet_%s_SpringBar" % tag, 26.0, 22.4, side, 0.6)
    s = END0 + end_len + GAP
    pin("Bracelet_%s_Pin_00" % tag, 21.0, s - GAP / 2, side)
    for i in range(n_rows):
        w = max(17.6, 21.6 - i * 0.42)
        wc = w * 0.36
        ws = (w - wc - 2 * GAP) / 2
        mid = s + PITCH / 2 - GAP / 2
        c = link_piece("Bracelet_%s_Link_%02d_Center" % (tag, i + 1), wc, PITCH - GAP, THICK + 0.15, M_POL, 0.4)
        place(c, mid, side)
        for sgn, nm in ((-1, "L"), (1, "R")):
            o = link_piece("Bracelet_%s_Link_%02d_%s" % (tag, i + 1, nm), ws, PITCH - GAP, THICK, M_BRU, 0.35)
            place(o, mid, side)
            o.location.x = sgn * (wc / 2 + GAP + ws / 2)
            # x-смещение в локальных координатах звена совпадает с мировым (поворот только вокруг X)
        s += PITCH
        pin("Bracelet_%s_Pin_%02d" % (tag, i + 1), w - 0.5, s - GAP / 2, side)
    return s, w

s_top, w_top = bracelet_half(1, 7, "12")
s_bot, w_bot = bracelet_half(-1, 7, "06")
# застёжка: крышка на верхней половине, язычок на нижней
cl = link_piece("Clasp_Cover", w_top + 0.4, 24.0, 3.1, M_BRU, 0.6)
place(cl, s_top + 12.0, 1)
cl_logo = link_piece("Clasp_Cover_Polished_Plate", 7.0, 5.0, 3.2, M_POL, 0.5)
place(cl_logo, s_top + 15.0, 1)
pin("Clasp_Hinge_Pin", w_top - 0.5, s_top - GAP / 2 + 0.2, 1)
tg = link_piece("Clasp_Tongue", w_bot - 1.0, 14.0, 2.3, M_BRU, 0.5)
place(tg, s_bot + 7.0, -1)
pin("Clasp_Tongue_Pin", w_bot - 0.5, s_bot - GAP / 2 + 0.2, -1)

# гравировка на задней крышке: буквы строятся как при взгляде сверху, затем вся группа переворачивается
ENG = bpy.data.objects.new("Caseback_Engraving", None)
link(ENG)
ENG.location = (0, 0, -6.1)
ENG.rotation_euler = (0, math.pi, 0)
ring_txt = "STAINLESS STEEL  ·  SAPPHIRE CRYSTAL  ·  WATER RESISTANT 100 M  ·  AUTOMATIC  ·  "
nchar = len(ring_txt)
for i, ch in enumerate(ring_txt):
    if ch == " ":
        continue
    a = math.pi / 2 - 2 * math.pi * i / nchar
    ob = text_obj("Caseback_Engraving_%02d" % i, ch, 0.95, M_ENG, (11.55 * math.cos(a), 11.55 * math.sin(a), -0.03),
                  rot=(0, 0, a - math.pi / 2), extrude=0.035)
    ob.parent = ENG
for nm, txt, size, y in (("Caseback_Logo", "SEKUNDA", 1.6, 1.3), ("Caseback_Serial", "N° 0407 / 1000", 0.8, -1.9)):
    ob = text_obj(nm, txt, size, M_ENG, (0, y, -0.21), extrude=0.02, spacing=1.3)
    ob.parent = ENG

# ---------------------------------------------------------------- свет и фон
scene.render.engine = "CYCLES"
cy = scene.cycles
cy.device = "CPU"
cy.samples = A.samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = 0.015
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.max_bounces = 16
cy.glossy_bounces = 10
cy.transmission_bounces = 12
cy.diffuse_bounces = 3
cy.caustics_reflective = False
cy.caustics_refractive = False
cy.blur_glossy = 0.5
scene.render.film_transparent = False
scene.view_settings.view_transform = "AgX"
try:
    scene.view_settings.look = "AgX - Medium High Contrast"
except TypeError:
    pass
scene.render.use_persistent_data = True

world = bpy.data.worlds.new("Studio")
scene.world = world
world.use_nodes = True
wn = world.node_tree
wn.nodes.clear()
wo = wn.nodes.new("ShaderNodeOutputWorld")
lp = wn.nodes.new("ShaderNodeLightPath")
bg_cam = wn.nodes.new("ShaderNodeBackground")
bg_cam.inputs["Color"].default_value = (0.62, 0.62, 0.625, 1)   # светло-серый фон в кадре
bg_ref = wn.nodes.new("ShaderNodeBackground")
# в отражениях — тёмно-серая студия с мягким градиентом сверху (контраст для стали)
grad_tc = wn.nodes.new("ShaderNodeTexCoord")
sepw = wn.nodes.new("ShaderNodeSeparateXYZ")
wn.links.new(grad_tc.outputs["Generated"], sepw.inputs[0])
ramp = wn.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.45
ramp.color_ramp.elements[0].color = (0.004, 0.004, 0.005, 1)
ramp.color_ramp.elements[1].position = 1.0
ramp.color_ramp.elements[1].color = (0.16, 0.16, 0.165, 1)
wn.links.new(sepw.outputs[2], ramp.inputs[0])
wn.links.new(ramp.outputs[0], bg_ref.inputs["Color"])
mix = wn.nodes.new("ShaderNodeMixShader")
wn.links.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
wn.links.new(bg_ref.outputs[0], mix.inputs[1])
wn.links.new(bg_cam.outputs[0], mix.inputs[2])
wn.links.new(mix.outputs[0], wo.inputs[0])

RIG = bpy.data.objects.new("LightRig", None)
coll.objects.link(RIG)

def area(name, size, size_y, loc, power, target=(0, 0, 0), color=(1, 1, 1), spread=180):
    ld = bpy.data.lights.new(name, "AREA")
    ld.shape = "RECTANGLE"
    ld.size, ld.size_y = size, size_y
    ld.energy = power
    ld.color = color
    ld.spread = math.radians(spread)
    ob = bpy.data.objects.new(name, ld)
    coll.objects.link(ob)
    ob.parent = RIG
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    return ob

# большой софтбокс сверху-слева, две вертикальные полосы по бокам, контровой сзади, мягкий заполняющий снизу-справа
LK = 0.09
area("Key_Softbox", 0.45, 0.45, (-0.36, 0.22, 0.38), 6 * LK)
area("Top_Strip", 0.008, 0.6, (-0.03, 0.0, 0.95), 0.6 * LK)
area("Top_Strip_2", 0.004, 0.6, (0.045, 0.0, 0.95), 0.25 * LK)
area("Strip_Left", 0.06, 0.8, (-0.42, -0.08, 0.16), 4.5 * LK)
area("Strip_Right", 0.06, 0.8, (0.42, 0.04, 0.2), 5 * LK)
area("Rim_Back", 0.7, 0.1, (0.0, 0.48, 0.22), 3.5 * LK)
area("Fill_Low", 0.5, 0.25, (0.28, -0.42, 0.08), 1.6 * LK, color=(0.96, 0.98, 1.0))

# ---------------------------------------------------------------- камера
cam_d = bpy.data.cameras.new("Camera")
cam_d.lens = 100
cam_d.sensor_width = 36
cam_d.dof.use_dof = True
cam_d.dof.aperture_fstop = 11
cam_d.clip_start = 0.01
cam_d.clip_end = 20
CAM = bpy.data.objects.new("Camera", cam_d)
coll.objects.link(CAM)
scene.camera = CAM
# мягкий отражатель за камерой (чуть ниже): даёт светлые градиенты на скруглениях стали
cd_ = bpy.data.lights.new("Camera_Card", "AREA")
cd_.shape = "RECTANGLE"
cd_.size, cd_.size_y = 0.5, 0.18
cd_.energy = 0.5 * LK
cd_.spread = math.radians(120)
CARD = bpy.data.objects.new("Camera_Card", cd_)
coll.objects.link(CARD)
CARD.parent = CAM
CARD.location = (0, -0.12, 0.06)
CARD.rotation_euler = (math.radians(-12), 0, 0)
TGT = bpy.data.objects.new("CamTarget", None)
coll.objects.link(TGT)
tr = CAM.constraints.new("TRACK_TO")
tr.target = TGT
tr.track_axis = "TRACK_NEGATIVE_Z"
tr.up_axis = "UP_Y"
cam_d.dof.focus_object = TGT

VIEWS = {
    # (камера, цель, поворот часов, поворот света, фокусное)
    "front":   ((0.0, -0.0001, 0.31), (0, 0, 0.0), (0, 0, 0), 0, 100),
    "back":    ((0.0, -0.0001, 0.31), (0, 0, 0.0), (0, math.pi, 0), 0, 100),
    "side":    ((0.36, 0.0, 0.035), (0, 0, -0.008), (0, 0, 0), math.radians(-90), 100),
    "angle45": ((0.13, -0.21, 0.247), (0, 0.0, -0.003), (0, 0, 0), math.radians(-30), 120),
}

def setup_view(v):
    cpos, tpos, wrot, lrot, lens = VIEWS[v]
    CAM.location = cpos
    TGT.location = tpos
    ROOT.rotation_euler = wrot
    RIG.rotation_euler = (0, 0, lrot)
    cam_d.lens = lens
    cd_.energy = 0.0 if v in ("front", "back") else 0.5 * LK
    if v in ("front", "back"):
        tr.up_axis = "UP_Y"
    else:
        tr.up_axis = "UP_Y"

# ---------------------------------------------------------------- сохранение
w_, h_ = [int(x) for x in A.res.lower().split("x")]
scene.render.resolution_x, scene.render.resolution_y = w_, h_
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = A.fmt
if A.fmt == "JPEG":
    scene.render.image_settings.quality = 93
scene.render.image_settings.color_mode = "RGB"
setup_view("angle45")
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "watch_steel.blend"), compress=True)

def export_glb():
    try:
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "watch_steel.glb"), export_format="GLB",
                                  use_selection=False, export_apply=True, export_cameras=False, export_lights=False)
    except Exception as ex:
        print("GLB export failed:", ex)

if not A.no_render:
    for v in [x for x in A.views.split(",") if x]:
        setup_view(v)
        ext = ".jpg" if A.fmt == "JPEG" else ".png"
        scene.render.filepath = os.path.join(OUT, "watch_%s%s" % (v, ext))
        bpy.ops.render.render(write_still=True)
        print("rendered", v, flush=True)

setup_view("front")
ROOT.rotation_euler = (0, 0, 0)
export_glb()
print("done")
