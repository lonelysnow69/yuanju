"""Structural validation for the separately saved celestial library pavilion."""
from __future__ import annotations

import hashlib
import json
import math
from pathlib import Path

import bpy


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "celestial_pagoda.blend"
TARGET = ROOT / "celestial_library_pavilion.blend"
checks = []


def check(label, condition):
    assert condition, label
    checks.append({"check": label, "result": "PASS"})


def sha256(path):
    digest = hashlib.sha256()
    with Path(path).open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest().upper()


scene = bpy.context.scene
library = bpy.data.collections.get("LIBRARY | Celestial Scripture Pavilion")
check("Saved as a distinct library asset", Path(bpy.data.filepath).resolve() == TARGET.resolve())
check("Dedicated library collection exists", library is not None and len(library.objects) >= 70)
check("Original seven-storey pagoda remains in the derived file", scene.get("storeys") == 7 and scene.get("facades_per_storey") == 8)
check("Asset is explicitly identified as a library pavilion", scene.get("asset_type") == "library_pavilion")
check("Source hash recorded in the asset still matches the source file", scene.get("source_sha256") == sha256(SOURCE))
for fragment in [
    "Grand Library Plaque | carved teal board",
    "Grand Library Plaque | 藏书阁 relief title",
    "Grand Library Entrance | left carved door",
    "Grand Library Entrance | right carved door",
    "Grand Library Entrance | gold lintel",
    "Library Annex | white jade terrace",
    "Library Annex | bookcases",
    "Scripture Galleries | gold frames",
    "Scripture Galleries | protective turquoise glass",
    "Scroll Archive | hanging manuscripts",
    "Open Book Crest | central binding",
    "Reading Desk 01 | top",
    "Crown Book Reliquary 16 | volume",
]:
    check(f"Feature exists: {fragment}", bpy.data.objects.get(fragment) is not None)
check("Three library inspection cameras", len([obj for obj in scene.objects if obj.type == "CAMERA" and obj.name.startswith("LIB CAM")]) == 3)
check("Plaque is mounted above the lowest-storey doors", bpy.data.objects["Grand Library Plaque | carved teal board"].location.z > bpy.data.objects["Grand Library Entrance | left carved door"].location.z + 0.7)
check("Model has real depth on all three axes", all(value > threshold for value, threshold in zip(bpy.data.objects["Library Annex | dark reading hall"].dimensions, (7.5, 1.8, 1.3))))
check("Detailed library remains a high density model", sum(len(mesh.vertices) for mesh in bpy.data.meshes) > 500_000)
check("All mesh coordinates are finite", all(math.isfinite(value) for mesh in bpy.data.meshes for vertex in mesh.vertices for value in vertex.co))
check("No external reference image planes", not any(node.bl_idname == "ShaderNodeTexImage" for mat in bpy.data.materials if mat.use_nodes for node in mat.node_tree.nodes))
for render in ["library_pavilion_front.png", "library_pavilion_perspective.png", "library_pavilion_rear.png"]:
    path = ROOT / "renders" / render
    check(f"Render exists: {render}", path.exists() and path.stat().st_size > 100_000)

report = {
    "checks": checks,
    "source_sha256": sha256(SOURCE),
    "target_sha256": sha256(TARGET),
    "objects": len(scene.objects),
    "library_objects": len(library.objects),
    "vertices": sum(len(mesh.vertices) for mesh in bpy.data.meshes),
    "blender": bpy.app.version_string,
}
(ROOT / "library_pavilion_validation.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("LIBRARY VALIDATION PASSED:", len(checks), "checks", flush=True)

