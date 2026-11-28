"""Blender 4.2: 4 реалистичных напитка по фото Дениса.

Запуск (bpy как модуль):  python drinks.py <out_dir> [--render] [--export] [--quick]
Создаёт drinks.blend (редактируемая сцена), рендеры renders/*.png и GLB для сайта glb/*.glb.

Модели:
  1 latte_tall    — высокий цилиндрический стакан, айс-латте (молоко снизу, эспрессо сверху), лёд, крема
  2 matcha_short  — низкий стакан, айс-матча с мраморными потёками, лёд над пенкой, деревянный поднос (только сцена)
  3 latte_ribbed  — рифлёный стакан, латте слоями, карамель на дне, шапка взбитых сливок
  4 latte_straw   — высокий стакан, айс-латте, стеклянная трубочка
"""
import math
import random
import sys
from pathlib import Path

import bpy  # noqa: I001  (bpy должен импортироваться первым)
import bmesh
from mathutils import Vector

OUT = Path(sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("--") else ".").resolve()
ARGS = set(a for a in sys.argv[1:] if a.startswith("--"))
QUICK = "--quick" in ARGS
OUT.mkdir(parents=True, exist_ok=True)
random.seed(7)

# ------------------------------------------------------------------ сцена
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def link(obj, coll):
    for c in obj.users_collection:
        c.objects.unlink(obj)
    coll.objects.link(obj)


def new_coll(name, parent=None):
    c = bpy.data.collections.new(name)
    (parent or scene.collection).children.link(c)
    return c


def mesh_obj(name, bm, coll, smooth=True):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth:
        me.shade_smooth()
    ob = bpy.data.objects.new(name, me)
    coll.objects.link(ob)
    return ob


# ------------------------------------------------------------------ геометрия
def revolve(profile, segments=128, close_axis=True):
    """Тело вращения из профиля [(r, z), ...] вокруг оси Z. Профиль идёт от оси к оси (замкнутое тело)."""
    bm = bmesh.new()
    verts = [bm.verts.new((r, 0.0, z)) for r, z in profile]
    edges = [bm.edges.new((verts[i], verts[i + 1])) for i in range(len(verts) - 1)]
    bmesh.ops.spin(bm, geom=verts + edges, cent=(0, 0, 0), axis=(0, 0, 1), angle=math.tau, steps=segments, use_duplicate=False)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return bm


