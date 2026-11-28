"""Государственный академический русский драматический театр (Уфа, просп. Октября, 79).
Модернистский объём под огромным плоским козырьком: синяя кромка, белый кессонный потолок,
тонкие круглые колонны, стеклянные витражи, две резные стелы-пилоны у входа, широкая лестница.
Запуск: "D:/Blender/blender.exe" -b -P pipeline/blender/rusdram.py -- assets/3d
Масштаб: 1 ед. ≈ 10 м. Оси Blender: X вправо, Y вглубь (фасад смотрит в −Y), Z вверх.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import Builder, export, reset  # noqa: E402

out = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else Path.cwd()
mats, root = reset(
    {
        "white": (0.94, 0.93, 0.9, 1),
        "blue": (0.17, 0.3, 0.68, 1),
        "glass": (0.2, 0.26, 0.34, 1),
        "stone": (0.8, 0.78, 0.73, 1),
        "relief": (0.62, 0.58, 0.5, 1),
        "ground": (0.84, 0.83, 0.8, 1),
    }
)
b = Builder(mats, root)

# площадка
b.box("plaza", (10.5, 8.0, 0.12), (0, 0.4, 0.06), "ground")
# широкая лестница перед входом
for i in range(5):
    b.box(f"step{i}", (5.2, 0.3, 0.06 * (i + 1)), (0.6, -2.55 + i * 0.3, 0.12 + 0.03 * (i + 1)), "stone")
# подиум под залом
b.box("podium", (8.2, 4.6, 0.42), (0.3, 0.9, 0.12 + 0.21), "stone")

# стеклянный объём фойе и глухой зал за ним
b.box("foyer_glass", (6.6, 3.2, 2.2), (0.6, 0.9, 0.54 + 1.1), "glass")
b.box("hall", (5.0, 2.6, 3.0), (0.6, 2.2, 0.54 + 1.5), "white")
# вертикальные импосты витражей
for k in range(12):
    x = -2.7 + k * 0.55
    b.box(f"mullion{k}", (0.05, 0.06, 2.2), (x, -0.72, 0.54 + 1.1), "white")

# левое крыло с балконом-террасой (как на рисунке)
b.box("wing", (2.4, 3.6, 1.2), (-3.9, 1.0, 0.12 + 0.6), "white")
b.box("terrace", (2.8, 1.2, 0.14), (-3.9, -1.2, 1.32), "white")
b.box("terrace_rail", (2.8, 0.05, 0.25), (-3.9, -1.8, 1.52), "white")
b.box("wing_glass", (2.0, 0.05, 0.6), (-3.9, -0.81, 0.62), "glass")

# козырёк: плоская плита с синей кромкой и белым потолком
Z = 3.1
b.box("canopy_soffit", (9.6, 6.6, 0.12), (0.3, 0.6, Z), "white")
b.box("canopy_fascia_front", (9.8, 0.12, 0.55), (0.3, -2.75, Z + 0.22), "blue")
b.box("canopy_fascia_back", (9.8, 0.12, 0.55), (0.3, 3.95, Z + 0.22), "blue")
b.box("canopy_fascia_left", (0.12, 6.8, 0.55), (-4.55, 0.6, Z + 0.22), "blue")
b.box("canopy_fascia_right", (0.12, 6.8, 0.55), (5.15, 0.6, Z + 0.22), "blue")
b.box("canopy_top", (9.8, 6.8, 0.1), (0.3, 0.6, Z + 0.47), "blue")
# кессоны потолка — тонкие рёбра снизу
for k in range(9):
    b.box(f"coffer_x{k}", (0.04, 6.4, 0.05), (-4.0 + k * 1.05, 0.6, Z - 0.08), "stone")
for k in range(6):
    b.box(f"coffer_y{k}", (9.4, 0.04, 0.05), (0.3, -2.4 + k * 1.05, Z - 0.08), "stone")
# барельефы-маски на кромке
for k in range(5):
    b.box(f"mask{k}", (0.32, 0.08, 0.32), (-3.2 + k * 1.75, -2.83, Z + 0.22), "relief")

# тонкие колонны под козырьком
for k, x in enumerate([-2.9, -1.3, 2.6, 4.3]):
    b.cyl(f"col{k}", 0.09, 0.09, Z - 0.54, (x, -2.2, 0.54 + (Z - 0.54) / 2), "white", verts=16)
# две стелы-пилоны с резьбой у входа: прямоугольная и скруглённая
b.box("pylon_left", (0.55, 0.55, 2.9), (-0.3, -2.4, 0.54 + 1.45), "relief")
for k in range(6):
    b.box(f"pylon_left_cut{k}", (0.58, 0.06, 0.08), (-0.3, -2.68, 0.9 + k * 0.42), "stone")
b.cyl("pylon_right", 0.42, 0.42, 2.9, (4.35, 2.6, 0.54 + 1.45), "relief", verts=20)
for k in range(5):
    b.cyl(f"pylon_right_band{k}", 0.44, 0.44, 0.06, (4.35, 2.6, 0.9 + k * 0.5), "stone", verts=20)

export(out, "rusdram", camera_loc=(11.5, -15.5, 6.5), camera_rot=(73, 0, 36))
