"""Собирает design/figma.html — самодостаточный документ для импорта в Figma (html_to_figma).
Редактируемые кадры: токены и компоненты, три экрана телефона. Состояния — снимками из scripts/shoot.mjs.
"""
import base64
import io
import json
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SCR = ROOT / "design" / "screens"
places = json.loads((ROOT / "content" / "places.json").read_text(encoding="utf8"))["places"]
P = {p["slug"]: p for p in places}


def img64(path: Path, width: int | None = None, fmt="JPEG", q=78) -> str:
    im = Image.open(path)
    if width and im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    buf = io.BytesIO()
    if fmt == "JPEG":
        im.convert("RGB").save(buf, "JPEG", quality=q, optimize=True)
        mime = "image/jpeg"
    else:
        im.save(buf, "PNG", optimize=True)
        mime = "image/png"
    return f"data:{mime};base64,{base64.b64encode(buf.getvalue()).decode()}"


BG = img64(SCR / "bg-m-park.png", 390)
ART = {s: img64(ROOT / "public" / "art" / f"{s}-512.webp", 512, "PNG") for s in ["opera", "lala-tulpan", "nesterov", "cathedral", "aksakov-park"]}
COLORS = {
    "Бумага": "#EEEFE9", "Лист": "#FBFBF8", "Графит": "#2F3237", "Графит мягкий": "#5E636A",
    "Вода": "#B5D3EA", "Вода, контур": "#4A7CAB", "Парк": "#C6E2AE", "Лес": "#B0D49B",
}
CATS = [("Послушать", "#1E9E91"), ("Посмотреть", "#3456B5"), ("Узнать", "#B97A12"), ("Почувствовать", "#D2433B"), ("Погулять", "#3F8E43"), ("Попробовать", "#DD6F28"), ("Открыть", "#8457BE")]

PIN = lambda c: f'''<svg width="34" height="46" viewBox="0 0 34 46"><ellipse cx="18" cy="43" rx="6" ry="2" fill="rgba(40,44,50,.18)"/><path d="M5 22a12 12 0 1 1 24 0c0 7-6 12-12 20C11 34 5 29 5 22Z" transform="translate(0,-6)" fill="{c}" stroke="#26292e" stroke-width="1.4"/><circle cx="17" cy="16" r="4.6" fill="#FBFBF8" stroke="#26292e"/></svg>'''

