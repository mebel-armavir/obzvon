"""Запекание света из Blender в модель напитка для сайта (качество «почти как рендер»).

Запуск: python bake_lit.py <файл.blend> <out_dir> <коллекция> [samples] [--dark]
Пример: python bake_lit.py drinks.blend ../glb_lit 3_latte_ribbed 32
        python bake_lit.py menu_models.blend ../glb_dark cappuccino 32 --dark
--dark: тёмная студия с золотистым светом (для сайта «Корица»), вместо света из файла.

Что делает:
- считает в Cycles освещение (свет, тени, отражённый свет, подповерхностное рассеивание) напитка, пенки, сливок
  и «рисует» его в текстуры; браузеру остаётся показать готовое;
- запекает мягкую тень под стаканом в отдельную прозрачную картинку <коллекция>_shadow.png;
- стекло не запекается: в браузере оно живое (преломление, блики);
- сохраняет <коллекция>_lit.glb, у запечённых объектов в extras: baked=1, bake_gain=k (яркость = текстура / k).
"""
import sys
from pathlib import Path

import bpy  # noqa: I001
import numpy as np

src, out, name = Path(sys.argv[1]), Path(sys.argv[2]), sys.argv[3]
args = [a for a in sys.argv[4:] if not a.startswith("--")]
samples = int(args[0]) if args else 96
DARK = "--dark" in sys.argv
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(src))
scene = bpy.context.scene
for im in bpy.data.images:   # проверка: все картинки материалов на месте (иначе Blender красит их розовым)
    if im.source == "FILE":
        im.reload()
        if not im.has_data and im.size[0] == 0:
            print("НЕТ КАРТИНКИ:", im.filepath, flush=True)
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = samples
scene.render.bake.margin = 12

coll = bpy.data.collections[name]
stage = None if DARK else bpy.data.collections.get(name + "_stage")
for c in bpy.data.collections:   # видно только нужную модель (и её фон в светлом режиме)
    vis = c in (coll, stage) or coll.name in [x.name for x in c.children_recursive]
    c.hide_render = not vis
    c.hide_viewport = not vis
for ob in scene.collection.objects:
    if ob.type == "MESH":
        ob.hide_render = True

from mathutils import Vector
BOX = [ob.matrix_world @ Vector(c) for ob in coll.objects if ob.type == "MESH" for c in ob.bound_box]
ZMIN = min(v.z for v in BOX)

if DARK:   # тёмная студия: почти чёрный фон, тёплый золотой ключевой и контровой свет, тёмный пол
    for ob in [o for o in bpy.data.objects if o.type == "LIGHT"]:
        bpy.data.objects.remove(ob)
    w = bpy.data.worlds.new("Dark"); scene.world = w; w.use_nodes = True
    bg = w.node_tree.nodes["Background"]; bg.inputs["Color"].default_value = (.03, .018, .01, 1); bg.inputs["Strength"].default_value = 1
    box = BOX
    h = max(v.z for v in box); aim = Vector((0, 0, h * .45)); k = max(h / .1, .6)
    for nm, loc, sz, en, col in [("key", (-.5, -.45, .5), (.45, .7), 70, (1, .8, .55)), ("rim", (.35, .45, .32), (.25, .55), 85, (1, .68, .36)),
                                 ("rim2", (-.4, .4, .25), (.2, .45), 30, (1, .72, .42)), ("fill", (.6, -.5, .15), (.6, .6), 7, (1, .9, .8))]:
        L = bpy.data.lights.new(nm, "AREA"); L.shape = "RECTANGLE"; L.size, L.size_y = sz[0] * k, sz[1] * k
        L.energy = en * k * k * .3; L.color = col
        o = bpy.data.objects.new(nm, L); scene.collection.objects.link(o); o.location = Vector(loc) * k
        o.rotation_euler = (aim - o.location).to_track_quat("-Z", "Y").to_euler()
    fl = bpy.data.meshes.new("dark_floor"); fl.from_pydata([(-3, -3, 0), (3, -3, 0), (3, 3, 0), (-3, 3, 0)], [], [(0, 1, 2, 3)])
    fo = bpy.data.objects.new("dark_floor", fl); scene.collection.objects.link(fo)
    fm = bpy.data.materials.new("dark_floor"); fm.use_nodes = True
    fm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.035, .022, .014, 1)
    fm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = .4
    fl.materials.append(fm)
    fo.location.z = ZMIN
    scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Punchy"; scene.view_settings.exposure = -.2


def is_glass(ob):
    return any(m and m.get("shadow_pass") for m in ob.data.materials)


def select_only(ob):
    bpy.ops.object.select_all(action="DESELECT")
    ob.hide_set(False)
    ob.select_set(True)
    bpy.context.view_layer.objects.active = ob


def srgb(x):
    x = np.clip(x, 0, 1)
    return np.where(x <= .0031308, x * 12.92, 1.055 * np.power(x, 1 / 2.4) - .055)


def bake_float(ob, size, setup=None):
    img = bpy.data.images.new(ob.name + "_bake", size, size, float_buffer=True)
    nodes = []
    for m in ob.data.materials:
        n = m.node_tree.nodes.new("ShaderNodeTexImage"); n.image = img
        m.node_tree.nodes.active = n; nodes.append((m, n))
    select_only(ob)
    bpy.ops.object.bake(type="COMBINED", pass_filter={"DIRECT", "INDIRECT", "DIFFUSE", "TRANSMISSION", "EMIT"})
    px = np.array(img.pixels[:], dtype=np.float32).reshape(size, size, 4)
    for m, n in nodes:
        m.node_tree.nodes.remove(n)
    bpy.data.images.remove(img)
    return px


