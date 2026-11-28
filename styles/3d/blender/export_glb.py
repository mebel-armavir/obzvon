"""Экспорт моделей из drinks.blend в GLB для сайта.

Запуск: python export_glb.py <drinks.blend> <out_dir>
Процедурный цвет напитка запекается в текстуру (glTF понимает только текстуры), пенка и сливки
получают простой цвет, стекло и лёд экспортируются с прозрачностью (KHR_materials_transmission).
"""
import sys
from pathlib import Path

import bpy  # noqa: I001

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(src))
scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 4

# стекло и лёд: Principled напрямую в выход (без трюка с тенью — он только для рендера)
for m in bpy.data.materials:
    if m.get("shadow_pass"):
        nt = m.node_tree
        nt.links.new(nt.nodes["Principled BSDF"].outputs["BSDF"], nt.nodes["Material Output"].inputs["Surface"])


def flat(m, rgb, rough=0.4):
    nt = m.node_tree
    b = nt.nodes["Principled BSDF"]
    for l in list(b.inputs["Base Color"].links):
        nt.links.remove(l)
    b.inputs["Base Color"].default_value = (*rgb, 1)
    b.inputs["Roughness"].default_value = rough


FOAM = {"latte_tall_Crema": (0.32, 0.17, 0.07), "latte_straw_Crema": (0.32, 0.17, 0.07),
        "matcha_short_Foam": (0.18, 0.42, 0.05), "latte_ribbed_Foam": (0.93, 0.9, 0.84)}
for name, rgb in FOAM.items():
    if name in bpy.data.materials:
        flat(bpy.data.materials[name], rgb, 0.5)


def bake(ob, size=1024):
    mat = ob.active_material
    nt = mat.node_tree
    img = bpy.data.images.new(ob.name + "_color", size, size)
    node = nt.nodes.new("ShaderNodeTexImage"); node.image = img
    nt.nodes.active = node
    bpy.ops.object.select_all(action="DESELECT")
    ob.select_set(True); bpy.context.view_layer.objects.active = ob
    b = scene.render.bake
    b.use_pass_direct = False; b.use_pass_indirect = False; b.use_pass_color = True; b.margin = 8
    bpy.ops.object.bake(type="DIFFUSE", pass_filter={"COLOR"})
    img.filepath_raw = str(out / f"{ob.name}_color.png"); img.file_format = "PNG"; img.save()
    p = nt.nodes["Principled BSDF"]
    for l in list(p.inputs["Base Color"].links):
        nt.links.remove(l)
    nt.links.new(node.outputs["Color"], p.inputs["Base Color"])
    # прозрачность кофейной части в вебе не нужна: напиток плотный
    for l in list(p.inputs["Transmission Weight"].links):
        nt.links.remove(l)
    p.inputs["Transmission Weight"].default_value = 0.0
    print("baked", ob.name, flush=True)


drinks = [c for c in bpy.data.collections if c.name[:2] in ("1_", "2_", "3_", "4_") and not c.name.endswith("_stage")]
for c in drinks:
    for ob in c.objects:
        if ob.name.endswith("_liquid"):
            bake(ob)
for c in drinks:
    bpy.ops.object.select_all(action="DESELECT")
    for ob in c.objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out / f"{c.name}.glb"), use_selection=True, export_apply=True,
                              export_format="GLB", export_yup=True, export_image_format="JPEG", export_jpeg_quality=88)
    print("glb", c.name, flush=True)