CSS = """
*{box-sizing:border-box} body{margin:0;background:#d9d9d4;font-family:Onest,sans-serif;color:#2F3237;display:flex;flex-wrap:wrap;gap:60px;padding:60px}
.frame{position:relative;overflow:hidden;background:#EEEFE9;flex:none}
.phone{width:390px;height:844px;border-radius:0}
.bg{position:absolute;inset:0;width:390px;height:844px;object-fit:cover}
.top{position:absolute;top:12px;left:12px;right:12px;display:flex;justify-content:space-between;align-items:center}
.brand{display:flex;align-items:center;gap:8px;height:52px;padding:0 16px 0 10px;border-radius:18px;background:rgba(251,251,248,.92);box-shadow:0 10px 30px -12px rgba(36,40,46,.28),0 2px 6px rgba(36,40,46,.08)}
.brand b{font-family:'Amatic SC';font-weight:700;font-size:30px;line-height:1}
.navlink{height:44px;padding:0 14px;border-radius:14px;background:#2F3237;color:#fff;font-weight:500;font-size:15px;display:flex;align-items:center}
.chips{position:absolute;top:76px;left:12px;display:flex;gap:8px;white-space:nowrap}
.chip{height:44px;padding:0 16px 0 12px;border-radius:22px;background:rgba(251,251,248,.92);display:flex;align-items:center;gap:8px;font-family:Neucha;font-size:18px;box-shadow:0 0 0 1px rgba(47,50,55,.08)}
.chip i{width:12px;height:12px;border-radius:50%;display:block;box-shadow:0 0 0 2px #fff}
.chip.on{color:#fff} .chip.on i{background:#fff!important;box-shadow:none}
.ctrls{position:absolute;right:12px;bottom:150px;display:flex;flex-direction:column;gap:8px}
.ctrl{width:48px;height:48px;border-radius:16px;background:rgba(251,251,248,.92);display:flex;align-items:center;justify-content:center;font-size:24px;box-shadow:0 10px 30px -12px rgba(36,40,46,.28)}
.sheet{position:absolute;left:0;right:0;bottom:0;background:rgba(251,251,248,.97);border-radius:26px 26px 0 0;box-shadow:0 -18px 40px -24px rgba(36,40,46,.35);padding:8px 0 0}
.handle{width:36px;height:5px;border-radius:3px;background:rgba(47,50,55,.22);margin:6px auto 10px}
.stitle{padding:0 20px 10px;font-family:Neucha;font-size:21px}
.search{margin:0 16px;height:50px;border-radius:16px;background:#fff;box-shadow:0 0 0 1.5px rgba(47,50,55,.1);display:flex;align-items:center;padding:0 14px;color:#9a9da2;font-size:16px}
.card{padding:4px 20px 24px;display:flex;flex-direction:column;gap:14px}
.cat{font-family:Neucha;font-size:19px;display:flex;align-items:center;gap:8px}
.cat i{width:10px;height:10px;border-radius:50%;display:block}
.iconbtns{display:flex;gap:4px} .iconbtn{width:40px;height:40px;border-radius:12px;background:rgba(47,50,55,.06);display:flex;align-items:center;justify-content:center;font-size:18px}
.art img{width:100%;max-height:200px;object-fit:contain}
.title{font-size:24px;line-height:1.15;font-weight:600;letter-spacing:-.02em;margin:0}
.addr{margin:-8px 0 0;color:#5E636A;font-size:15px}
.audio{display:flex;align-items:center;gap:12px;min-height:60px;padding:10px 16px 10px 10px;border-radius:18px;color:#fff}
.audio .ic{width:42px;height:42px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:18px}
.audio b{display:block;font-size:17px} .audio small{font-size:13px;opacity:.85}
.text{margin:0;font-size:16.5px;line-height:1.62;color:#34373c}
.row{display:flex;gap:8px}
.sec{flex:1;min-height:48px;border-radius:14px;border:1.5px solid rgba(47,50,55,.16);background:#fff;display:flex;align-items:center;justify-content:center;font-weight:500;font-size:15px}
.cta{min-height:54px;border-radius:16px;background:#2F3237;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:16px}
.rt{display:flex;align-items:center;gap:10px;padding:8px;border-radius:14px;background:#fff;box-shadow:0 0 0 1px rgba(47,50,55,.08)}
.rt .n{width:30px;height:30px;border-radius:50%;border:2px solid #2F3237;display:flex;align-items:center;justify-content:center;font-family:Neucha;font-size:16px}
.rt span small{display:block;color:#5E636A;font-size:13px}
.h1{font-family:'Amatic SC';font-weight:700;font-size:40px;line-height:1;margin:0}
.kit{width:1280px;padding:48px;background:#EEEFE9}
.kit h2{font-family:'Amatic SC';font-size:56px;margin:0 0 8px} .kit h3{font-size:20px;margin:36px 0 14px;font-weight:600}
.sw{display:flex;gap:16px;flex-wrap:wrap} .sw div{width:132px} .sw span{display:block;height:72px;border-radius:14px;box-shadow:inset 0 0 0 1px rgba(0,0,0,.06)} .sw p{margin:8px 0 0;font-size:13px}
.type p{margin:6px 0}
.shot{width:390px} .shot img{display:block;width:390px} .shot.desk{width:1440px} .shot.desk img{width:1440px}
.cap{position:absolute;left:0;top:-30px;font-size:14px;color:#5E636A}
"""

def chips(on=None):
    out = []
    for name, c in CATS[:4]:
        cls = "chip on" if name == on else "chip"
        style = f' style="background:{c}"' if name == on else ""
        out.append(f'<div class="{cls}"{style}><i style="background:{c}"></i>{name}</div>')
    return '<div class="chips">' + "".join(out) + "</div>"

TOP = '<div class="top"><div class="brand"><svg width="30" height="30" viewBox="0 0 40 40"><path d="M20 4c-6 7-9 12-9 17a9 9 0 0 0 18 0c0-5-3-10-9-17Z" fill="#D2433B" stroke="#2F3237" stroke-width="1.6"/><path d="M20 13v22M14 24c3 0 6 2 6 5M26 24c-3 0-6 2-6 5" fill="none" stroke="#FBFBF8" stroke-width="1.6"/></svg><b>Где в Уфе</b></div><div class="navlink">О проекте</div></div>'
CTRLS = '<div class="ctrls"><div class="ctrl">+</div><div class="ctrl">−</div><div class="ctrl">◎</div><div class="ctrl">⛶</div></div>'

home = f'''<section class="frame phone" data-name="Телефон — Главная">
<img class="bg" src="{BG}"/>{TOP}{chips()}{CTRLS}
<div class="sheet" style="height:136px"><div class="handle"></div><div class="stitle">25 мест на карте</div><div class="search">Театр, парк, музей или адрес</div></div></section>'''

op = P["opera"]
place = f'''<section class="frame phone" data-name="Телефон — Карточка места">
<img class="bg" src="{BG}"/>{TOP}{chips("Послушать")}
<div class="sheet" style="top:330px"><div class="handle"></div><div class="card">
<div style="display:flex;justify-content:space-between;align-items:center"><div class="cat" style="color:#1E9E91"><i style="background:#1E9E91"></i>Послушать</div><div class="iconbtns"><div class="iconbtn">‹</div><div class="iconbtn">›</div><div class="iconbtn">✕</div></div></div>
<div class="art"><img src="{ART["opera"]}"/></div>
<h2 class="title">{op["title"]}</h2><p class="addr">{op["address"]}</p>
<div class="audio" style="background:#1E9E91"><div class="ic">▶</div><div><b>Послушать</b><small>Озвучка текста</small></div></div>
<p class="text">{op["text"][:240]}…</p></div></div></section>'''

