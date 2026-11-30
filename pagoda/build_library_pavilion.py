"""Create a celestial library pavilion as a NEW Blender file.

The detailed seven-storey pagoda is opened only as a source.  All added
library geometry is saved to ``celestial_library_pavilion.blend`` so the
original pagoda remains untouched.
"""
from __future__ import annotations

import hashlib
import json
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector


ROOT = Path(__file__).resolve().parent
SOURCE = ROOT / "celestial_pagoda.blend"
TARGET = ROOT / "celestial_library_pavilion.blend"
RENDER_DIR = ROOT / "renders"
TAU = math.tau
random.seed(7331)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda: stream.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest().upper()


SOURCE_HASH = sha256(SOURCE)
if not bpy.data.filepath or Path(bpy.data.filepath).resolve() != SOURCE.resolve():
    # Running this script with ``blender --python`` opens the source first.
    # Blender's interactive console reloads its context when a main file opens;
    # in that case, run the same script once more and this guard continues safely.
    bpy.ops.wm.open_mainfile(filepath=str(SOURCE))
scene = bpy.context.scene

# A failed/aborted interactive run can be restarted without duplicating geometry.
existing_library = bpy.data.collections.get("LIBRARY | Celestial Scripture Pavilion")
if existing_library:
    for existing_object in list(existing_library.objects):
        bpy.data.objects.remove(existing_object, do_unlink=True)
    bpy.data.collections.remove(existing_library)