def arc(cx, cz, rad, a0, a1, n):
    return [(cx + rad * math.cos(a0 + (a1 - a0) * i / n), cz + rad * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def glass_profile(R, H, wall=0.0025, base=0.007, bottom_round=0.006, taper=0.0, lip=0.0012):
    """Профиль стакана с толстым дном, скруглённым низом и закруглённой кромкой. R — внешний радиус у верха."""
    Rb = R - taper
    p = [(0.0, 0.0)]
    p += arc(Rb - bottom_round, bottom_round, bottom_round, -math.pi / 2, 0, 8)            # скругление низа снаружи
    p += [(R, H - lip)]                                                                     # внешняя стенка
    p += arc(R - lip, H - lip, lip, 0, math.pi, 8)                                          # кромка
    ri_top = R - 2 * lip
    rb_in = Rb - wall
    p += [(rb_in + (ri_top - rb_in) * 0.02, base + 0.004)]                                  # внутренняя стенка вниз
    p += arc(rb_in - 0.004, base + 0.004, 0.004, 0, -math.pi / 2, 6)                        # скругление дна внутри
    p += [(0.0, base)]
    return p, (lambda z: rb_in + (ri_top - rb_in) * max(0.0, min(1.0, (z - base) / (H - base))))


def liquid_profile(r_in, z0, z1, gap=-0.0011, n=24):
    """Объём жидкости: граница заходит внутрь толщины стенки (gap < 0), чтобы между стеклом и напитком
    не было воздушного зазора (он даёт зеркальные отражения). Так делают в продакшен-рендерах жидкостей."""
    p = [(0.0, z0)]
    p += [(r_in(z0 + 0.004) - gap - 0.0035, z0)]
    for i in range(1, n + 1):
        z = z0 + (z1 - z0) * i / n
        p.append((r_in(z) - gap, z))
    p.append((0.0, z1))
    return p


def cylinder_uv(ob, zmin, zmax):
    me = ob.data
    uv = me.uv_layers.new(name="UVMap")
    for poly in me.polygons:
        for li in poly.loop_indices:
            v = me.vertices[me.loops[li].vertex_index].co
            u = (math.atan2(v.y, v.x) / math.tau) % 1.0
            uv.data[li].uv = (u, (v.z - zmin) / max(zmax - zmin, 1e-6))


def ice_cube(name, size, coll, loc, rot):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=(size * random.uniform(.85, 1.1), size * random.uniform(.85, 1.1), size * random.uniform(.75, .95)), verts=bm.verts)
    ob = mesh_obj(name, bm, coll)
    bev = ob.modifiers.new("Bevel", "BEVEL"); bev.width = size * 0.16; bev.segments = 4; bev.limit_method = "NONE"
    sub = ob.modifiers.new("Subsurf", "SUBSURF"); sub.levels = 2; sub.render_levels = 2
    tex = bpy.data.textures.new(name + "_n", "CLOUDS"); tex.noise_scale = 0.012
    dsp = ob.modifiers.new("Melt", "DISPLACE"); dsp.texture = tex; dsp.strength = size * 0.05; dsp.mid_level = 0.5
    ob.location = loc; ob.rotation_euler = rot
    return ob


def place_ice(prefix, coll, r_in, z_top, count, size, z_span, poke=0.25):
    cubes, tries = [], 0
    while len(cubes) < count and tries < 400:
        tries += 1
        z = z_top - size * poke - random.uniform(0, z_span)
        lim = r_in(z) - size * 0.78
        a, d = random.uniform(0, math.tau), random.uniform(0, max(lim, 0.0))
        p = Vector((math.cos(a) * d, math.sin(a) * d, z))
        if any((p - c).length < size * 1.05 for c in cubes):
            continue
        cubes.append(p)
    return [ice_cube(f"{prefix}_ice{i}", size, coll, p, (random.uniform(-.5, .5), random.uniform(-.5, .5), random.uniform(0, 3))) for i, p in enumerate(cubes)]


def foam_disc(name, coll, radius, z, thick=0.004):
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, cap_ends=True, radius=radius, segments=96)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    res = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, vec=(0, 0, thick), verts=[v for v in res["geom"] if isinstance(v, bmesh.types.BMVert)])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, coll)
    ob.location.z = z - thick * 0.6
    rm = ob.modifiers.new("Remesh", "REMESH"); rm.mode = "SMOOTH"; rm.octree_depth = 7; rm.use_smooth_shade = True
    tex = bpy.data.textures.new(name + "_v", "VORONOI"); tex.noise_scale = 0.0025; tex.distance_metric = "DISTANCE"
    d = ob.modifiers.new("Bubbles", "DISPLACE"); d.texture = tex; d.strength = 0.0016; d.direction = "Z"
    return ob