def save_png(px, path, size):
    img = bpy.data.images.new(path.stem, size, size, alpha=True)
    img.pixels[:] = px.ravel()
    img.filepath_raw = str(path); img.file_format = "PNG"; img.save()
    return img


# --- 1. запекаем свет на напиток, пенку, сливки
baked = []
for ob in list(coll.objects):
    if ob.type != "MESH" or is_glass(ob):
        continue
    select_only(ob)
    me = ob.data
    uv = me.uv_layers.new(name="bake")
    me.uv_layers.active = uv
    # развёртку делаем на гладкой исходной сетке (до шума и подразделения): крупные куски, без «пыли»;
    # нормали разворачиваем наружу, иначе запекается тёмная изнанка
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.008)
    bpy.ops.object.mode_set(mode="OBJECT")
    for mdf in list(ob.modifiers):  # модификаторы применяем, иначе UV теряется при запекании
        bpy.ops.object.modifier_apply(modifier=mdf.name)
    if len(ob.data.polygons) > 40000:  # для браузера упрощаем сетку, детали остаются в запечённой текстуре
        dm = ob.modifiers.new("Decimate", "DECIMATE"); dm.ratio = 40000 / len(ob.data.polygons)
        bpy.ops.object.modifier_apply(modifier=dm.name)
    me = ob.data
    if "bake" not in me.uv_layers:  # модификатор (например, ремеш) стёр развёртку: делаем заново
        me.uv_layers.active = me.uv_layers.new(name="bake")
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.008)
        bpy.ops.object.mode_set(mode="OBJECT")
    size = 2048 if "cream" in ob.name else 1024
    print("bake", ob.name, size, flush=True)
    px = bake_float(ob, size)
    rgb = px[..., :3]
    covered = rgb.max(-1)[rgb.max(-1) > 1e-6]  # только запечённые пиксели, без пустых полей развёртки
    med = float(np.median(srgb(covered)))
    print("check", ob.name, "яркость", round(med, 2), "ТЁМНО!" if med < .25 else "ok", flush=True)
    baked.append((ob, np.dstack([rgb, np.ones(rgb.shape[:2])]), size, 1.0))

# заменяем материалы на запечённые текстуры (до экспорта, после всех запеканий)
for ob, lit, size, gain in baked:
    # сохраняем с цветокоррекцией сцены (AgX Punchy, экспозиция), как у рендеров: в браузере цвет 1:1 без пересчёта
    f = bpy.data.images.new(ob.name + "_f", size, size, alpha=True, float_buffer=True)
    f.pixels[:] = lit.astype(np.float32).ravel()
    path = out / f"{ob.name}_lit.png"
    scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGB"
    f.save_render(str(path), scene=scene)
    bpy.data.images.remove(f)
    img = bpy.data.images.load(str(path))
    m = bpy.data.materials.new(ob.name + "_lit"); m.use_nodes = True
    nt = m.node_tree; b = nt.nodes["Principled BSDF"]
    t = nt.nodes.new("ShaderNodeTexImage"); t.image = img
    uvn = nt.nodes.new("ShaderNodeUVMap"); uvn.uv_map = "bake"
    nt.links.new(uvn.outputs["UV"], t.inputs["Vector"])
    nt.links.new(t.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = .45
    me = ob.data
    me.materials.clear(); me.materials.append(m)
    for l in [l for l in me.uv_layers if l.name != "bake"]:
        me.uv_layers.remove(l)
    ob["baked"] = 1
    ob["bake_gain"] = gain

# --- 2. тень под стаканом: белая плоскость, свет со стаканом / свет без стакана
S = 512
bpy.ops.mesh.primitive_plane_add(size=.36, location=(0, 0, ZMIN + .0004))
pl = bpy.context.active_object; pl.name = name + "_shadow"
pm = bpy.data.materials.new("shadow_white"); pm.use_nodes = True
pm.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (.8, .8, .8, 1)
pm.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 1
pl.data.materials.append(pm)
with_obj = bake_float(pl, S)[..., :3].mean(-1)
for ob in coll.objects:
    ob.hide_render = True
without = bake_float(pl, S)[..., :3].mean(-1)
for ob in coll.objects:
    ob.hide_render = False
ratio = np.clip(with_obj / np.maximum(without, 1e-4), 0, 1)
a = (1 - ratio)
yy, xx = np.mgrid[0:S, 0:S] / (S - 1) * 2 - 1
a *= np.clip((1 - np.hypot(xx, yy)) * 3, 0, 1)  # мягко гасим к краям
sh = np.dstack([np.full((S, S), .16), np.full((S, S), .11), np.full((S, S), .07), np.clip(a * 1.1, 0, 1)])
save_png(sh, out / f"{name}_shadow.png", S)
bpy.data.objects.remove(pl)
print("shadow ok", flush=True)

# --- 3. экспорт GLB (стекло: Principled напрямую в выход, без трюка с тенью)
for m in bpy.data.materials:
    if m.get("shadow_pass"):
        nt = m.node_tree
        nt.links.new(nt.nodes["Principled BSDF"].outputs["BSDF"], nt.nodes["Material Output"].inputs["Surface"])
bpy.ops.object.select_all(action="DESELECT")
for ob in coll.objects:
    ob.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(out / f"{name}_lit.glb"), use_selection=True, export_apply=True,
                          export_format="GLB", export_yup=True, export_image_format="JPEG",
                          export_jpeg_quality=92, export_extras=True)
print("glb ok", out / f"{name}_lit.glb", flush=True)