route_items = "".join(
    f'<div class="rt"><div class="n">{i+1}</div><span>{P[s]["short"]}<small>{P[s]["address"]}</small></span></div>'
    for i, s in enumerate(["opera", "nesterov", "aksakov-park", "friendship"])
)
route = f'''<section class="frame phone" data-name="Телефон — Мой маршрут">
<img class="bg" src="{BG}"/>{TOP}{chips()}
<div class="sheet" style="top:360px"><div class="handle"></div><div class="card">
<div style="display:flex;gap:8px;align-items:center"><div class="iconbtn">‹</div><h2 class="h1">Мой маршрут</h2></div>
<p class="addr" style="margin:0">4 места · по прямой около 2,4 км, пешком примерно 40 мин</p>
{route_items}
<div class="cta">Построить путь в Яндекс Картах</div></div></div></section>'''

sw = "".join(f'<div><span style="background:{c}"></span><p>{n}<br/>{c}</p></div>' for n, c in COLORS.items())
swc = "".join(f'<div><span style="background:{c}"></span><p>{n}<br/>{c}</p></div>' for n, c in CATS)
pins = "".join(PIN(c) for _, c in CATS)
arts = "".join(f'<img src="{ART[s]}" style="height:150px;margin-right:18px"/>' for s in ["opera", "lala-tulpan", "nesterov", "cathedral", "aksakov-park"])
kit = f'''<section class="frame kit" data-name="Токены и компоненты">
<h2>Где в Уфе — токены и компоненты</h2><p style="color:#5E636A;margin:0">Светлый спокойный интерфейс поверх рисованной карты. Цвета категорий взяты из самих рисунков.</p>
<h3>Основа</h3><div class="sw">{sw}</div>
<h3>Категории</h3><div class="sw">{swc}</div>
<h3>Шрифты</h3><div class="type">
<p style="font-family:'Amatic SC';font-weight:700;font-size:64px;line-height:1">Где в Уфе — Amatic SC Bold</p>
<p style="font-family:Neucha;font-size:28px">Подписи карты и категорий — Neucha: ул. Ленина, р. Белая</p>
<p style="font-size:24px;font-weight:600">Заголовок карточки — Onest 600, 24</p>
<p style="font-size:16.5px;line-height:1.62">Основной текст — Onest 400, 16,5 / 1,62. Строка не длиннее 70 знаков.</p></div>
<h3>Элементы</h3><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
<div class="chip"><i style="background:#1E9E91"></i>Послушать</div><div class="chip on" style="background:#3F8E43"><i></i>Погулять</div>
<div class="navlink">О проекте</div><div class="ctrl">+</div><div class="sec" style="flex:none;padding:0 18px">Добавить в маршрут</div>
<div class="audio" style="background:#D2433B;width:300px"><div class="ic">▶</div><div><b>Послушать</b><small>0:12 из 0:41</small></div></div>
<div class="cta" style="padding:0 22px">Построить путь в Яндекс Картах</div></div>
<h3>Булавки категорий</h3><div style="display:flex;gap:14px">{pins}</div>
<h3>Иллюстрации мест</h3><div>{arts}</div></section>'''

shots = [
    ("m-01-home", "Состояние: старт, весь город"), ("m-02-center", "Центр, зум 14,6"), ("m-03-park-closeup", "Зум 16: рисунки, деревья, скамейки"),
    ("m-05-place-full", "Карточка развёрнута"), ("m-06-3d", "3D-модель «Ляля-Тюльпан»"), ("m-09-list", "Список мест"),
    ("m-07-route", "Маршрут на карте"), ("m-10-no-webgl", "Без WebGL: постер и список"), ("m-11-offline", "Нет сети"),
    ("m-08-about", "О проекте"),
]
shot_html = "".join(
    f'<section class="frame shot" data-name="{cap}"><img src="{img64(SCR / f"{n}.png", 390)}"/></section>' for n, cap in shots
)
desk = "".join(
    f'<section class="frame shot desk" data-name="{cap}"><img src="{img64(SCR / f"{n}.png", 1440)}"/></section>'
    for n, cap in [("d-01-home", "Компьютер — главная"), ("d-02-place", "Компьютер — карточка места")]
)
html = f"<!doctype html><html lang=ru><head><meta charset=utf-8><style>{CSS}</style></head><body>{kit}{home}{place}{route}{shot_html}{desk}</body></html>"
out = ROOT / "design" / "figma.html"
out.write_text(html, encoding="utf8")
print("figma.html", out.stat().st_size // 1024, "KB")