def whipped_cream(name, coll, r0, z0, height, turns=3.2, star=8):
    """Шапка взбитых сливок: звёздчатый профиль (насадка-звезда) по конической спирали, с вершиной-завитком."""
    cv = bpy.data.curves.new(name + "_path", "CURVE"); cv.dimensions = "3D"
    sp = cv.splines.new("NURBS"); n = 120
    sp.points.add(n - 1)
    for i in range(n):
        t = i / (n - 1)
        a = t * turns * math.tau
        r = r0 * (1 - t) ** 0.85 * (1 + 0.06 * math.sin(a * 2.3))
        z = z0 + height * (t ** 0.9)
        if t > 0.92:
            r *= 0.6; z += (t - .92) * height * .6
        sp.points[i].co = (r * math.cos(a), r * math.sin(a), z, 1)
    sp.use_endpoint_u = True; sp.order_u = 4
    prof = bpy.data.curves.new(name + "_star", "CURVE"); prof.dimensions = "2D"
    ps = prof.splines.new("POLY"); m = star * 2; ps.points.add(m - 1)
    for i in range(m):
        a = i / m * math.tau; rr = 0.0105 if i % 2 == 0 else 0.0072
        ps.points[i].co = (rr * math.cos(a), rr * math.sin(a), 0, 1)
    ps.use_cyclic_u = True
    pob = bpy.data.objects.new(name + "_starobj", prof); coll.objects.link(pob); pob.hide_render = True; pob.hide_viewport = True
    cv.bevel_mode = "OBJECT"; cv.bevel_object = pob; cv.use_fill_caps = True; cv.resolution_u = 24
    # сужение к концу
    for i, p in enumerate(sp.points):
        p.radius = 1.15 - 0.75 * (i / (n - 1)) ** 1.4
    ob = bpy.data.objects.new(name, cv); coll.objects.link(ob)
    bpy.context.view_layer.update()
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(deps))
    mob = bpy.data.objects.new(name, me); coll.objects.link(mob)
    bpy.data.objects.remove(ob); bpy.data.objects.remove(pob)
    me.shade_smooth()
    sub = mob.modifiers.new("Subsurf", "SUBSURF"); sub.levels = 1; sub.render_levels = 2
    tex = bpy.data.textures.new(name + "_c", "CLOUDS"); tex.noise_scale = 0.004
    d = mob.modifiers.new("Soft", "DISPLACE"); d.texture = tex; d.strength = 0.0012
    return mob


def straw_glass(name, coll, p0, p1, r=0.0045, wall=0.0009):
    cv = bpy.data.curves.new(name, "CURVE"); cv.dimensions = "3D"
    sp = cv.splines.new("POLY"); sp.points.add(1)
    sp.points[0].co = (*p0, 1); sp.points[1].co = (*p1, 1)
    cv.bevel_depth = r; cv.bevel_resolution = 6; cv.use_fill_caps = False
    ob = bpy.data.objects.new(name, cv); coll.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    mob = bpy.data.objects.new(name, me); coll.objects.link(mob); bpy.data.objects.remove(ob)
    sol = mob.modifiers.new("Wall", "SOLIDIFY"); sol.thickness = wall; sol.offset = -1
    bv = mob.modifiers.new("Bevel", "BEVEL"); bv.width = wall * 0.45; bv.segments = 2
    me.shade_smooth()
    return mob


# ------------------------------------------------------------------ материалы
def principled(name):
    m = bpy.data.materials.new(name); m.use_nodes = True
    return m, m.node_tree.nodes["Principled BSDF"], m.node_tree


def shadow_pass(m, b, nt):
    """Свет проходит сквозь стекло/лёд к напитку (без медленных каустик): для теневых лучей материал прозрачный."""
    out = nt.nodes["Material Output"]
    lp = nt.nodes.new("ShaderNodeLightPath"); tr = nt.nodes.new("ShaderNodeBsdfTransparent"); mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(lp.outputs["Is Shadow Ray"], mix.inputs["Fac"])
    nt.links.new(b.outputs["BSDF"], mix.inputs[1]); nt.links.new(tr.outputs["BSDF"], mix.inputs[2])
    nt.links.new(mix.outputs["Shader"], out.inputs["Surface"])
    m["shadow_pass"] = True


def direct_for_export(m):
    nt = m.node_tree
    nt.links.new(nt.nodes["Principled BSDF"].outputs["BSDF"], nt.nodes["Material Output"].inputs["Surface"])