def material(name: str, color, metallic=0.0, roughness=0.35, emission=0.0):
    found = bpy.data.materials.get(name)
    mat = found or bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    principled = next((node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED"), None)
    if principled is None:
        principled = mat.node_tree.nodes.new("ShaderNodeBsdfPrincipled")
        output = next((node for node in mat.node_tree.nodes if node.type == "OUTPUT_MATERIAL"), None)
        if output is None:
            output = mat.node_tree.nodes.new("ShaderNodeOutputMaterial")
        mat.node_tree.links.new(principled.outputs["BSDF"], output.inputs["Surface"])
    principled.inputs["Base Color"].default_value = (*color, 1)
    principled.inputs["Metallic"].default_value = metallic
    principled.inputs["Roughness"].default_value = roughness
    if emission:
        principled.inputs["Emission Color"].default_value = (*color, 1)
        principled.inputs["Emission Strength"].default_value = emission
    return mat


gold = bpy.data.materials.get("01 | Polished imperial gold") or material("Library | Imperial gold", (0.83, 0.43, 0.07), 0.78, 0.29)
pale_gold = bpy.data.materials.get("02 | Pale gold edge highlights") or material("Library | Pale gold", (0.96, 0.67, 0.21), 0.72, 0.27)
jade = bpy.data.materials.get("05 | Cloud-veined celadon marble") or material("Library | Celadon marble", (0.65, 0.75, 0.68), 0.03, 0.34)
teal = bpy.data.materials.get("06 | Deep teal lacquer") or material("Library | Deep teal lacquer", (0.012, 0.052, 0.048), 0.18, 0.28)
glass = bpy.data.materials.get("07 | Recessed turquoise enamel") or material("Library | Turquoise glass", (0.04, 0.45, 0.42), 0.06, 0.16, 0.16)
amber = bpy.data.materials.get("08 | Lantern amber") or material("Library | Lantern amber", (1.0, 0.35, 0.02), 0.05, 0.22, 4.0)
paper = material("Library | Warm handmade paper", (0.82, 0.64, 0.34), 0.02, 0.55)
ink = material("Library | Ink black", (0.018, 0.013, 0.009), 0.12, 0.38)
red = material("Library | Cinnabar lacquer", (0.34, 0.025, 0.018), 0.24, 0.30)
book_materials = [
    material("Library Book | Vermilion", (0.42, 0.045, 0.025), 0.08, 0.46),
    material("Library Book | Indigo", (0.025, 0.10, 0.23), 0.08, 0.46),
    material("Library Book | Jade", (0.04, 0.24, 0.16), 0.08, 0.46),
    material("Library Book | Ochre", (0.46, 0.25, 0.045), 0.08, 0.46),
    material("Library Book | Plum", (0.25, 0.035, 0.16), 0.08, 0.46),
]


library = bpy.data.collections.new("LIBRARY | Celestial Scripture Pavilion")
scene.collection.children.link(library)
turntable = bpy.data.objects.get("Turntable - rotate this empty")


class Batch:
    def __init__(self, name: str, mat):
        self.name = name
        self.mat = mat
        self.vertices = []
        self.faces = []

    def box(self, center, size, angle=0.0):
        x, y, z = center
        sx, sy, sz = (value / 2 for value in size)
        offset = len(self.vertices)
        for px, py, pz in [
            (-sx, -sy, -sz), (sx, -sy, -sz), (sx, sy, -sz), (-sx, sy, -sz),
            (-sx, -sy, sz), (sx, -sy, sz), (sx, sy, sz), (-sx, sy, sz),
        ]:
            self.vertices.append((x + px * math.cos(angle) - py * math.sin(angle), y + px * math.sin(angle) + py * math.cos(angle), z + pz))
        self.faces.extend([
            (offset + 0, offset + 3, offset + 2, offset + 1),
            (offset + 4, offset + 5, offset + 6, offset + 7),
            (offset + 0, offset + 1, offset + 5, offset + 4),
            (offset + 1, offset + 2, offset + 6, offset + 5),
            (offset + 2, offset + 3, offset + 7, offset + 6),
            (offset + 3, offset + 0, offset + 4, offset + 7),
        ])

    def tube(self, points, radius=0.03, sides=8):
        points = [Vector(point) for point in points]
        offset = len(self.vertices)
        for index, point in enumerate(points):
            direction = (points[min(index + 1, len(points) - 1)] - points[max(index - 1, 0)]).normalized()
            axis = Vector((0, 0, 1)) if abs(direction.z) < 0.9 else Vector((1, 0, 0))
            u = direction.cross(axis).normalized()
            v = direction.cross(u).normalized()
            for side in range(sides):
                phase = TAU * side / sides
                self.vertices.append(point + radius * (math.cos(phase) * u + math.sin(phase) * v))
            if index:
                for side in range(sides):
                    current = offset + index * sides + side
                    nxt = offset + index * sides + (side + 1) % sides
                    previous = offset + (index - 1) * sides + side
                    previous_next = offset + (index - 1) * sides + (side + 1) % sides
                    self.faces.append((previous, previous_next, nxt, current))

    def finish(self, bevel=0.0):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.materials.append(self.mat)
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        library.objects.link(obj)
        if bevel:
            modifier = obj.modifiers.new("Hand-finished bevel", "BEVEL")
            modifier.width = bevel
            modifier.segments = 2
        if turntable:
            obj.parent = turntable
        return obj


def face_point(x, depth, z, angle):
    return (depth * math.cos(angle) - x * math.sin(angle), depth * math.sin(angle) + x * math.cos(angle), z)


def face_box(batch, x, depth, z, size, angle):
    batch.box(face_point(x, depth, z, angle), size, angle + math.pi / 2)


def add_beveled_cube(name, location, scale, mat, bevel=0.05, rotation=(0, 0, 0), parent=True):
    bpy.ops.mesh.primitive_cube_add(location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    library.objects.link(obj)
    obj.data.materials.append(mat)
    if bevel:
        modifier = obj.modifiers.new("Carved softened edges", "BEVEL")
        modifier.width = bevel
        modifier.segments = 3
    if parent and turntable:
        obj.parent = turntable
    return obj


def add_cylinder(name, location, radius, depth, mat, vertices=32, rotation=(0, 0, 0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=depth, location=location, rotation=rotation)
    obj = bpy.context.object
    obj.name = name
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    library.objects.link(obj)
    obj.data.materials.append(mat)
    if turntable:
        obj.parent = turntable
    return obj


# 1) A broad three-dimensional reading annex at the front of the original tower.
add_beveled_cube("Library Annex | white jade terrace", (0, -4.05, 0.62), (4.55, 1.45, 0.24), jade, 0.08)
add_beveled_cube("Library Annex | gold terrace moulding", (0, -4.08, 0.84), (4.72, 1.55, 0.09), gold, 0.035)
add_beveled_cube("Library Annex | dark reading hall", (0, -4.15, 1.62), (4.18, 1.12, 0.78), teal, 0.06)

annex_gold = Batch("Library Annex | pillars lattice and eaves", gold)
annex_pale = Batch("Library Annex | fine manuscript ornament", pale_gold)
annex_glass = Batch("Library Annex | turquoise reading windows", glass)
annex_wood = Batch("Library Annex | bookcases", teal)
annex_books = [Batch(f"Library Annex | books {index + 1}", mat) for index, mat in enumerate(book_materials)]
for x in [-3.78, -2.55, -1.30, 0, 1.30, 2.55, 3.78]:
    annex_gold.box((x, -5.30, 1.66), (0.13, 0.16, 1.62))
    annex_gold.box((x, -3.05, 1.66), (0.13, 0.16, 1.62))
for y in [-5.30, -3.05]:
    annex_gold.box((0, y, 2.50), (8.30, 0.18, 0.15))
    annex_pale.box((0, y - 0.02, 2.62), (8.62, 0.12, 0.08))
    for bay in range(6):
        x = -3.25 + bay * 1.30
        annex_glass.box((x, y - (0.05 if y < -4 else -0.05), 1.70), (1.00, 0.05, 1.16))
        for row in range(4):
            z = 1.18 + row * 0.31
            annex_wood.box((x, y + (0.18 if y < -4 else -0.18), z), (1.05, 0.21, 0.055))
            for book in range(9):
                bx = x - 0.45 + book * 0.112
                height = 0.17 + 0.055 * ((book + row + bay) % 3)
                annex_books[(book + row + bay) % len(annex_books)].box((bx, y + (0.31 if y < -4 else -0.31), z + height / 2 + 0.035), (0.078, 0.12, height))
for batch in [annex_gold, annex_pale, annex_glass, annex_wood, *annex_books]:
    batch.finish(0.015 if batch in [annex_gold, annex_wood] else 0)

# Annex roof: layered slabs, tiled ridges and genuinely upturned corner curls.
add_beveled_cube("Library Annex | deep bronze roof shadow", (0, -4.17, 2.74), (4.72, 1.52, 0.10), ink, 0.07)
add_beveled_cube("Library Annex | glazed gold roof", (0, -4.17, 2.88), (4.95, 1.72, 0.09), gold, 0.06)
roof_detail = Batch("Library Annex | individual roof ribs and curled corners", pale_gold)
for x in [(-4.72 + index * 0.295) for index in range(33)]:
    roof_detail.tube([(x, -5.84, 2.92), (x * 1.02, -4.17, 3.12), (x, -2.50, 2.92)], 0.025, 7)
for sx in [-1, 1]:
    for sy in [-1, 1]:
        corner = Vector((sx * 4.92, -4.17 + sy * 1.72, 2.98))
        points = []
        for step in range(35):
            t = step / 34
            points.append(corner + Vector((sx * 0.58 * t, sy * 0.34 * t, 0.56 * t * t)))
        roof_detail.tube(points, 0.065, 10)
roof_detail.finish()

# 2) Reading desks, stools, ink stones and lamps make the pavilion read as a library.
for index, x in enumerate([-2.70, -1.35, 0, 1.35, 2.70]):
    add_beveled_cube(f"Reading Desk {index + 1:02d} | top", (x, -4.28, 1.27), (0.50, 0.40, 0.06), red, 0.045)
    for dx in [-0.40, 0.40]:
        add_beveled_cube(f"Reading Desk {index + 1:02d} | leg {dx:+.1f}", (x + dx, -4.28, 1.00), (0.05, 0.31, 0.27), gold, 0.018)
    add_beveled_cube(f"Reading Desk {index + 1:02d} | open manuscript", (x, -4.30, 1.36), (0.29, 0.24, 0.018), paper, 0.018, rotation=(0, 0, 0.03 * (-1) ** index))
    add_cylinder(f"Reading Desk {index + 1:02d} | ink stone", (x + 0.36, -4.45, 1.40), 0.09, 0.045, ink, 24)
    add_cylinder(f"Reading Desk {index + 1:02d} | lantern", (x - 0.38, -4.14, 1.52), 0.07, 0.30, amber, 20)

# 3) Eight-sided scripture galleries wrap every storey and remain detailed from all angles.
gallery_gold = Batch("Scripture Galleries | gold frames", gold)
gallery_wood = Batch("Scripture Galleries | deep shelves", teal)
gallery_glass = Batch("Scripture Galleries | protective turquoise glass", glass)
gallery_labels = Batch("Scripture Galleries | gold book labels", pale_gold)
gallery_books = [Batch(f"Scripture Galleries | book spines {index + 1}", mat) for index, mat in enumerate(book_materials)]
for level in range(1, 7):
    base_z = 2.86 + (level - 1) * 1.63
    radius = 3.15 - level * 0.183
    face_width = 2 * radius * math.tan(math.pi / 8)
    for side in range(8):
        angle = side * TAU / 8
        # A framed cabinet set slightly outside the original glazing.
        for shelf in range(3):
            z = base_z + 0.34 + shelf * 0.27
            face_box(gallery_wood, 0, radius + 0.105, z, (face_width * 0.72, 0.13, 0.045), angle)
            for book in range(12):
                x = (-0.43 + book / 11 * 0.86) * face_width * 0.72
                height = 0.14 + 0.055 * ((book + shelf + side + level) % 3)
                face_box(gallery_books[(book + shelf + side + level) % 5], x, radius + 0.175, z + height / 2 + 0.03, (face_width * 0.042, 0.09, height), angle)
                face_box(gallery_labels, x, radius + 0.227, z + 0.09, (face_width * 0.031, 0.007, 0.014), angle)
        face_box(gallery_gold, -face_width * 0.39, radius + 0.20, base_z + 0.73, (0.055, 0.055, 0.92), angle)
        face_box(gallery_gold, face_width * 0.39, radius + 0.20, base_z + 0.73, (0.055, 0.055, 0.92), angle)
        face_box(gallery_gold, 0, radius + 0.20, base_z + 0.29, (face_width * 0.82, 0.055, 0.055), angle)
        face_box(gallery_gold, 0, radius + 0.20, base_z + 1.17, (face_width * 0.82, 0.055, 0.055), angle)
        face_box(gallery_glass, 0, radius + 0.245, base_z + 0.73, (face_width * 0.76, 0.012, 0.80), angle)
for batch in [gallery_gold, gallery_wood, gallery_glass, gallery_labels, *gallery_books]:
    batch.finish(0.01 if batch in [gallery_gold, gallery_wood] else 0)

# 4) Scroll racks and suspended scripture cases identify the theme in silhouette.
scroll_wood = Batch("Scroll Archive | octagonal racks", red)
scroll_gold = Batch("Scroll Archive | rods finials and seals", gold)
scroll_paper = Batch("Scroll Archive | hanging manuscripts", paper)
for level, z in enumerate([4.15, 7.41, 10.67]):
    radius = 4.05 - level * 0.23
    for side in range(8):
        angle = side * TAU / 8
        width = 0.72
        face_box(scroll_wood, 0, radius, z, (width, 0.12, 0.78), angle)
        face_box(scroll_paper, 0, radius + 0.075, z, (width * 0.72, 0.025, 0.58), angle)
        for dz in [-0.36, 0.36]:
            face_box(scroll_gold, 0, radius + 0.12, z + dz, (width + 0.24, 0.07, 0.075), angle)
            for x in [-width * 0.58, width * 0.58]:
                scroll_gold.box(face_point(x, radius + 0.12, z + dz, angle), (0.11, 0.11, 0.11), angle)
        # Raised vertical seal strokes give the paper readable relief from every angle.
        for stroke in [-0.19, -0.06, 0.07, 0.20]:
            face_box(scroll_gold, stroke, radius + 0.098, z, (0.025, 0.015, 0.35 - abs(stroke)), angle)
for batch in [scroll_wood, scroll_gold, scroll_paper]:
    batch.finish(0.012 if batch is scroll_wood else 0)

# 5) A true lowest-storey entrance: paired carved doors with the plaque directly
# above them.  This is modelled geometry, not a flat image or screen-space label.
left_door = add_beveled_cube("Grand Library Entrance | left carved door", (-0.47, -5.48, 1.54), (0.43, 0.10, 0.64), red, 0.045)
right_door = add_beveled_cube("Grand Library Entrance | right carved door", (0.47, -5.48, 1.54), (0.43, 0.10, 0.64), red, 0.045)
add_beveled_cube("Grand Library Entrance | gold lintel", (0, -5.61, 2.22), (1.08, 0.07, 0.09), gold, 0.025)
for x in [-0.94, 0, 0.94]:
    add_beveled_cube(f"Grand Library Entrance | frame post {x:+.2f}", (x, -5.60, 1.56), (0.055, 0.07, 0.72), gold, 0.018)
for side, x in [(-1, -0.47), (1, 0.47)]:
    add_cylinder(f"Grand Library Entrance | {'left' if side < 0 else 'right'} knocker", (x + side * 0.13, -5.72, 1.55), 0.105, 0.035, pale_gold, 28, rotation=(math.pi / 2, 0, 0))
    for band in [-0.27, 0, 0.27]:
        add_beveled_cube(f"Grand Library Entrance | door relief {side:+d} {band:+.2f}", (x + band, -5.71, 1.55), (0.026, 0.025, 0.48), pale_gold, 0.009)

# The plaque is deliberately sized to sit under the lowest roof without
# competing with the tower silhouette.
plaque_frame = add_beveled_cube("Grand Library Plaque | gold frame", (0, -5.64, 2.47), (1.67, 0.09, 0.42), gold, 0.055)
plaque = add_beveled_cube("Grand Library Plaque | carved teal board", (0, -5.76, 2.47), (1.50, 0.08, 0.31), teal, 0.055)

font_path = Path("C:/Windows/Fonts/msyh.ttc")
bpy.ops.object.text_add(location=(0, -5.88, 2.39), rotation=(math.pi / 2, 0, 0))
title = bpy.context.object
title.name = "Grand Library Plaque | 藏书阁 relief title"
title.data.body = "藏书阁"
title.data.align_x = "CENTER"
title.data.align_y = "CENTER"
title.data.size = 0.49
title.data.extrude = 0.055
title.data.bevel_depth = 0.012
if font_path.exists():
    try:
        title.data.font = bpy.data.fonts.load(str(font_path), check_existing=True)
    except TypeError:
        title.data.font = bpy.data.fonts.load(str(font_path))
title.data.materials.append(pale_gold)
for collection in list(title.users_collection):
    collection.objects.unlink(title)
library.objects.link(title)
if turntable:
    title.parent = turntable

# 6) An open-book crest crowns the entrance, with thick pages rather than planes.
for side, angle in [(-1, -0.18), (1, 0.18)]:
    page = add_beveled_cube(
        f"Open Book Crest | {'left' if side < 0 else 'right'} carved pages",
        (side * 0.48, -5.62, 3.24),
        (0.58, 0.08, 0.38),
        paper,
        0.055,
        rotation=(math.pi / 2, angle, 0),
    )
    add_beveled_cube(
        f"Open Book Crest | {'left' if side < 0 else 'right'} gold page edge",
        (side * 0.49, -5.73, 3.24),
        (0.60, 0.035, 0.40),
        pale_gold,
        0.035,
        rotation=(math.pi / 2, angle, 0),
    )
add_cylinder("Open Book Crest | central binding", (0, -5.82, 3.23), 0.065, 0.82, red, 24, rotation=(math.pi / 2, 0, 0))

# 7) A ring of miniature book reliquaries enriches the top silhouette in 360 degrees.
for index in range(16):
    angle = index * TAU / 16
    radius = 1.85
    x, y = radius * math.cos(angle), radius * math.sin(angle)
    add_beveled_cube(f"Crown Book Reliquary {index + 1:02d} | volume", (x, y, 13.62), (0.18, 0.08, 0.28), book_materials[index % 5], 0.025, rotation=(0, 0, angle + math.pi / 2))
    add_beveled_cube(f"Crown Book Reliquary {index + 1:02d} | gold clasp", (x * 1.015, y * 1.015, 13.62), (0.12, 0.025, 0.035), pale_gold, 0.01, rotation=(0, 0, angle + math.pi / 2))

# Scene metadata makes the separate asset self-describing.
scene["asset_title"] = "Celestial Scripture Pavilion | 七重琉璃藏书阁"
scene["asset_type"] = "library_pavilion"
scene["derived_from"] = SOURCE.name
scene["source_sha256"] = SOURCE_HASH
scene["library_facades"] = 8
scene["library_gallery_storeys"] = 6
scene["library_design_notes"] = "The original pagoda is preserved; all archive additions are reversible and live in a dedicated collection."

# Use the source studio but frame the new broad annex and create three inspection cameras.
def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat("-Z", "Y").to_euler()


def camera(name, angle, elevation, ortho_scale):
    data = bpy.data.cameras.new(name)
    obj = bpy.data.objects.new(name, data)
    library.objects.link(obj)
    obj.location = (29 * math.cos(angle), 29 * math.sin(angle), elevation)
    aim(obj, (0, -0.4, 7.5))
    data.type = "ORTHO"
    data.ortho_scale = ortho_scale
    return obj


hero = camera("LIB CAM 01 | Front archive elevation", -math.pi / 2, 7.4, 18.9)
perspective = camera("LIB CAM 02 | Three-quarter archive", -math.pi / 2 + 0.56, 9.2, 19.2)
rear = camera("LIB CAM 03 | Rear scripture galleries", math.pi / 2 + 0.32, 10.1, 18.7)
scene.camera = hero

scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 768
scene.render.resolution_y = 1024
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.render.film_transparent = False
scene.render.image_settings.color_depth = "8"
scene.render.filepath = str(RENDER_DIR / "library_pavilion_front.png")
try:
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.engine = "BLENDER_EEVEE"
except Exception:
    pass

# Opening the new file shows the useful camera view, never a confusing flat orthographic side.
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
            area.spaces.active.region_3d.view_camera_zoom = 8
            area.spaces.active.overlay.show_overlays = False
            area.spaces.active.shading.type = "MATERIAL"

RENDER_DIR.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(TARGET), compress=True)

for camera_obj, filename in [
    (hero, "library_pavilion_front.png"),
    (perspective, "library_pavilion_perspective.png"),
    (rear, "library_pavilion_rear.png"),
]:
    scene.camera = camera_obj
    scene.render.filepath = str(RENDER_DIR / filename)
    bpy.ops.render.render(write_still=True)

scene.camera = hero
bpy.ops.wm.save_as_mainfile(filepath=str(TARGET), compress=True)

report = {
    "asset": TARGET.name,
    "source": SOURCE.name,
    "source_sha256_before": SOURCE_HASH,
    "source_sha256_after": sha256(SOURCE),
    "source_unchanged": SOURCE_HASH == sha256(SOURCE),
    "objects": len(scene.objects),
    "library_objects": len(library.objects),
    "meshes": len(bpy.data.meshes),
    "vertices": sum(len(mesh.vertices) for mesh in bpy.data.meshes),
    "renders": [
        "renders/library_pavilion_front.png",
        "renders/library_pavilion_perspective.png",
        "renders/library_pavilion_rear.png",
    ],
}
(ROOT / "library_pavilion_validation.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
print("LIBRARY PAVILION SAVED", TARGET, len(library.objects), "library objects", flush=True)

