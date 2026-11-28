"""Общие функции для процедурных моделей «Где в Уфе» (Blender 5, bpy).
Материалы называются по ролям (white, red, glass…): в вебе им назначается мультяшный цвет по имени.
"""
import math
from pathlib import Path

import bpy


def reset(palette: dict[str, tuple]):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats = {}
    for name, col in palette.items():
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        bsdf = m.node_tree.nodes["Principled BSDF"]
        bsdf.inputs["Base Color"].default_value = col
        bsdf.inputs["Roughness"].default_value = 0.8
        m.diffuse_color = col
        mats[name] = m
    root = bpy.data.objects.new("Root", None)
    bpy.context.scene.collection.objects.link(root)
    return mats, root


class Builder:
    def __init__(self, mats, root):
        self.mats = mats
        self.root = root
        self.scene = bpy.context.scene

    def finish(self, obj, mat, name, smooth=False):
        obj.name = name
        obj.data.name = name
        obj.data.materials.clear()
        obj.data.materials.append(self.mats[mat])
        obj.parent = self.root
        if smooth:
            for p in obj.data.polygons:
                p.use_smooth = True
        return obj

    def mesh(self, name, verts, faces, mat, smooth=False):
        me = bpy.data.meshes.new(name)
        me.from_pydata(verts, [], faces)
        me.update()
        ob = bpy.data.objects.new(name, me)
        self.scene.collection.objects.link(ob)
        return self.finish(ob, mat, name, smooth)

    def box(self, name, size, loc, mat, rot_z=0.0):
        bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot_z))
        ob = bpy.context.active_object
        ob.scale = size
        bpy.ops.object.transform_apply(scale=True, rotation=True)
        return self.finish(ob, mat, name)

    def cyl(self, name, r1, r2, depth, loc, mat, verts=24, smooth=True, rot=(0.0, 0.0, 0.0)):
        bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
        return self.finish(bpy.context.active_object, mat, name, smooth)

    def gable(self, name, w, d, z0, ridge_h, loc, mat, along_y=True):
        """Двускатная крыша: конёк вдоль Y (по умолчанию)."""
        x, y, _ = loc
        hw, hd = w / 2, d / 2
        if along_y:
            v = [(x - hw, y - hd, z0), (x + hw, y - hd, z0), (x + hw, y + hd, z0), (x - hw, y + hd, z0), (x, y - hd, z0 + ridge_h), (x, y + hd, z0 + ridge_h)]
            f = [(0, 4, 5, 3), (1, 2, 5, 4), (0, 1, 4), (2, 3, 5), (0, 3, 2, 1)]
        else:
            v = [(x - hw, y - hd, z0), (x + hw, y - hd, z0), (x + hw, y + hd, z0), (x - hw, y + hd, z0), (x - hw, y, z0 + ridge_h), (x + hw, y, z0 + ridge_h)]
            f = [(0, 1, 5, 4), (2, 3, 4, 5), (1, 2, 5), (3, 0, 4), (0, 3, 2, 1)]
        return self.mesh(name, v, f, mat)

    def lancet(self, name, w, h, loc, mat, depth=0.04, facing="-y"):
        """Стрельчатое окно: прямоугольник с острым верхом, слегка выступает из стены."""
        x, y, z = loc
        hw = w / 2
        top = h * 0.32
        pts2d = [(-hw, 0), (hw, 0), (hw, h - top), (0, h), (-hw, h - top)]
        if facing in ("-y", "+y"):
            s = -1 if facing == "-y" else 1
            front = [(x + px, y + s * depth / 2, z + pz) for px, pz in pts2d]
            back = [(x + px, y - s * depth / 2, z + pz) for px, pz in pts2d]
        else:
            s = -1 if facing == "-x" else 1
            front = [(x + s * depth / 2, y + px, z + pz) for px, pz in pts2d]
            back = [(x - s * depth / 2, y + px, z + pz) for px, pz in pts2d]
        v = front + back
        n = len(pts2d)
        faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
        return self.mesh(name, v, faces, mat)


def export(out_dir: Path, name: str, camera_loc=(9.5, -13.5, 5.2), camera_rot=(78, 0, 35)):
    scene = bpy.context.scene
    sun = bpy.data.lights.new("sun", "SUN")
    sun.energy = 3
    sun_ob = bpy.data.objects.new("sun", sun)
    sun_ob.rotation_euler = (math.radians(50), 0, math.radians(-35))
    scene.collection.objects.link(sun_ob)
    cam = bpy.data.cameras.new("cam")
    cam_ob = bpy.data.objects.new("cam", cam)
    cam_ob.location = camera_loc
    cam_ob.rotation_euler = tuple(math.radians(a) for a in camera_rot)
    scene.collection.objects.link(cam_ob)
    scene.camera = cam_ob
    out_dir.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(out_dir / f"{name}.blend"))
    bpy.ops.export_scene.gltf(filepath=str(out_dir / f"{name}.glb"), export_format="GLB", export_apply=True, export_yup=True)
    polys = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    print(f"OK {name} polygons={polys}")