def mat_glass(name="Glass", rough=0.0):
    m, b, nt = principled(name)
    b.inputs["Base Color"].default_value = (1, 1, 1, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["IOR"].default_value = 1.5
    b.inputs["Transmission Weight"].default_value = 1.0
    shadow_pass(m, b, nt)
    return m


def mat_ice():
    m, b, nt = principled("Ice")
    b.inputs["Base Color"].default_value = (0.97, 0.99, 1, 1)
    b.inputs["Roughness"].default_value = 0.06
    b.inputs["IOR"].default_value = 1.31
    b.inputs["Transmission Weight"].default_value = 1.0
    noise = nt.nodes.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 180
    bump = nt.nodes.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.08
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"]); nt.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    shadow_pass(m, b, nt)
    return m


def mat_liquid(name, stops, zmin, zmax, swirl=0.34, sss=(1, .82, .62), rough=0.12, noise_scale=55.0, trans=None):
    """Размешанный напиток: цвет = рампа( высота + шум ). Шум fBm с искажением даёт облака и потёки."""
    m, b, nt = principled(name)
    N = nt.nodes; L = nt.links
    tc = N.new("ShaderNodeTexCoord")
    sep = N.new("ShaderNodeSeparateXYZ"); L.new(tc.outputs["Object"], sep.inputs[0])
    mr = N.new("ShaderNodeMapRange"); mr.inputs["From Min"].default_value = zmin; mr.inputs["From Max"].default_value = zmax
    L.new(sep.outputs["Z"], mr.inputs["Value"])
    nz = N.new("ShaderNodeTexNoise"); nz.noise_dimensions = "3D"
    nz.inputs["Scale"].default_value = noise_scale; nz.inputs["Detail"].default_value = 9; nz.inputs["Roughness"].default_value = .62
    nz.inputs["Distortion"].default_value = 1.6
    L.new(tc.outputs["Object"], nz.inputs["Vector"])
    sub = N.new("ShaderNodeMath"); sub.operation = "SUBTRACT"; sub.inputs[1].default_value = 0.5
    L.new(nz.outputs["Fac"], sub.inputs[0])
    mul = N.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = swirl
    L.new(sub.outputs[0], mul.inputs[0])
    add = N.new("ShaderNodeMath"); add.operation = "ADD"
    L.new(mr.outputs["Result"], add.inputs[0]); L.new(mul.outputs[0], add.inputs[1])
    ramp = N.new("ShaderNodeValToRGB"); ramp.color_ramp.interpolation = "EASE"
    els = ramp.color_ramp.elements
    els[0].position, els[0].color = stops[0][0], (*stops[0][1], 1)
    els[1].position, els[1].color = stops[-1][0], (*stops[-1][1], 1)
    for pos, c in stops[1:-1]:
        e = els.new(pos); e.color = (*c, 1)
    L.new(add.outputs[0], ramp.inputs["Fac"])
    L.new(ramp.outputs["Color"], b.inputs["Base Color"])
    L.new(ramp.outputs["Color"], b.inputs["Subsurface Radius"])
    b.inputs["Subsurface Weight"].default_value = 0.55
    b.inputs["Subsurface Scale"].default_value = 0.004
    b.inputs["Roughness"].default_value = rough
    b.inputs["Coat Weight"].default_value = 0.25
    b.inputs["IOR"].default_value = 1.34
    if trans:  # кофейная часть полупрозрачная (видно лёд), молочная плотная
        tr = N.new("ShaderNodeValToRGB"); tr.color_ramp.interpolation = "EASE"
        te = tr.color_ramp.elements
        te[0].position, te[0].color = trans[0][0], (trans[0][1],) * 3 + (1,)
        te[1].position, te[1].color = trans[-1][0], (trans[-1][1],) * 3 + (1,)
        for pos, v in trans[1:-1]:
            e = te.new(pos); e.color = (v, v, v, 1)
        L.new(add.outputs[0], tr.inputs["Fac"])
        L.new(tr.outputs["Color"], b.inputs["Transmission Weight"])
    m["bake_node"] = ramp.name
    return m


def mat_simple(name, color, rough=0.4, sss=0.0, coat=0.0):
    m, b, _ = principled(name)
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Subsurface Weight"].default_value = sss
    b.inputs["Subsurface Scale"].default_value = 0.003
    b.inputs["Coat Weight"].default_value = coat
    return m


def mat_foam(name, c1, c2, scale=900.0):
    m, b, nt = principled(name)
    N = nt.nodes; L = nt.links
    v = N.new("ShaderNodeTexVoronoi"); v.inputs["Scale"].default_value = scale
    ramp = N.new("ShaderNodeValToRGB"); ramp.color_ramp.elements[0].color = (*c2, 1); ramp.color_ramp.elements[1].color = (*c1, 1)
    ramp.color_ramp.elements[0].position = 0.05; ramp.color_ramp.elements[1].position = 0.5
    L.new(v.outputs["Distance"], ramp.inputs["Fac"]); L.new(ramp.outputs["Color"], b.inputs["Base Color"])
    bump = N.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = .35
    L.new(v.outputs["Distance"], bump.inputs["Height"]); L.new(bump.outputs["Normal"], b.inputs["Normal"])
    b.inputs["Roughness"].default_value = .35
    b.inputs["Subsurface Weight"].default_value = .3; b.inputs["Subsurface Scale"].default_value = .002
    return m


def mat_wood():
    m, b, nt = principled("Wood")
    N = nt.nodes; L = nt.links
    tc = N.new("ShaderNodeTexCoord"); mp = N.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = (1, 18, 1)
    L.new(tc.outputs["Object"], mp.inputs["Vector"])
    w = N.new("ShaderNodeTexWave"); w.wave_type = "BANDS"; w.inputs["Scale"].default_value = 6; w.inputs["Distortion"].default_value = 7; w.inputs["Detail"].default_value = 6
    L.new(mp.outputs["Vector"], w.inputs["Vector"])
    ramp = N.new("ShaderNodeValToRGB"); ramp.color_ramp.elements[0].color = (.16, .08, .035, 1); ramp.color_ramp.elements[1].color = (.36, .2, .1, 1)
    L.new(w.outputs["Fac"], ramp.inputs["Fac"]); L.new(ramp.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = .45; b.inputs["Coat Weight"].default_value = .4
    return m


def assign(ob, mat):
    ob.data.materials.clear(); ob.data.materials.append(mat)


def srgb(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c)


GLASS = mat_glass()
ICE = mat_ice()

# ------------------------------------------------------------------ модели
MODELS = []


def build_glass(coll, key, R, H, **kw):
    prof, r_in = glass_profile(R, H, **kw)
    g = mesh_obj(f"{key}_glass", revolve(prof, 160), coll)
    assign(g, GLASS)
    return g, r_in, kw.get("base", 0.007)


def model_latte_tall(coll, key="latte_tall", straw=False, coffee_top=0.62):
    R, H = 0.036, 0.142
    g, r_in, base = build_glass(coll, key, R, H, wall=0.0024, base=0.008, bottom_round=0.005)
    z0, z1 = base - 0.0015, H * 0.88
    liq = mesh_obj(f"{key}_liquid", revolve(liquid_profile(r_in, z0, z1), 128), coll)
    cylinder_uv(liq, z0, z1)
    stops = [(0.0, srgb("#f4efe0")), (coffee_top - 0.1, srgb("#efe5cf")), (coffee_top, srgb("#c99a66")),
             (coffee_top + 0.1, srgb("#7a4420")), (coffee_top + 0.2, srgb("#3d1c08")), (1.0, srgb("#2a1205"))]
    assign(liq, mat_liquid(f"{key}_Liquid", stops, z0, z1, swirl=0.42,
                           trans=[(0.0, 0.0), (coffee_top + 0.04, 0.0), (coffee_top + 0.18, 0.55), (1.0, 0.7)]))
    foam = foam_disc(f"{key}_crema", coll, r_in(z1) - 0.0008, z1)
    assign(foam, mat_foam(f"{key}_Crema", srgb("#b07a44"), srgb("#5a2e10")))
    ice = place_ice(key, coll, r_in, z1, 8 if not straw else 7, 0.023, 0.06, poke=0.35)
    for i in ice:
        assign(i, ICE)
    if straw:
        s = straw_glass(f"{key}_straw", coll, (-0.012, 0.004, base + 0.006), (-0.045, 0.012, H + 0.07))
        assign(s, GLASS)
    return (z0, z1)


def model_matcha(coll, key="matcha_short"):
    R, H = 0.041, 0.098
    g, r_in, base = build_glass(coll, key, R, H, wall=0.0026, base=0.0075, bottom_round=0.006)
    z0, z1 = base - 0.0015, H * 0.9
    liq = mesh_obj(f"{key}_liquid", revolve(liquid_profile(r_in, z0, z1), 128), coll)
    cylinder_uv(liq, z0, z1)
    stops = [(0.0, srgb("#f0ecd9")), (0.18, srgb("#ece8d2")), (0.32, srgb("#a9c46a")), (0.45, srgb("#4f8a1c")),
             (0.7, srgb("#3f7a12")), (1.0, srgb("#4b8f16"))]
    assign(liq, mat_liquid(f"{key}_Liquid", stops, z0, z1, swirl=0.55, noise_scale=48,
                           trans=[(0.0, 0.0), (0.4, 0.0), (0.62, 0.3), (1.0, 0.38)]))
    foam = foam_disc(f"{key}_foam", coll, r_in(z1) - 0.0008, z1, thick=0.005)
    assign(foam, mat_foam(f"{key}_Foam", srgb("#7cbd2a"), srgb("#4d8f12"), scale=1400))
    for i in place_ice(key, coll, r_in, z1, 7, 0.022, 0.03, poke=0.55):
        assign(i, ICE)
    return (z0, z1)


def model_ribbed(coll, key="latte_ribbed"):
    R, H = 0.04, 0.1
    prof, r_in = glass_profile(R, H, wall=0.0028, base=0.007, bottom_round=0.006)
    bm = revolve(prof, 384)
    ribs = 44
    for v in bm.verts:
        r = math.hypot(v.co.x, v.co.y)
        if r > R - 0.0015 and 0.006 < v.co.z < H - 0.003:      # только внешняя стенка, рифление
            a = math.atan2(v.co.y, v.co.x)
            k = 0.5 + 0.5 * math.cos(a * ribs)
            nr = r + 0.0011 * (k ** 0.6)
            v.co.x, v.co.y = v.co.x / r * nr, v.co.y / r * nr
    g = mesh_obj(f"{key}_glass", bm, coll)
    assign(g, GLASS)
    z0, z1 = 0.0055, H * 0.93
    liq = mesh_obj(f"{key}_liquid", revolve(liquid_profile(r_in, z0, z1), 128), coll)
    cylinder_uv(liq, z0, z1)
    stops = [(0.0, srgb("#6b3510")), (0.05, srgb("#8c4f1e")), (0.09, srgb("#cfb08a")), (0.42, srgb("#c9a57c")),
             (0.55, srgb("#efe7d8")), (1.0, srgb("#f7f3ea"))]
    assign(liq, mat_liquid(f"{key}_Liquid", stops, z0, z1, swirl=0.08, noise_scale=30))
    foam = foam_disc(f"{key}_foam", coll, r_in(z1) - 0.0008, z1, thick=0.003)
    assign(foam, mat_foam(f"{key}_Foam", srgb("#fbf8f0"), srgb("#e9dcc4"), scale=500))
    cream = whipped_cream(f"{key}_cream", coll, r_in(z1) * 0.92, z1 + 0.002, 0.055)
    assign(cream, mat_simple(f"{key}_Cream", srgb("#fbf6ea"), rough=.32, sss=.5, coat=.15))
    return (z0, z1)


SCENE_ITEMS = {}


def staging(coll, key, tray=False):
    # белый стол и тёплая стена (циклорама) — только для рендера
    bm = bmesh.new()
    prof = [(-0.6, -0.4, 0)]
    verts = []
    for i in range(24):
        t = i / 23
        y = -0.4 + 0.55 * min(t / 0.6, 1)
        z = 0 if t < .6 else 0.12 * ((t - .6) / .4) ** 1.8 * 4
        verts.append((y, z))
    me = bpy.data.meshes.new(key + "_backdrop")
    vs, fs = [], []
    for x in (-0.6, 0.6):
        for y, z in verts:
            vs.append((x, y, z))
    n = len(verts)
    for i in range(n - 1):
        fs.append((i, i + 1, n + i + 1, n + i))
    me.from_pydata(vs, [], fs); me.shade_smooth()
    bd = bpy.data.objects.new(key + "_backdrop", me); coll.objects.link(bd)
    assign(bd, mat_simple("Table", srgb("#e9e1d6"), rough=.25, coat=.3))
    if tray:
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=(0.2, 0.15, 0.012), verts=bm.verts)
        t = mesh_obj(key + "_tray", bm, coll, smooth=False); t.location.z = -0.006
        bv = t.modifiers.new("Bevel", "BEVEL"); bv.width = 0.003; bv.segments = 3
        assign(t, mat_wood())
        bd.location.z = -0.012
    return bd


# ------------------------------------------------------------------ свет и камера
def lights_and_world():
    w = bpy.data.worlds.new("World"); scene.world = w; w.use_nodes = True
    w.node_tree.nodes["Background"].inputs["Color"].default_value = (*srgb("#d9cfc2"), 1)
    w.node_tree.nodes["Background"].inputs["Strength"].default_value = 0.35
    def area(name, loc, size, power, color, target=(0, 0, 0.06)):
        l = bpy.data.lights.new(name, "AREA"); l.size = size; l.energy = power; l.color = color; l.shape = "RECTANGLE"; l.size_y = size * 1.6
        ob = bpy.data.objects.new(name, l); scene.collection.objects.link(ob); ob.location = loc
        d = Vector(target) - Vector(loc); ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
        return ob
    area("Key_window", (-0.55, -0.35, 0.45), 0.5, 95, (1, .95, .88))
    area("Fill", (0.6, -0.4, 0.2), 0.6, 22, (1, 1, 1))
    area("Rim", (0.15, 0.5, 0.35), 0.3, 40, (1, .97, .92))


def camera(name, target, dist, height, angle=0.0, lens=85):
    cam = bpy.data.cameras.new(name); cam.lens = lens; cam.dof.use_dof = True; cam.dof.aperture_fstop = 5.6
    ob = bpy.data.objects.new(name, cam); scene.collection.objects.link(ob)
    ob.location = (math.sin(angle) * dist, -math.cos(angle) * dist, height)
    d = Vector(target) - ob.location; ob.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam.dof.focus_distance = d.length
    return ob


# ------------------------------------------------------------------ сборка
ROOT = new_coll("Drinks")
BUILD = [
    ("1_latte_tall", lambda c: model_latte_tall(c, "latte_tall"), 0.142, False),
    ("2_matcha_short", lambda c: model_matcha(c), 0.098, True),
    ("3_latte_ribbed", lambda c: model_ribbed(c), 0.16, False),
    ("4_latte_straw", lambda c: model_latte_tall(c, "latte_straw", straw=True, coffee_top=0.45), 0.2, False),
]
lights_and_world()
COLLS = {}
for name, fn, h, tray in BUILD:
    c = new_coll(name, ROOT)
    st = new_coll(name + "_stage", ROOT)
    fn(c)
    staging(st, name, tray)
    COLLS[name] = (c, st, h)

r = scene.render
r.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 24 if QUICK else 128
scene.cycles.use_denoising = True
scene.cycles.transmission_bounces = 24; scene.cycles.transparent_max_bounces = 24
scene.cycles.max_bounces = 32; scene.cycles.glossy_bounces = 12
scene.cycles.caustics_reflective = False; scene.cycles.caustics_refractive = False
scene.cycles.blur_glossy = 1.0
scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Punchy"; scene.view_settings.exposure = -0.35
r.resolution_x, r.resolution_y = (480, 600) if QUICK else (900, 1125)
r.film_transparent = False


def isolate(active):
    for name, (c, st, _) in COLLS.items():
        vis = name == active
        for coll in (c, st):
            coll.hide_render = not vis
            coll.hide_viewport = not vis


if "--render" in ARGS:
    (OUT / "renders").mkdir(exist_ok=True)
    for name, (c, st, h) in COLLS.items():
        isolate(name)
        for i, (ang, height, dist) in enumerate([(0.0, h * .62, .62), (0.75, h * 1.45, .6)]):
            cam = camera(f"Cam_{name}_{i}", (0, 0, h * .45), dist * (h / .142) ** .55, height, ang)
            scene.camera = cam
            r.filepath = str(OUT / "renders" / f"{name}_{i + 1}.png")
            bpy.ops.render.render(write_still=True)
            print("render", r.filepath, flush=True)
    isolate(None)
    for name, (c, st, _) in COLLS.items():
        c.hide_render = c.hide_viewport = False

for name, (c, st, _) in COLLS.items():
    c.hide_render = c.hide_viewport = False
    st.hide_render = st.hide_viewport = False

bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "drinks.blend"))
print("saved", OUT / "drinks.blend", flush=True)


