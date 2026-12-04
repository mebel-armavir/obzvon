"""Объёмные мужские часы (рифлёный безель, лупа над датой, застёгнутый браслет «юбилей»):
процедурная модель + студийные рендеры (Blender 4.2, Cycles). Основа: watch_steel.py.

Запуск:  python watch_steel.py [--res 7680x4320] [--samples 96] [--views front,side,back,angle45] [--out DIR]
(через модуль bpy) или  blender -b -P watch_steel.py -- [те же ключи].
Сохраняет: watch_lux.blend, watch_lux.glb и рендеры watch_<вид>.jpg/.png.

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

def dial_sunburst(col=(0.88, 0.885, 0.9, 1), name="Dial_Sunburst"):
    m, nt, b = node_mat(name)
    b.inputs["Base Color"].default_value = col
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
M_INK = print_ink()
M_RED = print_ink("Print_Accent", (0.55, 0.05, 0.04, 1), 0.4)
M_GLASS = glass()
M_ENG = engraved()
M_GASKET = print_ink("Gasket", (0.01, 0.01, 0.01, 1), 0.6)

# ---------------------------------------------------------------- материалы (дополнительно)
M_DIAL = dial_sunburst((0.30, 0.315, 0.335, 1), "Dial_Slate")
M_LUME = print_ink("Lume", (0.88, 0.89, 0.86, 1), 0.35)
M_WHITE = print_ink("Date_Disc", (0.93, 0.93, 0.91, 1), 0.45)
M_PRINT_W = print_ink("Print_White", (0.85, 0.86, 0.87, 1), 0.4)

# ---------------------------------------------------------------- корпус: «устрица» с ушками из одного куска
R_CASE, XI, XO, TIP = 20.5, 10.1, 13.9, 24.2

def case_outline():
    q = []
    a_o = math.atan2(math.sqrt(R_CASE ** 2 - XO ** 2), XO)
    for k in range(25):
        a = a_o * k / 24
        q.append((R_CASE * math.cos(a), R_CASE * math.sin(a)))
    y_o = math.sqrt(R_CASE ** 2 - XO ** 2)
    rc = 0.9
    for k in range(1, 8):
        q.append((XO, y_o + (TIP - rc - y_o) * k / 7))
    for k in range(1, 6):
        a = math.pi / 2 * k / 5
        q.append((XO - rc + rc * math.cos(a), TIP - rc + rc * math.sin(a)))
    for k in range(1, 5):
        q.append((XO - rc - (XO - XI - 2 * rc) * k / 4, TIP))
    for k in range(1, 6):
        a = math.pi / 2 + math.pi / 2 * k / 5
        q.append((XI + rc + rc * math.cos(a), TIP - rc + rc * math.sin(a)))
    y_i = math.sqrt(R_CASE ** 2 - XI ** 2)
    for k in range(1, 8):
        q.append((XI, TIP - rc - (TIP - rc - y_i) * k / 7))
    a_i = math.atan2(y_i, XI)
    for k in range(1, 13):
        a = a_i + (math.pi / 2 - a_i) * k / 12
        q.append((R_CASE * math.cos(a), R_CASE * math.sin(a)))
    q2 = [(-x, y) for x, y in reversed(q[:-1])]
    top = q + q2[1:]
    bot = [(x, -y) for x, y in reversed(top[1:-1])]
    return top + bot

def offset_poly(pts, d):
    n = len(pts)
    out = []
    for i in range(n):
        x0, y0 = pts[i - 1]; x1, y1 = pts[i]; x2, y2 = pts[(i + 1) % n]
        e1 = Vector((x1 - x0, y1 - y0)).normalized(); e2 = Vector((x2 - x1, y2 - y1)).normalized()
        n1 = Vector((-e1.y, e1.x)); n2 = Vector((-e2.y, e2.x))
        nn = (n1 + n2).normalized()
        out.append((x1 + nn.x * d, y1 + nn.y * d))
    return out

def z_top(y):
    y = abs(y)
    return 3.3 if y <= 17.0 else 3.3 - (y - 17.0) / (TIP - 17.0) * 1.7
def z_bot(y):
    y = abs(y)
    return -4.4 if y <= 17.5 else -4.4 + (y - 17.5) / (TIP - 17.5) * 1.9

def build_case():
    P = case_outline()
    rings_def = [(0.75, "b", 0.0), (0.0, "b", 0.6), (0.0, "t", -0.7), (0.65, "t", 0.0)]
    bm = bmesh.new()
    rings = []
    for inset, which, dz in rings_def:
        pts = offset_poly(P, inset) if inset else P
        ring = []
        for (x, y), (ox, oy) in zip(pts, P):
            z = (z_bot(oy) + dz) if which == "b" else (z_top(oy) + dz)
            ring.append(bm.verts.new((x, y, z)))
        rings.append(ring)
    n = len(P)
    side_faces = []
    for j in range(len(rings) - 1):
        for i in range(n):
            f = bm.faces.new((rings[j][i], rings[j][(i + 1) % n], rings[j + 1][(i + 1) % n], rings[j + 1][i]))
            side_faces.append(f)
    # внутренние кольца (посадка безеля сверху, крышки снизу)
    m = 256
    def circ(r, z):
        return [bm.verts.new((r * math.cos(2 * math.pi * k / m), r * math.sin(2 * math.pi * k / m), z)) for k in range(m)]
    in_top = circ(18.2, 3.3)
    in_mid = circ(17.6, 1.0)
    in_bot = circ(17.6, -4.4)
    for A_, B_ in ((in_top, in_mid), (in_mid, in_bot)):
        for k in range(m):
            bm.faces.new((A_[(k + 1) % m], A_[k], B_[k], B_[(k + 1) % m]))
    edges = []
    def loop_edges(lp):
        out = []
        for k in range(len(lp)):
            pr = (lp[k], lp[(k + 1) % len(lp)])
            out.append(bm.edges.get(pr) or bm.edges.new(pr))
        return out
    top_edges = loop_edges(rings[-1]) + loop_edges(in_top)
    res_t = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=top_edges)
    bot_edges = loop_edges(rings[0]) + loop_edges(in_bot)
    res_b = bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=bot_edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # верх ушек и корпуса — сатин (индекс 1), бока — полировка (0)
    for f in res_t["geom"]:
        if isinstance(f, bmesh.types.BMFace):
            f.material_index = 1
    ob = mesh_obj("Case", bm, M_POL, smooth_angle=38)
    ob.data.materials.append(M_BRU)
    return ob

build_case()

# рифлёный безель: 60 канавок по наклонной части
NFL = 60
def flute(i, j, r, n):
    if j < 3 or j > 7:
        return r, None
    a = 2 * math.pi * i / n
    s = abs(math.cos(NFL * a / 2))
    return r, 0.17 * s - 0.085

def revolve_z(name, prof, n, mat, fn, smooth_angle=50):
    bm = bmesh.new()
    rings = []
    for j, (r, z) in enumerate(prof):
        ring = []
        for i in range(n):
            a = 2 * math.pi * i / n
            rr, dz = fn(i, j, r, n)
            # канавка — смещение перпендикулярно наклонной поверхности (≈ по нормали конуса)
            if dz is None:
                ring.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z)))
            else:
                ring.append(bm.verts.new(((rr + dz * 0.6) * math.cos(a), (rr + dz * 0.6) * math.sin(a), z + dz * 0.8)))
        rings.append(ring)
    for j in range(len(rings)):
        A_, B_ = rings[j], rings[(j + 1) % len(rings)]
        for i in range(n):
            bm.faces.new((A_[i], A_[(i + 1) % n], B_[(i + 1) % n], B_[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, mat, smooth_angle=smooth_angle)

revolve_z("Bezel_Fluted", [
    (17.0, 3.3), (17.0, 5.3), (17.3, 5.85), (18.0, 6.0),
    (18.35, 5.95), (18.85, 5.7), (19.35, 5.3), (19.8, 4.75), (20.15, 4.15),
    (20.45, 3.65), (20.45, 3.3)], 960, M_POL, flute, smooth_angle=70)

# сапфировое стекло (плоское, с фаской) и лупа над датой
revolve("Crystal", [(0, 6.25), (16.2, 6.25), (16.85, 6.0), (16.95, 5.2), (16.95, 4.4), (0, 4.4)], n=192, mat=M_GLASS, smooth_angle=40)
cyc = revolve("Crystal_Cyclops", [(0, 7.45), (1.6, 7.38), (2.7, 7.05), (3.25, 6.6), (3.35, 6.29), (0, 6.29)], n=96, mat=M_GLASS, smooth_angle=60)
cyc.location = (12.1, 0, 0)
cyc.scale = (1.0, 0.86, 1.0)
cyc.location.z = -0.0
revolve("Crystal_Gasket", [(16.95, 4.3), (17.3, 4.3), (17.3, 5.4), (16.95, 5.4)], mat=M_GASKET)

# задняя крышка: насечка для ключа по краю, ступени
def back_rmod(i, j, r):
    return r * (0.985 if (i % 6 < 3) and j in (6, 7) else 1.0)
revolve("Caseback", [
    (0, -7.1), (9.0, -7.1), (9.3, -7.0), (13.5, -6.75), (14.0, -6.45), (15.8, -6.2), (16.6, -5.9),
    (17.3, -5.4), (17.45, -5.05), (17.45, -4.6), (0, -4.6)], n=288, mat=M_BRUZ, rmod=back_rmod, smooth_angle=30)
revolve("Caseback_Medallion", [(0, -7.15), (8.9, -7.15), (8.9, -7.05), (0, -7.05)], mat=M_POL)

# заводная головка (крупная, с насечкой) и трубка
def crown_rmod(i, j, r):
    return r * (0.94 if (i % 4 in (2, 3)) and 2 <= j <= 5 else 1.0)
for nm, prof, mat, rm in (
    ("Crown", [(0, 26.3), (2.6, 26.3), (3.2, 26.05), (3.55, 25.6), (3.6, 25.2), (3.6, 23.0), (3.5, 22.6),
               (3.1, 22.2), (1.8, 22.1), (1.8, 21.5), (0, 21.5)], M_POL, crown_rmod),
    ("Crown_Face_Ring", [(0, 26.32), (1.9, 26.32), (1.9, 26.36), (0, 26.36)], M_BRUZ, None),
    ("Crown_Tube", [(1.3, 20.0), (1.85, 20.0), (1.85, 21.7), (1.3, 21.7)], M_POL, None),
    ("Crown_Stem", [(0, 17.5), (0.5, 17.5), (0.5, 21.7), (0, 21.7)], M_POL, None)):
    o = revolve(nm, prof, n=176 if nm == "Crown" else 48, mat=mat, rmod=rm, smooth_angle=40)
    o.rotation_euler = (0, math.radians(90), 0)
    o.location.z = -0.4

# ---------------------------------------------------------------- циферблат
DZ = 1.5
revolve("Dial", [(0, DZ), (17.2, DZ), (17.25, DZ - 0.1), (17.25, 0.6), (0, 0.6)], n=256, mat=M_DIAL)
revolve("Dial_Rehaut", [(15.9, DZ), (16.9, 4.35), (17.25, 4.35), (17.25, DZ)], n=192, mat=M_DIAL)

def dial_xy(r, deg):
    a = math.radians(90 - deg)
    return r * math.cos(a), r * math.sin(a)

for i in range(60):
    long_ = i % 5 == 0
    L = 0.9 if long_ else 0.5
    W = 0.17 if long_ else 0.09
    x, y = dial_xy(15.5 - L / 2, i * 6)
    ob = box("Minute_Track_%02d" % i, W, L, 0.012, M_PRINT_W, (x, y, DZ + 0.006))
    ob.rotation_euler = (0, 0, math.radians(-i * 6))

def baton(name, w, l, h, x, y, rot, lume=True):
    bm = bmesh.new()
    hw, hl = w / 2, l / 2
    vb = [bm.verts.new(c) for c in [(-hw, -hl, 0), (hw, -hl, 0), (hw, hl, 0), (-hw, hl, 0)]]
    vt = [bm.verts.new(c) for c in [(-hw, -hl, h * 0.75), (hw, -hl, h * 0.75), (hw, hl, h * 0.75), (-hw, hl, h * 0.75)]]
    rf, rb = bm.verts.new((0, -hl, h)), bm.verts.new((0, hl, h))
    bm.faces.new(vb[::-1])
    for k in range(4):
        bm.faces.new((vb[k], vb[(k + 1) % 4], vt[(k + 1) % 4], vt[k]))
    bm.faces.new((vt[0], vt[1], rf)); bm.faces.new((vt[1], vt[2], rb, rf))
    bm.faces.new((vt[2], vt[3], rb)); bm.faces.new((vt[3], vt[0], rf, rb))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, M_POL, smooth_angle=None)
    ob.location = (x, y, DZ)
    ob.rotation_euler = (0, 0, rot)
    bevel(ob, 0.07, 2, 20)
    if lume:
        lm = box(name + "_Lume", w * 0.42, l * 0.72, 0.06, M_LUME, (0, 0, h * 0.86))
        lm.parent = ob
    return ob

for h in range(12):
    deg = h * 30
    if h == 3:
        continue
    if h == 0:
        for off in (-1.0, 1.0):
            x, y = dial_xy(12.4, 0)
            baton("Index_12_%s" % ("L" if off < 0 else "R"), 1.4, 4.6, 0.7, x + off, y, 0)
        continue
    x, y = dial_xy(12.6, deg)
    big = h % 3 == 0
    baton("Index_%02d" % h, 1.6 if big else 1.35, 4.4 if big else 3.6, 0.7, x, y, math.radians(-deg))

# окно даты на 3 часах: белый диск под полированной рамкой
date = box("Date_Disc", 3.4, 2.8, 0.05, M_WHITE, (12.1, 0, DZ + 0.03))
frame = revolve("Date_Frame", [(1.9, DZ + 0.02), (2.15, DZ + 0.02), (2.15, DZ + 0.35), (1.9, DZ + 0.35)], n=4, mat=M_POL, smooth_angle=None)
frame.rotation_euler = (0, 0, math.radians(45))
frame.scale = (1.0, 0.82, 1.0)
frame.location = (12.1, 0, 0)

def text_obj(name, s, size, mat, loc, rot=(0, 0, 0), extrude=0.01, spacing=1.0, align="CENTER"):
    cu = bpy.data.curves.new(name, "FONT")
    cu.body = s; cu.size = size; cu.extrude = extrude
    cu.align_x = align; cu.align_y = "CENTER"; cu.space_character = spacing
    ob = bpy.data.objects.new(name, cu)
    link(ob); ob.location = loc; ob.rotation_euler = rot
    cu.materials.append(mat)
    return ob

text_obj("Date_Number", "10", 1.9, M_INK, (12.1, 0, DZ + 0.07), extrude=0.01)
text_obj("Dial_Brand", "SEKUNDA", 1.7, M_PRINT_W, (0, 7.0, DZ + 0.012), spacing=1.25)
text_obj("Dial_Sub", "AUTOMATIC", 0.9, M_PRINT_W, (0, 5.3, DZ + 0.012), spacing=1.35)
text_obj("Dial_Sub2", "CHRONOMETER", 0.7, M_PRINT_W, (0, -6.6, DZ + 0.012), spacing=1.3)
text_obj("Dial_Sub3", "100 M  ·  330 FT", 0.6, M_PRINT_W, (0, -7.8, DZ + 0.012), spacing=1.2)

# ---------------------------------------------------------------- стрелки с люминесцентной вставкой
def hand(name, stations, thick, ridge, z, deg, lume=None):
    bm = bmesh.new()
    rows = []
    for y, hw in stations:
        rows.append([bm.verts.new((-hw, y, 0)), bm.verts.new((hw, y, 0)),
                     bm.verts.new((hw, y, thick)), bm.verts.new((0, y, thick + ridge)), bm.verts.new((-hw, y, thick))])
    for k in range(len(rows) - 1):
        a_, b_ = rows[k], rows[k + 1]
        for i in range(5):
            bm.faces.new((a_[i], a_[(i + 1) % 5], b_[(i + 1) % 5], b_[i]))
    bm.faces.new(rows[0][::-1]); bm.faces.new(rows[-1])
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, M_POL, smooth_angle=None)
    ob.location = (0, 0, z)
    ob.rotation_euler = (0, 0, math.radians(-deg))
    bevel(ob, 0.03, 1, 25)
    if lume:
        y0, y1, w = lume
        lm = box(name + "_Lume", w, y1 - y0, 0.08, M_LUME, (0, (y0 + y1) / 2, thick + ridge + 0.02))
        lm.parent = ob
    return ob

H, Mi, S = 10, 9, 36
deg_h = (H % 12) * 30 + Mi * 0.5
deg_m = Mi * 6 + S * 0.1
deg_s = S * 6
hand("Hand_Hour", [(-1.8, 0.8), (0, 0.95), (6.4, 0.95), (7.2, 1.5), (8.4, 0.05)], 0.3, 0.12, 2.05, deg_h, (1.6, 6.0, 0.7))
hand("Hand_Minute", [(-2.2, 0.7), (0, 0.8), (13.9, 0.62), (15.0, 0.03)], 0.26, 0.1, 2.45, deg_m, (2.0, 13.4, 0.5))
hand("Hand_Second", [(-4.2, 0.3), (-1.0, 0.16), (0, 0.13), (14.9, 0.07), (15.6, 0.02)], 0.12, 0.05, 2.85, deg_s)
cw = revolve("Hand_Second_Counterweight", [(0, 2.85), (0.65, 2.85), (0.65, 3.02), (0, 3.02)], n=48, mat=M_POL)
x, y = dial_xy(-3.4, deg_s)
cw.location = (x, y, 0)
revolve("Hand_Pinion", [(0, DZ), (0.5, DZ), (0.5, 2.85), (0, 2.85)], n=48, mat=M_POL)
revolve("Hand_Cap", [(0, 3.2), (0.6, 3.18), (0.82, 3.05), (0.85, 2.85), (0, 2.85)], n=64, mat=M_POL)

# ---------------------------------------------------------------- браслет «юбилей», застёгнутый
# Путь вдоль браслета (s — длина): прямой участок у корпуса, дуга вниз, затем широкая дуга к застёжке внизу.
ZC = -0.6
END0, END_LEN = 17.3, 7.6
S0, R2 = END0 + END_LEN + 1.2, 10.0
R3 = S0 + R2
L1 = S0
L2 = L1 + R2 * math.pi / 2
L_HALF = L2 + R3 * math.pi / 2

def path(s):
    if s <= L1:
        return Vector((0, s, ZC)), 0.0
    if s <= L2:
        a = (s - L1) / R2
        return Vector((0, S0 + R2 * math.sin(a), ZC - R2 * (1 - math.cos(a)))), a
    a2 = (s - L2) / R3
    cy, cz = S0 + R2 - R3, ZC - R2
    a = math.pi / 2 + a2
    return Vector((0, cy + R3 * math.cos(a2), cz - R3 * math.sin(a2))), a

def place(ob, s, side, dz=0.0):
    p, a = path(s)
    # dz — смещение по нормали к пути (наружу)
    nrm = Vector((0, math.sin(a), math.cos(a)))
    q = p + nrm * dz
    ob.location = (q.x, side * q.y, q.z)
    ob.rotation_euler = (-side * a, 0, 0)

def link_piece(name, w, l, t, mat, chamfer=0.35, crown_h=0.5):
    """Звено: брусок с выпуклым верхом (объём), скруглёнными гранями."""
    bm = bmesh.new()
    nx, ny = 10, 4
    hw, hl = w / 2, l / 2
    top, bot = [], []
    for j in range(ny + 1):
        yy = -hl + l * j / ny
        rt, rb = [], []
        for i in range(nx + 1):
            xx = -hw + w * i / nx
            rt.append(bm.verts.new((xx, yy, t / 2 + crown_h * (1 - (xx / hw) ** 2))))
            rb.append(bm.verts.new((xx, yy, -t / 2)))
        top.append(rt); bot.append(rb)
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
    ob = mesh_obj(name, bm, mat, smooth_angle=40)
    bevel(ob, chamfer, 4, 30)
    return ob

def pill(name, w, l, t, mat):
    """Маленькое полированное звено-«таблетка» (почти цилиндр поперёк)."""
    return link_piece(name, w, l, t, mat, chamfer=min(w, l, t) * 0.42, crown_h=0.35)

def pin(name, length, s, side, r=0.6):
    ob = revolve(name, [(0, -length / 2), (r, -length / 2), (r, length / 2), (0, length / 2)], n=24, mat=M_POL)
    ob.rotation_euler = (0, math.radians(90), 0)
    holder = bpy.data.objects.new(name + "_Pivot", None)
    link(holder)
    ob.parent = holder
    place(holder, s, side)
    return ob

GAP, THICK = 0.28, 3.6
CLASP_L = 22.0

def bracelet_half(side, tag):
    e = link_piece("Bracelet_%s_EndLink" % tag, 19.9, END_LEN, 4.0, M_BRU, 0.5, 0.6)
    place(e, END0 + END_LEN / 2, side)
    pin("Bracelet_%s_SpringBar" % tag, 24.5, END0 + 2.2, side, 0.6)
    s0 = END0 + END_LEN + GAP
    s1 = L_HALF - CLASP_L / 2 - GAP
    n = max(1, round((s1 - s0) / 5.6))
    P = (s1 - s0) / n
    for i in range(n):
        k = i / max(1, n - 1)
        w = 19.6 - 3.4 * k                 # сужение к застёжке
        wo = w * 0.27                      # внешние сатинированные звенья
        wp = w * 0.13                      # маленькие полированные
        wc = w - 2 * wo - 2 * wp - 4 * GAP # центральное полированное
        mid = s0 + i * P + P / 2 - GAP / 2
        for sg, nm in ((-1, "L"), (1, "R")):
            o = link_piece("Bracelet_%s_Row%02d_Outer%s" % (tag, i + 1, nm), wo, P - GAP, THICK, M_BRU, 0.45, 0.45)
            place(o, mid, side)
            o.location.x = sg * (w / 2 - wo / 2)
            # маленькие полированные звенья сдвинуты на полшага (кладка «юбилея»)
            pp = pill("Bracelet_%s_Row%02d_Small%s" % (tag, i + 1, nm), wp, P * 0.78, THICK - 0.5, M_POL)
            place(pp, mid + P / 2, side, 0.0) if i < n - 1 else place(pp, mid, side, 0.0)
            pp.location.x = sg * (w / 2 - wo - GAP - wp / 2)
        c = pill("Bracelet_%s_Row%02d_Center" % (tag, i + 1), wc, P * 0.8, THICK - 0.3, M_POL)
        place(c, mid, side)
        pin("Bracelet_%s_Pin_%02d" % (tag, i + 1), w - 0.6, s0 + i * P - GAP / 2, side)
    return w

w_end = bracelet_half(1, "12")
bracelet_half(-1, "06")
# застёжка внизу: крышка, полированная вставка, шарнирные шпильки
cl = link_piece("Clasp_Cover", w_end + 0.6, CLASP_L, 4.2, M_BRU, 0.6, 0.55)
place(cl, L_HALF, 1)
plate = link_piece("Clasp_Plate", 6.0, 7.0, 4.3, M_POL, 0.6, 0.6)
place(plate, L_HALF, 1, 0.05)
text_obj("Clasp_Logo", "SEKUNDA", 1.1, M_ENG, (0, 0, 0), extrude=0.02, spacing=1.2)
lg = bpy.data.objects["Clasp_Logo"]
place(lg, L_HALF - 6.6, 1, 2.75)
lg.rotation_euler = (lg.rotation_euler.x, 0, math.pi / 2)
pin("Clasp_Pin_A", w_end, L_HALF - CLASP_L / 2 - GAP / 2, 1)
pin("Clasp_Pin_B", w_end, L_HALF - CLASP_L / 2 - GAP / 2, -1)

# гравировка на задней крышке
ENG = bpy.data.objects.new("Caseback_Engraving", None)
link(ENG)
ENG.location = (0, 0, -7.05)
ENG.rotation_euler = (0, math.pi, 0)
ring_txt = "STAINLESS STEEL  ·  SAPPHIRE CRYSTAL  ·  WATER RESISTANT 100 M  ·  AUTOMATIC  ·  "
nchar = len(ring_txt)
for i, ch in enumerate(ring_txt):
    if ch == " ":
        continue
    a = math.pi / 2 - 2 * math.pi * i / nchar
    ob = text_obj("Caseback_Engraving_%02d" % i, ch, 0.95, M_ENG, (11.3 * math.cos(a), 11.3 * math.sin(a), -0.17),
                  rot=(0, 0, a - math.pi / 2), extrude=0.04)
    ob.parent = ENG
for nm, txt, size, y in (("Caseback_Logo", "SEKUNDA", 1.6, 1.3), ("Caseback_Serial", "N° 0407 / 1000", 0.8, -1.9)):
    ob = text_obj(nm, txt, size, M_ENG, (0, y, 0.1), extrude=0.025, spacing=1.3)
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
    "dial":    ((0.0, -0.0001, 0.16), (0, 0, 0.0), (0, 0, 0), 0, 100),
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
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "watch_lux.blend"), compress=True)

def export_glb():
    try:
        bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, "watch_lux.glb"), export_format="GLB",
                                  use_selection=False, export_apply=True, export_cameras=False, export_lights=False)
    except Exception as ex:
        print("GLB export failed:", ex)

if not A.no_render:
    for v in [x for x in A.views.split(",") if x]:
        setup_view(v)
        ext = ".jpg" if A.fmt == "JPEG" else ".png"
        scene.render.filepath = os.path.join(OUT, "lux_%s%s" % (v, ext))
        bpy.ops.render.render(write_still=True)
        print("rendered", v, flush=True)

setup_view("front")
ROOT.rotation_euler = (0, 0, 0)
export_glb()
print("done")
