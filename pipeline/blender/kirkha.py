"""Евангелическо-лютеранская кирха (Уфа, ул. Белякова), 1910 г.
Красный кирпич, неф под крутой двускатной крышей, квадратная колокольня со шпилем и крестом,
стрельчатые окна, белые тяги, арочный вход.
Запуск: "D:/Blender/blender.exe" -b -P pipeline/blender/kirkha.py -- assets/3d
Масштаб: 1 ед. ≈ 4 м. Фасад смотрит в −Y.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import Builder, export, reset  # noqa: E402

out = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else Path.cwd()
mats, root = reset(
    {
        "brick": (0.66, 0.25, 0.16, 1),
        "white": (0.93, 0.91, 0.87, 1),
        "roof": (0.24, 0.27, 0.3, 1),
        "glass": (0.2, 0.25, 0.33, 1),
        "wood": (0.42, 0.24, 0.14, 1),
        "gold": (0.88, 0.66, 0.2, 1),
        "ground": (0.84, 0.83, 0.8, 1),
    }
)
b = Builder(mats, root)

b.box("plaza", (7.0, 8.5, 0.1), (0, 0.6, 0.05), "ground")
b.box("plinth", (3.3, 5.3, 0.3), (0, 1.3, 0.25), "white")

# неф
NW, ND, NH = 3.0, 5.0, 2.4
b.box("nave", (NW, ND, NH), (0, 1.3, 0.4 + NH / 2), "brick")
b.gable("nave_roof", NW + 0.3, ND + 0.2, 0.4 + NH, 1.7, (0, 1.3, 0), "roof", along_y=True)
# фронтон нефа (кирпичный треугольник на заднем торце)
b.mesh(
    "nave_gable_back",
    [(-NW / 2, 3.8, 0.4 + NH), (NW / 2, 3.8, 0.4 + NH), (0, 3.8, 0.4 + NH + 1.6)],
    [(0, 1, 2)],
    "brick",
)
# белые тяги: цоколь и карниз
b.box("cornice", (NW + 0.12, ND + 0.12, 0.1), (0, 1.3, 0.4 + NH - 0.05), "white")
b.box("band_low", (NW + 0.08, ND + 0.08, 0.08), (0, 1.3, 0.75), "white")
# стрельчатые окна по бокам нефа
for k in range(4):
    y = 0.0 + k * 1.15
    b.lancet(f"win_l{k}", 0.45, 1.25, (-NW / 2 - 0.01, y, 1.0), "glass", facing="-x")
    b.lancet(f"win_r{k}", 0.45, 1.25, (NW / 2 + 0.01, y, 1.0), "glass", facing="+x")
    # пилястры между окнами
    b.box(f"buttress_l{k}", (0.12, 0.2, NH), (-NW / 2 - 0.06, y + 0.58, 0.4 + NH / 2), "brick")
    b.box(f"buttress_r{k}", (0.12, 0.2, NH), (NW / 2 + 0.06, y + 0.58, 0.4 + NH / 2), "brick")

# колокольня у фасада
TW = 1.3
TY = -1.55
b.box("tower", (TW, TW, 4.6), (0, TY, 0.4 + 2.3), "brick")
b.box("tower_band1", (TW + 0.1, TW + 0.1, 0.1), (0, TY, 2.9), "white")
b.box("tower_band2", (TW + 0.1, TW + 0.1, 0.12), (0, TY, 5.0), "white")
# звонница: стрельчатые проёмы на четыре стороны
b.lancet("bell_front", 0.42, 0.9, (0, TY - TW / 2 - 0.01, 3.4), "glass", facing="-y")
b.lancet("bell_back", 0.42, 0.9, (0, TY + TW / 2 + 0.01, 3.4), "glass", facing="+y")
b.lancet("bell_left", 0.42, 0.9, (-TW / 2 - 0.01, TY, 3.4), "glass", facing="-x")
b.lancet("bell_right", 0.42, 0.9, (TW / 2 + 0.01, TY, 3.4), "glass", facing="+x")
# круглое окно-роза над входом
import math  # noqa: E402

b.cyl("rose_frame", 0.32, 0.32, 0.05, (0, TY - TW / 2 - 0.01, 2.4), "white", verts=24, rot=(math.pi / 2, 0, 0))
b.cyl("rose", 0.25, 0.25, 0.06, (0, TY - TW / 2 - 0.02, 2.4), "glass", verts=24, rot=(math.pi / 2, 0, 0))
# арочный вход
b.lancet("door_arch", 0.78, 1.45, (0, TY - TW / 2 - 0.02, 0.4), "white", depth=0.04, facing="-y")
b.lancet("door", 0.6, 1.25, (0, TY - TW / 2 - 0.05, 0.4), "wood", depth=0.04, facing="-y")
# шпиль: восьмигранная пирамида, шар и крест
b.cyl("spire", 0.82, 0.0, 2.6, (0, TY, 5.06 + 1.3), "roof", verts=8, smooth=False)
for k, (dx, dy) in enumerate([(-1, -1), (1, -1), (-1, 1), (1, 1)]):
    b.cyl(f"pinnacle{k}", 0.1, 0.0, 0.6, (dx * 0.6, TY + dy * 0.6, 5.06 + 0.3), "roof", verts=4, smooth=False)
import bpy  # noqa: E402

bpy.ops.mesh.primitive_uv_sphere_add(radius=0.08, location=(0, TY, 7.74))
b.finish(bpy.context.active_object, "gold", "ball", smooth=True)
b.box("cross_v", (0.05, 0.05, 0.5), (0, TY, 8.05), "gold")
b.box("cross_h", (0.28, 0.05, 0.05), (0, TY, 8.12), "gold")

export(out, "kirkha", camera_loc=(11.0, -15.5, 7.0), camera_rot=(75, 0, 36))