# ------------------------------------------------------------------ экспорт GLB (запекаем процедурные цвета напитка)
def bake_color(ob, size=1024):
    mat = ob.active_material
    nt = mat.node_tree
    img = bpy.data.images.new(ob.name + "_color", size, size)
    node = nt.nodes.new("ShaderNodeTexImage"); node.image = img
    nt.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    scene.cycles.samples = 8
    scene.render.bake.use_pass_direct = False; scene.render.bake.use_pass_indirect = False; scene.render.bake.use_pass_color = True
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"}, margin=8)
    img.filepath_raw = str(OUT / "glb" / f"{ob.name}_color.png"); img.file_format = "PNG"; img.save()
    # заменяем процедурный цвет на текстуру (glTF понимает только текстуры)
    b = nt.nodes["Principled BSDF"]
    for l in list(b.inputs["Base Color"].links):
        nt.links.remove(l)
    nt.links.new(node.outputs["Color"], b.inputs["Base Color"])
    return img


if "--export" in ARGS:
    (OUT / "glb").mkdir(exist_ok=True)
    for m in bpy.data.materials:
        if m.get("shadow_pass"):
            direct_for_export(m)
    for name, (c, st, _) in COLLS.items():
        for ob in c.objects:
            if ob.name.endswith("_liquid"):
                bake_color(ob)
            if ob.name.endswith(("_crema", "_foam")):
                me = ob.data
                if not me.uv_layers:
                    me.uv_layers.new()
                bake_color(ob, 512)
        bpy.ops.object.select_all(action="DESELECT")
        for ob in c.objects:
            ob.select_set(True)
        bpy.ops.export_scene.gltf(filepath=str(OUT / "glb" / f"{name}.glb"), use_selection=True, export_apply=True,
                                  export_format="GLB", export_yup=True, export_image_format="JPEG", export_jpeg_quality=88)
        print("glb", name, flush=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "drinks_baked.blend"))
