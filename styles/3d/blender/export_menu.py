"""Экспорт моделей меню из menu_models.blend в GLB: python export_menu.py <menu_models.blend> <out_dir>"""
import sys
from pathlib import Path

import bpy  # noqa: I001

src, out = Path(sys.argv[1]), Path(sys.argv[2])
out.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(src))
for m in bpy.data.materials:
    if m.get("shadow_pass"):
        nt = m.node_tree
        nt.links.new(nt.nodes["Principled BSDF"].outputs["BSDF"], nt.nodes["Material Output"].inputs["Surface"])
root = bpy.data.collections["Menu"]
for c in root.children:
    bpy.ops.object.select_all(action="DESELECT")
    for ob in c.objects:
        ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(out / f"{c.name}.glb"), use_selection=True, export_apply=True, export_format="GLB",
                              export_yup=True, export_image_format="JPEG", export_jpeg_quality=86, export_extras=True)
    print("glb", c.name, flush=True)
