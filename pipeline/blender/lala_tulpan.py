"""Процедурная модель мечети «Ляля-Тюльпан» для мультяшного 3D-просмотра.

Запуск (без интерфейса):
  "D:/Blender/blender.exe" -b -P pipeline/blender/lala_tulpan.py -- <out_dir>
Сохраняет lala-tulpan.blend и lala-tulpan.glb (материалы по именам: white, red, glass, gold, wood, stone, ground).
Пропорции по фото и рисунку: два минарета-«бутона» по 53 м и молельный зал в форме нераскрытого тюльпана.
Масштаб: 1 единица ≈ 10 м.
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

out_dir = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else Path.cwd()
out_dir.mkdir(parents=True, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

PALETTE = {
    "white": (0.93, 0.92, 0.89, 1),
    "red": (0.78, 0.17, 0.14, 1),
    "glass": (0.16, 0.19, 0.25, 1),
    "gold": (0.88, 0.66, 0.2, 1),
    "wood": (0.45, 0.24, 0.13, 1),
    "stone": (0.78, 0.77, 0.74, 1),
}
MATS = {}
for name, col in PALETTE.items():
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = col
    bsdf.inputs["Roughness"].default_value = 0.8
    if name == "gold":
        bsdf.inputs["Metallic"].default_value = 0.6
        bsdf.inputs["Roughness"].default_value = 0.35
    m.diffuse_color = col  # цвет во вьюпорте Blender
    MATS[name] = m

root = bpy.data.objects.new("LalaTulpan", None)
scene.collection.objects.link(root)


def finish(obj, mat, name, smooth=False):
    obj.name = name
    obj.data.name = name
    obj.data.materials.clear()
    obj.data.materials.append(MATS[mat])
    obj.parent = root
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def mesh_from(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return finish(ob, mat, name, smooth)


def box(name, size, loc, mat):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object
    ob.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return finish(ob, mat, name)


def cyl(name, r1, r2, depth, loc, mat, verts=24, smooth=True):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc)
    return finish(bpy.context.active_object, mat, name, smooth)


def prism_triangle(name, half_w, apex_h, depth, base_y, z_front, mat):
    """Треугольная пластина (фронтон-шеврон) толщиной depth, лежит в плоскости XY лицом к +Z… (+Y в Blender)."""
    y0, y1 = z_front - depth, z_front
    v = [(-half_w, y0, base_y), (half_w, y0, base_y), (0, y0, base_y + apex_h), (-half_w, y1, base_y), (half_w, y1, base_y), (0, y1, base_y + apex_h)]
    f = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    return mesh_from(name, v, f, mat)


def gable_roof(name, w, d, h_wall, h_ridge, loc, mat, hip=0.0):
    """Двускатная (или вальмовая при hip>0) крыша над коробкой w×d."""
    x, y, z = loc
    hw, hd = w / 2, d / 2
    v = [
        (x - hw, y - hd, z + h_wall), (x + hw, y - hd, z + h_wall), (x + hw, y + hd, z + h_wall), (x - hw, y + hd, z + h_wall),
        (x - hw + hip, y, z + h_ridge), (x + hw - hip, y, z + h_ridge),
    ]
    f = [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (0, 3, 2, 1)]
    return mesh_from(name, v, f, mat)


# ——— Площадка и ступени ———
box("platform", (7.6, 5.2, 0.14), (0, 0.2, 0.07), "stone")
for i in range(4):
    box(f"step{i}", (1.6 - i * 0.12, 0.28, 0.035 * (i + 1)), (0, -2.55 + i * 0.12, 0.14 + 0.0175 * (i + 1)), "stone")

# ——— Молельный зал: корпус и крыша-бутон ———
HALL_W, HALL_D = 2.8, 2.6
box("hall_body", (HALL_W, HALL_D, 0.9), (0, 0.4, 0.14 + 0.45), "white")
gable_roof("hall_roof", HALL_W + 0.12, HALL_D + 0.1, 0.0, 1.95, (0, 0.4, 1.04), "red")

# Фасад-тюльпан: вложенные шевроны, белые рамы, красные и стеклянные поля
front = 0.4 - HALL_D / 2
layers = [
    ("white", 1.62, 2.95, 0.10),
    ("red", 1.40, 2.62, 0.16),
    ("white", 1.20, 2.32, 0.20),
    ("glass", 1.04, 2.05, 0.23),
    ("white", 0.86, 1.78, 0.27),
    ("red", 0.70, 1.52, 0.31),
    ("white", 0.55, 1.27, 0.34),
    ("glass", 0.42, 1.04, 0.37),
]
for i, (mat, hw, h, dz) in enumerate(layers):
    prism_triangle(f"chevron{i}", hw, h, 0.12, 0.14, front - dz + 0.12, mat)
# дверь
box("door", (0.34, 0.06, 0.52), (0, front - 0.40, 0.14 + 0.26), "wood")
box("door_frame", (0.44, 0.04, 0.58), (0, front - 0.385, 0.14 + 0.29), "white")

# ——— Боковые крылья с вальмовыми крышами и стрельчатыми окнами ———
for side in (-1, 1):
    cx = side * 2.25
    box(f"wing_{side}", (1.5, 1.7, 0.72), (cx, 0.55, 0.14 + 0.36), "white")
    gable_roof(f"wing_roof_{side}", 1.62, 1.82, 0.0, 0.42, (cx, 0.55, 0.86), "red", hip=0.45)
    for k in (-1, 1):
        wx = cx + k * 0.38
        box(f"win_{side}_{k}", (0.16, 0.03, 0.3), (wx, 0.55 - 0.86, 0.14 + 0.36), "glass")
        prism_triangle(f"win_arch_{side}_{k}", 0.08, 0.1, 0.03, 0.14 + 0.51, 0.55 - 0.845, "glass")

# ——— Минареты-бутоны ———
def minaret(side):
    x, y = side * 1.75, -1.35
    pre = f"minaret_{'L' if side < 0 else 'R'}"
    cyl(f"{pre}_base", 0.42, 0.38, 0.5, (x, y, 0.14 + 0.25), "white", verts=8, smooth=False)
    cyl(f"{pre}_shaft", 0.27, 0.2, 3.55, (x, y, 0.64 + 1.775), "white", verts=20)
    # тонкие вертикальные рёбра — как на настоящих минаретах
    for k in range(8):
        a = k / 8 * math.tau
        rx, ry = math.cos(a), math.sin(a)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x + rx * 0.235, y + ry * 0.235, 0.64 + 1.775))
        rib = bpy.context.active_object
        rib.scale = (0.03, 0.03, 3.5)
        rib.rotation_euler = (0, 0, a)
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        finish(rib, "white", f"{pre}_rib{k}")
    top = 0.64 + 3.55
    cyl(f"{pre}_band", 0.23, 0.23, 0.18, (x, y, top + 0.09), "glass", verts=20)
    # венчик из восьми лепестков, отогнутых наружу
    for k in range(8):
        a = k / 8 * math.tau
        petal_h, petal_w = 0.62, 0.17
        bm = bmesh.new()
        p0 = Vector((-petal_w, 0, 0))
        p1 = Vector((petal_w, 0, 0))
        p2 = Vector((0, -0.16, petal_h))
        verts = [bm.verts.new(p) for p in (p0, p1, p2, p0 + Vector((0, 0.03, 0)), p1 + Vector((0, 0.03, 0)), p2 + Vector((0, 0.03, 0)))]
        bm.faces.new((verts[0], verts[1], verts[2]))
        bm.faces.new((verts[3], verts[5], verts[4]))
        bm.faces.new((verts[0], verts[3], verts[4], verts[1]))
        bm.faces.new((verts[1], verts[4], verts[5], verts[2]))
        bm.faces.new((verts[2], verts[5], verts[3], verts[0]))
        me = bpy.data.meshes.new(f"{pre}_petal{k}")
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(f"{pre}_petal{k}", me)
        scene.collection.objects.link(ob)
        ob.location = (x + math.cos(a) * 0.2, y + math.sin(a) * 0.2, top + 0.12)
        ob.rotation_euler = (0, 0, a + math.pi / 2)
        finish(ob, "red" if k % 2 else "white", f"{pre}_petal{k}")
    cyl(f"{pre}_spire", 0.2, 0.0, 1.15, (x, y, top + 0.55 + 0.575), "red", verts=12, smooth=False)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.05, location=(x, y, top + 1.75))
    finish(bpy.context.active_object, "gold", f"{pre}_ball", smooth=True)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.075, minor_radius=0.016, location=(x, y, top + 1.88), rotation=(math.pi / 2, 0, 0))
    crescent = finish(bpy.context.active_object, "gold", f"{pre}_crescent", smooth=True)
    # оставляем полумесяц: срезаем часть тора
    bm = bmesh.new()
    bm.from_mesh(crescent.data)
    cut = [v for v in bm.verts if v.co.x > 0.03]
    bmesh.ops.delete(bm, geom=cut, context="VERTS")
    bm.to_mesh(crescent.data)
    bm.free()
    # якорь для реплики в вебе: верх минарета
    anchor = bpy.data.objects.new(f"{pre}_anchor", None)
    anchor.location = (x, y, top + 1.95)
    scene.collection.objects.link(anchor)
    anchor.parent = root


minaret(-1)
minaret(1)

# полумесяц над залом
bpy.ops.mesh.primitive_uv_sphere_add(radius=0.045, location=(0, front + 0.02, 0.14 + 2.95 + 0.06))
finish(bpy.context.active_object, "gold", "hall_ball", smooth=True)

# ——— Свет и камера только для .blend (в веб они свои) ———
sun = bpy.data.lights.new("sun", "SUN")
sun.energy = 3
sun_ob = bpy.data.objects.new("sun", sun)
sun_ob.rotation_euler = (math.radians(50), 0, math.radians(-35))
scene.collection.objects.link(sun_ob)
cam = bpy.data.cameras.new("cam")
cam_ob = bpy.data.objects.new("cam", cam)
cam_ob.location = (9.5, -13.5, 5.2)
cam_ob.rotation_euler = (math.radians(78), 0, math.radians(35))
scene.collection.objects.link(cam_ob)
scene.camera = cam_ob

# центрируем и чистим
for ob in root.children:
    ob.select_set(True)
bpy.ops.wm.save_as_mainfile(filepath=str(out_dir / "lala-tulpan.blend"))
bpy.ops.export_scene.gltf(
    filepath=str(out_dir / "lala-tulpan.glb"),
    export_format="GLB",
    use_selection=False,
    export_apply=True,
    export_yup=True,
    export_extras=False,
    export_draco_mesh_compression_enable=False,
)
tri = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
print(f"OK polygons={tri} objects={len([o for o in bpy.data.objects if o.type == 'MESH'])}")
