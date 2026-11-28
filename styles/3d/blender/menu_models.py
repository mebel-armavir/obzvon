"""Blender 4.2: модели для сайта «Корица».

  hero_cup    — керамическая чашка с ручкой для вступления (без жидкости: поверхность кофе живая, её рисует сайт)
  espresso    — демитасс с блюдцем, крема «тигровая»
  americano   — большая чашка с блюдцем, чёрный кофе с кольцом крема
  cappuccino  — чашка с блюдцем, купол пены, латте-арт «сердце»
  latte       — высокий стеклянный бокал, молоко и кофе, латте-арт «розетта»
  flat_white  — чёрная матовая чашка, латте-арт «тюльпан»
  mocha       — стеклянная кружка с ручкой, шоколад/кофе/пена, шоколадный сироп сверху
Айс-латте и айс-матча берутся из drinks.py (styles/3d/glb).

Запуск: python menu_models.py <out_dir> [--render]
"""
import math
import random
import sys
from pathlib import Path

import bpy  # noqa: I001
import bmesh
import numpy as np
from mathutils import Vector

OUT = Path(sys.argv[1]).resolve()
RENDER = "--render" in sys.argv
OUT.mkdir(parents=True, exist_ok=True)
(OUT / "tex").mkdir(exist_ok=True)
random.seed(3)
np.random.seed(3)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ------------------------------------------------------------------ утилиты
def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


def mesh_obj(name, bm, coll, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me); bm.free()
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


