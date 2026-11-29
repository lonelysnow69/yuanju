"""Export the validated Blender pagoda as a Draco-compressed web asset.

Run with:
  blender --background pagoda/celestial_pagoda.blend --python pagoda/export_web.py
"""
from pathlib import Path
import re

import bpy


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "src" / "assets" / "models" / "celestial-pagoda.glb"
OUTPUT.parent.mkdir(parents=True, exist_ok=True)


def collection_names(obj):
    return [collection.name for collection in obj.users_collection]


def annotate(obj):
    names = collection_names(obj)
    for name in names:
        match = re.match(r"^0?([1-7])R?\s*\|", name)
        if match:
            obj["pagodaLevel"] = int(match.group(1))
            obj["pagodaRole"] = "storey"
            return
        if name.startswith("00 |"):
            obj["pagodaRole"] = "base"
            return
        if name.startswith("08 |"):
            obj["pagodaRole"] = "crown"
            return
        if name.startswith("09 |"):
            obj["pagodaRole"] = "aura"
            return
    obj["pagodaRole"] = "structure"


bpy.context.scene.frame_set(1)
bpy.ops.object.select_all(action="DESELECT")

selected = []
for obj in bpy.context.scene.objects:
    if obj.type != "MESH":
        continue
    if any(name.startswith("10 |") for name in collection_names(obj)):
        continue
    annotate(obj)
    obj.select_set(True)
    selected.append(obj)

turntable = bpy.data.objects.get("Turntable - rotate this empty")
if turntable:
    turntable["pagodaRole"] = "root"
    turntable.select_set(True)
    bpy.context.view_layer.objects.active = turntable
elif selected:
    bpy.context.view_layer.objects.active = selected[0]

bpy.ops.export_scene.gltf(
    filepath=str(OUTPUT),
    export_format="GLB",
    use_selection=True,
    export_extras=True,
    export_yup=True,
    export_materials="EXPORT",
    export_cameras=False,
    export_lights=False,
    export_animations=False,
    export_apply=False,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=8,
    export_draco_position_quantization=14,
    export_draco_normal_quantization=10,
    export_draco_texcoord_quantization=12,
)

print(f"EXPORTED {OUTPUT} ({OUTPUT.stat().st_size / 1024 / 1024:.2f} MiB)")
