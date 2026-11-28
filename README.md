# Где в Уфе — рисованная карта города

Ознакомительный сайт о культуре Уфы: настоящая карта города (улицы, Белая и Уфа, парки, леса, дома),
нарисованная в стиле путевого блокнота, и 25 мест в семи разделах («Послушать», «Посмотреть», «Узнать»,
«Почувствовать», «Погулять», «Попробовать», «Открыть»). У каждого места рисунок, текст и озвучка
(кнопка «Послушать» в карточке — для слабовидящих). Маршрут из выбранных мест открывается в Яндекс Картах.

- Сайт: https://where-in-ufa.ru (резерв, пока домен не появился в DNS: https://ufa.195.208.122.252.sslip.io)
- Дизайн в Figma: https://www.figma.com/design/MbxtRUY5acoDDP1JYbq8L1

## Как устроено

| Часть | Как сделано |
|---|---|
| Карта | MapLibre GL JS 6 + векторные тайлы OpenStreetMap (сборка Protomaps) в одном файле `public/tiles/ufa.pmtiles` (15 МБ, зум 0–15, дальше масштабируется до 18,5). Отдаётся кусками по HTTP Range — как у Google/Яндекс, только без тайлового сервера. |
| Рисованный стиль | `src/map/style.ts`: бумага, акварельные заливки, двойной карандашный контур дорог, штриховка обрывов берега, рукописные подписи (Neucha, Amatic SC) прямо из веб-шрифтов. |
| Текстуры и значки | Рисуются кодом: `pipeline/make_textures.py`, `make_decor_icons.py`; булавки — в браузере (`src/map/pins.ts`). |
| Декор | Деревья в парках, скамейки, фонари, фонтаны из OSM: `pipeline/build_decor.py` → `public/map/decor.geojson`. |
| Рисунки мест | Рисунки команды (`data/style-ref`, `data/client-art`) и несколько рисунков ChatGPT по фото с Яндекс Карт. Обработка: `pipeline/process_art.py` → `public/art/*-{256,512,1024}.webp`; к адресу добавляется хеш, поэтому замена рисунка сразу видна всем. |
| Тексты и координаты | `content/places.json`, собирается из docx заказчика скриптом `pipeline/build_places.py`. Координаты сверены с Яндекс Картами. |
| Озвучка | `public/audio/<slug>.mp3` (из папки «Озвучка Уфа»). Заменить запись = положить файл с тем же именем. |
| 3D | Три процедурные модели Blender: «Ляля-Тюльпан», Русский драмтеатр, лютеранская кирха (`pipeline/blender/*.py` → `assets/3d/*.blend`, `public/models/*.glb`, 70–170 КБ). Мультяшный свет и контур (three.js + React Three Fiber + drei), настройки камеры и реплики — `src/components/three/models.ts`. Загружается только по кнопке «Покрутить в 3D»; без WebGL остаётся рисунок. |
| Приложение | Next.js 16, React 19, TypeScript, Motion. Шторка на телефоне с пружинами и инерцией, панель на компьютере. |
| Офлайн / PWA | `public/sw.js`: страницы и статика кэшируются, есть офлайн-экран; manifest, иконки, standalone. |

## Запуск на компьютере

```powershell
npm install
npm run dev
```
Открыть http://localhost:3000. Проверка типов: `npm run typecheck`, сборка: `npm run build`.

## Выкладка

```powershell
bash deploy/deploy.sh
```
Образ собирается локально и переносится на сервер `195.208.122.252` (как Outwork/Пилот: общий Caddy Bers Drop,
сеть `bers-edge`, файл сайта `/opt/edge/sites/ufa.caddy`). База данных и секреты не нужны.

Временный стенд: `deploy/EXPIRES` (сейчас 2026-12-27). Ежедневная проверка в crontab пользователя `deploy`
снимет сайт после этой даты (`deploy/expire.sh`). Чтобы оставить сайт — поменяйте дату или уберите строку из `crontab -e`.

## Как обновить данные

| Что | Команда |
|---|---|
| Тексты мест из нового docx | `python pipeline/build_places.py "путь\к\Текст.docx"` |
| Новый рисунок | положить картинку на белом фоне в `data/client-art/<slug>.webp` (или PNG с прозрачностью в `data/illustrations-raw/`), затем `python pipeline/process_art.py` |
| Свежая карта OSM | `python pipeline/extract_basemap.py` и скопировать `data/basemap.pmtiles` в `public/tiles/ufa.pmtiles` |
| Деревья, скамейки | `python pipeline/build_decor.py` |
| 3D-модель | `"D:\Blender\blender.exe" -b -P pipeline/blender/lala_tulpan.py -- assets/3d`, затем `npx @gltf-transform/cli dedup/join/weld` (см. историю в docs) |

## Другой город

1. `pipeline/city.py` — границы города; `src/lib/content.ts` — название, центр, границы, стартовый зум.
2. Тайлы: `python pipeline/extract_basemap.py`; декор: поправить рамку в `build_decor.py`.
3. Места: свой docx с той же разметкой разделов и `PLACES` в `build_places.py` (координаты, адреса, id Яндекса).
4. Рисунки: те же правила для ChatGPT (лист стиля `data/style-ref/style-sheet.jpg` + фото), затем `process_art.py`.
5. Озвучка: `public/audio/<slug>.mp3`.

## Лицензии и источники

- Картографические данные © участники OpenStreetMap, ODbL; сборка тайлов Protomaps (данные ODbL, схема BSD-3).
- MapLibre GL JS — BSD-3-Clause; PMTiles — BSD-3-Clause; three.js — MIT; React Three Fiber, drei — MIT; Next.js, React — MIT; Motion — MIT.
- Шрифты Onest, Neucha, Amatic SC — SIL Open Font License 1.1 (пакеты @fontsource).
- Рисунки филармонии, русдрама, театра оперы и балета, «Ляля-Тюльпан» — команда проекта; остальные сгенерированы в ChatGPT
  по их образцу и фото из Яндекс Карт (фото использовались только как референс и на сайт не попадают).
- Тексты и озвучка — команда проекта. 3D-модель, текстуры, значки, булавки — созданы для проекта, без сторонних ассетов.

## Что в папке `extras/excursions`

Ранее сделанный модуль заявок на экскурсии (каталог услуг с ценами, форма с черновиком и фото, кабинет гида,
PostgreSQL). По решению команды в продакшен не входит: сайт ознакомительный. Код сохранён, чтобы его можно было вернуть.