def revolve(profile, segments=96):
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0.0, z)) for r, z in profile]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segments, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def arc(cx, cz, rad, a0, a1, n):
    return [(cx + rad * math.cos(a0 + (a1 - a0) * i / n), cz + rad * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def bezier_r(r0, r1, belly, t):
    """Профиль стенки: от r0 (низ) к r1 (верх) с «пузом» belly."""
    return r0 + (r1 - r0) * t + belly * math.sin(math.pi * t) * (1 - t * .35)


def cup_profile(rb, rt, H, wall=0.0032, belly=0.006, foot=0.004, base=0.007, n=26):
    """Керамическая чашка: кольцевая ножка, выпуклая стенка, скруглённая кромка, внутренняя стенка, дно."""
    p = [(0.0, foot * .5), (rb - .006, foot * .5)]
    p += arc(rb - .003, .003, .003, -math.pi / 2, 0, 5)                       # ножка
    outer = [(bezier_r(rb, rt, belly, i / n), foot + (H - foot) * i / n) for i in range(1, n + 1)]
    p += outer
    lip = wall * .5
    p += arc(rt - lip, H, lip, 0, math.pi, 8)                                 # кромка
    inner = [(bezier_r(rb, rt, belly, t) - wall, foot + (H - foot) * t) for t in [i / n for i in range(n, 0, -1)] if foot + (H - foot) * t > base + .004]
    p += inner
    last_r = inner[-1][0]
    p += arc(last_r - .005, base + .005, .005, 0, -math.pi / 2, 5)
    p += [(0.0, base)]
    r_in = lambda z: bezier_r(rb, rt, belly, (z - foot) / (H - foot)) - wall
    return p, r_in


def saucer(name, coll, R=0.075, mat=None):
    p = [(0.0, 0.003), (R * .32, 0.003)]
    p += arc(R * .32 + .003, .003, .003, math.pi, math.pi * 1.5, 4)[::-1] if False else []
    p += [(R * .34, 0.0), (R * .38, 0.0), (R * .4, 0.004), (R * .55, 0.006), (R * .85, 0.012), (R * .97, 0.018)]
    p += arc(R * .97 - .0018, .018, .0018, 0, math.pi, 6)
    p += [(R * .85, 0.0145), (R * .55, 0.0095), (R * .38, 0.0075), (0.0, 0.0075)]
    ob = mesh_obj(name, revolve(p, 128), coll)
    sub = ob.modifiers.new("Sub", "SUBSURF"); sub.levels = 1; sub.render_levels = 2
    if mat:
        assign(ob, mat)
    return ob


def handle(name, coll, x_attach, z_low, z_high, reach=0.028, w=0.0034, d=0.0058, mat=None):
    """Ручка: С-образный путь, эллиптическое сечение, концы входят в стенку."""
    cv = bpy.data.curves.new(name, "CURVE"); cv.dimensions = "3D"
    sp = cv.splines.new("BEZIER"); sp.bezier_points.add(2)
    pts = [(x_attach - .004, 0, z_high), (x_attach + reach, 0, (z_high + z_low) / 2 + .003), (x_attach - .004, 0, z_low)]
    hs = [((-.006, 0, 0), (.014, 0, .002)), ((0, 0, .016), (0, 0, -.016)), ((.014, 0, -.002), (-.006, 0, 0))]
    for bp, co, (hl, hr) in zip(sp.bezier_points, pts, hs):
        bp.co = co; bp.handle_left = Vector(co) + Vector(hl); bp.handle_right = Vector(co) + Vector(hr)
    prof = bpy.data.curves.new(name + "_prof", "CURVE"); prof.dimensions = "2D"
    ps = prof.splines.new("POLY"); n = 24; ps.points.add(n - 1)
    for i in range(n):
        a = i / n * math.tau
        ps.points[i].co = (w * math.cos(a), d * math.sin(a), 0, 1)
    ps.use_cyclic_u = True
    pob = bpy.data.objects.new(name + "_p", prof); coll.objects.link(pob)
    cv.bevel_mode = "OBJECT"; cv.bevel_object = pob; cv.use_fill_caps = True; cv.resolution_u = 20
    ob = bpy.data.objects.new(name, cv); coll.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    mob = bpy.data.objects.new(name, me); coll.objects.link(mob)
    bpy.data.objects.remove(ob); bpy.data.objects.remove(pob)
    me.shade_smooth()
    if mat:
        assign(mob, mat)
    return mob


def disc(name, coll, r, z, dome=0.0, seg=96, rings=24):
    """Поверхность напитка: диск с планарной развёрткой (под текстуру латте-арта), опционально купол пены."""
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    grid = []
    center = bm.verts.new((0, 0, z + dome))
    for j in range(1, rings + 1):
        rr = r * j / rings
        row = []
        for i in range(seg):
            a = i / seg * math.tau
            h = dome * (1 - (j / rings) ** 2.2)
            row.append(bm.verts.new((rr * math.cos(a), rr * math.sin(a), z + h)))
        grid.append(row)
    for i in range(seg):
        bm.faces.new((center, grid[0][i], grid[0][(i + 1) % seg]))
    for j in range(rings - 1):
        for i in range(seg):
            bm.faces.new((grid[j][i], grid[j + 1][i], grid[j + 1][(i + 1) % seg], grid[j][(i + 1) % seg]))
    for f in bm.faces:
        for l in f.loops:
            l[uv].uv = (l.vert.co.x / (2 * r) + .5, l.vert.co.y / (2 * r) + .5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for f in bm.faces:
        if f.normal.z < 0:
            f.normal_flip()
    return mesh_obj(name, bm, coll)


def liquid_volume(name, coll, r_in, z0, z1, overlap=0.0011, n=24):
    p = [(0.0, z0), (r_in(z0 + .004) + overlap - .0035, z0)]
    for i in range(1, n + 1):
        z = z0 + (z1 - z0) * i / n
        p.append((r_in(z) + overlap, z))
    p.append((0.0, z1))
    ob = mesh_obj(name, revolve(p, 96), coll)
    me = ob.data; uvl = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            uvl.data[li].uv = ((math.atan2(v.y, v.x) / math.tau) % 1, (v.z - z0) / (z1 - z0))
    return ob


# ------------------------------------------------------------------ текстуры (numpy)
def fbm(size, octaves=5, seed=0, base=4):
    rng = np.random.default_rng(seed)
    out = np.zeros((size, size))
    amp, freq, tot = 1.0, base, 0
    for _ in range(octaves):
        g = rng.random((freq + 1, freq + 1))
        xs = np.linspace(0, freq, size, endpoint=False)
        i0 = xs.astype(int); f = xs - i0; f = f * f * (3 - 2 * f)
        a = g[np.ix_(i0, i0)]; b = g[np.ix_(i0, i0 + 1)]; c = g[np.ix_(i0 + 1, i0)]; d = g[np.ix_(i0 + 1, i0 + 1)]
        fx = f[None, :]; fy = f[:, None]
        out += amp * ((a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy)
        tot += amp; amp *= .5; freq *= 2
    return out / tot


def hexc(h):
    return np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def coords(size):
    y, x = np.mgrid[0:size, 0:size] / (size - 1) * 2 - 1
    return x, -y


def save_img(name, rgb):
    size = rgb.shape[0]
    img = bpy.data.images.new(name, size, size, alpha=False)
    px = np.ones((size, size, 4)); px[..., :3] = np.clip(rgb, 0, 1)
    img.pixels.foreach_set(px[::-1].ravel().astype(np.float32))
    path = OUT / "tex" / f"{name}.png"
    img.filepath_raw = str(path); img.file_format = "PNG"; img.save()
    bpy.data.images.remove(img)
    return bpy.data.images.load(str(path))   # читаем как sRGB-картинку, без высветления


def crema_tex(name, c_center="#b06d34", c_rim="#4e2510", stripes=True, size=1024, seed=1):
    x, y = coords(size); r = np.sqrt(x * x + y * y)
    n = fbm(size, 6, seed, 5)
    t = np.clip(r + (n - .5) * .35, 0, 1)[..., None]
    col = hexc(c_center) * (1 - t) + hexc(c_rim) * t
    if stripes:  # «тигровые» полосы крема
        st = fbm(size, 4, seed + 7, 18)
        col *= (0.86 + 0.28 * st)[..., None]
    col *= (0.95 + 0.1 * fbm(size, 3, seed + 3, 60))[..., None]
    return save_img(name, col)


def latte_art(name, kind, base="#8e4f22", foam="#f8f1e4", size=1024, seed=2):
    x, y = coords(size); r = np.sqrt(x * x + y * y)
    n = fbm(size, 5, seed, 6)
    crema = hexc(base) * (1 - np.clip(r * .7, 0, 1))[..., None] + hexc("#4a220c") * np.clip(r * .7, 0, 1)[..., None]
    m = np.zeros_like(x)
    w = (n - .5) * .06
    if kind == "heart":
        X, Y = x * 1.25, (y + .12) * 1.25 + w
        m = ((X ** 2 + Y ** 2 - .42) ** 3 - X ** 2 * Y ** 3 < 0).astype(float)
    elif kind == "rosetta":
        for i in range(7):
            yy = .52 - i * .15; ww = .52 - i * .055
            m = np.maximum(m, (((x / ww) ** 2 + ((y - yy + w) / .07) ** 2) < 1).astype(float))
            m = np.where((((x / (ww - .05)) ** 2 + ((y - yy + .045 + w) / .05) ** 2) < 1), 0, m)
        m = np.maximum(m, ((np.abs(x + w * .3) < .02) & (y < .62) & (y > -.6)).astype(float) * 0)
        m = np.where((np.abs(x + w * .2) < .018) & (y > -.55) & (y < .6), 0, m)
    elif kind == "tulip":
        for i, (yy, rr) in enumerate([(.38, .3), (.05, .36), (-.3, .42)]):
            blob = ((x / rr) ** 2 + ((y - yy + w) / (rr * .62)) ** 2) < 1
            m = np.maximum(m, blob.astype(float))
            hole = ((x / (rr * .78)) ** 2 + ((y - yy + .08 + w) / (rr * .48)) ** 2) < 1
            if i < 2:
                m = np.where(hole, 0, m)
        m = np.where((np.abs(x) < .016) & (y > -.7) & (y < .6), 0, m)
    elif kind == "foam":
        m = np.clip(1.25 - r * 1.1 + (n - .5) * .5, 0, 1)
    elif kind == "mocha":
        m = np.clip(1.4 - r * .9 + (n - .5) * .3, 0, 1)
    # мягкий край, лёгкая кофейная «тень» вокруг рисунка
    from_edge = m
    soft = np.clip(from_edge, 0, 1)[..., None]
    col = crema * (1 - soft) + hexc(foam) * soft
    col *= (0.96 + 0.08 * fbm(size, 3, seed + 5, 80))[..., None]
    col = np.where((r > .985)[..., None], hexc("#4a2410"), col)
    if kind == "mocha":  # шоколадный сироп сеткой
        wob = (fbm(size, 3, 21, 4) - .5) * .25
        lines = np.abs(np.sin((y + np.sin(x * 9) * .05 + wob) * 17)) < .1
        col = np.where((lines & (r < .8))[..., None], hexc("#3a1a0a"), col)
    if kind == "cocoa":
        pass
    return save_img(name, col)


def americano_tex(name, size=1024):
    x, y = coords(size); r = np.sqrt(x * x + y * y); n = fbm(size, 5, 9, 7)
    ring = np.clip((r - .55) / .4 + (n - .5) * .4, 0, 1)[..., None]
    col = hexc("#1a0b05") * (1 - ring) + hexc("#7a4218") * ring
    col *= (0.9 + 0.2 * fbm(size, 4, 11, 30))[..., None]
    return save_img(name, col)


# ------------------------------------------------------------------ материалы
def principled(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree.nodes["Principled BSDF"], m.node_tree


def assign(ob, mat):
    ob.data.materials.clear(); ob.data.materials.append(mat)


def ceramic(name, hexcol, rough=0.16, coat=0.6):
    m, b, _ = principled(name)
    b.inputs["Base Color"].default_value = (*srgb(hexcol), 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = coat
    b.inputs["Coat Roughness"].default_value = 0.05
    return m


def glass():
    m, b, nt = principled("Glass")
    b.inputs["Roughness"].default_value = 0.0; b.inputs["IOR"].default_value = 1.5; b.inputs["Transmission Weight"].default_value = 1.0
    out = nt.nodes["Material Output"]
    lp = nt.nodes.new("ShaderNodeLightPath"); tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Shadow Ray"], mix.inputs["Fac"]); nt.links.new(b.outputs["BSDF"], mix.inputs[1])
    nt.links.new(tr.outputs["BSDF"], mix.inputs[2]); nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    m["shadow_pass"] = True
    return m


def textured(name, img, rough=0.3, coat=0.25, bump=0.0):
    m, b, nt = principled(name)
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough; b.inputs["Coat Weight"].default_value = coat * .4
    b.inputs["Specular IOR Level"].default_value = 0.25
    if bump:
        bp = nt.nodes.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = bump
        nt.links.new(t.outputs["Color"], bp.inputs["Height"]); nt.links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m


def liquid_grad(name, stops):
    """Вертикальный градиент напитка в стекле: запекается в текстуру для glTF."""
    size = 256
    v = np.linspace(1, 0, size)
    n = fbm(size, 5, 4, 6)
    t = np.clip(v[:, None] + (n - .5) * .25, 0, 1)
    col = np.zeros((size, size, 3))
    pos = [s[0] for s in stops]; cols = [hexc(s[1]) for s in stops]
    for k in range(3):
        col[..., k] = np.interp(t, pos, [c[k] for c in cols])
    img = save_img(name, col)
    return textured(name, img, rough=.12, coat=.4)


WHITE = ceramic("Ceramic_white", "#f6f3ee")
CREAM = ceramic("Ceramic_cream", "#efe6d8", rough=.22)
BLACK = ceramic("Ceramic_black", "#1b1816", rough=.42, coat=.15)
TERRA = ceramic("Ceramic_terracotta", "#b9714a", rough=.35, coat=.3)
GLASS = glass()

ROOT = bpy.data.collections.new("Menu"); scene.collection.children.link(ROOT)
MODELS = {}


def new_model(key):
    c = bpy.data.collections.new(key); ROOT.children.link(c); MODELS[key] = c
    return c


def ceramic_cup(c, key, rb, rt, H, mat, belly, handle_scale=1.0, wall=.0032):
    prof, r_in = cup_profile(rb, rt, H, wall=wall, belly=belly)
    body = mesh_obj(f"{key}_cup", revolve(prof, 128), c)
    sub = body.modifiers.new("Sub", "SUBSURF"); sub.levels = 1; sub.render_levels = 2
    assign(body, mat)
    zh, zl = H * .86, H * .3
    xa = bezier_r(rb, rt, belly, .58)
    handle(f"{key}_handle", c, xa, zl, zh, reach=.024 * handle_scale, w=.0033 * handle_scale ** .5, d=.0058 * handle_scale ** .5, mat=mat)
    return r_in


# ------------------------------------------------------------------ модели
# Чашка для вступления: капучино-размер, белая керамика, без напитка.
c = new_model("hero_cup")
r_in = ceramic_cup(c, "hero", .029, .047, .072, WHITE, .009, 1.1)
MODELS["hero_cup"]["r_top"] = r_in(.0715)

# Эспрессо: демитасс 70 мл, блюдце, тигровая крема.
c = new_model("espresso")
r_in = ceramic_cup(c, "espresso", .019, .03, .052, WHITE, .006, .78, wall=.0035)
z = .043
s = disc("espresso_crema", c, r_in(z) + .0004, z, dome=.0009); assign(s, textured("Espresso_crema", crema_tex("espresso_crema"), .28, .35, .02))
saucer("espresso_saucer", c, .058, WHITE).location.z = -.0075

# Американо: большая кремовая чашка, чёрный кофе.
c = new_model("americano")
r_in = ceramic_cup(c, "americano", .031, .048, .082, CREAM, .007, 1.15)
z = .072
s = disc("americano_coffee", c, r_in(z) + .0004, z); assign(s, textured("Americano_coffee", americano_tex("americano_coffee"), .08, .6))
saucer("americano_saucer", c, .078, CREAM).location.z = -.0075

# Капучино: белая чашка, купол пены, сердце.
c = new_model("cappuccino")
r_in = ceramic_cup(c, "cappuccino", .029, .049, .07, WHITE, .009, 1.1)
z = .066
s = disc("cappuccino_foam", c, r_in(z) + .0004, z, dome=.0045); assign(s, textured("Cappuccino_foam", latte_art("cappuccino_art", "heart"), .42, .15, .03))
saucer("cappuccino_saucer", c, .08, WHITE).location.z = -.0075

# Флэт уайт: чёрная матовая чашка, тюльпан.
c = new_model("flat_white")
r_in = ceramic_cup(c, "flat_white", .025, .043, .06, BLACK, .008, .95)
z = .056
s = disc("flat_white_foam", c, r_in(z) + .0004, z, dome=.0018); assign(s, textured("Flat_white_foam", latte_art("flatwhite_art", "tulip", base="#86461c"), .38, .2, .02))
saucer("flat_white_saucer", c, .07, BLACK).location.z = -.0075

# Латте: высокий стеклянный бокал, молоко и кофе, розетта.
c = new_model("latte")
H, rb, rt = .135, .03, .039
prof = [(0, 0), (rb - .004, 0)] + arc(rb - .004, .004, .004, -math.pi / 2, 0, 6) + \
       [(rb + (rt - rb) * t, .004 + (H - .004) * t) for t in np.linspace(0, 1, 18)[1:]] + arc(rt - .0012, H, .0012, 0, math.pi, 6) + \
       [(rt - .0024 - (rt - rb) * (1 - t) * 0, H - .002 - (H - .012) * (1 - t)) for t in np.linspace(1, 0, 18)[1:]] + [(0, .012)]
prof = [(0, 0), (rb - .004, 0)] + arc(rb - .004, .004, .004, -math.pi / 2, 0, 6) + \
       [(rb + (rt - rb) * t, .004 + (H - .004) * t) for t in np.linspace(0, 1, 18)[1:]] + arc(rt - .0012, H, .0012, 0, math.pi, 6) + \
       [(rb - .0024 + (rt - rb) * t, .012 + (H - .012) * t) for t in np.linspace(1, 0, 18)[1:-1]] + [(0, .012)]
g = mesh_obj("latte_glass", revolve(prof, 128), c); assign(g, GLASS)
r_in_l = lambda zz: rb - .0024 + (rt - rb) * max(0, min(1, (zz - .012) / (H - .012)))
lv = liquid_volume("latte_liquid", c, r_in_l, .0105, H * .9)
assign(lv, liquid_grad("Latte_liquid", [(0, "#f3ebdc"), (.38, "#e8d4b4"), (.5, "#a86a34"), (.62, "#7a4018"), (.76, "#b98552"), (.86, "#efe4d2"), (1, "#f6efe3")]))
s = disc("latte_foam", c, r_in_l(H * .9) + .0006, H * .9, dome=.0015); assign(s, textured("Latte_foam", latte_art("latte_art", "rosetta"), .4, .15, .02))

# Мокко: стеклянная кружка с ручкой, шоколад, кофе, пена с сиропом.
c = new_model("mocha")
H, rb, rt = .1, .036, .04
prof = [(0, 0), (rb - .004, 0)] + arc(rb - .004, .004, .004, -math.pi / 2, 0, 6) + \
       [(rb + (rt - rb) * t, .004 + (H - .004) * t) for t in np.linspace(0, 1, 16)[1:]] + arc(rt - .0013, H, .0013, 0, math.pi, 6) + \
       [(rb - .0026 + (rt - rb) * t, .011 + (H - .011) * t) for t in np.linspace(1, 0, 16)[1:-1]] + [(0, .011)]
g = mesh_obj("mocha_glass", revolve(prof, 128), c); assign(g, GLASS)
handle("mocha_handle", c, rb + (rt - rb) * .55, H * .25, H * .82, reach=.03, w=.0042, d=.0075, mat=GLASS)
r_in_m = lambda zz: rb - .0026 + (rt - rb) * max(0, min(1, (zz - .011) / (H - .011)))
lv = liquid_volume("mocha_liquid", c, r_in_m, .0095, H * .9)
assign(lv, liquid_grad("Mocha_liquid", [(0, "#2a1206"), (.35, "#3d1b08"), (.5, "#6b3a1a"), (.7, "#8f5a32"), (.82, "#e9dcc6"), (1, "#f4ece0")]))
s = disc("mocha_foam", c, r_in_m(H * .9) + .0006, H * .9, dome=.004); assign(s, textured("Mocha_foam", latte_art("mocha_art", "mocha"), .45, .1, .03))

# применяем модификаторы и центрируем каждую модель
for key, coll in MODELS.items():
    for ob in coll.objects:
        bpy.context.view_layer.objects.active = ob
        for mdf in list(ob.modifiers):
            ob.select_set(True)
            bpy.ops.object.modifier_apply(modifier=mdf.name)
            ob.select_set(False)

bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "menu_models.blend"))
print("saved", flush=True)

# ------------------------------------------------------------------ проверочный рендер (все модели в ряд)
if RENDER:
    w = bpy.data.worlds.new("W"); scene.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (*srgb("#d8cdbf"), 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = .4
    keys = list(MODELS.keys())
    for i, key in enumerate(keys):
        for ob in MODELS[key].objects:
            ob.location.x += (i - (len(keys) - 1) / 2) * .17
    floor = bpy.data.meshes.new("floor"); floor.from_pydata([(-2, -2, -.008), (2, -2, -.008), (2, 2, -.008), (-2, 2, -.008)], [], [(0, 1, 2, 3)])
    fo = bpy.data.objects.new("floor", floor); scene.collection.objects.link(fo); assign(fo, ceramic("Table", "#ece4d8", .3, .2))
    for nm, loc, size, en in [("key", (-.8, -.9, 1.0), 1.2, 260), ("fill", (1, -.8, .4), 1.2, 70), ("rim", (0, .9, .6), .8, 90)]:
        l = bpy.data.lights.new(nm, "AREA"); l.size = size; l.energy = en
        o = bpy.data.objects.new(nm, l); scene.collection.objects.link(o); o.location = loc
        o.rotation_euler = (Vector((0, 0, .05)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam = bpy.data.cameras.new("cam"); cam.lens = 50
    co = bpy.data.objects.new("cam", cam); scene.collection.objects.link(co)
    co.location = (0, -1.45, .78); co.rotation_euler = (Vector((0, 0, .05)) - co.location).to_track_quat("-Z", "Y").to_euler()
    scene.camera = co
    scene.render.engine = "CYCLES"; scene.cycles.device = "CPU"; scene.cycles.samples = 48; scene.cycles.use_denoising = True
    scene.cycles.transmission_bounces = 16; scene.cycles.caustics_refractive = False; scene.cycles.caustics_reflective = False
    scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Punchy"
    scene.render.resolution_x, scene.render.resolution_y = 2000, 520
    scene.render.filepath = str(OUT / "menu_check.png")
    bpy.ops.render.render(write_still=True)
    print("rendered", flush=True)
